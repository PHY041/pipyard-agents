"""Loopback-only dashboard. Public static copies ship without any API access."""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import mimetypes
import re
import secrets
import sys
import threading
import webbrowser

from terminals import DisplayRoutes

ROOT = Path(__file__).resolve().parent / "docs"
ASSETS = {
    "index.html",
    "scene.js",
    "farm.js",
    "livestock.js",
    "app.js",
    "inbox.js",
    "teams.js",
    "discussion.js",
    "roundtable.js",
    "demo.js",
    "postcard.js",
    "receipts.js",
    "plan.js",
    "style.css",
    "mark.svg",
    "village.png",
    "guide.html",
    "roll-call.html",
}
# Even a missing indirect import prevents the dashboard from starting.
DASHBOARD_FILES = ("index.html", "style.css", *sorted(name for name in ASSETS if name.endswith(".js")))


def missing_dashboard_file():
    return next((name for name in DASHBOARD_FILES if not (ROOT / name).is_file()), None)


class TeamRejected(ValueError):
    """The team's identity check failed before any delivery began."""


def handler(
    api, token, writable, *, practice=False, recent_codex=False, active_codex=False, working_codex=False
):
    recent = None
    if recent_codex or active_codex or working_codex:
        if practice or not token:
            raise ValueError("--recent-codex, --active-codex and --working-codex require a live dashboard")
        try:
            from recent_codex import RecentCodex
        except ModuleNotFoundError as exc:
            if exc.name != "recent_codex":
                raise
            raise ValueError(
                "Cannot load recent_codex.py for the selected Codex filter. "
                "Use a complete checkout or extract the full project ZIP to a new folder."
            ) from None

        recent = RecentCodex(ttl=24, background=True)
    # Only set the initial browser filter. Discovery, counts and delivery stay independent.
    initial_filter = b" data-active-codex" if active_codex or working_codex else b""
    if working_codex:
        initial_filter += b" data-working-codex"
    receipts = set()
    sending = threading.Lock()
    supports_inbox = bool(token and writable and not practice and callable(getattr(api, "inbox", None)))
    # Exclusive to GET-like roster polling, never passed to the send or wait paths.
    display_routes = DisplayRoutes() if sys.platform == "darwin" else None

    class Village(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def reply(self, status, body, mime="application/json"):
            if not isinstance(body, bytes):
                body = json.dumps(body, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", mime + "; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header(
                "Content-Security-Policy",
                "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'",
            )
            self.end_headers()
            self.wfile.write(body)

        def same_host(self):
            return self.headers.get("Host") == "127.0.0.1:" + str(self.server.server_port)

        def do_GET(self):
            filename = self.path.split("?", 1)[0].removeprefix("/") or "index.html"
            if not self.same_host() or filename not in ASSETS or not (ROOT / filename).is_file():
                return self.reply(404, {})
            body = (ROOT / filename).read_bytes()
            if token and filename in {"guide.html", "roll-call.html"}:
                # This origin serves a live or practice dashboard, never the public demo.
                # Deep links carry a locale. Also handle plain links in older guides.
                for link in (
                    rb'href="\./#(?:discuss|bridge|village|card)/(en|zh)(?:/[^"]*)?"',
                    rb'href="\./" data-demo="(en|zh)"',
                ):
                    body = re.sub(link, rb'href="./guide.html#demo-\1"', body)
                body = body.replace(b'href="./"', b'href="./guide.html"')  # Logo
            if filename == "index.html" and token:
                # A new tab can lose the fragment. Mark the mode without exposing the credential.
                head, _, content = body.partition(b"<body>")
                _, _, dashboard = content.partition(b"<header>")
                if not dashboard:
                    return self.reply(503, {})
                if practice:
                    mode = b"data-practice-only"
                    hint = "Enable JavaScript and return to your practice tab. 请启用 JavaScript 后回到原练习页。".encode()
                else:
                    mode = b"data-live-only" + initial_filter
                    hint = b"Please enable JavaScript and reopen Pipyard from the local launcher."
                body = head + b"<body " + mode + b"><noscript>" + hint + b"</noscript><header>" + dashboard
            elif filename == "index.html":
                # Only the bundled demo knows the visitor already has a copy of the project.
                download = b'<div id="launch-download">'
                reuse = b'<div id="launch-reuse" hidden>'
                if download in body and reuse in body:
                    body = body.replace(download, b'<div id="launch-download" hidden>', 1).replace(
                        reuse, b'<div id="launch-reuse">', 1
                    )
            self.reply(
                200,
                body,
                "text/javascript"
                if filename.endswith(".js")
                else mimetypes.guess_type(filename)[0] or "application/octet-stream",
            )

        def do_POST(self):
            if (
                not self.same_host()
                or not token
                or self.headers.get("Origin") != "http://" + self.headers["Host"]
                or self.headers.get("Content-Type") != "application/json"
                or not secrets.compare_digest(
                    self.headers.get("Authorization", "").encode(), ("Bearer " + token).encode()
                )
            ):
                return self.reply(403, {})
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if not 0 < length <= 8192:
                    return self.reply(413, {})
                data = json.loads(self.rfile.read(length))
                if self.path == "/api/roster":
                    checks = {}
                    rows = (
                        api.roster()
                        if practice
                        else api.roster(checks=checks, display_routes=display_routes)
                    )
                    if recent is not None:
                        rows = recent.augment(rows, checks)
                    result = dict(
                        agents=api.public(rows),
                        writable=writable,
                        practice=practice,
                        checks=checks,
                        windows=sys.platform == "win32",
                    )
                    if supports_inbox:
                        result["inbox"] = True  # Capability only. Never read history during discovery.
                        result["inboxRecheck"] = True
                    if writable and not practice:
                        result["receiptHistory"] = True
                    return self.reply(200, result)
                if self.path == "/api/last" and not practice:
                    row = api.resolve(api.roster(), data["id"])
                    if row["provider"] != "claude":
                        return self.reply(400, {})
                    return self.reply(200, api.claude.last(row["id"]))
                if not writable:
                    return self.reply(403, {})
                if self.path == "/api/inbox":
                    if not supports_inbox:
                        return self.reply(403, {})
                    if not isinstance(data, dict) or not (
                        not data
                        or (data.keys() == {"enabled"} and type(data["enabled"]) is bool)
                        or (data.keys() == {"key"} and isinstance(data["key"], str))
                        or (data.keys() == {"recheck"} and isinstance(data["recheck"], str)
                            and re.fullmatch("[0-9a-f]{32}", data["recheck"]))
                        or (data.keys() == {"refresh"} and data["refresh"] is True)
                    ):
                        return self.reply(400, {})
                    return self.reply(200, api.inbox(background=True, **data))
                if self.path == "/api/send":
                    options = {}
                    if "team" in data:
                        if practice:
                            return self.reply(403, {})
                        options["team"] = data["team"]
                    if not sending.acquire(False):
                        return self.reply(409, {"error": "A delivery is in progress."})
                    try:
                        results = api.send(data["ids"], data["text"], from_browser=True, **options)
                        if "team" in options:
                            results = [
                                {k: r[k] for k in ("id", "status", "receipt") if k in r}
                                for r in results
                            ]
                        for r in results:
                            if r.get("receipt"):
                                receipts.add((r["id"], r["receipt"]))
                        return self.reply(200, results)
                    finally:
                        sending.release()
                if self.path == "/api/wait":
                    key = (data["id"], data["receipt"])
                    if key not in receipts:
                        return self.reply(403, {})
                    if "historical" in data:
                        if practice or data["historical"] is not True or not re.fullmatch("[0-9a-f]{16}", key[1]):
                            return self.reply(400, {})
                        return self.reply(200, api.wait(*key, 8, historical=True))
                    return self.reply(200, api.wait(*key, 8))
                self.reply(404, {})
            except TeamRejected:
                return self.reply(400, {"code": "team_rejected"})
            except (ValueError, KeyError, TypeError):
                self.reply(400, {"error": "Check agent selection, availability and message."})
            except Exception:
                self.reply(
                    503,
                    {"error": "Local connection interrupted. Verify the agent before retrying."},
                )

    return Village


def serve(args, api):
    if not args.live or args.practice:
        for scope in ("working", "active", "recent"):
            if getattr(args, f"{scope}_codex", False):
                raise ValueError(f"Use --{scope}-codex with --live and without --practice")
    missing = missing_dashboard_file()
    if missing:
        raise ValueError(
            f"Cannot run serve: missing docs/{missing}. "
            "Use a complete checkout or extract the full project ZIP to a new folder, "
            "then run the command there."
        )
    if args.practice:
        if args.live or args.send:
            raise ValueError("--practice runs alone. Leave out --live and --send.")
        import practice

        with practice.session() as isolated:
            return _serve(args, isolated)
    if args.send and not args.live:
        raise ValueError("Use --live with --send")
    return _serve(args, api)


def _serve(args, api):
    token = secrets.token_urlsafe(32) if args.live or args.practice else None
    with ThreadingHTTPServer(
        ("127.0.0.1", args.port),
        handler(
            api,
            token,
            args.send or args.practice,
            practice=args.practice,
            recent_codex=getattr(args, "recent_codex", False),
            active_codex=getattr(args, "active_codex", False),
            working_codex=getattr(args, "working_codex", False),
        ),
    ) as server:
        url = f"http://127.0.0.1:{server.server_port}/"
        if token:
            url += "#local=" + token
        print("Pipyard - Ctrl+C to stop", flush=True)
        if not args.open or not webbrowser.open(url):
            print(url, flush=True)
        server.serve_forever()
