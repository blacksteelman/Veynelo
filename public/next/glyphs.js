import {icon} from './icons.js';
import {move,easing,milliseconds} from './move.js';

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
  move(slash,'toggle',[{strokeDashoffset:start},{strokeDashoffset:target+'px'}],{kind:'icon'});
  move(svg,'glyph',[{scale:'1',rotate:'0deg'},{scale:'.86',rotate:muted?'-6deg':'5deg',offset:.28},{scale:'1',rotate:'0deg'}],{kind:'icon',curve:easing.icon});
}
