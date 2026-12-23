"""Offline dashboard route discovery with synthetic processes and a controlled clock."""

from concurrent.futures import ThreadPoolExecutor
import threading
import unittest
from unittest.mock import patch

import terminals


def processes(pid=41, tty="ttys001", birth="first", foreground=True):
    return {pid: dict(tty=tty, birth=birth, via="iTerm2", foreground=foreground)}


def discover(ps):
    for pid, row in ps.items():
        row["pane"] = ["1", "2", f"{pid}-{row['birth']}", "/dev/" + row["tty"]]


class DisplayRoutesTests(unittest.TestCase):
    def setUp(self):
        clock = patch.object(terminals.time, "monotonic", return_value=100.0)
        scan = patch.object(terminals, "routes", side_effect=discover)
        self.clock = clock.start()
        self.addCleanup(clock.stop)
        self.scan = scan.start()
        self.addCleanup(scan.stop)
        self.display = terminals.DisplayRoutes()

    def test_reuses_pane_but_preserves_current_foreground(self):
        first = processes()
        self.display(first)
        self.clock.return_value += 40
        fresh = processes(foreground=False)
        self.display(fresh)
        self.scan.assert_called_once()
        self.assertEqual(fresh[41]["pane"], first[41]["pane"])
        self.assertFalse(fresh[41]["foreground"])

    def test_each_identity_change_requires_new_discovery(self):
        for changed in (dict(pid=42), dict(tty="ttys002"), dict(birth="second")):
            with self.subTest(changed=changed):
                display = terminals.DisplayRoutes()
                display(processes())
                self.scan.reset_mock()
                rows = processes(**changed)
                expected = processes(**changed)
                discover(expected)
                display(rows)
                self.assertEqual(rows, expected)
                self.scan.assert_called_once()

    def test_expired_route_missing_from_new_scan_is_not_reused(self):
        self.display(processes())
        self.clock.return_value += 46
        self.scan.side_effect = lambda ps: None
        rows = processes()
        self.display(rows)
        self.assertEqual(self.scan.call_count, 2)
        self.assertNotIn("pane", rows[41])
        again = processes()
        self.display(again)
        self.assertNotIn("pane", again[41])

    def test_scan_failure_never_restores_an_old_pane(self):
        self.display(processes())
        self.clock.return_value += 46
        self.scan.side_effect = OSError("unavailable")
        rows = processes()
        try:
            self.display(rows)
        except OSError:
            pass  # Propagating the error to the dashboard is also safe.
        self.assertEqual(self.scan.call_count, 2)
        self.assertNotIn("pane", rows[41])
        self.scan.side_effect = lambda ps: None
        fresh = processes()
        self.display(fresh)
        self.assertNotIn("pane", fresh[41])

    def test_concurrent_refreshes_share_one_scan(self):
        entered = threading.Event()
        release = threading.Event()
        ready = threading.Barrier(4, timeout=5)

        def slow_scan(ps):
            entered.set()
            self.assertTrue(release.wait(timeout=5))
            discover(ps)

        def refresh():
            rows = processes()
            ready.wait()
            self.display(rows)
            return rows[41]["pane"]

        self.scan.side_effect = slow_scan
        with ThreadPoolExecutor(max_workers=4) as pool:
            results = [pool.submit(refresh) for _ in range(4)]
            try:
                self.assertTrue(entered.wait(timeout=5))
            finally:
                release.set()
            panes = [future.result(timeout=5) for future in results]
        self.scan.assert_called_once()
        self.assertEqual(panes, [["1", "2", "41-first", "/dev/ttys001"]] * 4)
