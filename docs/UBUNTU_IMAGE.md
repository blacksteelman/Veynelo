# Происхождение образов Ubuntu 26.04 LTS для стенда

Для лаборатории получены два официальных облачных образа Canonical **Resolute Raccoon, amd64**. Оба файла имеют формат QCOW2 v3 и виртуальный размер диска 3 758 096 384 байта. Это отдельное окружение для QEMU. В состав устанавливаемого файла VEYNELO операционная система не входит.

## Срезы и целостность

Загрузка шла по HTTPS через [каталог Minimal](https://cloud-images.ubuntu.com/minimal/releases/resolute/release/) и [каталог Server](https://cloud-images.ubuntu.com/releases/26.04/release/). Содержание этих адресов меняется. Для воспроизведения ниже указаны датированные выпуски. У каждого выпуска `SHA256SUMS` и `SHA256SUMS.gpg` побайтно совпали с полученными через общий каталог.

| Вариант | Срез Canonical | Подпись списка SHA-256, UTC | Получено байт | Пакетов в манифесте диска |
|---|---|---|---:|---:|
| [Ubuntu Minimal](https://cloud-images.ubuntu.com/minimal/releases/resolute/release-20261215/) | 15 декабря 2026 | 15 декабря 2026 в 09:24:47 | 403 728 896 | 311 |
| [Ubuntu Server](https://cloud-images.ubuntu.com/releases/resolute/release-20261212/) | 12 декабря 2026 | 14 декабря 2026 в 16:45:16 | 846 237 696 | 674 |

| Файл | SHA-256 |
|---|---|
| [ubuntu-26.04-minimal-cloudimg-amd64.img](https://cloud-images.ubuntu.com/minimal/releases/resolute/release-20261215/ubuntu-26.04-minimal-cloudimg-amd64.img) | `6276f470cea9c21de7398fddc0bc4fece670cded8b054792a797e5f80586fd2b` |
| [ubuntu-26.04-minimal-cloudimg-amd64.manifest](https://cloud-images.ubuntu.com/minimal/releases/resolute/release-20261215/ubuntu-26.04-minimal-cloudimg-amd64.manifest) | `733c9f3a5643300bf4bd59a8f32f2336b0ecf3bc9c228d615489d511f6cfefc7` |
| [ubuntu-26.04-server-cloudimg-amd64.img](https://cloud-images.ubuntu.com/releases/resolute/release-20261212/ubuntu-26.04-server-cloudimg-amd64.img) | `3deac6366b7ab3a2f0c60e96292362ec707ea245c8a5d3cbdff02f5afaa6f1c0` |
| [ubuntu-26.04-server-cloudimg-amd64.manifest](https://cloud-images.ubuntu.com/releases/resolute/release-20261212/ubuntu-26.04-server-cloudimg-amd64.manifest) | `767f895cbf3fd2e476e5007b93910478af38e68cf08b11c62fef40b2c386d7bf` |

Для каждого из четырёх файлов локальный SHA-256 совпал с записью подписанного списка. Дополнительно получены архивы `-root.tar.xz` из тех же выпусков. Их отдельные манифесты содержат 293 и 623 записи соответственно и не включают пакет ядра `linux-image`. Для загрузки собственной ОС в виртуальной машине используются диски `.img`. См. [описание форматов Ubuntu](https://ubuntu.com/docs/public-images/public-images-reference/artifacts/).

## Состав системы

В обоих манифестах диска указаны следующие версии. Номер метапакета `python3` и номер собственно интерпретатора различаются.

| Пакет | Версия |
|---|---|
| `linux-image-7.0.0-48-generic` | `7.0.0-48.48` |
| `systemd` | `259.9-0ubuntu0.1` |
| `bash` | `5.3-2ubuntu1` |
| `coreutils-from-uutils` | `0.0.0~ubuntu25` |
| `openssl` | `3.5.5-1ubuntu3.8` |
| `python3` | `3.14.3-0ubuntu2` |
| `python3.14` | `3.14.4-1ubuntu0.2` |
| `libc6:amd64` | `2.43-2ubuntu2.8` |
| `cloud-init` | `26.2-0ubuntu1~26.04.3` |

Minimal включает `ubuntu-cloud-minimal`. Server включает `ubuntu-server`, `ubuntu-standard`, а также `ufw` и `lvm2`, которых нет в данном срезе Minimal. Оба содержат `sudo-rs` версии `0.2.13-0ubuntu1.3`. У пакета `sudo` версии различаются, `1.9.17p2-1ubuntu3.3` в Minimal и `1.9.17p2-1ubuntu3.2` в Server.

Манифест описывает исходный диск до первого запуска. На установленной Ubuntu 26.04 LTS набор пакетов и действующее ядро зависят от выбора при установке, провайдера и последующих обновлений. Наличие `ufw` само по себе не определяет его правила и состояние. Ни один из образов не воспроизводит конфигурацию конкретного сервера, включая права каталогов, параметры службы VEYNELO, обратный прокси и ключи канала.

## Как повторить проверку

Для обоих списков GnuPG подтвердил подпись ключом **UEC Image Automatic Signing Key**. Полный отпечаток `D2EB44626FDDC30B513D5BB71A5D6C4C7DB87C81` сверен с [инструкцией Ubuntu для облачных образов](https://ubuntu.com/docs/public-images/public-images-how-to/verify-image-checksum/). Этот отпечаток позволяет проверить ключ независимо от имени владельца, полученного с сервера ключей. Локальная база GnuPG не присваивала ключу личного доверия.

Пример для Bash выполняется в каталоге с двумя файлами `.img` и двумя `.manifest` из таблицы. Он загружает только открытый ключ, списки и подписи в одноразовый каталог. Сначала сверяется подпись и отпечаток, затем точное имя и содержимое каждого файла.

```bash
(
  set -euo pipefail
  work=$(mktemp -d)
  trap 'rm -rf -- "$work"' EXIT
  export GNUPGHOME="$work"
  key=D2EB44626FDDC30B513D5BB71A5D6C4C7DB87C81
  curl -fsSL --retry 3 --proto '=https' "https://keyserver.ubuntu.com/pks/lookup?op=get&search=0x$key" |
    gpg --batch --import
  for variant in minimal server; do
    case "$variant" in
      minimal) url=https://cloud-images.ubuntu.com/minimal/releases/resolute/release-20261215 ;;
      server)  url=https://cloud-images.ubuntu.com/releases/resolute/release-20261212 ;;
    esac
    list="$work/$variant"
    curl -fsSL --retry 3 --proto '=https' "$url/SHA256SUMS" -o "$list"
    curl -fsSL --retry 3 --proto '=https' "$url/SHA256SUMS.gpg" -o "$list.gpg"
    gpg --batch --no-auto-key-retrieve --status-fd 1 --verify "$list.gpg" "$list" > "$list.status"
    grep -Fq "[GNUPG:] VALIDSIG $key " "$list.status"
    for ext in img manifest; do
      file="ubuntu-26.04-$variant-cloudimg-amd64.$ext"
      awk -v target="*$file" '$2 == target {print $0; n++} END {exit n != 1}' "$list" |
        sha256sum -c -
    done
  done
)
```

## Лицензии

У пакетов Ubuntu собственные лицензии. Для проверки версии в гостевой ОС используют `dpkg-query -W systemd openssl`, затем читают `/usr/share/doc/<пакет>/copyright` и упомянутые там тексты из `/usr/share/common-licenses/`. При отсутствии документа на минимальном диске можно сверить запись из точного исходного пакета в архиве Ubuntu. В [правилах systemd 259.9-0ubuntu0.1](https://changelogs.ubuntu.com/changelogs/pool/main/s/systemd/systemd_259.9-0ubuntu0.1/copyright) для основной части указано LGPL-2.1+, в [правилах OpenSSL 3.5.5-1ubuntu3.8](https://changelogs.ubuntu.com/changelogs/pool/main/o/openssl/openssl_3.5.5-1ubuntu3.8/copyright) — Apache-2.0. Оба документа отдельно перечисляют файлы с другими условиями. Перед распространением образов нужно также проверить [политику Canonical о правах на Ubuntu](https://canonical.com/legal/intellectual-property-policy). Здесь проверены указанные примеры. Полный лицензионный аудит всех пакетов дистрибутива не выполнялся.
