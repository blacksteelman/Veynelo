"""Real WebRTC via the local TURN. Synthetic Chromium monitor and generated speech.
Preserve encoded/decoded counters, never offers, track IDs, IPs or TURN credentials.
"""
import os,time,json,statistics,argparse
from pathlib import Path
from local import browser,client,open_lobby,join,create,until,wait_audio

# Retain references to real peer connections created by the UI so QA can read stats.
# No substitute transport, no replacement of any media stream or metric.
instrument = """()=>{
  const Native = window.RTCPeerConnection;
  window.__qaPeers = new Set();
  window.RTCPeerConnection = class extends Native {
    constructor(...args){
      super(...args);window.__qaPeers.add(this);
      this.addEventListener('connectionstatechange',()=>{
        if(this.connectionState==='closed')window.__qaPeers.delete(this);
      });
    }
  };
}"""
capture = """async direction=>{
  const v=document.querySelector('#screenStage .screen-video-wrap video') || document.querySelector('#screenStage video');
  const playback=v?.getVideoPlaybackQuality?.(), track=v?.srcObject?.getVideoTracks()[0];
  const settings=track?.getSettings()||{};
  const out={player:{mediaWidth:v?.videoWidth,mediaHeight:v?.videoHeight,time:v?.currentTime,
    playFrames:playback?.totalVideoFrames,playDropped:playback?.droppedVideoFrames,
    displaySurface:settings.displaySurface,frameRate:settings.frameRate,
    sourceWidth:settings.width,sourceHeight:settings.height,
    audioTracks:v?.srcObject?.getAudioTracks().filter(t=>t.readyState==='live'&&!t.muted).length},
    peers:[],captureToPresentationMs:window.__sampleFrames||[]};
  for (const pc of __qaPeers) {
    if (pc.connectionState!=='connected')continue;
    const rep=await pc.getStats();
    const items=Array.from(rep.values());
    const v=items.find(x=>x.kind==='video'&&x.type===direction+'-rtp'&&(x.bytesReceived||x.bytesSent));
    if(!v) continue;
    const pair=rep.get(items.find(x=>x.type==='transport')?.selectedCandidatePairId);
    const peer=rep.get(v.remoteId);
    const keys=['frameWidth','frameHeight','framesPerSecond','packetsSent','packetsReceived','packetsLost',
      'bytesSent','bytesReceived','framesEncoded','framesDecoded','framesReceived','framesDropped','keyFramesDecoded',
      'totalEncodeTime','totalDecodeTime','jitter','jitterBufferDelay','jitterBufferEmittedCount','freezeCount',
      'qualityLimitationReason','targetBitrate','encoderImplementation','decoderImplementation',
      'powerEfficientEncoder','powerEfficientDecoder','timestamp','nackCount','pliCount','retransmittedPacketsSent'];
    const details=Object.fromEntries(keys.filter(k=>v[k]!=null).map(k=>[k,v[k]]));
    out.peers.push({...details,codec:rep.get(v.codecId)?.mimeType,remoteLost:peer?.packetsLost,
      route:rep.get(pair?.localCandidateId)?.candidateType, rtt:pair?.currentRoundTripTime,
      availableOutgoingBitrate:pair?.availableOutgoingBitrate});
  }
  return out;
}"""
# Chromium exposes captureTime only for some RTP senders/receivers. Never derive
# one-way latency by just halving RTT.
measure_frames="""(limit=100)=>{
    const player=document.querySelector('#screenStage video');
    if(!player?.requestVideoFrameCallback)return;
    const timings=window.__sampleFrames=[];
    const collect=(now,meta)=>{
      if(Number.isFinite(meta.captureTime) && Number.isFinite(meta.presentationTime) && meta.captureTime>0 && meta.presentationTime>=meta.captureTime) {
        timings.push(+(meta.presentationTime-meta.captureTime).toFixed(2));
      }
      if(window.__sampleFrames===timings && timings.length<(limit||100) && player.isConnected && !player.paused) player.requestVideoFrameCallback(collect);
    };
    player.requestVideoFrameCallback(collect);
}"""
def summaries(initial,final,at):
    output=[]
    for start,end in zip(initial['peers'],final['peers']):
        elapsed=(end['timestamp']-start['timestamp'])/1000
        assert elapsed>0
        y={'seconds':round(elapsed,2),'codec':end.get('codec'),'height':end.get('frameHeight'),'width':end.get('frameWidth')}
        def delta(key):
            return end[key]-start[key] if key in start and key in end else None
        def rate(key):
            return None if delta(key) is None else delta(key)/elapsed
        def scaled(val,scale=1):
            return round(val*scale,2) if val is not None else None
        def average(field,count):
            value,n=delta(field),delta(count)
            return scaled(value/n,1000) if value is not None and n else None
        outgoing=at=='outbound'
        fields=['bytesSent','framesEncoded','totalEncodeTime','packetsSent','remoteLost'] if outgoing else ['bytesReceived','framesDecoded','totalDecodeTime','packetsReceived','packetsLost']
        size,frames,cost,packets,loss=fields
        y.update({'fps':scaled(rate(frames)),'mbps':scaled(rate(size),8e-6),
          'packets':delta(packets),'lost':delta(loss),'rttMs':scaled(end.get('rtt'),1000),
          'droppedFrames':delta('framesDropped'),'codecMs':average(cost,frames),'jitterBufferMs':average('jitterBufferDelay','jitterBufferEmittedCount'),
          'captureToPresentationMsMedian':statistics.median(final['captureToPresentationMs']) if final['captureToPresentationMs'] else None,
          'renderDropped':final['player'].get('playDropped',0)-initial['player'].get('playDropped',0)})
        output.append(y)
    return output

def instrumented(app,**opts):
    p=client(app,**opts)
    p.add_init_script(script="("+instrument+")()")
    return p

def start(p,height,rate,audio=False,codec='auto'):
    p.click('#shareScreen')
    p.wait_for_selector('.screen-options-modal')
    p.select_option('[data-screen-quality]',str(height))
    p.select_option('[data-screen-fps]',str(rate))
    p.select_option('[data-screen-codec]',codec)
    if audio:p.locator('[data-share-audio]').check(force=True)
    p.click('.screen-options-modal [data-screen-start]')

PLAYER_STATE=r"""async()=>{
  const root=document.querySelector('#screenStage');
  const v=root?.querySelector('.screen-video-wrap video')||root?.querySelector('video');
  const track=v?.srcObject?.getVideoTracks()[0],source=track?.getSettings();
  const out={stageVisible:!!root?.getClientRects().length,
    collapsed:root?.classList.contains('screen-collapsed'),present:!!v,paused:v?.paused,
    ready:v?.readyState,network:v?.networkState,code:v?.error?.code,
    rendered:v?.getVideoPlaybackQuality?.().totalVideoFrames,width:v?.videoWidth,height:v?.videoHeight,time:v?.currentTime,
    live:track?.readyState,enabled:track?.enabled,muted:track?.muted,
    source:source?.displaySurface,sourceWidth:source?.width,sourceHeight:source?.height,
    playPrompt:!!root?.querySelector('[data-screen-play]')?.getClientRects().length,
    tab:document.visibilityState,links:[]};
  for(const pc of window.__qaPeers||[]){
    const summary={state:pc.connectionState,sent:0,received:0,encoded:0,decoded:0};
    for(const r of (await pc.getStats()).values()){
      if(r.kind!=='video')continue;
      if(r.type==='outbound-rtp'){summary.sent+=r.packetsSent||0;summary.encoded+=r.framesEncoded||0;}
      if(r.type==='inbound-rtp'){summary.received+=r.packetsReceived||0;summary.decoded+=r.framesDecoded||0;}
    }
    out.links.push(summary);
  }
  return out;
}"""
def watch(p):
    try:
        p.wait_for_selector('#screenStage:visible')
        # The stream can arrive after the stage is visible. An empty
        # srcObject is not proof that the preview has been switched off.
        # Use only the unambiguous action on the collapsed player. The
        # watch/hide toggle could hide a preview that's still loading.
        begin=p.locator('#screenStage.screen-collapsed [data-screen-start]:visible').first
        if begin.is_visible():begin.click()
        until(p,"""()=>{const v=document.querySelector('#screenStage .screen-video-wrap video')||
          document.querySelector('#screenStage video');
          return v?.videoWidth>0&&!v.paused&&v.currentTime>0}""",timeout=27000)
    except Exception:
        if not p.is_closed():
            try:print('PLAYER_STATE',json.dumps(p.evaluate(PLAYER_STATE)),flush=True)
            except Exception:print('No player snapshot',flush=True)
        raise

def scenario(origin,output,height=720,rate=30,seconds=9,viewers=2,codec='auto',audio=False,evidence=False):
    out=dict(profile=f'{height}p{rate}',seconds=seconds,viewers=viewers,
      device='Chromium virtual display and WAV microphone, coturn TCP loopback',requestedCodec=codec,virtualDeviceFpsOption=os.getenv('QA_CHROMIUM_FPS','default'))
    with browser() as app:
        presenter=instrumented(app)
        open_lobby(presenter,origin)
        create(presenter,title='Экран и звук')
        others=[]
        for name in ('Роман','Яна','Леонид','София')[:viewers]:
            receiver=instrumented(app)
            join(receiver,presenter.url,name)
            others.append(receiver)
            wait_audio(receiver,25000)
        until(presenter,'n=>[...__qaPeers].filter(pc=>pc.connectionState==="connected").length===n',timeout=26000,arg=viewers)
        print('voice ready',flush=True)
        start_time=time.monotonic()
        start(presenter,height,rate,audio,codec)
        presenter.wait_for_selector('#screenStage video',state='attached',timeout=15000)
        out['presenterReadyMs']=round(1000*(time.monotonic()-start_time))
        out['viewersReadyMsIncludingSequentialClicks']=[]
        for p in others:
            watch(p)
            p.evaluate(measure_frames)
            out['viewersReadyMsIncludingSequentialClicks'].append(round(1000*(time.monotonic()-start_time)))
        print('receiving',out['viewersReadyMsIncludingSequentialClicks'],flush=True)
        presenter.wait_for_timeout(2500)
        sample=lambda: [presenter.evaluate(capture,'outbound')]+[p.evaluate(capture,'inbound') for p in others]
        initial=sample()
        presenter.wait_for_timeout(seconds*1000)
        final=sample()
        out['sources']=initial
        out['sinks']=final
        out['sender']=summaries(initial[0],final[0],'outbound')
        out['receivers']=[summaries(i,f,'inbound') for i,f in zip(initial[1:],final[1:])]
        if evidence:
            out['panelSender']=presenter.evaluate("window.__voxoraDebug?.screenStats?.()")
            out['panelReceivers']=[p.evaluate("window.__voxoraDebug?.screenStats?.()") for p in others]
        print('measured',out['receivers'],flush=True)
        presenter.click('#shareScreen')
        presenter.wait_for_selector('#screenStage',state='hidden')
        for p in others:p.wait_for_selector('#screenStage',state='hidden')
        out['stoppedAll']=True
        out['jsErrors']=[error for p in [presenter,*others] for error in p.faults]
        Path(output).write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
        assert not out['jsErrors'] and len(out['sender'])==viewers
        assert all(len(group)==1 and group[0]['fps']>0 for group in out['receivers'])
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('origin');parser.add_argument('output')
    for key,value in (('height',720),('rate',30),('seconds',9),('viewers',2)):
        parser.add_argument('--'+key,type=int,default=value)
    parser.add_argument('--codec',default='auto')
    parser.add_argument('--audio',action='store_true')
    parser.add_argument('--evidence',action='store_true')
    scenario(**vars(parser.parse_args()))
