"""Exercise manual replies with synthetic terminals and isolated local mailboxes."""

from concurrent.futures import ThreadPoolExecutor
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
from pathlib import Path
import sys
import tempfile
from threading import Event
import time
import unittest
from unittest.mock import Mock, patch

import pipyard
import workers


class Terminal(StringIO):
    def isatty(self):
        return True


class ManualReplies(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.home = Path(directory.name)
        home = patch.object(Path, "home", return_value=self.home)
        home.start()
        self.addCleanup(home.stop)

    def test_join_cli_accepts_exactly_one_name(self):
        with patch.object(workers, "join") as join, redirect_stderr(StringIO()):
            for args in ([], ["Reviewer", "--", "cmd"]):
                with patch.object(sys, "argv", ["pipyard.py", "join", *args]):
                    with self.assertRaises(SystemExit):
                        pipyard.main()
            join.assert_not_called()
            with patch.object(sys, "argv", ["pipyard.py", "join", "设计 Reviewer"]):
                pipyard.main()
            join.assert_called_once_with("设计 Reviewer")

    def test_both_input_and_output_require_a_terminal(self):
        stop = Event()
        stop.set()  # Even a regression in the terminal guard must not start an endless loop.
        for stdin, stdout in ((StringIO(), Terminal()), (Terminal(), StringIO())):
            with (
                self.subTest(input_tty=stdin.isatty()),
                patch.object(sys, "stdin", stdin),
                redirect_stdout(stdout),
                self.assertRaises(ValueError),
            ):
                workers.join("Reviewer", home=self.home, stop=stop)
        self.assertEqual(workers.roster(home=self.home), [])

    def reply(self, lines):
        with (
            patch.object(sys, "stdin", Terminal(lines)),
            redirect_stdout(Terminal()),
            redirect_stderr(Terminal()),
            patch.object(workers.secrets, "randbelow", return_value=2345),
        ):
            return workers._manual_reply("Ready?", Mock())

    def test_confirmation_trims_answer_and_accepts_exact_limit(self):
        self.assertEqual(self.reply("  已完成  \n3345\n"), "已完成")
        self.assertEqual(self.reply("好" * 500 + "\n3345\n"), "好" * 500)

    def test_confirmation_is_exact_and_does_not_scan_pasted_lines(self):
        for code in ("3346", "03345", "3345x", " 3345", "3345 ", "pasted second line"):
            with self.subTest(code=code):
                self.assertIsNone(self.reply(f"Draft answer\n{code}\n3345\n"))

    def test_blank_controls_and_oversize_never_become_replies(self):
        for answer in ("", "   ", "a\tb", "x\x1b[31my", "x" * 501):
            with self.subTest(answer=answer[:12]):
                self.assertIsNone(self.reply(answer + "\n3345\n"))

    def test_multiline_and_control_notes_are_never_shown(self):
        with (
            patch.object(sys, "stdin", Terminal()) as stream,
            redirect_stdout(Terminal()) as output,
        ):
            for note in ("first\nsecond", "text\x1b[31m", "text\u202e", "a" * 501):
                self.assertIsNone(workers._manual_reply(note, Mock()))
        self.assertEqual(stream.tell(), 0)
        self.assertEqual(output.getvalue(), "")

    def test_challenge_changes_for_each_message(self):
        with (
            patch.object(sys, "stdin", Terminal("first\n3345\nsecond\n3345\n")),
            redirect_stdout(Terminal()),
            redirect_stderr(Terminal()),
            patch.object(workers.secrets, "randbelow", side_effect=[2345, 4567]),
        ):
            self.assertEqual(workers._manual_reply("Q1", Mock()), "first")
            self.assertIsNone(workers._manual_reply("Q2", Mock()))

    def exchange(self, lines, *, interrupted=False, expect_exit=False):
        """Hold input open while the sender inspects and tries the occupied slot."""
        stop, reading, release = Event(), Event(), Event()
        stream = Terminal(lines)
        read = stream.readline

        def pause(*args, **kwargs):
            reading.set()
            if not release.wait(5):
                raise AssertionError("Timed out waiting for the test sender")
            if interrupted:
                raise KeyboardInterrupt
            return read(*args, **kwargs)

        with (
            patch.object(sys, "stdin", stream),
            patch.object(stream, "readline", side_effect=pause),
            redirect_stdout(Terminal()),
            redirect_stderr(Terminal()),
            patch.object(workers.secrets, "randbelow", return_value=2345),
            ThreadPoolExecutor(max_workers=1) as pool,
        ):
            operator = pool.submit(workers.join, "Reviewer", home=self.home, stop=stop)
            try:
                deadline = time.monotonic() + 5
                while not (rows := workers.roster(home=self.home)):
                    if operator.done():
                        operator.result()
                        self.fail("Manual worker exited before registration")
                    self.assertLess(time.monotonic(), deadline, "Worker did not appear")
                    time.sleep(0.02)
                (row,) = rows
                self.assertEqual(row["name"], "Reviewer")
                self.assertEqual(row["provider"], "worker")
                self.assertEqual(row["via"], "Manual reply")
                self.assertIs(row["manual"], True)
                self.assertIs(pipyard.public(rows)[0]["manual"], True)
                self.assertEqual(row["status"], "idle")
                self.assertIs(row["canSend"], True)
                actor = row["id"]
                ticket = workers.send(actor, "Ready?", home=self.home)
                self.assertEqual(ticket["status"], "queued")
                receipt = ticket["receipt"]
                self.assertTrue(reading.wait(5), "Worker never prompted for a reply")
                (busy,) = workers.roster(home=self.home)
                self.assertEqual(busy["status"], "busy")
                self.assertIs(busy["canSend"], False)
                with self.assertRaises(ValueError):
                    workers.send(actor, "Another question", home=self.home)
                pending = workers.wait(actor, receipt, 0, home=self.home)
                self.assertEqual(pending["status"], "unconfirmed")
                release.set()
                result = workers.wait(actor, receipt, 5, home=self.home)
                if expect_exit:
                    operator.result(timeout=5)
                    self.assertEqual(workers.roster(home=self.home), [])
            finally:
                release.set()
                stop.set()
                operator.result(timeout=5)
        self.assertEqual(workers.roster(home=self.home), [])
        self.assertEqual(workers.wait(actor, receipt, 0, home=self.home), result)
        return result

    def test_confirmed_reply_survives_normal_exit(self):
        result = self.exchange("  Ready to review  \n3345\n")
        self.assertEqual(result["status"], "answered")
        self.assertEqual(result["reply"], "Ready to review")

    def test_declined_draft_is_not_stored(self):
        result = self.exchange("discard this\n\n")
        self.assertEqual(result["status"], "failed")
        for file in self.home.rglob("*.json"):
            self.assertNotIn("discard this", file.read_text(encoding="utf-8"))

    def test_eof_before_confirmation_records_failure_without_the_draft(self):
        result = self.exchange("unconfirmed draft\n", expect_exit=True)
        self.assertEqual(result["status"], "failed")
        self.assertNotIn("reply", result)

    def test_interrupt_while_reading_records_failure_and_exits(self):
        result = self.exchange("", interrupted=True, expect_exit=True)
        self.assertEqual(result["status"], "failed")
        self.assertNotIn("reply", result)


if __name__ == "__main__":
    unittest.main()
