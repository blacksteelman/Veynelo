// The player and the settings surface use the same default, including
// immediately after a per-section reset and before the first playback.
export const volumeDefault=80;
export function programVolume(value) {
  if(value==null||value===''||!['number','string'].includes(typeof value))return volumeDefault;
  const n=Number(value);
  return Number.isFinite(n)&&n>=0&&n<=100?Math.round(n):volumeDefault;
}
export function readVolume() {
  try{return programVolume(localStorage.getItem('voxora-screen-volume'));}
  catch{return volumeDefault;}
}
export function readShare() {
  try{
    const record=JSON.parse(localStorage.getItem('voxora-screen-options'));
    return record&&typeof record==='object'&&!Array.isArray(record)?record:{};
  }catch{return {};}
}
