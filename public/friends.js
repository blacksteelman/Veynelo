import {groupNavigation} from './next/home.js';
// Friends and optional account ([data-friends-nav] in the lobby and room sidebars). Uses the conversation module
// (channels.js) for the server calls, the live stream and direct-message sheets.
// 12.0: profile card (about, banner, status with expiry, local time), a private note about a person, the block list,
// group conversations, «друг в сети / зашёл в комнату» notifications, sign-in on a new device by a code.
import {uploadFile} from './chat-files.js';
import {bindDialog} from './conversation.js?v=17.0.41';
import {CALL_RE} from './channels.js?v=17.0.41';
import {validAvatarSource} from './avatar-storage.js';
const UNREAD_STORE = 'voxora-dm-unread', WATCH_STORE = 'voxora-friend-watch';
const escHtml = v => String(v ?? '').replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
// «14:05 · на 2 ч позже тебя»
export function localTimeLine(tz, now = new Date()) {
  if (!tz) return '';
  try {
    const time = new Intl.DateTimeFormat('ru-RU', {timeZone: tz, hour: '2-digit', minute: '2-digit'}).format(now);
    const there = new Date(now.toLocaleString('en-US', {timeZone: tz})), here = new Date(now.toLocaleString('en-US')), diff = Math.round((there - here) / 3600000 * 2) / 2;
    return `${time} · ${diff === 0 ? 'то же время, что у тебя' : `на ${String(Math.abs(diff)).replace('.5', ',5')} ч ${diff > 0 ? 'позже' : 'раньше'}, чем у тебя`}`;
  } catch { return ''; }
}
// «до 18:30», «до завтра 09:00», «до пт, 3 окт»
export function untilLine(until, now = Date.now()) {
  if (!until) return '';
  const d = new Date(until), t = d.toLocaleTimeString('ru-RU', {hour: '2-digit', minute: '2-digit'}), days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86400000);
  return days === 0 ? `до ${t}` : days === 1 ? `до завтра ${t}` : `до ${d.toLocaleDateString('ru-RU', {weekday: 'short', day: 'numeric', month: 'short'})}`;
}
// Choices for «на сколько» of a status → the moment it ends (0 = no end).
export function statusUntil(choice, now = Date.now()) {
  if (choice === 'hour') return now + 3600000;
  if (choice === 'evening') { const d = new Date(now); d.setHours(22, 0, 0, 0); return d.getTime() > now + 600000 ? d.getTime() : now + 3 * 3600000; }
  if (choice === 'day') return now + 86400000;
  if (choice === 'week') return now + 7 * 86400000;
  return 0;
}

export function createFriends({conversations, icon, toast = () => {}, tone = () => {}, onAccount = () => {}, notify = () => {}, joinRoom = () => {}}) {
  let view = {account: null, friends: [], incoming: [], outgoing: [], notes: {}, blocked: [], blockedMembers: [], groups: []}, loaded = false;
  const empty = () => ({account: null, friends: [], incoming: [], outgoing: [], notes: {}, blocked: [], blockedMembers: [], groups: []});
  const unread = new Set(load(UNREAD_STORE, [])), watch = new Set(load(WATCH_STORE, []));
  const statusLine = f => f.card?.status?.text ? f.card.status.text : f.room ? `в комнате «${f.room.title}»` : f.activity ? `играет в ${f.activity.name}` : f.online ? 'в сети' : 'не в сети';
  const apply = next => { view = {...empty(), ...next}; if (!view.account) view = empty(); conversations.setAccount(view.account); conversations.setBlocked?.(new Set(view.blockedMembers)); };
  let loadFailed = false;
  async function refresh() {
    loadFailed = false;
    if (!loaded) paint();
    try {
      apply(await conversations.call('/api/account/me'));
      loaded = true;
    } catch { loadFailed = true; }
    paint();
  }
  function markup() {
    if (!loaded) return `<div class="channels-head"><span>Друзья</span></div>${loadFailed
      ? '<p class="friends-hint" role="status">Не удалось загрузить друзей.</p><button class="friends-login" type="button" data-friends-retry>Повторить</button>'
      : '<p class="friends-hint" role="status">Загружаем друзей…</p>'}`;
    if (!view.account) return `<div class="channels-head"><span>Друзья</span></div><button type="button" class="friends-login" data-account-open title="Войти или создать аккаунт" aria-label="Войти или создать аккаунт">${icon('userPlus')}<span>Войти в аккаунт</span></button>`;
    const req = view.incoming.map(f => `<div class="friend-request"><b>${escHtml(f.name)}</b><small>хочет дружить</small><button type="button" data-accept="${escHtml(f.id)}" aria-label="Принять">${icon('check')}</button><button type="button" data-decline="${escHtml(f.id)}" aria-label="Отклонить"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></div>`).join('');
    const friends = [...view.friends].sort((a, b) => (Boolean(b.room) - Boolean(a.room)) || (b.online - a.online) || a.name.localeCompare(b.name, 'ru')).map(f =>
      `<div class="friend-row"><button type="button" class="friend-link ${f.online ? 'is-online' : ''} ${unread.has(f.id) ? 'is-unread' : ''}" data-friend="${escHtml(f.id)}" title="Написать">${validAvatarSource(f.avatar) ? `<i class="friend-avatar" aria-hidden="true"><img src="${escHtml(f.avatar)}" alt="" decoding="async"><i class="friend-dot"></i></i>` : '<i class="friend-dot" aria-hidden="true"></i>'}<span><b>${escHtml(f.name)}</b><small>${escHtml(statusLine(f))}${f.card?.status?.text && f.room ? ` · в «${escHtml(f.room.title)}»` : ''}</small></span>${unread.has(f.id) ? '<i class="channel-dot" aria-label="Новые сообщения"></i>' : ''}</button>${f.room ? `<button type="button" class="friend-tool" data-friend-join="${escHtml(f.id)}" title="Зайти в комнату «${escHtml(f.room.title)}»" aria-label="Зайти к ${escHtml(f.name)} в комнату">${icon('login')}</button>` : ''}<button type="button" class="friend-tool" data-friend-card="${escHtml(f.id)}" title="Профиль, заметка, уведомления" aria-label="Профиль ${escHtml(f.name)}">${icon('more')}</button></div>`).join('');
    const groups = view.groups.map(g => `<button type="button" class="friend-link group-link ${unread.has('g:' + g.id) ? 'is-unread' : ''}" data-group="${escHtml(g.id)}"><span class="channel-hash">${icon('users')}</span><span><b>${escHtml(g.name)}</b><small>${g.members.length} ${g.members.length < 5 ? 'человека' : 'человек'} · ${escHtml(g.members.filter(m => m.id !== view.account.id).map(m => m.name).slice(0, 3).join(', '))}</small></span>${unread.has('g:' + g.id) ? '<i class="channel-dot" aria-label="Новые сообщения"></i>' : ''}</button>`).join('');
    const out = view.outgoing.map(f => `<small class="friends-hint">Заявка отправлена: ${escHtml(f.name)}</small>`).join('');
    const mine = view.account.card?.status?.text;
    return `<div class="channels-head"><span>Друзья</span><span class="channels-head-tools"><button type="button" data-group-new title="Новая беседа на несколько человек" aria-label="Новая беседа">${icon('users')}</button><button type="button" data-friend-add title="Добавить друга" aria-label="Добавить друга">${icon('plus')}</button></span></div>${req}${friends || '<small class="friends-hint">Добавь друга по имени — кнопка +</small>'}${groups ? `<div class="channels-head friends-groups-head"><span>Беседы</span></div>${groups}` : ''}${out}
      <div class="friends-me"><button type="button" class="friends-me-name" data-profile-edit title="Мой профиль: о себе, статус, шапка"><span>${escHtml(view.account.name)}</span><small>${mine ? escHtml(mine) : 'добавить статус и «о себе»'}</small></button><button type="button" data-account-code title="Войти на другом устройстве по коду" aria-label="Код для входа на другом устройстве">${icon('link')}</button><button type="button" data-account-logout>Выйти</button><button type="button" data-account-logout-others title="Выйти на всех остальных устройствах — это останется" aria-label="Выйти на всех остальных устройствах">Другие</button></div>`;
  }
  function paint() {
    document.querySelectorAll('[data-friends-nav]').forEach(nav => {
      const html = markup(); if (nav.dataset.html === html && nav.innerHTML) return; nav.dataset.html = html; nav.innerHTML = html; groupNavigation(nav);
      nav.querySelector('[data-friends-retry]')?.addEventListener('click', refresh);
      nav.querySelector('[data-account-open]')?.addEventListener('click', () => accountDialog());
      nav.querySelector('[data-account-logout-others]')?.addEventListener('click', async e => { const b = e.currentTarget; if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Точно?'; setTimeout(() => { if (b.isConnected) { b.dataset.sure = ''; b.textContent = 'Другие'; } }, 4000); return; }
        try { const r = await conversations.call('/api/account/logout-others'); toast(r.signedOut ? `Вышел на других устройствах: ${r.signedOut}` : 'Других устройств с входом нет', 'good'); } catch (err) { toast(err.message, 'warn'); } b.dataset.sure = ''; b.textContent = 'Другие'; });
      nav.querySelector('[data-account-logout]')?.addEventListener('click', async () => { try { await conversations.call('/api/account/logout'); conversations.close(); await refresh(); toast('Ты вышел(ла) из аккаунта на этом устройстве', 'neutral'); } catch (e) { toast(e.message, 'warn'); } });
      nav.querySelector('[data-friend-add]')?.addEventListener('click', e => addForm(e.currentTarget.closest('[data-friends-nav]')));
      nav.querySelector('[data-group-new]')?.addEventListener('click', groupDialog);
      nav.querySelector('[data-profile-edit]')?.addEventListener('click', profileDialog);
      nav.querySelector('[data-account-code]')?.addEventListener('click', codeDialog);
      nav.querySelectorAll('[data-friend]').forEach(b => b.onclick = () => openFriend(b.dataset.friend));
      nav.querySelectorAll('[data-friend-card]').forEach(b => b.onclick = () => openCard({id: b.dataset.friendCard}));
      nav.querySelectorAll('[data-friend-join]').forEach(b => b.onclick = () => { const f = view.friends.find(x => x.id === b.dataset.friendJoin); if (f?.room) joinRoom(f.room.id, f.room.title); });
      nav.querySelectorAll('[data-group]').forEach(b => b.onclick = () => openGroup(b.dataset.group));
      nav.querySelectorAll('[data-accept],[data-decline]').forEach(b => b.onclick = async () => {
        try { apply(await conversations.call('/api/friends/respond', {id: b.dataset.accept || b.dataset.decline, accept: Boolean(b.dataset.accept)})); paint(); } catch (e) { toast(e.message, 'warn'); }
      });
    });
  }
  function openRequest(id) {
    const d = dialog('Заявка в друзья', '', 'friend-request-dialog');
    const body = d.$('.conv-dialog-body');
    async function loadRequest() {
      body.innerHTML = '<p role="status">Проверяем заявку…</p>';
      await refresh();
      if (!d.wrap.isConnected) return;
      if (loadFailed) {
        body.innerHTML = '<p role="status">Не удалось загрузить заявку.</p><button type="button" class="secondary-button" data-retry-request>Повторить</button>';
        const retry = d.$('[data-retry-request]');
        retry.onclick = () => { d.$('[data-close]').focus(); void loadRequest(); };
        return;
      }
      const request = view.incoming.find(person => person.id === id);
      if (!request) {
        body.querySelector('[role="status"]').textContent = 'Эта заявка уже обработана или отозвана.';
        return;
      }
      body.innerHTML = `<p><b>${escHtml(request.name)}</b> хочет добавить тебя в друзья.</p>
        <div class="conv-dialog-actions"><button type="button" class="primary-button" data-request-response="accept">Принять</button><button type="button" class="secondary-button" data-request-response="decline">Отклонить</button></div>
        <p data-request-status role="status" hidden></p>`;
      const buttons = [...body.querySelectorAll('[data-request-response]')];
      for (const button of buttons) button.onclick = async () => {
        const status = d.$('[data-request-status]');
        for (const control of buttons) control.disabled = true;
        status.hidden = false;
        status.textContent = 'Отправляем ответ…';
        try {
          apply(await conversations.call('/api/friends/respond', {id, accept: button.dataset.requestResponse === 'accept'}));
          paint();
          d.shut();
        } catch (error) {
          if (!d.wrap.isConnected) return;
          status.textContent = error.message || 'Не удалось ответить на заявку';
          for (const control of buttons) control.disabled = false;
          button.focus({preventScroll:true});
        }
      };
    }
    void loadRequest();
  }
  function openFriend(id, messageId) {
    const f = view.friends.find(x => x.id === id); if (!f) return;
    unread.delete(id); save(UNREAD_STORE, [...unread]); paint();
    if (messageId) return conversations.openMessage('dm',f.id,messageId,f.name);
    return conversations.openDm({id: f.id, name: f.name, subtitle: statusLine(f)});
  }
  function openGroup(id, messageId) {
    const g = view.groups.find(x => x.id === id); if (!g) return;
    unread.delete('g:' + id); save(UNREAD_STORE, [...unread]); paint();
    if (messageId) return conversations.openMessage('group',g.id,messageId,g.name);
    return conversations.openGroup({id: g.id, name: g.name, subtitle: g.members.map(m => m.name).join(', ')});
  }
  function addForm(nav) {
    if (!nav || nav.querySelector('.channel-new')) return nav?.querySelector('.channel-new input')?.focus();
    const form = document.createElement('form'); form.className = 'channel-new';
    form.innerHTML = '<input maxlength="28" placeholder="Имя аккаунта друга" aria-label="Имя аккаунта друга" autocomplete="off"><button type="submit">Добавить</button>';
    nav.querySelector('.channels-head').after(form);
    const input = form.querySelector('input'); input.focus();
    input.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); form.remove(); } });
    form.addEventListener('submit', async e => {
      e.preventDefault(); const name = input.value.trim(); if (!name) return form.remove();
      try { apply(await conversations.call('/api/friends/request', {name})); form.remove(); paint(); toast(view.friends.some(f => f.name.toLocaleLowerCase('ru') === name.toLocaleLowerCase('ru')) ? `${name} теперь в друзьях` : `Заявка отправлена: ${name}`, 'good'); }
      catch (err) { toast(err.message, 'warn'); input.focus(); }
    });
  }
  // ---- one dialog helper (same look as the conversation dialogs) ----
  function dialog(title, inner, cls = '') {
    const wrap = document.createElement('div'); wrap.className = 'modal-bg conv-dialog-bg';
    wrap.innerHTML = `<section class="modal conv-dialog ${cls}" role="dialog" aria-modal="true" aria-label="${escHtml(title)}"><header><h3>${escHtml(title)}</h3><button type="button" data-close aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></header><div class="conv-dialog-body">${inner}</div></section>`;
    let previous = document.activeElement;
    while (previous?.shadowRoot?.activeElement) previous = previous.shadowRoot.activeElement;
    const friendId = previous?.dataset.friendCard;
    const previousNav = previous?.closest('[data-friends-nav]');
    const shut = () => {
      if (!wrap.isConnected) return;
      wrap.remove();
      if (activeProfile?.wrap === wrap) activeProfile = null;
      const target = previous?.isConnected ? previous : friendId ? previousNav?.querySelector(`[data-friend-card="${CSS.escape(friendId)}"]`) : null;
      target?.focus({preventScroll:true});
    };
    const close = wrap.querySelector('[data-close]');
    close.onclick = shut;
    document.body.append(wrap);
    bindDialog(wrap, shut, close);
    return {wrap, shut, $: sel => wrap.querySelector(sel)};
  }
  const cardHead = (name, card, online, room, avatar) => `<div class="person-card-top${card?.banner ? '' : ' is-plain'}">${card?.banner ? `<img class="person-banner" src="${escHtml(card.banner)}" alt="">` : ''}
      <div class="person-id"><span class="person-letter ${online ? 'is-online' : ''}">${validAvatarSource(avatar) ? `<img src="${escHtml(avatar)}" alt="" decoding="async">` : escHtml(String(name).slice(0, 2).toUpperCase())}</span><div><b>${escHtml(name)}</b><small>${escHtml(room ? `в комнате «${room.title}»` : online ? 'в сети' : 'не в сети')}</small></div></div></div>
      ${card?.status ? `<p class="person-status"><b>${escHtml(card.status.text)}</b>${card.status.until ? ` <small>${escHtml(untilLine(card.status.until))}</small>` : ''}</p>` : ''}
      ${card?.about ? `<p class="person-about">${escHtml(card.about)}</p>` : ''}
      ${card?.tz && localTimeLine(card.tz) ? `<p class="person-time">${icon('clock')}<span>Местное время: ${escHtml(localTimeLine(card.tz))}</span></p>` : ''}`;
  // ---- somebody's card: {id} of an account or {member} — the device id seen in a room ----
  let activeProfile;
  function openCard({id = '', member = '', name = ''} = {}) {
    if (!view.account) { toast('Профили людей видны после входа в аккаунт', 'neutral'); return accountDialog(); }
    activeProfile?.shut();
    const d = dialog('Профиль участника', '', 'person-card');
    activeProfile = d;
    const body = d.$('.conv-dialog-body');
    const path = '/api/account/card?' + (id ? 'id=' + encodeURIComponent(id) : 'member=' + encodeURIComponent(member));
    const current = () => activeProfile === d && d.wrap.isConnected;
    async function load() {
      body.innerHTML = '<p class="person-card-status" role="status">Загружаем профиль…</p>';
      let data;
      try { data = await conversations.getJson(path, {signal:AbortSignal.timeout(10_000)}); }
      catch {
        if (!current()) return;
        body.innerHTML = '<p class="person-card-status" role="status">Не удалось загрузить профиль.</p><button type="button" class="secondary-button" data-profile-retry>Повторить</button>';
        d.$('[data-profile-retry]').onclick = () => { d.$('[data-close]').focus(); void load(); };
        return;
      }
      if (!current()) return;
      const account = data.account;
      if (!account) {
        body.innerHTML = '<p class="person-card-status" role="status">У участника нет профиля на этом сервере.</p>';
        return;
      }
      if (account.id === view.account?.id) { d.shut(); return profileDialog(); }
      d.$('[role="dialog"]').setAttribute('aria-label', 'Профиль ' + account.name);
      mountPersonCard(d, account);
    }
    void load();
    return d;
  }
  function mountPersonCard(d, a) {
    d.$('.conv-dialog-body').innerHTML = `${cardHead(a.name, a.card, a.online, a.room, a.avatar)}
      ${a.musicPeerId ? `<veynelo-profile-music peer="${escHtml(a.musicPeerId)}"></veynelo-profile-music>` : ''}
      <label class="person-note"><span>Заметка — видна только тебе</span><textarea maxlength="500" rows="2" placeholder="Например: играет по вечерам, любит кооператив" data-note>${escHtml(a.note || '')}</textarea></label>
      <div class="person-note-feedback"><small data-note-status role="status"></small><button type="button" class="secondary-button" data-note-retry hidden>Повторить сохранение</button></div>
      <div class="person-actions">${a.friend ? `<button type="button" class="primary-button" data-write>Написать</button>${a.room ? '<button type="button" class="secondary-button" data-join>Зайти в комнату</button>' : ''}
        <label class="person-watch"><input type="checkbox" data-watch ${watch.has(a.id) ? 'checked' : ''}> Сообщать, когда в сети или заходит в комнату</label>
        <button type="button" class="secondary-button" data-unfriend>Убрать из друзей</button>` : a.blocked ? '' : '<button type="button" class="primary-button" data-befriend>Добавить в друзья</button>'}
        <button type="button" class="secondary-button person-block" data-block="${a.blocked ? '0' : '1'}">${a.blocked ? 'Разблокировать' : 'Заблокировать'}</button></div>
      <small class="conv-dialog-note">${a.blocked ? 'Этот человек в твоём чёрном списке: его сообщения скрыты, заявки и личные сообщения от него не приходят.' : 'Блокировка скрывает сообщения человека и не пропускает от него заявки и личные сообщения. Он об этом не узнаёт.'}</small>`;
    const note = d.$('[data-note]'), status = d.$('[data-note-status]'), retry = d.$('[data-note-retry]');
    let noteTimer, saved = note.value, queue = Promise.resolve();
    function saveNote() {
      clearTimeout(noteTimer);
      const text = note.value;
      queue = queue.then(async () => {
        if (text === saved) return;
        if (document.activeElement === retry) note.focus({preventScroll:true});
        retry.hidden = true;
        status.textContent = 'Сохраняем заметку…';
        try {
          await conversations.call('/api/account/note', {id:a.id, text});
          saved = text;
          status.textContent = note.value === text ? 'Заметка сохранена' : '';
        } catch {
          status.textContent = 'Не удалось сохранить заметку.';
          retry.hidden = false;
        }
      });
    }
    note.addEventListener('input', () => { clearTimeout(noteTimer); noteTimer = setTimeout(saveNote, 700); });
    note.addEventListener('blur', saveNote);
    retry.onclick = saveNote;
    d.$('[data-write]')?.addEventListener('click', () => { d.shut(); openFriend(a.id); });
    d.$('[data-join]')?.addEventListener('click', () => { d.shut(); joinRoom(a.room.id, a.room.title); });
    d.$('[data-watch]')?.addEventListener('change', e => { e.currentTarget.checked ? watch.add(a.id) : watch.delete(a.id); save(WATCH_STORE, [...watch]); toast(e.currentTarget.checked ? `Скажу, когда ${a.name} появится в сети или зайдёт в комнату` : 'Уведомления об этом человеке выключены', 'good'); });
    d.$('[data-befriend]')?.addEventListener('click', async () => { try { apply(await conversations.call('/api/friends/request', {name: a.name})); paint(); d.shut(); toast(`Заявка отправлена: ${a.name}`, 'good'); } catch (e) { toast(e.message, 'warn'); } });
    d.$('[data-unfriend]')?.addEventListener('click', async () => { try { apply(await conversations.call('/api/friends/remove', {id: a.id})); paint(); d.shut(); toast(`${a.name} больше не в друзьях`, 'neutral'); } catch (e) { toast(e.message, 'warn'); } });
    d.$('[data-block]').addEventListener('click', async e => { const block = e.currentTarget.dataset.block === '1'; try { apply(await conversations.call('/api/account/block', {id: a.id, block})); paint(); d.shut(); toast(block ? `${a.name} в чёрном списке` : `${a.name} разблокирован(а)`, 'good'); } catch (err) { toast(err.message, 'warn'); } });
  }
  // ---- my own profile ----
  function profileDialog() {
    if (!view.account) return accountDialog();
    const card = view.account.card || {}, raw = view.account.statusRaw, zone = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; } })();
    const d = dialog('Мой профиль', `<div class="person-card-top" data-preview>${card.banner ? `<img class="person-banner" src="${escHtml(card.banner)}" alt="">` : '<div class="person-banner is-empty"></div>'}</div>
      <veynelo-profile-music></veynelo-profile-music>
      <div class="profile-banner-tools"><button type="button" class="secondary-button" data-banner-pick>${card.banner ? 'Сменить шапку' : 'Добавить шапку-картинку'}</button><button type="button" class="secondary-button" data-banner-clear ${card.banner ? '' : 'hidden'}>Убрать</button><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden></div>
      <form class="profile-form">
        <label>Статус — пара слов, которые видят друзья<input name="status" maxlength="60" placeholder="в отпуске, играю, занят…" value="${escHtml(raw?.text && (!raw.until || raw.until > Date.now()) ? raw.text : '')}" autocomplete="off"></label>
        <label>На сколько<select name="until"><option value="">пока не уберу</option><option value="hour">на час</option><option value="evening">до вечера (22:00)</option><option value="day">на сутки</option><option value="week">на неделю</option></select></label>
        <label>О себе<textarea name="about" maxlength="300" rows="3" placeholder="Во что играю, когда обычно в сети…">${escHtml(card.about || '')}</textarea></label>
        <label class="profile-check"><input type="checkbox" name="tz" ${card.tz ? 'checked' : ''}> Показывать друзьям моё местное время${zone ? ` (${escHtml(zone)})` : ''}</label>
        <div class="schedule-form-actions"><button type="submit" class="primary-button">Сохранить</button><button type="button" class="secondary-button" data-blocklist>Чёрный список · ${view.blocked.length}</button></div></form>
      <div class="profile-blocked" hidden></div>`, 'person-card');
    let banner = null;   // null = unchanged, '' = removed, id = new picture
    const file = d.$('input[type=file]'), preview = d.$('[data-preview]');
    d.$('[data-banner-pick]').onclick = () => file.click();
    d.$('[data-banner-clear]').onclick = e => { banner = ''; preview.innerHTML = '<div class="person-banner is-empty"></div>'; e.currentTarget.hidden = true; };
    file.onchange = async () => { const f = file.files[0]; file.value = ''; if (!f) return; try { const up = await uploadFile(f, {key: conversations.memberKey()}).promise; banner = up.id; preview.innerHTML = `<img class="person-banner" src="${escHtml(up.url)}" alt="">`; d.$('[data-banner-clear]').hidden = false; } catch (e) { toast(e.message, 'warn'); } };
    d.$('.profile-form').onsubmit = async e => {
      e.preventDefault(); const form = e.currentTarget, body = {about: form.elements.about.value, statusText: form.elements.status.value, statusUntil: statusUntil(form.elements.until.value), tz: form.elements.tz.checked ? zone : ''};
      if (banner !== null) body.banner = banner;
      try { apply(await conversations.call('/api/account/card', body)); paint(); d.shut(); toast('Профиль сохранён', 'good'); } catch (err) { toast(err.message, 'warn'); }
    };
    d.$('[data-blocklist]').onclick = () => { const box = d.$('.profile-blocked'); box.hidden = !box.hidden;
      box.innerHTML = view.blocked.length ? view.blocked.map(b => `<div class="profile-blocked-row"><b>${escHtml(b.name)}</b><button type="button" class="secondary-button" data-unblock="${escHtml(b.id)}">Разблокировать</button></div>`).join('') : '<small class="conv-dialog-note">Чёрный список пуст. Заблокировать человека можно в его профиле (кнопка «⋯» рядом с другом или «Профиль» в карточке участника комнаты).</small>'; };
    d.$('.profile-blocked').onclick = async e => { const b = e.target.closest('[data-unblock]'); if (!b) return; try { apply(await conversations.call('/api/account/block', {id: b.dataset.unblock, block: false})); paint(); b.closest('.profile-blocked-row').remove(); d.$('[data-blocklist]').textContent = `Чёрный список · ${view.blocked.length}`; } catch (err) { toast(err.message, 'warn'); } };
    d.$('input[name=status]').focus(); return d;
  }
  // ---- a group conversation ----
  function groupDialog() {
    if (view.friends.length < 2) return toast('Для беседы нужны хотя бы двое друзей — на двоих есть личные сообщения', 'neutral');
    const d = dialog('Новая беседа', `<form class="profile-form"><label>Название<input name="name" maxlength="48" placeholder="Кино-клуб" autocomplete="off" required></label>
      <fieldset class="group-pick"><legend>Кто участвует (до 9 друзей)</legend>${[...view.friends].sort((a, b) => a.name.localeCompare(b.name, 'ru')).map(f => `<label><input type="checkbox" name="member" value="${escHtml(f.id)}"> ${escHtml(f.name)}</label>`).join('')}</fieldset>
      <div class="schedule-form-actions"><button type="submit" class="primary-button">Создать беседу</button></div></form>`);
    d.$('form').onsubmit = async e => {
      e.preventDefault(); const members = [...d.wrap.querySelectorAll('input[name=member]:checked')].map(x => x.value);
      if (members.length < 2) return toast('Отметь хотя бы двоих', 'warn');
      try { const data = await conversations.call('/api/group/create', {name: d.$('input[name=name]').value, members}); apply(data); paint(); d.shut(); openGroup(data.group.id); } catch (err) { toast(err.message, 'warn'); }
    };
    d.$('input[name=name]').focus();
  }
  // People and tools of the open group conversation (called from its header).
  function groupInfo(id) {
    const g = view.groups.find(x => x.id === id); if (!g) return;
    const outside = view.friends.filter(f => !g.members.some(m => m.id === f.id));
    const d = dialog(g.name, `<div class="group-members">${g.members.map(m => `<div class="profile-blocked-row"><span class="friend-dot-inline ${m.online ? 'is-online' : ''}"></span><b>${escHtml(m.name)}${m.id === view.account.id ? ' · ты' : ''}</b><small>${escHtml(m.room ? `в «${m.room.title}»` : m.online ? 'в сети' : 'не в сети')}</small></div>`).join('')}</div>
      <form class="profile-form" data-rename><label>Название беседы<input name="name" maxlength="48" value="${escHtml(g.name)}" autocomplete="off"></label><div class="schedule-form-actions"><button type="submit" class="secondary-button">Переименовать</button></div></form>
      ${outside.length && g.members.length < 10 ? `<form class="profile-form" data-add><label>Добавить друга<select name="id">${outside.map(f => `<option value="${escHtml(f.id)}">${escHtml(f.name)}</option>`).join('')}</select></label><div class="schedule-form-actions"><button type="submit" class="secondary-button">Добавить</button></div></form>` : ''}
      <button type="button" class="secondary-button person-block" data-leave>Выйти из беседы</button>`);
    const run = async (path, body, done) => { try { apply(await conversations.call(`/api/group/${encodeURIComponent(id)}/${path}`, body)); paint(); d.shut(); toast(done, 'good'); return true; } catch (err) { toast(err.message, 'warn'); return false; } };
    d.$('[data-rename]').onsubmit = e => { e.preventDefault(); run('rename', {name: e.currentTarget.elements.name.value}, 'Беседа переименована'); };
    if (d.$('[data-add]')) d.$('[data-add]').onsubmit = e => { e.preventDefault(); run('add', {id: e.currentTarget.elements.id.value}, 'Человек добавлен в беседу'); };
    d.$('[data-leave]').onclick = async () => { if (await run('leave', {}, 'Ты вышел(ла) из беседы')) conversations.close(); };
  }
  // ---- sign in on another device by a code ----
  async function codeDialog() {
    let data; try { data = await conversations.call('/api/account/link-code'); } catch (e) { return toast(e.message, 'warn'); }
    const formattedCode = data.code.length >= 8 ? `${data.code.slice(0, 4)}-${data.code.slice(4)}` : `${data.code.slice(0, 3)} ${data.code.slice(3)}`;
    const d = dialog('Вход на другом устройстве', `<p class="conv-dialog-note">На новом устройстве нажми «Войти в аккаунт» → «По коду» и введи этот код. Пароль там вводить не нужно.</p>
      <output class="link-code" aria-live="polite">${escHtml(formattedCode)}</output><p class="conv-dialog-note" data-left></p>`);
    const left = d.$('[data-left]'), tick = () => { const s = Math.max(0, Math.round((data.expiresAt - Date.now()) / 1000)); left.textContent = s ? `Код действует ещё ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} и срабатывает один раз.` : 'Код устарел — закрой окно и получи новый.'; if (!s || !d.wrap.isConnected) clearInterval(timer); };
    const timer = setInterval(tick, 1000); tick(); d.$('[data-close]').focus();
  }
  function accountDialog() {
    let previous = document.activeElement;
    while (previous?.shadowRoot?.activeElement) previous = previous.shadowRoot.activeElement;
    document.querySelector('.account-modal-bg')?.remove();
    const wrap = document.createElement('div'); wrap.className = 'modal-bg account-modal-bg';
    wrap.innerHTML = `<section class="modal account-modal" role="dialog" aria-modal="true" aria-labelledby="accountTitle">
      <header><div><span>АККАУНТ НА ЭТОМ СЕРВЕРЕ</span><h3 id="accountTitle">Войти или создать</h3><p>Нужен для друзей и личных сообщений. Можно войти с нескольких компьютеров.</p></div><button type="button" data-close aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></header>
      <nav class="account-tabs" role="tablist"><button type="button" role="tab" aria-selected="true" data-mode="login">Войти</button><button type="button" role="tab" aria-selected="false" data-mode="register">Создать аккаунт</button><button type="button" role="tab" aria-selected="false" data-mode="code">По коду</button></nav>
      <form class="account-form"><label data-field="name"><span>Имя</span><input name="name" maxlength="28" autocomplete="username" required></label>
        <label data-field="password"><span>Пароль</span><input name="password" type="password" minlength="6" maxlength="128" autocomplete="current-password" required></label>
        <label data-field="code" hidden><span>Код с устройства, где ты уже вошёл</span><input name="code" maxlength="12" placeholder="ABCD-EFGH" autocapitalize="characters" spellcheck="false" autocomplete="one-time-code"></label>
        <small class="account-note">Сервер хранит хеш пароля. Имя видно друзьям.</small>
        <button type="submit" class="primary">Войти</button><p class="account-error" role="alert" hidden></p></form></section>`;
    document.body.append(wrap);
    let mode = 'login';
    const form = wrap.querySelector('form'), submit = form.querySelector('[type=submit]'), err = form.querySelector('.account-error'), note = form.querySelector('.account-note');
    const setMode = m => { mode = m; wrap.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.mode === m))); submit.textContent = m === 'register' ? 'Создать аккаунт' : 'Войти'; form.password.autocomplete = m === 'login' ? 'current-password' : 'new-password'; err.hidden = true;
      const byCode = m === 'code'; for (const name of ['name', 'password']) { form.querySelector(`[data-field=${name}]`).hidden = byCode; form[name].required = !byCode; } form.querySelector('[data-field=code]').hidden = !byCode; form.code.required = byCode;
      note.textContent = byCode ? 'Код показывает кнопка со звеном рядом с твоим именем в списке друзей — на устройстве, где ты уже вошёл. Он действует пять минут.' : 'Сервер хранит хеш пароля. Имя видно друзьям.'; (byCode ? form.code : form.name).focus(); };
    wrap.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => setMode(b.dataset.mode));
    const close = () => { wrap.remove(); previous?.focus({preventScroll:true}); };
    wrap.querySelector('[data-close]').onclick = close;
    bindDialog(wrap, close, form.name);
    form.addEventListener('submit', async e => {
      e.preventDefault(); submit.disabled = true; err.hidden = true;
      try {
        apply(mode === 'code' ? await conversations.call('/api/account/link', {code: form.code.value}) : await conversations.call(mode === 'login' ? '/api/account/login' : '/api/account/register', {name: form.name.value.trim(), password: form.password.value}));
        close(); paint(); onAccount(view.account); toast(mode === 'register' ? `Аккаунт ${view.account.name} создан` : `С возвращением, ${view.account.name}`, 'good');
      } catch (error) { err.textContent = error.message; err.hidden = false; } finally { submit.disabled = false; }
    });
    form.name.focus(); return wrap;
  }
  conversations.on((event, data, isOpen) => {
    if (event === 'paint') return paint();
    if (event === 'friends-changed') {
      const requests = new Set(view.incoming.map(x => x.id)), was = new Map(view.friends.map(f => [f.id, {online: f.online, room: f.room?.id || ''}]));
      return refresh().then(() => {
        const fresh = view.incoming.find(x => !requests.has(x.id)); if (fresh) notify({kind: 'friend', title: 'Заявка в друзья', body: `${fresh.name} хочет добавить тебя в друзья`, action: 'open-friend-request', target: {kind:'friend-request', id:fresh.id}});
        // «друг в сети» / «друг зашёл в комнату» — only for the people this was switched on for.
        for (const f of view.friends) {
          if (!watch.has(f.id)) continue; const old = was.get(f.id); if (!old) continue;
          const text = f.room && f.room.id !== old.room ? `${f.name} зашёл(ла) в комнату «${f.room.title}»` : f.online && !old.online ? `${f.name} в сети` : '';
          if (text) { toast(text, 'neutral', {key: 'friend-' + f.id}); notify({kind: 'friend', title: 'Друг рядом', body: text, action: 'show-window'}); }
        }
      });
    }
    if (event === 'open-dm') return openFriend(data.id, data.messageId);
    if (event === 'open-group') return openGroup(data.id, data.messageId);
    if (event === 'group-info') return groupInfo(data.id);
    if (event === 'group-message' && view.account && data.from !== view.account.id && (!isOpen || conversations.hidden())) {
      const g = view.groups.find(x => x.id === data.group), text = String(data.message?.text || ((data.message?.files || []).length ? 'Файл' : '')).replace(/\s+/g, ' ').slice(0, 160);
      if (!isOpen) { unread.add('g:' + data.group); save(UNREAD_STORE, [...unread]); paint(); tone('mention'); }
      const target = {kind:'group', id:data.group, messageId:data.message?.id};
      const invite = CALL_RE.test(data.message?.text || '');
      conversations.setPending(target);
      notify({kind:'dm', title:invite ? 'Приглашение в звонок' : `${data.message?.name || 'Друг'} · ${g?.name || 'беседа'}`,
        body:invite ? `${data.message?.name || 'Друг'} приглашает в звонок в «${g?.name || 'беседе'}»` : text,
        target, action:'open-conversation', urgent:true});
    }
    if (event === 'dm-message' && view.account && data.from !== view.account.id && (!isOpen || conversations.hidden())) {
      const who = view.friends.find(f => f.id === data.from)?.name || data.message?.name || 'Друг', text = String(data.message?.text || (data.message?.image ? 'Картинка' : (data.message?.files || []).length ? 'Файл' : '')).replace(/\s+/g, ' ').slice(0, 160);
      if (!isOpen) { unread.add(data.from); save(UNREAD_STORE, [...unread]); paint(); tone('mention'); if (!conversations.hidden()) toast(`${who}: ${text.slice(0, 60)}`, 'neutral'); }
      const target = {kind:'dm', id:data.from, messageId:data.message?.id};
      const invite = CALL_RE.test(data.message?.text || '');
      conversations.setPending(target);
      notify({kind:'dm', title:invite ? 'Приглашение в звонок' : `${who} · личное сообщение`,
        body:invite ? `${who} приглашает в звонок` : text, target, action:'open-conversation', urgent:true});
    }
  });
  refresh();
  // Friends' status (playing, a status that ran out) can change without an event: refresh while the app is in view.
  setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 30000);
  return {refresh, paint, accountDialog, profileDialog, openCard, openRequest, groupInfo, account: () => view.account, unreadCount: () => unread.size, isBlockedMember: id => view.blockedMembers.includes(id), friends: () => view.friends, groups: () => view.groups};
}
