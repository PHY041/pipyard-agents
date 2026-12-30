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
