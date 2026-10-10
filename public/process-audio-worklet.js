// Bounded 250ms stereo PCM ring. Native capture never plays through the local speakers.
class ProcessAudioProcessor extends AudioWorkletProcessor {
  constructor(){super();this.left=new Float32Array(12000);this.right=new Float32Array(12000);this.read=0;this.write=0;this.count=0;
    this.port.onmessage=event=>{const bytes=new DataView(event.data),frames=Math.floor(bytes.byteLength/4);
      if(this.count+frames>this.left.length){this.read=this.write;this.count=0;}
      const start=Math.max(0,frames-this.left.length);
      for(let i=start;i<frames;i++){this.left[this.write]=bytes.getInt16(i*4,true)/32768;this.right[this.write]=bytes.getInt16(i*4+2,true)/32768;this.write=(this.write+1)%this.left.length;this.count++;}
    };
  }
  process(_inputs,outputs){const channels=outputs[0];for(let i=0;i<channels[0].length;i++){
    const available=this.count>0;channels[0][i]=available?this.left[this.read]:0;channels[1][i]=available?this.right[this.read]:0;
    if(available){this.read=(this.read+1)%this.left.length;this.count--;}
  }return true;}
}
registerProcessor('voxora-process-audio',ProcessAudioProcessor);
