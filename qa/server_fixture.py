"""Isolated integration fixture for the optional 17.0.41 Linux supervisor.

Only start processes in our temporary directory. No origin, existing profile,
credentials or arbitrary proxy target can be supplied to the test runners.
"""

import json
import os
import signal
import subprocess
import time
from contextlib import contextmanager
from http.client import HTTPConnection
from pathlib import Path
from urllib.parse import urlencode

from fixture import Fixture, HERE
from http_api import Client


def checked(value, name):
    if not value:
        raise AssertionError(name)


class Lab(Fixture):
    def __init__(self, public=None, *, guarded=True, restarts=1, turn=False, local_turn=None):
        checked(not local_turn or (guarded and not turn), 'incompatible local media mode')
        self.local_turn = Path(local_turn).resolve(strict=True) if local_turn else None
        super().__init__(public=public, turn=turn)
        default = HERE / "native" / "target" / "debug" / "veynelo-lab"
        self.lab = Path(os.environ.get("VEYNELO_LAB", default)).resolve(strict=True)
        self.guarded = guarded
        self.restarts = restarts
        self.runs = 0

    def start_host(self, profile=None):
        checked(not self.host or self.host.poll() is not None, "lab already running")
        self.profile = profile or self.home / "profile"
        checked(self.profile.parent == self.home, "test profile outside fixture")
        self.runs += 1
        self.telemetry = self.home / f"events-{self.runs}.jsonl"
        self.command = [
            self.lab, "serve", "--server", self.server, "--public", self.public,
            "--profile", self.profile, "--port", str(self.port),
            "--restarts", str(self.restarts),
        ]
        if self.guarded:
            self.command += ["--guarded"]
        env = self.env.copy()
        if self.local_turn:
            self.command += ['--local-turn', self.local_turn]
        if self.turn:
            self.command += ["--turn-port", str(self.port_turn)]
            env["TURN_SECRET"] = self.secret
        with self.telemetry.open("xb") as log:
            self.host = subprocess.Popen(
                self.command, cwd=self.home, env=env, stdin=subprocess.DEVNULL,
                stdout=log, stderr=subprocess.STDOUT,
            )
        self.wait_ready(0)

    def events(self):
        data = self.telemetry.read_bytes()
        # Ignore only a possibly incomplete trailing write while alive.
        if self.host.poll() is None:
            data = data[:data.rfind(b"\n") + 1]
        return [json.loads(line) for line in data.splitlines()]

    def wait_ready(self, generation):
        deadline = time.monotonic() + 13
        while time.monotonic() < deadline and self.host.poll() is None:
            for event in self.events():
                if event["event"] == "ready" and event["generation"] == generation:
                    checked(event["guarded"] == self.guarded and event["port"] == self.port, "lab mode")
                    checked(event["protocol"] == 2 and event["version"] == "17.0.41", "lab version")
                    self.child = event["pid"]
                    checked(Client(self.origin, "Проверка").get("/api/ready")["ready"], "client readiness")
                    return
            time.sleep(0.03)
        raise RuntimeError("local lab failed to become ready")

    @contextmanager
    def _child_handle(self):
        # Pin the pid, then check parent and executable before any signal.
        checked(self.host.poll() is None, "supervisor was already stopped")
        pidfd = os.pidfd_open(self.child)
        try:
            proc = Path("/proc") / str(self.child)
            parent = next(line for line in (proc / "status").read_text().splitlines() if line.startswith("PPid:"))
            checked(int(parent.split()[1]) == self.host.pid, "unrelated process")
            checked((proc / "exe").resolve(strict=True) == self.server, "unrelated executable")
            yield pidfd
        finally:
            os.close(pidfd)

    def crash_own_child(self):
        with self._child_handle() as pidfd:
            signal.pidfd_send_signal(pidfd, signal.SIGKILL)

    @contextmanager
    def paused_child(self):
        # Hold the private server briefly to make competing requests overlap.
        with self._child_handle() as pidfd:
            signal.pidfd_send_signal(pidfd, signal.SIGSTOP)
            try:
                yield
            finally:
                signal.pidfd_send_signal(pidfd, signal.SIGCONT)

    def stop_host(self, signum=signal.SIGTERM):
        if not self.host or self.host.poll() is not None:
            return
        self.host.send_signal(signum)
        try:
            code = self.host.wait(timeout=11)
        except subprocess.TimeoutExpired:
            self.host.kill()
            self.host.wait(timeout=4)
            raise AssertionError("supervisor shutdown timed out") from None
        checked(code == 0, "supervisor exit status")
        events = self.events()
        if self.local_turn:
            checked(events[-1]["event"] == "relay_stopped" and events[-1]["clean"], "unclean relay stop")
            events = events[:-1]
        checked(events[-1]["event"] == "stopped" and events[-1]["clean"], "unclean child stop")

    def offline(self, *args, error=None):
        result = subprocess.run(
            [self.lab, *args], cwd=self.home, env=self.env, stdin=subprocess.DEVNULL,
            capture_output=True, timeout=15, check=False,
        )
        checked(not result.stderr, "unexpected diagnostics")
        data = json.loads(result.stdout)
        if error is None:
            checked(result.returncode == 0 and data.get("verified"), "unverified backup")
        else:
            checked(result.returncode == 1 and data.get("reason") == error, "wrong failure reason")
        return data


class Stream:
    """Read real SSE fields without recording request URLs, tickets or data."""

    def __init__(self, actor, path):
        self.conn = HTTPConnection("127.0.0.1", actor.port, timeout=28)
        self.response = None
        self.counts = {}
        try:
            self.conn.request("GET", path, headers={
                "Origin": actor.origin,
                "Accept": "text/event-stream",
                "Cache-Control": "no-cache",
            })
            self.response = self.conn.getresponse()
            checked(self.response.status == 200, f"SSE HTTP {self.response.status}")
            checked("text/event-stream" in self.response.getheader("Content-Type", ""), "SSE MIME")
            self.ready = self.wait("ready")
        except BaseException:
            self.close()
            raise

    @classmethod
    def channels(cls, actor):
        ticket = actor.post("/api/channels/ticket")["ticket"]
        obj = cls(actor, "/api/channels/stream?" + urlencode({"ticket": ticket}))
        checked(obj.ready.get("personal"), "channel stream is not bound to a device")
        return obj

    @classmethod
    def room(cls, actor, joined):
        params = {"peerId": joined["peer"]["id"], "eventToken": joined["eventToken"]}
        return cls(actor, "/api/events?" + urlencode(params))

    def read(self):
        event = "message"
        data = []
        while True:
            line = self.response.readline(1024 * 1024)
            checked(line and line.endswith(b"\n"), "SSE interrupted")
            line = line.rstrip(b"\r\n")
            if not line:
                if data or event != "message":
                    self.counts[event] = self.counts.get(event, 0) + 1
                    return event, json.loads(b"\n".join(data) or b"{}")
                continue
            if line.startswith(b"event:"):
                event = line[6:].strip().decode("utf-8")
            elif line.startswith(b"data:"):
                data.append(line[5:].strip())

    def wait(self, expected):
        deadline = time.monotonic() + 30
        while time.monotonic() < deadline:
            event, payload = self.read()
            if event == expected:
                return payload
        raise AssertionError("missing SSE event")

    def close(self):
        if self.response:
            self.response.close()
        self.conn.close()
