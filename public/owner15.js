// 15.0 «Мой сервер»: what the owner used to do in the settings file and the command line, in the app —
// the notice, who may create rooms, people and roles, invites, the journal of what helpers did.
// A server without an owner offers to take the role with the code from the server's data folder.
const ROLE = {owner: 'Хозяин', helper: 'Помощник', member: 'Участник', guest: 'Гость'};
const ACTION = {owner: 'Хозяин сервера', role: 'Роль', notice: 'Объявление', 'create-rooms': 'Создание комнат', kick: 'Отключил', 'delete-message': 'Удалил сообщение', invite: 'Приглашение', retention: 'Срок хранения', 'take-word': 'Забрал слово', 'give-word': 'Дал слово'};
// 15.0.1: the styles of the new screens are fetched ONCE and shared by every shadow root. Before, each screen
// carried its own <link> and downloaded v15.css again on every mount — over a real network the screen stood bare for seconds.
let v15Sheet = null, v15Ready = null;
export function adoptV15(shadow, host) {
  if (typeof CSSStyleSheet !== 'function' || !('adoptedStyleSheets' in shadow)) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/v15.css'; shadow.prepend(l); return; }
  if (!v15Sheet) {
    v15Sheet = new CSSStyleSheet(); let done = false;
    const page = [...document.styleSheets].find(s => String(s.href || '').split('?')[0].endsWith('/v15.css'));   // already loaded by the page: reuse its text, no second download
    try { if (page) { v15Sheet.replaceSync([...page.cssRules].map(r => r.cssText).join(String.fromCharCode(10))); done = true; } } catch {}
    v15Ready = done ? Promise.resolve() : fetch('/v15.css').then(r => r.text()).then(t => v15Sheet.replaceSync(t)).catch(() => {});
    v15Ready.done = done; v15Ready.then(() => { v15Ready.done = true; });
  }
  shadow.adoptedStyleSheets = [v15Sheet];
  if (!v15Ready.done && host) { host.style.visibility = 'hidden'; v15Ready.then(() => { host.style.visibility = ''; }); }
}
// Pure, unit-tested.
export function ago(at, now = Date.now()) { const m = Math.max(0, Math.round((now - at) / 60000)); return m < 1 ? 'только что' : m < 60 ? `${m} мин назад` : m < 1440 ? `${Math.round(m / 60)} ч назад` : `${Math.round(m / 1440)} дн назад`; }
export function inviteLeft(i, now = Date.now()) { const h = Math.max(0, Math.round((i.expiresAt - now) / 3600000)); return `${h < 48 ? h + ' ч' : Math.round(h / 24) + ' дн'}${i.usesLeft > 0 ? ` · ещё ${i.usesLeft} ${i.usesLeft === 1 ? 'вход' : 'входа'}` : ''}`; }

// the terms the owner may choose for channel messages
export const RETENTION = [[30, 'Месяц', '30 дней'], [90, 'Три месяца', '90 дней'], [180, 'Полгода', '180 дней — как было'], [365, 'Год', '365 дней'], [3650, 'Не удалять', 'хранить всё']];
export function createOwnerPanel({esc, icon, memberKey, name, toast = () => {}, onChange = () => {}}) {
  let shell = null, root = null, info = {role: 'guest', hasOwner: true, createRooms: 'all'}, data = null, busy = false;
  const call = async (path, body = {}) => { const r = await fetch(path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({...body, memberKey: memberKey(), name: name()}), cache: 'no-store'}); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Сервер не ответил'); return d; };
  async function refreshRole() { try { info = await call('/api/server/role'); } catch {} onChange(info); return info; }
  const staff = () => info.role === 'owner' || info.role === 'helper';
  function body() {
    if (!staff()) return info.hasOwner
      ? `<section><h2>У сервера есть хозяин</h2><p class="o15-note">Панель открыта хозяину и помощникам. Твоя роль — ${ROLE[info.role] || 'гость'}.</p></section>`
      : `<section class="o15-claim"><h2>У сервера пока нет хозяина</h2><p class="o15-note">Хозяин — тот, кто поставил сервер. Ему открыты объявление, роли, приглашения и журнал. Чтобы сервер убедился, что это ты, нужен код, который лежит на нём самом.</p>
         <ol class="o15-steps"><li class="${info.role === 'guest' ? 'is-now' : 'is-done'}"><b>Войди в аккаунт</b><span>Хозяином становится аккаунт, а не это устройство.</span>${info.role === 'guest' ? '<button type="button" class="h15-pill" data-o15="login">Войти или создать аккаунт</button>' : '<em>Готово — ты в аккаунте.</em>'}</li>
         <li><b>Посмотри код на сервере</b><span>Зайди на сервер и выполни команду — она покажет 8 цифр. Если сервер ставили в другую папку данных, файл <u>owner-claim.txt</u> лежит в ней.</span><div class="o15-cmd"><pre class="h15-lcd">sudo cat /var/lib/voxora/owner-claim.txt</pre><button type="button" class="h15-ghost" data-o15="copy-claim">Скопировать</button></div></li>
         <li class="${info.role === 'guest' ? '' : 'is-now'}"><b>Введи код здесь</b><span>Код одноразовый: после него файл на сервере удаляется.</span><form class="o15-row" data-o15-form="claim"><input name="code" inputmode="numeric" maxlength="8" placeholder="8 цифр" aria-label="Код хозяина" autocomplete="off" ${info.role === 'guest' ? 'disabled' : ''}><button class="h15-pill" type="submit" ${info.role === 'guest' ? 'disabled' : ''}>Стать хозяином</button></form></li></ol></section>`;
    if (!data) return '<p class="o15-note">Загружаю…</p>';
    const owner = data.role === 'owner', backups = data.backups;
    return `<section><h2>Сервер</h2><div class="o15-cards"><span class="h15-lcd"><small>ВЕРСИЯ</small><b>${esc(data.version)}</b></span><span class="h15-lcd"><small>КОМНАТ</small><b>${data.rooms}</b></span><span class="h15-lcd"><small>В РАЗГОВОРЕ</small><b>${data.peers}</b></span><span class="h15-lcd"><small>КОПИИ</small><b>${backups && backups.count ? esc(String(backups.count)) + ' ШТ' : 'НЕТ'}</b></span></div>
        <p class="o15-note">${backups && backups.count ? `Последняя копия — ${backups.ageSeconds != null ? ago(Date.now() - backups.ageSeconds * 1000) : 'есть'}.` : 'Резервных копий не видно. Включи их на сервере: <b>sudo bash linux/backup-schedule.sh</b>'} Подробное состояние и советы — на <a href="/status" target="_blank" rel="noopener">странице состояния</a>. Обновление сервера: <b>sudo bash linux/update-systemd.sh</b></p></section>
      <section><h2>Объявление</h2><p class="o15-note">Одна строка, которую видят все на «Доме».${data.noticeFromFile ? ' Сейчас берётся из файла настроек сервера.' : ''}</p>
        ${owner ? `<form class="o15-row" data-o15-form="notice"><input name="notice" maxlength="160" value="${esc(data.notice || '')}" placeholder="Например: сегодня в 21:00 рейд" aria-label="Объявление"><button class="h15-pill" type="submit">Сохранить</button><button class="h15-ghost" type="button" data-o15="notice-clear">Убрать</button></form>` : `<p class="h15-lcd">${esc(data.notice || 'ОБЪЯВЛЕНИЯ НЕТ')}</p>`}</section>
      <section><h2>Кто создаёт комнаты</h2><div class="o15-seg" role="radiogroup">${[['all', 'Все', 'и гости тоже'], ['members', 'С аккаунтом', 'гости заходят в готовые'], ['helpers', 'Хозяин и помощники', 'остальные заходят в готовые']].map(([v, t, d]) => `<button type="button" role="radio" aria-checked="${data.createRooms === v}" data-o15-create="${v}" ${owner ? '' : 'disabled'}><b>${t}</b><small>${d}</small></button>`).join('')}</div></section>
      <section><h2>Сколько хранить сообщения каналов</h2><div class="o15-seg" role="radiogroup">${RETENTION.map(([days, title, hint]) => `<button type="button" role="radio" aria-checked="${Number(data?.retentionDays) === days}" data-o15-keep="${days}" ${info.role === 'owner' ? '' : 'disabled'}><b>${title}</b><small>${hint}</small></button>`).join('')}</div><p class="o15-note">Старше срока сообщения и их файлы удаляются с сервера сами. Личная переписка и беседы этим сроком не затрагиваются.</p></section>
      <section><h2>Люди и роли · ${data.people.length}</h2><div class="o15-list">${data.people.map(p => `<div class="o15-person"><i class="h15-led ${p.online ? 'g' : ''}"></i><b>${esc(p.name)}</b><span class="o15-role is-${p.role}">${ROLE[p.role]}</span>${owner && p.role !== 'owner' ? `<button type="button" class="h15-ghost" data-o15-role="${esc(p.id)}" data-to="${p.role === 'helper' ? 'member' : 'helper'}">${p.role === 'helper' ? 'Снять помощника' : 'Сделать помощником'}</button>` : ''}</div>`).join('')}</div>
        <p class="o15-note">Помощник может отключить человека из любой комнаты и удалить чужое сообщение в общих каналах. Всё это попадает в журнал ниже.</p></section>
      <section><h2>Гости сейчас на сервере · ${(data.guests || []).length}</h2>${(data.guests || []).length ? `<div class="o15-list">${data.guests.map(g => `<div class="o15-person"><i class="h15-led g"></i><b>${esc(g.name)}</b><span>в комнате «${esc(g.room)}»</span><span class="o15-role">гость</span></div>`).join('')}</div>` : '<p class="o15-note">Сейчас в комнатах нет людей без аккаунта.</p>'}
        <p class="o15-note">Гость — человек без аккаунта. О нём известно только то, что он сейчас в комнате; роль ему назначить нельзя, пока он не создаст аккаунт. Отключить гостя из комнаты можно в самой комнате, в его карточке.</p></section>
      <section><h2>Приглашения · ${data.invites.length}</h2>${data.invites.length ? `<div class="o15-list">${data.invites.map(i => `<div class="o15-person"><b>${esc(i.roomId)}</b><span>${esc(i.by || '')} · ${inviteLeft(i)}</span><button type="button" class="h15-ghost" data-o15-revoke="${esc(i.id)}">Отозвать</button></div>`).join('')}</div>` : '<p class="o15-note">Действующих ссылок-приглашений нет. Ссылку со сроком и числом входов делает хозяин комнаты: «Позвать» → «Ссылка-приглашение».</p>'}</section>
      <section><h2>Журнал</h2>${data.audit.length ? `<div class="o15-list o15-log">${data.audit.map(a => `<div><time>${ago(a.at)}</time><b>${esc(a.by)}</b><span>${esc(ACTION[a.action] || a.action)}${a.detail ? ' — ' + esc(a.detail) : ''}</span></div>`).join('')}</div>` : '<p class="o15-note">Пока пусто.</p>'}</section>`;
  }
  function paint() {
    if (!root?.isConnected) return; const html = document.documentElement;
    root.className = 'h15 o15' + (html.dataset.design === 'olive' ? ' is-olive' : '') + (html.dataset.colorScheme === 'light' ? ' is-light' : '');
    root.querySelector('.o15-body').innerHTML = body();
  }
  async function load() { if (staff()) { try { data = await call('/api/server/panel'); } catch (e) { data = null; toast(e.message, 'warn'); } } paint(); }
  async function act(fn, done) { if (busy) return; busy = true; try { await fn(); if (done) toast(done, 'good'); await refreshRole(); await load(); } catch (e) { toast(e.message || 'Не получилось', 'warn'); } finally { busy = false; } }
  function onClick(e) {
    if (e.target.closest('[data-o15="close"]')) return close();
    if (e.target.closest('[data-o15="notice-clear"]')) return act(() => call('/api/server/set', {notice: ''}), 'Объявление убрано');
    const keep = e.target.closest('[data-o15-keep]'); if (keep && !keep.disabled) return act(() => call('/api/server/set', {retentionDays: Number(keep.dataset.o15Keep)}), 'Сохранено');
    const create = e.target.closest('[data-o15-create]'); if (create && !create.disabled) return act(() => call('/api/server/set', {createRooms: create.dataset.o15Create}), 'Сохранено');
    const role = e.target.closest('[data-o15-role]'); if (role) return act(() => call('/api/server/set-role', {id: role.dataset.o15Role, role: role.dataset.to}), role.dataset.to === 'helper' ? 'Назначен помощником' : 'Больше не помощник');
    if (e.target.closest('[data-o15="copy-claim"]')) { navigator.clipboard?.writeText('sudo cat /var/lib/voxora/owner-claim.txt').then(() => toast('Команда скопирована', 'good'), () => toast('Не получилось скопировать — выдели команду и скопируй вручную', 'warn')); return; }
    if (e.target.closest('[data-o15="login"]')) { close(); document.querySelector('[data-account-open]')?.click(); return; }
    const revoke = e.target.closest('[data-o15-revoke]'); if (revoke) return act(() => call('/api/server/revoke-invite', {id: revoke.dataset.o15Revoke}), 'Приглашение отозвано');
  }
  function onSubmit(e) {
    e.preventDefault(); const form = e.target.closest('[data-o15-form]'); if (!form) return;
    if (form.dataset.o15Form === 'claim') return act(() => call('/api/server/claim', {code: form.elements.code.value}), 'Ты хозяин этого сервера');
    if (form.dataset.o15Form === 'notice') return act(() => call('/api/server/set', {notice: form.elements.notice.value}), 'Объявление сохранено');
  }
  function close() { shell?.remove(); shell = root = null; document.removeEventListener('keydown', onKey, true); }
  function onKey(e) { if (e.key === 'Escape' && !document.querySelector('.modal-bg')) { e.stopPropagation(); close(); } }
  async function open() {
    if (shell?.isConnected) return close();
    shell = document.createElement('section'); shell.className = 'o15-shell'; shell.setAttribute('role', 'dialog'); shell.setAttribute('aria-label', 'Мой сервер');
    const shadow = shell.attachShadow({mode: 'open'});
    adoptV15(shadow, shell); shadow.innerHTML = `<section class="h15 o15"><header class="o15-head"><div><p class="h15-k">${esc(location.host)}</p><h1>Мой сервер</h1></div><button type="button" class="h15-key" data-o15="close" aria-label="Закрыть">✕</button></header><div class="o15-body"></div></section>`;
    root = shadow.querySelector('.h15'); root.addEventListener('click', onClick); root.addEventListener('submit', onSubmit);
    document.body.append(shell); document.addEventListener('keydown', onKey, true); paint(); await refreshRole(); await load();
  }
  return {open, close, refreshRole, role: () => info};
}
