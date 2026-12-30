"""Single-slot mailboxes for operator-registered local command line agents."""

import json
import os
from pathlib import Path
import re
import secrets
import shutil
import signal
import stat
import subprocess
import sys
import threading
import time
import uuid

_UUID = r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}"
_RECEIPT = r"[0-9a-f]{32}"
_PROMPT = "{prompt}"
_STALE = 15
_TIMEOUT = 120
_MAX_OUT = 65536


def _check(test, reason):
    if not test:
        raise ValueError(reason)


def _inspect(info, *, directory, private=True):
    kind = stat.S_ISDIR if directory else stat.S_ISREG
    _check(
        kind(info.st_mode) and not getattr(info, "st_file_attributes", 0) & 0x400,
        "Unexpected worker path or link.",
    )
    if os.name == "posix":
        _check(
            info.st_uid == os.getuid() and not info.st_mode & (0o077 if private else 0o022),
            "Worker storage must be owned by this user and kept private.",
        )
    if not directory:
        _check(info.st_nlink == 1 and info.st_size <= _MAX_OUT * 2, "Unsafe worker file.")


def _directory(path, *, create=False, private=True):
    if create:
        path.mkdir(mode=0o700, exist_ok=True)
    _inspect(path.lstat(), directory=True, private=private)
    return path


def _root(create=False, *, home=None):
    base = Path.home() if home is None else home
    for name in (".config", "pipyard", "workers"):
        base = _directory(base / name, create=create, private=name == "workers")
    return base


def _folder(worker_id, home):
    _check(
        isinstance(worker_id, str) and re.fullmatch(_UUID, worker_id), "Full worker UUID required."
    )
    return _directory(_root(home=home) / worker_id)


def _read(path, *, retry_unlinked=False):
    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0)
    for attempt in range(2):
        if attempt:
            _directory(path.parent)
        _inspect(path.lstat(), directory=False)
        with os.fdopen(os.open(path, flags), "rb") as f:
            info = os.fstat(f.fileno())
            # A heartbeat can replace the file between open and fstat. Discard
            # the unlinked descriptor and validate the new record from scratch.
            if retry_unlinked and attempt == 0 and info.st_nlink == 0:
                continue
            _inspect(info, directory=False)
            data = json.loads(f.read(_MAX_OUT * 2))
            break
    _check(isinstance(data, dict), "Invalid worker record.")
    return data


def _write(path, value):
    _directory(path.parent)
    temp = path.with_name(secrets.token_hex(16) + ".tmp")
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0)
    with os.fdopen(os.open(temp, flags, 0o600), "wb") as f:
        f.write(json.dumps(value, ensure_ascii=False).encode("utf-8"))
    os.replace(temp, path)


def _live(folder):
    record = _read(folder / "state.json", retry_unlinked=True)
    state = record.get("status")
    if state not in ("idle", "busy") or not 0 <= time.time() - record["time"] < _STALE:
        return None
    if (folder / "pending").exists():
        state = "busy"
    return {
        "id": folder.name,
        "name": record["name"],
        "status": state,
        "provider": "worker",
        "via": record["via"],
        **({"manual": True} if record.get("manual") is True else {}),
        "canSend": state == "idle",
    }


def roster(*, home=None):
    """List foreground registrations with a current heartbeat."""
    try:
        root = _root(home=home)
    except FileNotFoundError:
        return []
    entries = []
    for path in root.iterdir():
        if re.fullmatch(_UUID, path.name):
            try:
                row = _live(_directory(path))
                if row:
                    entries.append(row)
            except (OSError, ValueError, TypeError, KeyError):
                continue
    return entries


def _validate(text):
    _check(
        isinstance(text, str)
        and 0 < len(text) <= 2000
        and text.strip()
        and all(c.isprintable() or c == "\n" for c in text),
        "Use 1–2000 characters of plain text.",
    )


def send(id, text, *, home=None):
    """Reserve one slot, then atomically publish the message."""
    _validate(text)
    folder = _folder(id, home)
    live = _live(folder)
    _check(live and live["canSend"], "Worker is busy or unavailable.")
    receipt = secrets.token_hex(16)
    pending = folder / "pending"
    try:
        pending.mkdir(mode=0o700)
    except FileExistsError:
        raise ValueError("Worker slot already taken.") from None
    try:
        _write(pending / "input.json", {"receipt": receipt, "text": text})
    except Exception:
        try:
            pending.rmdir()
        except OSError:
            pass
        raise
    return {"id": id, "status": "queued", "receipt": receipt}


def _allow_cleanup(folder, turn, deadline):
    """Give this turn time to release its slot before an immediate review round."""
    end = min(deadline, time.monotonic() + 0.5)
    while (left := end - time.monotonic()) > 0:
        try:
            state = _read(folder / "state.json", retry_unlinked=True)
        except (OSError, ValueError):
            return  # The saved reply remains valid even if the worker has left.
        if state.get("status") != "busy" or state.get("turn") != turn:
            return
        time.sleep(min(left, 0.01))


def wait(id, receipt, timeout=90, *, home=None):
    """Look up one receipt without re-sending it."""
    _check(isinstance(receipt, str) and re.fullmatch(_RECEIPT, receipt), "Invalid worker receipt.")
    _check(isinstance(timeout, (int, float)) and 0 <= timeout <= 600, "Timeout must be 0–600s.")
    folder = _folder(id, home)
    end = time.monotonic() + timeout
    while True:
        try:
            data = _read(folder / (receipt + ".json"))
            if timeout and data.get("turn"):
                _allow_cleanup(folder, data["turn"], end)
            if data.get("status") == "answered" and isinstance(data.get("reply"), str):
                return {"id": id, "status": "answered", "reply": data["reply"]}
            return {"id": id, "status": "failed"}
        except FileNotFoundError:
            remaining = end - time.monotonic()
            if remaining <= 0:
                return {"id": id, "status": "unconfirmed"}
            time.sleep(min(0.2, remaining))


def _command(command):
    _check(
        isinstance(command, (list, tuple))
        and command
        and all(isinstance(s, str) and "\x00" not in s for s in command),
        "Pass a trusted executable and its fixed arguments.",
    )
    exe = shutil.which(command[0])
    _check(exe, "Worker executable missing from PATH.")
    exe = os.path.abspath(exe)
    _check(
        Path(exe).suffix.lower() not in (".cmd", ".bat")
        and Path(exe).stem.lower()
        not in {"sh", "bash", "csh", "fish", "zsh", "dash", "ksh", "cmd", "pwsh", "powershell"},
        "Use the agent executable directly, without a shell or batch launcher.",
    )
    slots = [i for i, arg in enumerate(command) if _PROMPT in arg]
    _check(
        not slots or (len(slots) == 1 and slots[0] > 0 and command[slots[0]] == _PROMPT),
        "Use {prompt} at most once as a complete argument.",
    )
    return [exe, *command[1:]]


def _invoke(command, text, pulse):
    via_arg = _PROMPT in command
    if via_arg and text.startswith("-"):
        return None
    argv = [text if arg == _PROMPT else arg for arg in command]
    proc = subprocess.Popen(
        argv,
        shell=False,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        start_new_session=os.name == "posix",
    )
    outputs = []

    def transfer():
        try:
            with proc.stdin:
                if not via_arg:
                    proc.stdin.write(text.encode("utf-8") + b"\n")
            with proc.stdout:
                outputs.append(proc.stdout.read(_MAX_OUT + 1))
        except (ValueError, OSError):
            pass

    reader = threading.Thread(target=transfer, daemon=True)
    reader.start()
    deadline = time.monotonic() + _TIMEOUT
    try:
        while reader.is_alive() or proc.poll() is None:
            if time.monotonic() > deadline or (outputs and len(outputs[0]) > _MAX_OUT):
                return None
            pulse("busy")
            if reader.is_alive():
                reader.join(1)
            else:
                time.sleep(0.1)
        if proc.returncode == 0 and outputs and len(outputs[0]) <= _MAX_OUT:
            return outputs[0].decode("utf-8", "replace").strip()[:6000]
    finally:
        if proc.poll() is None or reader.is_alive():
            try:
                if os.name == "posix":
                    os.killpg(proc.pid, signal.SIGKILL)
                else:
                    proc.kill()
            except ProcessLookupError:
                pass
            proc.wait()


def _line(prompt):
    print(prompt, end="", flush=True)
    raw = sys.stdin.readline()
    if not raw.endswith("\n"):
        raise EOFError
    return raw.removesuffix("\n").removesuffix("\r")


def _manual_reply(text, pulse):
    """Keep the mailbox visible while the main thread waits for a manual reply."""
    if not text.isprintable() or not 1 <= len(text) <= 500:
        return None
    done = threading.Event()
    broken = threading.Event()

    def refresh():
        while not done.wait(3):
            try:
                pulse("busy")
            except (OSError, ValueError):
                broken.set()
                return

    heartbeat = threading.Thread(target=refresh, daemon=True)
    heartbeat.start()
    try:
        print("\nIncoming note (unverified):", json.dumps(text, ensure_ascii=False))
        draft = _line("Reply on one line, or press Enter to skip > ")
        if not draft.isprintable() or not 1 <= len(draft) <= 500 or not draft.strip():
            return None
        draft = draft.strip()
        print("Your draft:", json.dumps(draft, ensure_ascii=False))
        # A multiline paste or stale keystrokes should not confirm the next note.
        code = str(1000 + secrets.randbelow(9000))
        confirmed = _line(f"Type {code} to send, or press Enter to cancel > ") == code
    finally:
        done.set()
        heartbeat.join()
    return draft if confirmed and not broken.is_set() else None


def join(name, *, home=None, stop=None):
    """Join as a manual participant. Never treat redirected input as a reply."""
    _check(
        sys.stdin and sys.stdout and sys.stdin.isatty() and sys.stdout.isatty(),
        "Join needs an interactive terminal for both input and output.",
    )
    _serve(name, None, home=home, stop=stop)


def run(name, command, *, home=None, stop=None):
    """Run a trusted command in the foreground. Each start gets a fresh UUID."""
    _serve(name, _command(command), home=home, stop=stop)


def _serve(name, command, *, home, stop):
    _check(
        isinstance(name, str) and 1 <= len(name) <= 80 and name.strip() and name.isprintable(),
        "Name the worker in 1–80 characters.",
    )
    manual = command is None
    identity = (
        {"name": name, "via": "Manual reply", "manual": True}
        if manual
        else {"name": name, "via": Path(command[0]).name}
    )
    folder = _root(create=True, home=home) / str(uuid.uuid4())
    folder.mkdir(mode=0o700)
    pending = folder / "pending"
    state = folder / "state.json"
    turn = None

    def pulse(status):
        record = dict(identity, status=status, time=time.time())
        if status == "busy":
            record["turn"] = turn
        _write(state, record)

    try:
        pulse("idle")
        if stop is None:
            print(json.dumps({"id": folder.name, "name": name, "status": "idle"}), flush=True)
        if manual:
            launcher = "py -3" if os.name == "nt" else "python3"
            print(
                "Manual reply | Select this ID on the dashboard or try this in a second terminal.\n"
                f"  {launcher} pipyard.py ask {folder.name}\n"
                "Anyone using this OS account can read local mail. Replies are saved on disk.\n"
                "Never share secrets. Confirm each reply with its own code. Ctrl+C to leave.",
                flush=True,
            )
        heartbeat = time.monotonic()
        while stop is None or not stop.is_set():
            try:
                message = _read(_directory(pending) / "input.json")
            except FileNotFoundError:
                if time.monotonic() - heartbeat >= 3:
                    pulse("idle")
                    heartbeat = time.monotonic()
                time.sleep(0.2)
                continue
            receipt = message.get("receipt")
            _check(isinstance(receipt, str) and re.fullmatch(_RECEIPT, receipt), "Bad receipt.")
            _validate(message.get("text"))
            leaving = False
            # Match cleanup to this reply without putting a receipt in the roster.
            turn = secrets.token_hex(16)
            pulse("busy")
            try:
                if manual:
                    reply = _manual_reply(message["text"], pulse)
                else:
                    reply = _invoke(command, message["text"], pulse)
            except (KeyboardInterrupt, EOFError):
                if not manual:
                    raise
                reply = None
                leaving = True
            except (OSError, UnicodeError):
                reply = None
                leaving = manual
            result = {"status": "answered", "reply": reply} if reply else {"status": "failed"}
            result["turn"] = turn
            if leaving:
                state.unlink(missing_ok=True)
            _directory(pending)
            # Keep the original input and slot reserved until its receipt is visible.
            _write(folder / (receipt + ".json"), result)
            (pending / "input.json").unlink()
            pending.rmdir()
            if not leaving:
                pulse("idle")
            if leaving:
                return
            if manual:
                print("Reply saved." if reply else "Skipped. No reply sent.", flush=True)
    except KeyboardInterrupt:
        pass
    finally:
        state.unlink(missing_ok=True)
