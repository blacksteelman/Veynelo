// Shared screen scan for the audits: small text, faded or low-contrast text, service text (${…}, undefined, NaN)
// and buttons cut by a clipping parent. Returns the source of a function to run in the page.
// limit: smallest allowed font size in px; root: selector of the element to scan (default: the top dialog).
export const DEFAULT_ROOT=".modal-bg:last-of-type .modal,.modal-bg:last-of-type";
export const auditScan=(LIMIT=12,ROOT=DEFAULT_ROOT)=>`(()=>{const out=new Map();const root=document.querySelector(${JSON.stringify(ROOT)})||document.body;
  for(const el of root.querySelectorAll('*')){if(el.closest('svg'))continue;const own=[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());if(!own)continue;
    const r=el.getBoundingClientRect();if(!r.width||!r.height)continue;const cs=getComputedStyle(el);if(cs.visibility==='hidden'||+cs.opacity===0)continue;
    const fs=parseFloat(cs.fontSize);
    // Effective ink: text colour alpha times every ancestor's opacity. Placeholder-like hints below 55% read as "almost invisible".
    let ink=+(cs.color.match(/rgba?\\([^)]*?,\\s*([\\d.]+)\\)$/)||[])[1]||1;if(!/rgba/.test(cs.color)&&!/\\/\\s*[\\d.]+\\)/.test(cs.color))ink=1;
    for(let e=el;e&&e!==document.documentElement;e=e.parentElement)ink*=+getComputedStyle(e).opacity;
    const dim=ink>0&&ink<0.55&&!el.matches('.sound-favorite,[aria-hidden=true]');if(el.matches('.avatar-initials'))continue;
    // Contrast against the first solid background behind the text (skipped when an image/gradient is in the way).
    const rgb=c=>{const m=c.match(/[\\d.]+(?:e-?\\d+)?/g);if(!m)return null;const v=m.map(Number);/* color(srgb r g b / a) and friends use 0..1 channels */if(/^color\\(/.test(c)){const out=[v[0]*255,v[1]*255,v[2]*255];if(v.length>3)out.push(v[3]);return out;}return v;};
    const lum=([r,g,b])=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;};return .2126*f(r)+.7152*f(g)+.0722*f(b);};
    let bg=null;{let acc=[0,0,0],cover=0;for(let e=el;e;e=e.parentElement){const s=getComputedStyle(e);const c=rgb(s.backgroundColor),al=c?(c[3]===undefined?1:c[3]):0;if(c&&al>0){const k=al*(1-cover);acc=[acc[0]+c[0]*k,acc[1]+c[1]*k,acc[2]+c[2]*k];cover+=k;}if(cover>.97){bg=acc.map(v=>v/cover);break;}if(s.backgroundImage&&s.backgroundImage!=='none'){bg=cover>=.7?acc.map(v=>v/cover):null;break;}}}
    const fg=rgb(cs.color);let low=false,ratio=0;
    if(bg&&fg&&ink>=.55&&!el.matches('[aria-hidden=true],.sound-favorite')){const L1=lum(fg),L2=lum(bg);ratio=(Math.max(L1,L2)+.05)/(Math.min(L1,L2)+.05);low=ratio<2.6;}
    if(fs>=${LIMIT}&&!dim&&!low)continue;
    const name=e=>e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(typeof e.className==='string'&&e.className.trim()?'.'+e.className.trim().split(/\\s+/)[0]:'');
    const chain=[];for(let e=el,i=0;e&&i<4&&!e.classList.contains('modal');e=e.parentElement,i++)chain.unshift(name(e));const sel=chain.join(' > ');
    const k=sel+' '+(fs<${LIMIT}?fs+'px':'')+(dim?' DIM '+ink.toFixed(2):'')+(low?' LOW '+ratio.toFixed(1):'');if(!out.has(k))out.set(k,el.textContent.trim().slice(0,40));}
  // Service text that must never reach the screen, and buttons cut by a clipping parent.
  const junk=(root.innerText||'').match(/\\$\\{[^}\\n]{1,40}\\}|\\[object Object\\]|(?<![\\wа-яё])(?:undefined|NaN)(?![\\wа-яё])/i);
  if(junk)out.set('JUNK text on screen',junk[0]);
  for(const el of root.querySelectorAll('button,[role=button],a[href],.primary')){
    const r=el.getBoundingClientRect(),cs=getComputedStyle(el);if(r.width<8||r.height<8||cs.visibility==='hidden'||!el.textContent.trim()||el.closest('[hidden],[aria-hidden=true]'))continue;
    for(let p=el.parentElement;p&&p!==document.body;p=p.parentElement){const ps=getComputedStyle(p);
      if(/auto|scroll/.test(ps.overflowX)||/auto|scroll/.test(ps.overflowY))break;
      if(!/hidden|clip/.test(ps.overflowX))continue;const pr=p.getBoundingClientRect();
      if(pr.width>30&&(r.right>pr.right+3||r.left<pr.left-3)&&r.left<pr.right&&r.right>pr.left){
        const name=e=>e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(typeof e.className==='string'&&e.className.trim()?'.'+e.className.trim().split(/\\s+/)[0]:'');
        out.set(name(p)+' > '+name(el)+' CLIP '+Math.round(Math.max(r.right-pr.right,pr.left-r.left))+'px',el.textContent.trim().slice(0,30));}
      break;}}
  return [...out].map(([k,v])=>k+' «'+v+'»');})()`;
