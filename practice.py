"""Two local workers with a private, temporary mailbox and no live agent discovery."""

from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from pathlib import Path
import sys
import tempfile
import threading
import time

import workers

# All user input arrives on stdin. Neither command imports site packages or project modules.
COMMANDS = {
    "Echo": "import sys; sys.stdout.buffer.write(sys.stdin.buffer.read())",
    "Tally": "import sys; print('Characters:', len(sys.stdin.buffer.read().decode('utf8').strip()))",
}


class Practice:
    def __init__(self, home):
        self.home = home

    def roster(self):
        rows = workers.roster(home=self.home)
        return sorted(rows, key=lambda r: r["name"])

    @staticmethod
    def public(rows):
        return [dict(r, via="Python") for r in rows]

    def send(self, ids, text, *, from_browser):
        if not from_browser:
            raise ValueError("Choose available practice workers.")
        return self._queue(ids, text)

    def send_both(self, text):
        """CLI practice can address only the two workers in this temporary session."""
        pair = self.roster()
        if [r["name"] for r in pair] != ["Echo", "Tally"]:
            raise ValueError("Both practice workers must be available.")
        tickets = self._queue([r["id"] for r in pair], text)
        return [dict(ticket, name=r["name"]) for ticket, r in zip(tickets, pair)]

    def _queue(self, ids, text):
        if not isinstance(text, str) or not text.isprintable() or not 1 <= len(text.strip()) <= 500:
            raise ValueError("Use one line of 1–500 characters.")
        available = {r["id"] for r in self.roster() if r["canSend"]}
        if not (
            isinstance(ids, list) and ids and len(ids) == len(set(ids)) and set(ids) <= available
        ):
            raise ValueError("Choose available practice workers.")
        tickets = []
        for index, sid in enumerate(ids):
            try:
                tickets.append(workers.send(sid, text.strip(), home=self.home))
                continue
            except ValueError:
                status = "blocked"
            except Exception:
                status = "unconfirmed"
            # Stop at the first failure, but keep every receipt already issued.
            # Only the attempted worker can have an uncertain delivery.
            tickets.append(dict(id=sid, status=status))
            tickets.extend(dict(id=other, status="blocked") for other in ids[index + 1 :])
            break
        return tickets

    def wait(self, sid, receipt, seconds):
        return workers.wait(sid, receipt, seconds, home=self.home)


@contextmanager
def session():
    stop = threading.Event()
    with (
        tempfile.TemporaryDirectory(prefix="pipyard-practice-") as directory,
        ThreadPoolExecutor(max_workers=len(COMMANDS)) as pool,
    ):
        api = Practice(Path(directory))
        jobs = [
            pool.submit(
                workers.run,
                name,
                [sys.executable, "-I", "-S", "-c", code],
                home=api.home,
                stop=stop,
            )
            for name, code in COMMANDS.items()
        ]
        try:
            deadline = time.monotonic() + 10
            while len(api.roster()) != len(jobs):
                for job in jobs:
                    if job.done():
                        job.result()
                        raise RuntimeError("Practice worker exited during startup.")
                if time.monotonic() >= deadline:
                    raise RuntimeError("Practice worker startup timed out.")
                time.sleep(0.05)
            yield api
        finally:
            stop.set()
