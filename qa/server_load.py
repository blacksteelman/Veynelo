"""Bounded loopback load on real clients, with no retry or limit overrides.

Each client joins from the same IPv4 address and has a distinct membership,
one channel stream and one room stream. No production URL or credentials.
"""

import argparse
import json
import math
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
from pathlib import Path
from uuid import uuid4

import psutil

from server_fixture import Client, Lab, Stream, checked


def latency(samples):
    ordered = sorted(samples)
    return {
        "samples": len(samples),
        "p50": ordered[math.ceil(0.50 * len(samples)) - 1],
        "p95": ordered[math.ceil(0.95 * len(samples)) - 1],
        "max": ordered[-1],
    }


def resources(process):
    times = process.cpu_times()
    return {
        "rssMiB": round(process.memory_info().rss / 1048576, 2),
        "cpuSeconds": round(times.user + times.system, 3),
        "fileDescriptors": process.num_fds(),
    }


def broadcast(actor, streams, room=False):
    event = "chat-message" if room else "channel-message"
    send = actor.room if room else actor.post
    path = "/api/chat/send" if room else "/api/channels/general/send"
    headers = {"X-Veynelo-Operation": str(uuid4())}
    start = time.perf_counter()
    ack = send(path, {"text": "Проверка общей доставки"}, extra=headers)["message"]["id"]
    observed = [s.wait(event)["message"]["id"] for s in streams]
    elapsed = round(1000 * (time.perf_counter() - start), 2)
    checked(observed == [ack] * len(streams), "SSE message IDs")
    return ack, elapsed


def scenario(count, guarded):
    participants = []
    rooms = []
    channels = []
    with Lab(guarded=guarded) as lab, ExitStack() as cleanup:
        host = psutil.Process(lab.child)
        wrapper = psutil.Process(lab.host.pid)
        client = Client(lab.origin, "Контроль")
        health = client.get("/api/health")
        checked(count <= health["maxTotalPeers"], "capacity")
        checked(health["maxRoomSize"] >= 6, "max room size")
        result = {
            "serverVersion": health["version"],
            "heartbeatMs": health["sseHeartbeatMs"],
            "before": {"server": resources(host), "supervisor": resources(wrapper)},
        }
        start = time.monotonic()
        for index in range(count):
            # A deliberate ramp, no rate-limit bypass or automatic retries.
            if index:
                time.sleep(1)
            actor = Client(lab.origin, f"Клиент {index + 1}")
            joined = actor.join(f"lab-{index // 6 + 1}")
            participants.append(actor)
            rooms.append(Stream.room(actor, joined))
            cleanup.callback(rooms[-1].close)
            channels.append(Stream.channels(actor))
            cleanup.callback(channels[-1].close)
        health = client.get("/api/health")
        checked(health["peers"] == count and health["rooms"] == math.ceil(count / 6), "live peers")
        result.update({
            "livePeers": health["peers"],
            "liveRooms": health["rooms"],
            "openStreams": len(rooms) + len(channels),
            "rampSeconds": round(time.monotonic() - start, 2),
        })
        print("guarded" if guarded else "direct", count, "connected", flush=True)
        first, first_ms = broadcast(participants[0], channels)
        room_ms = []
        for index in range(0, count, 6):
            _, elapsed = broadcast(participants[index], rooms[index:index + 6], room=True)
            room_ms.append(elapsed)

        def read_latest(actor):
            page = actor.get("/api/channels/general/messages")
            checked(page["messages"][-1]["id"] == first, "history did not match first broadcast")

        with ThreadPoolExecutor(max_workers=6) as pool:
            for _ in range(3):
                list(pool.map(read_latest, participants))
                time.sleep(1)

        # Keep every subscription open beyond an actual server heartbeat.
        for stream in rooms:
            if not stream.counts.get("heartbeat"):
                stream.wait("heartbeat")
        second, second_ms = broadcast(participants[-1], channels)
        checked(second != first, "two fresh operations collided")
        result.update({
            "channelDeliveries": sum(s.counts.get("channel-message", 0) for s in channels),
            "roomDeliveries": sum(s.counts.get("chat-message", 0) for s in rooms),
            "roomStreamsWithHeartbeat": sum(bool(s.counts.get("heartbeat")) for s in rooms),
            "channelAckAndAllSseMs": [first_ms, second_ms],
            "roomAckAndAllSseMs": room_ms,
            "connected": {"server": resources(host), "supervisor": resources(wrapper)},
        })
        checked(result["channelDeliveries"] == 2 * count, "channel fanout")
        checked(result["roomDeliveries"] == result["roomStreamsWithHeartbeat"] == count, "room fanout")
        for actor in participants:
            history = actor.get("/api/channels/general/messages")["messages"]
            checked([m["id"] for m in history] == [first, second], "durable channel order")
            actor.leave()
        cleanup.close()
        checked(client.get("/api/health")["peers"] == 0, "stale room peers")
        # Allow one extra descriptor per side for a concurrent readiness probe.
        deadline = time.monotonic() + 2
        while time.monotonic() < deadline:
            current = {"server": resources(host), "supervisor": resources(wrapper)}
            if all(current[k]["fileDescriptors"] <= result["before"][k]["fileDescriptors"] + 1
                   for k in current):
                result["afterDisconnect"] = current
                break
            time.sleep(0.05)
        else:
            raise AssertionError("SSE sockets still open after disconnect")
        samples = [call for actor in participants for call in actor.calls]
        result.update({
            "durationSeconds": round(time.monotonic() - start, 2),
            "httpMs": latency([ms for _, _, _, ms in samples]),
            "joinMs": latency([ms for _, path, _, ms in samples if path == "/api/join"]),
            "historyMs": latency([ms for _, path, _, ms in samples if path.endswith("/messages")]),
            "non200": sum(status != 200 for _, _, status, _ in samples),
            "peersAfterLeave": 0,
        })
        lab.stop_host()
        result["cleanShutdown"] = lab.host.returncode == 0 and lab.events()[-1].get("clean", False)
        checked(result["cleanShutdown"], "load fixture stopped unexpectedly")
        return result


def run(report, count):
    out = {
        "test": "Loopback HTTP + SSE, one IPv4, no media or WebRTC",
        "requestedClients": count,
        "joinIntervalMs": 1000,
        "readConcurrency": 6,
        "direct": scenario(count, False),
        "guarded": scenario(count, True),
    }
    report.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n")
    print("Joined, verified and left", count, "clients in each mode.", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("report", type=Path)
    parser.add_argument("--clients", type=int, choices=range(2, 25), default=24)
    options = parser.parse_args()
    run(options.report, options.clients)
