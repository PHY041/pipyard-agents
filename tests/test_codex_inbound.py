"""Offline tests for the public queue and transcript adapters."""

from contextlib import contextmanager
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import tempfile
import time
from subprocess import CompletedProcess, TimeoutExpired
import unittest
from unittest.mock import patch

import codex_inbound as bridge
from recent_codex import RecentCodex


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
    def test_fractional_wait_rejects_invalid_budgets_before_reading(self):
        with patch.object(bridge, "_reader") as reader:
            for seconds in (True, False, "1", -0.01, 600.01, float("nan"), float("inf")):
                with self.subTest(seconds=seconds), self.assertRaises(ValueError):
                    bridge.wait_for(THREAD, TAG, seconds)
            reader.assert_not_called()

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
            def call(method, params, **kwargs):
                self.assertEqual(method, "thread/items/list")
                self.assertEqual(params["threadId"], THREAD)
                self.assertEqual(params["sortDirection"], "desc")
                return {"data": [answer(), question()]}

            yield call

        with patch.object(bridge, "_reader", fake_reader):
            self.assertEqual(bridge.wait_for(THREAD, TAG, 0)["status"], "answered")

    def test_receipt_can_span_pages_or_fall_entirely_behind_newer_work(self):
        activity = {"turnId": "A", "item": {"type": "commandExecution"}}
        for newer, between, status, reads in (
            (0, 62, "answered", 1),
            (0, 63, "answered", 2),
            (64, 0, "answered", 2),
            (192, 62, "answered", 4),
            (192, 63, "unconfirmed", 4),
        ):
            items = [activity] * newer + [answer()] + [activity] * between + [question()]
            pages = {
                None if i == 0 else f"opaque:{i}": {
                    "data": items[i : i + 64],
                    "nextCursor": f"opaque:{i + 64}",
                }
                for i in range(0, len(items), 64)
            }

            def lookup(method, params, **kwargs):
                self.assertEqual(method, "thread/items/list")
                self.assertEqual(params["threadId"], THREAD)
                self.assertEqual(params["sortDirection"], "desc")
                self.assertEqual(params["limit"], 64)
                return pages[params.get("cursor")]

            with self.subTest(newer=newer, between=between), patch.object(bridge, "_reader") as reader:
                call = reader.return_value.__enter__.return_value
                call.side_effect = lookup
                result = bridge.wait_for(THREAD, TAG, 0)
                self.assertEqual(result["status"], status)
                self.assertEqual(result.get("reply"), "OK" if status == "answered" else None)
                self.assertEqual(call.call_count, reads)

    def test_only_explicit_rechecks_go_past_four_pages_and_stop_at_sixteen(self):
        gap = {"item": {"type": "commandExecution"}}
        for historical, newer, status, reads in (
            (False, 270, "unconfirmed", 4),
            (True, 270, "answered", 5),
            (True, 1022, "answered", 16),
            (True, 1023, "unconfirmed", 16),
        ):
            rows = [gap] * newer + [answer(), question()]

            def lookup(method, params, *, timeout):
                self.assertEqual(method, "thread/items/list")
                self.assertEqual(params["threadId"], THREAD)
                self.assertTrue(0 < timeout <= bridge._LOOKUP_SECONDS)
                offset = int(params.get("cursor", "0"))
                end = offset + params["limit"]
                return {"data": rows[offset:end], "nextCursor": str(end)}

            with self.subTest(historical=historical, newer=newer), patch.object(bridge, "_reader") as reader:
                call = reader.return_value.__enter__.return_value
                call.side_effect = lookup
                result = bridge.wait_for(THREAD, TAG, 0, historical=historical)
                self.assertEqual(result["status"], status)
                self.assertEqual(call.call_count, reads)

    def test_historical_wait_remembers_observed_without_repeated_deep_lookup(self):
        now = 0
        pages = []

        def advance(seconds):
            nonlocal now
            now += seconds

        def lookup(method, params, *, timeout):
            page = int(params.get("cursor", "1"))
            pages.append(page)
            # A final answer in a different turn cannot satisfy this receipt.
            rows = [answer(turn="another"), question()] if page == 6 else [question("irrelevant")]
            return {"data": rows, "nextCursor": str(page + 1)}

        with (
            patch.object(bridge, "_reader") as reader,
            patch.object(bridge.time, "monotonic", side_effect=lambda: now),
            patch.object(bridge.time, "sleep", side_effect=advance),
        ):
            reader.return_value.__enter__.return_value.side_effect = lookup
            result = bridge.wait_for(THREAD, TAG, 4, historical=True)
            self.assertEqual(result, dict(id=THREAD, tag=TAG, status="observed"))
            self.assertEqual(pages, [1, 2, 3, 4, 5, 6, 1, 1, 2, 3, 4])

    def test_pages_keep_the_original_turn_and_user_message_boundaries(self):
        for first, second in (
            ([answer(turn="B")], [question()]),
            ([answer()], [question("other"), question()]),
            ([answer("commentary")], [question()]),
            ([answer(turn=None)], [dict(question(), turnId=None)]),
        ):
            with self.subTest(first=first), patch.object(bridge, "_reader") as reader:
                call = reader.return_value.__enter__.return_value
                call.side_effect = [
                    {"data": first, "nextCursor": "older"},
                    {"data": second, "nextCursor": "unused"},
                ]
                self.assertEqual(bridge.wait_for(THREAD, TAG, 0)["status"], "observed")
                self.assertEqual(call.call_count, 2)

    def test_stop_at_missing_invalid_or_repeated_cursor(self):
        for cursor, count in ((None, 1), ("", 1), ("  ", 1), (42, 1), (["bad"], 1), ("same", 2)):
            with self.subTest(cursor=cursor), patch.object(bridge, "_reader") as reader:
                call = reader.return_value.__enter__.return_value
                call.return_value = {"data": [answer()], "nextCursor": cursor}
                self.assertEqual(bridge.wait_for(THREAD, TAG, 0)["status"], "unconfirmed")
                self.assertEqual(call.call_count, count)

    def test_pages_share_a_single_lookup_timeout(self):
        with (
            patch.object(bridge, "_reader") as reader,
            patch.object(bridge.time, "monotonic") as clock,
        ):
            clock.return_value = 0
            call = reader.return_value.__enter__.return_value

            def slow_page(method, params, *, timeout):
                clock.return_value += 6
                return {"data": [answer()], "nextCursor": str(clock.return_value)}

            call.side_effect = slow_page
            self.assertEqual(bridge.wait_for(THREAD, TAG, 0)["status"], "unconfirmed")
            self.assertEqual([request.kwargs["timeout"] for request in call.call_args_list], [12, 6])

    def test_repeated_fractional_clock_tick_cannot_extend_the_lookup_budget(self):
        # On a coarse clock both reads can return exactly the same fractional tick.
        with (
            patch.object(bridge, "_reader") as reader,
            patch.object(bridge.time, "monotonic", return_value=53.001),
        ):
            call = reader.return_value.__enter__.return_value
            call.side_effect = [
                {"data": [answer()], "nextCursor": "older"},
                {"data": [question()]},
            ]
            self.assertEqual(bridge.wait_for(THREAD, TAG, 0, historical=True)["status"], "answered")
            self.assertEqual([c.kwargs["timeout"] for c in call.call_args_list], [12, 12])

    def test_long_wait_does_not_walk_old_history_on_every_poll(self):
        now = 0
        cursors = []

        def advance(seconds):
            nonlocal now
            now += seconds

        def lookup(method, params, **kwargs):
            cursor = params.get("cursor")
            cursors.append(cursor)
            if cursor is None:
                return {"data": [answer()], "nextCursor": "older"}
            return {"data": [question()] if now == 6 else [question("other")]}

        with (
            patch.object(bridge, "_reader") as reader,
            patch.object(bridge.time, "monotonic", side_effect=lambda: now),
            patch.object(bridge.time, "sleep", side_effect=advance),
        ):
            reader.return_value.__enter__.return_value.side_effect = lookup
            self.assertEqual(bridge.wait_for(THREAD, TAG, 6)["status"], "answered")
            self.assertEqual(cursors, [None, "older", None, None, None, "older"])

    def test_unloaded_is_not_offline(self):
        self.assertEqual(bridge._state({"type": "notLoaded"}), "unknown")
        self.assertEqual(bridge._state({"type": "active"}), "busy")
        self.assertEqual(
            bridge._state({"type": "active", "activeFlags": ["waitingOnApproval"]}),
            "waiting",
        )

    def test_one_bad_flag_list_cannot_hide_peers_or_infer_work(self):
        suspect = dict(id=THREAD, updatedAt=999)
        waiting = dict(
            id=QUEUE,
            updatedAt=999,
            status=dict(type="active", activeFlags=["waitingOnUserInput"]),
        )
        malformed = [
            None,
            False,
            "waitingOnApproval",
            {"waitingOnApproval": True},
            [{}],
            [[]],
            [1],
            [""],
            [" waitingOnApproval"],
            ["waitingOnUserInput\n"],
        ]
        with (
            patch.object(bridge, "_reader") as reader,
            patch.object(bridge.time, "time", return_value=1000),
            patch.object(bridge, "activity", return_value="active_hint") as hint,
        ):
            reader.return_value.__enter__.return_value.return_value = {"data": [suspect, waiting]}
            for flags in malformed:
                with self.subTest(flags=flags):
                    suspect["status"] = dict(type="active", activeFlags=flags)
                    rows = bridge.list_threads(hints=True)
                    self.assertEqual([r["status"] for r in rows], ["unknown", "waiting"])
            hint.assert_not_called()

    def test_explicit_wait_survives_a_malformed_sibling_flag(self):
        for flag in ("waitingOnApproval", "waitingOnUserInput"):
            for flags in ([flag, {}], [[], flag]):
                self.assertEqual(bridge._state(dict(type="active", activeFlags=flags)), "waiting")
        self.assertEqual(bridge._state(dict(type="active", activeFlags=[])), "busy")

    def test_invalid_name_and_extreme_timestamp_are_isolated_to_one_row(self):
        suspect = dict(id=THREAD, updatedAt=10**400, status={"type": "notLoaded"})
        peer = dict(id=QUEUE, name="整理笔记", updatedAt=1000, status={"type": "notLoaded"})
        with (
            patch.object(bridge, "_reader") as reader,
            patch.object(bridge.time, "time", return_value=1000.0),
            patch.object(bridge, "activity", return_value="active_hint") as hint,
        ):
            reader.return_value.__enter__.return_value.return_value = {"data": [suspect, peer]}
            for name in ({"preview": "private"}, "broken\ud800", "hidden\nlabel"):
                with self.subTest(name=name):
                    suspect["name"] = name
                    rows = bridge.list_threads()
                    self.assertEqual(rows[0]["name"], "Codex " + THREAD[:8])
                    self.assertEqual(rows[1]["name"], "整理笔记")
            hint.assert_not_called()
            rows = bridge.list_threads(hints=True)
            self.assertEqual([r["status"] for r in rows], ["unknown", "active_hint"])
            hint.assert_called_once_with(QUEUE)

    def test_recent_activity_uses_event_timestamps_and_stops_at_end(self):
        # ISO timestamps round to microseconds. A fractional wall clock can round
        # up and turn an event at "now" into a future event on fast clocks.
        now = datetime(2026, 6, 1, 12, 0, 0, 125000, tzinfo=timezone.utc).timestamp()

        def event(kind, seconds=0):
            stamp = datetime.fromtimestamp(now - seconds, timezone.utc).isoformat()
            return (
                json.dumps(
                    dict(
                        timestamp=stamp,
                        ordinal=2,
                        type="event_msg",
                        payload=dict(type=kind, text="private"),
                    )
                ).encode()
                + b"\n"
            )

        start = event("task_started")
        token = event("token_count")
        self.assertEqual(bridge._hint(start, now), "active_hint")
        self.assertEqual(bridge._hint(event("task_started", 180), now), "active_hint")
        self.assertEqual(bridge._hint(event("raw_response_completed"), now), "active_hint")
        for end in ("turn_aborted", "task_complete"):
            self.assertEqual(bridge._hint(start + event(end) + token, now), "unknown")
            self.assertEqual(bridge._hint(start + event(end) + start, now), "active_hint")
        for invalid in (
            event("item_completed"),
            event("task_started", 180.000001),
            event("task_started", -0.000001),
            event("task_started", 181),
            event("task_started", -10),
            b"user content" + start,
        ):
            self.assertEqual(bridge._hint(invalid, now), "unknown")
        with (
            tempfile.TemporaryDirectory() as root,
            patch.dict(os.environ, CODEX_HOME=root),
            patch.object(bridge.time, "time", return_value=now),
        ):
            folder = Path(root) / "sessions" / "2026" / "06" / "01"
            folder.mkdir(parents=True)
            path = folder / ("rollout-sample-" + THREAD + ".jsonl")
            path.write_bytes(b"x" * 300000 + b"\n" + token)
            os.utime(path, (now - 1, now - 1))
            self.assertEqual(bridge.activity(THREAD), "active_hint")
            path.write_bytes(start + event("task_complete"))
            os.utime(path, (now - 1, now - 1))
            self.assertEqual(bridge.activity(THREAD), "unknown")
            self.assertEqual(bridge.activity(QUEUE), "unknown")

    def test_batch_rechecks_only_requested_ids_and_handles_one_missing_file(self):
        other = "00000000-0000-4000-8000-000000000003"
        now = 1780272000
        stamp = datetime.fromtimestamp(now, timezone.utc).isoformat()
        start = json.dumps(
            dict(timestamp=stamp, type="event_msg", payload=dict(type="task_started"))
        )
        with (
            tempfile.TemporaryDirectory() as root,
            patch.dict(os.environ, CODEX_HOME=root),
            patch.object(bridge.time, "time", return_value=now),
        ):
            folder = Path(root) / "sessions" / "2026" / "06" / "01"
            folder.mkdir(parents=True)
            for sid in (THREAD, QUEUE, other):
                path = folder / f"rollout-sample-{sid}.jsonl"
                path.write_text(start + "\n", encoding="utf-8")
                os.utime(path, (now - 1, now - 1))

            opened = []
            original = Path.open

            def guarded_open(path, *args, **kwargs):
                opened.append(path.name)
                if QUEUE in path.name:
                    raise FileNotFoundError("Rotated during scan")
                return original(path, *args, **kwargs)

            with patch.object(Path, "open", guarded_open):
                self.assertEqual(bridge.active_ids([THREAD, QUEUE, THREAD]), {THREAD})
                self.assertCountEqual(
                    opened, [f"rollout-sample-{sid}.jsonl" for sid in (THREAD, QUEUE)]
                )
                opened.clear()
                self.assertEqual(bridge.active_ids([]), set())
                with self.assertRaises(ValueError):
                    bridge.active_ids([THREAD, "*"])
                self.assertEqual(opened, [])

    def test_discovery_and_dashboard_use_different_read_only_windows(self):
        threads = [
            dict(id=f"00000000-0000-4000-8000-{i:012d}", name=f"Thread {i}", status={"type": "idle"})
            for i in range(1, 52)
        ]

        def read(method, params):
            self.assertEqual(method, "thread/list")
            self.assertTrue(params["currentAccountOnly"])
            self.assertFalse(params["archived"])
            self.assertEqual(params["sortKey"], "updated_at")
            return {"data": threads[:params["limit"]], "nextCursor": "another-page"}

        with patch.object(bridge, "_reader") as reader:
            reader.return_value.__enter__.return_value.side_effect = read
            cli = bridge.list_threads()
            dashboard = RecentCodex().augment([])
        self.assertEqual([t["id"] for t in cli], [t["id"] for t in threads[:20]])
        self.assertEqual([t["id"] for t in dashboard], [t["id"] for t in threads[:50]])
        self.assertFalse(any(t["canSend"] for t in dashboard))

    def test_dashboard_uses_index_and_limits_activity_to_fresh_unloaded_threads(self):
        now = int(time.time())
        threads = [
            dict(
                id=THREAD,
                updatedAt=now,
                status={"type": "notLoaded"},
                preview="private",
            ),
            dict(id=QUEUE, updatedAt=now - 700, status={"type": "notLoaded"}),
            dict(id="bad", updatedAt=now),
        ]
        with (
            patch.object(bridge, "_reader") as reader,
            patch.object(bridge, "activity", return_value="active_hint") as hint,
        ):
            rpc = reader.return_value.__enter__.return_value
            rpc.return_value = {"data": threads}
            bridge.list_threads()
            hint.assert_not_called()
            result = bridge.list_threads(50, hints=True)
            rpc.assert_called_with(
                "thread/list",
                dict(
                    limit=50,
                    sortKey="updated_at",
                    archived=False,
                    currentAccountOnly=True,
                    useStateDbOnly=True,
                ),
            )
            hint.assert_called_once_with(THREAD)
            self.assertEqual([r["status"] for r in result], ["active_hint", "unknown"])
            self.assertNotIn("private", json.dumps(result))
            threads[0]["status"] = {
                "type": "active",
                "activeFlags": ["waitingOnUserInput"],
            }
            self.assertEqual(bridge.list_threads(hints=True)[0]["status"], "waiting")
            hint.assert_called_once()


if __name__ == "__main__":
    unittest.main()
