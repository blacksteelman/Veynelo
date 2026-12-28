#!/usr/bin/env python3
"""Produce a static Linux lab bundle from the existing offline Cargo cache."""
from argparse import ArgumentParser
from hashlib import sha256
import os
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
TARGET = 'x86_64-unknown-linux-musl'


def main():
    parser = ArgumentParser()
    parser.add_argument('out', type=Path)
    parser.add_argument('--sysroot', type=Path, help='Directory with matching target Rust standard library')
    args = parser.parse_args()
    env = dict(os.environ)
    target = Path(env.get("CARGO_TARGET_DIR", ROOT/"native"/"target")).resolve()
    cache = Path(env.get("CARGO_HOME", Path.home()/".cargo")).resolve()
    prefix = [(ROOT, "/sources/veynelo"), (cache, "/sources/cargo"), (target, "/build")]
    flags = [f"--remap-path-prefix={a}={b}" for a, b in prefix]
    if args.sysroot:
        flags.append("--sysroot=" + str(args.sysroot.resolve(strict=True)))
    env.update(CARGO_ENCODED_RUSTFLAGS="\x1f".join(flags), CARGO_TARGET_DIR=str(target))
    subprocess.run(["cargo", "build", "--manifest-path", "native/Cargo.toml", "--locked",
                    "--offline", "--release", "--target", TARGET, "-p", "veynelo-lab"],
                   env=env, cwd=ROOT, check=True)
    exe = target/TARGET/'release'/'veynelo-lab'
    binary = exe.read_bytes()
    if any(os.fsencode(p) in binary for p, _ in prefix):
        raise RuntimeError("unexpected absolute build path")
    print(sha256(binary).hexdigest(), "veynelo-lab", flush=True)
    out = args.out.resolve()
    out.mkdir(exist_ok=True, parents=True)
    env['VEYNELO_LAB'] = str(exe)
    subprocess.run([sys.executable, "qa/server_package.py", str(out), "--kind", "musl"],
                   env=env, cwd=ROOT, check=True)


if __name__ == "__main__":
    main()
