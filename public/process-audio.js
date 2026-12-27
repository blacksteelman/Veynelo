export async function attachApplicationAudio(stream, bridge, source) {
  const video = stream.getVideoTracks()[0];
  const requireLiveVideo = () => {
    if (video?.readyState !== 'live') throw new DOMException('Захват экрана завершён', 'AbortError');
  };
  requireLiveVideo();

  const context = new AudioContext({sampleRate:48000, latencyHint:'interactive'});
  let id = null;
  let unsubscribe = () => {};
  let stopped = false;
  let node;
  let track;
  const stopCapture = captureId => void bridge.stopApplicationAudio(captureId).catch(() => {});
  const stop = () => {
    if (stopped) return;
    stopped = true;
    video.removeEventListener('ended', stop);
    unsubscribe();
    if (id) stopCapture(id);
    node?.disconnect();
    track?.stop();
    void context.close().catch(() => {});
  };
  video.addEventListener('ended', stop, {once:true});
  const endAudio = () => {
    if (stopped) return;
    stop();
    track.dispatchEvent(new Event('ended'));
  };
  try {
    const destination = context.createMediaStreamDestination();
    track = destination.stream.getAudioTracks()[0];
    await context.audioWorklet.addModule('/process-audio-worklet.js');
    requireLiveVideo();
    node = new AudioWorkletNode(context,'voxora-process-audio',{
      numberOfInputs:0, numberOfOutputs:1, outputChannelCount:[2]
    });
    node.connect(destination);
    node.onprocessorerror = endAudio;
    await context.resume();
    requireLiveVideo();
    if (stopped) throw new DOMException('Захват звука завершён', 'AbortError');

    const pending = [];
    let remainder = new Uint8Array(0);
    const receive = packet => {
      if (stopped) return;
      if (packet.id !== id) {
        if (!id && pending.length < 4) pending.push(packet);
        return;
      }
      if (packet.ended) {
        endAudio();
        return;
      }
      const incoming = packet.pcm instanceof Uint8Array ? packet.pcm : new Uint8Array(packet.pcm);
      if (!remainder.length && incoming.byteLength % 4 === 0) {
        // Transfer an owned buffer. The native bridge may reuse its view.
        const buffer = incoming.slice().buffer;
        node.port.postMessage(buffer,[buffer]);
      } else {
        const combined = new Uint8Array(remainder.length + incoming.length);
        combined.set(remainder);
        combined.set(incoming,remainder.length);
        const size = combined.length - combined.length % 4;
        remainder = combined.slice(size);
        if (size) {
          const buffer = combined.buffer.slice(0,size);
          node.port.postMessage(buffer,[buffer]);
        }
      }
      bridge.ackApplicationAudio(id);
    };
    unsubscribe = bridge.onApplicationAudio(receive);
    const info = await bridge.startApplicationAudio(source);
    id = info.id;
    if (stopped) stopCapture(id);
    requireLiveVideo();
    pending.forEach(receive);
    if (stopped) throw new DOMException('Захват звука завершён', 'AbortError');
    stream.addTrack(track);
    return stop;
  } catch (error) {
    stop();
    throw error;
  }
}
