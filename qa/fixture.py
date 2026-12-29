"""Own, short-lived Rust host and loopback-only TURN. Never use the native
server's working directory or home directory. No authentication data in reports.
"""
from pathlib import Path
import hashlib, secrets, tempfile, subprocess, os, shutil, time, socket, urllib.request

HERE=Path(__file__).resolve().parents[1]
# Origin has no baseline-17.0.41 tag. This commit imported the stock 17.0.41
# public/ tree d447b00b50ab3985efd3f740243f9d241e40b209. 985d9fb has the same tree.
BASELINE_17='f0485b30f728e7ad52b7d23d8d0d636ab3a2fe61'
def free_tcp():
    with socket.socket() as s:
        s.bind(('127.0.0.1',0))
        return s.getsockname()[1]

def terminate(proc):
    if not proc or proc.poll() is not None:return
    proc.terminate()
    try:proc.wait(4)
    except subprocess.TimeoutExpired:
        proc.kill()
        proc.wait(4)

class Fixture:
    def __init__(self,public=None,*,turn=True):
        self.server=Path(os.environ.get('VEYNELO_QA_SERVER',HERE/'bin/veynelo-server')).resolve(strict=True)
        self.turn=turn
        if turn:
            self.bin=Path(os.environ.get('COTURN') or shutil.which('turnserver') or 'turnserver').resolve(strict=True)
        self.public=Path(public or HERE/'public').resolve(strict=True)
        self.port=free_tcp()
        self.origin='http://127.0.0.1:%d'%self.port
        self.port_turn=free_tcp()
        while self.port_turn==self.port:self.port_turn=free_tcp()
        self.turn_process=self.host=self.tmp=None
    def __enter__(self):
        self.tmp=tempfile.TemporaryDirectory(prefix='veynelo-qa-')
        self.home=Path(self.tmp.name)
        self.log=(self.home/'log').open('w')
        self.secret=secrets.token_hex(32)
        self.env={'HOME':str(self.home),'PATH':os.environ['PATH'],'TMPDIR':str(self.home)}
        self.config=self.home/'turn.conf'
        try:
            if self.turn:
                with self.bin.open("rb") as binary:
                    relay_hash=hashlib.file_digest(binary,"sha256").hexdigest()
                included=relay_hash==(HERE/"native/veynelo-lab/turn.sha256").read_text().strip()
                # 4.19.2 has removed --no-dtls. The packaged binary has no
                # database support and no CLI by default. Legacy Debian 4.6.1
                # still needs explicit flags and its private database path.
                extra="" if included else f"no-dtls\nno-cli\nuserdb={self.home}/turn-db\n"
                self.config.write_text(f"""listening-port={self.port_turn}
listening-ip=127.0.0.1
relay-ip=127.0.0.1
min-port=49900
max-port=50200
realm=veynelo.test
use-auth-secret
static-auth-secret={self.secret}
no-udp
no-tls
{extra}no-multicast-peers
no-tcp-relay
denied-peer-ip=0.0.0.0-255.255.255.255
allowed-peer-ip=127.0.0.1
allow-loopback-peers
denied-peer-ip=::-ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff
pidfile={self.home}/turn.pid
log-file=stdout
relay-threads=2
""")
                self.config.chmod(0o600)
                self.start_turn()
            self.start_host()
            return self
        except Exception:
            self.__exit__()
            raise
    def start_turn(self):
        assert not self.turn_process or self.turn_process.poll() is not None
        env={**self.env}
        if os.getenv('COTURN_LIB'):env['LD_LIBRARY_PATH']=os.environ['COTURN_LIB']
        self.turn_process=subprocess.Popen([self.bin,'-c',str(self.config)],env=env,cwd=self.home,
                     stdout=self.log,stderr=subprocess.STDOUT)
        for _ in range(40):
            if self.turn_process.poll() is not None:break
            try:
                with socket.create_connection(('127.0.0.1',self.port_turn),.25):return
            except OSError:time.sleep(.07)
        raise RuntimeError('QA relay unavailable')
    def stop_turn(self):
        terminate(self.turn_process)
    def advertised_turn_port(self):
        return self.port_turn
    def start_host(self):
        assert not self.host or self.host.poll() is not None
        settings=dict(HOST='127.0.0.1',PORT=str(self.port),BUILTIN_STUN='0',BUILTIN_TURN='0',
            PUBLIC_DIR=str(self.public),DATA_DIR=str(self.home/'data'),VEYNELO_UPDATES_DIR=str(self.home/'updates'))
        if self.turn:settings.update(TURN_URLS=f'turn:127.0.0.1:{self.advertised_turn_port()}?transport=tcp',TURN_SECRET=self.secret)
        self.host=subprocess.Popen([self.server],env={**self.env,**settings},cwd=self.home,stdout=self.log,stderr=subprocess.STDOUT)
        for _ in range(60):
            if self.host.poll() is not None:break
            try:
                with urllib.request.urlopen(self.origin+'/api/ready',timeout=.5) as r:
                    if r.status==200:return
            except OSError:time.sleep(.07)
        raise RuntimeError('Rust host unavailable')
    def stop_host(self):
        terminate(self.host)
    def __exit__(self,*args):
        self.stop_host()
        self.stop_turn()
        self.log.close()
        self.tmp.cleanup()
