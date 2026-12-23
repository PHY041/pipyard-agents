"""Display-only Codex discovery. Only the registered roster can authorize delivery."""

from collections import Counter
import threading
import time

import codex_inbound


def _display_rows(threads):
    if not isinstance(threads, list):
        raise ValueError("Expected a thread list")
    ids = Counter()
    rows = []
    for item in threads:
        if not isinstance(item, dict):
            continue
        sid = item.get("id")
        try:
            codex_inbound._check_id(sid)
        except ValueError:
            continue
        ids[sid] += 1
        title = item.get("name")
        name = title.strip()[:80].rstrip() if isinstance(title, str) else ""
        status = item.get("status")
        rows.append(
            dict(
                id=sid,
                name=name if name and name.isprintable() else "Codex " + sid[:8],
                provider="codex",
                via="Codex",
                status=status
                if status in ("busy", "waiting", "idle", "active_hint")
                else "unknown",
                canSend=False,
                recent=True,
            )
        )
    return [row for row in rows if ids[row["id"]] == 1]


class RecentCodex:
    """Cache only projected rows. Merge with fresh registrations at each refresh."""

    def __init__(self, limit=50, ttl=60, *, background=False):
        self.limit = limit
        self.ttl = ttl
        self.background = background
        self._lock = threading.Lock()
        self._loading = False
        self._expires = 0
        self._snapshot = ([], "unavailable")

    def _store(self, rows, state):
        with self._lock:
            self._snapshot = (rows, state)
            self._expires = time.monotonic() + self.ttl
            self._loading = False
            return rows, state, False

    def _refresh(self):
        try:
            rows = _display_rows(codex_inbound.list_threads(self.limit, hints=True))
        except Exception:
            # A missing CLI or a failed read must not hide other providers.
            return self._store([], "unavailable")
        return self._store(rows, "ready")

    def _read(self):
        """Return projected rows, discovery state and whether their hints are cached."""
        with self._lock:
            if self._loading:
                return [], "loading", False
            if time.monotonic() < self._expires:
                return (*self._snapshot, True)
            self._loading = True
        if not self.background:
            return self._refresh()
        try:
            threading.Thread(target=self._refresh, daemon=True).start()
        except RuntimeError:
            return self._store([], "unavailable")
        return [], "loading", False

    def augment(self, rows, checks=None):
        stats = checks.setdefault("codex", {}) if checks is not None else {}
        if stats.get("code") == "cli_missing":
            recent, state, cached = [], "unavailable", False
        else:
            recent, state, cached = self._read()
        # Preserve registered identities and permissions, including when names differ.
        runtime = {
            r["id"]: r["status"] for r in recent if r["status"] in ("busy", "waiting", "idle")
        }
        merged = [
            dict(row, status=runtime[row["id"]])
            if row["provider"] == "codex" and row["id"] in runtime
            else row
            for row in rows
        ]
        existing = {row["id"] for row in merged}
        visible = [row.copy() for row in recent if row["id"] not in existing]
        # A turn can end before the next CLI scan. Recheck only inferred
        # activity, outside the cache lock. Never override reported states.
        if cached:
            hints = [row for row in visible if row["status"] == "active_hint"]
            if hints:
                active = codex_inbound.active_ids([row["id"] for row in hints])
                for row in hints:
                    if row["id"] not in active:
                        row["status"] = "unknown"
        merged.extend(visible)
        # Keep active threads in sight on page one, even with many terminal panes.
        merged.sort(
            key=lambda r: 0
            if r["provider"] == "codex" and r.get("status") in ("busy", "waiting", "active_hint")
            else 1
        )
        codex = [row for row in merged if row["provider"] == "codex"]
        stats.update(
            count=len(codex),
            recent=sum(row.get("recent") is True for row in codex),
            recentState=state,
        )
        stats.setdefault("eligible", sum(bool(row.get("canSend")) for row in codex))
        if stats.get("code", "empty") in ("empty", "found"):
            stats["code"] = "found" if codex else "empty"
        return merged
