import {icon} from './icons.js';
import {contours,snap} from './transport-frames.js';
import {move,milliseconds,cancelOn,easing} from './move.js';

// Keep the same SVG and hit target while PTT toggles. The slash can reverse
// from its current position without starting the whole microphone again.
export function audioGlyph(key,muted) {
  return icon(key).replace('</svg>',`<path class="vn-slash" d="M3 3L21 21" pathLength="1" stroke-dasharray="1 2" stroke-dashoffset="${muted?'0':'1.12'}" stroke-width="2.4"/></svg>`);
}
export function switchGlyph(button,key,muted) {
  const svg=button.querySelector('svg');
  const slash=svg?.querySelector('.vn-slash');
  if(!slash){if(svg)svg.outerHTML=audioGlyph(key,muted);return;}
  const target=muted?'0':'1.12';
  if(slash.getAttribute('stroke-dashoffset')===target)return;
  const canMove=milliseconds('icon')>0;
  const start=canMove?getComputedStyle(slash).strokeDashoffset:target;
  slash.setAttribute('stroke-dashoffset',target);
  if(!canMove)return;
  move(slash,'toggle',[{strokeDashoffset:start},{strokeDashoffset:target+'px'}],{kind:'icon',curve:easing.icon});
  gesture(svg,muted);
}

const flick=[-1,1].map(d=>snap.map(([scale,angle])=>({scale:String(scale),rotate:angle*d+'deg'})));
function gesture(svg,forward){
  move(svg,'glyph',flick[Number(Boolean(forward))],{kind:'icon',curve:'linear'});
}

// Two closed paths always have the same topology. Current Chromium and
// WebView2 accept d as a presentation property. Older engines get the final
// accessible glyph immediately. An interruption starts at the in-flight pose.
const transition=new WeakMap();
const frame=path=>({d:`path("${path}")`});
export function transportLabel(button,paused){
  const label=paused?'Продолжить показ':'Пауза';
  let drawing=button.querySelector('path[data-transport]');
  const to=paused?contours.length-1:0;
  if(drawing&&drawing.dataset.transport===String(to))return;
  button.title=label;
  button.setAttribute('aria-label',label);
  if(!drawing){
    button.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true" class="vx-g" fill="currentColor" stroke="currentColor"
      stroke-width="1.3" stroke-linejoin="round"><path fill="currentColor" stroke="currentColor" data-transport="${to}" d="${contours[to]}"/></svg><span>${label}</span>`;
    return;
  }
  button.querySelector('span').textContent=label;
  const previous=transition.get(drawing);
  const progress=previous?.animation.effect.getComputedTiming().progress;
  const from=progress!=null?Math.round(previous.from+(previous.to-previous.from)*progress):Number(drawing.dataset.transport);
  drawing.dataset.transport=String(to);
  drawing.setAttribute('d',contours[to]);
  cancelOn(drawing,'transport');
  const ms=milliseconds('icon');
  if(!ms||!button.offsetHeight||from===to)return;
  const svg=drawing.ownerSVGElement;
  gesture(svg,paused);
  if(!globalThis.CSS?.supports?.('d',frame(contours[0]).d))return;
  const frames=contours.slice(Math.min(from,to),Math.max(to,from)+1).map(frame);
  if(to<from)frames.reverse();
  let animation;
  animation=move(drawing,'transport',frames,{duration:Math.round(ms*Math.max(.35,Math.abs(to-from)/(contours.length-1))),curve:'linear',
    done:()=>{if(transition.get(drawing)?.animation===animation)transition.delete(drawing);}});
  if(animation)transition.set(drawing,{animation,from,to});
}
