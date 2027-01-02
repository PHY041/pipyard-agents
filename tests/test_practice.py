"""Offline onboarding uses real subprocesses and never enumerates live agents."""

from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch, Mock
from types import SimpleNamespace

import pipyard
import practice
import village


class FirstRunTest(unittest.TestCase):
    def start(self, *args):
        out, err = StringIO(), StringIO()
        with (
            patch.object(sys, "argv", ["pipyard.py", *args]),
            patch.object(sys, "stdin", Mock(spec=[])),
            patch.object(pipyard, "install") as install,
            patch.object(pipyard, "roster") as roster,
            patch.object(practice, "session") as session,
            redirect_stdout(out), redirect_stderr(err),
            self.assertRaises(SystemExit) as exit_status,
        ):
            pipyard.main()
        install.assert_not_called()
        roster.assert_not_called()
        session.assert_not_called()
        self.assertEqual(exit_status.exception.code, 0 if args else 2)
        self.assertEqual(err.getvalue() if args else out.getvalue(), "")
        return out.getvalue() if args else err.getvalue()

    def test_first_run_without_arguments_offers_one_offline_command(self):
        message = self.start()
        launcher = "py -3" if sys.platform == "win32" else "python3"
        self.assertIn(f"{launcher} pipyard.py ask --practice", message)
        for word in ("offline", "Echo", "Tally", "answered", "--help"):
            self.assertIn(word, message)

    def test_first_run_help_puts_practice_before_install(self):
        for flag in ("-h", "--help"):
            message = self.start(flag)
            self.assertIn("ask --practice", message)
            self.assertLess(message.index("ask --practice"), message.index("Install both skills"))

    def test_first_run_without_worker_module_skips_example_and_rejects_before_input(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(pipyard, "HERE", Path(folder)):
            self.assertNotIn("ask --practice", self.start())
            self.assertNotIn("ask --practice", self.start("--help"))
            for command in ("ask", "serve"):
                with (
                    patch.object(sys, "argv", ["pipyard.py", command, "--practice"]),
                    patch.object(sys, "stdin", Mock(spec=[])),
                    self.assertRaisesRegex(ValueError, "practice.py.*download"),
                ):
                    pipyard.main()


class ReadmeCommandsTest(unittest.TestCase):
    def examples(self):
        for filename, label in (("README.md", "My Codex"), ("README.zh-CN.md", "我的 Codex")):
            yield (pipyard.HERE / filename).read_text(encoding="utf-8"), label

    def test_windows_paths_and_registration(self):
        for doc, label in self.examples():
            with self.subTest(label=label):
                for client in ("codex", "claude"):
                    command = rf'py -3 "%USERPROFILE%\.{client}\skills\pipyard\pipyard.py" ask --practice'
                    self.assertTrue(command in doc, command)
                for prefix in ("python3", "py -3"):
                    command = f'{prefix} pipyard.py bind FULL_UUID "{label}"'
                    self.assertTrue(command in doc, command)
                self.assertNotIn(f"bind FULL_UUID '{label}'", doc)

    @unittest.skipUnless(os.name == "nt", "Windows Command Prompt")
    def test_windows_cmd_preserves_a_spaced_label(self):
        # Give cmd only fixed samples and a Python argv probe. Never execute Markdown or register a thread.
        cmd = Path(os.environ["SystemRoot"]) / "System32" / "cmd.exe"
        with tempfile.TemporaryDirectory(prefix="Pipyard test ") as home:
            probe = "import json,sys\nprint(json.dumps(sys.argv[1:]))\n"
            (Path(home) / "probe.py").write_text(probe, encoding="utf-8")

            def parse(args):
                line = f'cmd.exe /d /s /c ""{sys.executable}" -IBS {args}"'
                run = subprocess.run(
                    line, executable=str(cmd), cwd=home, env=dict(os.environ, USERPROFILE=home),
                    capture_output=True, check=True, timeout=15,
                )
                return json.loads(run.stdout)

            self.assertEqual(parse("probe.py bind FULL_UUID 'My Codex'"), ["bind", "FULL_UUID", "'My", "Codex'"])
            for _, label in self.examples():
                self.assertEqual(parse(f'probe.py bind FULL_UUID "{label}"'), ["bind", "FULL_UUID", label])
            for client in ("codex", "claude"):
                path = Path(home) / f".{client}" / "skills" / "pipyard" / "pipyard.py"
                path.parent.mkdir(parents=True)
                path.write_text(probe, encoding="utf-8")
                args = rf'"%USERPROFILE%\.{client}\skills\pipyard\pipyard.py" ask --practice'
                self.assertEqual(parse(args), ["ask", "--practice"])

    def test_windows_questions_accept_one_interactive_line(self):
        ids = [f"00000000-0000-4000-8000-{i:012d}" for i in range(2)]
        for action, options, prompt in (("ask", "--timeout 60", "Question"),
                                        ("coordinate", "--role reviewer --role tester --review --timeout 120", "Goal")):
            for doc, label in self.examples():
                with self.subTest(action=action, label=label):
                    command = f"py -3 pipyard.py {action} UUID_ONE UUID_TWO {options}"
                    self.assertTrue(command in doc, command)
                    line = StringIO("Review seat 6\nignored\n")
                    stderr = StringIO()
                    with (
                        patch.object(sys, "argv", ["pipyard.py", action, *ids, *options.split()]),
                        patch.object(sys, "stdin", line),
                        patch.object(line, "isatty", return_value=True),
                        patch.object(pipyard, action, return_value=[]) as dispatch,
                        redirect_stderr(stderr), redirect_stdout(StringIO()),
                    ):
                        pipyard.main()
                    self.assertIn(prompt, stderr.getvalue())
                    dispatch.assert_called_once()
                    self.assertEqual(dispatch.call_args.args[:2], (ids, "Review seat 6"))
                    self.assertEqual(line.read(), "ignored\n")


class SkillCheckTest(unittest.TestCase):
    def setUp(self):
        home = tempfile.TemporaryDirectory()
        self.addCleanup(home.cleanup)
        self.home = Path(home.name)
        mock_home = patch.object(Path, "home", return_value=self.home)
        mock_home.start()
        self.addCleanup(mock_home.stop)
        self.claude = self.home / ".claude/skills/pipyard"
        self.codex = self.home / ".codex/skills/pipyard"

    def check(self):
        with (
            patch.object(sys, "argv", ["pipyard.py", "doctor", "--skills"]),
            patch.object(pipyard, "roster", side_effect=AssertionError("Unexpected session scan")),
            patch.object(subprocess, "run", side_effect=AssertionError("Unexpected CLI call")),
            patch.object(pipyard, "install", side_effect=AssertionError("Unexpected install")),
            redirect_stdout(StringIO()) as out,
        ):
            pipyard.main()
        self.assertNotIn(str(self.home), out.getvalue())
        return json.loads(out.getvalue())

    def test_missing_and_unmanaged_stay_untouched(self):
        self.assertEqual(self.check(), {app: {"status": "missing"} for app in ("claude", "codex")})
        self.assertFalse(list(self.home.iterdir()))
        self.claude.mkdir(parents=True)
        manual = self.claude / "SKILL.md"
        manual.write_bytes(b"private instructions")
        self.assertEqual(self.check(), {"claude": {"status": "unmanaged"}, "codex": {"status": "missing"}})
        self.assertEqual(list(self.claude.iterdir()), [manual])
        self.assertEqual(manual.read_bytes(), b"private instructions")

    def test_compares_each_clients_own_instructions_and_scripts_without_running_them(self):
        pipyard.install()
        self.assertEqual(self.check(), {app: {"status": "match"} for app in ("claude", "codex")})
        custom = self.claude / "pipyard.py"
        custom.write_bytes(b"raise AssertionError('private edit')")
        (self.claude / "private.txt").touch()
        (self.codex / "SKILL.md").write_bytes((self.claude / "SKILL.md").read_bytes())
        (self.codex / "practice.py").unlink()
        self.assertEqual(self.check(), {
            "claude": {"status": "different", "files": ["pipyard.py"]},
            "codex": {"status": "different", "files": ["SKILL.md", "practice.py"]},
        })
        self.assertEqual(custom.read_bytes(), b"raise AssertionError('private edit')")
        self.assertFalse((self.codex / "practice.py").exists())

    def test_shared_instructions_are_not_reported_as_a_matching_install(self):
        pipyard.install()
        linked = self.codex / "SKILL.md"
        linked.unlink()
        linked.hardlink_to(self.claude / "SKILL.md")
        self.assertEqual(self.check(), {app: {"status": "shared_instructions"} for app in ("claude", "codex")})
        self.assertTrue(linked.samefile(self.claude / "SKILL.md"))

    def assert_update_stopped(self):
        with (
            patch.object(pipyard.shutil, "copyfile") as copy,
            patch.object(Path, "touch") as touch,
            self.assertRaisesRegex(ValueError, "Neither skill") as error,
        ):
            pipyard.install()
        copy.assert_not_called()
        touch.assert_not_called()
        self.assertNotIn(str(self.home), str(error.exception))
        self.assertIn("ask --practice", str(error.exception))

    def test_install_checks_a_linked_instruction_before_creating_the_first_skill(self):
        self.codex.mkdir(parents=True)
        (self.codex / ".pipyard-installed").touch()
        original = self.home / "custom.md"
        original.write_text("keep", encoding="utf-8")
        try:
            (self.codex / "SKILL.md").symlink_to(original)
        except OSError as exc:
            if getattr(exc, "winerror", None) == 1314:
                self.skipTest("Creating symlinks requires Windows Developer Mode or a privilege")
            raise
        self.assert_update_stopped()
        self.assertFalse(self.claude.exists())
        self.assertEqual(original.read_text(encoding="utf-8"), "keep")

    def test_install_checks_a_shared_script_even_with_matching_bytes(self):
        pipyard.install()
        source = self.codex / "workers.py"
        alias = self.home / "shared.py"
        alias.hardlink_to(source)
        self.assert_update_stopped()
        self.assertEqual(self.check()["codex"], {"status": "different", "files": ["workers.py"]})
        self.assertTrue(alias.samefile(source))

    def test_install_checks_the_marker_before_updating_either_client(self):
        pipyard.install()
        (self.home / "shared").hardlink_to(self.codex / ".pipyard-installed")
        self.assert_update_stopped()
        self.assertEqual(self.check()["codex"], {"status": "unmanaged"})

    def test_install_checks_for_directories_in_place_of_scripts(self):
        pipyard.install()
        script = self.codex / "codex_inbound.py"
        script.unlink()
        script.mkdir()
        self.assert_update_stopped()
        self.assertEqual(self.check()["codex"]["files"], [script.name])

    def test_install_checks_both_clients_even_if_one_file_is_unreadable(self):
        pipyard.install()
        original = Path.lstat

        def denied(path):
            if path == self.codex / "codex_inbound.py":
                raise PermissionError(str(path))
            return original(path)

        with patch.object(Path, "lstat", denied):
            self.assert_update_stopped()
            self.assertEqual(self.check()["codex"], {"status": "unreadable"})

    def test_install_checks_only_managed_destinations_and_repairs_missing_files(self):
        pipyard.install()
        extra = self.codex / "custom.md"
        extra.write_bytes(b"keep")
        (self.home / "other").hardlink_to(extra)
        (self.claude / "workers.py").unlink()
        (self.codex / "practice.py").write_bytes(b"old")
        pipyard.install()
        self.assertEqual(self.check(), {app: {"status": "match"} for app in ("claude", "codex")})
        self.assertEqual(extra.read_bytes(), b"keep")

    def test_one_unreadable_copy_does_not_leak_an_error_or_hide_the_other_result(self):
        pipyard.install()
        original = Path.open

        def blocked(path, *args, **kwargs):
            if path == self.codex / "workers.py":
                raise PermissionError("private error")
            return original(path, *args, **kwargs)

        with patch.object(Path, "open", blocked):
            self.assertEqual(self.check(), {"claude": {"status": "match"}, "codex": {"status": "unreadable"}})

    def test_requires_a_project_and_separate_help_check(self):
        pipyard.install()
        with patch.object(pipyard, "HERE", self.codex), self.assertRaisesRegex(ValueError, "downloaded"):
            self.check()
        with (
            patch.object(sys, "argv", ["pipyard.py", "doctor", "--skills", "--codex-cli"]),
            patch.object(subprocess, "run", side_effect=AssertionError("Unexpected CLI call")),
            redirect_stderr(StringIO()),
            self.assertRaises(SystemExit) as error,
        ):
            pipyard.main()
        self.assertEqual(error.exception.code, 2)


class PracticeTest(unittest.TestCase):
    def test_practice_distinguishes_a_blank_line_from_no_input(self):
        with (
            patch.object(sys, "argv", ["pipyard.py", "ask", "--practice"]),
            patch.object(pipyard, "_practice_ask", return_value=[]) as ask,
            redirect_stdout(StringIO()),
        ):
            for tty in (True, False):
                stream = Mock(isatty=Mock(return_value=tty), read=Mock(return_value=""))
                with patch.object(sys, "stdin", stream), redirect_stderr(StringIO()) as err:
                    pipyard.main()
                ask.assert_called_once_with("Hello, village!", 60)
                ask.reset_mock()
                if tty:
                    stream.read.assert_not_called()
                else:
                    self.assertIn("example", err.getvalue())
            for line in ("\n", "\r\n", "  ", "a\nb", "a\r\n\n", "a" * 500 + "  extra",
                         " " + "a" * 500, "a" * 500 + "\r\nb"):
                with self.subTest(line=line[-8:]), patch.object(sys, "stdin", StringIO(line)):
                    with self.assertRaisesRegex(ValueError, "500"):
                        pipyard.main()
            ask.assert_not_called()

    def test_practice_accepts_500_characters_with_one_optional_line_ending(self):
        text = "🌱" * 500
        for ending in ("", "\n", "\r\n"):
            with (
                self.subTest(ending=ending),
                patch.object(sys, "argv", ["pipyard.py", "ask", "--practice"]),
                patch.object(sys, "stdin", StringIO(text + ending)),
                patch.object(pipyard, "_practice_ask", return_value=[]) as ask,
                redirect_stdout(StringIO()),
            ):
                pipyard.main()
                ask.assert_called_once_with(text, 60)

    def test_ask_practice_is_offline_and_returns_named_answers(self):
        output = StringIO()
        with (
            patch("workers.Path.home", side_effect=AssertionError("Unexpected real home access")),
            patch.object(pipyard, "roster") as roster,
            patch.object(pipyard, "send") as send,
            patch.object(pipyard, "wait") as wait,
            patch.object(sys, "argv", ["pipyard.py", "ask", "--practice", "--timeout", "10"]),
            patch.object(sys, "stdin", StringIO("你好🌱\n")),
            redirect_stdout(output),
        ):
            pipyard.main()
        roster.assert_not_called()
        send.assert_not_called()
        wait.assert_not_called()
        self.assertEqual(
            json.loads(output.getvalue()),
            [
                dict(name="Echo", delivery="queued", status="answered", reply="你好🌱"),
                dict(name="Tally", delivery="queued", status="answered", reply="Characters: 3"),
            ],
        )

    def test_practice_workers_trim_only_outer_spaces_after_input_validation(self):
        with (
            patch.object(sys, "argv", ["pipyard.py", "ask", "--practice", "--require-input"]),
            patch.object(sys, "stdin", StringIO("  你好  🌱  \r\n")),
            redirect_stdout(StringIO()) as output,
        ):
            pipyard.main()
        rows = json.loads(output.getvalue())
        self.assertEqual([(row["name"], row["reply"]) for row in rows], [
            ("Echo", "你好  🌱"), ("Tally", "Characters: 5"),
        ])

    def test_second_worker_becoming_busy_keeps_first_practice_answer(self):
        send = practice.workers.send

        def queue(sid, text, *, home):
            if submit.call_count == 2:
                raise ValueError("private worker error")
            return send(sid, text, home=home)

        with patch("workers.send", side_effect=queue) as submit:
            rows = pipyard._practice_ask("你好🌱", 10)
        self.assertEqual(submit.call_count, 2)
        self.assertEqual(
            rows,
            [
                dict(name="Echo", delivery="queued", status="answered", reply="你好🌱"),
                dict(name="Tally", delivery="blocked", status="blocked"),
            ],
        )

    def test_uncertain_practice_delivery_stops_without_resending_or_waiting(self):
        with (
            patch("workers.send", side_effect=OSError("private path")) as submit,
            patch("workers.wait") as wait,
        ):
            rows = pipyard._practice_ask("hello", 10)
        submit.assert_called_once()
        wait.assert_not_called()
        self.assertEqual(
            rows,
            [
                dict(name="Echo", delivery="unconfirmed", status="unconfirmed"),
                dict(name="Tally", delivery="blocked", status="blocked"),
            ],
        )

    def test_installed_cli_can_practice_with_no_input(self):
        with tempfile.TemporaryDirectory() as home:
            root = Path(home)
            with patch.object(Path, "home", return_value=root):
                pipyard.install()
            for client in [".codex", ".claude"]:
                with self.subTest(client=client):
                    skill = root / client / "skills" / "pipyard"
                    self.assertTrue((skill / "practice.py").is_file())
                    self.assertEqual(
                        (skill / "SKILL.md").read_bytes(),
                        (pipyard.HERE / "skills" / client[1:] / "SKILL.md").read_bytes(),
                    )
                    self.assertIn(" ask ", (skill / "SKILL.md").read_text(encoding="utf-8"))
                    run = subprocess.run(
                        [sys.executable, "-E", "-B", str(skill / "pipyard.py"), "ask", "--practice"],
                        cwd=root,
                        env=dict(os.environ, HOME=home, USERPROFILE=home, TMPDIR=home, TMP=home, TEMP=home),
                        input=b"",
                        capture_output=True,
                        timeout=25,
                        check=True,
                    )
                    rows = json.loads(run.stdout)
                    self.assertEqual(
                        [(r["name"], r["status"], r["reply"]) for r in rows],
                        [("Echo", "answered", "Hello, village!"), ("Tally", "answered", "Characters: 15")],
                    )
                    self.assertFalse(list(root.glob("pipyard-practice-*")))
                    self.assertFalse((root / ".config").exists())

    def test_skill_copies_explain_project_commands_without_touching_either_install(self):
        with tempfile.TemporaryDirectory() as home, patch.object(Path, "home", return_value=Path(home)):
            pipyard.install()
            for client in (".claude", ".codex"):
                skill = Path(home) / client / "skills" / "pipyard"
                with (
                    self.subTest(client=client),
                    patch.object(pipyard, "HERE", skill),
                    patch.object(pipyard.shutil, "copyfile") as copy,
                    patch.object(village, "serve") as serve,
                ):
                    with self.assertRaisesRegex(ValueError, "install.*downloaded.*pipyard.py"):
                        pipyard.install()
                    copy.assert_not_called()
                    for mode in ("--live", "--practice"):
                        with (
                            patch.object(sys, "argv", ["pipyard.py", "serve", mode, "--open"]),
                            self.assertRaisesRegex(ValueError, "serve.*downloaded.*pipyard.py"),
                        ):
                            pipyard.main()
                    serve.assert_not_called()

    def test_incomplete_project_stops_before_creating_the_first_skill(self):
        with tempfile.TemporaryDirectory() as home, patch.object(Path, "home", return_value=Path(home)):
            missing = pipyard.HERE / "skills/codex/SKILL.md"
            is_file = Path.is_file
            with (
                patch.object(Path, "is_file", lambda path: path != missing and is_file(path)),
                self.assertRaisesRegex(ValueError, "skills/codex/SKILL.md"),
            ):
                pipyard.install()
            self.assertEqual(list(Path(home).iterdir()), [])

    def test_shared_skills_directory_stops_before_creating_either_copy(self):
        with tempfile.TemporaryDirectory() as home, patch.object(Path, "home", return_value=Path(home)):
            shared = Path(home) / "shared"
            shared.mkdir()
            for client in (".claude", ".codex"):
                folder = Path(home) / client
                folder.mkdir()
                try:
                    (folder / "skills").symlink_to(shared, target_is_directory=True)
                except OSError as exc:
                    if getattr(exc, "winerror", None) == 1314:
                        self.skipTest("Creating symlinks requires Windows Developer Mode or a privilege")
                    raise
            with self.assertRaises(ValueError) as error:
                pipyard.install()
            self.assertNotIn(home, str(error.exception))
            self.assertIn("separate", str(error.exception))
            self.assertIn("ask --practice", str(error.exception))
            self.assertEqual(list(shared.iterdir()), [])

    def test_shared_instruction_file_stops_before_updating_either_copy(self):
        with tempfile.TemporaryDirectory() as home, patch.object(Path, "home", return_value=Path(home)):
            roots = [Path(home) / client / "skills/pipyard" for client in (".claude", ".codex")]
            for root in roots:
                root.mkdir(parents=True)
                (root / ".pipyard-installed").touch()
            first, second = [root / "SKILL.md" for root in roots]
            first.write_bytes(b"keep both")
            second.hardlink_to(first)
            with self.assertRaisesRegex(ValueError, "SKILL.md"):
                pipyard.install()
            for root in roots:
                self.assertEqual((root / "SKILL.md").read_bytes(), b"keep both")
                self.assertFalse((root / "pipyard.py").exists())

    def test_unmanaged_skill_folders_block_both_copies_and_explain_the_fallback(self):
        for existing in (("claude",), ("codex",), ("claude", "codex")):
            with (
                self.subTest(existing=existing),
                tempfile.TemporaryDirectory() as home,
                patch.object(Path, "home", return_value=Path(home)),
            ):
                for app in existing:
                    folder = Path(home) / ("." + app) / "skills/pipyard"
                    folder.mkdir(parents=True)
                    (folder / "SKILL.md").write_bytes(b"custom instructions")
                with self.assertRaises(ValueError) as error:
                    pipyard.install()
                message = str(error.exception)
                self.assertNotIn(home, message)
                self.assertIn("ask --practice", message)
                self.assertIn("SKILL.md", message)
                for app in ("claude", "codex"):
                    relative = f".{app}/skills/pipyard"
                    folder = Path(home) / relative
                    if app in existing:
                        self.assertIn(relative, message)
                        self.assertEqual(list(folder.iterdir()), [folder / "SKILL.md"])
                        self.assertEqual((folder / "SKILL.md").read_bytes(), b"custom instructions")
                    else:
                        self.assertNotIn(relative, message)
                        self.assertFalse(folder.exists())

    def test_standalone_skill_instructions_link_to_the_full_project_setup(self):
        for app in ("claude", "codex"):
            skill = (pipyard.HERE / "skills" / app / "SKILL.md").read_text(encoding="utf-8")
            for filename, heading in (("README.md", "Install the Pipyard skills"),
                                      ("README.zh-CN.md", "安装 Pipyard 技能")):
                with self.subTest(app=app, filename=filename):
                    slug = heading.lower().replace(" ", "-")
                    self.assertIn(f"/blob/main/{filename}#{slug}", skill)
                    readme = (pipyard.HERE / filename).read_text(encoding="utf-8")
                    section = readme.split(f"### {heading}\n")[1].split("\n### ")[0]
                    for phrase in ("SKILL.md", "pipyard.py install", "Existing unrecognized skill",
                                   f'/.{app}/skills/pipyard/pipyard.py" ask --practice'):
                        self.assertIn(phrase, section)

    def test_serve_checks_dashboard_files_beside_the_script(self):
        with tempfile.TemporaryDirectory() as folder:
            project = Path(folder)
            (project / "village.py").touch()
            with (
                patch.object(pipyard, "HERE", project),
                patch.object(sys, "argv", ["pipyard.py", "serve", "--live"]),
                patch.object(village, "serve") as serve,
                self.assertRaisesRegex(ValueError, "docs/index.html"),
            ):
                pipyard.main()
            serve.assert_not_called()

    def test_two_receipts_isolation_and_cleanup(self):
        with (
            patch("workers.Path.home", side_effect=AssertionError("Unexpected real home access")),
            practice.session() as api,
        ):
            self.assertEqual([r["name"] for r in api.roster()], ["Echo", "Tally"])
            ids = [r["id"] for r in api.roster()]
            text = "你好 🌱 <tag> & $(printf hello)"
            tickets = api.send(ids, text, from_browser=True)
            self.assertEqual([r["status"] for r in tickets], ["queued", "queued"])
            self.assertNotEqual(tickets[0]["receipt"], tickets[1]["receipt"])
            for ticket, expected in zip(tickets, (text, f"Characters: {len(text)}")):
                result = api.wait(ticket["id"], ticket["receipt"], 8)
                self.assertEqual(result["reply"], expected)
            self.assertEqual(api.wait(ids[1], tickets[0]["receipt"], 0)["status"], "unconfirmed")
        self.assertFalse(api.home.exists())

    def test_invalid_group_does_not_send(self):
        with practice.session() as api, patch("workers.send") as send:
            first = api.roster()[0]["id"]
            for ids, text in [
                ([first, "unknown"], "hello"),
                ([first, first], "hello"),
                ([], "hello"),
                ([first], "x" * 501),
                ([first], "a\nb"),
            ]:
                with self.assertRaises(ValueError):
                    api.send(ids, text, from_browser=True)
            send.assert_not_called()

    def test_practice_does_not_enable_live_actions(self):
        for live, send in [(True, False), (False, True), (True, True)]:
            args = SimpleNamespace(practice=True, live=live, send=send)
            with self.assertRaises(ValueError):
                village.serve(args, Mock())
        live_api = Mock()
        args = SimpleNamespace(practice=True, live=False, send=False)
        with patch("village._serve") as start:
            village.serve(args, live_api)
            self.assertIsInstance(start.call_args.args[1], practice.Practice)
        self.assertFalse(live_api.mock_calls)
