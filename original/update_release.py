import argparse
import base64
import contextlib
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import signal
import stat
import subprocess
import tarfile
import tempfile
import time
from urllib.parse import urlsplit
import urllib.request
import zipfile


UNIT = "veynelo17.service"
DEFAULT_KEY = Path("/etc/veynelo/update-signing.pk8")
TRUSTED_PUBLIC = Path("/etc/veynelo/update-public-key.txt")
BACKUP_DIR = Path("/var/backups")
WINDOWS_STAGE_DIR = Path("/var/cache/veynelo17/windows-review")
HTTP = urllib.request.build_opener(urllib.request.ProxyHandler({}))
WINDOWS_PAYLOAD = ("VEYNELO.exe", "Voxora.ProcessAudio.exe", "WebView2Loader.dll")
WINDOWS_CHECKS = ("authenticode", "defender", "cleanInstall", "upgrade", "preservedProfile",
                  "rollback", "compatibility")
NATIVE_CHECKS = ("defender", "authenticode", "upgrade", "preservedProfile", "rollback", "compatibility")
# Set only by the authenticated, owner-approved single-file dispatcher. Never
# select the older channel's trust policy from an unauthenticated report alone.
OWNER_APPROVED_DIGEST = None


def run(*args, **options):
    return subprocess.run(args, check=True, **options)


def output(*args):
    return run(*args, stdout=subprocess.PIPE).stdout.decode().strip()


def service(property_name):
    return output("systemctl", "show", UNIT, "-p", property_name, "--value")


def request(origin, path, limit):
    with HTTP.open(origin + path, timeout=3) as response:
        return response.read(limit)


def readiness(origin):
    info = json.loads(request(origin, "/api/ready", 8192))
    if not info["ready"]:
        raise RuntimeError("Сервер ещё не готов")
    return info["version"]


def wait_ready(origin, expected):
    for _ in range(25):
        try:
            if readiness(origin) == expected and service("ActiveState") == "active":
                return
        except (OSError, ValueError, RuntimeError):
            pass
        time.sleep(1)
    raise RuntimeError(f"Сервер {expected} не подтвердил готовность")


def version(text):
    if not re.fullmatch(r"(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)", text):
        raise RuntimeError(f"Неизвестная версия сервера или клиента: {text}")
    return tuple(map(int, text.split(".")))


def pe_file_version(data):
    sig = b"\xbd\x04\xef\xfe"
    for idx in range(0, len(data) - 52, 4):
        if data[idx:idx + 4] != sig:
            continue
        if int.from_bytes(data[idx + 4:idx + 8], "little") != 0x00010000:
            continue
        fms = int.from_bytes(data[idx + 8:idx + 12], "little")
        fls = int.from_bytes(data[idx + 12:idx + 16], "little")
        pms = int.from_bytes(data[idx + 16:idx + 20], "little")
        pls = int.from_bytes(data[idx + 20:idx + 24], "little")
        if fms == pms and fls == pls:
            return (fms >> 16, fms & 0xFFFF, fls >> 16)
    return None


def check_windows_binary_version(client_path, release):
    data = client_path.read_bytes()
    if not data.startswith(b"MZ"):
        raise RuntimeError("Windows/VEYNELO.exe не является PE-файлом")
    found = pe_file_version(data)
    if found is None:
        raise RuntimeError("У Windows/VEYNELO.exe отсутствует ресурс версии")
    if found != version(release):
        raise RuntimeError(f"Версия Windows/VEYNELO.exe ({found[0]}.{found[1]}.{found[2]}) не совпадает с {release}")


def unique_json_object(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("Повторяющиеся поля в JSON")
    return obj


def check_native_authenticode_structure(data):
    """Check the PE32+ certificate table. Signer trust is verified on Windows."""
    def fail():
        raise RuntimeError("У VEYNELO.exe отсутствует или повреждена таблица подписи Authenticode")

    def u16(pos):
        return int.from_bytes(data[pos:pos + 2], "little")

    def u32(pos):
        return int.from_bytes(data[pos:pos + 4], "little")

    pe = u32(60)
    optional = pe + 24
    if (not data.startswith(b"MZ") or pe < 64 or data[pe:pe + 6] != b"PE\0\0\x64\x86"
            or u16(optional) != 0x20B or not 1 <= u16(pe + 6) <= 96):
        fail()
    headers = u32(optional + 60)
    directories = u32(optional + 108)
    section_table = optional + u16(pe + 20)
    if (directories < 5 or optional + 112 + 8 * directories > section_table
            or section_table + 40 * u16(pe + 6) > headers):
        fail()
    # Unlike the other data directories, this entry uses a file offset.
    offset, size = u32(optional + 144), u32(optional + 148)
    if offset < headers or offset % 8 or size < 16 or size % 8 or offset + size != len(data):
        fail()
    for index in range(u16(pe + 6)):
        section = section_table + 40 * index
        if u32(section + 16) + u32(section + 20) > offset:
            fail()
    while offset < len(data):
        length = u32(offset)
        end = offset + length
        if (length < 24 or end > len(data) or u16(offset + 4) != 0x0200
                or u16(offset + 6) != 2 or data[offset + 8] != 0x30):
            fail()
        # ContentInfo must contain PKCS#7 signedData, allowing WIN_CERTIFICATE padding.
        size_byte = data[offset + 9]
        count = (size_byte & 0x7F) if size_byte >= 0x80 else 0
        if size_byte == 0x80 or count > 4:
            fail()
        body = offset + 10 + count
        der_size = int.from_bytes(data[offset + 10:body], "big") if count else size_byte
        padded = (end + 7) & ~7
        if (der_size < 13 or body + der_size > end or padded - (body + der_size) > 7
                or any(data[body + der_size:padded])
                or not data.startswith(bytes.fromhex("06092a864886f70d010702a0"), body)):
            fail()
        offset = padded


def verify_existing_channel_report(report, release, previous_version, data):
    # The original v17 channel authenticates updates by a pinned Ed25519 key.
    # Only allow a transition from an exact, reviewed pre-Authenticode client.
    # The old and new EXEs are separately verified against signed manifests.
    expected_checks = {name: "PASS" for name in NATIVE_CHECKS if name != "authenticode"}
    expected_checks["authenticode"] = "NotSigned"
    previous = report.get("previousClients") if isinstance(report, dict) else None
    digest = hashlib.sha256(data).hexdigest()
    if (not isinstance(previous, dict) or previous_version not in previous
            or not all(isinstance(v, str) and re.fullmatch(r"[0-9a-f]{64}", v) and
                       version(k)[0] == 17 and version(k) < version(release) for k, v in previous.items())
            or report != {"version": release, "previousClients": previous, "clientSha256": digest,
                          "checks": expected_checks, "trust": "existing-v17-ed25519"}):
        raise RuntimeError("Для этого канала не подтверждён переход с действующей версии v17")
    require_pre_authenticode(data)
    return digest


def require_pre_authenticode(data):
    pe = int.from_bytes(data[60:64], "little")
    opt = pe + 24
    if (not data.startswith(b"MZ") or pe < 64 or opt + 152 > len(data)
            or data[pe:pe + 6] != b"PE\0\0\x64\x86" or data[opt:opt+2] != b"\x0b\x02"
            or int.from_bytes(data[opt + 108:opt + 112], "little") < 5
            or data[opt + 144:opt + 152] != bytes(8)):
        raise RuntimeError("Нельзя менять политику подписанного Windows-клиента или повреждённого PE")


def verify_native_review(bundle, release, previous_version):
    """Match an authenticated Windows QA report to the exact v17 OTA payload."""
    if (not isinstance(previous_version, str) or version(previous_version)[0] != 17
            or version(release)[0] != 17 or version(previous_version) >= version(release)):
        raise RuntimeError("Для автообновления нужен переход с предыдущей версии клиента v17")
    checks = bundle / "NativeReview.json"
    client = bundle / "Windows/VEYNELO.exe"
    if client.parent.is_symlink():
        raise RuntimeError("Недопустимая ссылка на каталог Windows")
    for path in (checks, client):
        if path.is_symlink() or not path.is_file() or path.stat().st_nlink != 1:
            raise RuntimeError(f"Нужен обычный файл без ссылок: {path.name}")
    if checks.stat().st_size > 16384:
        raise RuntimeError("Слишком большой файл NativeReview.json")
    try:
        report = json.loads(checks.read_text(encoding="utf-8-sig"), object_pairs_hook=unique_json_object)
    except (ValueError, RecursionError) as exc:
        raise RuntimeError("Повреждён отчёт NativeReview.json") from exc
    if client.stat().st_size > 64 * 1024 * 1024:
        raise RuntimeError("Размер VEYNELO.exe превышает ограничение канала v17")
    data = client.read_bytes()
    pe = int.from_bytes(data[60:64], "little")
    if (not data.startswith(b"MZ") or data[pe:pe + 6] != b"PE\0\0\x64\x86"
            or pe_file_version(data) != version(release)):
        raise RuntimeError("В пакете нужен VEYNELO.exe для Windows x64 именно этой версии")
    if OWNER_APPROVED_DIGEST is not None and re.fullmatch("[a-f0-9]{64}", OWNER_APPROVED_DIGEST):
        return verify_existing_channel_report(report, release, previous_version, data)
    check_native_authenticode_structure(data)
    digest = hashlib.sha256(data).hexdigest()
    if report != {"version": release, "previousVersion": previous_version, "clientSha256": digest,
                  "checks": {name: "PASS" for name in NATIVE_CHECKS}}:
        raise RuntimeError("NativeReview.json не подтверждает все проверки клиента и переход с действующей версии")
    return digest


def local_paths():
    pid = int(service("MainPID"))
    if not pid or service("ActiveState") != "active":
        raise RuntimeError(f"Сначала запусти действующую службу {UNIT}")
    proc = Path("/proc") / str(pid)
    binary = (proc / "exe").resolve(strict=True)
    cwd = (proc / "cwd").resolve(strict=True)
    if binary != cwd / "veynelo-server":
        raise RuntimeError(f"Нестандартный путь к серверу: {binary}")
    raw = (proc / "environ").read_bytes()
    env = {os.fsdecode(key): os.fsdecode(value) for entry in raw.split(b"\0")
           if b"=" in entry for key, value in [entry.split(b"=", 1)]}

    def directory(value, fallback):
        path = cwd / (value or fallback)
        if path.resolve() != path:
            raise RuntimeError(f"Нужен прямой путь к каталогу: {path}")
        return path

    public = directory(env.get("PUBLIC_DIR"), "public")
    data = directory(env.get("DATA_DIR"), "data")
    updates = directory(env.get("VEYNELO_UPDATES_DIR") or env.get("VOXORA_UPDATES_DIR"), "updates")
    if not (public / "index.html").is_file() or not data.is_dir():
        raise RuntimeError("Не удалось найти действующий веб-интерфейс и каталог данных")
    port_text = env.get("PORT", "8787")
    if not port_text.isascii() or not port_text.isdecimal() or not 1 <= int(port_text) <= 65535:
        raise RuntimeError("Не удалось определить порт действующей службы")
    host = env.get("HOST") or "127.0.0.1"
    host = {"0.0.0.0": "127.0.0.1", "[::]": "[::1]"}.get(host, host)
    if not re.fullmatch(r"(?:[\w.\-]+|\[[a-fA-F0-9:]+\])", host):
        raise RuntimeError(f"Не удалось определить адрес проверки для HOST={host}")
    return binary, public, data, updates, f"http://{host}:{port_text}"


def ensure_managed(path, *, within=None):
    if within is not None and (not path.is_relative_to(within) or path.resolve(strict=True) != path):
        raise RuntimeError(f"Путь выходит за границы проверенного пакета: {path}")
    for parent in (path, *path.parents):
        if not parent.exists() and not parent.is_symlink():
            continue
        meta = parent.lstat()
        if meta.st_uid or meta.st_mode & 0o022 or stat.S_ISLNK(meta.st_mode):
            raise RuntimeError(f"Файл или каталог обновления должен принадлежать root: {parent}")
        if parent == within:
            break  # Root's private extraction directory may be under sticky /var/tmp.


def build_server(bundle, publish_windows=True):
    # Install only the binaries covered by the approved package signature.
    # A damaged release must not install a compiler or download substitutes.
    server = bundle / "Linux/veynelo-server"
    publisher = bundle / "Linux/publish_update_linux" if publish_windows else None
    for binary in (server, publisher):
        if binary is not None and (not binary.is_file() or not binary.stat().st_size):
            raise RuntimeError(f"В пакете нет готового Linux x64 файла {binary.name}")
    return server, publisher


# Exact contents of public/modern in the shipped 17.0.39 archive. Never
# infer ownership from a directory name, a glob or the live server's manifest.
RETIRED_17_0_39 = {
    "app-update.js": (16687, "b5885c6dcc102cec02492c484cdc4d61f3d2f31c32a8d48637519a071e6c0ea5"),
    "app.js": (507962, "f6222cd06ba9a5f2a9349175be15136d73fd52d7710c686c77f2f9edb3be43ed"),
    "appearance-studio.js": (33995, "cbb23a74c06f1ef509117647a2998a0555350dc6b6464488c210e5dd85c729e5"),
    "audio-devices.js": (48, "67a812a01383b3a10e1dc6f0b2a7b9d736ba24cf6232e813da8bae12292953ba"),
    "avatar-crop.js": (9830, "415127fcf5f671864992f7d507259d5b9698908f333ce0ab5d717b3ca26086d0"),
    "avatar-still.js": (74, "001394666bb96d08252b2e5baa97ace0f1ef9d2cde7ec0aee9ddead56712ccad"),
    "avatar-storage.js": (1028, "20711ee72dd96af80e7b211ec884402f1dc896fac17c251df9eff5fb4678c902"),
    "avatar-visuals.js": (1738, "3aa47b8b9321d6cb4b5d3bdb23321be785fd049f805ae1b3fecd2ce5abd77f03"),
    "base.css": (278452, "9082d1bce87399a7087f7368ba515a8b8b0e327e8baf3055fed4d6535e687b1e"),
    "brand.js": (7979, "f68942c9aa4c945f594363b77813a3a080b30065a6efcad80519aefd1858f0fa"),
    "channels.js": (67143, "e7ed2a0f3a991a5b7e083dde262a7ee999a0b6a210afe52ab2947ba67208727f"),
    "chat-extras.js": (8827, "f0aa96e52af824df8c108f4e2be5f92bc5805376f8c837add522c9007aeb6b33"),
    "chat-files.js": (14558, "330d8e6a8ab8d685c933fee37ac877af6c41117229f597d3486e957f8661d92e"),
    "chat-links.js": (3759, "6ebdd5b67887c4e67547ea4afef619b9e49e8b225860a1fba9387293649c4783"),
    "chat-media.js": (3053, "cb2c8eb77c0f6523cce7350ca8a7e5eb74fc757714f12e1943c1a474c9b7a31e"),
    "chat-polls.js": (4564, "13b389caebe3bec824eb52d0b53d24900a2066882d4276a7a94bb7e92ef7a440"),
    "chat-rich.js": (6990, "851d6137d5facb650bf4a40746829b34353070ff8237b5365377e992487f6c1d"),
    "chat-roulette.js": (8039, "9570884614b6c059ebb17f4f1aedf340d7c8270ae14f4de8d8784010d9464478"),
    "click-guard.js": (3457, "fecb22de3bbb4998c5bd20bac0fa3449b7e6fa6146dd6a6fb93f58f1feeebc12"),
    "collaboration.js": (155298, "788941adf992ca5d55091a2c92a064f009b6450434d4fee1117d591476ce9ebe"),
    "conversation.js": (47, "53220f9bfe7f1f5669948557c0315ca33ed53ae4cebb7c9f399a8e4f85d5c96c"),
    "design.js": (11637, "3560be0355d3d61005b550bdbd70a60c87341455b332db77906b81e677677ee9"),
    "emoji-picker.js": (6697, "2195d6bc7bd4927e540ce0e979c78c0892f526df5fd30f36ae98f2e87c0d9ec7"),
    "enter-send.js": (680, "63417f1f4c9ead59a1903bcccb86efed93b13ba5f9dc1af9503491c7c597006e"),
    "entry-motion.js": (2733, "d35eab3556c1723e975e914b7c4ea2ba08899e13a968eb9e456f33cb8fec2eb6"),
    "features.css": (59246, "7342208cc4904b87e37cca922b798ea3af3992575448157cfcbbae33f9b21179"),
    "first-steps.js": (6144, "89aa2690a32f6a2078939c0a53e2121af67fe5ca5617f7f184fd5360bca49bf9"),
    "frame-drag.js": (2705, "5c9c6f2a95dc32fa14b4636f7196973a66c7b9fe87e8eb6d5865f54811500bc5"),
    "frame-pace.js": (5901, "0765aec4c930b183b8a4aaa03b76122820b2f231cf58e61393c83809572c2dc5"),
    "friends.js": (42369, "658857aa782731d880041a333b06da47dadf99885c0e4ec4f92737b46e569b09"),
    "glass.css": (13088, "a5f7b81fe06c0eb39573bee2e76acb5335eaa22154976406e72fcfc4826bf3ac"),
    "home15.js": (31691, "028a348411b7758ec4d941f5fd7ed159b915480543e1f479f2d67c626c7664ef"),
    "ice-config.js": (35, "7b6b24ab0249548f01ab35d13822a375e628929f5a34330e1e47201ed7218eed"),
    "join-attempt.js": (37, "b6a38b76405d0ae7d6877432d119297683e2557dca1888cd72dc08a4afe3498a"),
    "keymap.js": (11775, "b287c42c2f810dd18f958af098ec647e71a3f342d9fe72ef06b59064cf94cf84"),
    "link-bar.js": (2722, "64b607289f1afee6bbd84fb3d4f30e56de9d308230b9452ab27386cd32dff080"),
    "lobby-keys.js": (1981, "c0bb793dbfdea397ee5a482081f030973431e321d0f43a71ff7ecdb1d1e11672"),
    "lobby-preview.js": (6155, "ba6b7de27a5c2d4416f9c79000484b48c3b66e9075cd91c9160ab95a93785cda"),
    "mic-comparison.js": (8014, "b16a55ab97960f7aeabcd55f1ce52eb2deec939a1f8d6f2250aa24dc0f56815f"),
    "mobile-call.js": (36, "36b65a984b713a5251e0ebdf0d52ea0493a31eecab1af8a1c242fffb6ad725f0"),
    "motion.css": (26154, "375f3cdeba7181ae333d18e70d573d86081c6d4d30b0e852d39d66c559f1bd27"),
    "motion.js": (5469, "64c6157f4035b9338e95f666b07b802567be7e5388fa701a1985ddf28dfc3474"),
    "nav-width.js": (2806, "4d631cbfd19ec66995cdfc00b41b553c4fe4856384e002262c562bb6be498294"),
    "noise-gate.js": (1925, "6995503ec988105de3bed9dd8e5f87df8a232925bc9192d227f6f696d420bf57"),
    "noise-processing.js": (5196, "64b558ea63dc614cc20484e58337e19ae6ee5c85cd82837e9a7c430fce121540"),
    "notify-center.js": (38, "50144d832538806f8653a91f908b3e86fe681115aa434ebb27c09a3387f8911c"),
    "olive-sounds.js": (3297, "eca9c2f005b4742d269501b46effce323c8696e6fc951d2dbcbbfc043446dd2b"),
    "olive-wall.js": (3918, "f88c035f410225c22f90d30eaf14781a9ca4d8fb72b55c09ec389ef037d8c0d5"),
    "olive-world.js": (30623, "ad8d366d9e423fac6524edc2c040789fb3dc2416614ae2356cd92c796418893f"),
    "open-in-app.js": (36, "0c58015735c778844397fde7e0fe4dc2d23f36c2a4546f1d1c66c61ca2e1dc13"),
    "own-sounds.js": (3637, "47cb31da318523b286445fadc55da6ff89e6871b9efe37f9051867a8a6e5d444"),
    "owner15.js": (17915, "99e973ab8d0cd126e5b78df34204a08bba34c4c81f2ce2bd77595fa7f4885b2f"),
    "plain-error.js": (2652, "14519df6d482a4a4240115deb74fdc555849c6f40b852fb433cbef67b34cb731"),
    "presence-model.js": (1100, "104ffd1895e16539b869f20e23f092ee69054b5dfd04446ec4c9ae9bf082e504"),
    "process-audio-worklet.js": (1135, "31be5f598568452536a4cc678b70322c55be6c4d5b6769b87bdacd67c6ffd7d2"),
    "process-audio.js": (38, "d15bdc9f44882df1c7627e0a27330733a86892d6bd3cde05f1b0bddadf1aa0ef"),
    "push15.js": (30, "bc7a247e80f8fdfb63741904d084ad1dd2544832475e9d3b0873c8b63352c2b9"),
    "quiet-hours.js": (950, "ed620d3f848a004317ea44a5a6e82dce06fb992ede6b7c67480ce6cfe441829d"),
    "room-drafts.js": (1136, "c31b53e53da1dc568253db1c15979b8cf9ec2f298bdade7965d10e168638528c"),
    "room-events-line.js": (3017, "3eb5f50a600db6f7af6b6c90fcf52cbe5d5b9a3dac8956ae16d2bab307ba59b7"),
    "room-social.js": (4024, "bac4dc4c7645c8cfc76252d4cbddb69926ee25daee8ea9844a08fe613618066c"),
    "room-views.js": (993, "ce4af470b7c483827739399a2320815b8ac1aee269cc67385cbbb023f41df034"),
    "room15.js": (59549, "740e7ae364196f06095a095ed0828e5a17914ca98d3dc13304b847ee07bc31ef"),
    "schedule.js": (12494, "3e81c11c61a0bee0b3043e467f7b956539314d14f28d1ef2910311dc375fc0c3"),
    "screen-presentation.js": (3249, "db30105534788b44b0c063bd104bd0a7733d2d6613a1f2838700626a21ed3839"),
    "server-presence.js": (7937, "fd7c2d820397e15e79451d32e11b2e3ef1196ff1c3068fe517a70b5a4f895171"),
    "settings-extra.js": (40679, "b80d9c9681d8b8832585a169979acd9c86382c9c92bdd6449e39d666e76a854c"),
    "sound-trim.js": (1758, "6ae17490fee7b8351ea90215734074d83e3d6587dcc151ce231cf1751e7e92fa"),
    "stable-markup.js": (3154, "3fb67c71de04e30aecc5b30af9265642aca71a0861fdc57ef0d353759e6b5a96"),
    "system.css": (160075, "27211c86b524cab938381efc87e530eacd8d995a2919126f556ec575dfaef512"),
    "theme-sounds.js": (15692, "ef0c553de597664da3de93ad396b73ca4aeed161fa8248470011077d83429c80"),
    "themes.css": (38611, "7359fbbccd470ff5d111560c27da09594194d19eb95e773f2c7ee244781792f0"),
    "touch-gestures.js": (2708, "6c3dbf70923f876566deebc7ae9de047c13ebc8e3023a1012c1937d76014ac42"),
    "ui-hints.js": (6996, "59a904935cd43e0aa191ee6528944db2da1131d14f66161bb09c7c40c8d0d622"),
    "ui-motion.js": (4225, "3ffdccebd3ec938839a060149a101dd2512763b04ef113b9cb898afd5bd7fc61"),
    "ui-sounds.js": (120, "e5f846ff06dcc3c27c1c414b1ac10dfd599a6ea1b9764f5a9e48035cf2cd1471"),
    "ui.css": (90993, "313df4870ff18c7e1b6add453a01380de15f6867e7e5d8a409d6765c802580c1"),
    "v15.css": (215849, "4aba9228c3b9a86b78590d653db8ca6a87f9e3651f978c386ad30072ae4e27f2"),
    "vendor/icons/lucide.js": (16034, "d663a80e71349385e89d57cd180db1ab7ad426f57e008f94fa542956b6bc11f0"),
    "vendor/noise/dist/index.js": (2919, "ec0be4cfb05f5644b7e2eb7c755e34efeee879b0b47c70d61810b74ccfa889e1"),
    "vendor/noise/dist/rnnoise/workletProcessor.js": (64594, "a038786c22b7656f808d75f6241a073d5e595b6545d66b4d1f583d26c33ce7e7"),
    "veynelo-refine.css": (6289, "f4ba9f984e9c84a6baf83b71f0ea580609466befb17df6625741fda62c6330bf"),
    "voice-activity.js": (1535, "7b00d36f264f3577d700b88acb93650863a312f8c2de953bf1ea057bee2478f2"),
    "voice-meter.js": (2849, "b4753cab4bf19e74c30166b766903b9ecee7daee256f8331fc6d23010caa17a6"),
    "voice-playback.js": (39, "7542eac0ea296c9259bdde36c8c8ff6346ac799efd0490b3d5f832bd8d0dbd7e"),
    "voice-tune.js": (8927, "05ca8c70eb369dd20ec2eb2df77fe7d7a7396672cf8d7b1941dfe2788d456d13"),
    "voice-visual.js": (1255, "0debaf16f1eb6b2ba4e6b748bf519cb6d6d1250769a460ee7d15855915253def"),
    "watch-together.js": (8493, "32c780d9246e703529857da03e92bbd38e32398f766d9cc0cf191357e9dba001"),
    "whats-new.js": (27538, "cbeeee66e7bda99a7f9d9450834d903a6986c5b56c755003d9a8ff5f45d70f60"),
    "workspace-layout.js": (4225, "e02f9d52db4af01b02a2f0075176486173171dcbb9fc8197aabb87196b3f18e9"),
}


# Byte-identical in the classic public/ trees of 17.0.39 and 17.0.40.
RETIRED_CLASSIC_GAMES = {
    "mini-game.js": (8149, "ca829706f710daeee33977e38211031a8803d70ec02a91ef54aa9127904c1590"),
    "pong.js": (22062, "c9323c131fe115878c5899959dd3375c75005f20aafe6981cdd3f5664ac2b025"),
}


def retired_layout_files(public, data, updates):
    """Use the same selection for backup sizing and the reversible removal journal."""
    yield from _retired_files(public, RETIRED_CLASSIC_GAMES, data, updates)
    yield from _retired_files(public / "modern", RETIRED_17_0_39, data, updates)


def _retired_files(root, manifest, data, updates):
    """Select only unmodified, singly linked files from the old distribution."""
    if root.is_symlink() or not root.is_dir():
        return
    for name, (size, expected) in manifest.items():
        path = root / name
        if path.is_relative_to(data) or path.is_relative_to(updates):
            continue
        # Do not follow symlinks or take ownership of local overrides. Only
        # managed files can be replaced and rolled back with the same owner.
        try:
            meta = path.lstat()
            if not stat.S_ISREG(meta.st_mode) or meta.st_nlink != 1 or meta.st_size != size:
                continue
            if path.resolve(strict=True) != path:
                continue
            ensure_managed(path)
            digest = hashlib.sha256(path.read_bytes()).hexdigest()
        except (OSError, RuntimeError):
            continue
        if digest == expected:
            yield path


def release_web_assets(web_root, release):
    return {
        route: (web_root / filename).read_bytes()
        for route, filename in (
            ("/", "index.html"),
            ("/sw.js", "sw.js"),
            ("/assets-v17.json", "assets-v17.json"),
            ("/settings-transfer.js", "settings-transfer.js"),
            ("/notify-center.js", "notify-center.js"),
            ("/ice-config.js", "ice-config.js"),
            ("/mobile-call.js", "mobile-call.js"),
            ("/process-audio.js", "process-audio.js"),
            ("/process-audio-worklet.js", "process-audio-worklet.js"),
            ("/voice-playback.js", "voice-playback.js"),
            ("/download", "download.html"),
            ("/download-page.js", "download-page.js"),
            ("/open-in-app.js", "open-in-app.js"),
            ("/music.js", "music.js"),
            ("/music-card.js", "music-card.js"),
            ("/profile-music.js", "profile-music.js"),
            ("/music-relay.html", "music-relay.html"),
            ("/music-relay.js", "music-relay.js"),
            ("/download-page.css", "download-page.css"),
            ("/support", "support.html"),
            ("/support-report.js", "support-report.js"),
            ("/support-report.css", "support-report.css"),
            ("/welcome", "welcome.html"),
            ("/welcome.css", "welcome.css"),
            ("/site.css", "site.css"),
            ("/features", "features.html"),
            ("/beta", "beta.html"),
            ("/changelog", "changelog.html"),
            ("/faq", "faq.html"),
            ("/about", "about.html"),
            ("/privacy", "privacy.html"),
            ("/terms", "terms.html"),
            ("/robots.txt", "robots.txt"),
            ("/sitemap.xml", "sitemap.xml"),
            ("/room-preview.webp", "room-preview.webp"),
            (f"/layout.js?v={release}", "layout.js"),
            (f"/app.js?v={release}", "app.js"),
            ("/app-update.js", "app-update.js"),
            ("/owner15.js", "owner15.js"),
            (f"/owner.css?v={release}", "owner.css"),
            (f"/call-health.js?v={release}", "call-health.js"),
            (f"/channels.js?v={release}", "channels.js"),
            (f"/conversation.js?v={release}", "conversation.js"),
            (f"/noise-processing.js?v={release}", "noise-processing.js"),
            ("/live-field.js", "live-field.js"),
            ("/room-social.js", "room-social.js"),
            ("/workspace-layout.js", "workspace-layout.js"),
            ("/presence-model.js", "presence-model.js"),
            ("/voice-activity.js", "voice-activity.js"),
            ("/voice-tune.js", "voice-tune.js"),
            ("/voice-meter.js", "voice-meter.js"),
            ("/voice-visual.js", "voice-visual.js"),
            ("/avatar-crop.js", "avatar-crop.js"),
            ("/friends.js", "friends.js"),
            ("/appearance-studio.js", "appearance-studio.js"),
            (f"/audio-devices.js?v={release}", "audio-devices.js"),
            (f"/ui.css?v={release}", "ui.css"),
            (f"/collaboration.js?v={release}", "collaboration.js"),
            ("/join-attempt.js", "join-attempt.js"),
            (f"/room-session.js?v={release}", "room-session.js"),
            (f"/voice-rail.js?v={release}", "voice-rail.js"),
            (f"/system.css?v={release}", "system.css"),
            (f"/workspace-ui.css?v={release}", "workspace-ui.css"),
            (f"/veynelo-ds.css?v={release}", "veynelo-ds.css"),
        )
    }


def verify_web_assets(origin, web_files):
    for route, contents in web_files.items():
        if request(origin, route, len(contents) + 1) != contents:
            raise RuntimeError(f"Веб-интерфейс отдаёт другой файл по адресу {route}")


def install_file(source, destination, mode, gid=None):
    with tempfile.NamedTemporaryFile(dir=destination.parent, delete=False) as temporary:
        temporary_path = Path(temporary.name)
        try:
            with source.open("rb") as contents:
                shutil.copyfileobj(contents, temporary)
            temporary.flush()
            if gid is not None and os.name == "posix":
                os.fchown(temporary.fileno(), -1, gid)
            os.fchmod(temporary.fileno(), mode)
            os.fsync(temporary.fileno())
            temporary.close()
            os.replace(temporary_path, destination)
        finally:
            temporary_path.unlink(missing_ok=True)


class Changes:
    def __init__(self, backup):
        self.backup = backup
        self.files = []

    def remember(self, destination):
        old = None
        if destination.exists():
            if not destination.is_file():
                raise RuntimeError(f"Ожидался обычный файл: {destination}")
            old = self.backup / str(len(self.files))
            shutil.copy2(destination, old)
            if os.name == "posix":
                os.chown(old, -1, destination.stat().st_gid)
                with old.open("rb") as saved:
                    os.fsync(saved.fileno())
        record = {"destination": str(destination), "backupFile": old.name if old else None}
        with (self.backup / "files.jsonl").open("a", encoding="utf-8") as journal:
            journal.write(json.dumps(record) + "\n")
            journal.flush()
            os.fsync(journal.fileno())
        self.files.append((destination, old))

    def replace(self, source, destination, mode):
        ensure_managed(destination)
        for parent in reversed(destination.parents):
            if not parent.exists():
                parent.mkdir(mode=0o755)
                parent.chmod(0o755)
        self.remember(destination)
        existing = destination.stat() if destination.exists() else None
        if existing is not None:
            mode &= stat.S_IMODE(existing.st_mode)
        install_file(source, destination, mode, existing.st_gid if existing else None)

    def remove(self, destination):
        ensure_managed(destination)
        if destination.exists():
            self.remember(destination)
            destination.unlink()

    def restore(self):
        failures = []
        for destination, old in reversed(self.files):
            try:
                if old is None:
                    destination.unlink(missing_ok=True)
                else:
                    meta = old.stat()
                    install_file(old, destination, stat.S_IMODE(meta.st_mode), meta.st_gid)
            except OSError as error:
                failures.append(f"{destination}: {error}")
        if failures:
            raise RuntimeError("Не удалось восстановить файлы:\n" + "\n".join(failures))


def find_nsis():
    compiler = shutil.which("makensis")
    if compiler is None:
        raise RuntimeError("Для выпуска Windows нужен компилятор NSIS (makensis).")
    return compiler


def make_windows_setup(bundle, release, public_key):
    name = f"Voxora-Setup-{release}-x64.exe"
    setup = bundle / name
    key_file = bundle / "update-public-key.txt"
    key_file.write_text(public_key + "\n", encoding="ascii")
    flag = "/" if os.name == "nt" else "-"
    windows = bundle / "Windows"
    run(
        find_nsis(), flag + "V2",
        flag + f"DRELEASE_VERSION={release}",
        flag + f"DSETUP_FILE={setup.resolve()}",
        flag + f"DINSTALL_HELPER_FILE={(windows / 'InstallClient.exe').resolve()}",
        flag + f"DCLIENT_FILE={(windows / 'VEYNELO.exe').resolve()}",
        flag + f"DAUDIO_HELPER_FILE={(windows / 'Voxora.ProcessAudio.exe').resolve()}",
        flag + f"DWEBVIEW_LOADER_FILE={(windows / 'WebView2Loader.dll').resolve()}",
        flag + f"DUPDATE_KEY_FILE={key_file.resolve()}",
        flag + f"DAPP_ICON={(bundle / 'public/icon.ico').resolve()}",
        (bundle / "Source/WindowsSetup.nsi").resolve(),
    )
    return windows_setup_metadata(bundle, release, setup)


def windows_setup_metadata(bundle, release, setup):
    payload = setup.read_bytes()
    manifest = {
        "version": release,
        "releaseDate": datetime.now(timezone.utc).date().isoformat(),
        "file": setup.name,
        "size": len(payload),
        "sha512": base64.b64encode(hashlib.sha512(payload).digest()).decode("ascii"),
        "notes": "Переход на VEYNELO 17 с переносом профиля и ключом автообновления.",
    }
    latest = bundle / "legacy-latest.json"
    latest.write_text(json.dumps(manifest, ensure_ascii=False) + "\n", encoding="utf-8")
    return setup, latest, manifest


def windows_review_receipt(windows, release, public_key, setup):
    files = (*WINDOWS_PAYLOAD, "InstallClient.exe")
    return {
        "version": release,
        "publicKey": public_key,
        "inputs": {name: hashlib.sha256((windows / name).read_bytes()).hexdigest() for name in files},
        "installerSha256": hashlib.sha256(setup.read_bytes()).hexdigest(),
    }


def check_windows_installer_inputs(windows):
    helper = (windows / "InstallClient.exe").read_bytes().lower()
    for filename in WINDOWS_PAYLOAD:
        digest = hashlib.sha256((windows / filename).read_bytes()).hexdigest()
        if digest.encode("utf-16-le") not in helper:
            raise RuntimeError(f"InstallClient.exe собран для другого {filename}. Пересобери установщик с файлами этого выпуска.")


def channel_public_key(publisher, key, latest, manifest):
    if not key.is_file():
        raise RuntimeError("Нужен существующий ключ подписи канала")
    ensure_managed(TRUSTED_PUBLIC)
    trusted = TRUSTED_PUBLIC.read_text(encoding="ascii").strip()
    if manifest:
        run(publisher, "verify", key, latest)
    if not re.fullmatch(r"[0-9a-f]{64}", trusted) or output(publisher, "public", key) != trusted:
        raise RuntimeError("Ключ подписи не совпал с доверенным ключом канала")
    return trusted


@contextlib.contextmanager
def executable_publisher(publisher, exec_dir):
    # /var/tmp frequently has noexec. Never remount it or relax its permissions.
    with tempfile.TemporaryDirectory(prefix=".veynelo-pub-", dir=exec_dir) as staging:
        executable = Path(staging) / ("publisher.exe" if os.name == "nt" else publisher.name)
        shutil.copyfile(publisher, executable)
        executable.chmod(0o700)
        yield executable


def export_windows_review(bundle, release, key):
    (binary, _, _, updates, _), _, manifest = inspect_release(bundle, release, key)
    _, publisher = build_server(bundle)
    with executable_publisher(publisher, binary.parent) as executable:
        public_key = channel_public_key(executable, key, updates / "v17/latest.json", manifest)
    setup, _, _ = make_windows_setup(bundle, release, public_key)
    ensure_managed(WINDOWS_STAGE_DIR)
    WINDOWS_STAGE_DIR.mkdir(mode=0o755, parents=True, exist_ok=True)
    review = Path(tempfile.mkdtemp(prefix=f"{release}.", dir=WINDOWS_STAGE_DIR))
    try:
        receipt = windows_review_receipt(bundle / "Windows", release, public_key, setup)
        install_file(setup, review / setup.name, 0o644)
        (review / "receipt.json").write_text(json.dumps(receipt), encoding="ascii")
    except BaseException:
        shutil.rmtree(review)
        raise
    print(f"Установщик для проверки: {review / setup.name}")
    print(f"SHA-256: {receipt['installerSha256']}")
    print(f"Перенеси на проверочный ПК каталог {review} целиком и исходную папку Windows этого выпуска.")
    print("Сохрани исходный EXE и receipt.json. Подпиши копию EXE в signed, проверь через packaging/review_windows.ps1.")
    print(f"После приёмки перенеси каталог signed в {review} и укажи --use-reviewed-windows {review} --approve-windows {release}.")


def find_windows_review(release):
    version(release)
    ensure_managed(WINDOWS_STAGE_DIR)
    exports = sorted(WINDOWS_STAGE_DIR.glob(f"{release}.*/receipt.json"))
    if len(exports) == 1:
        return exports[0].parent
    if not exports:
        raise RuntimeError(f"Для {release} нет экспортированного установщика. Сначала выполни --export-windows.")
    choices = "\n".join(str(receipt.parent) for receipt in exports)
    raise RuntimeError(f"Для {release} несколько экспортов. Укажи каталог после --use-reviewed-windows:\n{choices}")


def verify_signed_copy(unsigned, signed):
    # A Windows review is authoritative for Authenticode trust. Separately prove
    # the signed installer still contains the exact exported NSIS payload.
    original = bytearray(unsigned.read_bytes())
    final = bytearray(signed.read_bytes())
    pe = int.from_bytes(original[60:64], "little")
    header = pe + 24
    magic = int.from_bytes(original[header:header + 2], "little")
    if (original[:2] != b"MZ" or original[pe:pe + 4] != b"PE\x00\x00"
            or magic not in (0x10b, 0x20b)):
        raise RuntimeError("Выгруженный установщик не является PE-файлом")
    cert = header + (96 if magic == 0x10b else 112) + 4 * 8
    offset = int.from_bytes(final[cert:cert + 4], "little")
    size = int.from_bytes(final[cert + 4:cert + 8], "little")
    if (cert + 8 > len(original) or any(original[cert:cert + 8])
            or offset != ((len(original) + 7) & ~7) or size < 8 or offset + size != len(final)
            or any(final[len(original):offset])):
        raise RuntimeError("Не найдена ожидаемая подпись Authenticode установщика")
    for start, length in ((header + 64, 4), (cert, 8)):
        original[start:start + length] = final[start:start + length]
    if final[:len(original)] != original:
        raise RuntimeError("Содержимое установщика изменилось после экспорта")


def windows_review_paths(review, release):
    setup = review / f"Voxora-Setup-{release}-x64.exe"
    signed = review / "signed" / setup.name
    return setup, review / "receipt.json", signed, signed.parent / "windows-checks.json"


def verify_windows_review(bundle, release, public_key, review, published=None):
    """Check the contents of a review after its source and file types were validated."""
    setup, receipt_file, signed, checks = windows_review_paths(review, release)
    receipt = json.loads(receipt_file.read_bytes())
    expected = windows_review_receipt(bundle / "Windows", release, public_key, setup)
    if receipt != expected:
        raise RuntimeError("Установщик, файлы клиента или ключ канала изменились после экспорта")
    report = json.loads(checks.read_text(encoding="utf-8-sig"))
    if not isinstance(report, dict) or not isinstance(report.get("previousVersion"), str):
        raise RuntimeError("Не указана проверенная предыдущая версия Windows")
    previous = report["previousVersion"]
    if (version(previous)[0] != 17 or version(previous) >= version(release)
            or (published and published != previous)):
        raise RuntimeError("Переход с действующей версии Windows не проверен")
    expected_sha = hashlib.sha256(signed.read_bytes()).hexdigest()
    if report != {**expected, "previousVersion": previous, "signedInstallerSha256": expected_sha,
                  "checks": {check: "PASS" for check in WINDOWS_CHECKS}}:
        raise RuntimeError("Не подтверждены все проверки выпуска Windows для этих файлов")
    verify_signed_copy(setup, signed)
    return signed, expected_sha


def load_windows_review(bundle, release, public_key, review, published=None, *, embedded=False, staging=None):
    review = review.absolute()
    paths = windows_review_paths(review, release)
    if embedded:
        if review != bundle.absolute() / "WindowsReview":
            raise RuntimeError("Для совместного выпуска нужен WindowsReview из этого пакета")
        for directory, expected in ((review, {paths[0], paths[1], review / "signed"}),
                                    (review / "signed", set(paths[2:]))):
            if directory.is_symlink() or not directory.is_dir():
                raise RuntimeError(f"Нет проверенного комплекта WindowsReview: {directory}")
            ensure_managed(directory, within=bundle.absolute())
            if set(directory.iterdir()) != expected:
                raise RuntimeError(f"Неверный состав WindowsReview: {directory}")
    elif review.parent != WINDOWS_STAGE_DIR:
        raise RuntimeError(f"Укажи каталог, выведенный командой --export-windows в {WINDOWS_STAGE_DIR}")
    for path in paths:
        if embedded:
            if path.is_symlink() or path.lstat().st_nlink != 1:
                raise RuntimeError(f"Ссылка в WindowsReview: {path}")
            ensure_managed(path, within=bundle.absolute())
        else:
            ensure_managed(path)
        if not path.is_file():
            raise RuntimeError(f"Файл проверки отсутствует: {path}")
    signed, expected_sha = verify_windows_review(bundle, release, public_key, review, published)
    staging = staging or bundle
    staged_setup = staging / signed.name
    shutil.copyfile(signed, staged_setup)
    if hashlib.sha256(staged_setup.read_bytes()).hexdigest() != expected_sha:
        raise RuntimeError("Установщик изменился во время копирования")
    return windows_setup_metadata(staging, release, staged_setup)


def check_assets(web_root, release):
    index = web_root / "assets-v17.json"
    entries = json.loads(index.read_text(encoding="utf-8"))
    if not isinstance(entries, list) or not entries:
        raise RuntimeError("Список файлов веб-интерфейса пуст или повреждён")
    for entry in entries:
        if not isinstance(entry, str):
            raise RuntimeError("Некорректный адрес в списке файлов веб-интерфейса")
        url = urlsplit(entry)
        if (url.scheme or url.netloc or url.fragment or not url.path.startswith("/")
                or url.path.startswith("//") or ".." in Path(url.path).parts):
            raise RuntimeError("В списке файлов веб-интерфейса нужен локальный адрес")
        if url.query and url.query != f"v={release}":
            raise RuntimeError(f"Версия веб-ресурса не совпадает с выпуском: {entry}")
        asset = web_root / url.path[1:]
        if not asset.is_file() or not asset.resolve().is_relative_to(web_root.resolve()):
            raise RuntimeError(f"В пакете нет файла веб-интерфейса {url.path}")
    shell = (web_root / "index.html").read_text(encoding="utf-8")
    worker = (web_root / "sw.js").read_text(encoding="utf-8")
    loader = (web_root / "layout.js").read_text(encoding="utf-8")
    if (any(f"/layout.js?v={release}" not in code for code in (shell, worker))
            or f"const version = '{release}';" not in loader):
        raise RuntimeError("Версия веб-интерфейса не совпадает с выпуском")


def check_capacity(bundle, binary, public, data, updates, publish, *, native=False):
    # Account for shared filesystems once, and for separate /var/backups,
    # /opt and web roots independently. Do not create paths during --check.
    devices = {}

    def reserve(path, size):
        parent = next(p for p in (path, *path.parents) if p.exists())
        device = parent.stat().st_dev
        directory, required = devices.get(device, (parent, 256 * 1024 * 1024))
        devices[device] = (directory, required + size)

    def tree_size(folder):
        total = 0
        for item in folder.rglob("*"):
            meta = item.lstat()
            if not (stat.S_ISREG(meta.st_mode) or stat.S_ISDIR(meta.st_mode)):
                raise RuntimeError(f"Неподдерживаемый тип файла: {item}")
            total += meta.st_size + 4096
        return total

    size = tree_size(data)
    previous = binary.stat().st_size
    for incoming in (bundle / "public").rglob("*"):
        if incoming.is_file():
            target = public / incoming.relative_to(bundle / "public")
            ensure_managed(target)
            if target.exists():
                previous += target.stat().st_size + 4096
    previous += sum(path.stat().st_size + 4096 for path in retired_layout_files(public, data, updates))
    reserve(BACKUP_DIR, size + size // 100 + previous)
    reserve(data, 0)
    candidate = bundle / "Linux/veynelo-server"
    reserve(binary.parent, candidate.stat().st_size if candidate.exists() else binary.stat().st_size)
    reserve(public, tree_size(bundle / "public"))
    if publish:
        windows = tree_size(bundle / "Windows")
        if not native:
            reserve(public, windows * 3)
        reserve(updates, windows)
        reserve(bundle, windows if native else windows * 4)
    for directory, required in devices.values():
        if shutil.disk_usage(directory).free < required:
            raise RuntimeError(f"Недостаточно свободного места для безопасного обновления: {directory} "
                               f"(нужно {required} байт)")


def inspect_release(bundle, release, key=None, *, native=False):
    requested = version(release)
    if requested[0] != 17:
        raise RuntimeError("Для этой команды нужен пакет VEYNELO 17")
    binary, public, data, updates, origin = local_paths()
    running = readiness(origin)
    installed = version(running)
    if installed[0] != 17:
        raise RuntimeError(f"Для этой команды нужна установленная служба VEYNELO 17, запущена {running}")
    if installed > requested:
        raise RuntimeError(f"Уже работает более новая версия {running}")
    if installed == requested:
        raise RuntimeError(f"Версия {running} уже работает. Для замены сборки нужен новый номер выпуска")
    for path in (binary, public, BACKUP_DIR):
        ensure_managed(path)
    check_assets(bundle / "public", release)
    required = ("Linux/veynelo-server",)
    manifest = None
    if key is not None:
        channel = updates / "v17"
        latest = channel / "latest.json"
        download_file = public / "updates" / f"VEYNELO-{release}-Windows-x64.zip"
        legacy_latest = public / "updates/latest.json"
        for path in (channel, latest, key) if native else (channel, latest, download_file, legacy_latest, key):
            ensure_managed(path)
        if native and (not latest.is_file() or not 0 < latest.stat().st_size <= 8192):
            raise RuntimeError("Для автообновления нужен действующий манифест v17/latest.json")
        manifest = json.loads(latest.read_bytes(), object_pairs_hook=unique_json_object) if latest.exists() else None
        if latest.exists() and (not isinstance(manifest, dict) or not isinstance(manifest.get("version"), str)):
            raise RuntimeError("Повреждён манифест действующего клиента")
        if manifest and version(manifest["version"]) >= requested:
            raise RuntimeError("Уже опубликована эта или более новая версия клиента")
        if not native and legacy_latest.exists():
            legacy_published = version(json.loads(legacy_latest.read_bytes())["version"])
            if legacy_published > requested:
                raise RuntimeError("В канале Electron уже опубликована более новая версия")
            if legacy_published == requested:
                raise RuntimeError("Установщик Electron с этим номером уже опубликован. Нужен новый номер выпуска")
        if not key.is_file():
            raise RuntimeError("Нужен прежний ключ подписи канала. Укажи --signing-key /путь/к/ключу.pk8")
        check_signing_key_permissions(key)
        required += ("Linux/publish_update_linux", "Windows/VEYNELO.exe")
        if native:
            required += ("NativeReview.json",)
            incoming = channel / release / "VEYNELO.exe"
            ensure_managed(incoming)
            if incoming.exists():
                raise RuntimeError("Файл этой версии Windows уже существует в канале v17")
        else:
            required += ("Source/WindowsSetup.nsi", "Windows/InstallClient.exe", "Windows/Voxora.ProcessAudio.exe",
                         "Windows/WebView2Loader.dll", "Windows/README_RU.txt")
    for relative in required:
        path = bundle / relative
        if not path.is_file() or path.stat().st_size == 0:
            raise RuntimeError(f"В пакете отсутствует {relative}")
    if native:
        if key is None or not manifest:
            raise RuntimeError("Для автообновления нужны ключ канала и действующий манифест v17")
        for path in (bundle / "NativeReview.json", bundle / "Windows/VEYNELO.exe"):
            ensure_managed(path.absolute(), within=bundle.absolute())
        verify_native_review(bundle, release, manifest["version"])
    elif key is not None:
        check_windows_installer_inputs(bundle / "Windows")
        check_windows_binary_version(bundle / "Windows/VEYNELO.exe", release)
    check_capacity(bundle, binary, public, data, updates, key is not None, native=native)
    return (binary, public, data, updates, origin), running, manifest


def check_signing_key_permissions(key):
    if key.exists() and (not key.is_file() or key.stat().st_mode & 0o077):
        raise RuntimeError(f"Закрытый ключ должен быть обычным файлом с правами 0600: {key}")


def backup_data(data, destination):
    def regular_entry(entry):
        if not (entry.isdir() or entry.isfile()):
            raise RuntimeError(f"Неподдерживаемый тип файла в резервной копии: {entry.name}")
        return entry

    manifest = b"VEYNELO 17 backup\n"
    with tempfile.TemporaryDirectory(prefix=".backup-", dir=destination.parent) as temporary:
        stage = Path(temporary)
        manifest_file = stage / "MANIFEST"
        manifest_file.write_bytes(manifest)
        archive_file = stage / destination.name
        with archive_file.open("xb") as output:
            archive_file.chmod(0o600)
            with tarfile.open(fileobj=output, mode="w:gz", dereference=False) as archive:
                archive.add(data, arcname="voxora-backup/data", filter=regular_entry)
                archive.add(manifest_file, arcname="voxora-backup/MANIFEST")
            output.flush()
            os.fsync(output.fileno())
        # Read through the gzip trailer before replacing even the first file.
        with tarfile.open(archive_file, mode="r:gz") as saved:
            if (not saved.getmember("voxora-backup/data").isdir()
                    or saved.extractfile("voxora-backup/MANIFEST").read() != manifest):
                raise RuntimeError("Проверка резервной копии не пройдена")
            while saved.fileobj.read(1024 * 1024):
                pass
        archive_file.replace(destination)


def stage_v17(bundle, release, key, publisher, staging, channel):
    staged = Path(tempfile.mkdtemp(prefix="signed.", dir=staging))
    notes_path = bundle / "RELEASE_NOTES.txt"
    notes = notes_path.read_text(encoding="utf-8").strip()[:280] if notes_path.is_file() else ""
    publish_args = [publisher, "publish", key, release, bundle / "Windows/VEYNELO.exe", staged]
    if notes:
        publish_args.append(notes)
    run(*publish_args)
    latest = staged / "v17/latest.json"
    client = staged / "v17" / release / "VEYNELO.exe"
    run(publisher, "verify-artifact", TRUSTED_PUBLIC, latest, client)
    signed_build = json.loads(latest.read_bytes(), object_pairs_hook=unique_json_object)
    return ((client, channel / release / "VEYNELO.exe"),
            (latest, channel / "latest.json", "/updates/v17/latest.json", signed_build))


def check_current_v17(updates, expected):
    latest = updates / "v17/latest.json"
    ensure_managed(latest)
    if (not latest.is_file() or latest.stat().st_size > 8192
            or json.loads(latest.read_bytes(), object_pairs_hook=unique_json_object) != expected):
        raise RuntimeError("Действующий манифест v17 изменился во время подготовки")


def prepare_native_ota(bundle, release, key, publisher, manifest, updates, origin, exec_dir, staging):
    channel = updates / "v17"
    latest = channel / "latest.json"
    previous = manifest["version"]
    old_client = channel / previous / "VEYNELO.exe"
    ensure_managed(old_client)
    if not old_client.is_file():
        raise RuntimeError("Нет файла действующего клиента v17")
    with executable_publisher(publisher, exec_dir) as actual:
        channel_public_key(actual, key, latest, manifest)
        run(actual, "verify-artifact", TRUSTED_PUBLIC, latest, old_client)
        if OWNER_APPROVED_DIGEST is not None:
            report = json.loads((bundle / "NativeReview.json").read_bytes(), object_pairs_hook=unique_json_object)
            previous_data = old_client.read_bytes()
            require_pre_authenticode(previous_data)
            if (report["previousClients"].get(previous) != manifest["sha256"]
                    or hashlib.sha256(previous_data).hexdigest() != manifest["sha256"]):
                raise RuntimeError("Прежний клиент v17 отличается от проверенного выпуска")
        check_current_v17(updates, manifest)
        if (json.loads(request(origin, "/updates/v17/latest.json", 8193), object_pairs_hook=unique_json_object) != manifest
                or hashlib.sha256(request(origin, f"/updates/v17/{previous}/VEYNELO.exe",
                                          manifest["size"] + 1)).hexdigest() != manifest["sha256"]):
            raise RuntimeError("Сервер не отдаёт действующий комплект v17")
        approved = verify_native_review(bundle, release, previous)
        client, latest_entry = stage_v17(bundle, release, key, actual, staging or bundle, channel)
        if latest_entry[3]["version"] != release or latest_entry[3]["sha256"] != approved:
            raise RuntimeError("Подписанный клиент v17 отличается от проверенного")
    return (client,), (latest_entry,)


def prepare_windows(bundle, release, key, review, publisher, manifest, public, updates, exec_dir=None,
                    *, embedded=False, staging=None):
    if review is None:
        raise RuntimeError("Публикация Windows требует проверенного экспорта")
    channel = updates / "v17"
    latest = channel / "latest.json"
    download_name = f"VEYNELO-{release}-Windows-x64.zip"
    download_file = public / "updates" / download_name
    legacy_latest = public / "updates/latest.json"
    windows = bundle / "Windows"
    staging = staging or bundle
    with executable_publisher(publisher, exec_dir) as actual_publisher:
        public_key = channel_public_key(actual_publisher, key, latest, manifest)
        legacy_setup, legacy_metadata, legacy_build = load_windows_review(
            bundle, release, public_key, review, manifest["version"] if manifest else None,
            embedded=embedded, staging=staging)
        client, latest_entry = stage_v17(bundle, release, key, actual_publisher, staging, channel)

    client_zip = staging / download_name
    with zipfile.ZipFile(client_zip, "w", zipfile.ZIP_DEFLATED) as archive:
        for name in (*WINDOWS_PAYLOAD, "README_RU.txt"):
            archive.write(windows / name, name)
        if (windows / "InstallClient.exe").is_file():
            archive.write(windows / "InstallClient.exe", "InstallClient.exe")
        archive.writestr(zipfile.ZipInfo("update-public-key.txt"), public_key + "\n")
    files = [
        client,
        (client_zip, download_file),
        (legacy_setup, public / "updates" / legacy_setup.name),
    ]
    manifests = [
        latest_entry,
        (legacy_metadata, legacy_latest, "/updates/latest.json", legacy_build),
    ]
    return tuple(files), tuple(manifests)


def verify_server_binary(candidate, installed, release):
    # Check on the same executable filesystem as the service. The extraction
    # directory can be noexec, and Windows archives can lose Unix mode bits.
    with tempfile.TemporaryDirectory(prefix=".veynelo-check-", dir=installed.parent) as temporary:
        probe = Path(temporary) / installed.name
        shutil.copyfile(candidate, probe)
        probe.chmod(0o755)
        if output(probe, "--version") != f"VEYNELO Server {release}":
            raise RuntimeError("Версия собранного Linux-сервера не совпала с выпуском")


def prepare_rollout(bundle, release, key, review, *, embedded=False, staging=None, native=False):
    if embedded and (key is None or review != bundle / "WindowsReview"):
        raise RuntimeError("Совместный выпуск требует ключ канала и WindowsReview из пакета")
    if native:
        if embedded or key is None or review != bundle / "NativeReview.json":
            raise RuntimeError("Для обновления v17 нужен ключ канала и NativeReview.json из пакета")
        paths, running, manifest = inspect_release(bundle, release, key, native=True)
    else:
        paths, running, manifest = inspect_release(bundle, release, key)
    binary, public, _, updates, origin = paths
    print(f"Подготавливаю VEYNELO {release}. Действующий сервер пока работает.", flush=True)
    fresh_server, publisher = build_server(bundle, publish_windows=key is not None)
    verify_server_binary(fresh_server, binary, release)
    files, manifests = ((), ())
    if native:
        files, manifests = prepare_native_ota(bundle, release, key, publisher, manifest, updates, origin,
                                              binary.parent, staging)
    elif key is not None:
        files, manifests = prepare_windows(bundle, release, key, review, publisher, manifest, public, updates,
                                           binary.parent, embedded=embedded, staging=staging)
    web_root = bundle / "public"
    web_files = release_web_assets(web_root, release)
    extension = web_root / "music-extension.zip"
    if extension.is_file():
        web_files["/music-extension.zip"] = extension.read_bytes()
    return paths, running, fresh_server, files, manifests, web_files, manifest


def check_joint(bundle, release, key, *, native=False):
    # Exercise the complete signing and verification path, but keep every
    # generated file private and temporary. No backups, publication or restart.
    with tempfile.TemporaryDirectory(prefix=".joint-check-", dir=bundle) as temporary:
        review = bundle / ("NativeReview.json" if native else "WindowsReview")
        paths, running, *_, previous = prepare_rollout(bundle, release, key, review,
                                                       embedded=not native, staging=Path(temporary), native=native)
        binary, public, data, updates, origin = paths
        check_capacity(bundle, binary, public, data, updates, True, native=native)
        if native:
            check_current_v17(updates, previous)
        if readiness(origin) != running or local_paths() != paths:
            raise RuntimeError("Версия или пути сервера изменились во время проверки")
    print(f"Сервер {running} и комплект Windows для {release} проверены. Установка и публикация не выполнялись.")


def rollout(bundle, release, key=None, review=None, *, approval=None, embedded=False, native=False):
    if native and (key is None or approval != release):
        raise RuntimeError(f"Для обновления сервера и Windows v17 укажи --native-ota {release}")
    if key is not None and (approval != release or review is None):
        raise RuntimeError(f"Для Windows необходимы --use-reviewed-windows и --approve-windows {release}")
    paths, running, fresh_server, files, manifests, web_files, previous = prepare_rollout(
        bundle, release, key, review, embedded=embedded, native=native)
    binary, public, data, updates, origin = paths
    web_root = bundle / "public"

    # Stage all assets before stopping the service.
    BACKUP_DIR.mkdir(mode=0o700, parents=True, exist_ok=True)
    check_capacity(bundle, binary, public, data, updates, key is not None, native=native)
    backup = Path(tempfile.mkdtemp(prefix=f"veynelo-before-{release}.", dir=BACKUP_DIR))
    changes = Changes(backup)
    switched = False
    candidate_start_attempted = False
    deferred_signal = []
    previous_sigint = signal.getsignal(signal.SIGINT)
    previous_sigterm = signal.getsignal(signal.SIGTERM) if hasattr(signal, "SIGTERM") else None
    def defer_signal(signum, _frame):
        deferred_signal.append(signum)
    try:
        if (readiness(origin) != running
                or local_paths() != (binary, public, data, updates, origin)):
            raise RuntimeError("Версия или пути сервера изменились во время подготовки")
        if native:
            check_current_v17(updates, previous)
        print("Перезапускаю сервер. Текущие звонки прервутся.", flush=True)
        signal.signal(signal.SIGINT, defer_signal)
        if previous_sigterm is not None:
            signal.signal(signal.SIGTERM, defer_signal)
        switched = True
        run("systemctl", "stop", UNIT)
        backup_data(data, backup / "data.tar.gz")
        changes.replace(fresh_server, binary, 0o755)
        for item in sorted(web_root.rglob("*")):
            relative = item.relative_to(web_root)
            if item.is_file() and relative.parts[0] != "updates":
                changes.replace(item, public / relative, 0o644)
        for obsolete in ("doom-coop.js", "doom-coop.css"):
            changes.remove(public / obsolete)
        for obsolete in retired_layout_files(public, data, updates):
            changes.remove(obsolete)
        candidate_start_attempted = True
        run("systemctl", "start", UNIT)
        wait_ready(origin, release)
        verify_web_assets(origin, web_files)
        if native:
            check_current_v17(updates, previous)
        for source, destination in files:
            changes.replace(source, destination, 0o644)
            route = "/updates/v17/" + release + "/VEYNELO.exe" if destination.parent.name == release else "/updates/" + destination.name
            size = source.stat().st_size
            if hashlib.sha256(request(origin, route, size + 1)).digest() != hashlib.sha256(source.read_bytes()).digest():
                raise RuntimeError(f"Сервер отдаёт другой файл по адресу {route}")
        for source, destination, route, expected in manifests:
            if native:
                check_current_v17(updates, previous)
            changes.replace(source, destination, 0o644)
            if json.loads(request(origin, route, 8192)) != expected:
                name = "Electron" if route == "/updates/latest.json" else "Ed25519"
                raise RuntimeError(f"Сервер не отдаёт манифест {name} по адресу {route}")
    except BaseException as release_error:
        if switched:
            print(f"Возвращаю версию {running}. Резервная копия в {backup}", flush=True)
            try:
                if candidate_start_attempted:
                    run("systemctl", "stop", UNIT)
                changes.restore()
                run("systemctl", "start", UNIT)
                wait_ready(origin, running)
            except (OSError, RuntimeError, subprocess.CalledProcessError) as rollback_error:
                raise RuntimeError(
                    f"Сбой обновления: {release_error}. Откат не завершён: {rollback_error}. "
                    f"Резервная копия: {backup}"
                ) from rollback_error
        raise
    finally:
        if switched:
            signal.signal(signal.SIGINT, previous_sigint)
            if previous_sigterm is not None:
                signal.signal(signal.SIGTERM, previous_sigterm)
        if deferred_signal:
            print(f"Прерывание (сигнал {deferred_signal[0]}) получено во время критической замены и отложено до завершения отката.", flush=True)

    print(f"VEYNELO {release} работает.")
    if native:
        print("Автообновление опубликовано для Windows v17. Установщик Electron и ZIP остались прежними.")
    elif files:
        print("Обновление опубликовано для клиентов Electron 14–16 и Rust v17.")
        print(f"Для уже установленного v17 без ключа доступен /updates/{files[1][1].name} по прежнему HTTPS-адресу.")
    print(f"Резервная копия: {backup}")


@contextlib.contextmanager
def update_lock():
    import fcntl
    with contextlib.ExitStack() as resources:
        for name in ("veynelo17-migration", "veynelo17-web-update", "veynelo17-legacy-updates"):
            fd = os.open(f"/run/lock/{name}.lock",
                         os.O_WRONLY | os.O_CREAT | os.O_NOFOLLOW | os.O_NONBLOCK, 0o600)
            lock = resources.enter_context(os.fdopen(fd, "wb"))
            meta = os.fstat(fd)
            if not stat.S_ISREG(meta.st_mode) or meta.st_uid or meta.st_nlink != 1:
                raise RuntimeError(f"Ненадёжный файл блокировки: {name}")
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield


def main():
    parser = argparse.ArgumentParser(description="Обновляет Linux-сервер и сайт VEYNELO. Публикация Windows требует отдельного подтверждения.",
                                     allow_abbrev=False)
    parser.add_argument("bundle", type=Path)
    parser.add_argument("--signing-key", type=Path, default=DEFAULT_KEY)
    parser.add_argument("--approve-windows", metavar="VERSION", help="явно разрешить публикацию этой версии после приёмки Windows")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="проверить пакет и действующую службу без обновления")
    mode.add_argument("--check-joint", action="store_true", help="проверить сервер и вложенный WindowsReview без установки")
    mode.add_argument("--joint", metavar="VERSION", help="подтвердить совместный выпуск сервера и проверенного клиента Windows")
    mode.add_argument("--check-native-ota", action="store_true", help="проверить сервер и канал Windows v17 без установки")
    mode.add_argument("--native-ota", metavar="VERSION", help="подтвердить выпуск сервера и автообновления Windows v17")
    mode.add_argument("--server-only", action="store_true", help="обновить только сервер и сайт без публикации Windows-клиента")
    mode.add_argument("--export-windows", action="store_true", help="собрать установщик для проверки без публикации")
    mode.add_argument("--use-reviewed-windows", type=Path, nargs="?", const=True, metavar="DIR",
                      help="обновить сервер с проверенным экспортом. Без DIR выбирается единственный экспорт версии")
    args = parser.parse_args()
    release = (args.bundle / "VERSION").read_text().strip()
    native = args.native_ota is not None or args.check_native_ota
    if args.native_ota is not None and args.native_ota != release:
        parser.error(f"Для публикации автообновления v17 требуется --native-ota {release}")
    if native and (args.bundle / "WindowsReview").exists():
        parser.error("Для WindowsReview используй режим совместного выпуска --joint")
    if os.path.lexists(args.bundle / "NativeReview.json") and not (native or args.server_only or args.check):
        parser.error(f"Для пакета NativeReview.json укажи --check-native-ota или --native-ota {release}")
    if ((args.bundle / "WindowsReview").exists() and args.joint is None
            and not (args.check_joint or args.server_only or args.check or args.export_windows or args.use_reviewed_windows)):
        parser.error(f"Для обновления сервера и Windows используй veynelo-update --joint {release}. "
                     "Для установки только сервера явно укажи --server-only.")
    if args.joint is not None and args.joint != release:
        parser.error(f"Для совместного выпуска требуется --joint {release}")
    if args.use_reviewed_windows:
        if args.approve_windows != release:
            parser.error(f"Для проверенной публикации требуется --approve-windows {release}")
    elif args.approve_windows is not None:
        parser.error("--approve-windows требует --use-reviewed-windows")
    if args.check:
        (binary, *_), running, _ = inspect_release(args.bundle, release)
        prebuilt = args.bundle / "Linux/veynelo-server"
        if not prebuilt.is_file():
            raise RuntimeError("Для предварительной проверки нужен готовый сервер Linux x64")
        verify_server_binary(prebuilt, binary, release)
        print(f"Пакет сервера {release} и действующая версия {running} прошли предварительную проверку.")
        return
    with update_lock():
        signal.signal(signal.SIGTERM, lambda *_: signal.raise_signal(signal.SIGINT))
        if hasattr(signal, "SIGHUP"):
            signal.signal(signal.SIGHUP, signal.SIG_IGN)
        if args.check_native_ota:
            check_joint(args.bundle, release, args.signing_key.absolute(), native=True)
        elif args.native_ota is not None:
            rollout(args.bundle, release, args.signing_key.absolute(), args.bundle / "NativeReview.json",
                    approval=args.native_ota, native=True)
        elif args.check_joint:
            check_joint(args.bundle, release, args.signing_key.absolute())
        elif args.joint is not None:
            rollout(args.bundle, release, args.signing_key.absolute(), args.bundle / "WindowsReview",
                    approval=args.joint, embedded=True)
        elif args.export_windows:
            export_windows_review(args.bundle, release, args.signing_key.absolute())
        elif args.use_reviewed_windows:
            review = find_windows_review(release) if args.use_reviewed_windows is True else args.use_reviewed_windows
            rollout(args.bundle, release, args.signing_key.absolute(), review, approval=args.approve_windows)
        else:
            rollout(args.bundle, release)


if __name__ == "__main__":
    try:
        main()
    except (OSError, EOFError, tarfile.TarError, ValueError, RuntimeError, subprocess.CalledProcessError, KeyboardInterrupt) as error:
        raise SystemExit(f"Обновление прервано: {error}")
