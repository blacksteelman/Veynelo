// Encode a selected fragment as PCM WAV: deterministic duration, no encoder dependency.
export function trimWav(buffer, start, end) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end > buffer.duration + .001) throw Error('Выбери начало и конец внутри записи.');
  if (end - start > 30.5) throw Error('Фрагмент должен быть не длиннее 30 секунд.');
  const first = Math.floor(start * buffer.sampleRate), last = Math.min(buffer.length, Math.ceil(end * buffer.sampleRate));
  const channels = Math.min(2, buffer.numberOfChannels), count = last - first;
  if (!channels || count <= 0) throw Error('Фрагмент пустой.');
  const bytes = new ArrayBuffer(44 + count * channels * 2), view = new DataView(bytes);
  const text = (at, value) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, bytes.byteLength - 8, true); text(8, 'WAVE'); text(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true); view.setUint32(28, buffer.sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true); view.setUint16(34, 16, true); text(36, 'data'); view.setUint32(40, bytes.byteLength - 44, true);
  const data = Array.from({length: channels}, (_, i) => buffer.getChannelData(i));
  for (let i = 0; i < count; i++) for (let c = 0; c < channels; c++) {
    const sample = Math.max(-1, Math.min(1, data[c][first + i] || 0));
    view.setInt16(44 + (i * channels + c) * 2, sample * (sample < 0 ? 32768 : 32767), true);
  }
  return new Blob([bytes], {type: 'audio/wav'});
}
