import {bindDialog} from './conversation.js?v=17.0.41';
import {showReaction} from './next/reaction-motion.js';
import {appendQuote,mountPen,refreshPen,commitText} from './next/composer.js';
import {continuesRun,excerpt,updateTailButton} from './next/reading.js';
import {messageActions} from './next/menus.js';
import {createAuthors} from './next/authors.js';
import {dockConversation} from './next/chat-pane.js';
import {ordered, mergeHistory, createDeliveryOrder, prepareAttempt, postHeaders, findConfirmation, canVerify, fingerprint, uncertain, verificationFailed, offlineDraft, unconfirmed} from './next/delivery.js';
import {advanceDraft,beginFlight,followingDraft,followingKey,renderFlight} from './next/send-ahead.js';
import {createTimeline} from './next/timeline.js';
import {portrait} from './next/portrait.js';
import {validAvatarSource} from './avatar-storage.js';
import {editState,beforeEdit,paintReview} from './next/edit-review.js';
import {readPosition,recordRead,unreadBoundary} from './next/read-position.js';
import {assertProgress,previousPage,recoverWindow,readingTarget,recoverViewport,tailOf,openWindow,stepWindow} from './next/history-window.js';
import {reconnectQueue} from './next/reconnect.js';
import {safeImageUrl} from './chat-files.js?v=17.0.41';
import {groupNavigation} from './next/home.js';
// Conversations: server text channels and direct messages between friends (server.mjs handleChannels / handleAccounts).
// Channel list lives in [data-channels-nav] (lobby and room sidebars); a conversation opens in a side sheet with
// paging, live updates, unread, drafts, search, replies, own edit/delete, reactions, pictures and call invites.
// 12.0: files of any type (several per message), forward, link to a message, link previews, pins list, saved
// messages, one search over everything, «печатает…», «прочитано» in direct messages, edit history, block formatting.
import {bindSpoilers, formatChatHtml, plainChatText, previewText, youtubeCardMarkup} from './chat-links.js';
import {sendsNow, storedEnterMode} from './enter-send.js';
import {reactionsMarkup, mentionedIds, highlightMentions, attachMentionPicker, attachSwipeReply} from './chat-extras.js';
import {POLL_KEYS,parsePoll,pollMarkup,openPollComposer} from './chat-polls.js';
import {actionSender} from './next/action-message.js';
import {openEmojiPicker,insertEmoji} from './emoji-picker.js';
import {richChatHtml, bindCodeCopy, copyText} from './chat-rich.js';
import {createAttachTray, filesMarkup, bindGallery, previewSlot, fillPreviews, fileLimits} from './chat-files.js?v=17.0.41';

const KEY_STORE = 'voxora-member-key', READ_STORE = 'voxora-channel-read', DRAFT_STORE = 'voxora-channel-drafts', MENTION_STORE = 'voxora-channel-mentions', SAVED_STORE = 'voxora-saved-messages';
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const escHtml = v => String(v ?? '').replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));
export const CALL_RE = /^📞 Звонок: \/room\/([a-z0-9-]{3,60})$/;
// A link to one message: <origin>/#m/<channel|dm|room>/<conversation id>/<message id>
export const MESSAGE_LINK_RE = /#m\/(channel|dm|group|room)\/([A-Za-z0-9_-]{2,60})\/([0-9a-f-]{36})$/;

export function memberKey() {
  let key = ''; try { key = localStorage.getItem(KEY_STORE) || ''; } catch {}
  if (!/^[a-f0-9]{64}$/.test(key)) { key = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join(''); try { localStorage.setItem(KEY_STORE, key); } catch {} }
  return key;
}
async function memberIdOf(key) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return 'm-' + [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
}
const dayLabel=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric'});
const timeOf = at => { const d = new Date(at), now = new Date(); const t = d.toLocaleTimeString('ru-RU', {hour: '2-digit', minute: '2-digit'}); return d.toDateString() === now.toDateString() ? t : `${d.toLocaleDateString('ru-RU', {day: 'numeric', month: 'short'})} ${t}`; };

export function createChannels({mailbox,getName, getLocalFace=()=>"", icon, toast = () => {}, tone = () => {}, joinRoom = () => {}, notify = () => {}}) {
  const key = memberKey(); let me = '';
  memberIdOf(key).then(id => { me = id; paint(); if (sheet) renderList(); }).catch(() => {});
  // conv: {kind:'channel'|'dm', id, title, subtitle}
  let list = [], conv = null, messages = [], more = false, loading = false, sheet = null, es = null, replyTo = null, editing = null, panel = '', thread = '', pending = null, tray = null, readAt = 0, lastTyping = 0;
  let connecting = false, generation = 0, wasConnected = false, closeStream;
  const retryConnection = reconnectQueue(connect);
  let streamState = navigator.onLine ? 'connecting' : 'offline';
  let undock, timeline = null, newBelow = 0, historyReady = false, historyFailed = false;
  let failures = new Map();
  const authors = createAuthors(
    id => getJson('/api/account/card?member='+encodeURIComponent(id),{signal:AbortSignal.timeout(6000)}),
    () => { if (sheet) renderList(); }
  );
  const mine=message=>authors.mine(message,me);
  let accountId='',photos=new Map(),photoRevision=0;
  function setAccount(account,friends=[]) {
    const next=new Map();
    const put=(id,url)=>{if(id&&url?.length<120000&&validAvatarSource(url))next.set(id,url);};
    put(account?.id,account?.profile?.avatarData);
    friends.forEach(f=>put(f.id,f.avatar));
    const changed=accountId!==(account?.id||'')||photos.size!==next.size||
      [...next].some(([id,url])=>url!==photos.get(id));
    accountId=account?.id||'';photos=next;
    authors.update(account);
    if(changed)photoRevision++;
    if (sheet&&conv) {
      authors.scan(messages,me,conv.kind==='dm');
      if(changed)renderList();
    }
  }
  const deliveryOrder=createDeliveryOrder();
  const recentEvents = new Map();
  let ownLast={}, read={}, mentions=new Set();
  let openingMark=null, firstUnseen='', positioning='', seenAtEnd='', wasAtEnd=true;
  function newEvent(message) {
    if (!message?.id || recentEvents.has(message.id)) return false;
    if (recentEvents.size > 1024) recentEvents.delete(recentEvents.keys().next().value);
    recentEvents.set(message.id, true);
    return true;
  }
  let historyGap=null,pendingJump=null;
  let historyChanges = null, historyRefreshPending = false, historyTask = null, historyStale = false;
  // The room chat (app.js) plugs in here: forward into the room, search its messages, open one of them.
  let navExtra = null;   // {markup:()=>html, bind:(nav)=>void} — one more block under the channel list (server events)
  let roomBridge = null;   // {id, title, active:()=>bool, messages:()=>[], send:({text,files,forwardFrom})=>Promise, open:(messageId)=>void}
  const liveRoom = () => roomBridge && roomBridge.active() ? roomBridge : null;
  // 14.0: per-channel notifications. 'mentions' is the default and is not stored.
  const NOTIFY_LABEL = {all: 'Уведомления: все сообщения', mentions: 'Уведомления: только упоминания', none: 'Уведомления: выключены'};
  const notifyModes = load('voxora-channel-notify', {}), modeOf = id => ['all', 'none'].includes(notifyModes[id]) ? notifyModes[id] : 'mentions';
  const nextMode = mode => mode === 'mentions' ? 'all' : mode === 'all' ? 'none' : 'mentions';
  const listeners = new Set(), typing = new Map();
  let store=mailbox.current, drafts={}, saved=[];
  mailbox.subscribe((next,previous)=>{
    if(previous.verified){
      // Close while the previous draft still has an owner. In-flight requests
      // are allowed to finish, but cannot paint a receipt for another account.
      closeDialogs();
      close();
      failures=new Map();
      pendingSends=new Set();
      flights.clear();
      pending=null;
      sendRead.sent={};
      recentEvents.clear();
    }
    store=next;
    read=store.read(READ_STORE,{});
    mentions=new Set(store.read(MENTION_STORE,[]));
    ownLast=store.read('veynelo-own-channel-at',{});
    seenAtEnd='';
    if(conv&&!historyReady)openingMark=readPosition(store,convKey(conv),conv.kind==='channel'?read[conv.id]:0);
    const before=drafts;
    drafts=store.read(DRAFT_STORE,{});
    saved=store.read(SAVED_STORE,[]);
    if(!previous.verified){
      if(Object.keys(before).length){
        Object.assign(drafts,before);
        store.write(DRAFT_STORE,drafts);
      }
      const input=sheet?.querySelector('textarea');
      if(input&&!input.value&&!editing){
        input.value=drafts[convKey(conv)]||'';
        refreshDraftInput(input);
      }
    }
    if(conv&&historyReady)readVisible();
    paint();
  });
  // «@Имя» for the current profile name; authors of loaded messages are the people the picker offers.
  const mentionsMe = text => { const name = getName(); return Boolean(name) && mentionedIds(text, [{id: 'me', name}]).includes('me'); };
  const people = () => { const seen = new Map(); for (const m of messages) if (m.name && !mine(m)) seen.set(m.name.toLocaleLowerCase('ru'), {id: m.peerId, name: m.name}); return [...seen.values()]; };
  const hidden = () => document.visibilityState !== 'visible' || !document.hasFocus() ||
    document.documentElement.dataset.background==='1'||Boolean(document.querySelector('body>.modal-bg:not([hidden])'));
  let pendingSends = new Set();
  const flights=new Map();
  const activeFlight=()=>flights.get(convKey(conv));
  const locked=()=>isSending()||Boolean(activeFlight());
  function cancelFollowing(){
    const flight=activeFlight();
    flight?.cancel();
    if(flight?.failed)flights.delete(flight.key);
  }
  const convKey = c => c ? `${c.kind}:${c.id}` : '';
  const isSending = () => pendingSends.has(convKey(conv));
  const pathOf = c => c.kind === 'dm' ? `/api/dm/${encodeURIComponent(c.id)}` : c.kind === 'group' ? `/api/group/${encodeURIComponent(c.id)}` : `/api/channels/${encodeURIComponent(c.id)}`;
  let blocked = new Set();   // device ids of people in my block list: their messages are not shown
  const base = () => pathOf(conv);
  const body = extra => JSON.stringify({memberKey: key, name: getName() || 'Гость', ...extra});
  let writes=0;
  function unfinished(){
    if(writes||pendingSends.size)return true;
    return Boolean(sheet&&(editing||replyTo||tray?.count()||sheet.querySelector('textarea')?.value||
      document.activeElement?.matches?.('.channel-composer input[type=file]')));
  }
  async function call(path, extra = {}, options={}) {
    const writing=/\/(?:send|edit|delete|react|pin|vote|forward|login|logout|register|link)$/.test(path);
    if(writing)writes++;
    try{return await post(path,extra,options);}
    finally{if(writing)writes--;}
  }
  async function post(path, extra = {}, {signal = AbortSignal.timeout(15_000),attempt} = {}) {
    const wire=body(extra),owner=store;
    const res = await fetch(path, {method:'POST', headers:postHeaders(path,wire,attempt), body:wire, signal});
    const data = await res.json().catch(() => ({}));
    if(owner.verified&&owner!==store&&/^\/api\/(?:friends|group|dm|account)\//.test(path)&&
       !/^\/api\/account\/(login|register|link|logout|me)$/.test(path)){
      throw new DOMException('Аккаунт изменился. Открой раздел снова.','AbortError');
    }
    if (!res.ok) throw Object.assign(new Error(data.error || 'Не получилось'), {status:res.status});
    if (/^\/api\/account\/(login|register|link|logout)$/.test(path)) refresh();
    return data;
  }
  async function getJson(path, {signal = AbortSignal.timeout(12_000)} = {}) {
    const res = await fetch(path, {cache: 'no-store', headers: {'X-Voxora-Key': key}, signal});
    if (res.ok) return res.json();
    const data = await res.json().catch(() => ({}));
    throw Object.assign(new Error(data.error || 'Не получилось'), {status: res.status});
  }
  const unread = c => modeOf(c.id) !== 'none' && c.last && (!read[c.id] || c.last.at > read[c.id]) && c.last.peerId !== me && c.last.at !== ownLast[c.id];
  const isSaved = id => saved.some(s => s.id === id);
  const linkOf = (kind, id, mid) => `${location.origin}/#m/${kind}/${id}/${mid}`;

  // ---- sidebar list ----
  function navMarkup() {
    const open = conv?.kind === 'channel' ? conv.id : '';
    const items = list.map(c => `<button type="button" class="channel-link ${c.id === open ? 'is-open' : ''} ${unread(c) ? 'is-unread' : ''}" ${c.id===open?'aria-current="page"':''} data-channel-open="${escHtml(c.id)}"  title="${escHtml(c.topic || c.name)}"><span class="channel-hash">${icon('hash')}</span><b>${escHtml(c.name)}</b>${mentions.has(c.id) ? '<i class="channel-at" aria-label="Тебя упомянули">@</i>' : unread(c) ? '<i class="channel-dot" aria-label="Есть новые"></i>' : ''}</button>`).join('');
    return `<div class="channels-head"><span>Каналы</span><span class="channels-head-tools"><button type="button" data-global-search title="Поиск по всем каналам и переписке" aria-label="Поиск по всем каналам и переписке">${icon('search')}</button><button type="button" data-saved-open title="Сохранённое" aria-label="Сохранённые сообщения">${icon('bookmark')}</button><button type="button" data-channel-create title="Новый канал" aria-label="Новый канал">${icon('plus')}</button></span></div>${items || '<small class="channels-empty">Загружаем…</small>'}${navExtra ? navExtra.markup() : ''}`;
  }
  const navCache=new WeakMap();
  function paint() {
    document.querySelectorAll('[data-channels-nav]').forEach(nav => {
      const html=navMarkup();if(navCache.get(nav)===html&&nav.childElementCount)return;
      navCache.set(nav,html);nav.innerHTML=html;groupNavigation(nav);
      nav.querySelectorAll('[data-channel-open]').forEach(b => b.onclick = () => open(b.dataset.channelOpen));
      nav.querySelector('[data-channel-create]').onclick = createDialog;
      nav.querySelector('[data-global-search]').onclick = () => openSearch();
      nav.querySelector('[data-saved-open]').onclick = () => openSearch({saved: true});
      navExtra?.bind(nav);
    });
    listeners.forEach(fn => fn('paint'));
  }
  let channelRefresh = 0;
  async function refresh() {
    const request = ++channelRefresh;
    try {
      const data = await getJson('/api/channels', {signal: AbortSignal.timeout(8000)});
      if (request !== channelRefresh) return;
      list = data.channels || [];
      reconcileChannels();
    } catch {}
  }
  function reconcileChannels() {
    if (conv?.kind === 'channel' && !list.some(c => c.id === conv.id)) return close();
    const button = sheet?.querySelector('.channel-remove');
    if (button) button.hidden = !canRemoveChannel();
    paint();
  }
  function canRemoveChannel() {
    const channel = conv?.kind === 'channel' && list.find(c => c.id === conv.id);
    return Boolean(channel && channel.id !== 'general' &&
      (channel.canRemove ?? (channel.createdBy && channel.createdBy === me)));
  }

  async function connect() {
    if (es || connecting || !navigator.onLine) return;
    retryConnection.stop();
    connecting = true;
    const active = ++generation;
    connectionStatus('connecting');
    try {
      const {ticket} = await call('/api/channels/ticket', {}, {signal: AbortSignal.timeout(8000)});
      if (!ticket) throw new Error('Не удалось подключить события переписки');
      if (active === generation && navigator.onLine) openStream(ticket);
    } catch {
      if (active === generation) retryConnection.schedule();
    } finally {
      if (active === generation) connecting = false;
    }
  }

  function openStream(ticket) {
    const stream = new EventSource('/api/channels/stream?ticket=' + encodeURIComponent(ticket));
    es = stream;
    closeStream = disconnect;
    const handshake = setTimeout(disconnect, 10_000);
    function disconnect() {
      clearTimeout(handshake);
      if (es !== stream) return;
      stream.close();
      es = closeStream = null;
      connectionStatus(navigator.onLine ? 'connecting' : 'offline');
      retryConnection.schedule();
    }
    const on = (event, handler) => stream.addEventListener(event, e => {
      if (es !== stream) return;
      try { handler(JSON.parse(e.data)); } catch {}
    });
    on('ready', ({personal}) => {
      if (!personal) return disconnect();
      clearTimeout(handshake);
      retryConnection.reset();
      connectionStatus('live');
      if (wasConnected) {
        refresh();
        listeners.forEach(fn => fn('friends-changed', {}));
      }
      wasConnected = true;
      refreshOpenHistory();
    });
    on('channels-changed', d => {
      const permissions = new Map(list.map(c => [c.id, c.canRemove]));
      list = (d.channels || []).map(c => ({...c, canRemove: permissions.get(c.id)}));
      reconcileChannels();
      refresh();
    });
    on('channel-message', ({channelId, message}) => {
      if (!newEvent(message)) return;
      if (mine(message)) {
        ownLast[channelId] = Math.max(message.at,ownLast[channelId] || 0);
        store.write('veynelo-own-channel-at',ownLast);
      }
      const c = list.find(x => x.id === channelId); if (c && message.at >= (c.last?.at || 0)) { c.last = {at: message.at, peerId: message.peerId, name: message.name, text: plainChatText(message.text).slice(0, 80) || ((message.files || []).length ? '📎 файл' : '')}; c.count++; }
      const here = conv?.kind === 'channel' && channelId === conv.id;
      if (here) { stopTyping(message.peerId); arrive(message); readVisible(); }
      const mode = modeOf(channelId);
      if (!mine(message) && mode === 'all' && !mentionsMe(message.text) && (!here || hidden())) {
        pending = {kind: 'channel', id: channelId, messageId:message.id}; if (!here) tone('message');
        notify({kind: 'message', target:pending,title: `${message.name} в #${c?.name || 'канале'}`, body: plainChatText(message.text).slice(0, 160) || 'файл', action: 'open-conversation'});
      }
      if (!mine(message) && mode !== 'none' && mentionsMe(message.text) && (!here || hidden())) {
        if (!here) { mentions.add(channelId); store.write(MENTION_STORE, [...mentions]); tone('mention'); }
        pending = {kind: 'channel', id: channelId, messageId:message.id};
        notify({kind: 'mention', target:pending,title: `${message.name} упоминает тебя в #${c?.name || 'канале'}`, body: plainChatText(message.text).slice(0, 160), action: 'open-conversation', urgent: true});
      }
      paint();
    });
    on('channel-edited', ({channelId, message}) => { if (conv?.kind === 'channel' && channelId === conv.id) replace(message); });
    on('channel-removed', ({channelId, id}) => { if (conv?.kind === 'channel' && channelId === conv.id) remove(id); });
    on('channel-typing', d => { if (conv?.kind === 'channel' && d.channelId === conv.id) showTyping(d); });
    const dmFor = d => conv?.kind === 'dm' && (d.from === conv.id || d.to === conv.id);
    on('dm-message', d => { if (!newEvent(d.message)) return; authors.remember(d.message.peerId,d.from); if (dmFor(d)) { stopTyping(d.message.peerId); arrive(d.message); readVisible(); } listeners.forEach(fn => fn('dm-message', d, dmFor(d))); });
    on('dm-edited', d => { if (dmFor(d)) replace(d.message); });
    on('dm-removed', d => { if (dmFor(d)) remove(d.id); });
    on('dm-typing', d => { if (dmFor(d)) showTyping(d); });
    // group conversations (friends.js keeps the list; the events carry the group id)
    const groupFor = d => conv?.kind === 'group' && d.group === conv.id;
    on('group-message', d => { if (!newEvent(d.message)) return; authors.remember(d.message.peerId,d.from); if (groupFor(d)) { stopTyping(d.message.peerId); arrive(d.message); readVisible(); } listeners.forEach(fn => fn('group-message', d, groupFor(d))); });
    on('group-edited', d => { if (groupFor(d)) replace(d.message); });
    on('group-removed', d => { if (groupFor(d)) remove(d.id); });
    on('group-typing', d => { if (groupFor(d)) showTyping(d); });
    on('dm-read', d => { if (conv?.kind === 'dm' && d.from === conv.id && d.at > readAt) { readAt = d.at; renderList(); } });
    on('friends-changed', d => listeners.forEach(fn => fn('friends-changed', d)));
    on('schedule-changed', d => listeners.forEach(fn => fn('schedule-changed', d)));
    // A closed stream needs a fresh one-time ticket.
    stream.onerror = disconnect;
  }
  window.addEventListener('offline', () => {
    generation++;
    connecting = false;
    retryConnection.stop();
    closeStream?.();
    connectionStatus('offline');
  });
  window.addEventListener('online', () => { retryConnection.reset(); connect(); });
  // Register once per page, not once per sheet.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { readVisible(); if (!es) connect(); } });
  window.addEventListener('focus', readVisible);
  window.addEventListener('veynelo-background',readVisible);
  new MutationObserver(changes=>{
    if(conv&&changes.some(row=>[...row.removedNodes].some(node=>node.matches?.('.modal-bg'))))readVisible();
  }).observe(document.body,{childList:true});

  function arrive(message, ownSend = false) {
    if (!deliveryOrder.accepts(message)) return;
    const flight=activeFlight();
    if(!ownSend&&flight&&!flight.echoed&&findConfirmation(flight.attempt,[message],m=>m.peerId===me)){
      // An SSE echo can be displayed before the POST returns. Remove the
      // duplicate excerpt but do not advance the queue on that echo alone.
      flight.echoed=true;
      refreshSendingUi();
    }
    const existing = messages.find(m => m.id === message.id);
    if (existing) {
      if (ownSend && !thread && (message.editedAt || 0) > (existing.editedAt || 0)) replace(message);
      return;
    }
    historyChanges?.set(message.id, {message, insert: true});
    const follow = ownSend || timeline?.atEnd();
    if (message.at >= (messages.at(-1)?.at || 0)) messages.push(message);
    else messages = ordered([...messages, message]);
    // Older pages remain addressable. Bound the live tail without losing the scrollback on every event.
    if (messages.length > 6000 && follow && !thread) {
      messages.splice(0, messages.length - 5000);
      more = true;
    }
    if (!follow && !thread && !mine(message) && !blocked.has(message.peerId)) {
      if(!newBelow)firstUnseen=message.id;
      newBelow++;
    }
    renderList({stick:Boolean(follow)});
    if (!mine(message) && !blocked.has(message.peerId)) tone('message');
    const live = sheet.querySelector('[data-chat-announcer]');
    if (live && !blocked.has(message.peerId) && !mine(message)) live.textContent = message.name + '. ' + (plainChatText(message.text) || 'Вложение').slice(0,160);
  }
  function replace(message) {
    const index = messages.findIndex(m => m.id === message?.id);
    const previous=messages[index]||historyChanges?.get(message?.id)?.message;
    if (!deliveryOrder.accepts(message,previous)) return;
    if (historyChanges) historyChanges.set(message.id, {message, insert: historyChanges.get(message.id)?.insert});
    if (index < 0) return;
    messages[index] = message;
    if (replyTo?.id === message.id) {replyTo=message;context();}
    if (editing?.id === message.id && !isSending() && previous?.text!==message.text) context();
    renderList();
    showReaction(sheet?.querySelector('.channel-list'),previous,message);
    if (panel === 'pins') showPins();
  }
  function remove(id) {
    if (!id) return;
    deliveryOrder.hide(id);
    if (firstUnseen===id) {
      const index=messages.findIndex(m=>m.id===id);
      firstUnseen=index<0?'':messages.slice(index+1).find(m=>!mine(m)&&!blocked.has(m.peerId))?.id||'';
      newBelow=Math.max(0,newBelow-1);
    }
    historyChanges?.set(id, {message: null});
    messages = messages.filter(m => m.id !== id);
    if (replyTo?.id===id||editing?.id===id||thread===id) {
      // Keep edited text copyable after a moderation event. It is never resent as new.
      if (replyTo?.id===id) replyTo=null;
      if (thread===id) thread='';
      context();
    }
    renderList();
    if (panel === 'pins') showPins();
  }
  function markRead() {
    if (conv?.kind !== 'channel') return;
    if (mentions.delete(conv.id)) store.write(MENTION_STORE, [...mentions]);
    const at=messages.at(-1)?.at||0;
    if (at>(read[conv.id]||0)) {
      read[conv.id]=at;
      store.write(READ_STORE,read);
    }
  }
  // «Прочитано»: tell the friend how far I have read (only while the conversation is really on screen).
  function sendRead() {
    if (conv?.kind !== 'dm' || hidden() || !timeline?.atEnd() || thread) return;
    const last = [...messages].reverse().find(m => !mine(m)); if (!last || last.at <= (sendRead.sent?.[conv.id] || 0)) return;
    const id = conv.id;
    (sendRead.sent ||= {})[id] = last.at;
    call(base() + '/read', {at: last.at}, {signal: AbortSignal.timeout(8000)}).catch(() => {
      if (sendRead.sent[id] === last.at) delete sendRead.sent[id];
    });
  }
  // «Печатает…»
  function showTyping(d) {
    if (d.memberId === me||authors.has(d.memberId)||blocked.has(d.memberId)) return;
    clearTimeout(typing.get(d.memberId)?.timer); typing.set(d.memberId, {name: d.name, timer: setTimeout(() => stopTyping(d.memberId), 5000)}); paintTyping();
  }
  function stopTyping(id) { const t = typing.get(id); if (!t) return; clearTimeout(t.timer); typing.delete(id); paintTyping(); }
  function paintTyping() {
    const line = sheet?.querySelector('.channel-typing'); if (!line) return;
    const names = [...typing.values()].map(t => t.name); line.hidden = !names.length;
    line.textContent = !names.length ? '' : names.length === 1 ? `${names[0]} печатает…` : names.length === 2 ? `${names[0]} и ${names[1]} печатают…` : `${names[0]}, ${names[1]} и ещё ${names.length - 2} печатают…`;
  }

  // ---- sheet ----
  // Ветки: replies to a message (and replies to those replies) open as their own list.
  const threadIds = root => { const ids = new Set([root]); let grew = true; while (grew) { grew = false; for (const m of messages) if (m.replyTo && ids.has(m.replyTo.id) && !ids.has(m.id)) { ids.add(m.id); grew = true; } } return ids; };
  const plural = n => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? 'ответ' : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 'ответа' : 'ответов'; };
  const inline = escaped => formatChatHtml(escaped, value=>highlightMentions(value, [...people(), {id: me, name: getName()}], me, escHtml));
  function messageMarkup(m, prev, replies = 0, lastOwnRead = '', format = inline) {
    const sender=m.accountId;
    const face=portrait(m.name,photos.get(sender)||(!sender&&m.peerId===me?getLocalFace():''), '',32);
    const author=accountId&&(sender||m.peerId)?`<button type="button" data-act="profile" aria-label="Профиль ${escHtml(m.name)}">${face}</button>`:face;
    const own = mine(m), cont = continuesRun(m,prev);
    const callRoom = CALL_RE.exec(m.text || '')?.[1];
    const poll=parsePoll(m.text);
    const text = callRoom ? `<div class="channel-call"><span>📞</span><div><b>${own ? 'Ты позвал(а)' : 'Звонок'}</b><small>Комната ${escHtml(callRoom)}</small></div><button type="button" data-call-room="${escHtml(callRoom)}">Присоединиться</button></div>`
      : poll?pollMarkup(m,poll,me,escHtml,false)
      : m.text ? `<div class="chat-rich">${richChatHtml(m.text, format)}</div>${youtubeCardMarkup(m.text, escHtml)}${previewSlot(previewText(m.text))}` : '';
    const url = safeImageUrl(m.image?.url);
    const img = url ? `<a class="channel-image" href="${escHtml(url)}" target="_blank" rel="noopener noreferrer" style="--ratio:${(m.image.w / m.image.h).toFixed(3)}"><img src="${escHtml(url)}" alt="" loading="lazy" decoding="async"></a>` : '';
    const reply = m.replyTo ? `<button type="button" class="vox-chat-reply-ref" data-jump="${escHtml(m.replyTo.id)}"><b>${escHtml(m.replyTo.name)}</b><span>${escHtml(plainChatText(m.replyTo.text))}</span></button>` : '';
    const forwarded = m.forwardFrom ? `<div class="chat-forwarded">${icon('forward')}<span>Переслано от <b>${escHtml(m.forwardFrom)}</b></span></div>` : '';
    return `<article class="vox-chat-message channel-message ${callRoom?'':'vn-with-actions'} ${own ? 'own' : ''} ${cont ? 'is-cont' : ''} ${m.pinned ? 'is-pinned' : ''}" data-mid="${escHtml(m.id)}"><div class="vox-chat-avatar">${cont ? `<time class="vox-chat-cont-time">${timeOf(m.at).slice(-5)}</time>` : author}</div>
      <div class="vox-chat-bubble"><header><b>${escHtml(m.name)}${own ? ' · ты' : ''}</b><time>${timeOf(m.at)}</time>${m.editedAt ? `<button type="button" class="chat-edited" data-act="history" title="Показать, что было написано раньше">изменено</button>` : ''}${m.pinned ? `<span class="chat-pin-mark" title="Закреплено">${icon('pin')}</span>` : ''}${isSaved(m.id) ? `<span class="chat-pin-mark" title="В сохранённом">${icon('bookmark')}</span>` : ''}<span class="vox-chat-actions">
        <button type="button" data-act="reply" aria-label="Ответить" title="Ответить">${icon('reply')}</button><button type="button" data-act="react" aria-label="Реакция" title="Реакция">${icon('smile')}</button>
        ${own ? `${callRoom ? '' : `<button type="button" data-act="edit" aria-label="Изменить" title="Изменить">${icon('edit')}</button>`}<button type="button" data-act="delete" aria-label="Удалить" title="Удалить">${icon('trash')}</button>` : ''}
        ${callRoom ? '' : `<button type="button" data-act="more" data-vn-message-actions aria-label="Действия с сообщением" title="Ещё" aria-haspopup="menu" aria-expanded="false">${icon('more')}</button>`}</span></header>
        ${thread ? '' : reply}${forwarded}${text}${img}${filesMarkup(m.files, icon)}${reactionsMarkup(poll?{...m,reactions:(m.reactions||[]).filter(r=>!POLL_KEYS.includes(r.emoji))}:m, me, escHtml)}${replies && !thread ? `<button type="button" class="channel-thread-link" data-thread="${escHtml(m.id)}">${icon('reply')}${replies} ${plural(replies)}</button>` : ''}${lastOwnRead === m.id ? '<small class="chat-read-mark">Прочитано</small>' : ''}</div></article>`;
  }
  function renderList({stick = false, keepTop = false} = {}) {
    const box = sheet?.querySelector('.channel-list'); if (!box) return;
    timeline ||= createTimeline(box, root => fillPreviews(root, key).catch(() => {}));
    const counts = new Map();
    const names = new Map();
    const visible = [];
    for (const m of messages) {
      if (blocked.has(m.peerId)) continue;
      visible.push(m);
      if (m.name && !mine(m) && !names.has(m.peerId)) names.set(m.peerId,{id:m.peerId,name:m.name});
      if (m.replyTo) counts.set(m.replyTo.id, (counts.get(m.replyTo.id) || 0) + 1);
    }
    const all = [...names.values(),{id:me,name:getName()}];
    const format = value => formatChatHtml(value, line=>highlightMentions(line,all,me,escHtml));
    const ids = thread && threadIds(thread);
    const shown = ids ? visible.filter(m => ids.has(m.id)) : visible;
    const rows = [];
    const header = (key,html) => rows.push({key,source:html,height:46,view:() => html});
    if (ids) {
      const count = Math.max(0, shown.length - 1);
      header('$thread', `<div class="channel-thread-head"><button type="button" data-thread-exit>← Все сообщения</button><b>Ветка · ${count} ${plural(count)}</b></div>`);
    } else if (more) {
      header('$older','<button type="button" class="channel-more" data-more>Показать раньше</button>');
    }
    const lastOwnRead = conv?.kind === 'dm' && readAt ? shown.findLast(m => mine(m) && m.at <= readAt)?.id : '';
    const marks = new Set(saved.map(m => m.id));
    const authorStamp = all.map(a => a.id+'/'+a.name).join('|');
    let nextDay=-Infinity;
    let bridge=historyGap&&!ids;
    const divider=()=>header('$range',`<div class="vn-history-range" role="group" aria-label="Часть переписки ещё не загружена">
      <span>Часть переписки не загружена</span><div>
      <button type="button" data-fill="next" title="Продолжить с места чтения">Читать дальше ${icon('arrow')}</button>
      <button type="button" data-fill="previous" title="Загрузить страницу перед последними сообщениями">${icon('arrow')} К предыдущим</button>
      </div></div>`);
    box.toggleAttribute('data-split',Boolean(bridge));
    for (let i = 0; i < shown.length; i++) {
      const m=shown[i],firstOfDay=m.at>=nextDay;
      const separated=bridge&&m.at>=historyGap.until;
      if(separated){divider();bridge=false;}
      if(firstOfDay){
        const midnight=new Date(m.at);
        if(Number.isFinite(midnight.getTime())){
          const day=midnight.setHours(0,0,0,0);
          nextDay=midnight.setDate(midnight.getDate()+1);
          const date=dayLabel.format(day);
          header('$day'+day,`<div class="vn-day"><time datetime="${new Date(m.at).toISOString()}">${date}</time></div>`);
        }
      }
      const marker=m.id===firstUnseen&&!ids;
      if(marker)header('$unread','<div class="chat-unread-divider" role="separator" aria-label="Новые сообщения"><span>Новые сообщения</span></div>');
      const prev=firstOfDay||separated||marker?null:shown[i-1], replies=counts.get(m.id)||0;
      const cont = continuesRun(m,prev);
      rows.push({
        key:m.id, source:m, height:m.files?.length || m.image ? 182 : cont ? 40 : 72,
        stamp:[me, mine(m),photoRevision, thread, prev?.id, replies, lastOwnRead === m.id, marks.has(m.id),
          m.text?.includes('@') ? authorStamp : ''].join(':'),
        view:() => messageMarkup(m,prev,replies,lastOwnRead,format)
      });
    }
    if(bridge)divider();
    if (!shown.length) {
      const copy = conv.kind === 'dm' ? ['Личная переписка','Сообщения видите только вы двое.']
        : conv.kind === 'group' ? ['Начни беседу','Отправь первое сообщение или позови участников в звонок.']
        : ['Здесь пока тихо','Первое сообщение появится в истории канала.'];
      if (!historyReady) header('$empty', `<div class="channel-empty" role="status">${historyFailed ? '<b>История недоступна</b><button type="button" data-reload-history>Загрузить снова</button>' : 'Загружаем историю…'}</div>`);
      else header('$empty', `<div class="channel-empty"><span>${icon(conv.kind === 'channel' ? 'hash' : 'chat')}</span><b>${copy[0]}</b><small>${copy[1]}</small></div>`);
    }
    sheet.classList.toggle('is-thread', Boolean(ids));
    timeline.update(rows,{stick,keepTop});
    updateJump();
  }

  function resetTimeline() {
    historyTask?.abort();
    historyTask=null;
    historyGap=pendingJump=openingMark=null;
    firstUnseen=positioning=seenAtEnd='';
    wasAtEnd=true;
    historyStale=false;
    historyLabel();
    deliveryOrder.clear();
    timeline?.destroy();
    timeline = null;
    newBelow = 0;
    historyReady = historyFailed = false;
  }
  function updateJump() {
    if (!sheet || !timeline) return;
    const jump = sheet.querySelector('[data-latest]');
    const atEnd=timeline.atEnd();
    if (atEnd) newBelow = 0;
    updateTailButton(jump,atEnd,newBelow);
  }

  function readVisible() {
    if (!conv||positioning||hidden() || thread || !timeline?.atEnd() || !historyReady || historyStale) return;
    const last=messages.at(-1);
    if(last?.id&&seenAtEnd!==last.id){
      if(store.verified)recordRead(store,convKey(conv),last);
      seenAtEnd=last.id;
    }
    if (conv?.kind === 'channel') { markRead(); paint(); }
    else if(conv){
      sendRead();
      for(const notify of listeners)notify('read-thread',conv,true);
    }
  }
  function connectionStatus(state) {
    streamState = state;
    if (!sheet) return;
    sheet.dataset.stream = state;
    const label = sheet.querySelector('[data-live-state]');
    label.hidden = state === 'live';
    label.textContent = state === 'offline' ? 'Без сети' : state === 'live' ? '' : 'Подключение…';
  }
  function historyLabel(text='',error=false) {
    const label=sheet?.querySelector('[data-history-state]');
    if(!label)return;
    label.hidden=!text;
    label.querySelector('span').textContent=text;
    label.querySelector('button').hidden=!error;
  }

  function refreshOpenHistory() {
    if (!conv) return;
    if(historyReady)historyStale=true;
    if (loading) historyRefreshPending = true;
    else void loadPage(false, true);
  }

  async function loadPage(older = false, recovering = false, action = null) {
    if (loading || !conv) return;
    const current = conv;
    const firstPage = !messages.length;
    const resuming = !older && !firstPage;
    const changes = new Map();
    loading = true;
    const job=historyTask=new AbortController();
    const active=()=>conv===current&&historyTask===job&&!job.signal.aborted;
    historyChanges = changes;
    if(resuming)historyStale=true;
    const labelTimer=resuming||action?setTimeout(()=>{
      if(active())historyLabel(resuming?'Сверяем историю…':action.seek?'Ищем сообщение…':'Загружаем историю…');
    },480):null;
    try {
      const base=pathOf(current)+'/messages';
      const initial=older?previousPage(messages):resuming?'?limit=100':'';
      const read=async cursor=>{
        const request=()=>{
          job.signal.throwIfAborted();
          const timeout=AbortSignal.timeout(12_000);
          const signal=AbortSignal.any?AbortSignal.any([job.signal,timeout]):timeout;
          return getJson(base+cursor,{signal});
        };
        return request().catch(async error=>{
          const transient=error.status>=500||error.name==='TimeoutError'||error instanceof TypeError;
          if(!recovering||!transient||!active())throw error;
          await new Promise(resolve=>setTimeout(resolve,1000));
          if(!active())throw error;
          return request();
        });
      };
      let data;
      let point;
      if(action?.seek){
        const {id,at}=action.seek;
        const tail=tailOf(messages,historyGap);
        const recent=tail.slice(-100);
        const direct=at>0&&recent.length>0&&at<recent[0].at;
        if(direct){
          data=await openWindow({at,id,tail:recent,read,signal:job.signal});
          if(!data)throw Error('Сообщение удалено или недоступно.');
        }else{
          // Plain links may contain only an ID. Look back with the largest
          // supported pages, committing the complete result to the DOM once.
          let found=false;
          data=await recoverWindow({messages:tail,more:Boolean(historyGap||more)},{
            target:()=>found?null:1,signal:job.signal,
            read:async cursor=>{
              const result=await read(cursor);
              found=result.messages?.some(m=>m.id===id);
              return result;
            }
          });
        }
      }else if(action?.direction){
        const gap=historyGap;
        if(!gap)return;
        data=await stepWindow({messages:messages.slice(),more,gap},{direction:action.direction,read,signal:job.signal});
        const chunk=data.messages.filter(m=>m.at>=gap.from&&m.at<gap.until);
        point=action.direction==='next'?chunk[0]?.id:chunk.at(-1)?.id;
      }else{
        const before=messages[0]?.at;
        data=await read(initial);
        if(!active())return;
        if(older)assertProgress(data,before);
        if(firstPage&&!older&&!pendingJump&&openingMark?.id&&data.more&&openingMark.at<data.messages?.[0]?.at){
          // A saved marker is an address, never proof of permission or content.
          // A missing/deleted anchor must not hide an available live tail.
          const saved=await openWindow({...openingMark,tail:data.messages,read,signal:job.signal}).catch(()=>null);
          if(!active())return;
          if(saved)data={...data,...saved};
        }
        if(resuming){
          const anchor=()=>timeline&&!timeline.atEnd()?timeline.readAnchor()?.key:null;
          const target=()=>readingTarget(messages,{anchor:anchor(),thread,editing:editing?.id,replyTo:replyTo?.id});
          const key=anchor();
          const split=!thread&&!editing&&!replyTo&&key?await recoverViewport(data,{
            messages,gap:historyGap,anchor:key,read,signal:job.signal
          }):null;
          // A reader can jump to the live edge while the request is pending.
          data=split&&anchor()===key?split:await recoverWindow(data,{target,read,signal:job.signal});
        }
      }
      if(!active())return;
      const page=(data.messages||[]).filter(m=>deliveryOrder.accepts(m));
      const following=firstPage||resuming&&timeline?.atEnd();
      if(!older||action)historyGap=data.gap||null;
      messages = mergeHistory(older&&!action?messages:[],page,{older,more:data.more,changes});
      const initialUnread=firstPage&&!pendingJump&&openingMark?
        unreadBoundary(messages,openingMark,historyGap,m=>!mine(m)&&!blocked.has(m.peerId)):null;
      if(firstPage)openingMark=null;
      if(initialUnread){
        firstUnseen=initialUnread.first||'';
        positioning=firstUnseen?'$unread':initialUnread.anchor;
      }
      historyReady = true;
      historyFailed = false;
      if(!older)historyStale=false;
      historyLabel();
      if(resuming) {
        if(replyTo)replyTo=messages.find(m=>m.id===replyTo.id)||null;
        if(thread&&!messages.some(m=>m.id===thread))thread='';
        context();
      }
      authors.scan(page,me,current.kind === 'dm');
      if (current.kind === 'channel' && mine(messages.at(-1))) {
        ownLast[current.id] = messages.at(-1).at;
        store.write('veynelo-own-channel-at',ownLast);
      }
      more = Boolean(data.more && page.length);
      if (!older) readAt = Math.max(readAt, Number(data.readAt) || 0);
      renderList({keepTop:older||resuming&&!following,stick:Boolean(following)});
      if(point)timeline?.show(point,el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      if(initialUnread&&positioning) {
        const marker=positioning;
        const focus=el=>{
          if(current!==conv||positioning!==marker)return;
          el?.scrollIntoView({block:'start',behavior:'instant'});
          positioning='';
          newBelow=initialUnread.count;
          updateJump();
          readVisible();
        };
        if(!timeline?.show(marker,focus,focus))focus();
      }
      if (!older) {
        readVisible();
        if (current.kind === 'channel') paint();
        if (recovering && panel === 'pins') showPins();
      }
      return true;
    } catch (error) {
      if (!active()) return;
      if (!historyReady) { historyFailed = true; renderList(); }
      if(action&&!historyStale)historyLabel();
      if (resuming)historyLabel('История могла измениться',true);
      else toast(error.name === 'TimeoutError' ? 'Переписка не загрузилась вовремя' : error.message || 'Переписка не загрузилась', 'warn');
    } finally {
      clearTimeout(labelTimer);
      if (active()) {
        loading = false;
        historyTask=null;
        historyChanges = null;
        if (historyRefreshPending) {
          historyRefreshPending = false;
          refreshOpenHistory();
        } else if(pendingJump){
          const jump=pendingJump;pendingJump=null;
          if(!historyStale)void jumpTo(jump.id,jump.at);
        }
      }
    }
  }
  function paintNotifyMode() { const b = sheet?.querySelector('[data-notify-mode]'); if (!b) return; const on = conv?.kind === 'channel'; b.hidden = !on; if (!on) return; const mode = modeOf(conv.id); b.dataset.mode = mode; b.title = NOTIFY_LABEL[mode] + ' — нажми, чтобы сменить'; b.setAttribute('aria-label', NOTIFY_LABEL[mode]); }
  function openConversation(next) {
    if (convKey(conv) === convKey(next)) {
      sheet.querySelector('textarea').focus();
      return loadPage();
    }
    saveDraft();
    cancelFollowing();
    tray?.clear();
    resetTimeline();
    conv = next;
    openingMark=readPosition(store,convKey(conv),conv.kind==='channel'?read[conv.id]:0);
    messages = [];
    more = loading = historyRefreshPending = false;
    historyChanges = null;
    replyTo = editing = null;
    cancelPanelRequest();
    panel = thread = '';
    readAt = lastTyping = 0;
    typing.forEach(t => clearTimeout(t.timer));
    typing.clear();
    if (!sheet) buildSheet();
    connectionStatus(streamState);
    sheet.dataset.kind=conv.kind;setPanel(''); paintTyping(); togglePreview(false);
    sheet.querySelector('.channel-title b').textContent = conv.title; sheet.querySelector('.channel-title small').textContent = conv.subtitle || '';
    sheet.querySelector('[data-call]').hidden = conv.kind === 'channel'; sheet.querySelector('[data-call]').title = conv.kind === 'group' ? 'Позвать всех в звонок' : 'Позвонить';
    sheet.querySelector('[data-group-info]').hidden = conv.kind !== 'group';
    sheet.querySelector('.channel-remove').hidden = !canRemoveChannel();
    paintNotifyMode();
    const input = sheet.querySelector('textarea');
    if(store.verified)drafts=store.read(DRAFT_STORE,drafts);
    input.value = activeFlight()?followingDraft(drafts,convKey(conv)):drafts[convKey(conv)] || ''; input.placeholder = conv.kind === 'dm' ? `Сообщение для ${conv.title}` : conv.kind === 'group' ? `Сообщение в «${conv.title}»` : 'Сообщение в канал'; refreshDraftInput(input); context(); refreshSendingUi();
    renderList({stick: true});
    paint(); input.focus();
    return loadPage();
  }
  function open(id) {
    const c = list.find(x => x.id === id); if (!c) return null;
    return openConversation({kind: 'channel', id, title: '#' + c.name, subtitle: c.topic || 'Канал сервера · история сохраняется'});
  }
  // A notification click (desktop) opens the conversation it was about.
  function openPending() { const p = pending; pending = null; if (p?.kind === 'channel') p.messageId?openMessage('channel',p.id,p.messageId):open(p.id); else if (p?.kind === 'dm') listeners.forEach(fn => fn('open-dm', p)); else if (p?.kind === 'group') listeners.forEach(fn => fn('open-group', p)); }
  function openGroup(group) { return openConversation({kind: 'group', id: group.id, title: group.name, subtitle: group.subtitle || 'Беседа'}); }
  function setPending(p) { pending = p; }
  function openDm(friend) { return openConversation({kind: 'dm', id: friend.id, title: friend.name, subtitle: friend.subtitle || 'Личные сообщения'}); }
  function close() { if(!sheet)return;cancelPanelRequest();undock?.(); undock = null; resetTimeline(); typing.forEach(t => clearTimeout(t.timer)); typing.clear(); saveDraft(); cancelFollowing(); tray?.clear(); tray = null; sheet?.remove(); sheet = null; conv = null; historyChanges = null; historyRefreshPending = false; paint();listeners.forEach(fn=>fn('closed',{})); }
  function saveDraft() {
    if (!conv || editing) return;
    const input = sheet.querySelector('textarea');
    const destination=convKey(conv);
    const name=activeFlight()?followingKey(destination):destination;
    const value=input.value.trim()?input.value:'';
    if((drafts[name]||'')===value)return;
    const latest=store.read(DRAFT_STORE,{});
    if((latest[name]||'')!==(drafts[name]||'')&&(latest[name]||'')!==value){
      drafts[name]=value;
      toast('В другом окне уже есть черновик. Текущий текст остался в этом окне.','warn');
      return;
    }
    if(value)drafts[name]=latest[name]=value;
    else {delete drafts[name];delete latest[name];}
    if(!store.write(DRAFT_STORE,latest))toast('Черновик не помещается в хранилище устройства','warn');
  }
  function autosize(t) { t.style.height = 'auto'; t.style.height = Math.min(160, t.scrollHeight) + 'px'; }
  function refreshDraftInput(input) {
    autosize(input);
    refreshPen(input);
    const previewable = Boolean(input.value.trim());
    sheet.querySelector('[data-preview]').hidden = !previewable;
    if (!sheet.querySelector('.channel-preview').hidden) togglePreview(previewable);
  }
  function editedRow(){
    return editing&&messages.find(m=>m.id===editing.id);
  }
  function editConflict(){
    return editState(editing,editedRow());
  }
  function refreshSendingUi() {
    const sending=isSending(),flight=activeFlight(),input=sheet.querySelector('textarea');
    const review=editConflict(),failure=!review&&failures.get(convKey(conv));
    input.disabled=sending&&!flight;
    const button=sheet.querySelector('.channel-send');
    button.disabled=Boolean(review||flight?.failed||sending&&(!flight||flight.queued||!input.value.trim()));
    button.setAttribute('aria-label',flight&&!flight.failed?'Отправить следом':'Отправить');
    sheet.querySelectorAll('.channel-tools [data-attach],.channel-tools [data-channel-poll]').forEach(b => b.disabled=locked());
    sheet.querySelector('.channel-tools [data-emoji]').disabled=input.disabled;
    const following=!flight&&followingDraft(drafts,convKey(conv))||'';
    renderFlight(sheet,{flight,sending,failure,following,
      canOpen:!input.value&&!editing&&!replyTo&&!thread&&!tray?.count()});
    refreshPen(input);
  }
  function startEdit(message, input) {
    if (locked()) return;
    saveDraft();
    editing = message;
    replyTo = null;
    input.value = message.text;
    refreshDraftInput(input);
    context();
    input.focus();
  }
  function restoreNewDraft(input) {
    if (!editing) return;
    if(failures.get(convKey(conv))?.attempt?.editId===editing.id)failures.delete(convKey(conv));
    editing = null;
    input.value = drafts[convKey(conv)] || '';
    refreshDraftInput(input);
  }
  function startReply(message, input) {
    if (locked()) return;
    restoreNewDraft(input);
    replyTo = message;
    context();
    input.focus();
  }
  function context() {
    const root = thread && messages.find(m => m.id === thread), bar = sheet.querySelector('.channel-context'), target = editing || replyTo || root;
    refreshSendingUi();
    const reason=editConflict();
    if(reason){
      const latest=editedRow(),input=sheet.querySelector('textarea');
      const current=editing;
      const valid=()=>bar.isConnected&&!isSending()&&current===editing;
      paintReview(bar,{reason,latest,input,toast,
        accept:useLatest=>{
          if(!valid())return;
          const message=editedRow();
          if(!message||message.text!==latest?.text)return context();
          editing=message;
          if(useLatest){input.value=message.text;refreshDraftInput(input);}
          if(failures.get(convKey(conv))?.attempt?.editId===editing.id)failures.delete(convKey(conv));
          context();
          input.focus({preventScroll:true});
        },
        cancel:()=>{
          if(!valid())return;
          restoreNewDraft(input);context();input.focus({preventScroll:true});
        }
      });
      return;
    }
    bar.hidden = !target;
    if(!target){bar.replaceChildren();return;}
    if (target) bar.innerHTML = `<span>${editing ? 'Изменение' : replyTo ? 'Ответ' : 'В ветке'}: <b>${escHtml(target.name)}</b> ${escHtml(plainChatText(target.text).slice(0, 60))}</span><button type="button" data-cancel aria-label="Отменить"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button>`;
    bar.querySelector('[data-cancel]')?.addEventListener('click', () => {
      if (isSending()) return;
      const leaveThread = !editing && !replyTo;
      const input = sheet.querySelector('textarea');
      restoreNewDraft(input);
      replyTo = null;
      if (leaveThread) setThread('');
      else { context(); input.focus(); }
    });
  }
  function setThread(id) { activeFlight()?.cancel(); positioning='';timeline?.destroy(); timeline = null; thread = id; replyTo = null; renderList({stick: true}); context(); sheet?.querySelector('textarea')?.focus(); }
  // «Предпросмотр» of a long or formatted message before it is sent.
  function togglePreview(force) {
    const pane = sheet.querySelector('.channel-preview'), input = sheet.querySelector('textarea'), button = sheet.querySelector('[data-preview]');
    const on = force ?? pane.hidden; pane.hidden = !on; button.setAttribute('aria-pressed', String(on));
    if (on) pane.innerHTML = `<small>Так сообщение увидят другие</small><div class="chat-rich">${richChatHtml(input.value.trim(), inline)}</div>`;
  }
  function buildSheet() {
    sheet = document.createElement('section'); sheet.className = 'channel-sheet'; sheet.setAttribute('aria-label', 'Переписка');
    sheet.innerHTML = `<header class="channel-top"><div class="channel-title"><b></b><small></small></div><span data-live-state hidden role="status"></span>
        <button type="button" class="vn-latest" data-latest hidden><span></span>${icon('arrow')}</button>
        <button type="button" data-call hidden title="Позвонить" aria-label="Позвонить">${icon('mic')}</button>
        <button type="button" data-group-info hidden title="Участники и настройки беседы" aria-label="Участники и настройки беседы">${icon('users')}</button>
        <button type="button" class="channel-remove" hidden title="Удалить канал" aria-label="Удалить канал">${icon('trash')}</button>
        <button type="button" data-notify-mode hidden title="" aria-label="Уведомления канала"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d="M4,11V7a4,4 0 0 1 8,0v4l1.2,1.5H2.8zM6.6,14h2.8" fill=none stroke=currentColor stroke-width=1.4 stroke-linecap=round stroke-linejoin=round></path></svg></button>
        <button type="button" data-pins title="Закреплённые сообщения" aria-label="Закреплённые сообщения">${icon('pin')}</button>
        <button type="button" data-search title="Поиск" aria-label="Поиск в переписке">${icon('search')}</button><button type="button" data-close aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></header>
      <div class="channel-search" hidden><input type="search" placeholder="Найти в переписке…" aria-label="Поиск в переписке"><div class="channel-results"></div></div>
      <div data-history-state hidden role="status"><span></span><button type="button" data-history-retry hidden>Сверить снова</button></div>
      <div class="vn-scroll-chat">
        <div class="channel-list" role="region" aria-label="История сообщений" tabindex="0"></div>
        <span class="vn-sr" aria-live="polite" data-chat-announcer></span>
      </div>
      <div data-send-state hidden role="status"><span data-send-label></span><bdi data-send-preview hidden></bdi>
        <button type="button" data-send-disarm hidden>Отменить следующее</button><button type="button" data-send-again>Повторить</button></div>
      <div data-next-draft hidden><span>Следующий черновик</span><bdi></bdi><button type="button" data-draft-open>Открыть</button><button type="button" data-draft-copy>Копировать</button></div>
      <div class="channel-typing" hidden aria-live="polite"></div>
      <div class="channel-context" hidden></div>
      <div class="channel-preview" hidden></div>
      <div class="channel-attachments" hidden></div>
      <form class="channel-composer"><textarea rows="1" maxlength="1000" aria-label="Текст сообщения" placeholder="Сообщение в канал"></textarea>
        <div class="channel-tools"><button type="button" data-attach aria-label="Прикрепить файлы" title="Прикрепить файлы — можно несколько, можно перетащить в окно">${icon('image')}</button><button type="button" data-channel-poll aria-label="Создать опрос" title="Опрос">${icon('chart')}</button><button type="button" data-emoji aria-label="Эмодзи">${icon('smile')}</button><button type="button" data-preview hidden aria-pressed="false" title="Посмотреть, как сообщение будет выглядеть">Предпросмотр</button><input type="file" multiple hidden>
        <button type="submit" class="channel-send" aria-label="Отправить">${icon('send')}</button></div></form>
      <div class="channel-drop" hidden><b>Отпусти, чтобы прикрепить</b></div>`;
    document.body.append(sheet);
    undock = dockConversation(sheet,close);
    messageActions(sheet,row=>moreOptions(row.dataset.mid));
    const input = sheet.querySelector('textarea'), form = sheet.querySelector('form'), box = sheet.querySelector('.channel-list');
    mountPen(form,{notify:toast});
    tray = createAttachTray(sheet.querySelector('.channel-attachments'), {key, toast, retainFailed: true});
    bindGallery(box); bindSpoilers(sheet); bindCodeCopy(box, toast); bindCodeCopy(sheet.querySelector('.channel-preview'), toast);
    sheet.querySelector('[data-close]').onclick = close;
    sheet.querySelector('[data-call]').onclick = startCall;
    sheet.querySelector('[data-group-info]').onclick = () => { if (conv?.kind === 'group') listeners.forEach(fn => fn('group-info', {id: conv.id})); };
    sheet.addEventListener('keydown',e=>{
      if(e.key!=='Escape'||e.defaultPrevented||e.isComposing||
          document.querySelector('.emoji-picker,.chat-lightbox,.vn-context,.conv-dialog'))return;
      e.stopPropagation();e.preventDefault();
      if(activeFlight()?.queued){activeFlight().cancel();refreshSendingUi();input.focus({preventScroll:true});}
      else if(panel){setPanel('');input.focus({preventScroll:true});}
      else if((replyTo||editing)&&!isSending())sheet.querySelector('[data-cancel]')?.click();
      else if(!sheet.querySelector('.channel-preview').hidden)togglePreview(false);
      else if(thread)setThread('');
      else close();
    });
    attachMentionPicker({input, people, esc: escHtml, replace:edit=>commitText(input,edit,toast)});
    attachSwipeReply(box, '[data-mid]', art => { const m = messages.find(x => x.id === art.dataset.mid); if (m) startReply(m, input); });
    input.addEventListener('input', () => {
      refreshDraftInput(input); saveDraft();
      if(activeFlight()){
        activeFlight().cancel();
        refreshSendingUi();
      } else if (failures.has(convKey(conv))) {
        const failure = failures.get(convKey(conv));
        if (!failure.attempt?.uncertain) failures.delete(convKey(conv));
        refreshSendingUi();
      }
      else if(followingDraft(drafts,convKey(conv)))refreshSendingUi();
      if (!editing&&input.value.trim() && Date.now() - lastTyping > 3000 && conv) { lastTyping = Date.now(); call(`${base()}/typing`).catch(() => {}); }
    });
    input.addEventListener('keydown', e => {
      if (sendsNow(e, storedEnterMode())) { e.preventDefault(); form.requestSubmit(); }
      if (e.key === 'ArrowUp' && !input.value) { const own = [...messages].reverse().find(m => mine(m) && m.text && !CALL_RE.test(m.text)); if (own) { e.preventDefault(); startEdit(own, input); } }
    });
    sheet.querySelector('[data-preview]').onclick = () => togglePreview();
    function sendError(reason, attempt) {
      const failure = {reason,attempt};
      failures.set(convKey(conv),failure);
      refreshSendingUi();
    }
    // A rejected first POST must not splice its text into a second message
    // being composed. Leave that text and the selection in place. The user
    // can retry the first POST or reopen it for editing.
    function reopenFirst(){
      const flight=activeFlight();
      if(!flight?.failed)return;
      saveDraft();
      flights.delete(flight.key);
      input.value=flight.text;
      refreshDraftInput(input);
      refreshSendingUi();
    }
    sheet.querySelector('[data-send-again]').onclick=()=>{
      if(isSending())return;
      reopenFirst();
      form.requestSubmit();
    };
    sheet.querySelector('[data-send-disarm]').onclick=()=>{
      if(activeFlight()?.failed)reopenFirst();
      else activeFlight()?.cancel();
      refreshSendingUi();
      input.focus({preventScroll:true});
    };
    sheet.querySelector('[data-draft-copy]').onclick=async()=>{
      const text=followingDraft(drafts,convKey(conv));
      if(text)toast(await copyText(text)?'Черновик скопирован':'Не удалось скопировать черновик','neutral');
    };
    sheet.querySelector('[data-draft-open]').onclick=()=>{
      if(locked()||input.value||editing||replyTo||thread||tray.count())return;
      const key=convKey(conv);
      const result=advanceDraft(store,DRAFT_STORE,drafts,key,'');
      if(result.reason==='conflict')return toast('Черновик уже изменён в другом окне','warn');
      if(!result.ok)toast('Черновик не помещается в хранилище устройства','warn');
      failures.delete(key);
      input.value=result.value;
      refreshDraftInput(input);
      refreshSendingUi();
      input.focus();
    };
    sheet.querySelector('[data-history-retry]').onclick = refreshOpenHistory;
    sheet.querySelector('[data-latest]').onclick = () => {
      positioning='';
      timeline?.end(!matchMedia('(prefers-reduced-motion: reduce)').matches &&
        !['minimal','disabled','off'].includes(document.documentElement.dataset.motion));
    };
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if(!conv)return;
      const prior=activeFlight();
      if(prior?.failed)return sheet.querySelector('[data-send-again]').focus();
      if(isSending()){
        if(prior&&input.value.trim()&&!prior.queued){
          if(thread||tray.count()||!prior.arm(conv,input.value)){
            toast('Дождись отправки первого сообщения','neutral');
          }
          refreshSendingUi();
        }
        return;
      }
      if(editConflict())return sheet.querySelector('.vn-edit-review p')?.focus({preventScroll:true});
      const current = conv;
      const target = pathOf(current);
      const destination = convKey(current), owner=store, queue=pendingSends;
      const draft = input.value, text = draft.trim(), editId = editing?.id;
      const original=editId&&messages.find(m=>m.id===editId);
      const files = editId ? [] : tray.ready();
      if (!editId && tray.busy()) return toast('Файл ещё загружается. Дождись загрузки или убери его.', 'neutral');
      if (!editId && tray.failed()) return toast('Повтори загрузку файла или убери его из сообщения', 'warn');
      if (!text && !files.length) return;
      const payload = editId ? {messageId:editId, text} : {text, files, replyToId:replyTo?.id || thread || ''};
      const previous = failures.get(destination)?.attempt;
      const retry = previous?.uncertain && previous.signature === fingerprint(payload);
      let attempt = retry ? previous : prepareAttempt(payload, messages);
      const own = m => editId ? mine(m) : m.peerId === me;
      saveDraft();
      if (!navigator.onLine) return sendError(offlineDraft, attempt);
      queue.add(destination);
      // No optimistic server row. Keep the pending message visibly separate
      // from history until it has an id from SSE or an HTTP receipt.
      const ahead=historyReady&&!historyStale&&owner.verified&&!editId&&!files.length&&!replyTo&&!thread&&
        owner.read(DRAFT_STORE,{})[destination]===draft;
      const flight=ahead?beginFlight(destination,current,draft,attempt):null;
      if(flight){
        flights.set(destination,flight);
        input.value=followingDraft(drafts,destination);
        togglePreview(false);
        refreshDraftInput(input);
        lastTyping=0;
        input.focus({preventScroll:true});
      }
      let confirmed=false;
      refreshSendingUi();
      try {
        let ack;
        if (editId) {
          // Validate the precise page, including edits older than the live
          // tail. While awaiting this GET, SSE can carry a still newer value.
          const initial=editing;
          const published=await beforeEdit(initial,cursor=>getJson(target+'/messages'+cursor,{signal:AbortSignal.timeout(8000)}));
          if(current!==conv||initial!==editing||owner.verified&&owner!==store)return;
          const now=editedRow();
          if(now&&published&&published.text!==now.text&&deliveryOrder.accepts(published,now))replace(published);
          if(now&&!published)remove(editId);
          if(published&&published.text===text&&editedRow()?.text===text)ack=published;
          if(!ack&&(editConflict()||editState(initial,published))){
            if(!editConflict())throw Error(verificationFailed);
            return;
          }
        } else if (retry || !historyReady) {
          let data;
          try { data = await getJson(target+'/messages',{signal:AbortSignal.timeout(10_000)}); }
          catch { throw new Error(verificationFailed); }
          if (current !== conv) return;
          const page = data.messages || [];
          if (retry) {
            ack = findConfirmation(previous,page,own) || findConfirmation(previous,messages,own);
            if (!ack && !canVerify(previous,page,data.more)) throw new Error('Не удалось подтвердить отправку. Проверь предыдущие сообщения.');
          } else attempt = prepareAttempt(payload, page);
          if (!historyReady) refreshOpenHistory();
        }
        if (!ack) {
          try {
            const result = await call(target + (editId ? '/edit' : '/send'),payload,{signal:AbortSignal.timeout(15_000),attempt});
            if (!result.message?.id && result.ok !== true) throw unconfirmed();
            ack = result.message;
          } catch (error) {
            if(owner.verified&&owner!==store)return;
            if (!uncertain(error)) throw error;
            attempt.uncertain = true;
            ack = current === conv && findConfirmation(attempt,messages,own);
            if (!ack && navigator.onLine) {
              const snapshot = await getJson(target+'/messages',{signal:AbortSignal.timeout(5000)}).catch(() => null);
              ack = findConfirmation(attempt,snapshot?.messages || [],own);
            }
            if (!ack) throw unconfirmed();
          }
        }
        if(owner.verified&&owner!==store)return;
        failures.delete(destination);
        if (convKey(conv) === destination) {
          if (!ack?.id || current!==conv) refreshOpenHistory();
          else if (editId) {
            // A later event from another device wins. In particular a
            // reaction that arrived after this edit retains its counters.
            const now=messages.find(m=>m.id===editId);
            if(now&&(now===original||Number(ack.editedAt)>Number(now.editedAt)))replace(ack);
          } else arrive(ack,true);
        }
        if(flight){confirmed=true;return;}
        if (current !== conv) {
          if (!editId && drafts[destination] === draft) {
            delete drafts[destination];
            const latest=store.read(DRAFT_STORE,{});
            if(latest[destination]===draft){
              delete latest[destination];
              store.write(DRAFT_STORE,latest);
            }
            if (convKey(conv) === destination) {
              const active = sheet.querySelector('textarea');
              if (active.value === draft) { active.value = ''; refreshDraftInput(active); }
            }
          }
          return;
        }
        if (editId) restoreNewDraft(input);
        else {
          input.value = '';
          saveDraft();
          refreshDraftInput(input);
        }
        replyTo = null;
        context();
        if (files.length) tray.removeReady(files);
        togglePreview(false);
        lastTyping = 0;
      } catch (error) {
        if(owner.verified&&owner!==store)return;
        const reason = error.message || 'Не удалось отправить сообщение';
        failures.set(destination,{reason,attempt});
        if (current !== conv) toast('Не удалось отправить в «'+current.title+'». '+reason,'warn');
      } finally {
        queue.delete(destination);
        const visible=queue===pendingSends&&convKey(conv)===destination;
        let submitNext=false;
        if(flight&&flights.get(destination)===flight){
          const active=visible?sheet.querySelector('textarea'):null;
          if(confirmed){
            const result=advanceDraft(owner,DRAFT_STORE,drafts,destination,draft);
            if(!result.ok)toast(result.reason==='conflict'?'Черновик изменён в другом окне. Проверь текст перед отправкой.':
              'Не удалось сохранить следующий черновик на устройстве','warn');
            submitNext=result.ok&&current===conv&&input===active&&!thread&&!editing&&!replyTo&&!tray.count()&&
              !historyStale&&navigator.onLine&&input.value===result.value&&flight.consume(conv,result.value);
          }else{
            flight.cancel();
            if(active&&active.value)flight.failed=true;
            else if(active){active.value=draft;refreshDraftInput(active);}
          }
          if(!flight.failed)flights.delete(destination);
        }
        if(visible){
          if(current===conv&&editing)context();
          else refreshSendingUi();
          if (current === conv && document.activeElement === document.body) input.focus();
          if(submitNext&&form.isConnected)form.requestSubmit();
        }
      }
    });
    const file = sheet.querySelector('input[type=file]');
    sheet.querySelector('[data-attach]').onclick = () => file.click();
    function addAttachments(picked){
      if(locked())return toast('Дождись отправки перед добавлением файла','neutral');
      tray.add(picked);
    }
    file.onchange = () => { const picked = [...file.files]; file.value = ''; if (picked.length) addAttachments(picked); };
    input.addEventListener('paste', e => { const picked = [...(e.clipboardData?.files || [])]; if (picked.length) { e.preventDefault(); addAttachments(picked); } });
    // Drag files onto the conversation.
    const drop = sheet.querySelector('.channel-drop'); let depth = 0;
    const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
    sheet.addEventListener('dragenter', e => { if (!hasFiles(e)) return; e.preventDefault(); depth++; drop.hidden = false; });
    sheet.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
    sheet.addEventListener('dragleave', e => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) drop.hidden = true; });
    sheet.addEventListener('drop', e => { if (!hasFiles(e)) return; e.preventDefault(); e.stopPropagation(); depth = 0; drop.hidden = true; addAttachments([...e.dataTransfer.files]); input.focus(); });
    const emoji=form.querySelector('[data-emoji]');
    emoji.onclick=()=>openEmojiPicker(emoji,{title:'Эмодзи в сообщение',keepOpen:true,avoid:form,
      onPick:em=>insertEmoji(input,em)});
    const poll=form.querySelector('[data-channel-poll]');
    poll.onclick=()=>{
      if(!conv||locked())return;
      const current=conv,target=pathOf(current),topic=thread||'';
      openPollComposer(poll,actionSender({
        current:()=>current===conv && (thread||'')===topic,
        owner:m=>m.peerId===me,
        history:()=>messages,
        snapshot:()=>getJson(target+'/messages',{signal:AbortSignal.timeout(6000)}),
        replyToId:topic,
        send:(body,signal,attempt)=>call(target+'/send',body,{signal,attempt}),
        reconcile:()=>refreshOpenHistory(),
        commit:ack=>arrive(ack,true)
      }));
    };
    box.addEventListener('scroll', () => {
      const wasBelow = newBelow;
      updateJump();
      const bottom=timeline?.atEnd();
      if (bottom&&(!wasAtEnd||wasBelow&&!newBelow)) readVisible();
      wasAtEnd=Boolean(bottom);
      if (box.scrollTop < 40 && more && !thread && !historyStale && !loading && box.scrollHeight > box.clientHeight) loadPage(true);
    }, {passive: true});
    box.addEventListener('click', async e => {
      if (e.target.closest('[data-reload-history]')) return loadPage();
      const fill=e.target.closest('[data-fill]');
      if (fill) {
        if(historyStale)return refreshOpenHistory();
        if(loading||!historyGap)return;
        box.focus({preventScroll:true});
        return loadPage(true,false,{direction:fill.dataset.fill});
      }
      if (e.target.closest('[data-more]')) return historyStale?refreshOpenHistory():loadPage(true);
      const th = e.target.closest('[data-thread]'); if (th) return setThread(th.dataset.thread);
      if (e.target.closest('[data-thread-exit]')) return setThread('');
      const callBtn = e.target.closest('[data-call-room]'); if (callBtn) return joinRoom(callBtn.dataset.callRoom, conv?.title || '');
      const jump = e.target.closest('[data-jump]'); if (jump) return jumpTo(jump.dataset.jump);
      const link = e.target.closest('a.chat-link'), toMessage = link && link.href.startsWith(location.origin + '/') && MESSAGE_LINK_RE.exec(link.href);
      if (toMessage) { e.preventDefault(); return openMessage(toMessage[1], toMessage[2], toMessage[3]); }
      const chip = e.target.closest('[data-chat-react]'), art = e.target.closest('[data-mid]');
      const m = art && messages.find(x => x.id === art.dataset.mid);
      if (chip && m) return react(m, chip.dataset.emoji);
      const actButton = e.target.closest('[data-act]'), act = actButton?.dataset.act; if (!act || !m) return;
      if(act==='profile')listeners.forEach(fn=>fn('open-profile',{id:m.accountId,member:m.peerId}));
      if (act === 'reply') startReply(m, input);
      if (act === 'edit') startEdit(m, input);
      if (act === 'delete') { const here = conv; try { await call(`${base()}/delete`, {messageId: m.id}); if (here === conv) remove(m.id); } catch (error) { toast(error.message, 'warn'); } }
      if (act === 'react') openEmojiPicker(actButton.offsetWidth?actButton:art.querySelector('[data-vn-message-actions]')||actButton, {title: 'Реакция', onPick: em => react(m, em)});
      if (act === 'history') showHistory(m);
    });
    sheet.querySelector('[data-search]').onclick = () => setPanel(panel === 'search' ? '' : 'search');
    sheet.querySelector('[data-pins]').onclick = () => setPanel(panel === 'pins' ? '' : 'pins');
    sheet.querySelector('[data-notify-mode]').onclick = () => { if (conv?.kind !== 'channel') return; const mode = nextMode(modeOf(conv.id)); if (mode === 'mentions') delete notifyModes[conv.id]; else notifyModes[conv.id] = mode; save('voxora-channel-notify', notifyModes); paintNotifyMode(); toast(NOTIFY_LABEL[mode], 'neutral'); paint(); };
    const field=sheet.querySelector('.channel-search input');
    field.addEventListener('input',()=>{
      cancelPanelRequest();
      const query=field.value.trim();
      resultText(query.length>=2?'Ищем…':query?'Введи хотя бы два знака':'');
      if(query.length<2)return;
      const current=conv;
      searchTimer=setTimeout(()=>{if(conv===current&&panel==='search')search(query);},190);
    });
    sheet.querySelector('.channel-search').addEventListener('keydown',e=>{
      if(e.defaultPrevented||e.isComposing)return;
      const items=Array.from(sheet.querySelectorAll('[data-hit]'));
      if(!items.length)return;
      const index=items.indexOf(e.target);
      if(e.key==='Enter'&&e.target===field){e.preventDefault();items[0].click();return;}
      if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
      e.stopPropagation();e.preventDefault();
      const next=index+(e.key==='ArrowUp'?-1:1);
      if(next<0&&panel==='search'&&index>=0)field.focus();
      else items[next<0?items.length-1:next%items.length].focus();
    });
    sheet.querySelector('.channel-remove').onclick = async () => {
      if (!confirm('Удалить канал вместе со всей историей? Это нельзя отменить.')) return;
      try { await call(`${base()}/remove-channel`); close(); } catch (error) { toast(error.message, 'warn'); }
    };

  }
  let searchTimer=0,panelRequest=null;
  function cancelPanelRequest(){
    clearTimeout(searchTimer);
    panelRequest?.abort();panelRequest=null;
  }
  document.addEventListener('keydown',e=>{
    if(!sheet||e.defaultPrevented||e.isComposing||e.repeat||e.code!=='KeyF'||!(e.ctrlKey||e.metaKey)
      ||document.querySelector('.modal-bg,.conv-dialog,.emoji-picker,.chat-lightbox'))return;
    e.preventDefault();
    if(panel!=='search')setPanel('search');
    else{const input=sheet.querySelector('.channel-search input');input.focus();input.select();}
  });
  function resultText(text,retry){
    if(!sheet)return;
    const out=sheet.querySelector('.channel-results');
    out.replaceChildren();
    if(!text)return;
    const status=document.createElement('small');status.setAttribute('role','status');status.textContent=text;
    out.append(status);
    if(retry){
      const again=document.createElement('button');again.type='button';again.dataset.retrySearch='';
      again.textContent='Повторить';again.onclick=retry;
      out.append(again);
    }
  }
  // The strip under the header shows either the search or the pinned messages.
  function setPanel(next) {
    cancelPanelRequest();
    panel = next; const strip = sheet.querySelector('.channel-search'), field = strip.querySelector('input');
    strip.hidden = !panel; field.hidden = panel !== 'search'; sheet.querySelector('[data-pins]').setAttribute('aria-pressed', String(panel === 'pins')); sheet.querySelector('[data-search]').setAttribute('aria-pressed', String(panel === 'search'));
    strip.querySelector('.channel-results').innerHTML = '';
    if (panel === 'search') { field.value = ''; field.focus(); } else if (panel === 'pins') showPins();
  }
  function hitMarkup(m,query){
    const text=plainChatText(m.text)||(m.files?.length?m.files.map(f=>f.name).join(', '):m.image?'Изображение':'');
    return `<button type="button" data-hit="${escHtml(m.id)}" data-at="${Number(m.at)||0}"><b>${excerpt(m.name,query,escHtml)}</b><small>${timeOf(m.at)}</small><span>${excerpt(text,query,escHtml)}</span></button>`;
  }
  function bindHits(out) {
    out.querySelectorAll('[data-hit]').forEach(b=>b.onclick=()=>{
      const current=conv;
      setPanel('');
      if(current===conv){sheet.querySelector('.channel-list').focus({preventScroll:true});void jumpTo(b.dataset.hit,Number(b.dataset.at));}
    });
  }
  async function panelResults(kind,query=''){
    cancelPanelRequest();
    const current=conv,controller=new AbortController();
    panelRequest=controller;
    const live=()=>panelRequest===controller&&current===conv&&panel===kind&&
      (kind!=='search'||sheet.querySelector('.channel-search input').value.trim()===query);
    resultText(kind==='search'?'Ищем…':'Загружаем…');
    const timer=setTimeout(()=>controller.abort(),12000);
    try{
      const suffix=kind==='search'?'/search?q='+encodeURIComponent(query):'/pins';
      const data=await getJson(pathOf(current)+suffix,{signal:controller.signal});
      if(!live())return;
      const hits=Array.isArray(data.messages)?data.messages:[];
      if(!hits.length){resultText(kind==='search'?'Ничего не нашлось':'Закреплённых сообщений пока нет');return;}
      const target=sheet.querySelector('.channel-results');
      const title=kind==='search'?'Найдено':'Закреплённые';
      target.innerHTML=`<small role="status" class="channel-results-title">${title} · ${hits.length}</small>`+hits.reverse().map(m=>hitMarkup(m,query)).join('');
      bindHits(target);
    }catch{
      if(live())resultText('Не удалось загрузить сообщения.',()=>panelResults(kind,query));
    }finally{
      clearTimeout(timer);
      if(controller===panelRequest)panelRequest=null;
    }
  }
  function showPins(){return panelResults('pins');}
  // Личный звонок: a fresh unlisted room, an invite message in the DM, then join it.
  async function startCall() {
    if (conv?.kind !== 'dm' && conv?.kind !== 'group') return;
    const roomId = 'call-' + [...crypto.getRandomValues(new Uint8Array(5))].map(b => b.toString(16).padStart(2, '0')).join('');
    try { await call(`${base()}/send`, {text: `📞 Звонок: /room/${roomId}`}); joinRoom(roomId, conv.title, {unlisted: true}); }
    catch (error) { toast(error.message, 'warn'); }
  }
  async function react(m, emoji) { const here = conv; try { const response = await call(`${base()}/react`, {messageId: m.id, emoji}); if (here === conv && response.message && m === messages.find(item => item.id === m.id)) replace(response.message); } catch (error) { toast(error.message, 'warn'); } }
  function search(q){return panelResults('search',q);}
  async function jumpTo(id,at=0) {
    const current = conv;
    if(!current||!id)return;
    if(loading||historyStale){
      pendingJump={id,at};
      if(!loading)refreshOpenHistory();
      return;
    }
    if(!messages.some(m=>m.id===id)&&(more||historyGap)){
      if(!await loadPage(true,false,{seek:{id,at}}))return;
    }
    if (!current || current !== conv) return;
    positioning='';
    if (thread && !threadIds(thread).has(id)) setThread('');
    highlight(id);
  }
  function highlight(id) {
    const found = timeline?.show(id, el => {
      el.scrollIntoView({block:'center',behavior:'instant'});
      el.classList.remove('is-found');
      requestAnimationFrame(() => el.classList.add('is-found'));
    });
    if (!found) toast('Сообщение уже удалено или недоступно', 'neutral');
  }
  // A link to a message, a search hit or a saved message: open the place and show the message.
  async function openMessage(kind, id, mid, title = '', at = 0) {
    const room = liveRoom();
    if (kind === 'room') { if (room && room.id === id) { closeDialogs(); room.open(mid); } else toast('Это сообщение из чата комнаты — зайди в ту комнату, чтобы его увидеть', 'neutral'); return; }
    closeDialogs();
    if (!(conv && conv.kind === kind && conv.id === id)) {
      if (kind === 'channel') { if (!list.some(c => c.id === id)) return toast('Такого канала больше нет', 'neutral'); await open(id); }
      else if (kind === 'group') await openGroup({id, name: title || 'Беседа'});
      else await openDm({id, name: title || 'Личные сообщения'});
    }
    if (conv?.kind === kind && conv.id === id) await jumpTo(mid,at);
  }
  const closeDialogs = () => document.querySelectorAll('.conv-dialog-bg').forEach(d => {
    if(d.dispatchEvent(new Event('veynelo-dismiss',{cancelable:true})))d.remove();
  });

  // ---- «Ещё» menu of a message ----
  function moreOptions(id) {
    const m=messages.find(item=>item.id===id),here=conv;
    if(!m||!here||CALL_RE.test(m.text||''))return [];
    const options=[
      ['forward','forward','Переслать',()=>forwardDialog(m)],
      ['pin','pin',m.pinned?'Открепить':'Закрепить',async()=>{
        try {
          await call(`${base()}/pin`,{messageId:m.id});
          if(here===conv)toast(m.pinned?'Сообщение откреплено':'Сообщение закреплено','good');
        } catch(error){toast(error.message,'warn');}
      }],
      ['save','bookmark',isSaved(m.id)?'Убрать из сохранённого':'Сохранить себе',()=>toggleSaved(m)],
      ['link','link','Копировать ссылку',async()=>{
        const ok=await copyText(linkOf(here.kind,here.id,m.id));
        toast(ok?'Ссылка на сообщение скопирована':'Не удалось скопировать',ok?'good':'warn');
      }]
    ];
    if(m.text)options.unshift(['copy','copy','Копировать текст',async()=>{
      const ok=await copyText(m.text);
      toast(ok?'Текст скопирован':'Не удалось скопировать',ok?'good':'warn');
    }]);
    if(m.text&&!parsePoll(m.text))options.splice(1,0,['quote','quote','Цитировать',()=>
      appendQuote(sheet.querySelector('textarea'),plainChatText(m.text),toast)]);
    if(m.edits||m.editedAt)options.push(['history','clock','История правок',()=>showHistory(m)]);
    return options.map(([key,icon,label,run])=>({key,icon,label,run:()=>{
      if(here===conv&&messages.includes(m))return run();
    }}));
  }
  function toggleSaved(m, place = conv) {
    if (isSaved(m.id)) saved = saved.filter(s => s.id !== m.id);
    else saved = [{id: m.id, kind: place.kind, conv: place.id, title: place.title, name: m.name, text: plainChatText(m.text).slice(0, 300), files: (m.files || []).map(f => f.name).slice(0, 5), at: m.at, savedAt: Date.now()}, ...saved].slice(0, 300);
    store.write(SAVED_STORE, saved); toast(isSaved(m.id) ? 'Сохранено — кнопка с закладкой рядом с «Каналы»' : 'Убрано из сохранённого', 'good'); if (sheet) renderList();
  }
  // ---- small dialogs ----
  function dialog(title, inner, wide = false) {
    const wrap = document.createElement('div'); wrap.className = 'modal-bg conv-dialog-bg';
    wrap.innerHTML = `<section class="modal conv-dialog ${wide ? 'is-wide' : ''}" role="dialog" aria-modal="true" aria-label="${escHtml(title)}"><header><h3>${escHtml(title)}</h3><button type="button" data-close aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></header>${inner}</section>`;
    const previous = document.activeElement, shut = () => {
      if(!wrap.isConnected)return;
      wrap.dispatchEvent(new Event('closing'));
      wrap.remove(); previous?.focus?.({preventScroll:true});
    };
    wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) shut(); });
    bindDialog(wrap,shut);
    document.body.append(wrap); return {wrap, shut};
  }
  async function showHistory(m) {
    const selected=conv;
    const data = await getJson(`${base()}/history?id=${encodeURIComponent(m.id)}`).catch(() => null); if (!data) return toast('Историю не удалось получить', 'warn');
    if(selected!==conv)return;
    const rows = [...data.history, {...data.current, now: true}].map(h => `<li class="${h.now ? 'is-now' : ''}"><time>${timeOf(h.at)}${h.now ? ' · сейчас' : ''}</time><div class="chat-rich">${richChatHtml(h.text, inline)}</div></li>`).join('');
    const d = dialog('История правок', `<div class="conv-dialog-body"><p class="conv-dialog-note">${data.history.length ? 'Как сообщение выглядело раньше — от первого варианта к текущему.' : 'Сообщение менялось до того, как история начала сохраняться — прежних вариантов нет.'}</p><ol class="chat-history">${rows}</ol></div>`);
    d.wrap.querySelector('[data-close]').focus();
  }
  async function places() {
    const out = list.map(c => ({kind: 'channel', id: c.id, title: '#' + c.name}));
    try { const mine = await call('/api/account/me'); for (const f of mine.friends || []) out.push({kind: 'dm', id: f.id, title: f.name}); for (const g of mine.groups || []) out.push({kind: 'group', id: g.id, title: 'Беседа «' + g.name + '»'}); } catch {}
    const room = liveRoom(); if (room) out.unshift({kind: 'room', id: room.id, title: 'Чат комнаты «' + room.title + '»'});
    return out;
  }
  async function forwardDialog(m, source = conv) {
    const owner=store;
    const all = (await places()).filter(p => !(source && p.kind === source.kind && p.id === source.id));
    if(owner.verified&&owner!==store)return;
    const d = dialog('Переслать сообщение', `<div class="conv-dialog-body"><div class="forward-quote"><b>${escHtml(m.name)}</b><span>${escHtml(plainChatText(m.text).slice(0, 140) || ((m.files || []).length ? '📎 ' + m.files.map(f => f.name).join(', ') : ''))}</span></div>
      <input type="search" class="conv-dialog-search" placeholder="Куда: канал или человек" aria-label="Куда переслать"><div class="forward-list" role="listbox"></div></div>`);
    const field = d.wrap.querySelector('input'), box = d.wrap.querySelector('.forward-list');
    const draw = () => { const q = field.value.trim().toLocaleLowerCase('ru'), shown = all.filter(p => p.title.toLocaleLowerCase('ru').includes(q));
      box.innerHTML = shown.length ? shown.map(p => `<button type="button" role="option" data-forward="${escHtml(p.kind)}:${escHtml(p.id)}">${icon(p.kind === 'channel' ? 'hash' : p.kind === 'room' ? 'chat' : 'users')}<span>${escHtml(p.title)}</span></button>`).join('') : '<small>Некуда переслать: нет других каналов и друзей с таким названием.</small>'; };
    field.oninput = draw; draw(); field.focus();
    box.onclick = async e => {
      const b = e.target.closest('[data-forward]'); if (!b) return; const [kind, ...restId] = b.dataset.forward.split(':'), id = restId.join(':'), target = all.find(p => p.kind === kind && p.id === id);
      const payload = {text: m.text || '', files: (m.files || []).map(f => f.id), forwardFrom: m.forwardFrom || m.name};
      try {
        if (kind === 'room') await liveRoom().send(payload); else await call(`${pathOf({kind, id})}/send`, payload);
        d.shut(); toast(`Переслано: ${target.title}`, 'good');
      } catch (error) { toast(error.message || 'Не удалось переслать', 'warn'); }
    };
  }
  // ---- one search over everything; the same window shows «Сохранённое» ----
  async function openSearch({saved: savedMode = false, query = ''} = {}) {
    closeDialogs();
    const owner=store,all = await places();
    if(owner.verified&&owner!==store)return;
    const d = dialog(savedMode ? 'Сохранённое' : 'Поиск по всему', `<div class="conv-dialog-body">
      <div class="global-search-tabs" role="tablist"><button type="button" role="tab" data-gs-tab="search" aria-selected="${!savedMode}">Поиск</button><button type="button" role="tab" data-gs-tab="saved" aria-selected="${savedMode}">Сохранённое <i>${saved.length}</i></button></div>
      <div class="global-search-form"><input type="search" class="conv-dialog-search" data-gs-q placeholder="Слово, имя файла или человека" aria-label="Что искать" value="${escHtml(query)}">
        <div class="global-search-filters"><label>От кого<input type="text" data-gs-from maxlength="32" placeholder="имя"></label>
          <label>Где<select data-gs-in><option value="">везде</option>${all.map(p => `<option value="${escHtml(p.kind + ':' + p.id)}">${escHtml(p.title)}</option>`).join('')}</select></label>
          <label>Когда<select data-gs-when><option value="">за всё время</option><option value="1">сегодня</option><option value="7">за неделю</option><option value="30">за месяц</option></select></label>
          <label class="global-search-check"><input type="checkbox" data-gs-files> только с файлами</label></div></div>
      <div class="global-search-results" aria-live="polite"></div></div>`, true);
    const $ = sel => d.wrap.querySelector(sel), out = $('.global-search-results'); let mode = savedMode ? 'saved' : 'search', timer = 0, serial = 0;
    d.wrap.addEventListener('closing',()=>{++serial;clearTimeout(timer);});
    const row = (place, m, extra = '') => `<button type="button" class="global-hit" data-at="${Number(m.at)||0}" data-open="${escHtml(place.kind)}|${escHtml(place.id)}|${escHtml(m.id)}|${escHtml(place.title)}"><span class="global-hit-where">${icon(place.kind === 'channel' ? 'hash' : place.kind === 'dm' ? 'users' : 'chat')}${escHtml(place.title)}</span><b>${escHtml(m.name)}</b><time>${timeOf(m.at)}</time><span class="global-hit-text">${escHtml(plainChatText(m.text).slice(0, 180) || '')}${(m.files || []).length ? ` <i>📎 ${escHtml(m.files.map(f => f.name || f).join(', '))}</i>` : m.image ? ' <i>🖼 картинка</i>' : ''}</span>${extra}</button>`;
    async function run() {
      const mine = ++serial; $('.global-search-form').hidden = mode !== 'search';
      d.wrap.querySelectorAll('[data-gs-tab]').forEach(t => t.setAttribute('aria-selected', String(t.dataset.gsTab === mode)));
      if (mode === 'saved') {
        out.innerHTML = saved.length ? saved.map(s => row({kind: s.kind, id: s.conv, title: s.title}, {id: s.id, name: s.name, text: s.text, at: s.at, files: s.files || []}, `<span class="global-hit-remove" role="button" tabindex="0" data-unsave="${escHtml(s.id)}" aria-label="Убрать из сохранённого"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></span>`)).join('')
          : '<p class="conv-dialog-note">Здесь будут сообщения, которые ты сохранишь себе: открой «Ещё» у любого сообщения и нажми «Сохранить себе». Список хранится на этом компьютере.</p>';
        return;
      }
      const q = $('[data-gs-q]').value.trim(), from = $('[data-gs-from]').value.trim(), where = $('[data-gs-in]').value, days = Number($('[data-gs-when]').value), withFiles = $('[data-gs-files]').checked;
      if (q.length < 2 && !withFiles && !from) { out.innerHTML = '<p class="conv-dialog-note">Поиск идёт по всем каналам, личной переписке и чату комнаты, в которой ты сейчас. Введи хотя бы две буквы.</p>'; return; }
      const after = days ? Date.now() - days * 86400000 : 0, hits = [];
      // The room chat lives only in the app while the room is open — it is searched here.
      const room = liveRoom();
      if (room && (!where || where === 'room:' + room.id)) {
        const needle = q.toLocaleLowerCase('ru');
        for (const m of room.messages()) {
          if (m.at < after) continue; if (withFiles && !(m.image || (m.files || []).length)) continue; if (from && m.name.toLocaleLowerCase('ru') !== from.toLocaleLowerCase('ru')) continue;
          if (q.length >= 2 && !(String(m.text || '').toLocaleLowerCase('ru').includes(needle) || (m.files || []).some(f => f.name.toLocaleLowerCase('ru').includes(needle)))) continue;
          hits.push({place: {kind: 'room', id: room.id, title: 'Чат комнаты'}, m});
        }
      }
      if (!where.startsWith('room:')) {
        const params = new URLSearchParams(); if (q) params.set('q', q); if (from) params.set('from', from); if (where) params.set('in', where); if (withFiles) params.set('files', '1'); if (after) params.set('after', String(after));
        out.setAttribute('aria-busy', 'true');
        const data = await getJson('/api/search?' + params).catch(error => ({error: error.message, results: []}));
        if (mine !== serial) return; out.removeAttribute('aria-busy');
        if (data.error) { out.innerHTML = `<p class="conv-dialog-note">Поиск не сработал: ${escHtml(data.error)}</p>`; return; }
        for (const r of data.results || []) hits.push({place: {kind: r.kind, id: r.id, title: r.kind === 'channel' ? '#' + r.name : r.kind === 'group' ? 'Беседа «' + r.name + '»' : r.name}, m: r.message});
      }
      hits.sort((a, b) => b.m.at - a.m.at);
      out.innerHTML = hits.length ? `<small class="channel-results-title">Найдено: ${hits.length}${hits.length >= 100 ? ' (показаны последние)' : ''}</small>` + hits.map(h => row(h.place, h.m)).join('') : '<p class="conv-dialog-note">Ничего не нашлось. Попробуй другое слово или убери фильтры.</p>';
    }
    d.wrap.querySelectorAll('[data-gs-tab]').forEach(t => t.onclick = () => { mode = t.dataset.gsTab; run(); if (mode === 'search') $('[data-gs-q]').focus(); });
    d.wrap.querySelectorAll('[data-gs-q],[data-gs-from]').forEach(el => el.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 280); }));
    d.wrap.querySelectorAll('[data-gs-in],[data-gs-when],[data-gs-files]').forEach(el => el.addEventListener('change', run));
    out.addEventListener('click', e => {
      const un = e.target.closest('[data-unsave]'); if (un) { e.stopPropagation(); saved = saved.filter(s => s.id !== un.dataset.unsave); store.write(SAVED_STORE, saved); d.wrap.querySelector('[data-gs-tab=saved] i').textContent = saved.length; run(); if (sheet) renderList(); return; }
      const hit = e.target.closest('[data-open]'); if (!hit) return; const [kind, id, mid, title] = hit.dataset.open.split('|'); openMessage(kind, id, mid, title, Number(hit.dataset.at));
    });
    run(); if (mode === 'search') $('[data-gs-q]').focus(); else d.wrap.querySelector('[data-close]').focus();
    return d;
  }
  // Inline name field under the «Каналы» header (window.prompt does not exist in Electron).
  function createDialog(e) {
    const nav = e.currentTarget.closest('[data-channels-nav]'); if (!nav || nav.querySelector('.channel-new')) return nav?.querySelector('.channel-new input')?.focus();
    const form = document.createElement('form'); form.className = 'channel-new';
    form.innerHTML = '<input maxlength="32" placeholder="Название: игры, мемы…" aria-label="Название нового канала" autocomplete="off"><button type="submit">Создать</button>';
    nav.querySelector('.channels-head').after(form);
    const input = form.querySelector('input'); input.focus();
    const cancel = () => form.remove();
    input.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.stopPropagation(); cancel(); } });
    form.addEventListener('submit', async ev => {
      ev.preventDefault(); const name = input.value.trim(); if (!name) return cancel();
      try { const {channel} = await call('/api/channels/create', {name}); cancel(); list = list.some(c => c.id === channel.id) ? list : [...list, channel]; paint(); open(channel.id); }
      catch (error) { toast(error.message, 'warn'); input.focus(); }
    });
  }

  refresh(); connect(); fileLimits();
  // Full screen renders replace #app's children; watch only that level (not the subtree, so chat traffic is free).
  const appRoot = document.getElementById('app');
  if (appRoot) new MutationObserver(() => { if (document.querySelector('[data-channels-nav]:empty,[data-friends-nav]:empty')) paint(); }).observe(appRoot, {childList: true});
  return {unfinished, paint, setAccount, open, openDm, close, refresh, call, getJson, memberKey: () => key, on: fn => { listeners.add(fn); return () => listeners.delete(fn); },
    current: () => conv, isOpen: () => Boolean(conv), unreadCount: () => list.filter(unread).length, openPending, setPending, hidden, mentionCount: () => mentions.size,
    pending: () => pending, channels: () => list, attach: files => { if (!sheet || !tray) return false; tray.add(files); sheet.querySelector('textarea')?.focus(); return true; }, openGroup, setBlocked: next => { blocked = next instanceof Set ? next : new Set(); if (sheet) renderList(); }, memberId: () => me, setNavExtra: next => { navExtra = next; paint(); }, openSearch, openMessage, forwardDialog, toggleSaved, isSaved, linkOf, setRoom: next => { roomBridge = next; }, places};
}
