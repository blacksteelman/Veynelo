import {milliseconds,move} from './move.js';

const clock=new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit'});
const calendar=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric'});
const stamp=(value)=>{
  const date=new Date(Number(value));
  return Number.isFinite(date.getTime())?date:null;
};
export function timeLabel(at) {
  const d=stamp(at);
  return d?clock.format(d):'';
}
export function dayKey(at){
  const d=stamp(at);
  return d?d.setHours(0,0,0,0):null;
}
export function dayHeading(at){
  const d=stamp(at);
  if(!d)return '';
  return `<div class="vn-day"><time datetime="${d.toISOString()}">${calendar.format(d)}</time></div>`;
}
export function continuesRun(m,prev,unread=false) {
  return Boolean(prev&&!unread&&!m.replyTo?.id&&!m.forwardFrom&&prev.peerId===m.peerId&&
    prev.accountId===m.accountId&&m.at>=prev.at&&m.at-prev.at<300000&&dayKey(m.at)===dayKey(prev.at));
}

// Do not animate when paging backward, scrolling virtual rows back into the
// viewport, refreshing an edited row or restoring a previous reading position.
export function enterRow(node){
  if(!node||document.hidden||!milliseconds('hover'))return;
  move(node,'new-message',[{transform:'translateY(4px)',opacity:.58},{transform:'none',opacity:1}],
    {kind:'menu'});
}

// Allow for fractional pixels and the list's bottom padding. Don't count an
// unread line just below the viewport as read when arriving at the live edge.
export const atLiveEdge=remaining=>remaining<=12;
export const reachedLatest=box=>atLiveEdge(box.scrollHeight-box.scrollTop-box.clientHeight);

// A single navigation button in the header leaves every line selectable.
// Keep the focused element and the accessible text stable on scroll.
export function updateTailButton(button,hidden,total=0){
  if(!button)return;
  if(button.hidden!==hidden)button.hidden=hidden;
  const n=Math.max(0,Math.floor(total||0));
  if(hidden||button.dataset.count===String(n))return;
  const short=n>99?'99+':String(n);
  const hint=n?'Новых сообщений · '+n+'. Перейти к последнему':'К последнему сообщению';
  button.dataset.count=String(n);
  button.dataset.new=n?'1':'0';
  button.querySelector('span').textContent=n?short:'К последнему';
  button.title=hint;
  button.setAttribute('aria-label',hint);
}

export function watchReading(list,{status,clear,allowMotion}){
  let frame=0,follow=true;
  const button=list.closest('#workspaceChat').querySelector('#chatJumpLatest');
  const events=new AbortController();
  function changed(){
    frame=0;
    if(!list.clientHeight)return;
    const remaining=list.scrollHeight-list.scrollTop-list.clientHeight;
    follow=atLiveEdge(remaining);
    if(follow)clear();
    status(remaining);
  }
  function queue(){
    if(!frame)frame=requestAnimationFrame(changed);
  }
  const sizes=new ResizeObserver(()=>{
    if(!list.clientHeight)return;
    if(follow&&!frame)list.scrollTop=list.scrollHeight;
    queue();
  });
  sizes.observe(list);
  list.addEventListener('scroll',queue,{passive:true,signal:events.signal});
  button.addEventListener('click',()=>{
    clear();follow=true;
    const smooth=allowMotion()&&milliseconds('layout')>0&&list.scrollHeight-list.scrollTop<list.clientHeight*3;
    list.scrollTo({top:list.scrollHeight,behavior:smooth?'smooth':'instant'});
    document.getElementById('chatComposer')?.focus({preventScroll:true});
    queue();
  },{signal:events.signal});
  return ()=>{sizes.disconnect();cancelAnimationFrame(frame);events.abort();};
}

// A match near the end of a long post should be visible even in a narrow
// inspector. Work on plain text, then escape the three pieces independently.
export function excerpt(text,query,escape){
  const content=String(text||'').replace(/^\s*>\s?/gm,'').replace(/\s+/g,' ').trim();
  const needle=String(query||'').replace(/\s+/g,' ').trim();
  if(!needle)return escape(Array.from(content).slice(0,120).join(''));
  const hit=new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'iu').exec(content);
  if(!hit)return escape(Array.from(content).slice(0,120).join(''));
  const before=Array.from(content.slice(0,hit.index));
  const after=Array.from(content.slice(hit.index+hit[0].length));
  return (before.length>16?'…':'')+escape(before.slice(-16).join(''))+
    '<mark>'+escape(hit[0])+'</mark>'+escape(after.slice(0,86).join(''))+(after.length>86?'…':'');
}
