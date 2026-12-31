"""Synthetic discovery only. Never enumerate a developer's sessions or tools."""

from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

import pipyard as app

SID = "00000000-0000-4000-8000-000000000123"
TID = "00000000-0000-4000-8000-000000000124"
WORKER = dict(
    id=SID, name="private title", via="python", provider="worker", status="idle", canSend=True
)


class DiscoveryTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        for p in (
            patch.object(app, "CONFIG", self.root),
            patch.object(app, "REGISTRY", self.root / "threads.json"),
            patch.object(app, "activity", return_value="unknown"),
            patch.object(app.shutil, "which", return_value=None),
            patch.object(app.claude, "ROOT", self.root),
            patch.object(app.claude.terminals, "processes", return_value={}),
            patch.object(app.claude.terminals, "routes"),
            patch.object(app.workers, "roster", return_value=[]),
        ):
            p.start()
            self.addCleanup(p.stop)

    def test_doctor_reports_empty_sources_without_probing_terminals(self):
        result = app.doctor()
        self.assertEqual(result["codex"]["code"], "cli_missing")
        self.assertEqual(result["worker"]["count"], 0)
        self.assertEqual(result["claude"]["code"], "empty" if os.name == "posix" else "unsupported")
        app.claude.terminals.processes.assert_not_called()
        app.claude.terminals.routes.assert_not_called()

    def test_bind_without_a_label_preserves_registered_team_identity(self):
        def run(*args):
            with patch.object(sys, "argv", ["pipyard.py", "bind", *args]), redirect_stdout(StringIO()) as out:
                app.main()
            self.assertEqual(json.loads(out.getvalue()), {"id": SID, "status": "bound"})

        app.bind(TID, "Build")
        run(SID)
        self.assertEqual(app.registry()[SID], "My Codex")
        team = [dict(id=SID, provider="codex", name="评审"), dict(id=TID, provider="codex", name="Build")]
        app.shutil.which.return_value = "codex"
        with patch.object(app.claude, "inventory", return_value=[]):
            for args, current in (((SID,), TID), ((), SID)):
                with self.subTest(args=args), patch.dict(os.environ, CODEX_THREAD_ID=current):
                    run(SID, "评审")
                    with patch.object(Path, "replace", autospec=True, side_effect=Path.replace) as replace:
                        run(*args)
                    self.assertEqual(app.registry(), {SID: "评审", TID: "Build"})
                    replace.assert_not_called()
                    app._team_targets([SID, TID], team)

            with self.assertRaisesRegex(ValueError, "short display name"):
                run(SID, "")
            run(SID, "My Codex")
            self.assertEqual(app.registry(), {SID: "My Codex", TID: "Build"})
            with self.assertRaisesRegex(ValueError, "Team changed"):
                app._team_targets([SID, TID], team)

    def test_discover_limit_is_one_opt_in_read_with_no_registration(self):
        threads = [
            dict(id=f"00000000-0000-4000-8000-{i:012d}", name="Reviewer", preview="private",
                 path="/example", status={"type": "idle"})
            for i in range(1, 102)
        ]
        for args, size in (([], 20), (["--limit", "1"], 1), (["--limit", "50"], 50), (["--limit=100"], 100)):
            with (
                self.subTest(args=args),
                patch.object(app.codex, "_reader") as reader,
                patch.object(app.codex, "activity") as hint,
                patch.object(app, "bind") as bind,
                patch.object(app, "send") as send,
                patch.object(sys, "argv", ["pipyard.py", "discover", *args]),
                redirect_stdout(StringIO()) as out,
                redirect_stderr(StringIO()) as err,
            ):
                rpc = reader.return_value.__enter__.return_value
                # Even a server that over-returns must not expand the requested window.
                rpc.return_value = {"data": threads, "nextCursor": "more"}
                app.main()
                rpc.assert_called_once_with(
                    "thread/list", dict(limit=size, sortKey="updated_at", archived=False, currentAccountOnly=True)
                )
                self.assertEqual(json.loads(out.getvalue()), [
                    dict(id=t["id"], name="Reviewer", status="idle") for t in threads[:size]
                ])
                self.assertEqual(err.getvalue(), "")
                hint.assert_not_called()
                bind.assert_not_called()
                send.assert_not_called()

    def test_invalid_discovery_limit_stops_before_codex(self):
        with patch.object(app.codex, "_reader") as reader:
            for args in (["--limit", "0"], ["--limit", "101"], ["--limit", "1.5"], ["--l", "50"]):
                with (
                    self.subTest(args=args),
                    patch.object(sys, "argv", ["pipyard.py", "discover", *args]),
                    redirect_stderr(StringIO()),
                    self.assertRaises((ValueError, SystemExit)),
                ):
                    app.main()
            reader.assert_not_called()

    def test_discover_start_failure_gives_a_local_check_without_running_it(self):
        for command, path, failure, hint in (
            ("python3", None, FileNotFoundError("private"), "No runnable codex found on PATH"),
            ("py -3", "private/codex.exe", PermissionError("private"), "Found codex on PATH"),
        ):
            out = StringIO()
            with (
                self.subTest(command=command),
                patch.object(app, "_PYTHON", command),
                patch.object(sys, "argv", ["pipyard.py", "discover", "--limit", "50"]),
                patch.object(app.subprocess, "Popen", side_effect=failure) as launch,
                patch.object(app.subprocess, "run") as run,
                patch.object(app, "bind") as bind,
                patch.object(app, "send") as send,
                redirect_stdout(out),
            ):
                app.shutil.which.return_value = path
                with self.assertRaises(RuntimeError) as caught:
                    app.main()
                error = str(caught.exception)
                self.assertTrue(error.startswith("Cannot start codex app-server --stdio."))
                self.assertIn(hint, error)
                self.assertIn(f"{command} pipyard.py doctor --codex-cli", error)
                self.assertIn("retry", error)
                self.assertNotIn("private", error)
                self.assertEqual(out.getvalue(), "")
                launch.assert_called_once()
                self.assertEqual(launch.call_args.args[0], ["codex", "app-server", "--stdio"])
                run.assert_not_called()
                bind.assert_not_called()
                send.assert_not_called()

    def test_discover_timeout_is_not_reported_as_a_missing_cli(self):
        with (
            patch.object(sys, "argv", ["pipyard.py", "discover"]),
            patch.object(app.codex, "list_threads", side_effect=RuntimeError("Codex history lookup timed out.")),
            self.assertRaisesRegex(RuntimeError, r"^Codex history lookup timed out\.$"),
        ):
            app.main()
        app.shutil.which.assert_not_called()

    def cli_check(self, *responses):
        output = StringIO()
        with (
            patch.object(app, "roster", side_effect=AssertionError("Unexpected session scan")),
            patch.object(app.subprocess, "run", side_effect=responses) as run,
            patch.object(sys, "argv", ["pipyard.py", "doctor", "--codex-cli"]),
            redirect_stdout(output),
        ):
            app.main()
        commands = []
        for args, kwargs in run.call_args_list:
            commands.append(args[0])
            self.assertIs(kwargs["stdin"], subprocess.DEVNULL)
            self.assertIs(kwargs["stderr"], subprocess.DEVNULL)
            self.assertIs(kwargs["stdout"], subprocess.PIPE)
            self.assertGreater(kwargs["timeout"], 0)
        expected = [["codex", command, "--help"] for command in ("queue", "app-server")]
        self.assertEqual(commands, expected if responses else [])
        self.assertNotIn("private", output.getvalue())
        return json.loads(output.getvalue())

    def test_explicit_cli_check_uses_help_only(self):
        app.shutil.which.return_value = "codex"
        queue = subprocess.CompletedProcess(
            [], 0, "private\r\n  --thread <ID>\r\n  -m, --message <TEXT>\r\n"
        )
        server = subprocess.CompletedProcess([], 0, "  --stdio\n")
        self.assertEqual(
            self.cli_check(queue, server),
            {"queue": "flags_listed", "app-server": "flags_listed"},
        )
        # Similar options and examples in the description do not count as flag listings.
        old = subprocess.CompletedProcess([], 0, "Example: --message text\n  --message-file\n  --thread\n")
        self.assertEqual(
            self.cli_check(old, server),
            {"queue": "check_help", "app-server": "flags_listed"},
        )
        self.assertEqual(
            self.cli_check(queue, subprocess.CompletedProcess([], 0, "  --listen <URL>\n")),
            {"queue": "flags_listed", "app-server": "check_help"},
        )

    def test_cli_check_missing_or_unreadable_help_never_suggests_success(self):
        self.assertEqual(self.cli_check(), {"queue": "cli_missing", "app-server": "cli_missing"})
        app.shutil.which.return_value = "codex"
        for failure in (
            subprocess.CompletedProcess([], 2, "private\n  --thread\n  --message\n"),
            PermissionError("private"),
        ):
            self.assertEqual(
                self.cli_check(failure, subprocess.TimeoutExpired("private", 5)),
                {"queue": "help_unavailable", "app-server": "help_unavailable"},
            )

    def test_no_apple_events_when_process_has_no_matching_session(self):
        (self.root / "sessions").mkdir()
        app.claude.terminals.processes.return_value = {17: dict(birth="fake")}
        self.assertEqual(app.claude.inventory(), [])
        app.claude.terminals.routes.assert_not_called()

    @unittest.skipUnless(os.name == "posix", "Only POSIX terminals are discoverable")
    def test_routes_only_matched_sessions_and_keeps_their_panes(self):
        folder = self.root / "sessions"
        folder.mkdir()
        record = dict(
            pid=17,
            entrypoint="cli",
            kind="interactive",
            sessionId=SID,
            procStart="birth",
            status="idle",
        )
        (folder / "17.json").write_text(json.dumps(record))
        (folder / "18.json").write_text("[]")
        app.claude.terminals.processes.return_value = {
            pid: dict(birth="birth", foreground=True, tty="pts/2") for pid in (17, 18)
        }

        def route(rows):
            self.assertEqual(list(rows), [17])
            rows[17].update(pane=["%1", "42"], via="tmux")

        app.claude.terminals.routes.side_effect = route
        self.assertEqual(app.doctor()["claude"], dict(code="found", count=1, eligible=1))

    def test_report_excludes_names_ids_and_errors(self):
        app.REGISTRY.write_text(json.dumps({TID: "secret thread"}))
        app.workers.roster.return_value = [WORKER]
        output = StringIO()
        with (
            patch.object(app.claude, "inventory", side_effect=PermissionError("private directory")),
            patch.object(app, "check_codex_cli", side_effect=AssertionError("Unexpected help probe")),
            patch.object(sys, "argv", ["pipyard.py", "doctor"]),
            redirect_stdout(output),
        ):
            app.main()
        result = json.loads(output.getvalue())
        for text in ["private", "secret", SID, TID]:
            self.assertNotIn(text, output.getvalue())
        self.assertEqual(result["worker"], dict(code="found", count=1, eligible=1))
        self.assertEqual(result["claude"]["code"], "unavailable")
        self.assertEqual(result["codex"], dict(code="cli_missing", count=1, eligible=0))

    def test_worker_survives_broken_registry_and_process_timeout(self):
        app.REGISTRY.write_text("not json")
        app.workers.roster.return_value = [WORKER]
        with (
            patch.object(app.claude, "inventory", side_effect=subprocess.TimeoutExpired("ps", 1)),
            patch.object(app.workers, "send", return_value={"status": "queued"}) as send,
            patch.object(app.workers, "wait", return_value={"status": "answered"}),
        ):
            self.assertEqual(app.roster(), [WORKER])
            with self.assertRaises(ValueError):
                app.send([SID, TID], "test")
            send.assert_not_called()
            self.assertEqual(app.send([SID], "test"), [{"status": "queued"}])
            self.assertEqual(app.wait(SID, "a" * 32, 0), {"status": "answered"})

    def test_all_sources_unavailable_then_recovery(self):
        app.REGISTRY.write_text("[]")
        app.workers.roster.side_effect = OSError("not readable")
        with patch.object(app.claude, "inventory", side_effect=ValueError("ps")):
            self.assertEqual({r["code"] for r in app.doctor().values()}, {"unavailable"})
        app.REGISTRY.write_text(json.dumps({TID: "new"}))
        app.shutil.which.return_value = "codex"
        self.assertEqual(app.doctor()["codex"], dict(code="found", count=1, eligible=1))
        self.assertEqual(app.roster()[0]["id"], TID)

    @unittest.skipUnless(os.name == "posix", "Only POSIX terminals are discoverable")
    def test_detectable_terminal_can_be_view_only(self):
        with patch.object(app.claude, "inventory", return_value=[dict(canSend=False)]):
            self.assertEqual(app.doctor()["claude"], dict(code="view_only", count=1, eligible=0))


if __name__ == "__main__":
    unittest.main()
