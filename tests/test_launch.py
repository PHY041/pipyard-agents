"""Exercise both copyable launch commands without a shell, socket or browser."""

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
        self.active = None

    def handle_starttag(self, tag, attrs):
        key = dict(attrs).get("id")
        if key in self.commands:
            self.active = key
            self.commands[key].append("")

    def handle_data(self, data):
        if self.active:
            self.commands[self.active][-1] += data

    def handle_endtag(self, tag):
        self.active = None


class PracticeLaunchTest(unittest.TestCase):
    def test_copied_commands_open_isolated_practice(self):
        root = Path(__file__).resolve().parents[1]
        page = LaunchCommands()
        page.feed((root / "docs" / "index.html").read_text(encoding="utf-8"))
        page.close()
        for key, launcher in (("launch-posix", "python3"), ("launch-windows", "py -3")):
            with self.subTest(key=key):
                commands = page.commands[key]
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
                    runpy.run_path(str(root / argv[0]), run_name="__main__")
                start.assert_called_once()
                args, api = start.call_args.args
                self.assertIs(api, sentinel.offline)
                self.assertTrue(args.practice and args.open)
                self.assertFalse(args.live or args.send)
