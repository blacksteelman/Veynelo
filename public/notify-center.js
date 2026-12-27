import {noticesPanel} from './next/notices.js';
// Notification centre inside the app: what was missed today and yesterday (direct messages, mentions, friend news,
// event reminders, room messages), a way back to each, and «Прочитать всё». Kept on this device for two days.
const STORE = 'voxora-notify-history', KEEP_MS = 48 * 3600000, MAX = 150;

// Pure helpers (unit-tested).
export function pruneHistory(list, now = Date.now()) {
  return (Array.isArray(list) ? list : []).filter(x => x && typeof x.title === 'string' && Number.isFinite(x.at) && x.at<=now+60000 && now - x.at < KEEP_MS).slice(-MAX);
}
export function dayLabel(at, now = Date.now()) {
  const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86400000);
  return days <= 0 ? 'Сегодня' : days === 1 ? 'Вчера' : 'Раньше';
}
export function groupByDay(list, now = Date.now()) {
  const out = [];
  for (const item of [...list].sort((a, b) => b.at - a.at)) { const label = dayLabel(item.at, now); let group = out.find(g => g.label === label); if (!group) out.push(group = {label, items: []}); group.items.push(item); }
  return out;
}

export function createNotifyCenter({mailbox,masked=()=>false,icon = () => '', openItem = () => {}, storage = globalThis.localStorage} = {}) {
  if(mailbox)storage=mailbox.current;
  let list = [];
  try { list = pruneHistory(JSON.parse(storage.getItem(STORE) || '[]')); } catch { list = []; }
  let closePanel, redraw,expiry;
  function arm(){
    clearTimeout(expiry);
    if(!list.length||document.hidden||document.documentElement.dataset.background==='1')return;
    const oldest=Math.min(...list.map(item=>item.at));
    expiry=setTimeout(()=>{expireHistory();arm();},Math.max(250,oldest+KEEP_MS-Date.now()+1));
  }
  const save = () => {
    try { storage.setItem(STORE, JSON.stringify(list)); } catch {}
    redraw?.();
    paintButtons();arm();
  };
  mailbox?.subscribe((next,previous)=>{
    closePanel?.(false);
    storage=next;
    const old=pruneHistory(next.read(STORE,[]));
    list=previous.verified?old:pruneHistory([...old,...list]);
    if(old.length!==list.length)save();else {paintButtons();arm();}
  });
  function expireHistory() {
    const recent = pruneHistory(list);
    if (recent.length === list.length) return;
    list = recent;
    save();
  }
  const unread = () => list.filter(x => !x.read).length;
  // payload: what goes to the desktop notification; target: where a click should lead ({kind:'channel'|'dm'|'group'|'room', id}).
  function add(payload = {}, target = null) {
    if (payload.test) return;
    expireHistory();
    const title = String(payload.title || '').slice(0, 120); if (!title) return;
    const body = String(payload.body || '').slice(0, 200), last = list[list.length - 1];
    const destination = target && typeof target === 'object'
      ? {kind: String(target.kind || ''), id: String(target.id || '')}
      : null;
    if (destination && ['room','channel','dm','group'].includes(destination.kind) && typeof target.messageId === 'string' && target.messageId) {
      destination.messageId = target.messageId.slice(0, 160);
    }
    const at = Date.now(), kind = String(payload.kind || 'room');
    if (last && last.title === title && last.body === body && last.kind === kind && at - last.at < 3000
        && last.target?.kind === destination?.kind && last.target?.id === destination?.id
        && last.target?.messageId === destination?.messageId) return last.id;
    const id = at.toString(36) + crypto.getRandomValues(new Uint32Array(1))[0].toString(36);
    list = pruneHistory([...list, {id, kind, title, body, at, read: false, target: destination}], at);
    save();
    return id;
  }
  function markAll() { list = list.map(x => ({...x, read: true})); save(); }
  function markRead(id) { const item = list.find(x => x.id === id); if (item && !item.read) { item.read = true; save(); } return item; }
  function openEntry(id) {
    expireHistory();
    const item = markRead(id);
    if (item) openItem(item);
  }
  function clear() { list = []; save(); }
  // ---- the bell: placed into the existing top bars (lobby and room) ----
  function paintButtons() {
    const n=unread(),value=n?String(Math.min(99,n)):'';
    const title=n?'Центр уведомлений, непрочитанных '+n:'Центр уведомлений';
    for(const b of document.querySelectorAll('[data-notify-center]')){
      b.classList.toggle('has-unread',n>0);
      const badge=b.querySelector('i');
      if(badge.textContent!==value)badge.textContent=value;
      if(b.getAttribute('aria-label')!==title)b.setAttribute('aria-label',title);
    }
  }
  function mount() {
    expireHistory();
    for (const host of document.querySelectorAll('.v55-top-actions, .room-header .room-actions')) {
      if (host.querySelector('[data-notify-center]')) continue;
      const b = document.createElement('button'); b.type = 'button'; b.dataset.notifyCenter = ''; b.className = host.matches('.room-actions') ? 'room-chat-toggle notify-center-button' : 'notify-center-button'; b.title = 'Центр уведомлений — что ты пропустил';
      b.innerHTML = `${icon('bell')}<i aria-hidden="true"></i>`; b.onclick = () => open(b);
      b.setAttribute('aria-haspopup','dialog');
      b.setAttribute('aria-expanded','false');
      host.prepend(b);
    }
    paintButtons();
  }
  function open(anchor=null) {
    if(closePanel){closePanel();return null;}
    expireHistory();
    const panel=noticesPanel({anchor,masked,entries:()=>list,group:groupByDay,open:openEntry,
      mark(id){
        const item=list.find(x=>x.id===id);
        if(item){item.read=!item.read;save();}
      },
      markAll,clear,close(){closePanel=redraw=undefined;}
    });
    closePanel=panel.hide;
    redraw=panel.update;
    return {close:panel.hide};
  }
  // The app replaces #app children when changing views. A redraw of a voice
  // level or timer is not a reason to remount the bell or reset its badge.
  const appRoot=document.getElementById('app');
  if(appRoot)new MutationObserver(mount).observe(appRoot,{childList:true});
  const resume=()=>{expireHistory();arm();};
  document.addEventListener('visibilitychange',resume);
  window.addEventListener('veynelo-background',resume);
  mount();arm();
  return {add,open,openEntry,markAll,clear,unread,mount,list:()=>list,
          privacyChanged:()=>redraw?.(),toggle:()=>open(document.querySelector('[data-notify-center]'))};
}
