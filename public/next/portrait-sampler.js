import {validAvatarSource} from '../avatar-storage.js';

// One full image for the editor. Avoid parsing a ~27 MB data URI in every
// sample button, or decoding 14 independent copies of the same animated GIF.
export function portraitSampler(wrap) {
  let current=null, hero=null, thumbnail='';
  const main='.studio-hero-avatar .avatar-media';
  const samples=':is(.studio-row-avatar,.studio-sample) .avatar-media';
  function image(src) {
    const node=new Image();
    node.className='vn-portrait-image';
    node.alt='';node.draggable=false;node.decoding='async';
    node.src=src;
    return node;
  }
  function paint() {
    if (!wrap.isConnected)return;
    const slot=wrap.querySelector(main);
    if(slot&&hero&&!slot.contains(hero))slot.append(hero);
    if(!thumbnail)return;
    for(const host of wrap.querySelectorAll(samples)) {
      if(!host.querySelector('img'))host.append(image(thumbnail));
    }
  }
  async function freeze(source) {
    try {
      await source.decode();
      if (hero!==source || !wrap.isConnected)return;
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=112;
      const ctx=canvas.getContext('2d');
      const {naturalWidth:w,naturalHeight:h}=source;
      const side=Math.min(w,h);
      if(!ctx||!side)return;
      ctx.drawImage(source,(w-side)/2,(h-side)/2,side,side,0,0,112,112);
      thumbnail=canvas.toDataURL('image/webp',.89);
      canvas.width=canvas.height=0;
      paint();
    } catch { /* initials remain when the image is unavailable */ }
  }
  return src=>{
    if(src!==current){
      wrap.querySelectorAll(samples+' img').forEach(node=>node.remove());
      current=src;thumbnail='';hero?.remove();hero=null;
      if(validAvatarSource(src)){
        hero=image(src);
        if(src.length<=80_000&&/^data:image\/(?:png|jpeg);/.test(src))thumbnail=src;
        else void freeze(hero);
      }
    }
    paint();
  };
}

// Static engraved rim. The separate inner speech ring is driven by the real
// input in a call, or by the explicitly selected demonstration state.
export function studioDial() {
  const path=Array.from({length:120},(_,index)=>{
    const a=index*Math.PI/60;
    const at=r=>(r*Math.sin(a)).toFixed(1)+' '+(-r*Math.cos(a)).toFixed(1);
    return 'M'+at(index%10===0?93:100)+'L'+at(104);
  }).join('');
  return `<svg class="vn-studio-dial" aria-hidden="true" viewBox="-114 -114 228 228" stroke="currentColor" fill="none">
    <circle r="110" opacity=".2"/><circle r="87" opacity=".28"/>
    <path stroke-width="1.3" d="${path}"/>
  </svg>`;
}
