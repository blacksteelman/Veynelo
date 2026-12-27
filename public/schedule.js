// Server events: «собираемся в пятницу в 20:00». A short list in the sidebar (under the channels), a window with all
// events, «иду / не иду», a reminder ten minutes before and at the start for the events I go to.
// Server side: server.mjs handleSchedule; live updates come over the channels stream (event schedule-changed).
const escHtml = v => String(v ?? '').replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));
const pad = n => String(n).padStart(2, '0');
// «сегодня 20:00», «завтра 18:30», «пт, 3 окт 20:00»
export function eventWhen(at, now = Date.now()) {
  const d = new Date(at), today = new Date(now); today.setHours(0, 0, 0, 0);
  const days = Math.round((new Date(d).setHours(0, 0, 0, 0) - today.getTime()) / 86400000), time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (days === 0) return `сегодня ${time}`; if (days === 1) return `завтра ${time}`; if (days === -1) return `вчера ${time}`;
  return `${d.toLocaleDateString('ru-RU', {weekday: 'short', day: 'numeric', month: 'short'})} ${time}`;
}
// «через 2 ч 10 мин», «идёт сейчас»
export function eventIn(at, now = Date.now()) {
  const min = Math.round((at - now) / 60000);
  if (min <= 0) return min > -360 ? 'идёт сейчас' : 'прошло';
  if (min < 60) return `через ${min} мин`; if (min < 1440) return `через ${Math.floor(min / 60)} ч${min % 60 ? ` ${min % 60} мин` : ''}`;
  return `через ${Math.floor(min / 1440)} дн`;
}
const localInputValue = at => { const d = new Date(at); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };

export function createSchedule({channels, icon, toast = () => {}, notify = () => {}, tone = () => {}, joinRoom = () => {}, getName = () => ''}) {
  let events = [], reminded = new Set(), timer = 0, dialogWrap = null;
  const me = () => channels.memberId?.() || '';
  const going = e => e.going.some(g => g.id === me());
  const upcoming = () => events.filter(e => e.at > Date.now() - 6 * 3600000).sort((a, b) => a.at - b.at);
  async function refresh() { try { const r = await fetch('/api/schedule', {cache: 'no-store'}); if (r.ok) { events = (await r.json()).events || []; changed(); } } catch {} }
  function changed() { channels.paint(); if (dialogWrap?.isConnected) drawDialog(); arm(); }
  // ---- sidebar block (rendered by channels.js after the channel list) ----
  const navMarkup = () => {
    const list = upcoming().slice(0, 3);
    return `<div class="channels-head schedule-head"><span>События</span><span class="channels-head-tools"><button type="button" data-schedule-open title="Все события и новое событие" aria-label="События сервера">${icon('calendar')}</button></span></div>` +
      (list.length ? list.map(e => `<button type="button" class="channel-link schedule-link ${going(e) ? 'is-going' : ''}" data-schedule-open="${escHtml(e.id)}" title="${escHtml(e.title)} — ${escHtml(eventWhen(e.at))}"><span class="channel-hash">${icon('calendar')}</span><b>${escHtml(e.title)}</b><small>${escHtml(eventWhen(e.at))}</small></button>`).join('')
        : `<button type="button" class="channel-link schedule-empty" data-schedule-open><span class="channel-hash">${icon('plus')}</span><b>Назначить встречу</b></button>`);
  };
  const navBind = nav => nav.querySelectorAll('[data-schedule-open]').forEach(b => b.onclick = () => open(b.dataset.scheduleOpen || ''));
  // ---- reminders ----
  function arm() {
    clearTimeout(timer); const now = Date.now(); let next = Infinity;
    for (const e of events) {
      if (!going(e)) continue;
      for (const [offset, label] of [[600000, 'soon'], [0, 'now']]) {
        const when = e.at - offset, key = e.id + ':' + label;
        if (reminded.has(key)) continue;
        if (when <= now) { if (now - when < 120000) fire(e, label); reminded.add(key); } else next = Math.min(next, when);
      }
    }
    if (next < Infinity) timer = setTimeout(arm, Math.min(next - now + 250, 2 ** 31 - 1));
  }
  function fire(e, label) {
    const text = label === 'now' ? `«${e.title}» начинается${e.roomTitle ? ` — комната «${e.roomTitle}»` : ''}` : `Через 10 минут: «${e.title}»${e.roomTitle ? ` в комнате «${e.roomTitle}»` : ''}`;
    toast(text, 'good', {duration: 12000, key: 'schedule-' + e.id}); tone('status');
    notify({kind: 'event', title: label === 'now' ? 'Событие начинается' : 'Скоро событие', body: text, action: 'show-window', urgent: true});
  }
  // ---- window ----
  function open(focusId = '') {
    if (dialogWrap?.isConnected) dialogWrap.remove();
    dialogWrap = document.createElement('div'); dialogWrap.className = 'modal-bg conv-dialog-bg schedule-bg';
    dialogWrap.innerHTML = `<section class="modal conv-dialog is-wide schedule-dialog" role="dialog" aria-modal="true" aria-label="События сервера"><header><h3>События</h3><button type="button" data-close aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></header><div class="conv-dialog-body"></div></section>`;
    const previous = document.activeElement, shut = () => { dialogWrap.remove(); previous?.focus?.(); };
    dialogWrap.addEventListener('click', e => { if (e.target === dialogWrap || e.target.closest('[data-close]')) shut(); });
    dialogWrap.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); } });
    document.body.append(dialogWrap); dialogWrap.dataset.focus = focusId; drawDialog(); dialogWrap.querySelector('[data-close]').focus();
    refresh();
  }
  async function act(path, body) {
    try { const data = await channels.call(path, body); if (data.event) { const i = events.findIndex(e => e.id === data.event.id); if (i >= 0) events[i] = data.event; else events.push(data.event); } return data; }
    catch (error) { toast(error.message || 'Не получилось', 'warn'); return null; }
  }
  // The window is built once; later updates touch only the list, so a form being filled in is never reset.
  function drawDialog() {
    const body = dialogWrap.querySelector('.conv-dialog-body');
    if (!body.querySelector('.schedule-list')) {
      const soon = new Date(Date.now() + 3600000); soon.setMinutes(0, 0, 0);
      body.innerHTML = `<p class="conv-dialog-note">Назначь встречу — её увидят все на сервере. Тем, кто нажал «Иду», VEYNELO напомнит за 10 минут и в момент начала.</p>
        <div class="schedule-list"></div>
        <button type="button" class="secondary-button schedule-new" data-new>${icon('plus')} Новое событие</button>
        <form class="schedule-form" hidden novalidate><label>Что будет<input name="title" maxlength="60" required placeholder="Кино по пятницам" autocomplete="off"></label>
          <div class="schedule-form-row"><label>Когда<input name="at" type="datetime-local" required min="${localInputValue(Date.now())}" value="${localInputValue(soon)}"></label><label>Где<select name="room"><option value="">без комнаты</option></select></label></div>
          <label>Заметка (необязательно)<input name="note" maxlength="120" placeholder="берите попкорн" autocomplete="off"></label>
          <div class="schedule-form-actions"><button type="submit" class="primary-button">Назначить</button><button type="button" class="secondary-button" data-form-cancel>Отмена</button></div></form>`;
      const form = body.querySelector('.schedule-form');
      fetch('/api/rooms', {cache: 'no-store'}).then(r => r.json()).then(d => { const select = form.elements.room, kept = select.value; select.innerHTML = '<option value="">без комнаты</option>' + (d.rooms || []).map(r => `<option value="${escHtml(r.id)}">${escHtml(r.title)}</option>`).join(''); select.value = kept; }).catch(() => {});
      body.querySelector('[data-new]').onclick = e => { e.currentTarget.hidden = true; form.hidden = false; form.elements.title.focus(); };
      form.querySelector('[data-form-cancel]').onclick = () => { form.hidden = true; body.querySelector('[data-new]').hidden = false; };
      form.onsubmit = async e => {
        e.preventDefault(); const at = new Date(form.elements.at.value).getTime();
        const title = form.elements.title; title.classList.toggle('is-invalid', !title.value.trim());
        if (!title.value.trim()) { title.setAttribute('aria-invalid', 'true'); title.focus(); return toast('Напиши, что будет — хотя бы пару слов', 'warn'); }
        title.removeAttribute('aria-invalid');
        if (!(at > Date.now() - 300000)) return toast('Выбери время в будущем', 'warn');
        const done = await act('/api/schedule/create', {title: form.elements.title.value, at, roomId: form.elements.room.value, note: form.elements.note.value});
        if (done) { form.hidden = true; body.querySelector('[data-new]').hidden = false; form.elements.title.value = ''; form.elements.note.value = ''; toast('Событие назначено — его видят все на сервере', 'good'); changed(); }
      };
      body.querySelector('.schedule-list').onclick = async e => {
        const item = e.target.closest('[data-event]'), ev = item && events.find(x => x.id === item.dataset.event); if (!ev) return;
        if (e.target.closest('[data-going]')) { if (await act('/api/schedule/going', {id: ev.id, going: e.target.closest('[data-going]').dataset.going === '1'})) changed(); }
        if (e.target.closest('[data-enter]')) { dialogWrap.remove(); joinRoom(ev.roomId, ev.roomTitle); }
        if (e.target.closest('[data-cancel]')) { if (await act('/api/schedule/delete', {id: ev.id})) { events = events.filter(x => x.id !== ev.id); toast('Событие отменено', 'good'); changed(); } }
      };
    }
    const list = upcoming(), focus = dialogWrap.dataset.focus;
    body.querySelector('.schedule-list').innerHTML = list.length ? list.map(e => `<article class="schedule-item ${e.id === focus ? 'is-focus' : ''} ${going(e) ? 'is-going' : ''}" data-event="${escHtml(e.id)}">
        <div class="schedule-date"><b>${new Date(e.at).getDate()}</b><small>${escHtml(new Date(e.at).toLocaleDateString('ru-RU', {month: 'short'}).replace('.', ''))}</small></div>
        <div class="schedule-main"><b>${escHtml(e.title)}</b><span>${escHtml(eventWhen(e.at))} · ${escHtml(eventIn(e.at))}${e.roomTitle ? ` · комната «${escHtml(e.roomTitle)}»` : ''}</span>${e.note ? `<em>${escHtml(e.note)}</em>` : ''}
          <small>${e.going.length ? 'Идут: ' + escHtml(e.going.map(g => g.name).join(', ')) : 'Пока никто не отметился'} · назначил(а) ${escHtml(e.byName)}</small></div>
        <div class="schedule-actions"><button type="button" class="${going(e) ? 'secondary-button' : 'primary-button'}" data-going="${going(e) ? '0' : '1'}" aria-pressed="${going(e)}">${going(e) ? 'Не пойду' : 'Иду'}</button>${e.roomId ? '<button type="button" class="secondary-button" data-enter>В комнату</button>' : ''}${e.by === me() ? '<button type="button" class="secondary-button schedule-cancel" data-cancel title="Отменить событие для всех">Отменить</button>' : ''}</div></article>`).join('')
      : '<div class="schedule-none"><b>Ничего не намечено</b><span>Нажми «Новое событие» — например, «Кино в пятницу в 20:00».</span></div>';
    if (focus) { body.querySelector('.schedule-item.is-focus')?.scrollIntoView({block: 'center'}); dialogWrap.dataset.focus = ''; }
  }
  channels.setNavExtra({markup: navMarkup, bind: navBind});
  channels.on((kind, data) => { if (kind === 'schedule-changed') { events = data.events || []; changed(); } });
  refresh(); setInterval(() => channels.paint(), 60000);   // «через N минут» labels stay fresh
  return {open, refresh, events: () => events, goingCount: () => events.filter(going).length};
}
