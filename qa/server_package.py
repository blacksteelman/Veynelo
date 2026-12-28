"""Package a tested Linux companion without the original binary or any profile.

Build from this checkout first. The selected binary, Cargo notices and Rust
runtime notices must belong to the same toolchain and dependency graph.
"""

import argparse
import gzip
import hashlib
import io
import os
import subprocess
import tarfile
import tempfile
import tomllib
from pathlib import Path

import server_licenses


ROOT = Path(__file__).resolve().parents[1]


def readme(kind, toolchain):
    abi = {
        "musl": "Статическая сборка musl. Системная glibc не нужна.",
        "gnu": "Динамическая сборка GNU. Нужны glibc, libgcc_s и совместимый загрузчик.",
    }[kind]
    return f"""# veynelo-lab для Linux x86-64

Отдельное тестовое дополнение для поставленного сервера VEYNELO 17.0.41. {abi}
Инструментарий сборки `{toolchain}`.

Сервер и каталог клиента в этот архив не включены. Используйте оригинальный Linux-файл с SHA-256 `7d11225107a8b74d47e85cdaea2a5482abd52b495b1857e9a352b5e3564e6f90` и клиент из тестового комплекта. Нужны локальная доверенная машина, непривилегированный пользователь, доступ к /proc, seccomp(2), блокировки и атомарное переименование без замещения. Никогда не размещайте профили и копии внутри публичных каталогов.

Выполните из распакованного каталога, подставив абсолютные пути.

```bash
sha256sum --check SHA256SUMS
WORK_DIR="$(mktemp -d)"
./veynelo-lab serve --server "/путь/к/Linux/veynelo-server" \\
  --public "/путь/к/public" --profile "$WORK_DIR/one" --port 18741 --guarded
```

После события `ready` откройте `http://127.0.0.1:18741/`. Удалите `--guarded` для прямого режима. С ним отправки с заголовком `X-Veynelo-Operation` получают временные квитанции. Перезапуск сбрасывает их. При неоднозначном подтверждении сверяйте историю до повтора.

Тестовый комплект запускает локальный ретранслятор командой `./start.sh --media`. Для этого `veynelo-lab` принимает `--local-turn ФАЙЛ` только вместе с `--guarded`. Проверяется точная сумма программы coturn из `native/veynelo-lab/turn.sha256`. Сам ретранслятор с лицензиями прилагается к полному комплекту, отдельно с этой утилитой он не поставляется.

После Ctrl+C дождитесь чистого выхода. Оба назначения должны быть новыми. Содержимое копии приватное и не шифруется.

```bash
./veynelo-lab snapshot --profile "$WORK_DIR/one" --out "$WORK_DIR/snapshot"
./veynelo-lab restore --snapshot "$WORK_DIR/snapshot" --out "$WORK_DIR/restored"
```

Полная инструкция и методика проверок входят в исходный комплект проекта в `docs/SERVER_LAB.md` и `docs/SERVER_VERIFICATION.md`. Уведомления о лицензиях зависимостей приложены в каталогах `docs` и `rust`. Файл `SHA256SUMS` проверяет совпадение байтов, но не заменяет цифровую подпись.
""".encode()


def collect(binary, kind):
    if server_licenses.OUTPUT.read_text() != server_licenses.render():
        raise ValueError("Regenerate dependency notices")
    info = subprocess.check_output(["readelf", "-l", "-d", binary], env={**os.environ, "LC_ALL": "C"})
    dynamic = b"INTERP" in info or b"(NEEDED)" in info
    if dynamic != (kind == "gnu"):
        raise ValueError("Unexpected dynamic linking")
    toolchain = subprocess.check_output(["rustc", "--version"], text=True).strip()
    sysroot = Path(subprocess.check_output(["rustc", "--print", "sysroot"], text=True).strip())
    runtime = sysroot / "share" / "doc" / "rust"
    files = {
        "veynelo-lab": binary.read_bytes(),
        "README_RU.md": readme(kind, toolchain),
        "rust/COPYRIGHT-library.html": (runtime / "COPYRIGHT-library.html").read_bytes(),
    }
    for name in ("native/Cargo.lock", "docs/SERVER_LICENSES.md", "docs/SERVER_STATIC_LICENSES.md"):
        files[name] = (ROOT / name).read_bytes()
    for path in sorted((runtime / "licenses").glob("*.txt")):
        files["rust/licenses/" + path.name] = path.read_bytes()
    for required in ("MIT", "Apache-2.0", "LLVM-exception", "GCC-exception-3.1", "GPL-3.0-or-later"):
        if f"rust/licenses/{required}.txt" not in files:
            raise ValueError("Missing runtime notices")
    files["SHA256SUMS"] = "".join(
        f"{hashlib.sha256(content).hexdigest()}  {name}\n" for name, content in sorted(files.items())
    ).encode()
    return files


def package(directory, kind, binary):
    files = collect(binary, kind)
    version = tomllib.loads((ROOT / "native/veynelo-lab/Cargo.toml").read_text())["package"]["version"]
    base = f"veynelo-lab-{version}-linux-x86_64-{kind}"
    output = directory / f"{base}.tar.gz"
    # No current clock, absolute paths, ambient filesystem metadata or profiles.
    with tempfile.NamedTemporaryFile(dir=directory) as temp:
        with gzip.GzipFile(fileobj=temp, mode="wb", filename="", mtime=0) as gz:
            with tarfile.open(fileobj=gz, mode="w|", format=tarfile.USTAR_FORMAT) as tar:
                for name, data in sorted(files.items()):
                    entry = tarfile.TarInfo(f"{base}/{name}")
                    entry.size = len(data)
                    entry.mode = 0o755 if name == "veynelo-lab" else 0o644
                    tar.addfile(entry, io.BytesIO(data))
        temp.flush()
        with tarfile.open(temp.name) as archive:
            for name, data in files.items():
                if archive.extractfile(f"{base}/{name}").read() != data:
                    raise ValueError("Unexpected archive contents")
        os.link(temp.name, output)
    print(hashlib.sha256(output.read_bytes()).hexdigest(), output.name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("directory", type=Path)
    parser.add_argument("--kind", choices=("gnu", "musl"), required=True)
    options = parser.parse_args()
    package(options.directory, options.kind, Path(os.environ["VEYNELO_LAB"]).resolve(strict=True))
