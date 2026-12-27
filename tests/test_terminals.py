"""Synthetic terminal fixtures only. Never inspect real processes or open a terminal."""

import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import claude_sessions as sessions
import terminals


SID = "11111111-2222-4333-8444-555555555555"
BIRTH = "Mon Feb 1 12:00:00 2021"


def display(text="", footer="? for shortcuts"):
    return f"previous output\n────────\n❯\u00a0{text}\n────────\n{footer}"


class TerminalParsing(unittest.TestCase):
    def test_terminal_ancestry_and_foreground(self):
        fixture = (
            f"20 1 ?? 20 0 {BIRTH} /Applications/Code Helper\n"
            f"30 20 pts/2 30 40 {BIRTH} zsh\n"
            f"40 30 pts/2 40 40 {BIRTH} /usr/bin/claude\n"
            f"50 30 ttys001 50 60 {BIRTH} claude\n"
            f"60 30 ?? 60 60 {BIRTH} claude"
        )
        with patch.object(terminals, "run", return_value=fixture):
            found = terminals.processes()
        self.assertEqual(set(found), {40, 50})
        self.assertEqual(found[40]["via"], "VS Code")
        self.assertTrue(found[40]["foreground"])
        self.assertFalse(found[50]["foreground"])

    def test_tmux_rejects_copy_mode_synchronized_dead_and_invalid_panes(self):
        fixture = "\n".join(
            (
                "/dev/ttys001 %1 10 0 off 0",
                "/dev/pts/2 %2 20 0 0 0",
                "/dev/pts/3 %3 30 1 0 0",
                "/dev/pts/4 %4 40 0 on 0",
                "/dev/pts/5 %5 50 0 off 1",
                "/dev/pts/6 bad 60 0 off 0",
            )
        )
        with (
            patch.object(terminals.shutil, "which", return_value="tmux"),
            patch.object(terminals, "run", return_value=fixture) as run,
            patch.dict(os.environ, PIPYARD_TMUX_SOCKET="example"),
        ):
            self.assertEqual(
                terminals.tmux_panes(), {"ttys001": ["%1", "10"], "pts/2": ["%2", "20"]}
            )
            self.assertEqual(run.call_args.args[:3], ("tmux", "-L", "example"))

    def test_dialog_and_unrecognized_prompt_are_blocked(self):
        for screen in (
            "ordinary shell $",
            display(footer="Enter to confirm"),
            display(footer="❯ 1. Agree"),
            display(footer="a\nb\nc\nd"),
        ):
            with self.subTest(screen=screen), self.assertRaises(ValueError):
                terminals.input_box(screen)

    def test_soft_wrap_preserves_spaces_inside_lines(self):
        sessions.check_box(terminals.input_box(display("two  words  \n   wrap")), "two  words wrap")
        with self.assertRaises(ValueError):
            sessions.check_box(terminals.input_box(display("two words")), "two  words")


@unittest.skipUnless(os.name == "posix", "Local Claude terminal delivery requires POSIX.")
class ClaudeDelivery(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.log = self.root / "projects" / "fictional" / (SID + ".jsonl")
        self.log.parent.mkdir(parents=True)
        self.session = self.root / "sessions" / "40.json"
        self.session.parent.mkdir()
        self.info = dict(
            pid=40,
            entrypoint="cli",
            kind="interactive",
            sessionId=SID,
            procStart=BIRTH,
            status="idle",
        )
        self.update()
        self.lock = self.root / "lock"
        self.text = ""
        self.keys = []
        self.birth = BIRTH
        self.route = {"pts/2": ["%7", "40"]}
        self.echo_suffix = ""
        for p in (
            patch.object(sessions, "ROOT", self.root),
            patch.object(terminals, "run", side_effect=self.fake_ps),
            patch.object(terminals, "iterm_panes", return_value={}),
            patch.object(terminals, "tmux_panes", return_value=self.route),
            patch.object(terminals, "tmux", side_effect=self.fake_tmux),
            patch.object(sessions.time, "sleep", return_value=None),
        ):
            p.start()
            self.addCleanup(p.stop)
        (self.row,) = sessions.inventory()

    def update(self, **values):
        self.info.update(values)
        self.session.write_text(json.dumps(self.info), encoding="utf-8")

    def fake_ps(self, command, *args):
        self.assertEqual(command, "/bin/ps")
        return f"40 30 pts/2 40 40 {self.birth} claude"

    def fake_tmux(self, command, *args):
        self.assertEqual(args[args.index("-t") + 1], "%7")
        if command == "capture-pane":
            return display(self.text)
        self.assertEqual(command, "send-keys")
        self.keys.append(args)
        if args[-1] != "Enter":
            self.assertIn("-l", args)
            self.text = args[-1] + self.echo_suffix

    def append(self, role, content, **meta):
        row = dict(sessionId=SID, type=role, message=dict(content=content, stop_reason="end_turn"))
        row.update(meta)
        with self.log.open("a", encoding="utf-8") as f:
            f.write(json.dumps(row) + "\n")

    def test_latest_answer_never_returns_tools_or_other_threads(self):
        self.append("assistant", "first answer")
        self.append(
            "assistant",
            [{"type": "thinking", "thinking": "private"}, {"type": "text", "text": "last answer"}],
        )
        self.append("assistant", "sidechain", isSidechain=True)
        self.append("assistant", "other", sessionId="different")
        self.append("user", "new prompt")
        with self.log.open("ab") as out:
            out.write(b'{"partial":')
        self.assertEqual(sessions.last(SID)["reply"], "last answer")
        self.assertFalse(self.keys)

    def test_no_route_is_read_only(self):
        self.route.clear()
        (row,) = sessions.inventory()
        self.assertFalse(row["canSend"])
        with self.assertRaises(ValueError):
            sessions.send(row, "hello", self.lock)
        self.assertFalse(self.keys)

    def test_stale_session_draft_or_busy_never_types(self):
        for status in ("waiting", "busy", "shell"):
            self.update(status=status)
            with self.assertRaises(ValueError):
                sessions.send(self.row, "hello", self.lock)
        self.update(status="idle")
        self.text = "draft"
        with self.assertRaises(ValueError):
            sessions.send(self.row, "hello", self.lock)
        self.text = ""
        self.update(sessionId="aaaaaaaa-2222-4333-8444-555555555555")
        with self.assertRaises(ValueError):
            sessions.send(self.row, "hello", self.lock)
        self.assertFalse(self.keys)

    def test_process_replacement_stops_before_staging(self):
        self.birth = "Tue Feb 2 12:00:00 2021"
        self.assertFalse(sessions.inventory())
        result = sessions.send(self.row, "hello", self.lock)
        self.assertEqual(result["status"], "unconfirmed")
        self.assertFalse(self.keys)

    def test_changed_pane_stops_before_typing(self):
        self.route["pts/2"] = ["%8", "50"]
        with self.assertRaises(ValueError):
            sessions.send(self.row, "hello", self.lock)
        self.assertFalse(self.keys)

    def test_unexpected_echo_never_submits(self):
        self.echo_suffix = "other input"
        result = sessions.send(self.row, "hello", self.lock)
        self.assertEqual(result["status"], "unconfirmed")
        self.assertEqual(len(self.keys), 1)
        self.assertNotEqual(self.keys[0][-1], "Enter")

    def test_wait_reuses_receipt_and_excludes_unrelated_output(self):
        self.append("assistant", "old answer")
        start = self.log.stat().st_size
        result = sessions.send(self.row, "请回复 OK", self.lock)
        self.assertEqual(result["status"], "submitted")
        tag, offset = result["receipt"].split(":")
        self.assertEqual(int(offset), start)
        self.assertEqual(self.text, f"[Pipyard-{tag}] 请回复 OK")
        self.assertEqual(self.keys[-1][-1], "Enter")
        self.append("assistant", "before the request")
        self.append("user", self.text)
        self.append("assistant", "side answer", isSidechain=True)
        self.append("assistant", "other session", sessionId="other")
        pending = sessions.wait_for(self.row, tag, start, 0)
        self.assertEqual(pending["status"], "unconfirmed")
        self.assertTrue(pending["logged"])
        self.append("assistant", [dict(type="text", text="OK")])
        done = sessions.wait_for(self.row, tag, start, 0)
        self.assertEqual(done["reply"], "OK")
        self.assertEqual(done["receipt"], result["receipt"])
        self.assertEqual(len(self.keys), 2)

    def test_intervening_request_blocks_reply_attribution(self):
        self.append("user", "[Pipyard-abcdef] hello")
        self.append("user", "new question")
        self.append("assistant", "unrelated")
        with self.assertRaises(ValueError):
            sessions.wait_for(self.row, "abcdef", 0, 0)
        self.assertFalse(self.keys)

    def test_receipt_inside_an_older_write_survives_repeated_checks(self):
        # Snapshot the transcript while an earlier event is still being written.
        old = '{"type":"progress","text":"进行中"}\r\n'.encode()
        for offset in (1, old.index("行".encode()) + 1, len(old) - 1, len(old)):
            with self.subTest(offset=offset):
                self.text = ""
                self.log.write_bytes(old[:offset])
                ticket = sessions.send(self.row, "check", self.lock)
                tag, start = ticket["receipt"].split(":")
                self.assertEqual(int(start), offset)
                pending = sessions.wait_for(self.row, tag, offset, 0)
                self.assertFalse(pending["logged"])
                self.log.write_bytes(old)
                self.append("assistant", "earlier answer")
                self.append("user", self.text)
                pending = sessions.wait_for(self.row, tag, offset, 0)
                self.assertTrue(pending["logged"])
                self.assertEqual(pending["receipt"], ticket["receipt"])
                self.append("assistant", "OK")
                for _ in range(2):
                    result = sessions.wait_for(self.row, tag, offset, 0)
                    self.assertEqual(result["reply"], "OK")
                    self.assertEqual(result["receipt"], ticket["receipt"])
        self.assertEqual(len(self.keys), 8)

    def test_partial_new_answer_waits_and_invalid_complete_lines_still_fail(self):
        self.log.write_bytes(b'{"type":"progress"}\n')
        self.append("user", "[Pipyard-abcdef] hello")
        self.append("assistant", "OK")
        complete = self.log.read_bytes()
        self.log.write_bytes(complete[:-1])
        pending = sessions.wait_for(self.row, "abcdef", 5, 0)
        self.assertTrue(pending["logged"])
        self.assertEqual(pending["status"], "unconfirmed")
        self.log.write_bytes(complete)
        self.assertEqual(sessions.wait_for(self.row, "abcdef", 5, 0)["reply"], "OK")
        self.log.write_bytes(complete.replace(b'{"type":"progress"}\n', b'{"type":"progress"}\nbad\n'))
        with self.assertRaises(json.JSONDecodeError):
            sessions.wait_for(self.row, "abcdef", 5, 0)
        self.assertFalse(self.keys)

    def test_last_includes_a_complete_record_on_the_tail_boundary(self):
        self.append("assistant", "at boundary")
        record = self.log.read_bytes()
        tail = (record + b'{"pending":"').ljust(4 * 1024**2, b"x")
        self.log.write_bytes(b'{}\n' + tail)
        self.assertEqual(sessions.last(SID)["reply"], "at boundary")
        with self.log.open("ab") as out:
            out.write(b"x")
        with self.assertRaises(ValueError):
            sessions.last(SID)


if __name__ == "__main__":
    unittest.main()
