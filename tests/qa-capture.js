// Synthetic media only. Not shipped with the application.
export async function captureScreen(options={}) {
  const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;
  const context=canvas.getContext('2d');const stream=canvas.captureStream(20);
  let audioContext;
  if(options.audio){audioContext=new AudioContext();await audioContext.resume();const oscillator=audioContext.createOscillator(),gain=audioContext.createGain(),output=audioContext.createMediaStreamDestination();gain.gain.value=.0001;oscillator.frequency.value=440;oscillator.connect(gain);gain.connect(output);oscillator.start();stream.addTrack(output.stream.getAudioTracks()[0]);}
  const timer=setInterval(()=>{if(stream.getVideoTracks()[0].readyState!=='live'){clearInterval(timer);audioContext?.close();return;}context.fillStyle='#24343f';context.fillRect(0,0,1280,720);context.fillStyle='#a1ddc1';context.font='44px sans-serif';context.fillText('Voxora 5.9 · independent screen audio',70,140);context.font='24px monospace';context.fillText(new Date().toISOString(),70,210);},100);
  return stream;
}
