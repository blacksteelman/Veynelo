// .41 pages use an exclusive millisecond timestamp. Read through the shared
// boundary for ties. Never leave an unrepresented gap in a scrollable window.
// Page sizes can be lower than requested. Do not infer "more" from the size.
export const historyCursor=(first,limit=100)=> {
  if (!Number.isSafeInteger(first)||first<1)return '';
  return `?before=${first+1}&limit=${Math.min(100,Math.max(2,limit))}`;
};

export function previousPage(messages) {
  const at=messages[0]?.at;
  let shared=0;
  while (shared<messages.length&&messages[shared].at===at)shared++;
  return historyCursor(at,shared+50);
}

export function readingTarget(messages,{anchor,thread,editing,replyTo}={}) {
  // Include enough context for adjacent grouping and any active reply/thread.
  const keys=new Set([anchor,thread,editing,replyTo].filter(Boolean));
  if (!keys.size)return null;
  const i=messages.findIndex(m=>keys.has(m.id));
  return i<0?null:messages[Math.max(0,i-10)].at;
}

function pageError(){
  return Error('Сервер вернул ту же границу истории. Повтори загрузку.');
}

export function assertProgress(page,previous){
  if (page.more && (!page.messages?.length||page.messages[0].at>=previous))throw pageError();
}

// Start at the newest page and re-read only the span needed to reconnect
// the reader to the live tail. Rows before it can be paginated normally.
// Callers apply any concurrent SSE changes once, after all HTTP responses.
// A request failure leaves the previous view intact and explicitly stale.
export async function recoverWindow(initial,{target,read,signal,onProgress}) {
  const parts=[initial.messages||[]];
  let page=initial,boundary=page.messages?.[0]?.at;
  while(page.more){
    signal?.throwIfAborted();
    const reach=target();
    if(reach==null||boundary<=reach)break;
    const cursor=historyCursor(boundary);
    if(!cursor)throw pageError();
    onProgress?.(parts.length);
    page=await read(cursor);
    signal?.throwIfAborted();
    assertProgress(page,boundary);
    // The older request was also the later snapshot. Prefer it at the
    // shared millisecond, even when all those messages have been removed.
    parts[parts.length-1]=parts.at(-1).filter(m=>m.at!==boundary);
    if(page.messages?.length)parts.push(page.messages);
    boundary=page.messages?.[0]?.at;
  }
  return {...initial,more:Boolean(page.more),messages:parts.reverse().flat()};
}

// A distant result and the live tail can be loaded independently. The open
// interval [from,until) is ALWAYS shown as a divider, never as consecutive
// messages. A cursor is a millisecond, not a sequence number. Do not infer
// a count of unread messages from a time span.
export function tailOf(messages,gap) {
  return gap?messages.filter(m=>m.at>=gap.until):messages;
}

function combine(prefix,tail,from,more) {
  const until=tail[0]?.at;
  const gap=until!=null&&from<=until?{from,until}:null;
  return {messages:[...prefix,...tail.filter(m=>m.at>=from)],more,gap};
}

function stepMillis(prefix) {
  const times=[];
  for(let i=Math.max(1,prefix.length-24);i<prefix.length;i++){
    const diff=prefix[i].at-prefix[i-1].at;
    if(diff>0)times.push(diff);
  }
  times.sort((a,b)=>a-b);
  return Math.max(1,times[Math.floor(times.length/2)]||1000);
}

// The public API only supports "before". To read FORWARD, aim beyond the
// current window, then check overlap. An estimate never advances a cursor
// without a server response covering the entire attempted interval. A dense
// burst shortens the probe. Sparse intervals use the next known bound.
export async function stepWindow(view,{read,signal,direction='next',attempts=5}) {
  const {messages,gap,more}=view;
  if(!gap)return view;
  const {from,until}=gap;
  const left=messages.filter(m=>m.at<from);
  const right=messages.filter(m=>m.at>=until);
  signal?.throwIfAborted();
  if(direction==='previous'){
    const data=await read(historyCursor(until));
    signal?.throwIfAborted();
    assertProgress(data,until);
    const fresh=data.messages||[];
    const covered=!data.more||fresh[0]?.at<from;
    const tail=[...fresh.filter(m=>m.at>=from),...right.filter(m=>m.at>until)];
    if(covered)return {messages:[...left,...tail],more,gap:null};
    return combine(left,tail,from,more);
  }
  let start=from,cap=until;
  let end=Math.min(cap,start+stepMillis(left)*34);
  let received=[];
  for(let i=0;i<attempts&&start<=cap;i++){
    const cursor=historyCursor(end);
    if(!cursor)throw pageError();
    const data=await read(cursor);
    signal?.throwIfAborted();
    const rows=data.messages||[];
    if(data.more&&(!rows.length||rows[0].at>=start)){
      // No proof that an earlier item wasn't omitted at the same timestamp.
      if(!rows.length||end<=start)throw pageError();
      cap=Math.min(end-1,rows[0].at);
      end=Math.floor((start+cap)/2);
      continue;
    }
    received=rows.filter(m=>m.at>=start);
    start=end+1;
    if(received.length||end===until)break;
    end=cap;
  }
  if(start===from) {
    // Avoid searching a dense, irregular burst indefinitely. The leading
    // edge of the recent block can always be pulled backwards instead.
    return direction==='probe'?view:stepWindow(view,{read,signal,direction:'previous'});
  }
  return combine([...left,...received],right,start,more);
}

// 'at' is only a client hint from search, pins or saved messages. Confirm
// the exact ID with an authenticated request before changing the timeline.
export async function openWindow({at,id,tail,read,signal}){
  signal?.throwIfAborted();
  const cursor=historyCursor(at,60);
  if(!cursor||!tail.length||at>=tail[0].at)return null;
  const page=await read(cursor);
  signal?.throwIfAborted();
  const rows=page.messages||[];
  if(!rows.some(m=>m.id===id))return null;
  const view=combine(rows,tail,at+1,Boolean(page.more));
  // One small look-ahead request gives context below the result. The user's
  // deep link still works when this optional request is unavailable.
  try{return await stepWindow(view,{read,signal,direction:'probe',attempts:1});}
  catch(error){if(signal?.aborted)throw error;return view;}
}

// Restore two fresh windows when the reader is far from the live edge.
// Threads and reply/edit contexts use recoverWindow to keep their full span.
export async function recoverViewport(initial,{messages,gap,anchor,read,signal}) {
  const until=initial.messages?.[0]?.at;
  const index=anchor?messages.findIndex(m=>m.id===anchor):-1;
  if(!initial.more||!until||index<0||messages[index].at>=until)return null;
  const first=messages[index].at;
  const withinOld=gap&&first<gap.from;
  const bound=withinOld?Math.min(until,gap.from):until;
  let at=first;
  for(let i=index+1;i<messages.length&&i<index+45&&messages[i].at<bound;i++)at=messages[i].at;
  if(!historyCursor(at))return null;
  signal?.throwIfAborted();
  const earlier=await read(historyCursor(at));
  signal?.throwIfAborted();
  const rows=earlier.messages||[];
  if (earlier.more&&(!rows.length||rows[0].at>first))return null;
  if(!rows.length)return null;
  // The timestamp of a deleted anchor is still a valid range boundary.
  return {...initial,...combine(rows,initial.messages,at+1,Boolean(earlier.more))};
}
