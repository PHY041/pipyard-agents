"""Read-only TTY discovery and conservative, addressed iTerm2 / tmux input."""

import os
import re
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path

PANE = Path(__file__).with_name("pane.applescript")
INVENTORY = """if application id "com.googlecode.iterm2" is not running then error "iTerm2 is closed"
tell application id "com.googlecode.iterm2" to return {tty of sessions of tabs of windows, every session of every tab of every window}"""


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def run(*args):
    res = subprocess.run(
        args,
        capture_output=True,
        encoding="utf-8",
        errors="replace",
        timeout=20,
        env=dict(os.environ, LC_ALL="C", TZ="UTC"),
    )
    require(not res.returncode, "Terminal unavailable or permission denied. Check the pane.")
    return res.stdout.rstrip("\n")


def processes():
    ps = "/bin/ps"
    rows = run(
        ps,
        "-ax" if sys.platform == "darwin" else "-e",
        "-o",
        "pid=,ppid=,tty=,pgid=,tpgid=,lstart=,comm=",
    )
    result, parents = {}, {}
    for line in rows.splitlines():
        parts = line.split(None, 10)
        if len(parts) != 11:
            continue
        pid, parent, tty, pg, fg, *rest = parts
        name = Path(rest[-1]).name
        parents[pid] = (parent, name)
        if name == "claude" and re.fullmatch(r"ttys?\d+|pts/\d+", tty):
            result[int(pid)] = dict(
                tty=tty,
                foreground=pg == fg == pid,
                birth=" ".join(rest[:-1]),
                fingerprint=" ".join(parts[2:]),
            )
    for pid, psrow in result.items():
        key = str(pid)
        psrow["via"] = "Terminal"
        for _ in range(12):
            if key not in parents:
                break
            key, name = parents[key]
            for label in (
                "Terminal",
                "iTerm2",
                "Code Helper",
                "WezTerm",
                "ghostty",
                "kitty",
                "alacritty",
                "tmux",
                "gnome-terminal",
                "konsole",
            ):
                if name.lower().startswith(label.lower()):
                    psrow["via"] = "VS Code" if label == "Code Helper" else label
                    break
            else:
                continue
            break
    return result


def iterm_panes():
    if sys.platform != "darwin":
        return {}
    raw = run("/usr/bin/osascript", "-e", INVENTORY)
    ttys = re.findall(r"/dev/ttys\d+", raw)
    refs = re.findall(r"session id ([0-9a-fA-F-]+) of tab (\d+) of window id (\d+)", raw)
    require(len(ttys) == len(refs) == len(set(ttys)), "Refresh iTerm2 inventory")
    return {tty[5:]: [win, tab, guid, tty] for tty, (guid, tab, win) in zip(ttys, refs)}


def tmux(*args):
    socket = os.environ.get("PIPYARD_TMUX_SOCKET")
    opts = ["-L", socket] if socket else []
    return run("tmux", *opts, *args)


def tmux_panes():
    if not shutil.which("tmux"):
        return {}
    fmt = "#{pane_tty} #{pane_id} #{pane_pid} #{pane_in_mode} #{synchronize-panes} #{pane_dead}"
    found = {}
    for line in tmux("list-panes", "-a", "-F", fmt).splitlines():
        parts = line.split()
        if len(parts) != 6:
            continue
        tty, pane, pid, mode, synced, dead = parts
        if mode == dead == "0" and synced in ("0", "off") and re.fullmatch(r"%\d+", pane):
            found[tty.removeprefix("/dev/")] = [pane, pid]
    return found


def routes(ps):
    for getter, name in ((iterm_panes, "iTerm2"), (tmux_panes, "tmux")):
        try:
            panes = getter()
        except (ValueError, OSError, subprocess.TimeoutExpired):
            continue
        for r in ps.values():
            if r["tty"] in panes:
                r.update(via=name, pane=panes[r["tty"]])


class DisplayRoutes:
    """Coalesce slow macOS lookups for display only. Delivery always resolves fresh panes."""

    def __init__(self):
        self.lock = threading.Lock()
        self.signature = ()
        self.expires = 0
        self.panes = {}

    def __call__(self, ps):
        signature = tuple(
            sorted(
                (pid, row["birth"], row["tty"], row.get("via"))
                for pid, row in ps.items()
            )
        )
        with self.lock:
            if signature == self.signature and time.monotonic() < self.expires:
                for pid, (via, pane) in self.panes.items():
                    ps[pid].update(via=via, pane=list(pane))
                return
            self.expires = 0
            self.panes = {}
            routes(ps)
            self.signature = signature
            self.panes = {
                pid: (row["via"], tuple(row["pane"]))
                for pid, row in ps.items()
                if "pane" in row
            }
            # Retry a failed enumeration at the next refresh. Re-read process identity,
            # foreground, status and availability even when the layout is unchanged.
            self.expires = time.monotonic() + (45 if self.panes else 2)


def input_box(screen):
    lines = screen.rstrip().splitlines()
    for i in range(len(lines) - 1, 0, -1):
        if lines[i].startswith("❯") and lines[i - 1].startswith("────"):
            for j in range(i + 1, len(lines)):
                if lines[j].startswith("────"):
                    footer = "\n".join(lines[j + 1 :]).lower()
                    require(
                        len(footer.splitlines()) <= 3
                        and not re.search(r"────|❯|to confirm|esc to|enter to|to select", footer),
                        "Dialog or unfamiliar footer",
                    )
                    return "\n".join(lines[i:j])
            break
    raise ValueError("Claude input not visible")


def pane(row, mode="read", message="", expected=""):
    require(row["canSend"], "Read-only, busy or waiting for input")
    if row["via"] == "iTerm2":
        return run(
            "/usr/bin/osascript",
            str(PANE),
            *row["pane"],
            str(row["pid"]),
            mode,
            message,
            expected,
            row["fingerprint"],
        )
    require(row["via"] == "tmux", "Read-only terminal")
    target = row["pane"][0]
    require(tmux_panes().get(row["tty"]) == row["pane"], "Pane changed or synchronized")
    box = input_box(tmux("capture-pane", "-p", "-t", target))
    if mode == "read":
        return box
    require(expected == box, "Input changed")
    require(
        processes().get(row["pid"], {}).get("fingerprint") == row["fingerprint"], "Process changed"
    )
    if mode == "stage":
        tmux("send-keys", "-t", target, "-l", "--", message)
    elif mode == "submit":
        tmux("send-keys", "-t", target, "Enter")
    else:
        raise ValueError("Invalid mode")
