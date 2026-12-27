"""Mixed release interoperability. Both clients talk to one stock .41 server.

For the legacy client only, same-origin static requests are fulfilled by a
second stock .41 instance pointed at the baseline tree. API, signalling, TURN
and media always use the first fixture. No stubs, credentials or SDP in JSON.
"""
import argparse,json,hashlib,subprocess
from pathlib import Path
from urllib.parse import urlsplit
from fixture import Fixture
from local import browser,open_lobby,create,join,wait_audio,send,until
from video_clients import instrumented,watch
from video_controls import screen_audio
from voice_checks import observe,begin_taps,end_taps

ORIGINAL='bc39dfbcb61191def9a983724758237f1911c12f8b1f1033e6a8ef507b1692f3'
def continuous_speech(path):
    subprocess.run(['ffmpeg','-y','-loglevel','error','-f','lavfi','-i',
        'flite=text=Welcome to the meeting where we can have a conversation and share a window. '
        'Please speak into the microphone while you read the instructions on the screen. :voice=slt',
        '-af','aresample=48000,silenceremove=start_periods=1:start_threshold=-48dB:stop_periods=-1:stop_duration=0.14:stop_threshold=-48dB',
        '-ac','1','-c:a','pcm_s16le',str(path)],check=True)

def legacy(page,host,old):
    def fetch(route):
        url=route.request.url
        if not url.startswith(host.origin+'/') or route.request.method!='GET':
            return route.continue_()
        name=urlsplit(url).path
        if name.startswith('/api/') or not (name=='/' or name.startswith('/room/') or
                 (old.public/name.lstrip('/')).is_file() and '..' not in name):
            return route.continue_()
        response=route.fetch(url=old.origin+url[len(host.origin):])
        try:route.fulfill(response=response)
        finally:response.dispose()
    page.route(host.origin+'/**',fetch)

CHECK=r"""async()=>{
 const pc=[...window.__qaPeers].find(x=>x.connectionState==='connected');
 if(!pc)return null;
 const desc=pc.localDescription;
 const lines=desc.sdp.split(/\r?\n/);
 const groups=lines.filter(l=>l.startsWith('a=group:BUNDLE ')).map(l=>l.trim().split(/\s+/).slice(1));
 const sections=desc.sdp.split(/(?:^|\r?\n)m=/).slice(1);
 const opts=sections.filter(s=>s.startsWith('audio ')).map(s=>{
    const mid=s.match(/^a=mid:([^\s]+)/m)?.[1];
    const pt=s.match(/^a=rtpmap:(\d+) opus\/48000/im)?.[1];
    const fmtp=s.split(/\r?\n/).find(l=>l.startsWith('a=fmtp:'+pt+' '))||'';
    return {mid,pt,params:fmtp.slice(fmtp.indexOf(' ')+1).split(';').map(x=>x.trim()).sort().join(';'),
         interval:s.match(/^a=ptime:(\d+)/m)?.[1],max:s.match(/^a=maxptime:(\d+)/m)?.[1]}
 });
 const pair=opts.length===2&&groups.some(g=>opts.every(a=>g.includes(a.mid)));
 const shared=!!(pair&&opts[0].pt&&opts[0].pt===opts[1].pt);
 const conflict=shared&&['params','interval','max'].some(k=>opts[0][k]!==opts[1][k]);
 const stats=await pc.getStats();
 const tracks=[];
 for(const [i,t] of pc.getTransceivers().filter(t=>t.receiver.track.kind==='audio').entries()){
   const byType=kind=>[...stats.values()].find(r=>r.type===kind+'-rtp'&&r.kind==='audio'&&r.mid===t.mid);
   const a=byType('inbound'),b=byType('outbound');
   tracks.push({role:i?'display':'voice',rx:a?.packetsReceived||0,tx:b?.packetsSent||0,
     enabled:t.sender.track?.enabled,rxBytes:a?.bytesReceived,
     sentEnergy:stats.get(b?.mediaSourceId)?.totalAudioEnergy,
     lost:a?.packetsLost,energy:a?.totalAudioEnergy,codec:stats.get(a?.codecId)?.mimeType,
     ceiling:t.sender.getParameters().encodings?.[0]?.maxBitrate,
     dtxOption:'dtx' in (t.sender.getParameters().encodings?.[0]||{}),
     fecOffered:/useinbandfec=1/.test(opts[i]?.params||'')});
 }
 const video=[...stats.values()].find(x=>x.type==='inbound-rtp'&&x.kind==='video');
 const players=[...__sounds].filter(p=>!p.autoplay&&p.srcObject).map(p=>({
     paused:p.paused,muted:p.muted,volume:Math.round(p.volume*100),
     source:pc.getReceivers().some(r=>r.track===p.srcObject.getAudioTracks()[0])?'remote':'processed'}));
 return {type:desc.type,shared,conflict,tracks,players,frames:video?.framesDecoded||0,video:stats.get(video?.codecId)?.mimeType};
}"""

def diff(a,b):
    result={'decoded':b['frames']-a['frames'],'trackDeltas':[]}
    for x,y in zip(a['tracks'],b['tracks']):
        delta={k:y[k]-x[k] for k in ['rx','tx']}
        for k in ['energy','sentEnergy','rxBytes']:
            if x.get(k) is not None and y.get(k) is not None:delta[k]=round(y[k]-x[k],8)
        result['trackDeltas'].append(delta)
    return result

def scenario(host,old,kinds,check,level=True):
    with browser(continuous_speech) as app:
        def prefs(k):
            p={'voxora-room-view':'compact'}
            if not level and k=='41':p['voxora-level-peers']='0'
            return p
        pair=[instrumented(app,prefs=prefs(k)) for k in kinds]
        for k,page in zip(kinds,pair):
            page.add_init_script(script=observe)
            page.set_default_timeout(21000)
            if k=='41':legacy(page,host,old)
        a,b=pair
        open_lobby(a,host.origin)
        create(a,title='Одна комната')
        join(b,a.url)
        for k,page in zip(kinds,pair):
            wait_audio(page,30000)
            assert page.evaluate("!!document.querySelector('#vnViews')")== (k=='next'),k
        row={'versions':kinds,'automaticGainOn41':level, 'initial':[p.evaluate(CHECK) for p in pair]}
        print(kinds,'audio',[(r['type'],r['shared'],r['conflict']) for r in row['initial']],flush=True)
        for i,p in enumerate(pair):
            msg=['Увидимся в 19','Буду к семи'][i]
            send(p,msg)
            recipient=pair[1-i]
            if not recipient.is_visible('#chatComposer'):recipient.click('#chatToggle')
            recipient.locator('#voxChatList').get_by_text(msg,exact=True).first.wait_for()
        for pg in pair:
            if pg.is_visible('#chatComposer'):pg.click('#chatToggle')
        row['roomChatBothWays']=True
        a.click('#shareScreen')
        a.select_option('[data-screen-quality]','720')
        a.select_option('[data-screen-fps]','30')
        def check_field(name):
            selector='['+name+']'
            if not a.is_checked(selector):
                a.locator('label:has('+selector+')').first.click()
            assert a.is_checked(selector)
        check_field('data-share-audio')
        if kinds[0]=='next':check_field('data-system-audio')
        a.click('.screen-options-modal [data-screen-start]')
        watch(a)
        watch(b)
        if kinds[0]=='next':
            until(b,"async()=>!!(await ("+screen_audio+")()).incoming.length",timeout=18000)
        begin_taps(pair)
        start=[p.evaluate(CHECK) for p in pair]
        row['playback']=[]
        for elapsed in (1600,2000,4600):
            b.wait_for_timeout(elapsed)
            row['playback'].append([p.evaluate(CHECK)['players'] for p in pair])
        final=[p.evaluate(CHECK) for p in pair]
        row['duringAudio']=end_taps(pair)
        deltas=[diff(x,y) for x,y in zip(start,final)]
        print(kinds,'deltas',deltas,flush=True)
        assert all(min(d['trackDeltas'][0]['tx'],d['trackDeltas'][0]['rx'])>0 for d in deltas)
        assert deltas[1]['decoded']>0
        if kinds[0]=='next':assert deltas[1]['trackDeltas'][1]['rx']>0
        row.update(media=final,deltas=deltas)
        a.click('#shareScreen')
        for pg in pair:until(pg,"()=> !document.querySelector('#screenStage video') && !!document.querySelector('#leave')")
        begin_taps(pair)
        b.wait_for_timeout(3100)
        row["afterAudio"]=end_taps(pair)
        voice=diff(final[1],b.evaluate(CHECK))['trackDeltas'][0]
        assert voice['rx']>0
        row['voiceAfterStop']=voice
        row['afterStopPlayers']=[p.evaluate(CHECK)['players'] for p in pair]
        row['errors']=len(a.faults)+len(b.faults)
        assert not row['errors']
        for p in (b,a):p.click('#leave')
        if check:
            for i,(kind,x,y) in enumerate(zip(kinds,row['initial'],final)):
                if kind=='next':
                    assert not x['conflict'] and not y['conflict']
                    assert y['tracks'][0]['ceiling'] and y['tracks'][0]['fecOffered']
                # The unmodified receiver's gain switch can suspend playback.
                # Capture those samples too. Require full coverage in the
                # manual-gain control and on every updated client.
                if kind=='41' and level:continue
                for sample in [row['duringAudio'][i],row['afterAudio'][i]]:
                    assert sample['rms']>.0001 and sample['signal']>0,sample
                    assert not sample['paused'] and not sample['muted'] and not sample['missing'],sample
        return row

if __name__=='__main__':
    arg=argparse.ArgumentParser()
    arg.add_argument('output',type=Path)
    arg.add_argument('--baseline',type=Path,required=True)
    arg.add_argument('--public',type=Path,default=Path(__file__).resolve().parents[1]/'public')
    arg.add_argument('--cases',nargs='+',default=['next/next','next/41','41/next'])
    arg.add_argument('--legacy-manual-gain',action='store_true')
    arg.add_argument('--observe-only',action='store_true')
    x=arg.parse_args()
    assert hashlib.sha256((x.baseline/'app.js').read_bytes()).hexdigest()==ORIGINAL
    results=[]
    with Fixture(public=x.baseline,turn=False) as old:
        for case in x.cases:
            pair=case.split('/')
            assert len(pair)==2 and all(k in ('41','next') for k in pair)
            with Fixture(public=x.public) as host:
                results.append(scenario(host,old,pair,not x.observe_only,not x.legacy_manual_gain))
                x.output.write_text(json.dumps(results,indent=1,ensure_ascii=False)+'\n')
