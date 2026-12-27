"""Local acceptance tests against the unmodified supplied 17.0.41 service.

All secrets and messages live only in memory or private disposable profiles.
Test reports contain aggregates and statuses. Never take an external origin.
"""

import argparse
import ctypes
import json
import os
import secrets
import select
import shutil
import signal
import socket
import struct
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from hashlib import sha256
from http.client import HTTPConnection
from pathlib import Path
from uuid import uuid4

from chat_clients import accounts
from contracts import run as contracts
from server_fixture import Client, Lab, Stream, checked


GENERAL = "/api/channels/general"
HEADER = "X-Veynelo-Operation"
DUPLICATE = {"ok": True, "duplicate": True}
BASELINE = Path(__file__).parent / "evidence" / "contracts.json"


def operation():
    return {HEADER: str(uuid4())}


def raw(lab, method, path, body=None, headers=None, status=200):
    with closing(HTTPConnection("127.0.0.1", lab.port, timeout=10)) as conn:
        conn.request(method, path, body, {"Origin": lab.origin, **(headers or {})})
        answer = conn.getresponse()
        checked(answer.status == status, f"HTTP {answer.status}, expected {status}")
        return answer.read(), answer.headers


def compat(guarded):
    with Lab(guarded=guarded) as lab:
        expected = json.loads(BASELINE.read_text())
        report = lab.home / "contracts.json"
        contracts(lab.origin, report)
        observed = json.loads(report.read_text())
        checked(observed == expected, "17.0.41 contract changed")
        html, headers = raw(lab, "GET", "/")
        policy = {name: headers.get(name) for name in (
            "Content-Security-Policy", "X-Content-Type-Options", "X-Frame-Options",
            "Referrer-Policy", "Cache-Control", "Content-Type",
        )}
        checked(all(policy.values()), "missing client protections")
        partial, _ = raw(lab, "GET", "/app.js", headers={"Range": "bytes=0-127"}, status=206)
        checked(partial == (lab.public / "app.js").read_bytes()[:128], "static range")
        lab.stop_host(signal.SIGINT)
        return {
            "baselineEqual": True, "checks": len(observed["checks"]),
            "sampleRequests": observed["sampleRequests"], "permissions": observed["permissions"],
            "clientProtocol": observed["capabilities"]["clientProtocol"],
            "staticRangeBytes": len(partial), "sigintExit": lab.host.returncode,
        }, (html, policy)


def one_delivery(actor, peer, path, text, hdr):
    first = actor.post(path + "/send", {"text": text}, extra=hdr)
    again = actor.post(path + "/send", {"text": text}, extra=hdr)
    checked(again == DUPLICATE, "receipt contains extra or missing data")
    items = peer.get(path + "/messages")["messages"]
    checked([m["id"] for m in items if m["text"] == text] == [first["message"]["id"]], "wrong history")


def overlapping(lab, actor):
    clients = 8
    barrier = threading.Barrier(clients + 1)
    header = operation()
    text = secrets.token_hex(15)

    def send():
        barrier.wait(timeout=5)
        return actor.post(GENERAL + "/send", {"text": text}, extra=header)

    with ThreadPoolExecutor(max_workers=clients) as pool:
        with lab.paused_child():
            future = [pool.submit(send) for _ in range(clients)]
            barrier.wait(timeout=5)
            time.sleep(0.15)
        answers = [item.result() for item in future]
    checked(sum(a == DUPLICATE for a in answers) == clients - 1, "concurrent duplicate count")
    checked(sum(bool(a.get("message", {}).get("id")) for a in answers) == 1, "multiple writers")
    history = actor.get(GENERAL + "/messages")["messages"]
    checked(sum(m["text"] == text for m in history) == 1, "concurrent writes")
    return {"requests": clients, "receipts": clients - 1, "writes": 1}


def drop_connection(lab, actor, peer):
    # The child is paused when the HTTP client sends a TCP reset. Therefore
    # the client cannot have seen any response to the first request.
    header = operation()
    text = secrets.token_hex(15)
    payload = {"memberKey": actor.key, "name": actor.name, "text": text}
    blob = json.dumps(payload).encode()
    with closing(Stream.channels(peer)) as feed:
        with lab.paused_child():
            with closing(HTTPConnection("127.0.0.1", lab.port, timeout=3)) as conn:
                conn.request("POST", GENERAL + "/send", blob, {
                    "Origin": lab.origin, "Content-Type": "application/json", **header,
                })
                time.sleep(0.12)
                conn.sock.setsockopt(socket.SOL_SOCKET, socket.SO_LINGER, struct.pack("ii", 1, 0))
        delivered = feed.wait("channel-message")["message"]
        checked(delivered["text"] == text, "delivery after lost connection")
    result = actor.post(GENERAL + "/send", {"text": text}, extra=header)
    checked(result == DUPLICATE, "lost ack retry")
    history = peer.get(GENERAL + "/messages")["messages"]
    checked(sum(m["text"] == text for m in history) == 1, "two writes after lost ack")
    return {"connectionResetBeforeResponse": True, "eventReceived": True, "retryReceipt": True, "writes": 1}


def close_idle_streams(lab):
    def descriptors():
        return [len(list(Path(f"/proc/{pid}/fd").iterdir())) for pid in (lab.host.pid, lab.child)]

    time.sleep(0.10)
    before = descriptors()
    subscriptions = [Stream.channels(Client(lab.origin, "Гость")) for _ in range(3)]
    try:
        active = descriptors()
        checked(active[0] >= before[0] + 6 and active[1] >= before[1] + 3, "missing SSE connections")
    finally:
        for stream in subscriptions:
            stream.close()
    deadline = time.monotonic() + 2
    while time.monotonic() < deadline:
        after = descriptors()
        if all(current <= baseline for current, baseline in zip(after, before)):
            return {"opened": 3, "bothProcessesBackToBaselineWithinMs": 2000}
        time.sleep(0.03)
    raise AssertionError("closed EventSource retained sockets until the next heartbeat")


def delivery():
    with Lab() as lab:
        sse_cleanup = close_idle_streams(lab)
        a, b, linked = accounts(lab.origin)
        other = Client(lab.origin, "Олег" + secrets.token_hex(3))
        signup = other.post("/api/account/register", {"password": secrets.token_urlsafe(20)})
        other.id = signup["account"]["id"]
        a.post("/api/friends/request", {"name": other.name})
        other.post("/api/friends/respond", {"id": a.id, "accept": True})
        group = a.post("/api/group/create", {"name": "Проверка", "members": [b.id, other.id]})["group"]
        group_path = "/api/group/" + group["id"]
        dm_path = "/api/dm/" + b.id
        text = secrets.token_hex(15)
        header = operation()
        # The same operation UUID in another destination must be independent.
        one_delivery(a, b, GENERAL, text, header)
        one_delivery(a, other, group_path, text, header)
        one_delivery(a, linked, dm_path, text, header)
        other_side = b.get("/api/dm/" + a.id + "/messages")["messages"]
        checked(len(other_side) == 1 and other_side[0]["text"] == text, "private chat other side")
        a.post(GENERAL + "/send", {"text": "изменение"}, extra=header, ok=(409,))
        peer = b.post(GENERAL + "/send", {"text": text}, extra=header)
        checked(peer["message"]["id"], "a different sender received a stored receipt")
        denied = Client(lab.origin, "Гость")
        denied.post(dm_path + "/send", {"text": text}, extra=header, ok=(401,))
        other.post(group_path + "/leave")
        other.post(group_path + "/send", {"text": text}, extra=header, ok=(404,))

        attempt = operation()
        a.post(GENERAL + "/send", {"text": ""}, extra=attempt, ok=(400,))
        one_delivery(a, b, GENERAL, secrets.token_hex(12), attempt)
        a.post(GENERAL + "/send", {"text": "проверка"}, extra={HEADER: "invalid"}, ok=(400,))

        joined = a.join("связь")
        b_joined = b.join("связь")
        with closing(Stream.room(b, b_joined)) as feed:
            initial = a.room("/api/chat/send", {"text": text}, extra=header)
            checked(feed.wait("chat-message")["message"]["id"] == initial["message"]["id"], "room SSE")
            checked(a.room("/api/chat/send", {"text": text}, extra=header) == DUPLICATE, "room receipt")
            a.room("/api/chat/send", {"text": text, "token": secrets.token_hex(32)}, extra=header, ok=(401,))
            history = b.room("/api/resume")["chat"]
            checked(sum(m["text"] == text for m in history) == 1, "room writes")
        a.leave()
        b.leave()
        overlap = overlapping(lab, a)
        lost = drop_connection(lab, a, b)
        lab.stop_host()
        summary = next(e for e in lab.events() if e["event"] == "guard_totals")
        checked(summary["operations"]["concurrent"] > 0, "did not exercise a pending send")
        checked(summary["drained"], "operation outstanding on shutdown")
        logs = lab.telemetry.read_text()
        for private in (a.key, a.name, a.id, b.key, other.key, text, header[HEADER], lab.secret,
                        joined["token"], joined["peer"]["id"], joined["eventToken"], str(lab.profile)):
            checked(private not in logs, "sensitive data in telemetry")
        return {
            "singleWrites": ["channel", "dm", "group", "room"],
            "sameUuidDifferentActorAndPath": True,
            "differentBody": 409, "invalidUuid": 400, "failedSendRetry": True,
            "unauthenticatedDm": 401, "afterGroupLeave": 404, "wrongRoomToken": 401,
            "concurrent": overlap, "lostAck": lost, "sseCleanup": sse_cleanup,
            "operations": summary["operations"], "privateLogCheck": True,
        }


def inherited_lock(lab):
    for fd in (Path("/proc") / str(lab.child) / "fd").iterdir():
        try:
            if fd.samefile(lab.profile / ".veynelo-lab"):
                return True
        except FileNotFoundError:
            continue
    return False


def files_and_shutdown():
    with Lab() as lab:
        actor = Client(lab.origin, "Хранение")
        original = lab.profile
        snapshot = lab.home / "snapshot"
        restored = lab.home / "restored"
        lab.offline("snapshot", "--profile", original, "--out", snapshot, error="profile_busy")
        lab.offline(*lab.command[1:], error="profile_busy")
        lab.offline(*lab.command[1:], "--turn-port", str(lab.port_turn), error="turn_secret_required")
        checked(inherited_lock(lab), "child did not retain profile lock")
        checked(not snapshot.exists(), "live snapshot")
        raw(lab, "GET", "/api/ready", headers={"Host": "other.invalid"}, status=403)
        raw(lab, "GET", "/api/ready", headers={"Origin": "https://other.invalid"}, status=403)
        raw(lab, "POST", GENERAL + "/send", b" " * ((6 << 20) + 1),
            {**operation(), "Content-Type": "application/json"}, status=413)
        raw(lab, "POST", GENERAL + "/send", b"{}",
            {**operation(), "Content-Type": "text/plain"}, status=415)
        payload = secrets.token_bytes(3 * 1024 * 1024 + 47)
        chunks = (payload[i:i + 32768] for i in range(0, len(payload), 32768))
        blob, _ = raw(lab, "POST", "/api/files/upload", chunks, {
            "X-Voxora-Key": actor.key, "X-File-Name": "attachment.txt", "Content-Type": "text/plain",
        })
        attachment = json.loads(blob)["file"]
        posted = actor.post(GENERAL + "/send", {"text": "", "files": [attachment["id"]]}, extra=operation())
        checked(posted["ok"], "file-only message")
        checked(actor.get(attachment["url"]) == payload, "file corrupted in transit")
        original_hash = sha256(payload).digest()
        text = secrets.token_hex(12)
        # Drain a pending write while an SSE connection is deliberately left open.
        with closing(Stream.channels(actor)), ThreadPoolExecutor(max_workers=1) as pool:
            with lab.paused_child():
                pending = pool.submit(actor.post, GENERAL + "/send", {"text": text}, extra=operation())
                time.sleep(0.15)
                started = time.monotonic()
                lab.host.send_signal(signal.SIGTERM)
                time.sleep(0.10)
            ack = pending.result()
            checked(lab.host.wait(10) == 0, "shutdown with in-flight write")
            stopped_ms = round(1000 * (time.monotonic() - started))
        checked(lab.events()[-1]["clean"], "forced shutdown")
        finished = next(e for e in lab.events() if e["event"] == "guard_totals")
        checked(finished["drained"] and finished["operations"]["confirmed"] == 2, "drain count")
        snap = lab.offline("snapshot", "--profile", original, "--out", snapshot)
        lab.offline("snapshot", "--profile", original, "--out", snapshot, error="destination_exists")
        result = lab.offline("restore", "--snapshot", snapshot, "--out", restored)
        checked(snap["files"] == result["files"] and snap["bytes"] == result["bytes"], "backup totals")
        lab.offline("restore", "--snapshot", snapshot, "--out", restored, error="destination_exists")
        for root in (original, restored, snapshot):
            checked(all(not p.stat().st_mode & 0o077 for p in [root, *root.rglob("*")]), "private mode")
        damaged = lab.home / "broken"
        shutil.copytree(snapshot, damaged)
        path = damaged / "data" / "channels" / "general.json"
        path.write_bytes(path.read_bytes() + b" ")
        failed = lab.home / "must-not-exist"
        lab.offline("restore", "--snapshot", damaged, "--out", failed, error="snapshot_verification")
        checked(not failed.exists(), "partial restore")
        lab.start_host(restored)
        messages = actor.get(GENERAL + "/messages")["messages"]
        checked([m["id"] for m in messages] == [posted["message"]["id"], ack["message"]["id"]], "restored order")
        checked(sha256(actor.get(attachment["url"])).digest() == original_hash, "restored file")
        lab.stop_host()
        return {
            "invalidHost": 403, "invalidOrigin": 403,
            "oversizedOperation": 413, "nonJsonOperation": 415,
            "turnWithoutSecretRefused": True, "childInheritedLock": True,
            "chunkedUploadBytes": len(payload), "downloadVerified": True,
            "liveSnapshotRefused": True, "concurrentServeRefused": True,
            "sigtermWithOpenSseAndPendingSendMs": stopped_ms, "pendingWritePreserved": True,
            "verifiedFiles": result["files"], "verifiedBytes": result["bytes"],
            "restoredHistoryOrder": True, "restoredFileDigest": True, "privateModes": True,
            "tamperedRestoreRefused": True, "overwriteRefused": True,
        }


def crash_policy():
    with Lab(restarts=1) as lab:
        a = Client(lab.origin, "Участник")
        item = a.post(GENERAL + "/send", {"text": "проверка"})["message"]
        lab.crash_own_child()
        lab.wait_ready(1)
        history = a.get(GENERAL + "/messages")["messages"]
        checked(history[-1]["id"] == item["id"], "history after crash")
        lab.crash_own_child()
        checked(lab.host.wait(8) == 1, "restart limit ignored")
        events = lab.events()
        checked(events[-1].get("reason") == "restart_budget_exhausted", "wrong restart limit reason")
        checked(sum(e["event"] == "ready" for e in events) == 2, "extra restart")
        return {"forcedChildExits": 2, "automaticRestarts": 1, "budgetEnforced": True, "historyRecovered": True}


def parent_death():
    # Adopt our own test grandchild if its supervisor is killed. This is a
    # per-process Linux setting, restored before returning, never system-wide.
    prctl = ctypes.CDLL(None, use_errno=True).prctl
    set_child_subreaper, get_child_subreaper = 36, 37
    previous = ctypes.c_int()
    checked(prctl(get_child_subreaper, ctypes.byref(previous), 0, 0, 0) == 0, "query subreaper")
    checked(prctl(set_child_subreaper, 1, 0, 0, 0) == 0, "set test subreaper")
    try:
        with Lab() as lab:
            a = Client(lab.origin, "Проверка")
            item = a.post(GENERAL + "/send", {"text": "сохранить"})["message"]
            with lab._child_handle() as child:
                # Hold SIGTERM pending while testing the inherited file lock.
                signal.pidfd_send_signal(child, signal.SIGSTOP)
                try:
                    status = Path("/proc") / str(lab.child) / "status"
                    deadline = time.monotonic() + 1
                    while "State:\tT" not in status.read_text():
                        checked(time.monotonic() < deadline, "child did not pause")
                        time.sleep(0.01)
                    lab.host.kill()
                    checked(lab.host.wait(5) == -signal.SIGKILL, "supervisor not stopped")
                    lab.offline("snapshot", "--profile", lab.profile, "--out",
                                lab.home / "refused", error="profile_busy")
                finally:
                    signal.pidfd_send_signal(child, signal.SIGCONT)
                    if lab.host.returncode == -signal.SIGKILL:
                        if not select.select([child], [], [], 5)[0]:
                            signal.pidfd_send_signal(child, signal.SIGKILL)
                        _, status = os.waitpid(lab.child, 0)
                        checked(os.waitstatus_to_exitcode(status) == 0, "parent-death signal")
            lab.start_host()
            history = a.get(GENERAL + "/messages")["messages"]
            checked(history[-1]["id"] == item["id"], "history after supervisor exit")
            return {"inheritedLockEnforced": True, "childExitCode": 0, "historyRecovered": True}
    finally:
        checked(prctl(set_child_subreaper, previous.value, 0, 0, 0) == 0, "restore subreaper")


def run(report):
    checked(os.getuid() != 0, "non-root test required")
    direct, first = compat(False)
    guarded, second = compat(True)
    checked(first == second, "client HTML or security headers changed")
    result = {
        "serverVersion": "17.0.41",
        "direct": direct, "guarded": guarded,
        "identicalClientHtmlAndSecurityHeaders": True,
        "delivery": delivery(),
        "storage": files_and_shutdown(),
        "restart": crash_policy(),
        "supervisorLoss": parent_death(),
    }
    report.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
    print("Verified baseline, SSE, operations, stream, backups, permissions, shutdown and restart limits.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("report", type=Path)
    run(parser.parse_args().report)
