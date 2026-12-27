// Adapted from flohoeller/affectui · components/avatar-clean.tsx (MIT).
// No React runtime. Use the same grapheme and stable hue for every surface.
import {inks} from './inks.js';
import {escapeText} from './controls.js';
import {validAvatarSource} from '../avatar-storage.js';

const segmenter=globalThis.Intl?.Segmenter ? new Intl.Segmenter('ru',{granularity:'grapheme'}):null;
const letters=/[\p{L}\p{N}]/u;
const symbol=/\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
const suffix=/^(jr|sr|ii|iii|iv|vi|phd|md|esq)\.?$/i;
function split(text) {
  return segmenter ? Array.from(segmenter.segment(text),s=>s.segment) : Array.from(text);
}
export function initials(value) {
  const words=String(value??'').trim().split(/\s+/).filter(Boolean);
  if(!words.length)return '?';
  const lead=split(words[0])[0];
  if(symbol.test(lead)&&!letters.test(lead))return lead;
  const list=words.filter((w,i)=>!i||i!==words.length-1||!suffix.test(w))
    .map(w=>split(w).find(g=>letters.test(g))).filter(Boolean);
  if(!list.length)return lead||'?';
  return (list[0]+(list.length>1?list.at(-1):'')).toLocaleUpperCase('ru');
}
export function inkFor(name) {
  let h=7;
  for(const c of String(name??'').normalize('NFC').trim())h=(h*31+c.codePointAt(0))>>>0;
  return inks[h%inks.length];
}
export function inkStyle(name) {
  const {dim,bright}=inkFor(name);
  return `--vn-dye-light:${bright};--vn-dye-dark:${dim}`;
}
export function portraitContents(name,src='',lazy=false) {
  const fallback=`<span class="avatar-initials" dir="auto">${escapeText(initials(name))}</span>`;
  return fallback+(validAvatarSource(src)?`<img class="vn-portrait-image" alt="" draggable="false" decoding="async"${lazy?' loading="lazy"':''} src="${src}">`:'');
}
export function portrait(name,src='',status='',size=32) {
  const presence=['online','away','busy','offline'].includes(status)?status:'';
  const side=[20,24,32,40,48,56].includes(size)?size:32;
  return `<span class="vn-portrait" aria-hidden="true" data-presence="${presence}" style="--vn-face:${side}px;${inkStyle(name)}">${portraitContents(name,src,true)}</span>`;
}
export function installPortraits(doc=document) {
  // An image may fail to decode after the cached profile was evicted.
  // Keep initials in place until its source is decoded, including offline.
  for(const type of ['load','error'])doc.addEventListener(type,e=>{
    const img=e.target;
    if(img.classList?.contains('vn-portrait-image'))img.classList.toggle('is-ready',type==='load'&&img.naturalWidth>0);
  },true);
}
