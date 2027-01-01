"""Check incomplete downloads without user packages, session scans or a server."""

from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

import village


class StartupTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.modules = ("claude_sessions", "terminals", "codex_inbound", "workers")
        for name in ("pipyard", *self.modules):
            shutil.copyfile(Path(__file__).resolve().parents[1] / (name + ".py"), self.root / (name + ".py"))

    def help(self, *flags):
        return subprocess.run(
            [sys.executable, "-E", "-S", "-B", *flags, "pipyard.py", "ask", "--help"],
            cwd=self.root, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=15,
        )

    def test_incomplete_folder_names_the_file_and_how_to_recover(self):
        for name in self.modules:
            with self.subTest(module=name):
                module = self.root / (name + ".py")
                saved = module.read_bytes()
                module.unlink()
                result = self.help()
                module.write_bytes(saved)
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual(result.stdout, "")
                self.assertIn("missing " + module.name, result.stderr)
                self.assertIn("full project ZIP", result.stderr)
                launcher = "py -3" if sys.platform == "win32" else "python3"
                self.assertIn(f"{launcher} pipyard.py --help", result.stderr)
                self.assertNotIn("Traceback", result.stderr)
                self.assertNotIn(str(self.root), result.stderr)
        restored = self.help()
        self.assertEqual(restored.returncode, 0, restored.stderr)
        self.assertIn("--practice", restored.stdout)

    def test_isolation_does_not_get_mistaken_for_an_incomplete_download(self):
        result = self.help("-I")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("claude_sessions.py", result.stderr)
        self.assertIn("script directory", result.stderr)
        self.assertNotIn("ZIP", result.stderr)
        self.assertNotIn("Traceback", result.stderr)

    def test_unrelated_import_failure_is_not_relabelled(self):
        (self.root / "workers.py").write_text("import absent_example_dependency\n", encoding="utf-8")
        result = self.help()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("ModuleNotFoundError", result.stderr)
        self.assertIn("absent_example_dependency", result.stderr)
        self.assertNotIn("ZIP", result.stderr)

    def test_importing_pipyard_preserves_the_original_exception(self):
        (self.root / "workers.py").unlink()
        result = subprocess.run(
            [sys.executable, "-E", "-S", "-B", "-c", "import pipyard"],
            cwd=self.root, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=15,
        )
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("ModuleNotFoundError", result.stderr)
        self.assertIn("workers", result.stderr)
        self.assertNotIn("ZIP", result.stderr)

    def test_missing_optional_filter_only_blocks_the_requested_modes(self):
        with patch.dict(sys.modules, {"recent_codex": None}):
            village.handler(None, "example", False)
            for scope in ("recent_codex", "active_codex", "working_codex"):
                with self.subTest(scope=scope), self.assertRaisesRegex(ValueError, "recent_codex.py.*ZIP"):
                    village.handler(None, "example", False, **{scope: True})
