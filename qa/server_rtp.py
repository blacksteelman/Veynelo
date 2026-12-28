"""Chromium voice through a disposable guarded host and loopback TURN.

Test the real client and RTP counters across an unexpected child exit. Never
store SDP, ICE addresses, TURN secrets, room IDs, account IDs or query strings.
"""

import argparse
import json
import time
from pathlib import Path
from urllib.parse import urlsplit

from local import browser, create, join, open_lobby, wait_audio
from server_fixture import Lab, checked
from video_clients import instrumented
from voice_checks import observe, audible
from voice_clients import capture, listen
from voice_recovery import active, changed, mark


def sample(clients):
    data = capture(clients, 6)
    for d in data:
        checked(d["route"] == "relay" and d["energy"] > 0, "no active TURN audio")
        checked(audible(d), "playback silence")
        checked(d["packetsSent"] > 0 and d["packetsReceived"] > 0, "RTP stopped")
        checked(d["sendCodec"].lower() == d["recvCodec"].lower() == "audio/opus", "voice codec")
    return data


def run(report):
    with Lab(guarded=True, turn=True) as lab, browser() as app:
        a, b = clients = [instrumented(app), instrumented(app)]

        def local_only(route):
            if route.request.url.startswith((lab.origin + "/", "blob:", "data:")):
                route.continue_()
            else:
                route.abort()

        for page in clients:
            page.add_init_script(script=observe)
            page.context.route("**/*", local_only)
        open_lobby(a, lab.origin)
        create(a, "Аудиосвязь", "Алёна")
        start = time.monotonic()
        join(b, a.url, "Артём")
        for page in clients:
            wait_audio(page)
            listen(page)
            mark(page)
        out = {
            "browser": app.version,
            "serverVersion": "17.0.41",
            "fixture": "Guarded HTTP/SSE, loopback TURN/TCP, Chromium virtual devices, flite 48 kHz",
            "joinToTwoWayMs": round(1000 * (time.monotonic() - start)),
            "before": sample(clients),
        }
        print("Two Chromium clients exchanged Opus packets over TURN", flush=True)
        statuses = [[], []]

        def received(index, response):
            path = urlsplit(response.url).path
            if path in ("/api/resume", "/api/join"):
                statuses[index].append([path, response.status])

        for index, page in enumerate(clients):
            page.on("response", lambda value, i=index: received(i, value))

        start = time.monotonic()
        lab.crash_own_child()
        lab.wait_ready(1)
        out["crashToReadyMs"] = round(1000 * (time.monotonic() - start))
        while time.monotonic() - start < 55:
            a.wait_for_timeout(250)
            if all(any(x[1] == 200 for x in events) for events in statuses) and all(active(p) for p in clients):
                break
        else:
            raise AssertionError("clients did not rejoin the local server")
        out.update({
            "crashToTwoSessionsMs": round(1000 * (time.monotonic() - start)),
            "signaling": statuses,
            "transport": [changed(p) for p in clients],
            "after": sample(clients),
            "pageErrors": [len(p.faults) for p in clients],
        })
        checked(not any(out["pageErrors"]), "Chromium client exception")
        for page in clients:
            page.context.close()
        lab.stop_host()
        out["cleanShutdown"] = lab.host.returncode == 0 and lab.events()[-1].get("clean", False)
        checked(out["cleanShutdown"], "RTP fixture stopped unexpectedly")
        report.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n")
        print("Signal sessions rejoined. Both directions still carry audio.", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("report", type=Path)
    run(parser.parse_args().report)
