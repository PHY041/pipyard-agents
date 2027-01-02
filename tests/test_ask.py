"""Exercise ask with synthetic deliveries and replies only."""

from contextlib import redirect_stderr, redirect_stdout
from io import BytesIO, StringIO, TextIOWrapper
import json
import sys
from threading import Barrier
import unittest
from unittest.mock import call, patch

import pipyard as app


IDS = [f"00000000-0000-4000-8000-{n:012d}" for n in range(6)]


class AskTest(unittest.TestCase):
    def setUp(self):
        id_pattern = app.claude.ID
        names = ("send", "wait", "roster", "registry", "config", "codex", "claude", "workers")
        for name in names:
            mock = patch.object(app, name, autospec=name in ("send", "wait"))
            setattr(self, name, mock.start())
            self.addCleanup(mock.stop)
        self.claude.ID = id_pattern

    def test_require_input_stops_before_practice_on_missing_or_invalid_input(self):
        for tty, data, reason in (
            (True, "ignored", "Pipe one"),
            (False, "", "Empty input"),
            (False, "  \n", "Blank line"),
            (False, "private\nnext", "line break"),
            (False, "private\ttext", "Replace tabs"),
            (False, "private\x00text", "non-printable"),
            (False, " " + "x" * 500, "exceeds 500"),
        ):
            stream = StringIO(data)
            with (
                self.subTest(tty=tty, length=len(data)),
                patch.object(sys, "argv", ["pipyard.py", "ask", "--practice", "--require-input"]),
                patch.object(sys, "stdin", stream),
                patch.object(stream, "isatty", return_value=tty),
                patch.object(app, "_practice_ask") as practice,
                redirect_stdout(StringIO()) as out,
                self.assertRaisesRegex(ValueError, reason) as error,
            ):
                app.main()
            self.assertIn("Pipe one", str(error.exception))
            self.assertNotIn("private", str(error.exception))
            if tty:
                self.assertEqual(stream.tell(), 0)
            self.assertEqual(out.getvalue(), "")
            practice.assert_not_called()
        self.send.assert_not_called()

    def test_require_input_passes_the_supplied_line_to_practice(self):
        with (
            patch.object(sys, "argv", ["pipyard.py", "ask", "--practice", "--require-input", "--timeout", "7"]),
            patch.object(sys, "stdin", StringIO("Review seat 6\r\n")),
            patch.object(app, "_practice_ask", return_value=[]) as practice,
            redirect_stdout(StringIO()) as out,
        ):
            app.main()
        practice.assert_called_once_with("Review seat 6", 7)
        self.assertEqual(json.loads(out.getvalue()), [])
        self.send.assert_not_called()

    def test_require_input_cannot_target_real_sessions(self):
        for extra in ([IDS[0]], ["--practice", IDS[0]], ["--practice", "--sender", IDS[0]]):
            with (
                self.subTest(extra=extra),
                patch.object(sys, "argv", ["pipyard.py", "ask", "--require-input", *extra]),
                patch.object(sys, "stdin", StringIO("question")) as stream,
                patch.object(app, "_practice_ask") as practice,
                redirect_stderr(StringIO()) as err,
                self.assertRaises(SystemExit) as error,
            ):
                app.main()
            self.assertEqual(error.exception.code, 2)
            self.assertIn("--practice", err.getvalue())
            self.assertEqual(stream.tell(), 0)
            practice.assert_not_called()
        self.send.assert_not_called()

    def test_interrupt_is_not_a_completed_command_or_an_extra_receipt(self):
        for command in ("send", "ask", "coordinate", "wait", "inbox", "serve", "worker", "join"):
            with (
                self.subTest(command=command),
                patch.object(sys, "argv", ["pipyard.py", command]),
                patch.object(app, "main", side_effect=KeyboardInterrupt) as run,
                redirect_stdout(StringIO()) as out, redirect_stderr(StringIO()) as err,
            ):
                if command in ("serve", "worker", "join"):
                    app._cli()
                else:
                    with self.assertRaises(SystemExit) as exit_status:
                        app._cli()
                    self.assertEqual(exit_status.exception.code, 130)
                self.assertEqual((out.getvalue(), err.getvalue()), ("", ""))
                run.assert_called_once_with()

    def test_early_receipts_flushed_before_wait_even_if_the_caller_exits(self):
        tags = ["a" * 16, "b" * 12 + ":42", "c" * 32]
        rows = [
            dict(id=sid, delivery=status, receipt=tag)
            for sid, status, tag in zip(IDS, ["queued", "submitted", "queued"], tags)
        ]
        self.send.return_value = [
            dict(id=r["id"], receipt=r["receipt"], status=r["delivery"], name="private")
            for r in rows
        ] + [dict(id=IDS[3], status="blocked", error="private")]
        with (
            TextIOWrapper(BytesIO(), encoding="ascii") as err,
            redirect_stderr(err), redirect_stdout(StringIO()) as out,
            patch.object(sys, "stdin", StringIO("Private question\n")),
            patch.object(sys, "argv", ["pipyard.py", "ask", *IDS[:4], "--early-receipts"]),
            patch.object(app, "_collect", side_effect=KeyboardInterrupt),
            self.assertRaises(KeyboardInterrupt),
        ):
            try:
                app.main()
            finally:
                self.assertEqual(json.loads(err.buffer.getvalue()), {"round": 1, "receipts": rows})
                self.assertEqual(out.getvalue(), "")
                self.send.assert_called_once()

    def test_early_receipts_skip_unconfirmed_malformed_and_misdirected_tickets(self):
        rows = [
            dict(id=IDS[0], status="unconfirmed", receipt="a" * 16),
            dict(id=IDS[2], status="queued", receipt="b" * 16),
            dict(id=IDS[2], status="submitted", receipt="c" * 16),
            dict(id=IDS[3], status="queued", receipt="private data"),
            dict(id=IDS[4], status="queued"),
            dict(id=IDS[5], status="queued", receipt="d" * 12 + ":1"),
        ]
        with redirect_stderr(StringIO()) as err:
            app._early_receipts(IDS, rows, 1)
        self.assertEqual(err.getvalue(), "")

    def test_closed_stderr_does_not_change_stdout_or_cause_a_retry(self):
        sid, tag = IDS[0], "a" * 16
        self.send.return_value = [dict(id=sid, status="queued", receipt=tag)]
        self.wait.return_value = dict(id=sid, status="answered", tag=tag, reply="ok")
        closed = StringIO()
        closed.close()
        for err in (closed, None):
            with (
                self.subTest(err=err), redirect_stderr(err), redirect_stdout(StringIO()) as out,
                patch.object(sys, "stdin", StringIO("Question\n")),
                patch.object(sys, "argv", ["pipyard.py", "ask", sid, "--early-receipts"]),
            ):
                app.main()
                self.assertEqual(json.loads(out.getvalue())[0]["reply"], "ok")
                self.send.assert_called_once()
                self.wait.assert_called_once()
                self.send.reset_mock()
                self.wait.reset_mock()

    def test_practice_and_short_flags_cannot_expose_receipts(self):
        for args in (["--practice", "--early-receipts"], [IDS[0], "--early"]):
            with (
                patch.object(sys, "argv", ["pipyard.py", "ask", *args]),
                patch.object(app, "_practice_ask") as practice,
                redirect_stderr(StringIO()), self.assertRaises(SystemExit),
            ):
                app.main()
            practice.assert_not_called()
            self.send.assert_not_called()

    def test_cli_keeps_both_replies_when_stdout_cannot_encode_them(self):
        ids = IDS[:2]
        tags = ["a" * 16, "b" * 12 + ":42"]
        replies = {ids[0]: "检查通过 🌱", ids[1]: 'Ready for "café"'}
        self.send.return_value = [
            dict(id=ids[0], status="queued", receipt=tags[0]),
            dict(id=ids[1], status="submitted", receipt=tags[1]),
        ]
        self.wait.side_effect = lambda sid, tag, seconds: dict(
            id=sid, status="answered", tag=tag, reply=replies[sid]
        )
        for encoding, errors in (("utf-8", "strict"), ("cp1252", "strict"), ("ascii", "replace")):
            with self.subTest(encoding=encoding):
                self.send.reset_mock()
                self.wait.reset_mock()
                with (
                    TextIOWrapper(BytesIO(), encoding=encoding, errors=errors) as out,
                    patch.object(sys, "stdout", out),
                    patch.object(sys, "stdin", StringIO("Ready?\n")),
                    patch.object(sys, "argv", ["pipyard.py", "ask", *ids]),
                    redirect_stderr(StringIO()) as err,
                ):
                    app.main()
                    out.flush()
                    data = out.buffer.getvalue()
                self.assertEqual(err.getvalue(), "")
                self.send.assert_called_once_with(ids, "Ready?", sender=None)
                self.assertEqual(self.wait.call_count, 2)
                rows = json.loads(data.decode(encoding))
                self.assertEqual([row["receipt"] for row in rows], tags)
                self.assertEqual([row["status"] for row in rows], ["answered"] * 2)
                self.assertEqual([row["reply"] for row in rows], list(replies.values()))
                if encoding == "utf-8":
                    self.assertIn(replies[ids[0]].encode(), data)

    def test_practice_explains_expired_lookups_without_hiding_an_answer(self):
        for seconds in (0, 1, 600):
            with (
                self.subTest(seconds=seconds),
                patch("practice.session") as session,
                patch.object(
                    sys,
                    "argv",
                    ["pipyard.py", "ask", "--practice", "--timeout", str(seconds)],
                ),
                patch.object(sys, "stdin", StringIO("hi\n")),
                redirect_stdout(StringIO()) as out,
                redirect_stderr(StringIO()) as err,
            ):
                pair = session.return_value.__enter__.return_value
                pair.send_both.return_value = [
                    dict(id=IDS[0], name="Echo", status="queued", receipt="a" * 32),
                    dict(id=IDS[1], name="Tally", status="queued", receipt="b" * 32),
                ]
                pair.wait.side_effect = lambda sid, *_: (
                    dict(id=sid, status="answered", reply="hi")
                    if sid == IDS[0]
                    else dict(id=sid, status="unconfirmed")
                )
                app.main()
                pair.send_both.assert_called_once_with("hi")
                self.assertEqual(pair.wait.call_count, 2)
                pair.wait.assert_has_calls(
                    [call(IDS[0], "a" * 32, seconds), call(IDS[1], "b" * 32, seconds)],
                    any_order=True,
                )
                self.assertEqual(err.getvalue(), "")
                echo, tally = json.loads(out.getvalue())
                self.assertEqual(
                    echo,
                    dict(name="Echo", delivery="queued", status="answered", reply="hi"),
                )
                hint = tally.pop("error")
                self.assertEqual(
                    tally, dict(name="Tally", delivery="queued", status="unconfirmed")
                )
                self.assertIn("practice mailbox", hint)
                self.assertEqual("--timeout 0" in hint, seconds == 0)
                self.assertNotIn(IDS[1], hint)
                self.assertNotIn("b" * 32, hint)
        self.send.assert_not_called()
        self.wait.assert_not_called()

    def test_live_zero_timeout_keeps_the_original_receipt_for_later_checks(self):
        ticket = dict(id=IDS[0], status="queued", receipt="a" * 32)
        self.send.return_value = [ticket]
        self.wait.return_value = dict(id=IDS[0], status="unconfirmed")
        rows = app.ask([IDS[0]], "hi", timeout=0)
        self.assertEqual(rows, [dict(ticket, delivery="queued", status="unconfirmed")])
        self.wait.assert_called_once_with(IDS[0], ticket["receipt"], 0)

    def test_only_confirmed_deliveries_with_receipts_are_polled(self):
        a, b, c, d, e, sender = IDS
        ticket, marker = "a" * 16, "b" * 12 + ":42"
        self.send.return_value = [
            dict(id=a, status="queued", receipt=ticket),
            dict(id=b, status="blocked", error="Busy"),
            dict(id=c, status="submitted", receipt=marker),
            dict(id=d, status="unconfirmed", receipt="d" * 32),
            dict(id=e, status="queued"),
        ]
        self.wait.side_effect = lambda sid, receipt, seconds: {
            a: dict(id=a, status="answered", tag=ticket, reply="Ready"),
            c: dict(id=c, status="unconfirmed", receipt=marker),
        }[sid]
        result = app.ask(IDS[:5], "进度？", sender=sender)
        self.send.assert_called_once_with(IDS[:5], "进度？", sender=sender)
        self.assertEqual(self.wait.call_count, 2)
        self.wait.assert_has_calls([call(a, ticket, 60), call(c, marker, 60)], any_order=True)
        self.assertEqual([r["id"] for r in result], IDS[:5])
        self.assertEqual(
            [r["delivery"] for r in result],
            ["queued", "blocked", "submitted", "unconfirmed", "queued"],
        )
        self.assertEqual([r.get("receipt") for r in result], [ticket, None, marker, "d" * 32, None])
        self.assertEqual(
            [r["status"] for r in result[:4]], ["answered", "blocked", "unconfirmed", "unconfirmed"]
        )
        self.assertEqual(result[0]["reply"], "Ready")
        self.assertEqual(result[1]["error"], "Busy")

    def test_all_six_wait_concurrently_and_keep_their_own_receipt(self):
        rendezvous = Barrier(6, timeout=5)

        def answer(sid, receipt, seconds):
            rendezvous.wait()
            return dict(id=sid, status="answered", reply=receipt)

        tickets = [f"{i:032x}" for i in range(6)]
        self.send.return_value = [
            dict(id=sid, status="queued", receipt=ticket) for sid, ticket in zip(IDS, tickets)
        ]
        self.wait.side_effect = answer
        result = app.ask(IDS, "Hello", timeout=600)
        self.send.assert_called_once()
        self.assertEqual(self.wait.call_count, 6)
        self.wait.assert_has_calls(
            [call(sid, ticket, 600) for sid, ticket in zip(IDS, tickets)], any_order=True
        )
        self.assertEqual([r["id"] for r in result], IDS)
        self.assertEqual([r["receipt"] for r in result], tickets)
        self.assertEqual([r["reply"] for r in result], tickets)

    def test_errors_and_mismatched_replies_are_isolated(self):
        ids = IDS[:5]
        tickets = [f"{i:016x}" for i in range(5)]
        self.send.return_value = [
            dict(id=sid, status="queued", receipt=ticket) for sid, ticket in zip(ids, tickets)
        ]

        def answer(sid, receipt, seconds):
            if sid == ids[0]:
                raise OSError("private detail")
            if sid == ids[-1]:
                return dict(id=sid, status="answered", tag=receipt, reply="OK")
            wrong = {
                ids[1]: {"id": ids[0]},
                ids[2]: {"tag": tickets[0]},
                ids[3]: {"receipt": tickets[0]},
            }
            return {"id": sid, "status": "answered", "reply": "private reply", **wrong[sid]}

        self.wait.side_effect = answer
        result = app.ask(ids, "Hello", timeout=0)
        self.assertEqual(self.wait.call_count, 5)
        self.assertEqual([r["id"] for r in result], ids)
        self.assertEqual([r["receipt"] for r in result], tickets)
        self.assertEqual([r["status"] for r in result], ["unconfirmed"] * 4 + ["answered"])
        self.assertNotIn("private", str(result))
        self.assertEqual(result[-1]["reply"], "OK")

    def test_invalid_timeout_fails_before_sending(self):
        for value in (-1, 601, True, False, 3.0, "10", None):
            with self.subTest(timeout=value), self.assertRaises(ValueError):
                app.ask(IDS, "Hello", timeout=value)
        self.send.assert_not_called()
        self.wait.assert_not_called()

    def test_missing_reference_or_empty_answer_is_not_a_reply(self):
        ids = IDS[:3]
        tag = "a" * 16
        self.send.return_value = [dict(id=sid, status="queued", receipt=tag) for sid in ids]
        self.wait.side_effect = lambda sid, *_: {
            ids[0]: dict(id=sid, status="answered", reply="No matching tag"),
            ids[1]: dict(id=sid, status="answered", tag=tag, reply="   "),
            ids[2]: dict(id=sid, status="observed", tag=tag, reply="Not final"),
        }[sid]
        result = app.ask(ids, "test", timeout=0)
        self.assertEqual([r["status"] for r in result], ["unconfirmed", "unconfirmed", "observed"])
        self.assertTrue(all("reply" not in row for row in result))
