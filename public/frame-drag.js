// 14.0.1: the window's drag strip no longer lies over buttons. It used to be one invisible band across the top 34 px with
// buttons "cut out" by a style rule — and the cut-out did not hold: only the lower part of a header button could be pressed.
// Now the band is built from pieces placed only in the gaps between pressable things, so nothing depends on that rule.
export const PRESSABLE = 'button,a[href],input,select,textarea,summary,label,[role=button],[role=tab],[role=slider],[tabindex]:not([tabindex="-1"]),[contenteditable=true]';
// width: of the window; blockers: [{left, right}] of pressable things that reach into the band. Returns [{left, width}].
export function dragSegments(width, blockers = [], {pad = 6, min = 16} = {}) {
  const spans = blockers.map(b => [Math.max(0, Math.floor(b.left) - pad), Math.min(width, Math.ceil(b.right) + pad)]).filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  const out = []; let at = 0;
  for (const [a, b] of spans) { if (a - at >= min) out.push({left: at, width: a - at}); at = Math.max(at, b); }
  if (width - at >= min) out.push({left: at, width: width - at});
  return out;
}
// Windows can report the available title area (excluding its own buttons).
// Old hosts expose just the ownFrame flag and use a 140 x 34 CSS-pixel inset.
export function captionArea(width, rect, height=34){
  const {x=NaN,width:w,height:h}=rect||{};
  if([x,w,h].every(Number.isFinite)&&x>=0&&w>0&&x+w<=width+.5&&h>=16&&h<=100){
    return {left:Math.ceil(x),right:Math.max(0,Math.ceil(width-x-w)),height:Math.ceil(h)};
  }
  return {left:0,right:Math.min(width,140),height};
}

export function installFrameDrag({doc=document,win=window,bandHeight=()=>34}={}) {
  const root=doc.documentElement;
  const overlay=win.navigator?.windowControlsOverlay;
  const strip=doc.createElement('div');
  const caption=doc.createElement('div');
  strip.id='vxFrameDrag';caption.id='vnWindowCaption';
  for(const node of [strip,caption])node.setAttribute('aria-hidden','true');
  const text=doc.createElement('span');
  caption.append(text);
  doc.body.append(caption,strip);
  const title=()=>{text.textContent=doc.title;};
  const watchingTitle=new MutationObserver(title);
  if(doc.querySelector('title'))watchingTitle.observe(doc.querySelector('title'),{subtree:true,childList:true,characterData:true});
  title();
  // Register each pressable once. Browser intersection computation limits
  // synchronous layout reads to controls that actually reach the title bar.
  const controls=new Set(),near=new Set();
  let intersections,area,signature,frame=0,closed=false;
  const enabled=()=>!closed&&!doc.hidden&&root.dataset.background!=='1'&&!doc.fullscreenElement;
  const soon=()=>{
    if(!frame&&enabled())frame=win.requestAnimationFrame(paint);
  };
  const resize=new win.ResizeObserver(soon);
  const remove=el=>{
    controls.delete(el);
    intersections?.unobserve(el);
    resize.unobserve(el);
    if(near.delete(el))soon();
  };
  const track=el=>{
    if(controls.has(el)||el===strip||el===caption||!el.isConnected)return;
    controls.add(el);
    intersections?.observe(el);
    if(!intersections)soon();
  };
  function viewport(){
    if(closed)return;
    let geometry;
    try {if(overlay?.visible)geometry=overlay.getTitlebarAreaRect();} catch{}
    area=captionArea(win.innerWidth,geometry,bandHeight());
    for(const [name,val] of Object.entries(area)){
      const key='--vn-caption-'+name;
      if(root.style.getPropertyValue(key)!==val+'px')root.style.setProperty(key,val+'px');
    }
    intersections?.disconnect();
    if(win.IntersectionObserver){
      const gap=Math.max(0,win.innerHeight-area.height-2);
      intersections=new win.IntersectionObserver((changes,observer)=>{
        if(observer!==intersections||closed)return;
        for(const {target, isIntersecting} of changes){
          if(!controls.has(target))continue;
          if(isIntersecting&&!near.has(target)){
            near.add(target);
            resize.observe(target);
            soon();
          }else if(!isIntersecting&&near.delete(target)){
            resize.unobserve(target);
            soon();
          }
        }
      },{rootMargin:'0px 0px -'+gap+'px 0px'});
      for(const el of controls)intersections.observe(el);
    }
    soon();
  }
  function paint(){
    frame=0;
    if(!enabled())return;
    const {height:h,left,right}=area,width=win.innerWidth;
    const blockers=[];
    for(const el of intersections?near:controls){
      if(!el.isConnected)continue;
      const r=el.getBoundingClientRect();
      if(r.width<2||r.height<2||r.top>=h||r.bottom<=0||r.right<=0||r.left>=width)continue;
      const style=win.getComputedStyle(el);
      if(style.visibility==='hidden'||style.pointerEvents==='none'||style.display==='none')continue;
      blockers.push({left:r.left,right:r.right});
    }
    if(left)blockers.push({left:0,right:left});
    if(right)blockers.push({left:width-right,right:width});
    const segs=dragSegments(width,blockers);
    const sig=h+'|'+segs.map(s=>s.left+':'+s.width).join(',');
    if(sig===signature)return;
    signature=sig;
    strip.replaceChildren(...segs.map(s=>{
      const d=doc.createElement('i');
      d.className='vx-drag-seg';d.style.left=s.left+'px';d.style.width=s.width+'px';
      return d;
    }));
  }
  function changes(records) {
    let relayout=false;
    for(const {target,type,attributeName,addedNodes,removedNodes} of records) {
      if(strip.contains(target)||caption.contains(target))continue;
      if(type==='attributes'){
        if(!target.isConnected)continue;
        if(attributeName!=='class'&&attributeName!=='style'&&attributeName!=='hidden'){
          if(target.matches(PRESSABLE))track(target);
          else if(controls.has(target))remove(target);
        }
        if(near.has(target)||!intersections||target===doc.body)relayout=true;
      }else{
        for(const node of removedNodes) {
          if(node.nodeType!==1||node.isConnected)continue;
          if(controls.has(node))remove(node);
          // A detached subtree may already have changed its classes or roles.
          if(node.firstElementChild)for(const el of node.querySelectorAll('*'))if(controls.has(el))remove(el);
        }
        for(const node of addedNodes) {
          if(node.nodeType!==1||!node.isConnected)continue;
          if(node.matches(PRESSABLE))track(node);
          if(node.firstElementChild)for(const el of node.querySelectorAll(PRESSABLE))track(el);
        }
        if(near.size||!intersections)relayout=true;
      }
    }
    if(relayout)soon();
  }
  const observer=new MutationObserver(changes);
  observer.observe(doc.body,{childList:true,subtree:true,attributes:true,
    attributeFilter:['class','hidden','style','tabindex','role','href','contenteditable']});
  const events=new AbortController();
  const options={signal:events.signal};
  win.addEventListener('resize',viewport,options);
  overlay?.addEventListener?.('geometrychange',viewport,options);
  doc.addEventListener('fullscreenchange',viewport,options);
  const resume=()=>{
    if(frame)win.cancelAnimationFrame(frame);
    frame=0;
    if(enabled())viewport();
  };
  doc.addEventListener('visibilitychange',resume,options);
  win.addEventListener('veynelo-background',resume,options);
  for(const type of ['transitionend','animationend','scroll']){
    doc.addEventListener(type,()=>{if(near.size||!intersections)soon();},{...options,passive:true,capture:true});
  }
  viewport();
  for(const el of doc.querySelectorAll(PRESSABLE))track(el);
  return {paint:soon,destroy(){
    closed=true;
    if(frame)win.cancelAnimationFrame(frame);
    observer.disconnect();watchingTitle.disconnect();intersections?.disconnect();resize.disconnect();
    events.abort();controls.clear();near.clear();strip.remove();caption.remove();
  }};
}
