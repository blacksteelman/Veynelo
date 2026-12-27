// One quiet line for room happenings (joins, leaves, screens, sounds, room changes).
// Never stacks: one pill at a time; events of the same kind that arrive close
// together merge into one sentence ("Марина и Денис заходят", "… и ещё 2").
// Toasts remain only for things that need the user's action.
// Present tense is gender-neutral in Russian ("заходит"), past tense is not ("вошёл/вошла").
const VERBS={join:['заходит','заходят'],leave:['уходит','уходят']};
export function createEventLine({esc,duration=3400,mergeWindow=2200}={}){
  let el=null,current=null,timer=0;const queue=[];
  // Newest first: the person who just arrived is the news.
  const names=list=>list.length<=2?list.join(' и '):`${list.slice(-2).reverse().join(', ')} и ещё ${list.length-2}`;
  function text(item){
    if(VERBS[item.kind])return `<b>${esc(names(item.names))}</b> ${VERBS[item.kind][item.names.length>1?1:0]}`;
    return `<b>${esc(item.title)}</b>${item.detail?` <span>${esc(item.detail)}</span>`:''}`;
  }
  function render(){
    if(!el||!current)return;
    el.dataset.kind=current.kind;el.innerHTML=`<i aria-hidden="true"></i><span class="event-line-text">${text(current)}</span>`;
    el.classList.add('is-visible');
  }
  function next(){
    clearTimeout(timer);
    // Old news is not worth showing late.
    while(queue.length&&Date.now()-queue[0].at>8000)queue.shift();
    current=queue.shift()||null;
    if(!current){el?.classList.remove('is-visible');return;}
    current.shownAt=Date.now();render();timer=setTimeout(next,duration);
  }
  return {
    attach(container){
      if(!container)return;
      if(el?.isConnected&&el.parentElement===container)return;
      el?.remove();el=document.createElement('div');el.className='event-line';el.setAttribute('role','status');el.setAttribute('aria-live','polite');
      container.append(el);if(current)render();
    },
    // item: {kind:'join'|'leave'|'sound'|'screen'|'room', name?, title?, detail?}
    announce(item){
      const kind=String(item.kind||'room'),name=String(item.name||'').trim();
      if(VERBS[kind]&&name){
        // Merge into what is on screen or waiting, if it is the same kind and recent.
        // The visible pill of the same kind always absorbs newcomers; queued ones only when recent.
        const target=current?.kind===kind?current:queue.find(entry=>entry.kind===kind&&Date.now()-entry.at<mergeWindow);
        if(target){if(!target.names.includes(name))target.names.push(name);if(target===current){render();clearTimeout(timer);timer=setTimeout(next,duration);}return;}
        queue.push({kind,names:[name],at:Date.now()});
      }else queue.push({kind,title:String(item.title||''),detail:String(item.detail||''),at:Date.now()});
      if(queue.length>4)queue.splice(0,queue.length-4);
      if(!current)next();
    },
    clear(){clearTimeout(timer);queue.length=0;current=null;el?.remove();el=null;}
  };
}
