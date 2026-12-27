import {modeFor,move,easing} from './next/move.js';

// Press response never changes the original button's overflow or tab order.
const targets='.lobby-primary-actions button,.andu-join-button,.round-control,.leave-button,.directory-room,.room-center-actions button,.studio-actions button,.invite-button,.primary-button,.vn-action,.vn-icon';
export function installRipple(doc=document){
  doc.addEventListener('pointerdown',event=>{
    if(event.button!==0||modeFor()!=='full')return;
    const parent=event.target.closest?.(targets);
    if(!parent||parent.disabled||parent.getAttribute('aria-disabled')==='true')return;
    const content=parent.querySelector(':scope>svg');
    if(content)move(content,'press',[{scale:'1'},{scale:'.88',offset:.4},{scale:'1'}],{kind:'press',curve:easing.tap});
  },{passive:true});
}
export function installRootState(doc=document){
  const root=doc.documentElement,app=doc.getElementById('app')||doc.body;
  let stage=null,inRoom=false;
  const syncScreen=()=>root.classList.toggle('vx-screen-expanded',!!stage?.classList.contains('screen-expanded'));
  const observer=new MutationObserver(syncScreen);
  const sync=()=>{
    const nextRoom=!!app.querySelector('.room-shell');
    root.classList.toggle('vx-in-room',nextRoom);
    if(nextRoom&&!inRoom){if(doc.scrollingElement)doc.scrollingElement.scrollTop=0;app.scrollTop=0;}
    inRoom=nextRoom;
    const next=doc.getElementById('screenStage');
    if(next===stage)return;
    observer.disconnect();stage=next;
    if(stage)observer.observe(stage,{attributes:true,attributeFilter:['class']});
    syncScreen();
  };
  const changes=new MutationObserver(sync);
  changes.observe(app,{childList:true});
  sync();
  return ()=>{observer.disconnect();changes.disconnect();};
}
