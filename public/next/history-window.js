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
