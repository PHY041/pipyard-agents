"""Offline integration tests. Run with the directory of workers.py on PYTHONPATH."""

import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import Mock, patch

import workers


@unittest.skipUnless(os.name == "posix", "replace an open file")
class HeartbeatTest(unittest.TestCase):
    def setUp(self):
        home = tempfile.TemporaryDirectory()
        self.addCleanup(home.cleanup)
        self.home = Path(home.name)
        self.folder = (
            workers._root(True, home=self.home) / "55555555-5555-5555-5555-555555555555"
        )
        self.folder.mkdir(mode=0o700)
        self.state = self.folder / "state.json"
        self.idle = dict(name="Echo", via="Python", time=time.time(), status="idle")
        workers._write(self.state, self.idle)

    def during_open(self, *updates):
        # Publish the next heartbeat after open but before descriptor inspection.
        original = os.open
        changes = list(updates)

        def open_file(path, flags, *args, **kwargs):
            fd = original(path, flags, *args, **kwargs)
            if path == self.state and changes:
                changes.pop(0)()
            return fd

        return patch.object(os, "open", side_effect=open_file)

    def test_roster_uses_replacement_status(self):
        busy = dict(self.idle, status="busy")
        with self.during_open(lambda: workers._write(self.state, busy)):
            (row,) = workers.roster(home=self.home)
        self.assertEqual(row["id"], self.folder.name)
        self.assertEqual(row["status"], "busy")
        self.assertFalse(row["canSend"])

    def test_preflight_queues_only_once(self):
        write = workers._write
        with (
            self.during_open(lambda: write(self.state, self.idle)),
            patch.object(workers, "_write", wraps=write) as publish,
        ):
            ticket = workers.send(self.folder.name, "hello", home=self.home)
        publish.assert_called_once_with(
            self.folder / "pending" / "input.json",
            {"text": "hello", "receipt": ticket["receipt"]},
        )
        self.assertFalse(workers.roster(home=self.home)[0]["canSend"])

    def test_preflight_rejects_newly_busy_worker(self):
        busy = dict(self.idle, status="busy")
        with self.during_open(lambda: workers._write(self.state, busy)):
            with self.assertRaisesRegex(ValueError, "busy or unavailable"):
                workers.send(self.folder.name, "hello", home=self.home)
        self.assertFalse((self.folder / "pending").exists())

    def test_second_replacement_stops_the_read(self):
        def refresh():
            workers._write(self.state, self.idle)

        with self.during_open(refresh, refresh):
            self.assertEqual(workers.roster(home=self.home), [])
        self.assertTrue(workers.roster(home=self.home)[0]["canSend"])

    def test_recheck_rejects_stale_removed_or_linked_state(self):
        def linked():
            workers._write(self.state, self.idle)
            os.link(self.state, self.folder / "alias")

        for change in (
            lambda: workers._write(self.state, dict(self.idle, time=0)),
            self.state.unlink,
            linked,
        ):
            workers._write(self.state, self.idle)
            with self.during_open(change):
                self.assertEqual(workers.roster(home=self.home), [])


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

    def wait_until_ready(self, actor):
        deadline = time.monotonic() + 5
        while time.monotonic() < deadline:
            if any(row["id"] == actor and row["canSend"] for row in workers.roster()):
                return
            time.sleep(0.01)
        self.fail("Worker did not release its slot after saving the reply")

    def test_only_a_positive_wait_can_yield_to_its_own_cleanup(self):
        actor = "55555555-5555-5555-5555-555555555555"
        folder = workers._root(True) / actor
        folder.mkdir(mode=0o700)
        receipt = "a" * 32
        answer = folder / (receipt + ".json")
        state = folder / "state.json"
        workers._write(answer, dict(status="answered", reply="ready", turn="one"))

        def check(seconds):
            self.assertEqual(workers.wait(actor, receipt, seconds),
                             dict(id=actor, status="answered", reply="ready"))

        workers._write(state, dict(status="busy", turn="one"))
        with patch.object(time, "sleep", side_effect=lambda _: state.unlink()) as pause:
            check(0)
            pause.assert_not_called()
            check(1)
            pause.assert_called_once()

        with patch.object(time, "sleep") as pause:
            check(1)  # worker exited
            workers._write(state, dict(status="busy", turn="two"))
            check(1)  # a new task is busy
            workers._write(answer, dict(status="answered", reply="ready"))
            check(1)  # older receipts lack a turn
            pause.assert_not_called()

    def test_cleanup_wait_is_bounded_and_never_hides_the_saved_answer(self):
        actor = "55555555-5555-5555-5555-555555555555"
        folder = workers._root(True) / actor
        folder.mkdir(mode=0o700)
        workers._write(folder / "state.json", dict(status="busy", turn="one"))
        workers._write(folder / ("a" * 32 + ".json"), dict(status="answered", reply="ok", turn="one"))
        for timeout, limit in ((0.025, 0.025), (60, 0.5)):
            clock = [0.0]

            def advance(seconds):
                self.assertGreater(seconds, 0)
                clock[0] += seconds
                self.assertLessEqual(clock[0], limit)

            with (
                self.subTest(timeout=timeout),
                patch.object(time, "monotonic", side_effect=lambda: clock[0]),
                patch.object(time, "sleep", side_effect=advance),
            ):
                self.assertEqual(workers.wait(actor, "a" * 32, timeout)["reply"], "ok")
                self.assertEqual(clock[0], limit)

    def test_receipt_is_published_before_releasing_the_slot(self):
        # Run one turn synchronously and inspect the exact publication boundary.
        replace = os.replace
        for interrupt in (False, True):
            with self.subTest(interrupt=interrupt):
                ticket = {}
                events = []
                stop = Mock()
                stop.is_set.side_effect = [False, True]

                def publish(temp, path):
                    if ticket and path.name == ticket["receipt"] + ".json":
                        (row,) = workers.roster()
                        events.append(("publish", row["status"], row["canSend"]))
                        self.assertNotIn("turn", row)
                        state = workers._read(path.parent / "state.json")
                        self.assertNotIn(ticket["receipt"], json.dumps(state))
                        self.assertEqual(workers._read(temp)["turn"], state["turn"])
                        if interrupt:
                            raise OSError("receipt write failed")
                    replace(temp, path)
                    if path.name == "state.json" and workers._read(path)["status"] == "idle":
                        if not ticket:
                            ticket.update(workers.send(path.parent.name, "review"))
                        else:
                            result = workers.wait(ticket["id"], ticket["receipt"], 0)
                            events.append(("idle", result["status"]))

                with (
                    patch.object(os, "replace", side_effect=publish),
                    patch.object(workers, "_invoke", return_value="ready") as invoke,
                ):
                    if interrupt:
                        with self.assertRaisesRegex(OSError, "receipt write failed"):
                            workers.run("Echo", [sys.executable], stop=stop)
                    else:
                        workers.run("Echo", [sys.executable], stop=stop)
                invoke.assert_called_once()
                self.assertEqual(workers.roster(), [])
                folder = workers._root() / ticket["id"]
                result = workers.wait(ticket["id"], ticket["receipt"], 0)
                if interrupt:
                    self.assertEqual(result["status"], "unconfirmed")
                    self.assertEqual(events, [("publish", "busy", False)])
                    self.assertEqual(
                        workers._read(folder / "pending/input.json"),
                        {"receipt": ticket["receipt"], "text": "review"},
                    )
                else:
                    self.assertEqual(result["reply"], "ready")
                    self.assertEqual(events, [("publish", "busy", False), ("idle", "answered")])
                    self.assertFalse((folder / "pending").exists())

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
        self.wait_until_ready(actor)

    def test_prompt_as_one_argument(self):
        actor = self.start(
            "-c", "import sys; assert len(sys.argv)==2; print(sys.argv[1])", "{prompt}"
        )
        note = "test ' && echo x &"
        sent = workers.send(actor, note)
        self.assertEqual(workers.wait(actor, sent["receipt"], 5)["reply"], note)
        self.wait_until_ready(actor)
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
