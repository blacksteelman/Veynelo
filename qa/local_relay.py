"""End-to-end, on this machine only, of the pinned optional media binary.

Only disrupt a child started by this disposable fixture. The server, accounts,
access codes and application traffic never leave the local host.
"""
from argparse import ArgumentParser
import json
import os
from pathlib import Path
import re
import shutil
import signal
import subprocess
from time import monotonic, sleep

import psutil

from http_api import Client
from local import browser, open_lobby, create, join, wait_audio, send
from server_fixture import Lab, checked
from video_clients import instrumented
from voice_checks import observe, audible
from voice_clients import capture, listen
from voice_recovery import active, changed, counters, mark


def wait_event(lab, name, count=1, timeout=10):
    end = monotonic() + timeout
    while monotonic() < end:
        matches = [e for e in lab.events() if e["event"] == name]
        if len(matches) >= count:
            return matches[count - 1]
        sleep(.06)
    raise AssertionError(f"missing event {name} {count}")


def disrupt(lab, started):
    checked(lab.host.poll() is None, "supervisor exited")
    pid = started["pid"]
    fd = os.pidfd_open(pid)
    try:
        proc = psutil.Process(pid)
        checked(proc.ppid() == lab.host.pid, "not supervisor's relay")
        checked(Path(proc.exe()).resolve(strict=True) == lab.local_turn, "foreign binary")
        sockets = proc.net_connections(kind="inet")
        checked(all(s.laddr.ip == "127.0.0.1" for s in sockets), "non-local listener")
        checked(all(not s.raddr or s.raddr.ip == "127.0.0.1" for s in sockets), "non-local peer")
        checked({s.laddr.port for s in sockets if s.status == psutil.CONN_LISTEN}
                == {started["port"]}, "unexpected TCP listener")
        allocations = {s.laddr.port for s in sockets if 53000 <= s.laddr.port <= 53799}
        checked(allocations, "no media allocation")
        checked(not any("secret=" in s for s in proc.cmdline()), "credential in arguments")
        signal.pidfd_send_signal(fd, signal.SIGKILL)
        return len(allocations)
    finally:
        os.close(fd)


def check_log(f):
    text = f.telemetry.read_text()
    checked(not re.search(r'(?i)secret|credential|password|[a-f0-9]{32}', text), "sensitive log field")


def check_text(a, b, message):
    send(a, message)
    if not b.locator("#chatComposer").is_visible():
        b.click("#chatToggle")
    b.locator("#voxChatList").get_by_text(message, exact=True).first.wait_for()


def run(relay):
    result = {"binary": "coturn 4.19.2", "scope": "TCP loopback, two Chromium contexts, flite virtual inputs"}
    with Lab(local_turn=relay) as f, browser() as app:
        result["browser"] = app.version
        first = wait_event(f, "relay_ready")
        checked(wait_event(f, "ready")["turn"], "media not configured")
        a, b = pages = [instrumented(app), instrumented(app)]
        for p in pages:
            p.add_init_script(script=observe)
            p.set_default_timeout(18000)
        open_lobby(a, f.origin)
        create(a, "Проверка возврата звука", "Мила")
        join(b, a.url, "Семён")
        for p in pages:
            wait_audio(p, 25000)
            listen(p)
            mark(p)
        result["before"] = capture(pages, 5.6)
        checked(all(audible(row) and row["route"] == "relay" for row in result["before"]), "silent start")
        print("two-way playback", flush=True)
        t = monotonic()
        result["allocations"] = [disrupt(f, first)]
        second = wait_event(f, "relay_ready", count=2)
        result["relayReadyMs"] = round(1000 * (monotonic() - t))
        checked(second["port"] == first["port"] and first["pid"] != second["pid"], "restart endpoint")
        while monotonic() - t < 75:
            a.wait_for_timeout(340)
            if all(active(p) for p in pages):
                old = [counters(p)[0] for p in pages]
                a.wait_for_timeout(650)
                if all(counters(p)[0] >= n + 8 for p, n in zip(pages, old)):
                    break
        else:
            raise AssertionError("audio did not resume")
        result["verifiedFlowMs"] = round(1000 * (monotonic() - t))
        result["reconnection"] = [changed(p) for p in pages]
        result["after"] = capture(pages, 5.6)
        checked(all(audible(row) and row["route"] == "relay" for row in result["after"]), "silent restore")
        print("voice restored", result["verifiedFlowMs"], result["reconnection"], flush=True)
        check_text(a, b, "Снова слышу")
        result["allocations"].append(disrupt(f, second))
        limit = wait_event(f, "relay_unavailable")
        checked(limit.get("reason") == "relay_restart_limit", "unexpected restart budget")
        check_text(b, a, "Текст работает")
        checked(Client(f.origin, "Проверка").get("/api/ready")["ready"], "host unavailable")
        result["chatAfterSecondCrash"] = True
        result["pageErrors"] = sum(len(p.faults) for p in pages)
        checked(not result["pageErrors"], "client error")
        f.host.terminate()
        checked(f.host.wait(timeout=12) == 1, "relay failure swallowed")
        checked(wait_event(f, "stopped")["clean"], "failed server teardown")
        check_log(f)
        checked(len([e for e in f.events() if e["event"] == "relay_ready"]) == 2, "restart loop")
        result["boundedRestarts"] = True
    with Lab(local_turn=relay) as f:
        active_pid = wait_event(f, "relay_ready")["pid"]
        f.stop_host(signal.SIGINT)
        checked(not psutil.pid_exists(active_pid) and not psutil.pid_exists(f.child), "orphan child")
        check_log(f)
        result["cleanShutdown"] = True
        bad = f.home / "corrupt-relay"
        shutil.copyfile(f.local_turn, bad)
        with bad.open("ab") as handle:
            handle.write(b"qa")
        bad.chmod(0o700)
        cmd = [bad if arg == f.local_turn else arg for arg in f.command]
        output = subprocess.run(cmd, cwd=f.home, env=f.env, capture_output=True, timeout=12)
        checked(output.returncode == 1 and json.loads(output.stdout)["reason"] == "unverified_relay",
                "wrong checksum accepted")
        result["mismatchRejected"] = True
    return result


if __name__ == "__main__":
    parser = ArgumentParser()
    parser.add_argument("out", type=Path)
    parser.add_argument("--relay", type=Path, required=True)
    args = parser.parse_args()
    args.out.write_text(json.dumps(run(args.relay), indent=2, ensure_ascii=False) + "\n")
