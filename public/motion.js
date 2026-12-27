import {cancelMoves,easing,milliseconds,modeFor,move,reveal,stagger} from './next/move.js';

export function motionAllowed(root=document.documentElement) {
  return ['full','balanced'].includes(modeFor(root));
}

export function animateArrival(elements,{stagger:step}={}) {
  const mode=modeFor();
  if(!milliseconds('layout',mode))return;
  for(const [index,node] of Array.from(elements).entries()){
    if(!node?.animate||node.closest?.('[hidden]'))continue;
    const delay=Number.isFinite(step)?Math.min(index,4)*step:stagger(index,mode);
    move(node,'arrival',[{opacity:.45,translate:'0 6px'},{opacity:1,translate:'0 0'}],
      {kind:'panel',delay,mode,curve:easing.settle});
  }
}

// Synchronous removal keeps focus recovery and duplicate-dialog guards intact.
// Only fade the surface and the backdrop. Never copy form values, media nodes,
// selectors, session identifiers or computed styles from descendants.
const exits=new WeakMap();
function clearExit(doc) {
  const previous=exits.get(doc);
  if(previous){previous.cancel();exits.delete(doc);}
}
function release(source,{modal=false,duration}={}) {
  const doc=source?.ownerDocument;
  const mode=modeFor(doc?.documentElement);
  const ms=Math.min(duration||150,milliseconds('leave',mode));
  if(!ms||!source?.isConnected||!doc?.body)return;
  const inner=modal?source.firstElementChild:source;
  if(!inner)return;
  const rect=inner.getBoundingClientRect();
  if(!rect.width||!rect.height)return;
  clearExit(doc);
  const shell=doc.createElement('div');
  shell.inert=true;
  shell.setAttribute('aria-hidden','true');
  shell.className=modal?'vn-close-surface with-backdrop':'vn-close-surface';
  const panel=doc.createElement('i');
  const z=Number(doc.defaultView.getComputedStyle(source).zIndex);
  shell.style.zIndex=String(Math.max(1,Number.isFinite(z)?z:1050));
  Object.assign(panel.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'});
  shell.append(panel);
  doc.body.append(shell);
  let limit;
  const done=()=>{
    clearTimeout(limit);shell.remove();
    if(exits.get(doc)?.shell===shell)exits.delete(doc);
  };
  const fade=move(shell,'departure',[{opacity:modal?.68:.38},{opacity:0}],{duration:ms,mode,kind:'leave',done});
  if (mode!=='minimal')move(panel,'drop',[{translate:'0 0',scale:1},{translate:'0 5px',scale:.982}],
     {duration:ms,mode,kind:'leave',curve:easing.close});
  if(fade) {
    const cancel=()=>{fade.cancel();done();};
    // Hidden windows and a slow compositor can delay the WAAPI finish event.
    limit=setTimeout(cancel,ms+58);
    exits.set(doc,{shell,cancel});
  }
}
export function fadeOutClone(source,options) {release(source,options);}

export function installExitMotion(doc=document) {
  const installed=new WeakSet();
  const mount=bg=>{
    if(bg.nodeType!==1 || !bg.isConnected || !bg.classList.contains('modal-bg'))return;
    clearExit(doc);
    if(!installed.has(bg)){
      installed.add(bg);
      const native=bg.remove;
      bg.remove=function(){
        try{release(this,{modal:true});}
        catch{/* A window closing during a frame must not prevent cleanup. */}
        return native.call(this);
      };
    }
    const mode=modeFor(doc.documentElement);
    if(mode==='disabled')return;
    move(bg,'backdrop',[{opacity:.25},{opacity:1}],{kind:'menu',mode});
    reveal(bg.firstElementChild,'dialog');
  };
  for(const node of doc.body.children)mount(node);
  const watch=new doc.defaultView.MutationObserver(records=>{
    for(const record of records)for(const node of record.addedNodes)mount(node);
  });
  watch.observe(doc.body,{childList:true});
  return ()=>{watch.disconnect();clearExit(doc);};
}
export function stopEntranceMotion(root=document.documentElement) {
  cancelMoves();
  clearExit(root.ownerDocument);
}
