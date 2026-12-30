"""Local interactive Claude Code sessions. All writes use a verified pane."""

import os
import json
import re
import secrets
import time
from pathlib import Path

import terminals
from terminals import require, pane

ROOT = Path(os.environ.get("CLAUDE_CONFIG_DIR") or Path.home() / ".claude")
ID = r"[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}"


def metadata(pid):
    path = ROOT / "sessions" / f"{pid}.json"
    require(not path.is_symlink(), "Unexpected session link")
    return json.loads(path.read_bytes())


def inventory(*, display_routes=None, with_routes=True):
    if os.name != "posix":
        return []
    try:
        (ROOT / "sessions").stat()
    except FileNotFoundError:
        return []
    ps = terminals.processes()
    matched = {}
    for pid, r in ps.items():
        try:
            d = metadata(pid)
        except (OSError, ValueError):
            continue
        if (
            not isinstance(d, dict)
            or d.get("pid") != pid
            or d.get("entrypoint") != "cli"
            or d.get("kind") != "interactive"
        ):
            continue
        if (
            not isinstance(d.get("sessionId"), str)
            or not isinstance(d.get("procStart"), str)
            or not re.fullmatch(ID, d.get("sessionId", ""))
            or " ".join(d.get("procStart", "").split()) != r["birth"]
        ):
            continue
        matched[pid] = d
    if not matched:
        return []
    # iTerm2 may trigger an Automation prompt. Only query it for known CLI sessions.
    if with_routes:
        route = display_routes if display_routes is not None else terminals.routes
        route({pid: ps[pid] for pid in matched})
    result = []
    for pid, d in matched.items():
        r = ps[pid]
        result.append(
            dict(
                id=d["sessionId"],
                name=d.get("name") or "Claude " + str(pid),
                status=d.get("status", "unknown"),
                pid=pid,
                provider="claude",
                canSend="pane" in r and r["foreground"] and d.get("status") == "idle",
                **r,
            )
        )
    return sorted(result, key=lambda a: a["tty"])


def state(row):
    d = metadata(row["pid"])
    require(d.get("sessionId") == row["id"] and d.get("pid") == row["pid"], "Session changed")
    return d.get("status")


def check_box(box, expected=""):
    # Terminals pad soft-wrapped rows. Preserve spaces inside each row.
    rows = [re.escape(line.strip()) for line in box[1:].splitlines()]
    pattern = " *".join(rows)
    require(
        box.startswith("❯") and re.fullmatch(pattern, expected),
        "Draft, suggestion or unexpected echo. No Enter sent. Inspect pane before doing anything else.",
    )


def transcript(sid):
    paths = list((ROOT / "projects").glob("*/" + sid + ".jsonl"))
    if not paths:
        return None
    require(len(paths) == 1 and not paths[0].is_symlink(), "Ambiguous transcript")
    return paths[0]


def body(r):
    c = r.get("message", {}).get("content", [])
    if isinstance(c, str):
        return c
    return "\n".join(b["text"] for b in c if b.get("type") == "text")


def final_text(r):
    if (
        r.get("type") == "assistant"
        and not r.get("isApiErrorMessage")
        and r["message"].get("stop_reason") == "end_turn"
    ):
        return body(r)


def _records_after(f, offset):
    """Yield complete JSONL records starting at or after a byte offset."""
    if offset:
        # A receipt can land inside an older write, even inside a UTF-8 character.
        # Check the delimiter before decoding. Keep an aligned first record.
        f.seek(offset - 1)
        if f.read(1) != b"\n" and not f.readline().endswith(b"\n"):
            return
    for line in f:
        if not line.endswith(b"\n"):
            return
        yield f.tell(), json.loads(line)


def wait_for(row, tag, start, seconds):
    deadline = time.monotonic() + seconds
    seen = False
    offset = start
    sid = row["id"]
    while True:
        path = transcript(sid)
        if path:
            require(path.stat().st_size >= start, "Transcript rotated")
            with path.open("rb") as f:
                for start, r in _records_after(f, start):
                    if r.get("sessionId") != sid or r.get("isSidechain") or r.get("isMeta"):
                        continue
                    if r.get("type") == "user" and body(r):
                        require(
                            not seen, "Another user request arrived. Reply attribution uncertain."
                        )
                        seen = body(r).startswith("[Pipyard-" + tag + "] ")
                    if seen and r.get("isApiErrorMessage"):
                        raise ValueError("Claude reported an API error")
                    if seen and final_text(r):
                        return dict(
                            id=sid,
                            receipt=f"{tag}:{offset}",
                            status="answered",
                            reply=final_text(r)[:6000],
                        )
        current = state(row)
        remaining = deadline - time.monotonic()
        if current == "waiting" or remaining <= 0:
            return dict(id=sid, receipt=f"{tag}:{offset}", logged=seen, status="unconfirmed")
        time.sleep(min(1, remaining))


def send(row, text, lockfile):
    import fcntl

    sid = row["id"]
    tag = secrets.token_hex(6)
    message = f"[Pipyard-{tag}] " + text
    with lockfile.open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        require(state(row) == "idle", "Session no longer idle")
        box = pane(row)
        check_box(box)
        path = transcript(sid)
        offset = path.stat().st_size if path else 0
        receipt = f"{tag}:{offset}"
        try:
            require(state(row) == "idle", "Session changed")
            pane(row, "stage", message, box)
            time.sleep(0.45)
            echo = pane(row)
            check_box(echo, message)
            require(state(row) == "idle", "Session changed")
            pane(row, "submit", "", echo)
        except Exception:
            return dict(
                id=sid,
                receipt=receipt,
                status="unconfirmed",
                error="Inspect the pane for a pending draft. Do not resend.",
            )
        return dict(id=sid, receipt=receipt, status="submitted")


def last(sid):
    """Return one completed answer from a bounded tail only on explicit request."""
    require(re.fullmatch(ID, sid), "Use a full session ID")
    path = transcript(sid)
    require(path, "No transcript yet")
    result = None
    with path.open("rb") as f:
        start = max(0, path.stat().st_size - 4 * 1024**2)
        for _, event in _records_after(f, start):
            if event.get("sessionId") != sid or event.get("isSidechain") or event.get("isMeta"):
                continue
            answer = final_text(event)
            if answer:
                result = {"reply": answer[:4000], "timestamp": event.get("timestamp")}
    require(result, "No completed reply in recent history")
    return result
