// Conversations: server text channels and direct messages between friends (server.mjs handleChannels / handleAccounts).
// Channel list lives in [data-channels-nav] (lobby and room sidebars); a conversation opens in a side sheet with
// paging, live updates, unread, drafts, search, replies, own edit/delete, reactions, pictures and call invites.
// 12.0: files of any type (several per message), forward, link to a message, link previews, pins list, saved
// messages, one search over everything, «печатает…», «прочитано» in direct messages, edit history, block formatting.
import {linkifyHtml, formatChatHtml, plainChatText, youtubeCardMarkup} from './chat-links.js';
import {sendsNow, storedEnterMode} from './enter-send.js';
import {reactionsMarkup, mentionedIds, highlightMentions, attachMentionPicker, attachSwipeReply} from './chat-extras.js';
import {openEmojiPicker} from './emoji-picker.js';
import {richChatHtml, worthPreview, bindCodeCopy, copyText} from './chat-rich.js';
import {createAttachTray, filesMarkup, bindGallery, previewSlot, fillPreviews, fileLimits} from './chat-files.js';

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
const timeOf = at => { const d = new Date(at), now = new Date(); const t = d.toLocaleTimeString('ru-RU', {hour: '2-digit', minute: '2-digit'}); return d.toDateString() === now.toDateString() ? t : `${d.toLocaleDateString('ru-RU', {day: 'numeric', month: 'short'})} ${t}`; };

export function createChannels({getName, icon, toast = () => {}, tone = () => {}, joinRoom = () => {}, notify = () => {}}) {
  const key = memberKey(); let me = '';
  memberIdOf(key).then(id => { me = id; paint(); }).catch(() => {});
  // conv: {kind:'channel'|'dm', id, title, subtitle}
  let list = [], conv = null, messages = [], more = false, loading = false, sheet = null, es = null, replyTo = null, editing = null, panel = '', thread = '', pending = null, tray = null, readAt = 0, lastTyping = 0;
  // The room chat (app.js) plugs in here: forward into the room, search its messages, open one of them.
  let navExtra = null;   // {markup:()=>html, bind:(nav)=>void} — one more block under the channel list (server events)
  let roomBridge = null;   // {id, title, active:()=>bool, messages:()=>[], send:({text,files,forwardFrom})=>Promise, open:(messageId)=>void}
  const liveRoom = () => roomBridge && roomBridge.active() ? roomBridge : null;
  // 14.0: per-channel notifications. 'mentions' is the default and is not stored.
  const NOTIFY_LABEL = {all: 'Уведомления: все сообщения', mentions: 'Уведомления: только упоминания', none: 'Уведомления: выключены'};
  const notifyModes = load('voxora-channel-notify', {}), modeOf = id => ['all', 'none'].includes(notifyModes[id]) ? notifyModes[id] : 'mentions';
  const nextMode = mode => mode === 'mentions' ? 'all' : mode === 'all' ? 'none' : 'mentions';
  const listeners = new Set(), read = load(READ_STORE, {}), drafts = load(DRAFT_STORE, {}), mentions = new Set(load(MENTION_STORE, [])), typing = new Map();
  let saved = load(SAVED_STORE, []); if (!Array.isArray(saved)) saved = [];
  // «@Имя» for the current profile name; authors of loaded messages are the people the picker offers.
  const mentionsMe = text => { const name = getName(); return Boolean(name) && mentionedIds(text, [{id: 'me', name}]).includes('me'); };
  const people = () => { const seen = new Map(); for (const m of messages) if (m.name && m.peerId !== me) seen.set(m.name.toLocaleLowerCase('ru'), {id: m.peerId, name: m.name}); return [...seen.values()]; };
  const hidden = () => document.visibilityState !== 'visible' || !document.hasFocus();
  const convKey = c => c ? `${c.kind}:${c.id}` : '';
  const pathOf = c => c.kind === 'dm' ? `/api/dm/${encodeURIComponent(c.id)}` : c.kind === 'group' ? `/api/group/${encodeURIComponent(c.id)}` : `/api/channels/${encodeURIComponent(c.id)}`;
  let blocked = new Set();   // device ids of people in my block list: their messages are not shown
  const base = () => pathOf(conv);
  const body = extra => JSON.stringify({memberKey: key, name: getName() || 'Гость', ...extra});
  async function call(path, extra = {}) {
    const res = await fetch(path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: body(extra)});
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Не получилось');
    return data;
  }
  const getJson = async path => { const res = await fetch(path, {cache: 'no-store', headers: {'X-Voxora-Key': key}}); if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Не получилось'); return res.json(); };
  const unread = c => modeOf(c.id) !== 'none' && c.last && (!read[c.id] || c.last.at > read[c.id]) && c.last.name !== getName();
  const isSaved = id => saved.some(s => s.id === id);
  const linkOf = (kind, id, mid) => `${location.origin}/#m/${kind}/${id}/${mid}`;

  // ---- sidebar list ----
  function navMarkup() {
    const open = conv?.kind === 'channel' ? conv.id : '';
    const items = list.map(c => `<button type="button" class="channel-link ${c.id === open ? 'is-open' : ''} ${unread(c) ? 'is-unread' : ''}" data-channel-open="${escHtml(c.id)}" title="${escHtml(c.topic || c.name)}"><span class="channel-hash">${icon('hash')}</span><b>${escHtml(c.name)}</b>${mentions.has(c.id) ? '<i class="channel-at" aria-label="Тебя упомянули">@</i>' : unread(c) ? '<i class="channel-dot" aria-label="Есть новые"></i>' : ''}</button>`).join('');
    return `<div class="channels-head"><span>Каналы</span><span class="channels-head-tools"><button type="button" data-global-search title="Поиск по всем каналам и переписке" aria-label="Поиск по всем каналам и переписке">${icon('search')}</button><button type="button" data-saved-open title="Сохранённое" aria-label="Сохранённые сообщения">${icon('bookmark')}</button><button type="button" data-channel-create title="Новый канал" aria-label="Новый канал">${icon('plus')}</button></span></div>${items || '<small class="channels-empty">Загружаем…</small>'}${navExtra ? navExtra.markup() : ''}`;
  }
  function paint() {
    document.querySelectorAll('[data-channels-nav]').forEach(nav => {
      const html = navMarkup(); if (nav.dataset.html === html && nav.innerHTML) return; nav.dataset.html = html; nav.innerHTML = html;
      nav.querySelectorAll('[data-channel-open]').forEach(b => b.onclick = () => open(b.dataset.channelOpen));
      nav.querySelector('[data-channel-create]').onclick = createDialog;
      nav.querySelector('[data-global-search]').onclick = () => openSearch();
      nav.querySelector('[data-saved-open]').onclick = () => openSearch({saved: true});
      navExtra?.bind(nav);
    });
    listeners.forEach(fn => fn('paint'));
  }
  async function refresh() { try { list = (await getJson('/api/channels')).channels || []; paint(); } catch {} }

  // ---- live stream: one-time ticket, reconnect with a fresh ticket ----
  async function connect() {
    if (es) return;
    let ticket = '';
    try { ticket = (await call('/api/channels/ticket')).ticket; } catch {}
    es = new EventSource(`/api/channels/stream${ticket ? `?ticket=${ticket}` : ''}`);
    const on = (name, fn) => es.addEventListener(name, e => { try { fn(JSON.parse(e.data)); } catch {} });
    on('channels-changed', d => { list = d.channels || []; if (conv?.kind === 'channel' && !list.some(c => c.id === conv.id)) close(); paint(); });
    on('channel-message', ({channelId, message}) => {
      const c = list.find(x => x.id === channelId); if (c) { c.last = {at: message.at, name: message.name, text: plainChatText(message.text).slice(0, 80) || ((message.files || []).length ? '📎 файл' : '')}; c.count++; }
      const here = conv?.kind === 'channel' && channelId === conv.id;
      if (here) { stopTyping(message.peerId); arrive(message); markRead(); }
      const mode = modeOf(channelId);
      if (message.peerId !== me && mode === 'all' && !mentionsMe(message.text) && (!here || hidden())) {
        pending = {kind: 'channel', id: channelId}; if (!here) tone('message');
        notify({kind: 'message', title: `${message.name} в #${c?.name || 'канале'}`, body: plainChatText(message.text).slice(0, 160) || 'файл', action: 'open-conversation'});
      }
      if (message.peerId !== me && mode !== 'none' && mentionsMe(message.text) && (!here || hidden())) {
        if (!here) { mentions.add(channelId); save(MENTION_STORE, [...mentions]); tone('mention'); }
        pending = {kind: 'channel', id: channelId};
        notify({kind: 'mention', title: `${message.name} упоминает тебя в #${c?.name || 'канале'}`, body: plainChatText(message.text).slice(0, 160), action: 'open-conversation', urgent: true});
      }
      paint();
    });
    on('channel-edited', ({channelId, message}) => { if (conv?.kind === 'channel' && channelId === conv.id) replace(message); });
    on('channel-removed', ({channelId, id}) => { if (conv?.kind === 'channel' && channelId === conv.id) { messages = messages.filter(m => m.id !== id); renderList(); } });
    on('channel-typing', d => { if (conv?.kind === 'channel' && d.channelId === conv.id) showTyping(d); });
    const dmFor = d => conv?.kind === 'dm' && (d.from === conv.id || d.to === conv.id);
    on('dm-message', d => { if (dmFor(d)) { stopTyping(d.message.peerId); arrive(d.message); sendRead(); } listeners.forEach(fn => fn('dm-message', d, dmFor(d))); });
    on('dm-edited', d => { if (dmFor(d)) replace(d.message); });
    on('dm-removed', d => { if (dmFor(d)) { messages = messages.filter(m => m.id !== d.id); renderList(); } });
    on('dm-typing', d => { if (dmFor(d)) showTyping(d); });
    // group conversations (friends.js keeps the list; the events carry the group id)
    const groupFor = d => conv?.kind === 'group' && d.group === conv.id;
    on('group-message', d => { if (groupFor(d)) { stopTyping(d.message.peerId); arrive(d.message); } listeners.forEach(fn => fn('group-message', d, groupFor(d))); });
    on('group-edited', d => { if (groupFor(d)) replace(d.message); });
    on('group-removed', d => { if (groupFor(d)) { messages = messages.filter(m => m.id !== d.id); renderList(); } });
    on('group-typing', d => { if (groupFor(d)) showTyping(d); });
    on('dm-read', d => { if (conv?.kind === 'dm' && d.from === conv.id && d.at > readAt) { readAt = d.at; renderList(); } });
    on('friends-changed', d => listeners.forEach(fn => fn('friends-changed', d)));
    on('schedule-changed', d => listeners.forEach(fn => fn('schedule-changed', d)));
    // The browser would retry with the spent ticket (an anonymous stream): reconnect ourselves instead.
    es.onerror = () => { es?.close(); es = null; setTimeout(connect, 4000); };
  }
  // An open channel keeps at most 300 messages in the page; older ones come back with «Показать раньше».
  function arrive(message) { if (messages.some(m => m.id === message.id)) return; messages.push(message); if (messages.length > 300) { messages.splice(0, messages.length - 300); more = true; } renderList({stick: true}); if (message.peerId !== me) tone('message'); }
  function replace(message) { const i = messages.findIndex(m => m.id === message.id); if (i >= 0) { messages[i] = message; renderList(); if (panel === 'pins') showPins(); } }
  function markRead() { if (conv?.kind !== 'channel') return; if (mentions.delete(conv.id)) save(MENTION_STORE, [...mentions]); const c = list.find(x => x.id === conv.id); if (c?.last) { read[conv.id] = Math.max(read[conv.id] || 0, c.last.at); save(READ_STORE, read); } }
  // «Прочитано»: tell the friend how far I have read (only while the conversation is really on screen).
  function sendRead() {
    if (conv?.kind !== 'dm' || hidden()) return;
    const last = [...messages].reverse().find(m => m.peerId !== me); if (!last || last.at <= (sendRead.sent?.[conv.id] || 0)) return;
    (sendRead.sent ||= {})[conv.id] = last.at; call(`${base()}/read`, {at: last.at}).catch(() => {});
  }
  // «Печатает…»
  function showTyping(d) {
    if (d.memberId === me) return;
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
  const inline = escaped => formatChatHtml(linkifyHtml(highlightMentions(escaped, [...people(), {id: me, name: getName()}], me, escHtml)));
  function messageMarkup(m, prev, replies = 0, lastOwnRead = '') {
    const own = m.peerId === me, cont = prev && prev.peerId === m.peerId && m.at - prev.at < 300000 && !m.replyTo && !m.forwardFrom;
    const callRoom = CALL_RE.exec(m.text || '')?.[1];
    const text = callRoom ? `<div class="channel-call"><span>📞</span><div><b>${own ? 'Ты позвал(а)' : 'Звонок'}</b><small>Комната ${escHtml(callRoom)}</small></div><button type="button" data-call-room="${escHtml(callRoom)}">Присоединиться</button></div>`
      : m.text ? `<div class="chat-rich">${richChatHtml(m.text, inline)}</div>${youtubeCardMarkup(m.text, escHtml)}${previewSlot(m.text)}` : '';
    const img = m.image?.url ? `<a class="channel-image" href="${escHtml(m.image.url)}" target="_blank" rel="noopener" style="--ratio:${(m.image.w / m.image.h).toFixed(3)}"><img src="${escHtml(m.image.url)}" alt="" loading="lazy" decoding="async"></a>` : '';
    const reply = m.replyTo ? `<button type="button" class="vox-chat-reply-ref" data-jump="${escHtml(m.replyTo.id)}"><b>${escHtml(m.replyTo.name)}</b><span>${escHtml(plainChatText(m.replyTo.text))}</span></button>` : '';
    const forwarded = m.forwardFrom ? `<div class="chat-forwarded">${icon('forward')}<span>Переслано от <b>${escHtml(m.forwardFrom)}</b></span></div>` : '';
    return `<article class="vox-chat-message channel-message ${own ? 'own' : ''} ${cont ? 'is-cont' : ''} ${m.pinned ? 'is-pinned' : ''}" data-mid="${escHtml(m.id)}" style="--who:hsl(${[...String(m.name)].reduce((h, c) => (h * 31 + c.codePointAt(0)) % 360, 7)} 52% 36%)"><div class="vox-chat-avatar">${cont ? `<time class="vox-chat-cont-time">${timeOf(m.at).slice(-5)}</time>` : escHtml(m.name.slice(0, 2).toUpperCase())}</div>
      <div class="vox-chat-bubble"><header><b>${escHtml(m.name)}${own ? ' · ты' : ''}</b><time>${timeOf(m.at)}</time>${m.editedAt ? `<button type="button" class="chat-edited" data-act="history" title="Показать, что было написано раньше">изменено</button>` : ''}${m.pinned ? `<span class="chat-pin-mark" title="Закреплено">${icon('pin')}</span>` : ''}${isSaved(m.id) ? `<span class="chat-pin-mark" title="В сохранённом">${icon('bookmark')}</span>` : ''}<span class="vox-chat-actions">
        <button type="button" data-act="reply" aria-label="Ответить" title="Ответить">${icon('reply')}</button><button type="button" data-act="react" aria-label="Реакция" title="Реакция">${icon('smile')}</button>
        ${own ? `${callRoom ? '' : `<button type="button" data-act="edit" aria-label="Изменить" title="Изменить">${icon('edit')}</button>`}<button type="button" data-act="delete" aria-label="Удалить" title="Удалить">${icon('trash')}</button>` : ''}
        ${callRoom ? '' : `<button type="button" data-act="more" aria-label="Ещё: переслать, закрепить, сохранить, ссылка" title="Ещё" aria-haspopup="menu">${icon('more')}</button>`}</span></header>
        ${thread ? '' : reply}${forwarded}${text}${img}${filesMarkup(m.files, icon)}${reactionsMarkup(m, me, escHtml)}${replies && !thread ? `<button type="button" class="channel-thread-link" data-thread="${escHtml(m.id)}">${icon('reply')}${replies} ${plural(replies)}</button>` : ''}${lastOwnRead === m.id ? '<small class="chat-read-mark">Прочитано</small>' : ''}</div></article>`;
  }
  function renderList({stick = false, keepTop = false} = {}) {
    const box = sheet?.querySelector('.channel-list'); if (!box) return;
    const nearEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 80, oldHeight = box.scrollHeight;
    const empty = conv?.kind === 'group' ? '<div class="channel-empty"><b>Беседа</b><small>Её видят только участники. Можно позвать всех в звонок — кнопка сверху.</small></div>' : conv?.kind === 'dm' ? `<div class="channel-empty"><b>Личная переписка</b><small>Её видите только вы двое. Можно и позвонить — кнопка сверху.</small></div>` : '<div class="channel-empty"><b>Здесь пока тихо</b><small>Напиши первое сообщение — его увидят все на сервере.</small></div>';
    const counts = new Map(); for (const m of messages) if (m.replyTo) counts.set(m.replyTo.id, (counts.get(m.replyTo.id) || 0) + 1);
    const visible = blocked.size ? messages.filter(m => !blocked.has(m.peerId)) : messages;
    const ids = thread && threadIds(thread), shown = ids ? visible.filter(m => ids.has(m.id)) : visible;
    const head = ids ? `<div class="channel-thread-head"><button type="button" data-thread-exit>← Все сообщения</button><b>Ветка · ${shown.length - 1} ${plural(shown.length - 1)}</b></div>` : '';
    // «Прочитано» goes under my last message the friend has reached.
    const lastOwnRead = conv?.kind === 'dm' && readAt ? ([...shown].reverse().find(m => m.peerId === me && m.at <= readAt)?.id || '') : '';
    box.innerHTML = head + (more && !ids ? '<button type="button" class="channel-more" data-more>Показать раньше</button>' : '') + (shown.length ? shown.map((m, i) => messageMarkup(m, shown[i - 1], counts.get(m.id) || 0, lastOwnRead)).join('') : empty);
    sheet.classList.toggle('is-thread', Boolean(ids));
    if (keepTop) box.scrollTop = box.scrollHeight - oldHeight; else if (stick || nearEnd) box.scrollTop = box.scrollHeight;
    fillPreviews(box, key).then(() => { if (stick || nearEnd) box.scrollTop = box.scrollHeight; }).catch(() => {});
  }
  async function loadPage(older = false) {
    if (loading || !conv) return; loading = true;
    try {
      const data = await getJson(`${base()}/messages${older && messages[0] ? `?before=${messages[0].at}` : ''}`);
      // A message that arrived live while this page was on its way must not be lost when the page lands.
      const page = data.messages || [], live = older ? [] : messages.filter(m => !page.some(p => p.id === m.id));
      messages = older ? [...page, ...messages] : [...page, ...live].sort((x, y) => x.at - y.at); more = Boolean(data.more);
      if (!older) readAt = Number(data.readAt) || 0;
      renderList(older ? {keepTop: true} : {stick: true}); if (!older) sendRead();
    } catch (error) { toast(error.message || 'Переписка не загрузилась', 'warn'); } finally { loading = false; }
  }
  function paintNotifyMode() { const b = sheet?.querySelector('[data-notify-mode]'); if (!b) return; const on = conv?.kind === 'channel'; b.hidden = !on; if (!on) return; const mode = modeOf(conv.id); b.dataset.mode = mode; b.title = NOTIFY_LABEL[mode] + ' — нажми, чтобы сменить'; b.setAttribute('aria-label', NOTIFY_LABEL[mode]); }
  function openConversation(next) {
    saveDraft(); tray?.clear(); conv = next; messages = []; more = false; replyTo = editing = null; panel = ''; thread = ''; readAt = 0; typing.forEach(t => clearTimeout(t.timer)); typing.clear();
    if (!sheet) buildSheet();
    sheet.dataset.kind = conv.kind; sheet.querySelector('.channel-search').hidden = true; paintTyping(); togglePreview(false);
    sheet.querySelector('.channel-title b').textContent = conv.title; sheet.querySelector('.channel-title small').textContent = conv.subtitle || '';
    sheet.querySelector('[data-call]').hidden = conv.kind === 'channel'; sheet.querySelector('[data-call]').title = conv.kind === 'group' ? 'Позвать всех в звонок' : 'Позвонить';
    sheet.querySelector('[data-group-info]').hidden = conv.kind !== 'group';
    const c = conv.kind === 'channel' && list.find(x => x.id === conv.id);
    sheet.querySelector('.channel-remove').hidden = !(c && c.createdBy && c.createdBy === me && c.id !== 'general');
    paintNotifyMode();
    const input = sheet.querySelector('textarea'); input.value = drafts[convKey(conv)] || ''; input.placeholder = conv.kind === 'dm' ? `Сообщение для ${conv.title}` : conv.kind === 'group' ? `Сообщение в «${conv.title}»` : 'Сообщение в канал'; autosize(input); context();
    markRead(); paint(); input.focus();
    return loadPage();
  }
  function open(id) {
    const c = list.find(x => x.id === id); if (!c) return null;
    return openConversation({kind: 'channel', id, title: '#' + c.name, subtitle: c.topic || 'Канал сервера · история сохраняется'});
  }
  // A notification click (desktop) opens the conversation it was about.
  function openPending() { const p = pending; pending = null; if (p?.kind === 'channel') open(p.id); else if (p?.kind === 'dm') listeners.forEach(fn => fn('open-dm', p)); else if (p?.kind === 'group') listeners.forEach(fn => fn('open-group', p)); }
  function openGroup(group) { return openConversation({kind: 'group', id: group.id, title: group.name, subtitle: group.subtitle || 'Беседа'}); }
  function setPending(p) { pending = p; }
  function openDm(friend) { return openConversation({kind: 'dm', id: friend.id, title: friend.name, subtitle: friend.subtitle || 'Личные сообщения'}); }
  function close() { saveDraft(); tray?.clear(); tray = null; sheet?.remove(); sheet = null; conv = null; paint(); }
  function saveDraft() { const input = sheet?.querySelector('textarea'); if (!conv || !input) return; if (input.value.trim() && !editing) drafts[convKey(conv)] = input.value; else delete drafts[convKey(conv)]; save(DRAFT_STORE, drafts); }
  function autosize(t) { t.style.height = 'auto'; t.style.height = Math.min(160, t.scrollHeight) + 'px'; }
  function context() {
    const root = thread && messages.find(m => m.id === thread), bar = sheet.querySelector('.channel-context'), target = editing || replyTo || root;
    bar.hidden = !target;
    if (target) bar.innerHTML = `<span>${editing ? 'Изменение' : replyTo ? 'Ответ' : 'В ветке'}: <b>${escHtml(target.name)}</b> ${escHtml(plainChatText(target.text).slice(0, 60))}</span><button type="button" data-cancel aria-label="Отменить"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button>`;
    bar.querySelector('[data-cancel]')?.addEventListener('click', () => { if (editing) sheet.querySelector('textarea').value = ''; const leave = !editing && !replyTo; replyTo = editing = null; if (leave) setThread(''); else context(); });
  }
  function setThread(id) { thread = id; replyTo = null; renderList({stick: true}); context(); sheet?.querySelector('textarea')?.focus(); }
  // «Предпросмотр» of a long or formatted message before it is sent.
  function togglePreview(force) {
    const pane = sheet.querySelector('.channel-preview'), input = sheet.querySelector('textarea'), button = sheet.querySelector('[data-preview]');
    const on = force ?? pane.hidden; pane.hidden = !on; button.setAttribute('aria-pressed', String(on));
    if (on) pane.innerHTML = `<small>Так сообщение увидят другие</small><div class="chat-rich">${richChatHtml(input.value.trim(), inline)}</div>`;
  }
  function buildSheet() {
    sheet = document.createElement('section'); sheet.className = 'channel-sheet'; sheet.setAttribute('aria-label', 'Переписка');
    sheet.innerHTML = `<header class="channel-top"><div class="channel-title"><b></b><small></small></div>
        <button type="button" data-call hidden title="Позвонить" aria-label="Позвонить">${icon('mic')}</button>
        <button type="button" data-group-info hidden title="Участники и настройки беседы" aria-label="Участники и настройки беседы">${icon('users')}</button>
        <button type="button" class="channel-remove" hidden title="Удалить канал" aria-label="Удалить канал">${icon('trash')}</button>
        <button type="button" data-notify-mode hidden title="" aria-label="Уведомления канала"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d="M4,11V7a4,4 0 0 1 8,0v4l1.2,1.5H2.8zM6.6,14h2.8" fill=none stroke=currentColor stroke-width=1.4 stroke-linecap=round stroke-linejoin=round></path></svg></button>
        <button type="button" data-pins title="Закреплённые сообщения" aria-label="Закреплённые сообщения">${icon('pin')}</button>
        <button type="button" data-search title="Поиск" aria-label="Поиск в переписке">${icon('search')}</button><button type="button" data-close aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></header>
      <div class="channel-search" hidden><input type="search" placeholder="Найти в переписке…" aria-label="Поиск в переписке"><div class="channel-results"></div></div>
      <div class="channel-list" aria-live="polite"></div>
      <div class="channel-typing" hidden aria-live="polite"></div>
      <div class="channel-context" hidden></div>
      <div class="channel-preview" hidden></div>
      <div class="channel-attachments" hidden></div>
      <form class="channel-composer"><textarea rows="1" maxlength="1000" placeholder="Сообщение в канал"></textarea>
        <div class="channel-tools"><button type="button" data-attach aria-label="Прикрепить файлы" title="Прикрепить файлы — можно несколько, можно перетащить в окно">${icon('image')}</button><button type="button" data-emoji aria-label="Эмодзи">${icon('smile')}</button><button type="button" data-preview hidden aria-pressed="false" title="Посмотреть, как сообщение будет выглядеть">Предпросмотр</button><input type="file" multiple hidden>
        <button type="submit" class="channel-send" aria-label="Отправить">${icon('send')}</button></div></form>
      <div class="channel-drop" hidden><b>Отпусти, чтобы прикрепить</b></div>`;
    document.body.append(sheet);
    const input = sheet.querySelector('textarea'), form = sheet.querySelector('form'), box = sheet.querySelector('.channel-list');
    tray = createAttachTray(sheet.querySelector('.channel-attachments'), {key, toast});
    bindGallery(box); bindCodeCopy(box, toast); bindCodeCopy(sheet.querySelector('.channel-preview'), toast);
    sheet.querySelector('[data-close]').onclick = close;
    sheet.querySelector('[data-call]').onclick = startCall;
    sheet.querySelector('[data-group-info]').onclick = () => { if (conv?.kind === 'group') listeners.forEach(fn => fn('group-info', {id: conv.id})); };
    sheet.addEventListener('keydown', e => { if (e.key === 'Escape' && !document.querySelector('.emoji-picker,.chat-lightbox,.chat-menu,.conv-dialog')) { e.stopPropagation(); if (thread) setThread(''); else close(); } });
    attachMentionPicker({input, people, esc: escHtml});
    attachSwipeReply(box, '[data-mid]', art => { const m = messages.find(x => x.id === art.dataset.mid); if (m) { replyTo = m; editing = null; context(); input.focus(); } });
    input.addEventListener('input', () => {
      autosize(input); saveDraft(); sheet.querySelector('[data-preview]').hidden = !worthPreview(input.value); if (!sheet.querySelector('.channel-preview').hidden) togglePreview(worthPreview(input.value));
      if (input.value.trim() && Date.now() - lastTyping > 3000 && conv) { lastTyping = Date.now(); call(`${base()}/typing`).catch(() => {}); }
    });
    input.addEventListener('keydown', e => {
      if (sendsNow(e, storedEnterMode())) { e.preventDefault(); form.requestSubmit(); }
      if (e.key === 'ArrowUp' && !input.value) { const mine = [...messages].reverse().find(m => m.peerId === me && m.text && !CALL_RE.test(m.text)); if (mine) { e.preventDefault(); editing = mine; replyTo = null; input.value = mine.text; autosize(input); context(); } }
    });
    sheet.querySelector('[data-preview]').onclick = () => togglePreview();
    form.addEventListener('submit', async e => {
      e.preventDefault(); const text = input.value.trim(), files = editing ? [] : tray.ready(); if (!conv || (!text && !files.length)) return;
      if (tray.busy()) return toast('Файл ещё загружается — подожди немного или убери его', 'neutral');
      const send = sheet.querySelector('.channel-send'); send.disabled = true;
      try {
        if (editing) await call(`${base()}/edit`, {messageId: editing.id, text});
        else await call(`${base()}/send`, {text, files, replyToId: replyTo?.id || thread || ''});
        input.value = ''; autosize(input); replyTo = editing = null; context(); delete drafts[convKey(conv)]; save(DRAFT_STORE, drafts); if (files.length) tray.clear(); togglePreview(false); lastTyping = 0; sheet.querySelector('[data-preview]').hidden = true;
      } catch (error) { toast(error.message, 'warn'); } finally { send.disabled = false; input.focus(); }
    });
    const file = sheet.querySelector('input[type=file]');
    sheet.querySelector('[data-attach]').onclick = () => file.click();
    file.onchange = () => { const picked = [...file.files]; file.value = ''; if (picked.length) tray.add(picked); };
    input.addEventListener('paste', e => { const picked = [...(e.clipboardData?.files || [])]; if (picked.length) { e.preventDefault(); tray.add(picked); } });
    // Drag files onto the conversation.
    const drop = sheet.querySelector('.channel-drop'); let depth = 0;
    const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
    sheet.addEventListener('dragenter', e => { if (!hasFiles(e)) return; e.preventDefault(); depth++; drop.hidden = false; });
    sheet.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
    sheet.addEventListener('dragleave', e => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) drop.hidden = true; });
    sheet.addEventListener('drop', e => { if (!hasFiles(e)) return; e.preventDefault(); e.stopPropagation(); depth = 0; drop.hidden = true; tray.add([...e.dataTransfer.files]); input.focus(); });
    const emoji = sheet.querySelector('[data-emoji]');
    emoji.onclick = () => openEmojiPicker(emoji, {title: 'Эмодзи в сообщение', keepOpen: true, avoid: form, onPick: em => {
      const s = input.selectionStart ?? input.value.length, en = input.selectionEnd ?? s; input.value = (input.value.slice(0, s) + em + input.value.slice(en)).slice(0, 1000);
      const pos = s + em.length; input.setSelectionRange(pos, pos); autosize(input); saveDraft();
    }});
    box.addEventListener('scroll', () => { if (box.scrollTop < 40 && more && !loading) loadPage(true); }, {passive: true});
    box.addEventListener('click', async e => {
      if (e.target.closest('[data-more]')) return loadPage(true);
      const th = e.target.closest('[data-thread]'); if (th) return setThread(th.dataset.thread);
      if (e.target.closest('[data-thread-exit]')) return setThread('');
      const callBtn = e.target.closest('[data-call-room]'); if (callBtn) return joinRoom(callBtn.dataset.callRoom, conv?.title || '');
      const jump = e.target.closest('[data-jump]'); if (jump) return highlight(jump.dataset.jump);
      const link = e.target.closest('a.chat-link'), toMessage = link && link.href.startsWith(location.origin + '/') && MESSAGE_LINK_RE.exec(link.href);
      if (toMessage) { e.preventDefault(); return openMessage(toMessage[1], toMessage[2], toMessage[3]); }
      const chip = e.target.closest('[data-chat-react]'), art = e.target.closest('[data-mid]');
      const m = art && messages.find(x => x.id === art.dataset.mid);
      if (chip && m) return react(m, chip.dataset.emoji);
      const actButton = e.target.closest('[data-act]'), act = actButton?.dataset.act; if (!act || !m) return;
      if (act === 'reply') { replyTo = m; editing = null; context(); input.focus(); }
      if (act === 'edit') { editing = m; replyTo = null; input.value = m.text; autosize(input); context(); input.focus(); }
      if (act === 'delete') { try { await call(`${base()}/delete`, {messageId: m.id}); } catch (error) { toast(error.message, 'warn'); } }
      if (act === 'react') openEmojiPicker(actButton, {title: 'Реакция', onPick: em => react(m, em)});
      if (act === 'history') showHistory(m);
      if (act === 'more') messageMenu(actButton, m);
    });
    sheet.querySelector('[data-search]').onclick = () => setPanel(panel === 'search' ? '' : 'search');
    sheet.querySelector('[data-pins]').onclick = () => setPanel(panel === 'pins' ? '' : 'pins');
    sheet.querySelector('[data-notify-mode]').onclick = () => { if (conv?.kind !== 'channel') return; const mode = nextMode(modeOf(conv.id)); if (mode === 'mentions') delete notifyModes[conv.id]; else notifyModes[conv.id] = mode; save('voxora-channel-notify', notifyModes); paintNotifyMode(); toast(NOTIFY_LABEL[mode], 'neutral'); paint(); };
    let searchTimer = 0;
    sheet.querySelector('.channel-search input').addEventListener('input', e => { clearTimeout(searchTimer); searchTimer = setTimeout(() => search(e.target.value), 250); });
    sheet.querySelector('.channel-remove').onclick = async () => {
      if (!confirm('Удалить канал вместе со всей историей? Это нельзя отменить.')) return;
      try { await call(`${base()}/remove-channel`); close(); } catch (error) { toast(error.message, 'warn'); }
    };
    document.addEventListener('visibilitychange', () => { if (sheet && !hidden()) sendRead(); });
    window.addEventListener('focus', () => { if (sheet) sendRead(); });
  }
  // The strip under the header shows either the search or the pinned messages.
  function setPanel(next) {
    panel = next; const strip = sheet.querySelector('.channel-search'), field = strip.querySelector('input');
    strip.hidden = !panel; field.hidden = panel !== 'search'; sheet.querySelector('[data-pins]').setAttribute('aria-pressed', String(panel === 'pins')); sheet.querySelector('[data-search]').setAttribute('aria-pressed', String(panel === 'search'));
    strip.querySelector('.channel-results').innerHTML = '';
    if (panel === 'search') { field.value = ''; field.focus(); } else if (panel === 'pins') showPins();
  }
  const hitMarkup = m => `<button type="button" data-hit="${escHtml(m.id)}"><b>${escHtml(m.name)}</b> <small>${timeOf(m.at)}</small><span>${escHtml(plainChatText(m.text).slice(0, 120) || ((m.files || []).length ? '📎 ' + m.files.map(f => f.name).join(', ') : m.image ? '🖼 картинка' : ''))}</span></button>`;
  function bindHits(out) { out.querySelectorAll('[data-hit]').forEach(b => b.onclick = () => jumpTo(b.dataset.hit)); }
  async function showPins() {
    const out = sheet.querySelector('.channel-results');
    const data = await getJson(`${base()}/pins`).catch(() => ({messages: []}));
    if (panel !== 'pins') return;
    out.innerHTML = (data.messages || []).length ? `<small class="channel-results-title">Закреплённые · ${data.messages.length}</small>` + data.messages.reverse().map(hitMarkup).join('') : '<small>Здесь появятся закреплённые сообщения. Чтобы закрепить, открой «Ещё» у сообщения.</small>';
    bindHits(out);
  }
  // Личный звонок: a fresh unlisted room, an invite message in the DM, then join it.
  async function startCall() {
    if (conv?.kind !== 'dm' && conv?.kind !== 'group') return;
    const roomId = 'call-' + [...crypto.getRandomValues(new Uint8Array(5))].map(b => b.toString(16).padStart(2, '0')).join('');
    try { await call(`${base()}/send`, {text: `📞 Звонок: /room/${roomId}`}); joinRoom(roomId, conv.title, {unlisted: true}); }
    catch (error) { toast(error.message, 'warn'); }
  }
  async function react(m, emoji) { try { await call(`${base()}/react`, {messageId: m.id, emoji}); } catch (error) { toast(error.message, 'warn'); } }
  async function search(q) {
    const out = sheet.querySelector('.channel-results'); q = q.trim();
    if (q.length < 2) { out.innerHTML = ''; return; }
    const data = await getJson(`${base()}/search?q=${encodeURIComponent(q)}`).catch(() => ({messages: []}));
    if (panel !== 'search') return;
    out.innerHTML = (data.messages || []).length ? data.messages.reverse().map(hitMarkup).join('') : '<small>Ничего не нашлось</small>';
    bindHits(out);
  }
  async function jumpTo(id) {
    for (let i = 0; i < 40 && !messages.some(m => m.id === id) && more; i++) await loadPage(true);
    if (thread && !threadIds(thread).has(id)) setThread('');
    highlight(id);
  }
  function highlight(id) {
    const el = sheet?.querySelector(`[data-mid="${CSS.escape(id)}"]`); if (!el) return toast('Сообщение уже удалено или слишком старое', 'neutral');
    el.scrollIntoView({block: 'center', behavior: 'smooth'}); el.classList.remove('is-found'); void el.offsetWidth; el.classList.add('is-found');
  }
  // A link to a message, a search hit or a saved message: open the place and show the message.
  async function openMessage(kind, id, mid, title = '') {
    const room = liveRoom();
    if (kind === 'room') { if (room && room.id === id) { closeDialogs(); room.open(mid); } else toast('Это сообщение из чата комнаты — зайди в ту комнату, чтобы его увидеть', 'neutral'); return; }
    closeDialogs();
    if (!(conv && conv.kind === kind && conv.id === id)) {
      if (kind === 'channel') { if (!list.some(c => c.id === id)) return toast('Такого канала больше нет', 'neutral'); await open(id); }
      else if (kind === 'group') await openGroup({id, name: title || 'Беседа'});
      else await openDm({id, name: title || 'Личные сообщения'});
    }
    await jumpTo(mid);
  }
  const closeDialogs = () => document.querySelectorAll('.conv-dialog-bg').forEach(d => d.remove());

  // ---- «Ещё» menu of a message ----
  function messageMenu(anchor, m) {
    document.querySelector('.chat-menu')?.remove();
    const menu = document.createElement('div'); menu.className = 'chat-menu'; menu.setAttribute('role', 'menu');
    const items = [['forward', 'forward', 'Переслать'], ['pin', 'pin', m.pinned ? 'Открепить' : 'Закрепить'], ['save', 'bookmark', isSaved(m.id) ? 'Убрать из сохранённого' : 'Сохранить себе'], ['link', 'link', 'Копировать ссылку'], ['copy', 'copy', 'Копировать текст']];
    if (m.edits || m.editedAt) items.push(['history', 'clock', 'История правок']);
    menu.innerHTML = items.filter(([id]) => id !== 'copy' || m.text).map(([id, ic, label]) => `<button type="button" role="menuitem" data-menu="${id}">${icon(ic)}<span>${label}</span></button>`).join('');
    document.body.append(menu);
    const r = anchor.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight;
    menu.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px'; menu.style.top = (r.bottom + h + 8 > innerHeight ? Math.max(8, r.top - h - 4) : r.bottom + 4) + 'px';
    const shut = () => { menu.remove(); document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', onKey, true); window.removeEventListener('resize', shut); };
    const away = e => { if (!menu.contains(e.target)) shut(); };
    const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); anchor.focus(); } if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const all = [...menu.querySelectorAll('button')], at = all.indexOf(document.activeElement); all[(at + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length].focus(); } };
    document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', onKey, true); window.addEventListener('resize', shut);
    menu.querySelector('button').focus();
    menu.onclick = async e => {
      const act = e.target.closest('[data-menu]')?.dataset.menu; if (!act) return; shut();
      if (act === 'forward') forwardDialog(m);
      if (act === 'pin') { try { await call(`${base()}/pin`, {messageId: m.id}); toast(m.pinned ? 'Сообщение откреплено' : 'Сообщение закреплено — список по кнопке с булавкой вверху', 'good'); } catch (error) { toast(error.message, 'warn'); } }
      if (act === 'save') toggleSaved(m);
      if (act === 'link') copyText(linkOf(conv.kind, conv.id, m.id)).then(ok => toast(ok ? 'Ссылка на сообщение скопирована' : 'Не удалось скопировать', ok ? 'good' : 'warn'));
      if (act === 'copy') copyText(m.text).then(ok => toast(ok ? 'Текст скопирован' : 'Не удалось скопировать', ok ? 'good' : 'warn'));
      if (act === 'history') showHistory(m);
    };
  }
  function toggleSaved(m, place = conv) {
    if (isSaved(m.id)) saved = saved.filter(s => s.id !== m.id);
    else saved = [{id: m.id, kind: place.kind, conv: place.id, title: place.title, name: m.name, text: plainChatText(m.text).slice(0, 300), files: (m.files || []).map(f => f.name).slice(0, 5), at: m.at, savedAt: Date.now()}, ...saved].slice(0, 300);
    save(SAVED_STORE, saved); toast(isSaved(m.id) ? 'Сохранено — кнопка с закладкой рядом с «Каналы»' : 'Убрано из сохранённого', 'good'); if (sheet) renderList();
  }
  // ---- small dialogs ----
  function dialog(title, inner, wide = false) {
    const wrap = document.createElement('div'); wrap.className = 'modal-bg conv-dialog-bg';
    wrap.innerHTML = `<section class="modal conv-dialog ${wide ? 'is-wide' : ''}" role="dialog" aria-modal="true" aria-label="${escHtml(title)}"><header><h3>${escHtml(title)}</h3><button type="button" data-close aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></header>${inner}</section>`;
    const previous = document.activeElement, shut = () => { wrap.remove(); previous?.focus?.(); };
    wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) shut(); });
    wrap.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); } });
    document.body.append(wrap); return {wrap, shut};
  }
  async function showHistory(m) {
    const data = await getJson(`${base()}/history?id=${encodeURIComponent(m.id)}`).catch(() => null); if (!data) return toast('Историю не удалось получить', 'warn');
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
    const all = (await places()).filter(p => !(source && p.kind === source.kind && p.id === source.id));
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
    const all = await places();
    const d = dialog(savedMode ? 'Сохранённое' : 'Поиск по всему', `<div class="conv-dialog-body">
      <div class="global-search-tabs" role="tablist"><button type="button" role="tab" data-gs-tab="search" aria-selected="${!savedMode}">Поиск</button><button type="button" role="tab" data-gs-tab="saved" aria-selected="${savedMode}">Сохранённое <i>${saved.length}</i></button></div>
      <div class="global-search-form"><input type="search" class="conv-dialog-search" data-gs-q placeholder="Слово, имя файла или человека" aria-label="Что искать" value="${escHtml(query)}">
        <div class="global-search-filters"><label>От кого<input type="text" data-gs-from maxlength="32" placeholder="имя"></label>
          <label>Где<select data-gs-in><option value="">везде</option>${all.map(p => `<option value="${escHtml(p.kind + ':' + p.id)}">${escHtml(p.title)}</option>`).join('')}</select></label>
          <label>Когда<select data-gs-when><option value="">за всё время</option><option value="1">сегодня</option><option value="7">за неделю</option><option value="30">за месяц</option></select></label>
          <label class="global-search-check"><input type="checkbox" data-gs-files> только с файлами</label></div></div>
      <div class="global-search-results" aria-live="polite"></div></div>`, true);
    const $ = sel => d.wrap.querySelector(sel), out = $('.global-search-results'); let mode = savedMode ? 'saved' : 'search', timer = 0, serial = 0;
    const row = (place, m, extra = '') => `<button type="button" class="global-hit" data-open="${escHtml(place.kind)}|${escHtml(place.id)}|${escHtml(m.id)}|${escHtml(place.title)}"><span class="global-hit-where">${icon(place.kind === 'channel' ? 'hash' : place.kind === 'dm' ? 'users' : 'chat')}${escHtml(place.title)}</span><b>${escHtml(m.name)}</b><time>${timeOf(m.at)}</time><span class="global-hit-text">${escHtml(plainChatText(m.text).slice(0, 180) || '')}${(m.files || []).length ? ` <i>📎 ${escHtml(m.files.map(f => f.name || f).join(', '))}</i>` : m.image ? ' <i>🖼 картинка</i>' : ''}</span>${extra}</button>`;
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
      const un = e.target.closest('[data-unsave]'); if (un) { e.stopPropagation(); saved = saved.filter(s => s.id !== un.dataset.unsave); save(SAVED_STORE, saved); d.wrap.querySelector('[data-gs-tab=saved] i').textContent = saved.length; run(); if (sheet) renderList(); return; }
      const hit = e.target.closest('[data-open]'); if (!hit) return; const [kind, id, mid, title] = hit.dataset.open.split('|'); openMessage(kind, id, mid, title);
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
  return {paint, open, openDm, close, refresh, call, getJson, memberKey: () => key, on: fn => { listeners.add(fn); return () => listeners.delete(fn); },
    current: () => conv, isOpen: () => Boolean(conv), unreadCount: () => list.filter(unread).length, openPending, setPending, hidden, mentionCount: () => mentions.size,
    pending: () => pending, channels: () => list, attach: files => { if (!sheet || !tray) return false; tray.add(files); sheet.querySelector('textarea')?.focus(); return true; }, openGroup, setBlocked: next => { blocked = next instanceof Set ? next : new Set(); if (sheet) renderList(); }, memberId: () => me, setNavExtra: next => { navExtra = next; paint(); }, openSearch, openMessage, forwardDialog, toggleSaved, isSaved, linkOf, setRoom: next => { roomBridge = next; }, places};
}
