"""Independent screen-audio measurements for the .41 two-audio-MID contract."""
import subprocess

PROGRAM = r"""async role=>{
  const pc=[...__qaPeers].find(p=>p.connectionState==='connected');
  const [voice,display]=pc.getTransceivers().filter(t=>t.receiver.track.kind==='audio');
  if(!voice||!display||voice.mid==null||display.mid==null||voice.mid===display.mid)throw Error('Audio MID contract');
  const report=await pc.getStats();
  const stats=[...report.values()].find(x=>x.type===role+'-rtp'&&x.mid===display.mid&&x.kind==='audio');
  if(!stats)throw Error('No display audio RTP report');
  const {timestamp,bytesSent,bytesReceived,packetsReceived,packetsSent,packetsLost,totalAudioEnergy,
    concealedSamples,silentConcealedSamples,totalSamplesReceived,jitterBufferDelay,jitterBufferEmittedCount}=stats;
  const enc=t=>{const e=t.sender.getParameters().encodings?.[0];
    return {kbps:e?.maxBitrate!=null?e.maxBitrate/1000:undefined,priority:e?.priority,network:e?.networkPriority}};
  const video=pc.getTransceivers().find(t=>t.sender.track?.kind==='video');
  const player=document.querySelector('#screenStage video');
  return {timestamp,codec:report.get(stats.codecId)?.mimeType,
    bytesSent,bytesReceived,packetsReceived,packetsSent,packetsLost,totalAudioEnergy,
    concealedSamples,silentConcealedSamples,totalSamplesReceived,jitterBufferDelay,jitterBufferEmittedCount,
    ...(role==='outbound'?{caps:{speech:enc(voice),program:enc(display),video:enc(video)}}:{
      player:!!player&&!player.paused&&!player.muted&&player.volume>0,
      matched:display.receiver.track===player?.srcObject?.getAudioTracks()?.[0]})};
}"""


def program_voice():
    """Generate a different voice from the call, in memory. No recorded audio."""
    return subprocess.run(['ffmpeg','-nostdin','-loglevel','error','-f','lavfi','-i',
        'flite=text=This tab contains a separate narration track from the meeting. '
        'We are scrolling through a document and measuring whether the sound stays in time. '
        'The screen contains an image and a page of writing with fine print.:voice=rms',
        '-af','aresample=48000,silenceremove=start_periods=1:start_threshold=-48dB:stop_periods=-1:stop_duration=0.14:stop_threshold=-48dB',
        '-ac','1','-c:a','pcm_s16le','-f','wav','pipe:1'],check=True,stdout=subprocess.PIPE).stdout


def snapshot(sender,receiver):
    return (sender.evaluate(PROGRAM,'outbound'),receiver.evaluate(PROGRAM,'inbound'))


def metrics(before, after):
    first, x = before
    last, y = after
    def delta(k):
        if k in x and k in y:
            return y[k]-x[k]
    sent=last['bytesSent']-first['bytesSent']
    tx=last['timestamp']-first['timestamp']
    rx=delta('timestamp')
    packets=delta('packetsReceived')
    samples=delta('totalSamplesReceived')
    lost=delta('packetsLost')
    hidden=delta('concealedSamples')
    count=delta('jitterBufferEmittedCount')
    # Never infer lip sync from the network jitter buffer.
    return dict(codec=y.get('codec'),playing=x['player'] and y['player'],
          trackMatched=x['matched'] and y['matched'],capsStart=first['caps'],capsEnd=last['caps'],
          sendKbps=round(8*sent/tx,2) if tx else None,receivedKbps=round(8*delta('bytesReceived')/rx,2) if rx else None,
          packets=packets,lost=lost,lossPct=round(lost*100/(lost+packets),3) if lost is not None and packets else None,
          samples=samples,concealed=hidden,concealedPct=round(hidden*100/samples,3) if samples and hidden is not None else None,
          silentConcealed=delta('silentConcealedSamples'),
          jitterBufferMs=round(1000*delta('jitterBufferDelay')/count,2) if count else None,
          energy=round(delta('totalAudioEnergy'),8) if delta('totalAudioEnergy') is not None else None)
