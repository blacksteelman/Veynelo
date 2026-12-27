// Floating UI DOM, the pinned local browser modules supplied with the client.
import {computePosition,autoUpdate,offset,flip,shift,size} from '../vendor/floating-ui/floating-ui.dom.browser.min.mjs';
import {reveal} from './move.js';

// Shared positioning for hints, keyboard menus and pointer menus. A virtual
// row can disappear while layout is measured. Ignore stale asynchronous work.
export function anchorSurface(node,anchor,{placement='bottom-start',gap=6,point,ready,detached}={}) {
  let stop=null,generation=0,alive=true,shown=false;
  const doc=node.ownerDocument;
  const reference=point?{contextElement:anchor,getBoundingClientRect:()=>new DOMRect(point.x,point.y,0,0)}:anchor;
  const close=()=>{
    if(!alive)return;
    alive=false;
    ++generation;
    stop?.();
    watch.disconnect();
  };
  const check=()=>{
    if(!alive)return false;
    if(node.isConnected&&anchor.isConnected)return true;
    close();
    detached?.();
    return false;
  };
  const watch=new MutationObserver(check);
  watch.observe(doc.body,{subtree:true,childList:true});
  node.style.visibility='hidden';
  node.style.position='fixed';
  const apply=(x,y,side,job)=>{
    if(job!==generation||!check())return;
    node.style.setProperty('left',Math.round(x)+'px','important');
    node.style.setProperty('top',Math.round(y)+'px','important');
    node.dataset.side=side;
    if(shown)return;
    shown=true;
    node.style.visibility='visible';
    reveal(node,'menu',({top:'bottom',bottom:'top',right:'left',left:'right'})[side]);
    ready?.();
  };
  async function place(){
    if(!check())return;
    const job=++generation;
    try{
      const result=await computePosition(reference,node,{placement,strategy:'fixed',middleware:[
        offset(gap),flip({padding:10}),shift({padding:10,crossAxis:true}),
        size({padding:10,apply({availableHeight,availableWidth}){
          if(job!==generation)return;
          const el=doc.documentElement;
          node.style.maxHeight=Math.min(el.clientHeight-20,Math.max(150,Math.floor(availableHeight)))+'px';
          node.style.maxWidth=Math.min(el.clientWidth-20,Math.max(180,Math.floor(availableWidth)))+'px';
        }})
      ]});
      apply(result.x,result.y,result.placement.split('-')[0],job);
    }catch{
      if(!check())return;
      const r=reference.getBoundingClientRect(),root=doc.documentElement;
      apply(Math.max(8,Math.min(r.x,root.clientWidth-node.offsetWidth-8)),
            Math.max(8,Math.min(r.bottom+gap,root.clientHeight-node.offsetHeight-8)),'bottom',job);
    }
  }
  if(check())stop=autoUpdate(reference,node,place,{animationFrame:false});
  return close;
}
