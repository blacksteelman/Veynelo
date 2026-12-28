"""Run a static Linux build and the supplied server in a disposable VM.

Requires a trusted x86-64 bzImage with serial console, initramfs, loopback,
procfs, tmpfs, devtmpfs and seccomp, plus a static BusyBox. QEMU runs without
KVM, disks, host mounts or NICs. Guest init sets up /proc, /dev, /work and lo,
then drops privileges before any application process runs.
"""

import argparse
import gzip
import hashlib
import json
import os
import re
import stat
import subprocess
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
SERVER_HASH = "7d11225107a8b74d47e85cdaea2a5482abd52b495b1857e9a352b5e3564e6f90"

INIT = r"""#!/bin/sh
export PATH=/bin
/bin/busybox --install -s /bin
echo "LAB kernel $(uname -r)"
boot() {
    mount -t proc proc /proc &&
    mount -t sysfs sysfs /sys &&
    mount -t devtmpfs devtmpfs /dev &&
    mount -t tmpfs tmpfs /work &&
    chown 1000:1000 /work &&
    ip link set lo up &&
    # On a fresh Linux 3.17 VM, getrandom may block until the nonblocking
    # pool can reseed. Let one full (60 s) interval elapse on the guest
    # clock, then discard a read. No sysctl or security policy is changed.
    sleep 61 &&
    dd if=/dev/urandom of=/dev/null bs=64 count=1 &&
    su -s /bin/sh lab -c /probe
}
if boot; then echo 'LAB finished'; else echo 'LAB failed'; fi
reboot -f
"""

PROBE = r"""#!/bin/sh
set -eu
umask 077
cd /work
[ "$(id -u)" = 1000 ]
echo 'LAB unprivileged'
origin=http://127.0.0.1:18741
/bin/veynelo-lab serve --server /bin/veynelo-server --public /public \
    --profile /work/profile --port 18741 --restarts 0 --guarded >events 2>&1 &
host=$!
for n in $(seq 1 120); do
    grep -q '"event":"ready"' events && break
    if ! kill -0 "$host" 2>/dev/null; then
        sed -n 's/.*"reason":"\([a-z_]*\)".*/LAB refused \1/p' events
        exit 0
    fi
    sleep 0.1
done
grep -q '"event":"ready"' events
wget -q -Y off -T 10 -O ready "$origin/api/ready"
grep -q '"version":"17.0.41"' ready
echo 'LAB ready'
key=$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')
[ "${#key}" = 64 ]
echo "{\"memberKey\":\"$key\",\"name\":\"lab\",\"text\":\"local\"}" >body
post() {
    where=$1
    output=$2
    shift 2
    wget -q -Y off -T 10 -O "$output" --header "Origin: $origin" \
        --header 'Content-Type: application/json' "$@" --post-file body "$origin$where"
}
post /api/channels/ticket ticket
ticket=$(sed -n 's/.*"ticket":"\([^"]*\)".*/\1/p' ticket)
[ -n "$ticket" ]
wget -q -Y off -T 15 -O stream "$origin/api/channels/stream?ticket=$ticket" &
sse=$!
for n in $(seq 1 60); do
    grep -q 'event: *ready' stream 2>/dev/null && break
    sleep 0.1
done
grep -q 'event: *ready' stream
echo 'LAB subscribed'
id=$(cat /proc/sys/kernel/random/uuid)
post /api/channels/general/send first --header "X-Veynelo-Operation: $id"
grep -q '"message":' first
post /api/channels/general/send second --header "X-Veynelo-Operation: $id"
grep -q '"duplicate":true' second
echo 'LAB receipt'
for n in $(seq 1 30); do
    grep -q 'event: *channel-message' stream && break
    sleep 0.1
done
[ "$(grep -c 'event: *channel-message' stream)" = 1 ]
echo 'LAB delivered'
kill -TERM "$host"
wait "$host"
wait "$sse" || true
[ "$(grep -c 'event: *channel-message' stream)" = 1 ]
grep -q '"clean":true' events
echo 'LAB stopped'
/bin/veynelo-lab snapshot --profile /work/profile --out /work/copy >snapshot
/bin/veynelo-lab restore --snapshot /work/copy --out /work/new >restore
cmp profile/data/channels/general.json new/data/channels/general.json
echo 'LAB restored'
"""


class Initramfs:
    """Minimal newc archive writer. No root or host device nodes required."""

    def __init__(self):
        self.data = bytearray()
        self.ino = 0

    def add(self, name, mode, payload=b"", device=(0, 0)):
        self.ino += 1
        path = name.encode() + b"\0"
        fields = [self.ino, mode, 0, 0, 1, 0, len(payload), 0, 0, *device, len(path), 0]
        header = "070701" + "".join(f"{value:08x}" for value in fields)
        for part in (header.encode() + path, payload):
            self.data += part
            self.data += bytes(-len(self.data) % 4)

    def file(self, name, payload, mode=0o644):
        self.add(name, stat.S_IFREG | mode, payload)


def static_binary(path):
    info = subprocess.check_output(["readelf", "-l", "-d", path], env={**os.environ, "LC_ALL": "C"})
    if b"INTERP" in info or b"(NEEDED)" in info:
        raise ValueError("Only static binaries are accepted")
    return path.read_bytes()


def image(busybox, server, lab, relay=None):
    archive = Initramfs()
    for name in ("dev", "proc", "sys", "work", "etc", "bin", "public"):
        archive.add(name, stat.S_IFDIR | 0o755)
    archive.add("dev/console", stat.S_IFCHR | 0o600, device=(5, 1))
    archive.add("bin/sh", stat.S_IFLNK | 0o777, b"busybox")
    archive.file("etc/passwd", b"root:x:0:0:root:/:/bin/sh\nlab:x:1000:1000:lab:/work:/bin/sh\n")
    archive.file("etc/group", b"root:x:0:\nlab:x:1000:\n")
    archive.file("bin/busybox", static_binary(busybox), 0o755)
    archive.file("bin/veynelo-lab", static_binary(lab), 0o755)
    archive.file("bin/veynelo-server", static_binary(server), 0o755)
    # This is an API smoke test. No browser is started in the guest.
    archive.file("public/index.html", (HERE / "public" / "index.html").read_bytes())
    archive.file("init", INIT.encode(), 0o755)
    script = PROBE
    if relay is not None:
        if sha(relay) != (HERE / 'native/veynelo-lab/turn.sha256').read_text().strip():
            raise ValueError('Expected the pinned local turnserver')
        archive.file("bin/turnserver", static_binary(relay), 0o755)
        script = script.replace('--guarded >', '--guarded --local-turn /bin/turnserver >')
        script = script.replace("echo 'LAB ready'", """grep -q '"event":"relay_ready"' events
echo 'LAB relay'
echo 'LAB ready'""")
        script = script.replace("echo 'LAB stopped'", """grep -q '"clean":true,"event":"relay_stopped"' events
echo 'LAB stopped'""")
    archive.file("probe", script.encode(), 0o755)
    archive.add("TRAILER!!!", 0)
    return gzip.compress(archive.data, compresslevel=1, mtime=0)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def run(args):
    if os.getuid() == 0:
        raise SystemExit("Run QEMU as an unprivileged user")
    lab = Path(os.environ["VEYNELO_LAB"]).resolve(strict=True)
    server = Path(os.environ["VEYNELO_QA_SERVER"]).resolve(strict=True)
    if sha(server) != SERVER_HASH:
        raise SystemExit("Expected the supplied 17.0.41 server")
    with tempfile.TemporaryDirectory(prefix="veynelo-kernel-") as folder:
        initrd = Path(folder) / "initrd.gz"
        initrd.write_bytes(image(args.busybox, server, lab, args.relay))
        cmd = [
            args.qemu, "-no-user-config", "-nodefaults", "-accel", "tcg,thread=single",
            "-icount", "shift=1,sleep=off", "-smp", "1", "-m", "384M",
            "-nic", "none", "-display", "none",
            "-serial", "stdio", "-monitor", "none", "-no-reboot", "-device", "virtio-rng-pci",
            "-kernel", args.kernel.resolve(), "-initrd", initrd,
            "-append", "console=ttyS0 quiet panic=1",
        ]
        if args.bios:
            cmd += ["-bios", args.bios.resolve()]
        if args.firmware:
            cmd += ["-L", args.firmware.resolve()]
        result = subprocess.run(cmd, cwd=folder, stdin=subprocess.DEVNULL, capture_output=True, timeout=120)
    # Extract only fixed test markers. No credential-bearing diagnostic bytes.
    marks = re.findall(r"^LAB ([a-z_]+(?: [a-z0-9_.+-]+)?)\r?$", result.stdout.decode(errors="replace"), re.M)
    normal = ["unprivileged", "ready", "subscribed", "receipt", "delivered", "stopped", "restored", "finished"]
    if args.relay:
        normal.insert(1, "relay")
    expected = normal
    if args.expect_refusal:
        expected = ["unprivileged", "refused " + args.expect_refusal, "finished"]
    if result.returncode or not marks or not marks[0].startswith("kernel ") or marks[1:] != expected:
        raise RuntimeError(f"guest failed, QEMU status {result.returncode}, stages {marks}")
    report = {
        "kernel": marks[0].split()[-1], "kernelSha256": sha(args.kernel),
        "serverSha256": SERVER_HASH, "supervisorSha256": sha(lab), "busyboxSha256": sha(args.busybox),
        "qemu": subprocess.check_output([args.qemu, "--version"], text=True).splitlines()[0],
        "networkAdapters": 0, "guestUser": 1000, "stages": marks[1:],
    }
    if args.relay:
        report["localRelaySha256"] = sha(args.relay)
    args.report.write_text(json.dumps(report, indent=2) + "\n")
    print(report["kernel"], report["stages"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("report", type=Path)
    parser.add_argument("--kernel", type=Path, required=True)
    parser.add_argument("--relay", type=Path)
    parser.add_argument("--busybox", type=Path, required=True)
    parser.add_argument("--qemu", default="qemu-system-x86_64")
    parser.add_argument("--bios", type=Path)
    parser.add_argument("--firmware", type=Path)
    parser.add_argument("--expect-refusal", choices=("child_spawn", "atomic_publish_failed"))
    run(parser.parse_args())
