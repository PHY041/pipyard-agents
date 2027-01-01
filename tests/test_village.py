"""Exercise the CLI and local dashboard in memory, with no agents or sockets."""

from contextlib import redirect_stderr, redirect_stdout
from http.client import HTTPResponse
from io import BytesIO, StringIO, TextIOWrapper
import json
import os
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

import pipyard as app
import village


CODEX, CLAUDE, WORKER, BUSY = [f"00000000-0000-4000-8000-{n:012d}" for n in range(4)]
ROWS = [
    dict(id=CODEX, name="Review", provider="codex", canSend=True, cwd="private"),
    dict(id=CLAUDE, name="Review", provider="claude", canSend=True, pane="private"),
    dict(id=WORKER, name="文案", provider="worker", canSend=True, pid=123),
    dict(id=BUSY, name="Build", provider="claude", canSend=False),
]
TEAM = [{k: row[k] for k in ("id", "provider", "name")} for row in ROWS[:2]]


class Commands(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        for p in (
            patch.dict(os.environ, CODEX_THREAD_ID="", CLAUDE_CODE_SESSION_ID="", CLAUDE_SESSION_ID=""),
            patch.object(app, "CONFIG", Path(tmp.name)),
            patch.object(app, "registry", return_value={CODEX: "Review"}),
            patch.object(app, "config", return_value=Path("synthetic")),
            patch.object(app, "roster", return_value=ROWS),
            patch.object(app, "codex"),
            patch.object(app, "workers"),
            patch.object(app.claude, "inventory", return_value=[ROWS[1]]),
            patch.object(app.claude, "send"),
            patch.object(app.claude, "wait_for"),
        ):
            p.start()
            self.addCleanup(p.stop)

    def cli(self, *args, text=""):
        output = StringIO()
        with (
            patch.object(sys, "argv", ["pipyard.py", *args]),
            patch.object(sys, "stdin", StringIO(text)),
            redirect_stdout(output),
        ):
            app.main()
        return json.loads(output.getvalue())

    def test_public_roster_omits_internal_fields(self):
        rows = self.cli("list")
        self.assertEqual([r["name"] for r in rows], ["Review", "Review", "文案", "Build"])
        for row in rows:
            self.assertFalse({"cwd", "pane", "pid"} & row.keys())

    def test_cli_checks_ids_before_prompt_input_or_discovery(self):
        for command in ("ask", "send", "coordinate"):
            for args, hint in (
                (["CLAUDE_UUID", "CODEX_UUID"], "Recipient 1"),
                ([CLAUDE, "private-marker"], "Recipient 2"),
                ([CLAUDE, CODEX, CLAUDE], "Recipient 3"),
                ([CLAUDE, "--sender", "private-marker"], "--sender"),
                ([CLAUDE, "--sender", CLAUDE], "--sender"),
                ([CODEX], "Recipient 1 is your own session"),
                ([CLAUDE, CODEX, "--sender", WORKER], "Recipient 2 is your own session"),
            ):
                with (
                    self.subTest(command=command, args=args),
                    patch.dict(os.environ, CODEX_THREAD_ID=CODEX),
                    patch.object(sys, "argv", ["pipyard.py", command, *args]),
                    patch.object(sys, "stdin", StringIO("Private question\n")) as stream,
                    patch.object(stream, "isatty", return_value=command != "send"),
                    redirect_stderr(StringIO()) as err,
                    redirect_stdout(StringIO()) as out,
                ):
                    with self.assertRaisesRegex(ValueError, hint) as caught:
                        app.main()
                    self.assertEqual(stream.tell(), 0)
                    self.assertEqual(err.getvalue() + out.getvalue(), "")
                    message = str(caught.exception)
                    if hint.startswith("Recipient"):
                        self.assertIn(f"{app._PYTHON} pipyard.py list", message)
                    for private in (CLAUDE, CODEX, WORKER, "private-marker", "Private question"):
                        self.assertNotIn(private, message)
        app.registry.assert_not_called()
        app.roster.assert_not_called()

    def test_claude_self_recipient_stops_the_whole_group_before_input(self):
        for variable in ("CLAUDE_CODE_SESSION_ID", "CLAUDE_SESSION_ID"):
            for command in ("ask", "send", "coordinate"):
                with (
                    self.subTest(variable=variable, command=command),
                    patch.dict(os.environ, {variable: CLAUDE, "CODEX_THREAD_ID": BUSY}),
                    patch.object(sys, "argv", ["pipyard.py", command, CODEX, CLAUDE, "--sender", WORKER]),
                    patch.object(sys, "stdin", StringIO("Private question\n")) as stream,
                    patch.object(stream, "isatty", return_value=command == "ask"),
                    redirect_stderr(StringIO()) as err,
                    redirect_stdout(StringIO()) as out,
                    patch.object(app, "_deliver", side_effect=AssertionError("partial delivery")),
                ):
                    with self.assertRaisesRegex(ValueError, "Recipient 2 is your own session") as caught:
                        app.main()
                    self.assertEqual(stream.tell(), 0)
                    self.assertEqual(err.getvalue() + out.getvalue(), "")
                    for private in (CLAUDE, CODEX, WORKER, BUSY, "Private question"):
                        self.assertNotIn(private, str(caught.exception))
        app.registry.assert_not_called()
        app.roster.assert_not_called()

    def test_claude_identity_blocks_direct_send_but_does_not_identify_the_browser(self):
        with patch.dict(os.environ, CLAUDE_CODE_SESSION_ID=CLAUDE, CLAUDE_SESSION_ID=BUSY):
            for current in (CLAUDE, BUSY):
                with self.subTest(current=current), self.assertRaisesRegex(ValueError, "own session"):
                    app.send([CODEX, current], "hello")
            app.roster.assert_not_called()
            app.codex.enqueue.assert_not_called()
            with patch.object(app, "_deliver", return_value=[]) as deliver:
                app.send([CODEX, CLAUDE], "hello", from_browser=True, team=TEAM)
                deliver.assert_called_once()
                self.assertIsNone(deliver.call_args.args[2])

    def test_claude_code_session_id_is_not_forwarded_to_another_recipient(self):
        app.codex.enqueue.return_value = {"tag": "receipt"}
        with patch.dict(os.environ, CLAUDE_CODE_SESSION_ID=CLAUDE):
            self.cli("send", CODEX, text="hello")
        app.codex.enqueue.assert_called_once_with(CODEX, "hello", sender=None)

    def test_bind_current_thread_and_explicit_unbind(self):
        with (
            patch.dict(os.environ, CODEX_THREAD_ID=CODEX),
            patch.object(app, "bind", return_value={"id": CODEX}) as bind,
        ):
            self.cli("bind")
            bind.assert_called_once_with(CODEX, None)
            self.cli("unbind", CODEX)
            bind.assert_called_with(CODEX, "", True)

    def test_bind_explains_missing_or_invalid_id_before_touching_config(self):
        for current, args in (
            (None, ()), ("", ()), ("private-invalid-value", ()),
            (CODEX, ("FULL_UUID",)), (CODEX, ("private-invalid-value",)),
        ):
            with self.subTest(current=current, args=args), patch.dict(os.environ):
                if current is None:
                    os.environ.pop("CODEX_THREAD_ID", None)
                else:
                    os.environ["CODEX_THREAD_ID"] = current
                with self.assertRaises(ValueError) as caught:
                    self.cli("bind", *args)
                message = str(caught.exception)
                self.assertIn("CODEX_THREAD_ID", message)
                self.assertIn("discover", message)
                self.assertIn("bind FULL_UUID", message)
                self.assertNotIn("private-invalid-value", message)
                self.assertNotIn(CODEX, message)
        app.config.assert_not_called()
        app.registry.assert_not_called()
        app.codex.list_threads.assert_not_called()
        app.codex.enqueue.assert_not_called()

    def test_bind_explicit_id_wins_over_environment(self):
        with (
            patch.dict(os.environ, CODEX_THREAD_ID=BUSY),
            patch.object(app, "bind", return_value={"id": CODEX}) as bind,
        ):
            self.cli("bind", CODEX, "Review")
            bind.assert_called_once_with(CODEX, "Review")

    def test_group_preserves_target_order_and_individual_outcomes(self):
        app.codex.enqueue.return_value = {"tag": "ticket"}
        app.claude.send.return_value = dict(id=CLAUDE, status="submitted")
        app.workers.send.side_effect = OSError("private")
        result = self.cli("send", BUSY, CLAUDE, CODEX, WORKER, text="更新进度？\n")
        self.assertEqual([r["id"] for r in result], [BUSY, CLAUDE, CODEX, WORKER])
        self.assertEqual(
            [r["status"] for r in result], ["blocked", "submitted", "queued", "unconfirmed"]
        )
        self.assertNotIn("private", str(result))
        app.codex.enqueue.assert_called_once_with(CODEX, "更新进度？", sender=None)
        app.claude.send.assert_called_once()

    def test_team_checks_all_sources_even_when_all_members_are_codex(self):
        second = dict(TEAM[1], provider="codex")
        app.registry.return_value = {CODEX: "Review", CLAUDE: "Review"}
        app.roster.return_value = [ROWS[0], dict(second, canSend=True), ROWS[1]]
        with self.assertRaises(ValueError):
            app.send([CODEX, CLAUDE], "hi", team=[TEAM[0], second])
        app.roster.assert_called_once_with()
        app.codex.enqueue.assert_not_called()
        app.claude.send.assert_not_called()

    def test_team_preflight_blocks_every_delivery_if_last_member_changed(self):
        for change in (
            {"id": BUSY},  # same name, different UUID
            {"provider": "worker"},
            {"name": "Review "},
            {"canSend": False},
            {"canSend": 1},
            {"status": "offline"},
        ):
            app.roster.return_value = [ROWS[0], dict(ROWS[1], **change)]
            with self.subTest(change=change), self.assertRaises(ValueError):
                app.send([CODEX, CLAUDE], "hi", team=TEAM)
        app.codex.enqueue.assert_not_called()
        app.workers.send.assert_not_called()
        app.claude.send.assert_not_called()

    def test_team_requires_ordered_complete_identities(self):
        first, second = TEAM
        for team in (
            None,
            {},
            [],
            [first],
            [first, second, second],
            [second, first],
            [first, None],
            [first, dict(second, id=CLAUDE[:8])],
            [first, dict(second, name=None)],
            [first, dict(second, provider=[])],
            [first, dict(second, canSend=True)],
            [first, {"id": CLAUDE, "provider": "claude"}],
        ):
            with self.subTest(team=team), self.assertRaises(ValueError):
                app.send([CODEX, CLAUDE], "hi", team=team)
        with self.assertRaises(ValueError):
            app.send([CODEX], "hi", team=[first])
        with self.assertRaises(ValueError):
            app.send([CODEX, CODEX], "hi", team=[first, first])
        app.roster.assert_not_called()
        app.codex.enqueue.assert_not_called()
        app.claude.send.assert_not_called()

    def test_team_same_names_route_by_id_and_recheck_next_time(self):
        app.codex.enqueue.return_value = {"tag": "receipt"}
        app.claude.send.side_effect = ValueError("private terminal output")
        app.roster.side_effect = [list(reversed(ROWS)), [ROWS[0]]]
        result = app.send([CODEX, CLAUDE], "hi", from_browser=True, team=TEAM)
        self.assertEqual([r["id"] for r in result], [CODEX, CLAUDE])
        self.assertEqual([r["status"] for r in result], ["queued", "blocked"])
        self.assertNotIn("private", str(result))
        with self.assertRaises(ValueError):
            app.send([CODEX, CLAUDE], "hi", from_browser=True, team=TEAM)
        app.codex.enqueue.assert_called_once_with(CODEX, "hi", sender=None)
        app.claude.send.assert_called_once()
        self.assertEqual(app.claude.send.call_args.args[0], ROWS[1])

    def test_validate_all_targets_and_message_before_sending(self):
        for args in [(CODEX, CODEX), (CODEX, "unknown"), (CODEX, "--sender", CODEX)]:
            with self.subTest(args=args), self.assertRaises(ValueError):
                self.cli("send", *args, text="hello")
        for text in ("", "   ", "/command", "!shell", "two\nlines", "x" * 501):
            with self.subTest(length=len(text)), self.assertRaises(ValueError):
                self.cli("send", CODEX, text=text)
        with patch.dict(os.environ, CODEX_THREAD_ID=CODEX), self.assertRaises(ValueError):
            app.send([CODEX], "hello")
        app.codex.enqueue.assert_not_called()

    def test_cli_roster_mismatch_identifies_the_recipient_before_any_delivery(self):
        app.registry.return_value = {}
        for command in ("ask", "send"):
            for rows, reason in [
                ([ROWS[1]], "missing"),
                (ROWS + [dict(ROWS[2], id=CODEX)], "multiple"),
            ]:
                with self.subTest(command=command, reason=reason):
                    app.roster.return_value = rows
                    with (
                        patch.object(app, "_deliver") as deliver,
                        patch.object(app, "bind") as bind,
                        self.assertRaises(ValueError) as error,
                    ):
                        self.cli(command, CLAUDE, CODEX, text="private question")
                    deliver.assert_not_called()
                    bind.assert_not_called()
                    message = str(error.exception)
                    self.assertIn("Nothing sent. Recipient 2", message)
                    self.assertIn(reason, message)
                    self.assertIn(f"{app._PYTHON} pipyard.py list", message)
                    self.assertEqual("bind --help" in message, reason == "missing")
                    for private in (CLAUDE, CODEX, "Review", "private"):
                        self.assertNotIn(private, message)

    def test_missing_receipt_owner_or_dashboard_target_keeps_the_original_error(self):
        app.claude.inventory.return_value = []
        app.roster.return_value = []
        with self.assertRaisesRegex(ValueError, "^Unknown or ambiguous agent"):
            self.cli("wait", CLAUDE, "abcdef012345:42", "--timeout", "0")
        with self.assertRaisesRegex(ValueError, "^Unknown or ambiguous agent"):
            app.send([CLAUDE], "hello", from_browser=True)

    def test_sender_and_message_at_limit(self):
        app.codex.enqueue.return_value = {"tag": "receipt"}
        self.cli("send", CODEX, "--sender", CLAUDE, text="好" * 500 + "\n")
        app.codex.enqueue.assert_called_once_with(CODEX, "好" * 500, sender=CLAUDE)

    def test_wait_routes_receipts_without_sending(self):
        app.codex.wait_for.return_value = app.claude.wait_for.return_value = {}
        app.workers.wait.return_value = {}
        self.cli("wait", CODEX, "b" * 16, "--timeout", "0")
        self.cli("wait", CLAUDE, "abcdef012345:42", "--timeout", "1")
        self.cli("wait", WORKER, "a" * 32, "--timeout", "2")
        app.codex.wait_for.assert_called_once_with(CODEX, "b" * 16, 0, historical=True)
        app.claude.wait_for.assert_called_once_with(ROWS[1], "abcdef012345", 42, 1)
        app.claude.inventory.assert_called_once_with(with_routes=False)
        app.workers.wait.assert_called_once_with(WORKER, "a" * 32, 2)
        app.codex.enqueue.assert_not_called()
        app.claude.send.assert_not_called()
        app.workers.send.assert_not_called()

    def test_wait_help_gives_a_single_check_with_the_original_receipt(self):
        launcher = "py -3" if sys.platform == "win32" else "python3"
        with (
            patch.object(sys, "argv", ["pipyard.py", "wait", "--help"]),
            patch.object(app, "_reply_target") as target,
            redirect_stdout(StringIO()) as out,
            self.assertRaises(SystemExit) as exit_status,
        ):
            app.main()
        self.assertEqual(exit_status.exception.code, 0)
        target.assert_not_called()
        app.codex.wait_for.assert_not_called()
        help_text = " ".join(out.getvalue().split())
        self.assertIn("default 90", help_text)
        self.assertIn("same row", help_text)
        prefix = f"{launcher} pipyard.py "
        examples = [line.strip() for line in out.getvalue().splitlines() if line.strip().startswith(prefix)]
        self.assertEqual(examples, [prefix + "wait FULL_UUID RECEIPT --timeout 0"])
        tag = "a" * 16
        app.codex.wait_for.return_value = dict(id=CODEX, tag=tag, status="observed")
        args = examples[0].removeprefix(prefix).replace("FULL_UUID", CODEX).replace("RECEIPT", tag)
        self.assertEqual(self.cli(*args.split())["status"], "observed")
        app.codex.wait_for.assert_called_once_with(CODEX, tag, 0, historical=True)
        app.codex.enqueue.assert_not_called()

    def test_wait_rejects_placeholders_before_looking_up_private_data(self):
        with patch.object(app, "_reply_target") as target:
            for sid, receipt, reason in (
                ("FULL_UUID", "RECEIPT", "Full UUID"),
                ("private-id", "a" * 16, "Full UUID"),
                (CODEX, "RECEIPT", "Invalid receipt"),
                (BUSY, "private-tag", "Invalid receipt"),
            ):
                with self.subTest(reason=reason), self.assertRaises(ValueError) as error:
                    self.cli("wait", sid, receipt, "--timeout", "0")
                message = str(error.exception)
                self.assertIn(reason, message)
                self.assertIn("same row", message)
                self.assertNotIn(sid, message)
                self.assertNotIn(receipt, message)
            target.assert_not_called()
        app.registry.assert_not_called()
        app.codex.wait_for.assert_not_called()
        app.claude.inventory.assert_not_called()
        app.workers.wait.assert_not_called()

    def test_wait_after_codex_unbind_points_to_original_thread_without_resending(self):
        tag = "c" * 16
        app.registry.return_value = {}
        with patch.object(app, "bind") as bind, self.assertRaises(ValueError) as error:
            self.cli("wait", CODEX, tag, "--timeout", "0")
        message = str(error.exception)
        for hint in ("not registered", "Codex", "same row", "original thread", "Do not resend"):
            self.assertIn(hint, message)
        for private in (CODEX, tag, "Review"):
            self.assertNotIn(private, message)
        bind.assert_not_called()
        app.codex.wait_for.assert_not_called()
        app.codex.enqueue.assert_not_called()
        app.claude.send.assert_not_called()
        app.workers.send.assert_not_called()

    def test_wait_rejects_invalid_polling_window_before_reading_inbox(self):
        with patch.object(app, "_reply_target") as target:
            for seconds in ("-1", "601"):
                with self.subTest(seconds=seconds), self.assertRaisesRegex(ValueError, "--timeout 0"):
                    self.cli("wait", CODEX, "a" * 16, "--timeout", seconds)
            target.assert_not_called()
        app.codex.wait_for.assert_not_called()

    def test_send_requires_live_dashboard(self):
        with patch.object(village, "ThreadingHTTPServer") as server, self.assertRaises(ValueError):
            self.cli("serve", "--send")
        server.assert_not_called()

    def test_dashboard_access_help_shows_a_read_only_command(self):
        launcher = "py -3" if sys.platform == "win32" else "python3"
        with (
            patch.object(village, "serve") as serve,
            patch.object(sys, "argv", ["pipyard.py", "serve", "--help"]),
            redirect_stdout(StringIO()) as out,
            self.assertRaises(SystemExit) as exit_status,
        ):
            app.main()
        self.assertEqual(exit_status.exception.code, 0)
        serve.assert_not_called()
        app.roster.assert_not_called()
        lines = [s.strip() for s in out.getvalue().splitlines() if s.strip().startswith(launcher)]
        self.assertEqual(lines, [f"{launcher} pipyard.py serve --live --open"])
        self.assertIn("read-only", out.getvalue())

    def test_dashboard_access_requires_explicit_send(self):
        for flag in ("--s", "--se", "--sen"):
            with (
                self.subTest(flag=flag),
                patch.object(village, "serve") as serve,
                patch.object(sys, "argv", ["pipyard.py", "serve", "--live", "--open", flag]),
                redirect_stderr(StringIO()) as err,
            ):
                with self.assertRaises(SystemExit) as exit_status:
                    app.main()
                self.assertEqual(exit_status.exception.code, 2)
                self.assertIn("--send", err.getvalue())
                self.assertIn("read-only", err.getvalue())
                serve.assert_not_called()

    def test_dashboard_access_keeps_the_filter_separate_from_sending(self):
        for extra in ([], ["--send"]):
            with (
                self.subTest(extra=extra),
                patch.object(village, "_serve") as launch,
                patch.object(sys, "argv", ["pipyard.py", "serve", "--live", "--working-codex", *extra]),
            ):
                app.main()
                launch.assert_called_once()
                args = launch.call_args.args[0]
                self.assertTrue(args.live and args.working_codex)
                self.assertEqual(args.send, bool(extra))

    def test_help_on_redirected_ascii_output(self):
        for command, flag in (([], "serve"), (["ask"], "--practice")):
            with (
                self.subTest(command=command),
                patch.object(sys, "argv", ["pipyard.py", *command, "--help"]),
                TextIOWrapper(BytesIO(), encoding="ascii") as out,
                redirect_stdout(out),
            ):
                with self.assertRaises(SystemExit) as exit_status:
                    app.main()
                self.assertEqual(exit_status.exception.code, 0)
                out.flush()
                self.assertIn(flag, out.buffer.getvalue().decode("ascii"))

    def test_dashboard_starts_on_legacy_stdout_and_only_prints_link_if_needed(self):
        token = "synthetic-dashboard".ljust(43, "x")
        url = "http://127.0.0.1:8080/#local=" + token
        for encoding, opened in (("gbk", True), ("ascii", False)):
            with (
                self.subTest(encoding=encoding),
                patch.object(sys, "argv", ["pipyard.py", "serve", "--live", "--open"]),
                patch.object(village, "ThreadingHTTPServer") as server,
                patch.object(village.webbrowser, "open", return_value=opened) as browser,
                patch.object(village.secrets, "token_urlsafe", return_value=token),
                TextIOWrapper(BytesIO(), encoding=encoding) as out,
                redirect_stdout(out),
            ):
                instance = server.return_value.__enter__.return_value
                instance.server_port = 8080
                app.main()
                browser.assert_called_once_with(url)
                instance.serve_forever.assert_called_once_with()
                banner, *extra = out.buffer.getvalue().decode(encoding).splitlines()
                self.assertIn("Ctrl+C", banner)
                self.assertNotIn(token, banner)
                self.assertEqual(extra, [] if opened else [url])

    def test_codex_discovery_options_require_live_dashboard(self):
        with patch.object(village, "ThreadingHTTPServer") as server:
            for option in ("--recent-codex", "--active-codex", "--working-codex"):
                for flags in ([], ["--practice"], ["--practice", "--live"]):
                    with (
                        self.subTest(option=option, flags=flags),
                        self.assertRaisesRegex(ValueError, option),
                    ):
                        self.cli("serve", option, *flags)
            server.assert_not_called()

    def test_ask_dispatches_once_then_checks_original_receipts(self):
        tag = "a" * 16
        marker = "abcdef012345:42"
        token = "b" * 32
        sender = "00000000-0000-4000-8000-000000000100"
        app.codex.enqueue.return_value = {"tag": tag}
        app.codex.wait_for.return_value = dict(id=CODEX, status="observed", tag=tag)
        app.claude.send.return_value = dict(id=CLAUDE, status="submitted", receipt=marker)
        app.claude.wait_for.return_value = dict(
            id=CLAUDE, status="answered", reply="Ready", receipt=marker
        )
        app.workers.send.return_value = dict(id=WORKER, status="queued", receipt=token)
        app.workers.wait.return_value = dict(id=WORKER, status="failed")
        rows = self.cli(
            "ask",
            CODEX,
            BUSY,
            CLAUDE,
            WORKER,
            "--sender",
            sender,
            "--timeout",
            "0",
            text="进度？\n",
        )
        self.assertEqual([r["status"] for r in rows], ["observed", "blocked", "answered", "failed"])
        self.assertEqual([r.get("receipt") for r in rows], [tag, None, marker, token])
        self.assertEqual(rows[2]["reply"], "Ready")
        app.codex.enqueue.assert_called_once_with(CODEX, "进度？", sender=sender)
        app.claude.send.assert_called_once()
        app.workers.send.assert_called_once_with(WORKER, "进度？")
        app.codex.wait_for.assert_called_once_with(CODEX, tag, 0)
        app.claude.wait_for.assert_called_once_with(ROWS[1], "abcdef012345", 42, 0)
        app.workers.wait.assert_called_once_with(WORKER, token, 0)

    def test_ask_rejects_unsafe_arguments_before_delivery(self):
        with patch.object(app, "_practice_ask") as practice_ask, redirect_stderr(StringIO()):
            for args in [
                (),
                ("--practice", CODEX),
                ("--practice", "--sender", CODEX),
                (CODEX, "--timeout", "-1"),
                (CODEX, "--timeout", "601"),
            ]:
                with self.subTest(args=args), self.assertRaises(SystemExit):
                    self.cli("ask", *args, text="test")
            practice_ask.assert_not_called()
        for args, text in [
            ((CODEX,), "two\nlines"),
            ((CODEX, CODEX), "test"),
            ((CODEX, "--sender", CODEX), "test"),
            ((CODEX, "unknown"), "test"),
        ]:
            with self.subTest(args=args), self.assertRaises(ValueError):
                self.cli("ask", *args, text=text)
        app.codex.enqueue.assert_not_called()
        app.workers.send.assert_not_called()
        app.claude.send.assert_not_called()

    def test_interactive_ask_reads_one_line_and_keeps_stdout_json(self):
        terminal = StringIO("One question\nAnother line\n")
        terminal.isatty = lambda: True
        output = StringIO()
        with (
            patch.object(sys, "stdin", terminal),
            patch.object(sys, "argv", ["pipyard.py", "ask", CODEX]),
            patch.object(app, "ask", return_value=[{"status": "blocked"}]) as ask,
            redirect_stderr(StringIO()),
            redirect_stdout(output),
        ):
            app.main()
        ask.assert_called_once_with([CODEX], "One question", None, timeout=60)
        self.assertEqual(terminal.read(), "Another line\n")
        self.assertEqual(json.loads(output.getvalue()), [{"status": "blocked"}])

    def test_interactive_send_enter_delivers_once_without_waiting(self):
        terminal = StringIO("已收到 🌱\n")
        terminal.isatty = lambda: True
        terminal.read = Mock(side_effect=AssertionError("Do not wait for EOF in a terminal"))
        out, err = StringIO(), StringIO()
        ticket = dict(id=CODEX, status="queued", receipt="private")
        with (
            patch.object(sys, "argv", ["pipyard.py", "send", CODEX, "--sender", WORKER]),
            patch.object(sys, "stdin", terminal),
            patch.object(app, "send", return_value=[ticket]) as send,
            patch.object(app, "wait") as wait,
            redirect_stdout(out),
            redirect_stderr(err),
        ):
            app.main()
        send.assert_called_once_with([CODEX], "已收到 🌱", WORKER)
        wait.assert_not_called()
        self.assertEqual(json.loads(out.getvalue()), [ticket])
        self.assertIn("Enter sends", err.getvalue())
        self.assertNotIn("private", err.getvalue())

    def test_ask_and_send_accept_one_crlf_without_changing_the_message(self):
        for command in ("ask", "send"):
            for text in (" Review seat 6 ", "Review /src/main.py!", "评" * 499 + "🌱"):
                with (
                    self.subTest(command=command, size=len(text)),
                    patch.object(app, "_deliver", return_value=[]) as deliver,
                ):
                    self.cli(command, CODEX, CLAUDE, text=text + "\r\n")
                    deliver.assert_called_once()
                    self.assertEqual(deliver.call_args.args[1], {CODEX: text, CLAUDE: text})

    def test_ask_and_send_reject_trailing_input_before_dispatch(self):
        with patch.object(app, "_deliver") as deliver:
            for command in ("ask", "send"):
                for raw in (
                    "x\r", "x\r\r\n", "x\r\ny", "x" * 500 + "\r\nz", "x" * 501 + "\r\n",
                    "", "\r\n", " \r\n", "/run\r\n", " !run\r\n",
                ):
                    with self.subTest(command=command, tail=raw[-6:]), self.assertRaisesRegex(ValueError, "500"):
                        self.cli(command, CODEX, text=raw)
            deliver.assert_not_called()
        app.roster.assert_not_called()

    def test_ask_and_send_explain_leading_commands_without_echoing_the_note(self):
        for command in ("ask", "send"):
            for prefix in ("/", "  !"):
                with self.subTest(command=command, prefix=prefix):
                    with self.assertRaises(ValueError) as exc:
                        self.cli(command, CODEX, text=prefix + "private-draft\n")
                    message = str(exc.exception)
                    self.assertIn("/ or !", message)
                    self.assertIn("Review /src/main.py", message)
                    self.assertNotIn("private-draft", message)
        app.registry.assert_not_called()
        app.roster.assert_not_called()

    def test_send_pipe_rejects_extra_lines_without_sending_the_first(self):
        with redirect_stderr(StringIO()) as err:
            for text in ("first\nsecond\n", "first\n\n", "x" * 501, "\n"):
                with self.subTest(text=text), self.assertRaises(ValueError):
                    self.cli("send", CODEX, text=text)
            app.codex.enqueue.assert_not_called()
            app.codex.enqueue.return_value = {"tag": "ticket"}
            rows = self.cli("send", CODEX, text="x" * 500 + "\n")
        app.codex.enqueue.assert_called_once_with(CODEX, "x" * 500, sender=None)
        self.assertEqual(rows[0]["receipt"], "ticket")
        self.assertEqual(err.getvalue(), "")


class LocalDashboard(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        config = patch.object(app, "CONFIG", Path(tmp.name))
        config.start()
        self.addCleanup(config.stop)
        self.api = Mock(spec=["public", "roster", "send", "wait", "inbox"])
        self.api.public.side_effect = app.public
        self.api.roster.return_value = ROWS
        self.api.send.return_value = [dict(id=CODEX, status="queued", receipt="ticket")]
        self.api.wait.return_value = dict(status="answered", reply="OK")
        self.live = village.handler(self.api, "example", True)
        self.read_only = village.handler(self.api, "example", False)
        self.demo = village.handler(self.api, None, False)

    def post(self, path, data=None, *, handler=None, headers=None):
        body = json.dumps(data or {}).encode()
        fields = {
            "Host": "127.0.0.1:8080",
            "Origin": "http://127.0.0.1:8080",
            "Content-Type": "application/json",
            "Authorization": "Bearer example",
            "Content-Length": str(len(body)),
        }
        fields.update(headers or {})
        lines = [f"POST /api/{path} HTTP/1.0", *(f"{k}: {v}" for k, v in fields.items())]
        response = self.request(handler or self.live, lines, body)
        return response.status, json.loads(response.read())

    def request(self, handler, lines, body=b""):
        source = BytesIO(("\r\n".join(lines) + "\r\n\r\n").encode() + body)
        sink = BytesIO()
        sock = SimpleNamespace(makefile=lambda *args: source, sendall=sink.write)
        handler(sock, ("127.0.0.1", 1234), SimpleNamespace(server_port=8080))
        response = HTTPResponse(SimpleNamespace(makefile=lambda *args: BytesIO(sink.getvalue())))
        response.begin()
        self.assertEqual(response.getheader("Cache-Control"), "no-store")
        return response

    def test_live_index_marks_both_modes_without_exposing_the_token(self):
        token = "synthetic-credential".ljust(43, "x")
        for writable in (True, False):
            live = village.handler(self.api, token, writable)
            for path in ("/", "/index.html", "/?lang=zh"):
                with self.subTest(writable=writable, path=path):
                    response = self.request(live, [f"GET {path} HTTP/1.0", "Host: 127.0.0.1:8080"])
                    self.assertEqual(response.status, 200)
                    self.assertIn("default-src 'self'", response.getheader("Content-Security-Policy"))
                    html = response.read()
                    self.assertIn(b"<body data-live-only>", html)
                    self.assertIn(b'./app.js', html)
                    self.assertNotIn(token.encode(), html)
                    self.assertNotIn(b"Enable JavaScript to play", html)
        self.api.roster.assert_not_called()

    def test_only_the_bundled_demo_skips_the_download_step(self):
        original = (village.ROOT / "index.html").read_bytes()
        self.assertIn(b'<div id="launch-download">', original)
        self.assertIn(b'<div id="launch-reuse" hidden>', original)
        for path in ("/", "/index.html", "/?lang=zh"):
            with self.subTest(path=path):
                response = self.request(self.demo, [f"GET {path} HTTP/1.0", "Host: 127.0.0.1:8080"])
                page = response.read()
                self.assertIn(b'<div id="launch-download" hidden>', page)
                self.assertIn(b'<div id="launch-reuse">', page)
                restored = page.replace(b'launch-download" hidden>', b'launch-download">')
                self.assertEqual(restored.replace(b'launch-reuse">', b'launch-reuse" hidden>'), original)
        practice = village.handler(self.api, "practice-token", True, practice=True)
        for handler in (self.live, self.read_only, practice):
            response = self.request(handler, ["GET / HTTP/1.0", "Host: 127.0.0.1:8080"])
            self.assertIn(b'<div id="launch-reuse" hidden>', response.read())
        self.api.roster.assert_not_called()
        self.api.send.assert_not_called()

    def test_practice_index_identifies_the_mode_even_without_a_fragment(self):
        # A copied address can omit the fragment. The server never receives it.
        token = "synthetic-practice".ljust(43, "x")
        practice = village.handler(self.api, token, True, practice=True)
        for path in ("/", "/index.html", "/?lang=zh", "/index.html?retry=1"):
            with self.subTest(path=path):
                response = self.request(practice, [f"GET {path} HTTP/1.0", "Host: 127.0.0.1:8080"])
                self.assertEqual(response.status, 200)
                html = response.read()
                self.assertIn(b"<body data-practice-only>", html)
                self.assertNotIn(b"data-live-only", html)
                self.assertNotIn(token.encode(), html)
                fallback = html.split(b"<noscript>")[1].split(b"</noscript>")[0]
                self.assertIn(b"practice", fallback)
                self.assertNotIn(b"scripted demo", fallback)
        self.api.roster.assert_not_called()
        self.api.send.assert_not_called()

    def test_discussion_links_only_open_a_scripted_room_on_demo_servers(self):
        practice = village.handler(self.api, "practice-token", True, practice=True)
        for path in ("guide.html", "roll-call.html"):
            for mode, handler in (
                ("demo", self.demo),
                ("read-only", self.read_only),
                ("live", self.live),
                ("practice", practice),
            ):
                with self.subTest(path=path, mode=mode):
                    response = self.request(
                        handler, [f"GET /{path} HTTP/1.0", "Host: 127.0.0.1:8080"]
                    )
                    self.assertEqual(response.status, 200)
                    html = response.read()
                    if mode == "demo":
                        self.assertEqual(html, (village.ROOT / path).read_bytes())
                    else:
                        # Even the logo and plain map links would reopen the wrong dashboard.
                        self.assertNotIn(b'href="./#', html)
                        self.assertNotIn(b'href="./"', html)
                        self.assertIn(b'href="./guide.html"', html)
                        for lang, count in (("en", 7), ("zh", 6)):
                            target = f'href="./guide.html#demo-{lang}"'.encode()
                            self.assertEqual(html.count(target), count if path == "guide.html" else 1)
                            if path == "guide.html":
                                self.assertIn(f'id="demo-{lang}"'.encode(), html)
        self.api.roster.assert_not_called()
        self.api.send.assert_not_called()

    def test_live_static_files_still_require_allowed_host_and_path(self):
        for path, host in (("/", "localhost:8080"), ("/../pipyard.py", "127.0.0.1:8080")):
            response = self.request(self.live, [f"GET {path} HTTP/1.0", f"Host: {host}"])
            self.assertEqual(response.status, 404)
        for path in ("app.js", "app.js?v=2", "style.css?v=2"):
            with self.subTest(path=path):
                response = self.request(
                    self.live, [f"GET /{path} HTTP/1.0", "Host: 127.0.0.1:8080"]
                )
                asset = village.ROOT / path.partition("?")[0]
                self.assertEqual(response.status, 200)
                self.assertEqual(response.read(), asset.read_bytes())

    def test_demo_and_unrecognized_clients_cannot_read_roster(self):
        self.assertEqual(self.post("roster", handler=self.demo)[0], 403)
        for fields in (
            {"Authorization": ""},
            {"Origin": "http://localhost:8080"},
            {"Host": "localhost:8080"},
            {"Content-Type": "text/plain"},
        ):
            with self.subTest(fields=fields):
                self.assertEqual(self.post("roster", headers=fields)[0], 403)
        self.api.roster.assert_not_called()

    def test_restart_rejects_the_previous_link_before_reading_or_sending(self):
        self.assertEqual(self.post("roster")[0], 200)
        restarted = village.handler(self.api, "new-local-link", True)
        self.api.reset_mock()
        for path in ("roster", "last", "wait", "send"):
            with self.subTest(path=path):
                self.assertEqual(self.post(path, handler=restarted), (403, {}))
        self.api.roster.assert_not_called()
        self.api.wait.assert_not_called()
        self.api.send.assert_not_called()
        headers = {"Authorization": "Bearer new-local-link"}
        self.assertEqual(self.post("roster", handler=restarted, headers=headers)[0], 200)

    def test_read_only_shows_public_roster_and_disables_messaging(self):
        status, data = self.post("roster", handler=self.read_only)
        self.assertEqual(status, 200)
        self.assertFalse(data["writable"])
        self.assertEqual(data["agents"], app.public(ROWS))
        for path in ("send", "wait"):
            self.assertEqual(self.post(path, handler=self.read_only)[0], 403)
        self.api.send.assert_not_called()
        self.api.wait.assert_not_called()

    def test_recent_codex_is_only_used_for_authenticated_roster(self):
        sid = "00000000-0000-4000-8000-000000000099"
        extra = dict(id=sid, provider="codex", name="Review", recent=True, canSend=False)
        with (
            patch("recent_codex.RecentCodex") as cache,
            patch.object(app, "roster", return_value=ROWS),
            patch.object(app, "registry", return_value={CODEX: "Review"}),
            patch.object(app.codex, "enqueue") as enqueue,
        ):
            for option in ("recent_codex", "active_codex", "working_codex"):
                for token, practice in [(None, False), ("example", True)]:
                    with self.assertRaises(ValueError):
                        village.handler(app, token, False, practice=practice, **{option: True})
            cache.return_value.augment.return_value = ROWS + [dict(extra, preview="private")]
            live = village.handler(app, "example", True, recent_codex=True)
            bad = {"Authorization": "Bearer wrong"}
            self.assertEqual(self.post("roster", handler=live, headers=bad)[0], 403)
            self.post("roster", handler=self.live)
            cache.return_value.augment.assert_not_called()
            for _ in range(2):
                code, result = self.post("roster", handler=live)
                self.assertEqual(code, 200)
                self.assertEqual(result["agents"], app.public(ROWS) + [extra])
            cache.assert_called_once_with(ttl=24, background=True)
            self.assertEqual(self.post("last", {"id": sid}, handler=live)[0], 400)
            body = {"ids": [CODEX, sid], "text": "status"}
            self.assertEqual(self.post("send", body, handler=live)[0], 400)
            self.assertEqual(self.post("wait", {"id": sid, "receipt": "x"}, handler=live)[0], 403)
            self.assertEqual(cache.return_value.augment.call_count, 2)
            enqueue.assert_not_called()

    def test_codex_launch_filters_only_change_the_initial_view(self):
        token = "synthetic-dashboard".ljust(43, "x")
        auth = {"Authorization": "Bearer " + token}
        extra = dict(
            id="00000000-0000-4000-8000-000000000099",
            provider="codex",
            status="idle",
            recent=True,
            canSend=False,
        )
        for flags in (
            ["--recent-codex"],
            ["--active-codex"],
            ["--working-codex"],
            ["--recent-codex", "--send"],
            ["--active-codex", "--send"],
            ["--working-codex", "--send"],
            ["--active-codex", "--recent-codex", "--send"],
            ["--active-codex", "--working-codex"],
            ["--working-codex", "--recent-codex", "--active-codex", "--send"],
        ):
            argv = ["pipyard.py", "serve", "--live", *flags, "--open"]
            with (
                self.subTest(flags=flags),
                patch.dict(os.environ, CODEX_THREAD_ID=""),
                patch.object(sys, "argv", argv),
                patch.object(village, "ThreadingHTTPServer") as server,
                patch.object(village.webbrowser, "open") as browser,
                patch.object(village.secrets, "token_urlsafe", return_value=token),
                patch("recent_codex.RecentCodex") as cache,
                patch.object(app, "roster", return_value=ROWS),
                patch.object(app, "registry", return_value={CODEX: "Review"}),
                patch.object(app.codex, "enqueue") as enqueue,
                redirect_stdout(StringIO()),
            ):
                server.return_value.__enter__.return_value.server_port = 8080
                cache.return_value.augment.return_value = ROWS + [extra]
                app.main()
                browser.assert_called_once_with("http://127.0.0.1:8080/#local=" + token)
                live = server.call_args.args[1]
                html = self.request(live, ["GET / HTTP/1.0", "Host: 127.0.0.1:8080"]).read()
                self.assertNotIn(token.encode(), html)
                if "--working-codex" in flags:
                    self.assertIn(b"<body data-live-only data-active-codex data-working-codex>", html)
                elif "--active-codex" in flags:
                    self.assertIn(b"<body data-live-only data-active-codex>", html)
                else:
                    self.assertIn(b"<body data-live-only>", html)
                self.assertEqual(self.post("roster", handler=live)[0], 403)
                cache.return_value.augment.assert_not_called()
                code, data = self.post("roster", handler=live, headers=auth)
                self.assertEqual(code, 200)
                self.assertEqual(data["writable"], "--send" in flags)
                # The browser can reveal the idle row again without changing permissions.
                self.assertEqual(data["agents"], app.public(ROWS) + [extra])
                cache.assert_called_once_with(ttl=24, background=True)
                body = {"ids": [extra["id"]], "text": "question"}
                code, _ = self.post("send", body, handler=live, headers=auth)
                self.assertEqual(code, 400 if "--send" in flags else 403)
                enqueue.assert_not_called()

    def test_working_codex_keeps_full_counts_and_unregistered_threads_read_only(self):
        from recent_codex import RecentCodex

        threads = [
            dict(id=f"00000000-0000-4000-8000-{n:012d}", status=status)
            for n, status in enumerate(("busy", "active_hint", "waiting", "idle"), 10)
        ]
        with (
            patch("recent_codex.RecentCodex", return_value=RecentCodex(background=False)),
            patch("recent_codex.codex_inbound.list_threads", return_value=threads) as discover,
            patch.object(app, "roster", return_value=ROWS),
            patch.object(app, "registry", return_value={CODEX: "Review"}),
            patch.object(app.codex, "enqueue") as enqueue,
        ):
            live = village.handler(app, "example", True, working_codex=True)
            code, data = self.post("roster", handler=live)
            self.assertEqual(code, 200)
            discover.assert_called_once_with(50, hints=True)
            self.assertEqual(data["checks"]["codex"]["count"], 5)
            self.assertEqual(data["checks"]["codex"]["eligible"], 1)
            self.assertEqual(data["checks"]["codex"]["recent"], 4)
            rows = {r["id"]: r for r in data["agents"]}
            for row in app.public(ROWS):
                self.assertEqual(rows[row["id"]], row)
            for thread in threads:
                row = rows[thread["id"]]
                self.assertEqual(row["status"], thread["status"])
                self.assertFalse(row["canSend"])
            body = {"ids": [threads[0]["id"]], "text": "status"}
            self.assertEqual(self.post("send", body, handler=live)[0], 400)
            enqueue.assert_not_called()

    def test_wait_is_scoped_to_issued_receipt_and_recipient(self):
        key = {"id": CODEX, "receipt": "ticket"}
        self.assertEqual(self.post("wait", key)[0], 403)
        status, result = self.post("send", {"ids": [CODEX], "text": "status?"})
        self.assertEqual(status, 200)
        self.assertEqual(result[0]["receipt"], "ticket")
        self.api.send.assert_called_once_with([CODEX], "status?", from_browser=True)
        self.assertEqual(self.post("wait", dict(key, id=CLAUDE))[0], 403)
        self.assertEqual(self.post("wait", key), (200, {"status": "answered", "reply": "OK"}))
        self.api.wait.assert_called_once_with(CODEX, "ticket", 8)

    def test_manual_history_requires_an_issued_codex_receipt_and_an_explicit_request(self):
        key = dict(id=CODEX, receipt="a" * 16)
        self.api.send.return_value = [dict(key, status="queued")]
        self.assertTrue(self.post("roster")[1]["receiptHistory"])
        for handler in (self.read_only, village.handler(self.api, "example", True, practice=True)):
            self.assertNotIn("receiptHistory", self.post("roster", handler=handler)[1])
        self.assertEqual(self.post("wait", dict(key, historical=True))[0], 403)
        self.assertEqual(self.post("send", {"ids": [CODEX], "text": "hello"})[0], 200)
        self.assertEqual(self.post("wait", dict(key, historical=1))[0], 400)
        self.assertEqual(self.post("wait", dict(key, historical=True, id=CLAUDE))[0], 403)
        self.api.wait.assert_not_called()
        self.assertEqual(self.post("wait", key)[0], 200)
        self.api.wait.assert_called_once_with(CODEX, key["receipt"], 8)
        self.api.wait.reset_mock()
        self.assertEqual(self.post("wait", dict(key, historical=True))[0], 200)
        self.api.wait.assert_called_once_with(CODEX, key["receipt"], 8, historical=True)
        self.api.send.assert_called_once()

    def test_roster_advertises_inbox_capability_only_without_accessing_history(self):
        self.assertIn("inbox.js", village.ASSETS)
        self.assertIs(self.post("roster")[1]["inbox"], True)
        self.assertIs(self.post("roster")[1]["inboxRecheck"], True)
        practice = village.handler(self.api, "example", True, practice=True)
        legacy = SimpleNamespace(public=app.public, roster=self.api.roster)
        unsupported = village.handler(legacy, "example", True)
        for handler in (self.read_only, practice, unsupported):
            status, result = self.post("roster", handler=handler)
            self.assertEqual(status, 200)
            self.assertNotIn("inbox", result)
            self.assertNotIn("inboxRecheck", result)
            self.assertEqual(self.post("inbox", handler=handler)[0], 403)
        self.api.inbox.assert_not_called()

    def test_inbox_requires_authenticated_writable_live_access_and_fixed_queries(self):
        practice = village.handler(self.api, "example", True, practice=True)
        for handler in (self.demo, practice, self.read_only):
            self.assertEqual(self.post("inbox", handler=handler)[0], 403)
        for bad in ({"Authorization": "Bearer other"}, {"Origin": "https://example.org"}):
            self.assertEqual(self.post("inbox", headers=bad)[0], 403)
        for body in (
            {"key": None}, {"key": "a"*32, "enabled": True}, {"refresh": 1}, {"enabled": "yes"},
            {"recheck": "a"*32, "key": "b"*32}, {"recheck": True}, {"recheck": "a"*31},
            {"recheck": "a"*32, "receipt": "b"*16}, {"recheck": "x"*32},
            {"batch_replies": "a"*32}, {"batch": "a"*32}, {"find_question": "review"}, {"query": "review"},
            {"id": CODEX, "receipt": "ticket"}, {"clear": True}, {"background": False}, [1],
        ):
            self.assertEqual(self.post("inbox", body)[0], 400)
        self.api.inbox.assert_not_called()
        self.api.inbox.return_value = {"enabled": False, "entries": [], "checking": False}
        for body in ({}, {"key": "a"*32}, {"recheck": "b"*32},
                     {"enabled": True}, {"enabled": False}, {"refresh": True}):
            self.assertEqual(self.post("inbox", body)[0], 200)
            self.api.inbox.assert_called_with(background=True, **body)
        self.api.wait.assert_not_called()
        self.api.send.assert_not_called()

    def test_validation_failure_allows_next_send(self):
        self.api.send.side_effect = [ValueError("private"), []]
        payload = {"ids": [CODEX], "text": "status?"}
        status, error = self.post("send", payload)
        self.assertEqual(status, 400)
        self.assertNotIn("private", str(error))
        self.assertEqual(self.post("send", payload)[0], 200)

    def test_partial_practice_keeps_only_the_issued_receipt(self):
        import practice

        with practice.session() as api:
            handler = village.handler(api, "example", True, practice=True)
            ids = [row["id"] for row in api.roster()]
            queued = dict(id=ids[0], status="queued", receipt="a" * 32)
            with patch("workers.send", side_effect=[queued, OSError("private path")]) as send:
                status, results = self.post("send", dict(ids=ids, text="hi"), handler=handler)
            self.assertEqual(send.call_count, 2)
            self.assertEqual(status, 200)
            self.assertEqual(results, [queued, dict(id=ids[1], status="unconfirmed")])
            with patch("workers.wait", return_value={"status": "unconfirmed"}) as wait:
                for sid, expected in zip(ids, [200, 403]):
                    payload = dict(id=sid, receipt=queued["receipt"])
                    self.assertEqual(self.post("wait", payload, handler=handler)[0], expected)
                wait.assert_called_once_with(ids[0], queued["receipt"], 8, home=api.home)

    def test_team_is_live_only_and_ordinary_practice_is_unchanged(self):
        practice = village.handler(self.api, "example", True, practice=True)
        payload = {"ids": [CODEX, CLAUDE], "text": "status?"}
        for handler in (practice, self.read_only):
            self.assertEqual(self.post("send", dict(payload, team=TEAM), handler=handler)[0], 403)
        self.api.send.assert_not_called()
        self.assertEqual(self.post("send", payload, handler=practice)[0], 200)
        self.api.send.assert_called_once_with(payload["ids"], payload["text"], from_browser=True)
        self.api.send.return_value = [
            dict(id=CODEX, status="queued", receipt="ticket"),
            dict(id=CLAUDE, status="blocked", error="private", expected=TEAM[1]),
        ]
        status, results = self.post("send", dict(payload, team=TEAM))
        self.assertEqual(status, 200)
        self.assertEqual(results[0]["receipt"], "ticket")
        self.assertEqual(results[1], dict(id=CLAUDE, status="blocked"))
        self.api.send.assert_called_with(
            payload["ids"], payload["text"], from_browser=True, team=TEAM
        )

    def test_explicit_null_and_stale_team_never_fall_back_or_echo_data(self):
        live = village.handler(app, "example", True)
        payload = {"ids": [CODEX, CLAUDE], "text": "status?"}
        with (
            patch.object(app, "registry", return_value={}),
            patch.object(app, "roster", return_value=ROWS),
            patch.object(app, "codex") as codex,
            patch.object(app.claude, "send") as send,
        ):
            for team in (None, [TEAM[0], dict(TEAM[1], name="private expected name")]):
                status, data = self.post("send", dict(payload, team=team), handler=live)
                self.assertEqual(status, 400)
                self.assertEqual(data, {"code": "team_rejected"})
                self.assertNotIn("private", str(data))
                self.assertNotIn("Review", str(data))
            codex.enqueue.assert_not_called()
            send.assert_not_called()


if __name__ == "__main__":
    unittest.main()
