"""Pipyard - a tiny village for local agents."""

import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys

import claude_sessions as claude
import codex_inbound as codex
import workers
from terminals import require

HERE = Path(__file__).resolve().parent
CONFIG = Path.home() / ".config" / "pipyard"
REGISTRY = CONFIG / "threads.json"
PUBLIC = ("id", "name", "provider", "via", "status", "canSend", "tty", "manual", "recent")
WORKER_RECEIPT = re.compile("[a-f0-9]{32}")
_NO_TEAM = object()  # An explicit JSON null must never fall back to ordinary delivery.


def uuid(value):
    require(isinstance(value, str) and re.fullmatch(claude.ID, value), "Full UUID required")
    return value


def config():
    CONFIG.mkdir(mode=0o700, parents=True, exist_ok=True)
    require(not CONFIG.is_symlink(), "Unexpected configuration path")
    return CONFIG


def registry():
    try:
        data = json.loads(REGISTRY.read_text(encoding="utf8"))
    except FileNotFoundError:
        return {}
    require(
        isinstance(data, dict) and all(isinstance(label, str) for label in data.values()),
        "Invalid Codex registry",
    )
    return {uuid(key): name for key, name in data.items()}


def bind(thread, label, remove=False):
    config()
    items = registry()
    uuid(thread)
    if remove:
        require(thread in items, "No registration")
        del items[thread]
    else:
        require(0 < len(label) <= 80 and label.isprintable(), "Use a short display name")
        items[thread] = label
    temp = CONFIG / f"threads-{os.getpid()}.tmp"
    with temp.open("x", encoding="utf8") as f:
        json.dump(items, f)
    temp.replace(REGISTRY)
    return dict(id=thread, status="unbound" if remove else "bound")


def activity(thread):
    return codex.activity(thread)


DISCOVERY_ERRORS = (OSError, ValueError, subprocess.TimeoutExpired)


def _codex_rows():
    installed = bool(shutil.which("codex"))
    return [
        dict(
            id=key,
            name=name,
            provider="codex",
            via="Codex CLI",
            status=activity(key),
            canSend=installed,
        )
        for key, name in registry().items()
    ]


def roster(include_claude=True, *, checks=None, display_routes=None):
    """A failed source must not hide healthy peers. Never expose exception details."""
    rows = []
    for source, discover in (
        ("codex", _codex_rows),
        ("claude", claude.inventory),
        ("worker", workers.roster),
    ):
        if source == "claude" and not include_claude:
            continue
        try:
            if source == "claude" and display_routes is not None:
                found = discover(display_routes=display_routes)
            else:
                found = discover()
            code = "found" if found else "empty"
            if source == "codex" and not shutil.which("codex"):
                code = "cli_missing"
            if source == "claude":
                if os.name != "posix":
                    code = "unsupported"
                elif found and not any("pane" in row for row in found):
                    code = "view_only"
        except DISCOVERY_ERRORS:
            found = []
            code = "unavailable"
        rows.extend(found)
        if checks is not None:
            checks[source] = dict(
                code=code, count=len(found), eligible=sum(bool(r["canSend"]) for r in found)
            )
    return rows


def doctor():
    """Provider-level discovery only. No session IDs, titles, paths or messages."""
    checks = {}
    roster(checks=checks)
    return checks


def check_codex_cli():
    """Inspect help on explicit request. Never scan sessions or infer delivery."""
    cli = shutil.which("codex")

    def check(command, required):
        if not cli:
            return "cli_missing"
        try:
            result = subprocess.run(
                [cli, command, "--help"],
                stdin=subprocess.DEVNULL,
                stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL,
                timeout=5,
                encoding="utf-8",
                errors="replace",
            )
        except (OSError, subprocess.TimeoutExpired):
            return "help_unavailable"
        if result.returncode:
            return "help_unavailable"
        # Match option rows, including "-m, --message", not examples or longer names.
        flags = set(re.findall(r"^[ \t]*(?:-\w,[ \t]+)?(--[\w-]+)(?=[\s=]|$)", result.stdout, re.M))
        return "flags_listed" if required <= flags else "check_help"

    return {
        "queue": check("queue", {"--thread", "--message"}),
        "app-server": check("app-server", {"--stdio"}),
    }


def public(rows):
    return [{k: r[k] for k in PUBLIC if k in r} for r in rows]


def resolve(rows, sid):
    hits = [r for r in rows if r["id"] == uuid(sid)]
    require(len(hits) == 1, "Unknown or ambiguous agent. Refresh the village.")
    return hits[0]


def _team_targets(ids, team):
    """Recheck every pinned identity before starting any delivery."""
    invalid = "Invalid team selection."
    require(isinstance(team, list) and 2 <= len(team) == len(ids) <= 6, invalid)
    for sid, member in zip(ids, team):
        require(
            isinstance(member, dict)
            and member.keys() == {"id", "provider", "name"}
            and member["id"] == uuid(sid)
            and member["provider"] in ("claude", "codex", "worker")
            and isinstance(member["name"], str)
            and member["name"].strip(),
            invalid,
        )
    # Even an all-Codex team must detect conflicting UUIDs from other providers.
    rows = roster()
    targets = [resolve(rows, sid) for sid in ids]
    for row, member in zip(targets, team):
        require(
            row.get("provider") == member["provider"]
            and row.get("name") == member["name"]
            and row.get("status") != "offline"
            and row.get("canSend") is True,
            "Team changed or unavailable. Refresh the village.",
        )
    return targets


def send(ids, text, sender=None, *, from_browser=False, team=_NO_TEAM):
    require(
        isinstance(ids, list)
        and 1 <= len(ids) <= 6
        and all(isinstance(sid, str) for sid in ids)
        and len(set(ids)) == len(ids),
        "Choose 1–6 distinct agents",
    )
    require(
        isinstance(text, str)
        and 0 < len(text) <= 500
        and text.isprintable()
        and text.strip()
        and text.strip()[0] not in "/!",
        "Use 1–500 plain characters on one line",
    )
    if sender:
        require(uuid(sender) not in ids, "Cannot send to yourself")
    require(
        from_browser or os.getenv("CODEX_THREAD_ID") not in ids, "Cannot queue to your own thread"
    )
    if team is not _NO_TEAM:
        try:
            targets = _team_targets(ids, team)
        except ValueError as exc:
            from village import TeamRejected

            raise TeamRejected("Check the pinned team.") from exc
    else:
        try:
            only_codex = set(ids).issubset(registry())
        except DISCOVERY_ERRORS:
            only_codex = False
        rows = roster(not only_codex)
        targets = [resolve(rows, sid) for sid in ids]

    def deliver(r):
        key = r["id"]
        if not r["canSend"]:
            return dict(id=key, status="blocked", error="Busy, waiting or view-only")
        try:
            if r["provider"] == "codex":
                result = codex.enqueue(key, text, sender=sender)
                return dict(id=key, status="queued", receipt=result["tag"])
            if r["provider"] == "worker":
                return workers.send(key, text)
            return claude.send(r, text, config() / (key + ".lock"))
        except ValueError as exc:
            reason = "Delivery blocked. Check the agent." if team is not _NO_TEAM else str(exc)[:220]
            return dict(id=key, status="blocked", error=reason)
        except Exception:
            return dict(id=key, status="unconfirmed", error="Check the agent before resending.")

    with ThreadPoolExecutor(max_workers=3) as pool:
        return list(pool.map(deliver, targets))


def wait(sid, receipt, seconds):
    uuid(sid)
    require(isinstance(receipt, str) and 0 <= seconds <= 600, "Invalid receipt or timeout")
    if WORKER_RECEIPT.fullmatch(receipt):
        return workers.wait(sid, receipt, seconds)
    m = re.fullmatch(r"([a-f0-9]{12}):(\d{1,15})", receipt)
    if not m:
        require(sid in registry(), "Unknown receipt")
        return codex.wait_for(sid, receipt, seconds)
    # Receipt checks need a verified local session and transcript, never a writable pane.
    row = resolve(claude.inventory(with_routes=False), sid)
    return claude.wait_for(row, m[1], int(m[2]), seconds)


def _collect(tickets, lookup, timeout):
    """Check receipts in parallel, retaining send order and the original delivery state."""

    def check(ticket):
        row = dict(ticket, delivery=ticket["status"])
        if row["delivery"] not in ("queued", "submitted"):
            return row
        try:
            receipt = ticket["receipt"]
            require(isinstance(receipt, str) and receipt, "Missing receipt")
            result = lookup(ticket["id"], receipt, timeout)
            # Codex calls its receipt a tag. Workers look up the receipt file directly.
            references = [result[k] for k in ("receipt", "tag") if k in result]
            require(
                result["id"] == ticket["id"]
                and (references or WORKER_RECEIPT.fullmatch(receipt))
                and all(ref == receipt for ref in references),
                "Reply does not match the delivery",
            )
            status = result["status"]
            require(status in ("answered", "observed", "unconfirmed", "failed"), "Invalid status")
            if status == "answered":
                reply = result["reply"]
                require(isinstance(reply, str) and reply.strip(), "Missing reply")
                row["reply"] = reply
            row["status"] = status
            if isinstance(result.get("logged"), bool):
                row["logged"] = result["logged"]
        except Exception:
            # A lookup failure must not discard other replies or expose local exception text.
            row.update(status="unconfirmed", error="Could not verify this reply. Do not resend.")
        return row

    with ThreadPoolExecutor(max_workers=6) as pool:
        return list(pool.map(check, tickets))


def ask(ids, text, sender=None, *, timeout=60):
    """Send once through the usual delivery checks, then collect replies."""
    require(type(timeout) is int and 0 <= timeout <= 600, "Timeout must be 0–600 seconds")
    tickets = send(ids, text, sender=sender)
    return _collect(tickets, wait, timeout)


def _practice_note():
    example = "Hello, village!"
    if sys.stdin.isatty():
        return example
    # Read one character past 500 + CRLF so a second line cannot be hidden.
    raw = sys.stdin.read(503)
    if not raw:
        print("No input received. Using the offline example.", file=sys.stderr)
        return example
    text = raw[:-2] if raw.endswith("\r\n") else raw.removesuffix("\n")
    require(
        len(text) <= 500 and text.isprintable() and text.strip(),
        "Pipe one non-blank line of 1–500 printable characters.",
    )
    return text


def _practice_ask(text, timeout):
    import practice

    with practice.session() as session:
        tickets = session.send_both(text)
        rows = _collect(tickets, session.wait, timeout)
        # These two mailboxes disappear on exit. Do not offer unusable follow-up receipts.
        return [{k: v for k, v in row.items() if k not in ("id", "receipt")} for row in rows]


def _require_project_files(command, files):
    # The caller may be in the project directory but running a skill's copy.
    for name in files:
        require(
            (HERE / name).is_file(),
            f"Cannot run {command}: missing {name}. "
            "Use the downloaded project's pipyard.py beside docs/ and skills/. "
            "Installed skills include the command-line tools only.",
        )


def install():
    apps = ("claude", "codex")
    files = (
        "pipyard.py",
        "terminals.py",
        "claude_sessions.py",
        "pane.applescript",
        "practice.py",
        "workers.py",
        "codex_inbound.py",
    )
    # Check both source manifests before the first copy can change either client.
    _require_project_files("install", (*files, *(f"skills/{app}/SKILL.md" for app in apps)))
    conflicts = []
    for app in apps:
        root = Path.home() / ("." + app) / "skills" / "pipyard"
        require(root.resolve() != HERE, "Run install from the downloaded project's pipyard.py.")
        if root.exists() and not (root / ".pipyard-installed").is_file():
            conflicts.append(f"~/.{app}/skills/pipyard")
    if conflicts:
        raise ValueError(
            "Existing unrecognized skill at " + ", ".join(conflicts) + ". Neither skill was changed.\n"
            "SKILL.md alone lacks the scripts. Only if you recognize your own manual copy, "
            "back it up and move that folder outside the skills directory before retrying.\n"
            "If unsure, leave it in place. In the full project folder, run "
            "python3 pipyard.py ask --practice without installing skills (Windows: py -3)."
        )
    for app in apps:
        root = Path.home() / ("." + app) / "skills" / "pipyard"
        root.mkdir(parents=True, exist_ok=True)
        for name in files:
            shutil.copyfile(HERE / name, root / name)
        shutil.copyfile(HERE / "skills" / app / "SKILL.md", root / "SKILL.md")
        (root / ".pipyard-installed").touch()
    return {"installed": list(apps)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("install", help="Install both skills from the downloaded project")
    for name in ["discover", "list"]:
        sub.add_parser(name)
    p = sub.add_parser("doctor", help="Check local agent discovery without printing session details")
    p.add_argument(
        "--codex-cli",
        action="store_true",
        help="Only check Codex queue and app-server help for required flags. Skip session discovery.",
    )
    p = sub.add_parser("bind")
    p.add_argument("id", nargs="?", default=os.getenv("CODEX_THREAD_ID"))
    p.add_argument("label", nargs="?", default="My Codex")
    sub.add_parser("unbind").add_argument("id")
    p = sub.add_parser("send", help="Send one line from stdin without waiting for replies")
    p.add_argument("ids", nargs="+")
    p.add_argument("--sender")
    p = sub.add_parser(
        "ask",
        help="Send one question and collect replies in parallel",
        description="Send one line from stdin to 1-6 agents by full UUID. Only answered confirms a reply.",
    )
    p.add_argument("ids", nargs="*", metavar="UUID")
    p.add_argument("--sender", help="Your own session UUID")
    p.add_argument(
        "--timeout",
        type=int,
        default=60,
        help="Polling seconds per recipient after delivery (0 to 600, default 60)",
    )
    p.add_argument(
        "--practice",
        action="store_true",
        help="Try Echo and Tally offline with no UUIDs. Pipe one nonblank line "
        "(1-500 characters) or omit input for an example.",
    )
    p = sub.add_parser("wait")
    p.add_argument("id")
    p.add_argument("receipt")
    p.add_argument("--timeout", type=int, default=90)
    p = sub.add_parser(
        "join",
        help="Join the live village and reply by hand in this terminal",
        description="Receive one note at a time in this terminal. Confirm each reply. "
        "Local replies remain on disk. Ctrl+C to leave.",
    )
    p.add_argument("name", help="Display name for your new manual mailbox")
    p = sub.add_parser("worker")
    p.add_argument("name")
    p.add_argument("command", nargs=argparse.REMAINDER)
    p = sub.add_parser("serve", help="Start the dashboard from the downloaded project")
    for flag in ("live", "send", "open"):
        p.add_argument("--" + flag, action="store_true")
    p.add_argument(
        "--recent-codex",
        action="store_true",
        help="Show up to 50 recent Codex threads and local activity hints. Unregistered threads are view-only.",
    )
    p.add_argument(
        "--active-codex",
        action="store_true",
        help="With --live, enable --recent-codex and start with only working or recently active "
        "Codex threads visible. Other providers stay visible.",
    )
    p.add_argument(
        "--working-codex",
        action="store_true",
        help="With --live, enable --recent-codex and show only Codex threads reported as working. "
        "Exclude activity hints, keep other providers visible and override --active-codex.",
    )
    p.add_argument(
        "--practice",
        action="store_true",
        help="Send notes to two isolated Python workers without connecting any AI sessions",
    )
    p.add_argument("--port", type=int, default=0)
    args = parser.parse_args()
    if args.cmd == "ask":
        if not 0 <= args.timeout <= 600:
            parser.error("--timeout must be 0 to 600 seconds")
        if args.practice and (args.ids or args.sender is not None):
            parser.error("--practice cannot be combined with UUIDs or --sender")
        if not args.practice and not 1 <= len(args.ids) <= 6:
            parser.error("Supply 1 to 6 full UUIDs or use ask --practice")
    if args.cmd == "serve":
        _require_project_files("serve", ("village.py", "docs/index.html", "docs/app.js", "docs/style.css"))
        import village

        return village.serve(args, sys.modules[__name__])
    if args.cmd == "join":
        return workers.join(args.name)
    if args.cmd == "worker":
        return workers.run(args.name, args.command)

    def note():
        return sys.stdin.read(502).removesuffix("\n")

    def question():
        if args.practice:
            return _practice_ask(_practice_note(), args.timeout)
        if sys.stdin.isatty():
            print("Question (one line) > ", file=sys.stderr, end="", flush=True)
            text = sys.stdin.readline(502).removesuffix("\n")
        else:
            text = note()
        return ask(args.ids, text, args.sender, timeout=args.timeout)

    operations = {
        "install": install,
        "discover": codex.list_threads,
        "doctor": lambda: check_codex_cli() if args.codex_cli else doctor(),
        "bind": lambda: bind(args.id, args.label),
        "unbind": lambda: bind(args.id, "", True),
        "list": lambda: public(roster()),
        "send": lambda: send(args.ids, note(), args.sender),
        "ask": question,
        "wait": lambda: wait(args.id, args.receipt, args.timeout),
    }
    # Redirected stdout can use a legacy code page. Escape JSON there so a
    # completed delivery never loses its receipt or reply to an encoding error.
    encoding = getattr(sys.stdout, "encoding", None) or "utf-8"
    escape = encoding.lower().replace("_", "-") not in ("utf-8", "utf8")
    print(json.dumps(operations[args.cmd](), ensure_ascii=escape, indent=2))


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
    except (ValueError, OSError, RuntimeError) as exc:
        sys.exit(str(exc))
