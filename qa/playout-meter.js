// QA only. Three real browser taps and a local 80 ms delay for calibration.
// Record a block envelope, never transfer the underlying PCM.
class PlayoutMeter extends AudioWorkletProcessor {
  constructor() {
    super();
    this.rows = [];
  }
  process(inputs) {
    this.rows.push(currentFrame);
    for (let i=0; i<4; ++i) {
      const samples = inputs[i]?.[0];
      let sum = 0;
      if (samples) for (let j=0; j<samples.length; ++j) sum += samples[j]*samples[j];
      this.rows.push(Math.sqrt(sum / (samples?.length || 1)));
    }
    if (this.rows.length === 125) {
      this.port.postMessage(this.rows);
      this.rows = [];
    }
    return true;
  }
}
registerProcessor('qa-playout-meter',PlayoutMeter);
