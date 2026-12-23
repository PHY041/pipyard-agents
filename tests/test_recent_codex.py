import json
import unittest
from unittest.mock import patch

from recent_codex import RecentCodex


A, B, C, D = [f"{i:08d}-0000-0000-0000-000000000000" for i in range(4)]


@patch("recent_codex.codex_inbound.list_threads")
class TestRecentCodex(unittest.TestCase):
    def test_registered_first_skip_collisions_and_ambiguous_threads(self, discover):
        discover.return_value = [{"id": sid, "name": "same"} for sid in (A, B, C, C, D)]
        rows = [
            dict(id=A, provider="codex", name="Bound", canSend=True),
            dict(id=B, provider="worker", name="same", canSend=True),
        ]
        checks = {
            "codex": dict(count=1, eligible=1, code="found"),
            "worker": {"count": 1},
        }
        result = RecentCodex().augment(rows, checks)
        discover.assert_called_once_with(50, hints=True)
        self.assertEqual(len(rows), 2)
        self.assertEqual(
            result,
            rows
            + [
                dict(
                    id=D,
                    name="same",
                    provider="codex",
                    via="Codex",
                    status="unknown",
                    canSend=False,
                    recent=True,
                )
            ],
        )
        self.assertEqual(
            checks["codex"],
            dict(count=2, eligible=1, code="found", recent=1, recentState="ready"),
        )
        self.assertEqual(checks["worker"], {"count": 1})

    def test_safe_projection_and_explicit_status_only(self, discover):
        discover.return_value = [
            None,
            {},
            {"id": []},
            {"id": "bad"},
            dict(
                id=A,
                name="  修复  ",
                status="waiting",
                preview="PRIVATE",
                cwd="PRIVATE",
            ),
            dict(id=B, name="x" * 100, status="busy", canSend=True),
            dict(id=C, name="a\nPRIVATE", status="idle"),
            dict(id=D, name=["PRIVATE"], status={"type": "active"}),
        ]
        checks = {"codex": dict(code="empty", eligible=0)}
        result = RecentCodex().augment([], checks)
        self.assertEqual(
            [r["name"] for r in result],
            ["修复", "x" * 80, "Codex 00000002", "Codex 00000003"],
        )
        self.assertEqual([r["status"] for r in result], ["waiting", "busy", "idle", "unknown"])
        self.assertFalse(any(r["canSend"] for r in result))
        self.assertNotIn("PRIVATE", json.dumps([result, checks]))
        self.assertEqual(
            checks["codex"],
            dict(code="found", count=4, eligible=0, recent=4, recentState="ready"),
        )

    def test_cache_merges_against_current_roster(self, discover):
        discover.return_value = [dict(id=A, name="Initial")]
        cache = RecentCodex(limit=5)
        cache.augment([], None)[0]["canSend"] = True
        self.assertFalse(cache.augment([])[0]["canSend"])
        bound = [dict(id=A, provider="codex", name="New", canSend=True)]
        self.assertEqual(cache.augment(bound), bound)
        discover.assert_called_once_with(5, hints=True)

    def test_only_cached_hints_are_rechecked_without_mutating_the_snapshot(self, discover):
        discover.return_value = [
            dict(id=A, status="active_hint"),
            dict(id=B, status="waiting"),
            dict(id=C, status="busy"),
            dict(id=D, status="unknown"),
        ]
        cache = RecentCodex(ttl=24)
        checks = {}

        def view():
            rows = cache.augment([], checks)
            self.assertTrue(all(row["recent"] and not row["canSend"] for row in rows))
            self.assertEqual(checks["codex"]["eligible"], 0)
            return {row["id"]: row["status"] for row in rows}

        with (
            patch("recent_codex.time.monotonic", return_value=100) as clock,
            patch("recent_codex.codex_inbound.active_ids", return_value=set()) as activity,
        ):
            self.assertEqual(view()[A], "active_hint")
            activity.assert_not_called()
            clock.return_value = 112
            self.assertEqual(view(), {A: "unknown", B: "waiting", C: "busy", D: "unknown"})
            activity.assert_called_once_with([A])
            activity.return_value = {A}
            clock.return_value = 123
            self.assertEqual(view()[A], "active_hint")
            self.assertEqual(activity.call_count, 2)
            discover.assert_called_once_with(50, hints=True)

    def test_registered_identity_supersedes_cached_hint_without_a_second_lookup(self, discover):
        discover.return_value = [dict(id=A, status="active_hint", name="Previous")]
        cache = RecentCodex()
        bound = dict(id=A, provider="codex", name="Bound", status="waiting", canSend=True)
        with patch("recent_codex.codex_inbound.active_ids") as activity:
            cache.augment([])
            self.assertEqual(cache.augment([bound]), [bound])
            activity.assert_not_called()
        discover.assert_called_once_with(50, hints=True)

    def test_active_threads_visible_without_upgrading_permissions(self, discover):
        discover.return_value = [
            dict(id=B, status="unknown"),
            dict(id=A, name="New", status="waiting"),
            dict(id=C, status="active_hint"),
        ]
        registered = dict(id=A, name="Original", status="unknown", provider="codex", canSend=True)
        rows = [dict(id=D, provider="claude"), registered]
        result = RecentCodex().augment(rows)
        self.assertEqual([r["id"] for r in result], [A, C, D, B])
        self.assertEqual(result[0], dict(registered, status="waiting"))
        self.assertEqual(registered["status"], "unknown")
        self.assertFalse(result[1]["canSend"])

    def test_missing_cli_failure_cooldown_and_recovery(self, discover):
        cache = RecentCodex(ttl=10)
        rows = [dict(id=A, provider="claude")]
        checks = {"codex": {"code": "cli_missing"}}
        self.assertEqual(cache.augment(rows, checks), rows)
        self.assertEqual(checks["codex"]["recentState"], "unavailable")
        discover.assert_not_called()
        discover.side_effect = [[dict(id=B)], RuntimeError("PRIVATE"), []]
        checks = {}
        with patch("recent_codex.time.monotonic", return_value=1) as clock:
            self.assertEqual(len(cache.augment(rows, checks)), 2)
            clock.return_value = 12
            for _ in range(2):
                self.assertEqual(cache.augment(rows, checks), rows)
                self.assertEqual(checks["codex"]["recentState"], "unavailable")
                self.assertEqual(checks["codex"]["recent"], 0)
                self.assertNotIn("PRIVATE", json.dumps(checks))
            self.assertEqual(discover.call_count, 2)
            clock.return_value = 23
            self.assertEqual(cache.augment(rows, checks), rows)
            self.assertEqual(checks["codex"]["recentState"], "ready")

    def test_overlapping_refresh_does_not_launch_another_query(self, discover):
        cache = RecentCodex()
        checks = {}
        discover.side_effect = lambda limit, **options: cache.augment([], checks)
        self.assertEqual(cache.augment([]), [])
        self.assertEqual(checks["codex"]["recentState"], "loading")
        discover.assert_called_once()

    def test_background_returns_registered_immediately_and_refreshes_once(self, discover):
        discover.side_effect = [[dict(id=B)], [dict(id=C)]]
        cache = RecentCodex(background=True)
        bound = [dict(id=A, provider="codex", canSend=True)]
        checks = {}
        with (
            patch("recent_codex.threading.Thread") as thread,
            patch("recent_codex.time.monotonic") as clock,
        ):
            for i, expected in enumerate([B, C], 1):
                clock.return_value = i * 61
                for _ in range(2):
                    self.assertEqual(cache.augment(bound, checks), bound)
                    self.assertEqual(checks["codex"]["recentState"], "loading")
                self.assertEqual(thread.return_value.start.call_count, i)
                self.assertTrue(thread.call_args.kwargs["daemon"])
                thread.call_args.kwargs["target"]()  # Finish the pending job deterministically.
                self.assertEqual(cache.augment(bound, checks)[1]["id"], expected)
                self.assertEqual(checks["codex"]["recentState"], "ready")
                self.assertEqual(discover.call_count, i)

    def test_unavailable_thread_does_not_stick_in_loading(self, discover):
        cache = RecentCodex(background=True)
        checks = {}
        with patch("recent_codex.threading.Thread", side_effect=RuntimeError("PRIVATE")) as thread:
            for _ in range(2):
                self.assertEqual(cache.augment([], checks), [])
                self.assertEqual(checks["codex"]["recentState"], "unavailable")
            thread.assert_called_once()
        discover.assert_not_called()
