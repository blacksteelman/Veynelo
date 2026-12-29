"""Explicit opt-in public GET comparison with official .41.
No discovery, credentials, script execution, registration or write endpoints.
Uses the normal trusted HTTPS stack of the environment, which can be proxied.
"""
import argparse,hashlib,ssl,urllib.request,datetime,json
from pathlib import Path
from urllib.parse import urlsplit

origin='https://veynelo.ru'
class SameAddress(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        raise ValueError('Cannot verify a redirected response')

def compare(baseline):
    context=ssl.create_default_context()
    assert context.check_hostname and context.verify_mode==ssl.CERT_REQUIRED
    client=urllib.request.build_opener(SameAddress(),urllib.request.HTTPSHandler(context=context))
    fetched=[]
    def get(path,limit,small=False):
        request=urllib.request.Request(origin+path,headers={'Accept-Encoding':'identity'},method='GET')
        with client.open(request,timeout=20) as reply:
            assert reply.status==200 and reply.url==origin+path and urlsplit(reply.url).hostname=='veynelo.ru'
            result=bytearray()
            digest=hashlib.sha256()
            total=0
            while chunk:=reply.read(65536):
                total+=len(chunk)
                if total>limit:raise ValueError('Larger than approved version')
                digest.update(chunk)
                if small:result+=chunk
            fetched.append(dict(path=path,status=reply.status,bytes=total,sha256=digest.hexdigest()))
        return json.loads(result) if small else digest.hexdigest()
    now=datetime.datetime.now(datetime.timezone.utc).isoformat()
    ready=get('/api/ready',8192,True)
    assert ready.get('ready') and ready.get('preferredOrigin')==origin and ready.get('version')=='17.0.41'
    manifest=get('/updates/v17/latest.json',8192,True)
    exe=baseline/'Windows/VEYNELO.exe'
    expected=hashlib.sha256(exe.read_bytes()).hexdigest()
    assert expected=='49b1718ff66f5cc77aa465633135ff2ec82f34d4d7e09e9b5fa2d98c194681da'
    assert manifest.get('version')=='17.0.41' and manifest.get('sha256')==expected
    assert manifest.get('size')==exe.stat().st_size
    assert get('/updates/v17/17.0.41/VEYNELO.exe',exe.stat().st_size)==expected
    matched={}
    for route,name in [('/assets-v17.json','assets-v17.json'),('/sw.js','sw.js'),
                       ('/layout.js?v=17.0.41','layout.js'),('/','index.html')]:
        matched[name]=get(route,1024*1024)==hashlib.sha256((baseline/'public'/name).read_bytes()).hexdigest()
    return dict(readAtUTC=now,origin=origin,method='Public HTTPS GET only',verifiedUsingSystemTrust=True,
      tlsPeerScope='Environment network may use a trusted intermediary. Not a direct certificate chain inspection.',
      version=ready['version'],ready=True,preferredOrigin=origin,manifestAndWindowsFileMatch=True,
      ed25519Scope='The installer verifies the actual channel against the server key on the host, not here.',
      initialFileMatches=matched,responses=fetched)

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--published',action='store_true',required=True)
    cli.add_argument('baseline',type=Path)
    cli.add_argument('result',type=Path)
    args=cli.parse_args()
    if not __debug__ or args.result.exists():raise SystemExit('Use a fresh output file and keep assertions enabled')
    report=compare(args.baseline)
    with args.result.open('x') as f:json.dump(report,f,indent=2)
    print(report['version'],report['initialFileMatches'])
