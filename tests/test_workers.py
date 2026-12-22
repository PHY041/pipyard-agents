"""Offline integration tests. Run with the directory of workers.py on PYTHONPATH."""

import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

import workers


class WorkerTest(unittest.TestCase):
    def setUp(self):
        home = tempfile.TemporaryDirectory()
        self.addCleanup(home.cleanup)
        self.home = Path(home.name)
        env = patch.dict(
            os.environ,
            HOME=home.name,
            USERPROFILE=home.name,
            PYTHONPATH=str(Path(workers.__file__).parent),
        )
        env.start()
        self.addCleanup(env.stop)

    def start(self, *args):
        proc = subprocess.Popen(
            [
                sys.executable,
                "-c",
                "import workers,sys; workers.run('Echo', sys.argv[1:])",
                sys.executable,
                *args,
            ],
            stdout=subprocess.PIPE,
            text=True,
        )

        def cleanup():
            if os.name == "posix":
                proc.send_signal(signal.SIGINT)
            else:
                proc.terminate()
            proc.wait(timeout=5)
            proc.stdout.close()

        self.addCleanup(cleanup)
        return json.loads(proc.stdout.readline())["id"]

    def test_stdin_and_receipt(self):
        self.assertEqual(workers.roster(), [])
        actor = self.start("-c", "import sys,time;time.sleep(.4);print(sys.stdin.read())")
        self.assertTrue(workers.roster()[0]["canSend"])
        note = "测试 $(echo should-stay-literal) 'quoted' & spaces"
        sent = workers.send(actor, note)
        self.assertEqual(sent["status"], "queued")
        self.assertFalse(workers.roster()[0]["canSend"])
        with self.assertRaises(ValueError):
            workers.send(actor, "another")
        token = sent["receipt"]
        self.assertEqual(workers.wait(actor, token, 0)["status"], "unconfirmed")
        self.assertEqual(workers.wait(actor, token, 5)["reply"], note)
        self.assertEqual(workers.wait(actor, token, 0)["reply"], note)
        self.assertTrue(workers.roster()[0]["canSend"])

    def test_prompt_as_one_argument(self):
        actor = self.start(
            "-c", "import sys; assert len(sys.argv)==2; print(sys.argv[1])", "{prompt}"
        )
        note = "test ' && echo x &"
        sent = workers.send(actor, note)
        self.assertEqual(workers.wait(actor, sent["receipt"], 5)["reply"], note)
        bad = workers.send(actor, "--invalid-flag")
        self.assertEqual(workers.wait(actor, bad["receipt"], 5)["status"], "failed")

    def test_oversized_reply(self):
        actor = self.start("-c", "print('X'*70000)")
        sent = workers.send(actor, "ping")
        self.assertEqual(workers.wait(actor, sent["receipt"], 5)["status"], "failed")

    def test_reject_paths_and_options(self):
        with self.assertRaises(ValueError):
            workers.send("../", "x")
        with self.assertRaises(ValueError):
            workers.wait("bad", "../", 0)
        with self.assertRaises(ValueError):
            workers.run("Test", [sys.executable, "--flag={prompt}"])
        with self.assertRaises(ValueError):
            workers.run("Test", [sys.executable, "{prompt}", "{prompt}"])

    @unittest.skipUnless(os.name == "posix", "symlink test")
    def test_symlinks(self):
        base = workers._root(True)
        folder = base / "55555555-5555-5555-5555-555555555555"
        folder.symlink_to(self.home)
        self.assertEqual(workers.roster(), [])
        with self.assertRaises(ValueError):
            workers.send(folder.name, "msg")
        folder.unlink()
        folder.mkdir(mode=0o700)
        target = self.home / "target"
        target.write_text('{"reply":"never returned"}')
        (folder / ("a" * 32 + ".json")).symlink_to(target)
        with self.assertRaises(ValueError):
            workers.wait(folder.name, "a" * 32, 0)


if __name__ == "__main__":
    unittest.main()
