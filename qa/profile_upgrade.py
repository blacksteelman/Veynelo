"""Exercise the packaged Rust address utility on synthetic user settings.
Only a credential-free GET to the allow-listed readiness URL may leave this test.
Never uses a real home directory or user profile.
"""
import json,os,sys,secrets,subprocess,tempfile
from pathlib import Path

old='http://5.16.20.122'
new='https://veynelo.ru'
other='https://chat.example.org'
def exercise(command,output):
    exe=Path(command).resolve(strict=True)
    report={'credentialsInReport':False}
    with tempfile.TemporaryDirectory() as tmp:
        root=Path(tmp)
        app=root/'Roaming'/'Voxora'
        app.mkdir(parents=True)
        env={k:v for k,v in os.environ.items() if k in ['PATH','HTTPS_PROXY','HTTP_PROXY','https_proxy','http_proxy','NO_PROXY','SSL_CERT_FILE','SSL_CERT_DIR','SystemRoot']}
        env.update(HOME=str(root),APPDATA=str(app.parent),LOCALAPPDATA=str(root/'Local'))
        def call(mode,*args,ok=True):
            r=subprocess.run([str(exe),mode,*map(str,args)],capture_output=True,cwd=root,env=env,timeout=15,text=True)
            if ok and r.returncode:raise RuntimeError(r.stderr[:140])
            return r
        # Keys match Electron 16 desktop/main.mjs preferencesFile and data shapes.
        settings={'serverUrl':old,'serverChosen':True,'serverFallbacks':[other,old],
                  'serverSeen':{old:1000,new:900,other:500},'closeToTray':False,'notifications':True,
                  'startMinimized':True,'servers':[{'name':'Основной','url':old},{'name':'Команда','url':other}],
                  'personal':{'session':secrets.token_hex(32),'theme':'olive','note':old}}
        paths={'desktop-preferences.json':settings,
               'connection.json':{'url':'https://5.16.20.122:443','mode':'remote','label':old,'apiUrl':old+'/api',
                                  'wsUrl':'ws://5.16.20.122/events','eventsUrl':old+'/api/events','updateUrl':old+'/updates/v17/latest.json'},
               'servers.json':['https://5.16.20.122:10443',other],
               'profile.json':{'url':old,'name':'Мирон','member':secrets.token_hex(32)}}
        initial={n:json.dumps(v,ensure_ascii=False).encode() for n,v in paths.items()}
        for name,data in initial.items():(app/name).write_bytes(data)
        def snap():return {name:(app/name).read_bytes() for name in initial}
        assert '2' in call('--check',app).stdout and initial==snap()
        report['dryRun']=True
        # Refuse to partially migrate malformed settings.
        prefs=app/'desktop-preferences.json'
        prefs.write_bytes(initial[prefs.name][:-1])
        bad=snap()
        assert call('--startup',ok=False).returncode and bad==snap()
        prefs.write_bytes(initial[prefs.name])
        report['malformedNoWrites']=True
        # Require system TLS, hostname, 17.x JSON, no redirects. No write to the server.
        result=call('--startup',ok=False)
        if result.returncode:
            assert snap()==initial
            report.update(tlsGate='failed-closed',unverifiedNoWrites=True)
            print(result.stderr[:120],flush=True)
        else:
            after=snap()
            migrated=json.loads(after[prefs.name])
            assert migrated=={**settings,'serverUrl':new,'serverFallbacks':[other,new],
              'serverSeen':{new:1000,other:500},'servers':[{'name':'Основной','url':new},{'name':'Команда','url':other}]}
            assert json.loads(after['connection.json'])=={**paths['connection.json'],'url':new,'apiUrl':new+'/api',
                    'eventsUrl':new+'/api/events','wsUrl':'wss://veynelo.ru/events','updateUrl':new+'/updates/v17/latest.json'}
            assert all(initial[n]==after[n] for n in ['servers.json','profile.json'])
            assert '0' in call('--startup').stdout and snap()==after
            report.update(tlsGate='accepted by platform',migratedFiles=2,unchangedThirdParty=True,
                    preservedUnknownProfileBytes=True,preservedSettingsAndNestedOpaqueValue=True,
                    earlierSeenMerged=True,secondStartupNoOp=True,checkedPaths=['HTTP','HTTPS','SSE','API','WS','updates'])
            prefs.write_bytes(after[prefs.name]+b' ')
            changed=snap()
            assert call('--restore',app,ok=False).returncode and changed==snap()
            report['newerEditsProtected']=True
            prefs.write_bytes(after[prefs.name])
            call('--restore',app)
            assert snap()==initial
            report['byteExactRollback']=True
    Path(output).write_text(json.dumps(report,indent=2)+'\n')
    print(report)
    assert report.get('byteExactRollback')

if __name__=='__main__':
    if len(sys.argv)!=4 or sys.argv[-1]!='--verify-official':
        sys.exit('Usage: profile_upgrade.py <binary> <report.json> --verify-official')
    exercise(sys.argv[1],sys.argv[2])
