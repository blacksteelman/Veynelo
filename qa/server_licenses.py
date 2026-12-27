"""Generate notices from the lockfile-selected crates, never from HEAD.

Run after building veynelo-lab with Cargo. This script requires the Cargo cache
and performs no online license lookup. An unknown license fails closed.
"""

import argparse
import json
import subprocess
from pathlib import Path


HERE = Path(__file__).resolve().parents[1]
TARGET = "x86_64-unknown-linux-gnu"
STATIC = "x86_64-unknown-linux-musl"
PACKAGE = "veynelo-lab"
OUTPUT = HERE / "docs" / "SERVER_LICENSES.md"


def cargo(*args):
    return subprocess.check_output(
        ["cargo", *args, "--locked", "--offline"], cwd=HERE / "native", text=True,
    )


def notices(name, expression, root):
    if expression in (
        "MIT", "MIT OR Apache-2.0", "Apache-2.0 OR MIT", "Unlicense OR MIT",
        "Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT",
    ):
        choice = "MIT"
        files = ["LICENSE-MIT" if (root / "LICENSE-MIT").is_file() else "LICENSE"]
    elif expression == "MIT AND BSD-3-Clause":
        choice, files = expression, ["LICENSE", "LICENSE.httprouter"]
    elif expression == "(MIT OR Apache-2.0) AND Unicode-3.0":
        choice, files = "MIT AND Unicode-3.0", ["LICENSE-MIT", "LICENSE-UNICODE"]
    elif expression == "Apache-2.0 OR BSD-3-Clause":
        choice, files = "BSD-3-Clause", ["LICENSE-BSD-3-Clause"]
    elif expression == "Apache-2.0":
        choice, files = expression, ["LICENSE"]
    else:
        raise ValueError(f"Review license for {name}")
    for extra in ("COPYRIGHT", "LICENSE-THIRD-PARTY", "NOTICE"):
        if (root / extra).is_file():
            files.append(extra)
    return choice, files


def graph(target):
    listing = cargo("tree", "-p", PACKAGE, "--target", target, "--prefix", "none", "--no-dedupe")
    return {tuple(line.split()[:2]) for line in listing.splitlines() if not line.startswith(PACKAGE + " ")}


def render():
    packages = graph(TARGET)
    if packages != graph(STATIC):
        raise ValueError("Review differences in GNU and musl package graphs")
    metadata = json.loads(cargo("metadata", "--format-version", "1", "--filter-platform", TARGET))
    by_key = {(p["name"], "v" + p["version"]): p for p in metadata["packages"]}
    rows = []
    sources = {}
    for key in sorted(packages):
        pkg = by_key[key]
        root = Path(pkg["manifest_path"]).parent
        name = pkg["name"]
        version = pkg["version"]
        expression = pkg["license"]
        choice, files = notices(name, expression, root)
        refs = []
        for filename in files:
            text = (root / filename).read_text(encoding="utf-8")
            text = "\n".join(line.rstrip() for line in text.splitlines()).strip("\n")
            item = sources.setdefault(text, {"n": len(sources) + 1, "files": []})
            item["files"].append(f"`{name}/{filename}`")
            refs.append(f'[{item["n"]}](#notice-{item["n"]})')
        link = f"https://crates.io/crates/{name}/{version}"
        rows.append(f"| [{name}]({link}) | {version} | `{expression}` | `{choice}` | {', '.join(refs)} |")

    lines = [
        "# Уведомления о зависимостях veynelo-lab", "",
        f"Для отдельной сборки `{PACKAGE}` под `{TARGET}` и `{STATIC}` Cargo выбрал {len(rows)} сторонних пакетов, включая транзитивные зависимости и процедурные макросы. Версии и контрольные суммы зафиксированы в [Cargo.lock](../native/Cargo.lock).", "",
        "Колонка SPDX передаёт условие из метаданных пакета. Для двойных лицензий указана выбранная ветвь. Обязательные сопутствующие лицензии и уведомления сохранены. Совпадающие тексты объединены, нормализованы конец строки и пробелы в конце строк.", "",
        "Файл относится к зависимостям Cargo дополнения. Он не меняет условия поставленного сервера, клиента, других компонентов VEYNELO или инструментов сборки. Для стандартной библиотеки Rust см. `share/doc/rust/COPYRIGHT-library.html` в каталоге `rustc --print sysroot` использованного инструментария. Дополнительные условия статической сборки приведены в [SERVER_STATIC_LICENSES.md](SERVER_STATIC_LICENSES.md).", "",
        "После сборки сверить этот документ можно командой `python3 qa/server_licenses.py --check` из корня репозитория.", "",
        "| Пакет | Версия | SPDX | Выбрано | Тексты |",
        "|---|---|---|---|---|",
        *rows, "",
    ]
    for text, info in sources.items():
        lines += [f'## Notice {info["n"]}', "", ", ".join(info["files"]), "", "```text", text, "```", ""]
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    options = parser.parse_args()
    expected = render()
    if options.check:
        if OUTPUT.read_text(encoding="utf-8") != expected:
            raise SystemExit("SERVER_LICENSES.md differs from the current Cargo dependency graph")
        print("Server dependency notices match the lockfile.")
    else:
        OUTPUT.write_text(expected, encoding="utf-8")


if __name__ == "__main__":
    main()
