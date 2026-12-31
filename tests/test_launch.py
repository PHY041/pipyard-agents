"""Check the demo's default launch choices without a shell, socket or browser."""

from contextlib import nullcontext
from html.parser import HTMLParser
from pathlib import Path
import runpy
import sys
import unittest
from unittest.mock import patch, sentinel


class LaunchCommands(HTMLParser):
    def __init__(self):
        super().__init__()
        self.commands = {"launch-posix": [], "launch-windows": []}
        self.controls = {}
        self.active = None

    def handle_starttag(self, tag, attrs):
        key = dict(attrs).get("id")
        if key and key.startswith("launch-"):
            self.controls[key] = dict(attrs)
        if key in self.commands:
            self.active = key
            self.commands[key].append("")

    def handle_data(self, data):
        if self.active:
            self.commands[self.active][-1] += data

    def handle_endtag(self, tag):
        self.active = None


class DemoLaunchTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(__file__).resolve().parents[1]
        self.page = LaunchCommands()
        self.page.feed((self.root / "docs" / "index.html").read_text(encoding="utf-8"))
        self.page.close()

    def test_read_only_instructions_and_recent_discovery_are_opt_in(self):
        controls = self.page.controls
        self.assertIn("hidden", controls["launch-settings"])
        self.assertIn("hidden", controls["launch-next"])
        self.assertNotIn("hidden", controls["launch-practice"])
        option = controls["launch-active"]
        self.assertEqual(option["type"], "checkbox")
        self.assertNotIn("checked", option)
        self.assertEqual(option["autocomplete"], "off")
        self.assertIn(option["aria-describedby"], controls)

    def test_mode_switch_requires_script_and_points_to_distinct_steps(self):
        controls = self.page.controls
        self.assertIn("hidden", controls["launch-modes"])
        self.assertEqual(controls["launch-modes"]["role"], "group")
        for key, targets in (
            ("launch-notes", ["launch-practice"]),
            ("launch-group", ["launch-settings", "launch-next"]),
        ):
            with self.subTest(key=key):
                button = controls[key]
                self.assertEqual(button["type"], "button")
                self.assertTrue(button["data-zh"].strip())
                self.assertEqual(button["aria-controls"].split(), targets)
                for target in targets:
                    self.assertIn(target, controls)

    def test_copied_commands_open_isolated_practice(self):
        for key, launcher in (("launch-posix", "python3"), ("launch-windows", "py -3")):
            with self.subTest(key=key):
                commands = self.page.commands[key]
                self.assertEqual(len(commands), 1)
                command = commands[0].strip()
                self.assertEqual(command, f"{launcher} pipyard.py serve --practice --open")
                # Both Python launchers hand the remaining arguments to the same script.
                argv = command.removeprefix(launcher + " ").split()
                with (
                    patch.object(sys, "argv", argv),
                    patch("practice.session", return_value=nullcontext(sentinel.offline)),
                    patch("village._serve") as start,
                ):
                    runpy.run_path(str(self.root / argv[0]), run_name="__main__")
                start.assert_called_once()
                args, api = start.call_args.args
                self.assertIs(api, sentinel.offline)
                self.assertTrue(args.practice and args.open)
                self.assertFalse(args.live or args.send)

    def test_partial_download_stops_before_workers_or_browser(self):
        is_file = Path.is_file
        # Cover a direct import and modules imported by other modules.
        for script in ("inbox.js", "livestock.js", "discussion.js"):
            missing = self.root / "docs" / script
            for mode in ([], ["--practice"], ["--live"]):
                with (
                    self.subTest(script=script, mode=mode),
                    patch.object(Path, "is_file", lambda p: p != missing and is_file(p)),
                    patch.object(sys, "argv", ["pipyard.py", "serve", *mode, "--open"]),
                    patch("practice.session") as workers,
                    patch("village._serve") as start,
                ):
                    with self.assertRaises(SystemExit) as error:
                        runpy.run_path(str(self.root / "pipyard.py"), run_name="__main__")
                    self.assertIn(f"missing docs/{script}", str(error.exception))
                    self.assertIn("extract", str(error.exception).lower())
                    workers.assert_not_called()
                    start.assert_not_called()
