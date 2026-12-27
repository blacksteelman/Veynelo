// Stereo PCM from the opt-in native application capture. Keep at most 96 ms
// (48 kHz). On overload keep the most recent samples, never reset a whole queue.
// The audio thread never touches DOM, network or timers.
class ProcessAudioProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    const rate = globalThis.sampleRate || 48000;
    this.startAt = Math.ceil(rate * .012);
    this.capacity = Math.ceil(rate * .096);
    this.left = new Float32Array(this.capacity);
    this.right = new Float32Array(this.capacity);
    this.read = this.write = this.count = 0;
    this.a = this.b = 0;
    this.playing = false;
    this.fade = 0;
    this.port.onmessage = ({data}) => {
      if (!(data instanceof ArrayBuffer) || data.byteLength < 4) return;
      const bytes = new DataView(data);
      const total = Math.floor(bytes.byteLength / 4);
      const n = Math.min(total, this.capacity);
      const skip = Math.max(0, this.count + n - this.capacity);
      if (skip) {
        this.read = (this.read + skip) % this.capacity;
        this.count -= skip;
        this.fade = 32;
      }
      let pos = this.write;
      for (let i = total-n; i < total; i++) {
        this.left[pos] = bytes.getInt16(i*4,true) / 32768;
        this.right[pos] = bytes.getInt16(i*4+2,true) / 32768;
        if (++pos >= this.capacity) pos = 0;
      }
      this.write = pos;
      this.count += n;
    };
  }
  process(_inputs,outputs) {
    const left = outputs[0]?.[0], right = outputs[0]?.[1];
    if (!left || !right) return true;
    if (!this.playing && this.count >= this.startAt) {
      this.playing = true;
      this.fade = 32;
    }
    const n = this.playing ? Math.min(left.length,this.count) : 0;
    for (let i = 0; i < n; i++) {
      const a = this.left[this.read], b = this.right[this.read];
      const blend = this.fade ? this.fade-- / 32 : 0;
      left[i] = this.a = a + (this.a-a)*blend;
      right[i] = this.b = b + (this.b-b)*blend;
      if (++this.read >= this.capacity) this.read = 0;
    }
    this.count -= n;
    if (n < left.length) {
      this.playing = false;
      for (let i=n; i < left.length; i++) {
        const gain = Math.max(0,1-(i-n+1)/32);
        left[i] = this.a*gain;
        right[i] = this.b*gain;
      }
      this.a = left[left.length-1];
      this.b = right[right.length-1];
    }
    return true;
  }
}
registerProcessor('voxora-process-audio',ProcessAudioProcessor);
