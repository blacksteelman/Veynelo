"""Owner-approved joint delivery for the 17.0.41 protocol.

Embedded verbatim in the one-file Bash/Python launcher. The signature
functions and the native release validator come from the supplied .41.
No download, key generation, shell evaluation or executable patching.
"""
import contextlib
import hashlib
import hmac
import importlib.util
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import signal
import stat
import subprocess
import sys
import tarfile
import tempfile
import urllib.request
from urllib.parse import quote

HEAD = ('assets-v17.json', 'index.html', 'sw.js')
DOCUMENT = 'index.html'
WORKER = 'sw.js'
LIMIT = 96 * 1024 * 1024
BACKUP_FREE = 64 * 1024 * 1024

def require(ok, message):
    if not ok:
        raise ValueError(message)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def digest_file(path, limit=LIMIT):
    info = path.lstat()
    require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and info.st_size <= limit,
            f'Нужен обычный файл допустимого размера без ссылок: {path.name}')
    digest = hashlib.sha256()
    length = 0
    with path.open('rb') as source:
        for part in iter(lambda: source.read(256 * 1024), b''):
            length += len(part)
            require(length <= info.st_size, 'Файл изменился при чтении: ' + path.name)
            digest.update(part)
        require(length == info.st_size, 'Неполный файл: ' + path.name)
    return digest.hexdigest()

def decode_archive(body):
    # Use the very bytes that passed the owner check. Avoid a second file
    # read and simultaneous full copies of the encoded and decoded payload.
    start = 0
    for _ in range(PAYLOAD_LINE - 1):
        start = body.find(b'\n', start) + 1
        require(start > 0, 'Не найден архив.')
    # encodebytes() emits 76 Base64 characters plus LF per 57 bytes.
    length = ((PAYLOAD_SIZE + 2) // 3) * 4 + (PAYLOAD_SIZE + 56) // 57
    require(len(body) - start == length, 'Неполный архив.')
    stride = 77 * 4096
    payload = io.BytesIO()
    check = hashlib.sha256()
    for pos in range(start, len(body), stride):
        block = body[pos:pos + stride].replace(b'\n', b'')
        decoded = base64.b64decode(block, validate=True)
        check.update(decoded)
        payload.write(decoded)
    require(payload.tell() == PAYLOAD_SIZE and check.hexdigest() == PAYLOAD_SHA,
            'Нарушена целостность архива.')
    payload.seek(0)
    return payload

def unpack(payload, root):
    root.mkdir(mode=0o700)
    total = 0
    with payload, tarfile.open(fileobj=payload, mode='r:gz') as archive:
        for index, member in enumerate(archive):
            path = PurePosixPath(member.name)
            total += member.size
            require(member.isfile() and member.size >= 0 and total <= LIMIT and index < 1024
                    and not path.is_absolute() and path.as_posix() == member.name
                    and path.parts and '\\' not in member.name and not any(s.startswith('.') for s in path.parts)
                    and (member.name in NATIVE or member.name in ('VERSION','RELEASE_NOTES.txt','Next/SLOT.json')
                         or member.name.startswith(('public/','Next/public/'))), 'Некорректная запись архива.')
            target = root / path
            target.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            with archive.extractfile(member) as source, target.open('xb') as dest:
                shutil.copyfileobj(source, dest)
            target.chmod(0o700 if path.parts[0] == 'Linux' else 0o600)
    require((root / 'VERSION').read_text().strip() == VERSION, 'Неверный номер версии.')
    for name, digest in NATIVE.items():
        require(digest_file(root / name) == digest, f'Нарушена целостность {name}.')
    require(digest_file(root / 'Next/SLOT.json', 262144) == SLOT_SHA, 'Неверная опись интерфейса.')
    # Only import from the authenticated, private bundle after the checksum checks.
    spec = importlib.util.spec_from_file_location('veynelo_release_41', root / 'update_release.py')
    update = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(update)
    update.check_assets(root / 'public', VERSION)
    update.check_windows_binary_version(root / 'Windows/VEYNELO.exe', VERSION)
    review = json.loads((root / 'NativeReview.json').read_bytes(), object_pairs_hook=update.unique_json_object)
    candidate = (root / 'Windows/VEYNELO.exe').read_bytes()
    for previous in ('17.0.39', '17.0.40'):
        require(update.verify_existing_channel_report(review, VERSION, previous, candidate) ==
                NATIVE['Windows/VEYNELO.exe'], 'Проверка NativeReview не пройдена.')
    return update

def inventory(root):
    doc = json.loads((root / 'Next/SLOT.json').read_bytes())
    slot, files = doc['slot'], doc['files']
    require(doc['schema'] == 1 and doc['version'] == UI and doc['protocol'] == VERSION and
            re.fullmatch('vnext-[a-f0-9]{20}', slot), 'Некорректный выпуск интерфейса.')
    base = root / 'Next/public'
    actual = {p.relative_to(base).as_posix() for p in base.rglob('*') if p.is_file()}
    require(set(files) == actual and set(HEAD) < actual, 'Файлы интерфейса не совпадают с описью.')
    for name, checksum in files.items():
        require((name.startswith(slot + '/') or name in HEAD) and digest_file(base / name) == checksum,
                'Не прошла проверку часть интерфейса: ' + name)
    worker = (base / WORKER).read_text()
    html = (base / DOCUMENT).read_text()
    manifest = (base / HEAD[0]).read_bytes()
    entries = json.loads(manifest)
    prefix = '/' + slot + '/'
    hashes = json.loads(re.search(r'const HASHES = (\[[\s\S]+?\]);', worker)[1])
    def sri(value):
        return 'sha256-' + base64.b64encode(hashlib.sha256(value).digest()).decode('ascii')
    require(len(entries) == doc['offline'] == len(hashes) == len(set(entries)) and '/index.html' in entries
        and f"const FILES_HASH = '{sri(manifest)}';" in worker
        and f"const CACHE = '{doc['cache']}';" in worker
        and f'{prefix}layout.js?v={VERSION}' in html and f'{prefix}app.js?v={VERSION}' in html
        and f'data-next-release="{UI}"' in html and f'data-next-slot="{slot}"' in html,
        'Несовместимая оболочка интерфейса.')
    require(prefix+'release.json' in entries and json.loads((base/slot/'release.json').read_bytes()) ==
            {'schema':1,'slot':slot,'ui':UI,'host':VERSION,'protocol':2,'count':len(entries)},
            'Неправильное описание выпуска.')
    for route, checksum in zip(entries, hashes):
        path, _, query = route.partition('?')
        require((path.startswith(prefix) or path == '/index.html') and path[1:] in files
                and query in ('', 'v=' + VERSION) and sri((base / path[1:]).read_bytes()) == checksum,
                'Повреждён автономный ресурс ' + route)
    return doc

class LocalOnly(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise ValueError('Неожиданное перенаправление локальной проверки.')

def fsync_dir(folder):
    fd = os.open(folder, os.O_DIRECTORY | os.O_RDONLY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)

def write_private(path, data):
    with path.open('xb') as output:
        output.write(data)
        output.flush()
        os.fsync(output.fileno())

def read_local(update, origin, path, size):
    response = update.request(origin, path, size + 1)
    require(len(response) == size, 'Длина ответа не совпала: ' + path)
    return response

def serving(update, origin, route, file):
    content = read_local(update, origin, route, file.stat().st_size)
    require(sha(content) == digest_file(file), 'Сервер отдаёт другой файл: ' + route)

def channel(update, root, paths, public_key):
    binary, _, _, updates, origin = paths
    latest = updates / 'v17/latest.json'
    update.ensure_managed(latest)
    digest_file(latest, 8192)
    manifest = json.loads(latest.read_bytes(), object_pairs_hook=update.unique_json_object)
    size = (root / 'Windows/VEYNELO.exe').stat().st_size
    require(manifest.get('version') == VERSION and manifest.get('size') == size
            and manifest.get('sha256') == NATIVE['Windows/VEYNELO.exe'],
            'Канал Windows не совпадает с официальным 17.0.41. Замены и понижения версии не будет.')
    exe = latest.parent / VERSION / 'VEYNELO.exe'
    update.ensure_managed(exe)
    require(digest_file(exe) == NATIVE['Windows/VEYNELO.exe'], 'Другой EXE в канале. Замена отменена.')
    # Authenticate the exact live manifest and both copies of the PE. The key,
    # signed channel, Authenticode policy and published version stay untouched.
    with update.executable_publisher(root / 'Linux/publish_update_linux', binary.parent) as tool:
        update.channel_public_key(tool, update.DEFAULT_KEY, latest, manifest)
        update.run(tool, 'verify-artifact', public_key, latest, exe)
        update.run(tool, 'verify-artifact', public_key, latest, root / 'Windows/VEYNELO.exe')
    verify_channel(update, origin, updates, manifest)
    return manifest

def verify_channel(update, origin, updates, expected):
    update.check_current_v17(updates, expected)
    received = json.loads(update.request(origin, '/updates/v17/latest.json', 8193),
                          object_pairs_hook=update.unique_json_object)
    require(received == expected, 'Сервер отдаёт другой манифест Windows.')
    route = f'/updates/v17/{VERSION}/VEYNELO.exe'
    require(sha(read_local(update, origin, route, expected['size'])) == expected['sha256'],
            'Сервер отдаёт другой EXE Windows.')

def context(update):
    paths = update.local_paths()
    binary, public, data, updates, origin = paths
    require(re.fullmatch(r'http://(?:127\.0\.0\.1|\[::1\]|localhost):[0-9]+', origin),
            'Для проверки нужен локальный HTTP-адрес действующей службы.')
    for path in (binary, public, update.BACKUP_DIR):
        update.ensure_managed(path)
    require(public != data and data not in public.parents and public not in data.parents
            and updates != public and updates not in public.parents, 'Каталоги данных и приложения пересекаются.')
    require(update.readiness(origin) == VERSION, 'Для этой ревизии нужен действующий сервер 17.0.41.')
    health = json.loads(update.request(origin,'/api/health',32768), object_pairs_hook=update.unique_json_object)
    require(health.get('ok') is True and health.get('clientProtocol') == 2 and health.get('version') == VERSION,
            'Сервер не подтвердил состояние протокола 2.')
    require(digest_file(binary) == NATIVE['Linux/veynelo-server'], 'Другой Linux-сервер. Автоматическая замена запрещена.')
    pid = int(update.service('MainPID'))
    require(pid > 1 and os.path.samefile(f'/proc/{pid}/exe', binary), 'Процесс сервера сменился.')
    return paths, pid

def roots(update, directory):
    result = {}
    for name in HEAD:
        path = directory / name
        update.ensure_managed(path)
        result[name] = digest_file(path, 1024 * 1024)
    return result

def served_roots(update, origin, public):
    for name in HEAD:
        serving(update, origin, '/' + name, public / name)
    serving(update, origin, '/', public / DOCUMENT)

def stock_dependencies(update, root, public, origin):
    # Only the stock application is eligible for a rollback. Read names from
    # the trusted embedded manifest, never from the live server. Site pages,
    # site styling and unrelated public files are outside this transaction.
    stock = root / 'public'
    entries = json.loads((stock / HEAD[0]).read_bytes())
    names = {item.split('?', 1)[0].removeprefix('/') for item in entries}
    required = {'app.js', 'layout.js', 'base.css', 'vendor/noise/dist/rnnoise.wasm'}
    require(required <= names, 'Не найден реестр ресурсов возврата к 17.0.41.')
    for name in sorted(names):
        if name in HEAD or name in ('site.css', 'sitemap.xml', 'robots.txt') or name.endswith('.html'):
            continue
        require(re.fullmatch(r'[A-Za-z0-9_./-]+', name) and
                all(x not in ('', '.', '..') for x in name.split('/')), 'Некорректная запись реестра.')
        path = public / name
        require(path.is_file(), 'Нет ресурса для отката 17.0.41: ' + name)
        update.ensure_managed(path, within=public)
        require(digest_file(path) == digest_file(stock/name),
                'Изменён ресурс для отката 17.0.41: ' + name)
        if name in required:
            serving(update, origin, '/' + name, path)

def check_slot(update, folder, doc, origin=None):
    allowed = {name: data for name, data in doc['files'].items() if name not in HEAD}
    require(folder.is_dir() and folder.name == doc['slot'], 'Нет папки интерфейса.')
    update.ensure_managed(folder)
    found = {}
    for file in folder.rglob('*'):
        update.ensure_managed(file)
        if file.is_dir():
            continue
        name = file.relative_to(folder.parent).as_posix()
        require(name in allowed, 'Неизвестный файл в новой папке.')
        found[name] = digest_file(file)
    require(found == allowed, 'Содержимое папки ревизии не совпадает с пакетом.')
    if origin is not None:
        # Only public application assets. Never follow a redirect, inspect
        # user media or call any production URL from the deployment tool.
        for path in sorted(allowed):
            if not re.search(r'\.(?:js|mjs|css|json|wasm|svg|webp|glb|woff2|png|ogg|oga|webmanifest)$',path):
                continue
            file = folder.parent / path
            serving(update, origin, '/' + quote(path,safe='/._-'), file)

def prepare_slot(update, source, public, doc):
    destination = public / doc['slot']
    if os.path.lexists(destination):
        check_slot(update, destination, doc)
        return
    # Publish a complete directory with one rename. No changes to existing
    # website assets, running native processes or user-writable directories.
    with tempfile.TemporaryDirectory(prefix='.veynelo-stage-', dir=public) as tmp:
        staged = Path(tmp) / doc['slot']
        shutil.copytree(source / doc['slot'], staged)
        for item in staged.rglob('*'):
            if item.is_file():
                item.chmod(0o644)
                with item.open('rb') as f:
                    os.fsync(f.fileno())
            else:
                item.chmod(0o755)
        staged.chmod(0o755)
        check_slot(update, staged, doc)
        for path in sorted((p for p in staged.rglob('*') if p.is_dir()),reverse=True):
            fsync_dir(path)
        fsync_dir(staged)
        require(not os.path.lexists(destination), 'Папка ревизии появилась в процессе подготовки.')
        staged.rename(destination)
        fsync_dir(public)

def save_backup(update, destination, public, before, doc, approved):
    meta = {'schema':1,'protocol':VERSION,'ui':UI,'package':approved,'slot':doc['slot'],
        'root':str(public),'before':before,'after':{name:doc['files'][name] for name in HEAD}}
    def verify(folder):
        path = folder / 'transaction.json'
        trusted_path(folder / 'transaction.json', secret=True)
        digest_file(path, 8192)
        require(json.loads(path.read_bytes()) == meta and roots(update,folder) == before,
                'Содержимое резервной копии изменилось. Остановка.')
    if os.path.lexists(destination):
        verify(destination)
        return
    require(roots(update,public) == before, 'Нужны неизменённые исходные файлы для первой копии.')
    require(destination.parent.is_dir(), 'Недоступна папка резервных копий.')
    with tempfile.TemporaryDirectory(prefix='.veynelo-before-',dir=destination.parent) as tmp:
        staged=Path(tmp)/'copy'
        staged.mkdir(mode=0o700)
        for name in HEAD:
            write_private(staged/name,(public/name).read_bytes())
        write_private(staged/'transaction.json',(json.dumps(meta,sort_keys=True)+'\n').encode('ascii'))
        verify(staged)
        fsync_dir(staged)
        staged.rename(destination)
        fsync_dir(destination.parent)
    verify(destination)

@contextlib.contextmanager
def critical():
    signals = {signal.SIGINT,signal.SIGTERM,signal.SIGHUP}
    old = signal.pthread_sigmask(signal.SIG_BLOCK,signals)
    try:
        yield
    finally:
        signal.pthread_sigmask(signal.SIG_SETMASK,old)

def switch_heads(update, public, origin, source, expected, previous, after):
    def replace(name):
        target = public / name
        update.ensure_managed(target)
        current = digest_file(target)
        if current == expected[name]:
            return
        require(current == previous[name], f'Файл {name} изменился в процессе установки.')
        candidate = source / name
        require(digest_file(candidate) == expected[name], f'Файл {name} в комплекте повреждён.')
        old = target.stat()
        update.install_file(candidate, target, stat.S_IMODE(old.st_mode) & 0o644, old.st_gid)
        fsync_dir(public)
        serving(update, origin, '/' + name, target)
    # The worker is the final publication point. An old worker whose install
    # overlaps a change sees either a complete inventory or a failed SRI check.
    for name in HEAD:
        if name == WORKER:
            after()
        replace(name)
    require(roots(update,public) == expected, 'Итоговое состояние файлов не совпало.')
    served_roots(update, origin, public)
    after()

def recover(update, public, source, expected, other):
    # During recovery continue even when HTTP is unavailable. Only replace
    # files from these two known revisions. Keep any later user edits intact.
    failed = []
    for name in HEAD:
        try:
            path = public / name
            update.ensure_managed(path)
            current = digest_file(path)
            if current == expected[name]:
                continue
            require(current == other[name] and digest_file(source/name) == expected[name], name)
            info = path.stat()
            update.install_file(source/name, path, stat.S_IMODE(info.st_mode)&0o644, info.st_gid)
            fsync_dir(public)
        except Exception:
            failed.append(name)
    require(not failed and roots(update,public)==expected, 'Восстановление файлов не завершено: '+', '.join(failed))

def apply(update, root, doc, approved, mode):
    paths, pid = context(update)
    print(f'Служба veynelo17 активна (PID {pid}). Проверяю файлы и канал обновлений.',flush=True)
    binary, public, _, updates, origin = paths
    live = roots(update,public)
    before = {name:digest_file(root/'public'/name) for name in HEAD}
    after = {name:doc['files'][name] for name in HEAD}
    backup = update.BACKUP_DIR / ('veynelo-before-' + doc['slot'])
    update.ensure_managed(backup)
    require(all(live[k] in (before[k],after[k]) for k in HEAD),
            'Обнаружена другая ревизия или ручная правка. Ничего не перезаписано.')
    if live != before:
        require(backup.is_dir(), 'Файлы отличаются от исходных, но нет копии этой установки.')
    stock_dependencies(update, root, public, origin)
    served_roots(update,origin,public)
    update.verify_server_binary(root/'Linux/veynelo-server', binary, VERSION)
    manifest = channel(update,root,paths,update.TRUSTED_PUBLIC)
    print('Подтверждены Linux x64 17.0.41, оригинальный EXE и подпись действующего канала Windows v17.', flush=True)
    source = root/'Next/public'
    slot = public / doc['slot']
    update.ensure_managed(slot)
    exists = os.path.lexists(slot)
    if exists and mode != '--rollback':
        check_slot(update,slot,doc,origin)
    if backup.exists():
        save_backup(update,backup,public,before,doc,approved)
    if mode == '--rollback' and live == before:
        print('Уже работает исходный интерфейс 17.0.41. Изменений нет.')
        return
    if mode != '--rollback' and live == after:
        require(exists, 'Нет папки установленной ревизии. Используйте --rollback.')
        print(f'Уже установлен {UI}. Проверка пройдена. Повторных замен нет.')
        return
    def confirm():
        current = context(update)
        require(current == (paths,pid), 'Во время проверки сменились служба, пути или исполняемый файл.')
        update.check_current_v17(updates,manifest)
    if mode != '--rollback':
        required=sum(p.stat().st_size+4096 for p in source.rglob('*')) + BACKUP_FREE
        require(shutil.disk_usage(public).free>=required, 'Недостаточно места для интерфейса.')
        require(shutil.disk_usage(update.BACKUP_DIR).free>=BACKUP_FREE, 'Недостаточно места для отката.')
    confirm()
    if mode == '--check':
        print(f'Совместимость с {UI} проверена. Установка не выполнялась.')
        return
    is_undo = mode == '--rollback'
    if not is_undo:
        save_backup(update,backup,public,before,doc,approved)
        prepare_slot(update,source,public,doc)
        check_slot(update,slot,doc,origin)
        confirm()
        print('Проверена раздача новой ревизии. Канал сессий остаётся активным.', flush=True)
    else:
        require(backup.exists(), 'Нет резервной копии для отката.')
    print(f'Копия интерфейса: {backup}', flush=True)
    require(roots(update,public)==live, 'Точки входа изменились во время проверки.')
    target, expected, prior, old = (backup,before,source,after) if is_undo else (source,after,backup,before)
    with critical():
        try:
            switch_heads(update, public, origin, target, expected, old, confirm)
            verify_channel(update,origin,updates,manifest)
        except BaseException:
            print('Сбой публикации. Восстанавливаю проверенные файлы.',file=sys.stderr,flush=True)
            # A failed explicit rollback must not resume a damaged NEXT slot.
            # Finish restoring stock files even if the service went offline.
            if is_undo:
                recover(update,public,backup,before,after)
            else:
                recover(update,public,prior,old,expected)
            print('Исходные файлы интерфейса восстановлены.',file=sys.stderr,flush=True)
            raise
    print('Восстановлен интерфейс 17.0.41.' if is_undo else f'Установлен VEYNELO {UI}.')
    print('Служба не перезапускалась. База, сайт, ключи и подписанный EXE сохранены.')

def launch(arguments):
    require(sys.platform=='linux' and sys.version_info>=(3,9) and os.uname().machine=='x86_64',
            'Нужен Linux x64 с Python 3.9 или новее.')
    require(len(arguments) in (2,3), 'Нужна команда выпуска.')
    script, approved = Path(arguments[0]), arguments[1]
    mode=arguments[2] if len(arguments)==3 else '--install'
    require(mode in ('--verify','--check','--install','--rollback'), 'Неверный режим запуска.')
    require(re.fullmatch('[a-f0-9]{64}', approved), 'Укажите SHA-256 из команды выпуска.')
    if mode!='--verify':
        require(os.geteuid()==0, 'Проверка службы и установка требуют прав root.')
    fd=os.open(script,os.O_RDONLY|os.O_NONBLOCK|os.O_NOFOLLOW)
    with os.fdopen(fd,'rb') as handle:
        meta=os.fstat(fd)
        require(stat.S_ISREG(meta.st_mode) and 0<meta.st_size<=LIMIT,'Нужен обычный файл обновления.')
        body=handle.read(LIMIT+1)
    require(hmac.compare_digest(sha(body),approved),'Файл не совпадает с SHA-256 из команды выпуска.')
    private = None if mode=='--verify' else '/var/lib'
    if private:
        require(Path(private).is_dir() and Path(private).stat().st_uid==0 and
                not Path(private).is_symlink() and not Path(private).stat().st_mode&0o022,
                'Небезопасные права /var/lib.')
    with tempfile.TemporaryDirectory(prefix='.veynelo-next-',dir=private) as folder:
        stage=Path(folder)
        if mode!='--verify':
            public=owner_signature(body,VERSION,approved,stage)
            write_private(stage/'trusted.txt',public.hex().encode('ascii'))
        root=stage/'bundle'
        payload=decode_archive(body)
        del body
        update=unpack(payload,root)
        doc=inventory(root)
        if mode=='--verify':
            print(f'Комплект {UI}: SHA-256 и состав проверены. Канал, служба и данные не открывались.')
            return
        print(f'Проверен комплект VEYNELO {UI} для Linux x64 и Windows v17.',flush=True)
        update.OWNER_APPROVED_DIGEST=approved
        update.TRUSTED_PUBLIC=stage/'trusted.txt'
        update.HTTP=urllib.request.build_opener(urllib.request.ProxyHandler({}),LocalOnly())
        with update.update_lock():
            apply(update,root,doc,approved,mode)
