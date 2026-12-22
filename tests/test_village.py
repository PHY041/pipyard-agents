"""Exercise the CLI and local dashboard in memory, with no agents or sockets."""

from contextlib import redirect_stderr, redirect_stdout
from http.client import HTTPResponse
from io import BytesIO, StringIO
import json
import os
from pathlib import Path
import sys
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


class Commands(unittest.TestCase):
    def setUp(self):
        for p in (
            patch.dict(os.environ, CODEX_THREAD_ID=""),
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

    def test_bind_current_thread_and_explicit_unbind(self):
        with (
            patch.dict(os.environ, CODEX_THREAD_ID=CODEX),
            patch.object(app, "bind", return_value={"id": CODEX}) as bind,
        ):
            self.cli("bind")
            bind.assert_called_once_with(CODEX, "My Codex")
            self.cli("unbind", CODEX)
            bind.assert_called_with(CODEX, "", True)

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

    def test_validate_all_targets_and_message_before_sending(self):
        for args in [(CODEX, CODEX), (CODEX, "unknown"), (CODEX, "--sender", CODEX)]:
            with self.subTest(args=args), self.assertRaises(ValueError):
                self.cli("send", *args, text="hello")
        for text in ("", "   ", "/command", "!shell", "two\nlines", "x" * 501):
            with self.subTest(length=len(text)), self.assertRaises(ValueError):
                self.cli("send", CODEX, text=text)
        with patch.dict(os.environ, CODEX_THREAD_ID=CODEX), self.assertRaises(ValueError):
            self.cli("send", CODEX, text="hello")
        app.codex.enqueue.assert_not_called()

    def test_sender_and_message_at_limit(self):
        app.codex.enqueue.return_value = {"tag": "receipt"}
        self.cli("send", CODEX, "--sender", CLAUDE, text="好" * 500 + "\n")
        app.codex.enqueue.assert_called_once_with(CODEX, "好" * 500, sender=CLAUDE)

    def test_wait_routes_receipts_without_sending(self):
        app.codex.wait_for.return_value = app.claude.wait_for.return_value = {}
        app.workers.wait.return_value = {}
        self.cli("wait", CODEX, "ticket", "--timeout", "0")
        self.cli("wait", CLAUDE, "abcdef012345:42", "--timeout", "1")
        self.cli("wait", WORKER, "a" * 32, "--timeout", "2")
        app.codex.wait_for.assert_called_once_with(CODEX, "ticket", 0)
        app.claude.wait_for.assert_called_once_with(ROWS[1], "abcdef012345", 42, 1)
        app.workers.wait.assert_called_once_with(WORKER, "a" * 32, 2)
        app.codex.enqueue.assert_not_called()
        app.claude.send.assert_not_called()
        app.workers.send.assert_not_called()

    def test_send_requires_live_dashboard(self):
        with patch.object(village, "ThreadingHTTPServer") as server, self.assertRaises(ValueError):
            self.cli("serve", "--send")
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


class LocalDashboard(unittest.TestCase):
    def setUp(self):
        self.api = Mock(spec=["public", "roster", "send", "wait"])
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
        source = BytesIO(("\r\n".join(lines) + "\r\n\r\n").encode() + body)
        sink = BytesIO()
        sock = SimpleNamespace(makefile=lambda *args: source, sendall=sink.write)
        (handler or self.live)(sock, ("127.0.0.1", 1234), SimpleNamespace(server_port=8080))
        response = HTTPResponse(SimpleNamespace(makefile=lambda *args: BytesIO(sink.getvalue())))
        response.begin()
        self.assertEqual(response.getheader("Cache-Control"), "no-store")
        return response.status, json.loads(response.read())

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

    def test_read_only_shows_public_roster_and_disables_messaging(self):
        status, data = self.post("roster", handler=self.read_only)
        self.assertEqual(status, 200)
        self.assertFalse(data["writable"])
        self.assertEqual(data["agents"], app.public(ROWS))
        for path in ("send", "wait"):
            self.assertEqual(self.post(path, handler=self.read_only)[0], 403)
        self.api.send.assert_not_called()
        self.api.wait.assert_not_called()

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

    def test_validation_failure_allows_next_send(self):
        self.api.send.side_effect = [ValueError("private"), []]
        payload = {"ids": [CODEX], "text": "status?"}
        status, error = self.post("send", payload)
        self.assertEqual(status, 400)
        self.assertNotIn("private", str(error))
        self.assertEqual(self.post("send", payload)[0], 200)


if __name__ == "__main__":
    unittest.main()
