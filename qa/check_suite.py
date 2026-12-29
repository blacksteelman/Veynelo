"""Run local regressions serially against disposable .41 profiles.

No external target option. Requires VEYNELO_QA_SERVER, VEYNELO_LAB, COTURN,
Chromium, Python dependencies, FFmpeg with flite and the stock public/ assets.
Writes structured results, no application logs. Use --list for scenario names.
"""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tarfile
import tempfile
import time

from fixture import Fixture, HERE, BASELINE_17
from seed_chat import populate

GROUPS = {
    'layout': 'shell_clients first_room_clients room_selection orbit_clients stage_clients circle_labels theme_clients skin_clients',
    'appearance': 'stereo_clients workspace_clients panel_geometry surface_state preferences_clients settings_lifetime motion_clients dial_clients quick_clients',
    'people': 'entry_clients launch_clients profile_clients expression_clients social_clients contacts_clients presence_clients room_clients',
    'message': 'contracts chat_clients timeline_focus send_ahead_clients composer_clients reaction_clients operation_clients read_clients edit_clients races_clients history_clients history_gap mailbox_clients',
    'service': 'notice_clients music_clients watch_clients desktop_bridge frame_clients migration_clients update_bridge update_native_flow update_clients update_next cache_reuse',
    'idle': ' '.join('update_' + case for case in ('edit','file','draft','pending','join','manual','latest')),
    'voice': 'voice_clients ptt_controls audio_graph voice_recovery device_clients listener_clients compat_clients gain_clients spatial_clients',
    'picture': 'review_clients video_controls video_inspector audience_clients multiview_clients screen_safety_clients camera_clients resize_guard',
    'server': 'server_contracts server_load local_relay server_rtp',
    'timing': 'benchmark pacing long_history video_matrix conditions_clients measure_playout tab_capture',
}
WITH_SHOTS = set("""
    shell_clients first_room_clients room_selection orbit_clients stage_clients circle_labels theme_clients skin_clients
    stereo_clients workspace_clients preferences_clients motion_clients quick_clients entry_clients launch_clients
    profile_clients expression_clients social_clients contacts_clients presence_clients room_clients send_ahead_clients composer_clients
    reaction_clients read_clients edit_clients history_clients history_gap notice_clients music_clients watch_clients
    frame_clients migration_clients update_native_flow ptt_controls device_clients listener_clients review_clients video_inspector audience_clients
    multiview_clients camera_clients spatial_clients tab_capture
""".split())
EXTERNAL = set('benchmark contracts chat_clients long_history video_controls video_matrix voice_clients'.split())
COMPARE = set('camera_clients audience_clients compat_clients gain_clients update_clients'.split())


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


class FullHistory(Fixture):
    def start_host(self):
        populate(self.home / 'data')
        super().start_host()


def baseline(root, folder):
    if not root:
        archive = subprocess.check_output(['git','archive',BASELINE_17,'public'], cwd=HERE)
        with tarfile.open(fileobj=io.BytesIO(archive)) as src:
            src.extractall(folder, filter='data')
        root = Path(folder) / 'public'
    if digest(root / 'app.js') != 'bc39dfbcb61191def9a983724758237f1911c12f8b1f1033e6a8ef507b1692f3':
        raise ValueError("Wrong .41 baseline")
    return root.resolve()


def invoke(name, dest, old, args):
    m = name
    extra = []
    tree = (HERE/'public').resolve()
    if name in GROUPS['idle'].split():
        m = 'update_work'
        extra += ['--case', name.removeprefix('update_')]
    if name in COMPARE:
        if name != 'update_clients':
            extra += ['--baseline']
        extra.append(old)
    elif name == 'update_next':
        m = 'update_clients'
        extra.append('--next')
    if args.camera and name in ('resize_guard', 'camera_clients'):
        extra += ['--camera', args.camera.resolve(strict=True)]
    if name == 'local_relay':
        extra += ['--relay', os.environ['COTURN']]
    if name == 'settings_lifetime':
        extra += ['--keyboard']
    if name == 'voice_clients':
        extra += ['--controls']
    if name == 'tab_capture':
        extra += ['--images', HERE/'qa/fixtures/tab']
    if args.shots and name in WITH_SHOTS:
        extra += ['--shots', args.shots.resolve()]
    if name == 'pacing':
        extra += ['--public', tree]
    command = [sys.executable, HERE/'qa'/f'{m}.py']
    if name in EXTERNAL:
        fixture = FullHistory if name == 'long_history' else Fixture
        with fixture(public=tree, turn=name not in ('contracts','long_history')) as fx:
            if name == 'benchmark':
                extra += ['--pid',str(fx.host.pid)]
            subprocess.run([*command,fx.origin,dest,*extra], check=True, cwd=HERE)
    else:
        subprocess.run([*command,dest,*extra], check=True, cwd=HERE)
    if name == 'video_matrix':
        cases = json.loads((dest / 'matrix.json').read_text())
        if len(cases) != 9 or any(row['status'] != 'pass' for row in cases):
            raise RuntimeError('Video matrix incomplete')
    else:
        if not json.loads(dest.read_text()):
            raise RuntimeError('Missing evidence')


def run():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('out', type=Path, nargs='?')
    cli.add_argument('--only', nargs='+', default=['layout'])
    cli.add_argument('--baseline', type=Path)
    cli.add_argument('--shots', type=Path)
    cli.add_argument('--camera', type=Path)
    cli.add_argument('--list',action='store_true')
    args = cli.parse_args()
    if args.list:
        for label, cases in GROUPS.items():
            print(label, cases)
        return
    if not args.out or not __debug__:
        cli.error('Select a fresh output directory and keep Python assertions enabled')
    args.out = args.out.resolve()
    requested = list(dict.fromkeys(y for x in args.only for y in GROUPS.get(x,x).split()))
    known = set(' '.join(GROUPS.values()).split())
    for name in requested:
        if name not in known:
            cli.error(f'No such test or group {name}')
    server = Path(os.environ['VEYNELO_QA_SERVER']).resolve(strict=True)
    if digest(server) != '7d11225107a8b74d47e85cdaea2a5482abd52b495b1857e9a352b5e3564e6f90':
        cli.error('Supply the verified Linux x64 server 17.0.41')
    locations = [args.out]
    if args.shots:
        locations.append(args.shots.resolve())
    for dest in locations:
        if dest == HERE/'public' or HERE/'public' in dest.parents:
            cli.error('Results do not belong in public')
    args.out.mkdir(parents=True, exist_ok=False)
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)
    result = {'serverSHA256':digest(server),'shellSHA256':digest(HERE/'public/sw.js'),'tests':[]}
    if os.getenv('COTURN'):
        result['turnSHA256'] = digest(os.environ['COTURN'])
    with tempfile.TemporaryDirectory() as tmp:
        old = baseline(args.baseline, tmp) if COMPARE.intersection(requested) else None
        for name in requested:
            target = args.out / (name if name == 'video_matrix' else name + '.json')
            start = time.monotonic()
            print('BEGIN', name, flush=True)
            try:
                invoke(name,target,old,args)
                status = 'pass'
            except (subprocess.CalledProcessError, RuntimeError, OSError, ValueError, AssertionError) as exc:
                print('FAILED',name,type(exc).__name__,flush=True)
                status = 'fail'
            entry = {'case':name,'status':status,'wallSeconds':round(time.monotonic()-start,2)}
            if target.is_file():
                entry['sha256'] = digest(target)
            result['tests'].append(entry)
            (args.out/'results.json').write_text(json.dumps(result, indent=2)+'\n')
            print('END', name, status, entry['wallSeconds'], flush=True)
    if any(row['status'] != 'pass' for row in result['tests']):
        sys.exit(1)


if __name__ == '__main__':
    run()
