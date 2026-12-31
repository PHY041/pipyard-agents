"""Opt-in receipt history. No real mailboxes, transcripts or agent commands."""

from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
import json
import os
from pathlib import Path
from subprocess import TimeoutExpired
import sys
from tempfile import TemporaryDirectory
import threading
import unittest
from unittest.mock import patch

import pipyard as app


CODEX, CLAUDE, WORKER = [f"00000000-0000-4000-8000-{n:012d}" for n in range(3)]
TAG, TICKET, MAIL = "a" * 16, "b" * 12 + ":42", "c" * 32
ROWS = [
    dict(id=CODEX, name="Reviewer", provider="codex", canSend=True),
    dict(id=CLAUDE, name="Reviewer", provider="claude", canSend=True),
    dict(id=WORKER, name="Counter", provider="worker", canSend=True),
]


class InboxTest(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.config = Path(tmp.name) / "pipyard"
        self.db = self.config / "inbox.sqlite3"
        for p in (
            patch.object(app, "CONFIG", self.config),
            patch.object(app, "REGISTRY", self.config / "threads.json"),
            patch.dict(os.environ, CODEX_THREAD_ID="", CLAUDE_SESSION_ID=""),
            patch.object(app, "roster", return_value=ROWS),
            patch.object(app, "registry", return_value={CODEX: "Reviewer"}),
            patch.object(app.claude, "inventory", return_value=[ROWS[1]]),
        ):
            p.start()
            self.addCleanup(p.stop)
        self.enqueue = self.fake(app.codex, "enqueue", {"tag": TAG})
        self.query = self.fake(app.codex, "wait_for", dict(id=CODEX, tag=TAG, status="observed"))
        self.submit = self.fake(app.claude, "send", dict(id=CLAUDE, receipt=TICKET, status="submitted"))
        self.check = self.fake(app.claude, "wait_for", dict(
            id=CLAUDE, receipt=TICKET, status="unconfirmed", logged=True
        ))
        self.queue = self.fake(app.workers, "send", dict(id=WORKER, receipt=MAIL, status="queued"))
        self.worker = self.fake(app.workers, "wait", dict(id=WORKER, status="answered", reply="3"))

    def fake(self, module, name, result):
        p = patch.object(module, name, return_value=result)
        self.addCleanup(p.stop)
        return p.start()

    def cli(self, *args, text=""):
        output = StringIO()
        with (
            patch.object(sys, "stdin", StringIO(text)),
            patch.object(sys, "argv", ["pipyard.py", *args]),
            redirect_stdout(output),
        ):
            app.main()
        return json.loads(output.getvalue())

    def test_opt_in_only_and_no_import_from_arbitrary_wait(self):
        self.cli("ask", CODEX, text="old message")
        self.assertFalse(self.cli("inbox")["enabled"])
        self.assertFalse(self.config.exists())
        self.assertTrue(self.cli("inbox", "--enable")["enabled"])
        if os.name == "posix":
            self.assertEqual(self.db.stat().st_mode & 0o077, 0)
        self.query.return_value = dict(id=CODEX, tag=TAG, status="answered", reply="old answer")
        self.cli("wait", CODEX, TAG)
        self.assertEqual(self.cli("inbox")["entries"], [])
        with self.assertRaisesRegex(ValueError, "original ID and receipt"):
            self.cli("inbox", "--detail", "a" * 32)

    def test_cli_ask_retains_correlated_text_only_on_demand(self):
        self.cli("inbox", "--enable")
        self.query.return_value = dict(id=CODEX, tag=TAG, status="answered", reply="answer 🌿")
        rows = self.cli("ask", CODEX, "--sender", CLAUDE, text="review seat 6\n")
        self.assertEqual(rows[0]["reply"], "answer 🌿")
        self.enqueue.assert_called_once_with(CODEX, "review seat 6", sender=CLAUDE)
        summary = self.cli("inbox")
        self.assertTrue(summary["enabled"])
        (entry,) = summary["entries"]
        self.assertEqual((entry["id"], entry["sender"], entry["source"]), (CODEX, CLAUDE, "cli"))
        self.assertEqual((entry["delivery"], entry["status"]), ("queued", "answered"))
        self.assertIsInstance(entry["answeredAt"], int)
        for private in ("review seat 6", "answer 🌿", TAG):
            self.assertNotIn(private, str(summary))
        detail = self.cli("inbox", "--detail", entry["key"])
        self.assertEqual(detail, dict(entry, text="review seat 6", reply="answer 🌿"))
        self.assertNotIn("receipt", detail)
        self.cli("inbox", "--refresh")
        self.query.assert_called_once()
        self.enqueue.assert_called_once()

    def test_mixed_dashboard_note_collates_separate_receipts_and_late_replies(self):
        app.inbox(enabled=True)
        with patch.dict(os.environ, CODEX_THREAD_ID=WORKER):
            app.send([CODEX, CLAUDE, WORKER], "one", from_browser=True)
        items = app.inbox(refresh=True)["entries"]
        self.assertEqual(len({r["key"] for r in items}), 3)
        self.assertEqual(len({r["batch"] for r in items}), 1)
        self.assertTrue(all(r["sender"] is None and r["source"] == "dashboard" for r in items))
        by_id = {r["id"]: r for r in items}
        self.assertEqual(by_id[CLAUDE]["status"], "observed")
        self.assertEqual(by_id[CODEX]["status"], "observed")
        self.assertEqual(app.inbox(key=by_id[WORKER]["key"])["reply"], "3")
        self.check.assert_called_once_with(ROWS[1], "b" * 12, 42, 0)
        self.check.return_value = dict(id=CLAUDE, receipt=TICKET, status="answered", reply="fixed")
        self.query.side_effect = RuntimeError("offline")
        app.inbox(refresh=True)
        detail = app.inbox(key=by_id[CLAUDE]["key"])
        self.assertEqual(detail["reply"], "fixed")
        self.assertEqual(app.inbox(key=by_id[CODEX]["key"])["status"], "observed")
        self.worker.assert_called_once()
        self.enqueue.assert_called_once()
        self.queue.assert_called_once()
        self.submit.assert_called_once()

    def test_ambiguous_delivery_wrong_recipient_or_tag_cannot_pollute_history(self):
        app.inbox(enabled=True)
        self.submit.return_value = dict(id=CLAUDE, receipt=TICKET, status="unconfirmed")
        self.queue.side_effect = ValueError("busy")
        sender = "00000000-0000-4000-8000-000000000099"
        with patch.dict(os.environ, CODEX_THREAD_ID=sender):
            app.send([CLAUDE, CODEX, WORKER], "one")
        (entry,) = app.inbox()["entries"]
        self.assertEqual(entry["sender"], sender)
        self.assertEqual(entry["id"], CODEX)
        self.assertEqual(entry["delivery"], "queued")
        self.assertIsNone(entry["checked"])
        self.query.side_effect = [
            dict(id=CODEX, status="answered", tag="d" * 16, reply="other"),
            dict(id=CLAUDE, status="answered", tag=TAG, reply="other"),
            dict(id=CODEX, status="answered", reply="other"),
            dict(id=CODEX, status="answered", tag=TAG, reply="  "),
        ]
        with redirect_stderr(StringIO()) as errors:
            for _ in range(4):
                app.inbox(refresh=True)
                self.assertIsNone(app.inbox(key=entry["key"])["reply"])
            self.assertNotIn("other", errors.getvalue())
        self.check.assert_not_called()
        self.worker.assert_not_called()

    def test_nonblocking_refresh_excludes_overlap_and_preserves_first_answer(self):
        app.inbox(enabled=True)
        app.send([CODEX], "question")
        started, release = threading.Event(), threading.Event()

        def slow(*args):
            started.set()
            self.assertTrue(release.wait(4))
            return dict(id=CODEX, status="observed", tag=TAG)

        self.query.side_effect = slow
        try:
            state = app.inbox(refresh=True, background=True)
            self.assertTrue(started.wait(2))
            self.assertTrue(state["checking"])
            self.assertTrue(app.inbox(refresh=True, background=True)["checking"])
            self.query.assert_called_once_with(CODEX, TAG, 0)
            self.query.side_effect = None
            self.query.return_value = dict(id=CODEX, status="answered", tag=TAG, reply="ready")
            app.wait(CODEX, TAG, 0)
        finally:
            release.set()
            self.assertTrue(app._CHECKING.acquire(timeout=5))
            app._CHECKING.release()
        (entry,) = app.inbox()["entries"]
        self.assertEqual(entry["status"], "answered")
        self.assertEqual(app.inbox(key=entry["key"])["reply"], "ready")
        self.enqueue.assert_called_once()

    def test_selected_old_exchange_rechecks_only_its_original_receipt_once(self):
        app.inbox(enabled=True)
        with patch.object(app, "_now", return_value=100):
            app.send([CODEX, CLAUDE, WORKER], "question")
        by_id = {row["id"]: row for row in app.inbox()["entries"]}
        key = by_id[CODEX]["key"]
        self.assertEqual(app._pending(True), [])
        self.query.return_value = dict(id=CODEX, tag=TAG, status="answered", reply="late reply")
        detail = self.cli("inbox", "--recheck", key)
        self.assertEqual(detail["reply"], "late reply")
        self.assertEqual(detail, app.inbox(key=key))
        self.assertEqual(detail, app.inbox(recheck=key))
        self.assertNotIn("receipt", detail)
        self.assertNotIn(TAG, str(detail))
        self.query.assert_called_once_with(CODEX, TAG, 0, historical=True)
        self.check.assert_not_called()
        self.worker.assert_not_called()
        self.assertEqual(len(app.inbox()["entries"]), 3)
        self.enqueue.assert_called_once()
        self.submit.assert_called_once()
        self.queue.assert_called_once()

    def test_single_recheck_uses_the_right_adapter_and_never_downgrades_seen(self):
        app.inbox(enabled=True)
        app.send([CLAUDE, WORKER], "question")
        keys = {row["id"]: row["key"] for row in app.inbox()["entries"]}
        self.assertEqual(app.inbox(recheck=keys[CLAUDE])["status"], "observed")
        self.check.assert_called_once_with(ROWS[1], "b" * 12, 42, 0)
        self.check.return_value = dict(id=CLAUDE, receipt=TICKET, status="unconfirmed")
        self.assertEqual(app.inbox(recheck=keys[CLAUDE])["status"], "observed")
        self.assertEqual(app.inbox(recheck=keys[WORKER])["reply"], "3")
        self.worker.assert_called_once_with(WORKER, MAIL, 0)
        self.query.assert_not_called()
        self.queue.assert_called_once()
        self.submit.assert_called_once()

    def test_recheck_rejects_unknown_disabled_mismatched_or_combined_entries(self):
        app.inbox(enabled=True)
        app.send([CODEX], "question")
        key = app.inbox()["entries"][0]["key"]
        for args in ({"recheck": ""}, {"recheck": "z"*32}, {"recheck": "0"*32},
                     {"recheck": key, "refresh": True}, {"recheck": key, "clear": True}):
            with self.assertRaises(ValueError):
                app.inbox(**args)
        app.inbox(enabled=False)
        with self.assertRaises(ValueError):
            app.inbox(recheck=key)
        self.query.assert_not_called()
        app.inbox(enabled=True)
        self.query.return_value = dict(id=CLAUDE, tag=TAG, status="answered", reply="other")
        with self.assertRaisesRegex(ValueError, "Nothing was sent"):
            app.inbox(recheck=key)
        self.assertIsNone(app.inbox(key=key)["reply"])
        app.inbox(clear=True)
        with self.assertRaises(ValueError):
            app.inbox(recheck=key)
        self.query.assert_called_once()
        self.enqueue.assert_called_once()

    def test_recheck_does_not_restart_or_restore_history_after_pause(self):
        app.inbox(enabled=True)
        app.send([CODEX], "question")
        key = app.inbox()["entries"][0]["key"]

        def pause(*args, **kwargs):
            with self.assertRaisesRegex(ValueError, "in progress"):
                app.inbox(recheck=key)
            app.inbox(enabled=False)
            app.inbox(enabled=True)
            return dict(id=CODEX, tag=TAG, status="answered", reply="discard")

        self.query.side_effect = pause
        with self.assertRaisesRegex(ValueError, "changed"):
            app.inbox(recheck=key)
        self.assertIsNone(app.inbox(key=key)["reply"])
        self.query.assert_called_once()
        self.enqueue.assert_called_once()

    def save_workers(self, count, offset=0):
        peers = [dict(ROWS[2], id=f"00000000-0000-4000-8000-{n:012d}") for n in range(count)]
        tickets = [dict(id=row["id"], receipt=f"{offset+i:032x}", status="queued")
                   for i, row in enumerate(peers)]
        app._remember(app._generation(), peers, tickets, "private question", None, False)
        return app.inbox()["entries"][0]["batch"], tickets

    def test_find_question_returns_only_matching_metadata_in_write_order(self):
        app.inbox(enabled=True)
        with patch.object(app, "_now", return_value=100):
            first, _ = self.save_workers(2)
            other, _ = self.save_workers(2, 10)
            last, _ = self.save_workers(1, 20)
        with app._inbox_db(write=True) as db:
            db.execute("UPDATE entries SET text=? WHERE rowid IN (1,5)", ("Review Straße 票_%' secret",))
            db.execute("UPDATE entries SET status='answered',reply=?", ("reply-only Straße 票_%'",))
        before = app.inbox()["entries"]
        with patch.object(app, "_lookup_receipt") as lookup:
            result = self.cli("inbox", "--find-question", text="STRASSE 票_%'\r\n")
            self.assertEqual(self.cli("inbox", "--find-question", text="reply-only"), {"matches": []})
            self.assertEqual(self.cli("inbox", "--find-question", text=".*"), {"matches": []})
        columns = ("key", "batch", "id", "name", "provider", "created", "status")
        self.assertEqual(result, {"matches": [{k: row[k] for k in columns} for row in (before[0], before[-1])]})
        self.assertEqual([r["batch"] for r in result["matches"]], [last, first])
        self.assertNotIn(other, str(result))
        self.assertEqual(app.inbox()["entries"], before)
        lookup.assert_not_called()
        self.queue.assert_not_called()
        app.roster.assert_not_called()

    def test_find_question_requires_active_history_and_one_literal_line(self):
        with self.assertRaisesRegex(ValueError, "off"):
            self.cli("inbox", "--find-question", text="not saved")
        self.assertFalse(self.db.exists())
        app.inbox(enabled=True)
        self.save_workers(1)
        for bad in ("", "  \n", "one\ntwo", "a\t", "\x00", "b"*501, "c"*500 + "\r\nx"):
            with self.assertRaisesRegex(ValueError, "one line"):
                self.cli("inbox", "--find-question", text=bad)
        self.assertEqual(self.cli("inbox", "--find-question", text="x"*500 + "\r\n"), {"matches": []})
        app.inbox(enabled=False)
        with self.assertRaisesRegex(ValueError, "off"):
            self.cli("inbox", "--find-question", text="private")
        app.inbox(enabled=True)
        self.assertEqual(len(self.cli("inbox", "--find-question", text="private")["matches"]), 1)
        app.inbox(clear=True)
        self.assertEqual(self.cli("inbox", "--find-question", text="private"), {"matches": []})

    def test_find_question_rejects_ambiguous_actions_without_echoing_input(self):
        app.inbox(enabled=True)
        self.save_workers(1)
        flag = "--find-question"
        for args in (("--find",), (flag, flag), (flag, "--clear"), (flag, "--refresh"),
                     (flag, "private-fragment"), (flag + "=private-fragment",)):
            error = StringIO()
            with redirect_stderr(error), self.assertRaises(SystemExit):
                self.cli("inbox", *args, text="private-fragment")
            self.assertNotIn("private-fragment", error.getvalue())
        self.assertEqual(len(app.inbox()["entries"]), 1)
        self.worker.assert_not_called()

    def test_find_question_rechecks_after_interactive_input(self):
        app.inbox(enabled=True)
        self.save_workers(1)

        def resume(*args):
            app.inbox(enabled=False)
            app.inbox(enabled=True)
            return "private\n"

        error = StringIO()
        with (
            patch.object(sys, "argv", ["pipyard.py", "inbox", "--find-question"]),
            patch.object(sys, "stdin") as stream, redirect_stdout(StringIO()) as output,
            redirect_stderr(error),
        ):
            stream.isatty.return_value = True
            stream.readline.side_effect = resume
            with self.assertRaisesRegex(ValueError, "changed"):
                app.main()
            self.assertEqual(output.getvalue(), "")
            self.assertNotIn("private", error.getvalue())
            stream.readline.assert_called_once()

    def fill_history(self, size):
        for offset in range(0, size, 6):
            self.save_workers(min(size - offset, 6), 100 + offset)

    def test_history_edge_warns_when_a_six_person_round_now_looks_complete(self):
        app.inbox(enabled=True)
        with patch.object(app, "_now", return_value=100):
            batch, tickets = self.save_workers(6)
            self.fill_history(198)
        self.worker.side_effect = lambda sid, *_: dict(id=sid, status="answered", reply="yes")
        result = self.cli("inbox", "--batch-replies", batch)
        self.assertEqual((result["answered"], result["saved"]), (2, 2))
        self.assertIn("may be missing", result["historyWarning"])
        self.assertEqual([r["id"] for r in result["entries"]], [r["id"] for r in tickets[-2:]])
        self.assertEqual(len(app.inbox()["entries"]), 200)
        self.assertEqual(self.cli("inbox", "--batch-replies", batch)["historyWarning"],
                         result["historyWarning"])
        self.assertEqual(self.worker.call_count, 2)
        self.queue.assert_not_called()

    def test_history_edge_distinguishes_the_oldest_batch_from_a_newer_pair(self):
        app.inbox(enabled=True)
        oldest, _ = self.save_workers(2)
        self.fill_history(197)
        self.assertNotIn("historyWarning", app._batch_replies(oldest))
        self.save_workers(1, 500)  # Exactly 200. No way to tell if this pair was always complete.
        self.assertIn("historyWarning", app._batch_replies(oldest))
        pair, _ = self.save_workers(2, 600)
        self.assertNotIn("historyWarning", app._batch_replies(pair))
        with self.assertRaisesRegex(ValueError, "Batch not saved"):
            app._batch_replies(oldest)
        app.inbox(clear=True)
        six, _ = self.save_workers(6)
        self.fill_history(194)
        self.assertNotIn("historyWarning", app._batch_replies(six))

    def test_history_edge_uses_the_final_snapshot_even_if_nothing_was_evicted(self):
        app.inbox(enabled=True)
        batch, _ = self.save_workers(1)
        self.fill_history(198)

        def finish(sid, *_):
            self.save_workers(1, 500)
            return dict(id=sid, status="answered", reply="done")

        self.worker.side_effect = finish
        self.assertIn("historyWarning", app._batch_replies(batch))
        self.worker.assert_called_once()

    def test_history_edge_reused_receipt_cannot_inherit_an_inflight_reply(self):
        app.inbox(enabled=True)

        def replace(sid, *_):
            # Model retention dropping the old row without a pause or clear.
            with app._inbox_db(write=True) as db:
                db.execute("DELETE FROM entries")
            self.save_workers(1)
            return dict(id=sid, status="answered", reply="old answer")

        self.worker.side_effect = replace
        for check in ("wait", "refresh", "recheck"):
            with self.subTest(check=check):
                app.inbox(clear=True)
                _, (ticket,) = self.save_workers(1)
                key = app.inbox()["entries"][0]["key"]
                if check == "wait":
                    self.assertEqual(app.wait(ticket["id"], ticket["receipt"], 0)["reply"], "old answer")
                elif check == "refresh":
                    app.inbox(refresh=True)
                else:
                    with self.assertRaisesRegex(ValueError, "Exchange not saved"):
                        app.inbox(recheck=key)
                (row,) = app.inbox()["entries"]
                self.assertNotEqual(row["key"], key)
                self.assertEqual(row["status"], "queued")
                self.assertIsNone(app.inbox(key=row["key"])["reply"])
        self.queue.assert_not_called()

    def test_batch_replies_selects_six_original_receipts_and_only_rechecks_pending(self):
        app.inbox(enabled=True)
        with patch.object(app, "_now", return_value=100):
            first, tickets = self.save_workers(6)
            other, _ = self.save_workers(6, 10)  # Same people, time, names and question.

        def read(sid, receipt, timeout):
            if receipt == tickets[3]["receipt"]:
                raise OSError("private path")
            if receipt == tickets[1]["receipt"]:
                return dict(id=sid, status="failed")
            return dict(id=sid, status="answered", reply="answer " + receipt[-1])

        self.worker.side_effect = read
        result = self.cli("inbox", "--batch-replies", first)
        rows = result["entries"]
        self.assertEqual((result["batch"], result["saved"], result["answered"]), (first, 6, 4))
        self.assertEqual([r["id"] for r in rows], [t["id"] for t in tickets])
        self.assertEqual([r.get("reply") for r in rows],
                         ["answer 0", None, "answer 2", None, "answer 4", "answer 5"])
        self.assertEqual(rows[3]["lookup"], "unavailable")
        self.assertEqual({c.args for c in self.worker.call_args_list},
                         {(t["id"], t["receipt"], 0) for t in tickets})
        self.assertEqual(self.worker.call_count, 6)
        for hidden in ("private", "receipt", "generation", other):
            self.assertNotIn(hidden, json.dumps(result))
        self.worker.reset_mock()
        self.worker.side_effect = None
        self.worker.return_value = dict(id=tickets[3]["id"], status="answered", reply="late")
        again = self.cli("inbox", "--batch-replies", first)
        self.assertEqual(again["answered"], 5)
        self.worker.assert_called_once_with(tickets[3]["id"], tickets[3]["receipt"], 0)
        self.assertTrue(all(r["checked"] is None for r in app.inbox()["entries"] if r["batch"] == other))
        self.queue.assert_not_called()

    def test_batch_replies_checks_saved_adapters_and_withholds_wrong_replies(self):
        app.inbox(enabled=True)
        app.send([CODEX, CLAUDE, WORKER], "question")
        batch = app.inbox()["entries"][0]["batch"]
        self.query.return_value = dict(id=CODEX, tag="d"*16, status="answered", reply="wrong")
        result = self.cli("inbox", "--batch-replies", batch)
        self.assertNotIn("wrong", str(result))
        self.assertEqual(result["entries"][0]["lookup"], "unavailable")
        self.assertEqual(result["entries"][1]["status"], "observed")
        self.assertEqual(result["entries"][2]["reply"], "3")
        self.query.assert_called_once_with(CODEX, TAG, 0, historical=True)
        self.check.assert_called_once_with(ROWS[1], "b" * 12, 42, 0)
        self.enqueue.assert_called_once()
        self.submit.assert_called_once()
        self.queue.assert_called_once()

    def test_batch_replies_preserves_other_results_when_discovery_times_out(self):
        app.inbox(enabled=True)
        app.send([CLAUDE, WORKER], "one")
        batch = app.inbox()["entries"][0]["batch"]
        app.claude.inventory.side_effect = TimeoutExpired("private command", 20)
        result = self.cli("inbox", "--batch-replies=" + batch)
        self.assertEqual(result["entries"][0]["lookup"], "unavailable")
        self.assertEqual(result["entries"][1]["reply"], "3")
        self.assertNotIn("private", str(result))
        self.check.assert_not_called()

    def test_batch_replies_requires_explicit_selection_and_rejects_ambiguous_rows(self):
        app.inbox(enabled=True)
        batch, _ = self.save_workers(2)
        for args in (("--batch", batch), ("--batch-replies", batch, "--batch-replies", batch),
                     ("--batch-replies", batch, "--refresh"),
                     ("--batch-replies", batch, "--clear")):
            with redirect_stderr(StringIO()), self.assertRaises(SystemExit):
                self.cli("inbox", *args)
        for value in ("", batch[:20], "g"*32, "f"*32):
            with self.assertRaises(ValueError):
                self.cli("inbox", "--batch-replies", value)
        for field, value in (("id", CODEX), ("source", "dashboard"), ("receipt", TAG)):
            with app._inbox_db(write=True) as db:
                db.execute(f"UPDATE entries SET {field}=? WHERE rowid=2", (value,))
            with self.assertRaises(ValueError):
                self.cli("inbox", "--batch-replies", batch)
            app.inbox(clear=True)
            batch, _ = self.save_workers(2)
        big, _ = self.save_workers(7, 10)
        with self.assertRaises(ValueError):
            self.cli("inbox", "--batch-replies", big)
        app.inbox(enabled=False)
        with self.assertRaises(ValueError):
            self.cli("inbox", "--batch-replies", batch)
        self.worker.assert_not_called()

    def test_batch_replies_discard_results_after_pause_or_eviction(self):
        app.inbox(enabled=True)
        for pause in (True, False):
            app.inbox(clear=True)
            batch, _ = self.save_workers(1)

            def replace(*args):
                if pause:
                    app.inbox(enabled=False)
                    app.inbox(enabled=True)
                else:
                    with app._inbox_db(write=True) as db:
                        db.execute("DELETE FROM entries")
                    self.save_workers(1)  # New key and batch, even with the same receipt.
                return dict(id=CODEX, status="answered", reply="discard")

            self.worker.side_effect = replace
            with self.assertRaises(ValueError):
                self.cli("inbox", "--batch-replies", batch)
            (row,) = app.inbox()["entries"]
            self.assertIsNone(app.inbox(key=row["key"])["reply"])
        self.queue.assert_not_called()

    def test_background_refresh_stops_queued_checks_on_pause_and_resume(self):
        app.inbox(enabled=True)
        for i in range(4):
            ticket = dict(id=WORKER, receipt=f"{i:032x}", status="queued")
            app._remember(app._generation(), ROWS[2:], [ticket], "check", None, False)

        # Hold all three lookup slots while the fourth receipt awaits a slot.
        started = threading.Barrier(4, timeout=5)
        release = threading.Event()

        def slow(*args):
            if not release.is_set():
                started.wait()
                release.wait(5)
            return dict(id=WORKER, status="answered", reply="old check")

        self.worker.side_effect = slow
        try:
            app.inbox(refresh=True, background=True)
            started.wait()
            app.inbox(enabled=False)
            app.inbox(enabled=True)
        finally:
            release.set()
            self.assertTrue(app._CHECKING.acquire(timeout=5))
            app._CHECKING.release()

        self.assertEqual(self.worker.call_count, 3)
        rows = app.inbox()["entries"]
        self.assertEqual(len(rows), 4)
        self.assertTrue(all(r["status"] == "queued" and "generation" not in r for r in rows))
        self.worker.side_effect = None
        self.cli("inbox", "--refresh")
        self.assertEqual(self.worker.call_count, 7)
        self.assertEqual([app.inbox(key=r["key"])["reply"] for r in rows], ["3"] * 4)
        self.queue.assert_not_called()

    def test_refresh_cannot_attach_a_reply_to_a_recreated_delivery(self):
        app.inbox(enabled=True)
        app.send([CODEX], "first")

        def replace(*args):
            app.inbox(clear=True)
            app.send([CODEX], "new")  # The fake adapter reuses the same receipt.
            return dict(id=CODEX, tag=TAG, status="answered", reply="first answer")

        self.query.side_effect = replace
        (row,) = self.cli("inbox", "--refresh")["entries"]
        entry = app.inbox(key=row["key"])
        self.assertEqual((entry["text"], entry["reply"]), ("new", None))
        self.query.assert_called_once()
        self.assertEqual(self.enqueue.call_count, 2)

    def test_wait_returns_the_answer_without_saving_across_a_pause(self):
        app.inbox(enabled=True)
        app.send([CLAUDE], "check")
        key = app.inbox()["entries"][0]["key"]

        def pause(*args):
            app.inbox(enabled=False)
            app.inbox(enabled=True)
            return dict(id=CLAUDE, receipt=TICKET, status="answered", reply="direct answer")

        self.check.side_effect = pause
        self.assertEqual(app.wait(CLAUDE, TICKET, 0)["reply"], "direct answer")
        self.assertIsNone(app.inbox(key=key)["reply"])
        self.submit.assert_called_once()
        self.check.assert_called_once()

    def test_inbox_prefix_cannot_opt_into_plaintext_history(self):
        for option in ("--e", "--en", "--ena", "--enab", "--enabl"):
            error = StringIO()
            with self.subTest(option=option):
                with redirect_stderr(error), self.assertRaises(SystemExit) as ex:
                    self.cli("inbox", option)
                self.assertEqual(ex.exception.code, 2)
                self.assertIn("--enable", error.getvalue())
        self.assertFalse(self.config.exists())
        self.assertTrue(self.cli("inbox", "--enable")["enabled"])

    def test_inbox_prefix_cannot_pause_or_erase_saved_replies(self):
        self.cli("inbox", "--enable")
        self.save_workers(2)
        before = self.cli("inbox")
        for full in ("--disable", "--clear"):
            for length in range(4 if full == "--disable" else 3, len(full)):
                error = StringIO()
                with self.subTest(option=full[:length]):
                    with redirect_stderr(error), self.assertRaises(SystemExit):
                        self.cli("inbox", full[:length])
                    self.assertIn(full, error.getvalue())
                    self.assertEqual(self.cli("inbox"), before)
        self.assertFalse(self.cli("inbox", "--disable")["enabled"])
        with redirect_stderr(StringIO()), self.assertRaises(SystemExit):
            self.cli("inbox", "--cl")
        self.assertEqual(self.cli("inbox", "--enable"), before)
        self.assertEqual(self.cli("inbox", "--clear")["entries"], [])
        self.assertTrue(self.cli("inbox")["enabled"])

    def test_inbox_mixed_prefix_and_full_flag_never_reach_storage(self):
        with patch.object(app, "inbox", return_value={}) as inbox, redirect_stderr(StringIO()):
            for args in (("--c", "--clear"), ("--disable", "--di"), ("--enable", "--e")):
                with self.subTest(args=args), self.assertRaises(SystemExit):
                    self.cli("inbox", *args)
            inbox.assert_not_called()

    def test_pause_and_clear_win_against_in_flight_actions(self):
        app.inbox(enabled=True)
        app.send([CODEX], "question")
        key = app.inbox()["entries"][0]["key"]
        self.assertFalse(self.cli("inbox", "--disable")["enabled"])
        self.assertEqual(app.inbox(refresh=True)["entries"], [])
        self.query.assert_not_called()
        with self.assertRaisesRegex(ValueError, "off"):
            app.inbox(key=key)
        app.inbox(enabled=True)
        self.assertEqual(app.inbox(key=key)["text"], "question")

        def erase(*args, **kwargs):
            self.cli("inbox", "--clear")
            return {"tag": "b" * 16}

        self.enqueue.side_effect = erase
        app.send([CODEX], "during clear")
        app.wait(CODEX, TAG, 0)
        self.assertTrue(app.inbox()["enabled"])
        self.assertEqual(app.inbox()["entries"], [])

    def test_retention_and_reservation_are_bounded(self):
        app.inbox(enabled=True)
        for i in range(202):
            ticket = dict(id=CODEX, status="queued", receipt=f"{i:016x}")
            app._remember(app._generation(), ROWS[:1], [ticket], str(i), None, False)
        entries = app.inbox()["entries"]
        self.assertEqual(len(entries), 200)
        self.assertEqual(app.inbox(key=entries[0]["key"])["text"], "201")
        self.assertEqual(app.inbox(key=entries[-1]["key"])["text"], "2")
        claims = app._pending(True)
        self.assertEqual(len(claims), 4)
        self.assertFalse({r["key"] for r in claims} & {r["key"] for r in app._pending(True)})
        with patch.object(app, "_now", return_value=app._now() + 86_410_000):
            self.assertEqual(app._pending(True), [])
            self.assertEqual(len(app._pending(False)), 4)

    @unittest.skipUnless(os.name == "posix", "POSIX private storage")
    def test_unsafe_destination_does_not_lose_a_delivery_or_write_history(self):
        self.config.mkdir()
        victim = self.config / "untouched"
        victim.write_text("unchanged", encoding="utf8")
        self.db.symlink_to(victim)
        with self.assertRaises(ValueError):
            app.inbox(enabled=True)
        with redirect_stderr(StringIO()) as errors:
            self.assertEqual(app.send([CODEX], "test")[0]["receipt"], TAG)
            self.assertIn("original receipt", errors.getvalue())
        self.enqueue.assert_called_once()
        self.assertEqual(victim.read_text(encoding="utf8"), "unchanged")
