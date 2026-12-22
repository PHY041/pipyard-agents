"""Offline tests for the public queue and transcript adapters."""

from contextlib import contextmanager
from subprocess import CompletedProcess, TimeoutExpired
import unittest
from unittest.mock import patch

import codex_inbound as bridge


THREAD = "00000000-0000-4000-8000-000000000001"
QUEUE = "00000000-0000-4000-8000-000000000002"
TAG = "b34186c6a38948f8"


def question(tag=TAG):
    return {
        "turnId": "A",
        "item": {
            "type": "userMessage",
            "content": [{"type": "text", "text": f"[Pipyard peer {tag}] Question"}],
        },
    }


def answer(phase="final_answer", turn="A", tag=TAG):
    return {
        "turnId": turn,
        "item": {"type": "agentMessage", "phase": phase, "text": f"[Reply {tag}] OK"},
    }


class InboundTest(unittest.TestCase):
    @patch("codex_inbound.subprocess.run")
    def test_queue_once_no_resume(self, cli):
        cli.return_value = CompletedProcess([], 0, f"Queued message {QUEUE} for thread {THREAD}.\n")
        receipt = bridge.enqueue(THREAD, "hello $(test) & 'world'", sender=QUEUE)
        cli.assert_called_once()
        command = cli.call_args.args[0]
        self.assertEqual(command[:-1], ["codex", "queue", "--thread", THREAD, "--message"])
        self.assertIn("hello $(test) & 'world'", command[-1])
        self.assertIn(receipt["tag"], command[-1])
        self.assertFalse(cli.call_args.kwargs.get("shell", False))
        self.assertEqual(receipt["status"], "queued")
        self.assertEqual(receipt["queue_id"], QUEUE)

    @patch("codex_inbound.subprocess.run")
    def test_validation_before_subprocess(self, cli):
        for target, text in [
            (THREAD[:8], "x"),
            (THREAD, ""),
            (THREAD, "x" * 2001),
            (THREAD, "hello\x1b[31m"),
        ]:
            with self.assertRaises(ValueError):
                bridge.enqueue(target, text)
        with self.assertRaises(ValueError):
            bridge.enqueue(THREAD, "hello", sender="--resume")
        cli.assert_not_called()

    @patch("codex_inbound.subprocess.run")
    def test_wrong_receipt_or_timeout(self, cli):
        cli.return_value = CompletedProcess([], 0, f"Queued message {QUEUE} for thread {QUEUE}.\n")
        with self.assertRaises(RuntimeError):
            bridge.enqueue(THREAD, "test")
        cli.side_effect = TimeoutExpired("codex", 25)
        with self.assertRaises(RuntimeError):
            bridge.enqueue(THREAD, "test")
        self.assertEqual(cli.call_count, 2)

    def test_matching(self):
        self.assertEqual(bridge._match([answer(), question()], TAG)["reply"], "OK")
        for rows in [
            [answer("commentary"), question()],
            [answer(turn="B"), question()],
            [answer(), question("other"), question()],
            [answer(tag="other"), question()],
            [question(), answer()],
        ]:
            self.assertEqual(bridge._match(rows, TAG), {"status": "observed"})
        self.assertEqual(bridge._match([answer()], TAG), {"status": "unconfirmed"})

    def test_read_only_history_check(self):
        @contextmanager
        def fake_reader():
            def call(method, params):
                self.assertEqual(method, "thread/items/list")
                self.assertEqual(params["threadId"], THREAD)
                self.assertEqual(params["sortDirection"], "desc")
                return {"data": [answer(), question()]}

            yield call

        with patch.object(bridge, "_reader", fake_reader):
            self.assertEqual(bridge.wait_for(THREAD, TAG, 0)["status"], "answered")

    def test_unloaded_is_not_offline(self):
        self.assertEqual(bridge._state({"type": "notLoaded"}), "unknown")
        self.assertEqual(bridge._state({"type": "active"}), "busy")
        self.assertEqual(
            bridge._state({"type": "active", "activeFlags": ["waitingOnApproval"]}), "waiting"
        )


if __name__ == "__main__":
    unittest.main()
