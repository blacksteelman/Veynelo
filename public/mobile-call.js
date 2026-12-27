// 13.0 part В3: a call on a phone (above all an iPhone in Safari).
// What went wrong before: when Safari went to the background the system muted the microphone; seven seconds later the
// app asked for the microphone again — a new permission prompt every time the person came back — and a page reload
// (a new version of the page arriving mid-call) asked once more. The rules here:
//  • the microphone is never asked for again while the page is in the background: the system gives it back by itself
//    on return; the app waits a few seconds for that and asks again only if the microphone really stayed off;
//  • when the system refuses, the person gets one clear button instead of a silent loss;
//  • after a long time in the background the connection to the server is checked at once, not a minute later;
//  • a new version of the page is applied after the call, not during it.
// Pure parts are unit-tested.
export const MIC_WAIT_MUTED_MS = 5000, MIC_WAIT_ENDED_MS = 900, LONG_AWAY_MS = 20000;
export function micRecoveryPlan({hidden = false, muted = false, ended = false, visibleForMs = 0} = {}) {
  if (!muted && !ended) return 'ok';
  if (hidden) return 'wait';
  return visibleForMs >= (ended ? MIC_WAIT_ENDED_MS : MIC_WAIT_MUTED_MS) ? 'recover' : 'wait';
}
export const longAway = hiddenForMs => Number(hiddenForMs) >= LONG_AWAY_MS;

export function createRoomWakeLock({eligible, request}) {
  let lock, pending;
  return {
    acquire() {
      if (!eligible() || (lock && !lock.released)) return Promise.resolve();
      if (pending) return pending.promise;
      const attempt = {};
      pending = attempt;
      attempt.promise = Promise.resolve().then(async () => {
        if (pending !== attempt || !eligible()) return;
        const next = await request();
        if (pending === attempt && eligible()) lock = next;
        else await next.release();
      }).catch(() => {}).finally(() => {
        if (pending === attempt) pending = undefined;
      });
      return attempt.promise;
    },
    async release() {
      pending = undefined;
      const previous = lock;
      lock = undefined;
      try { await previous?.release(); } catch {}
    }
  };
}
export function isIos({ua = '', platform = '', touchPoints = 0} = {}) { return /iPad|iPhone|iPod/.test(ua) || (platform === 'MacIntel' && touchPoints > 1); }
export function isStandalone({displayMode = false, navigatorStandalone = false} = {}) { return Boolean(displayMode || navigatorStandalone); }
export function iosTips({standalone = false} = {}) {
  return [
    ['Микрофон без вопросов', 'Чтобы Safari не спрашивал каждый раз: нажми «aA» (или значок слева в адресной строке) → «Настройки веб-сайта» → «Микрофон» → «Разрешить».'],
    ...(standalone ? [] : [['Как приложение', 'Кнопка «Поделиться» внизу Safari → «На экран „Домой“». VEYNELO откроется без адресной строки, значком на экране.']]),
    ['Экран не блокируй', 'Пока экран горит, разговор идёт. Если заблокировать телефон или уйти в другое приложение надолго, iPhone приостановит звонок; после возврата VEYNELO сама переподключится — это правило iOS, не поломка.'],
  ];
}
const esc = v => String(v ?? '').replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));
// «Нажми, чтобы включить микрофон»: one button, pressed by the person (a system prompt needs their press on a phone).
export function offerMicrophone({doc = document, onPress = async () => true} = {}) {
  if (doc.querySelector('.mic-offer')) return;
  const bar = doc.createElement('div'); bar.className = 'mic-offer'; bar.setAttribute('role', 'alertdialog'); bar.setAttribute('aria-label', 'Микрофон выключен');
  bar.innerHTML = '<p><b>Микрофон выключен</b><span>Система забрала его или не дала разрешение. Тебя не слышно.</span></p><button type="button">Включить микрофон</button>';
  const button = bar.querySelector('button');
  button.onclick = async () => { button.disabled = true; button.textContent = 'Включаю…'; const ok = await Promise.resolve(onPress()).catch(() => false); if (ok) bar.remove(); else { button.disabled = false; button.textContent = 'Попробовать ещё раз'; bar.querySelector('span').textContent = 'Не получилось. Проверь, разрешён ли микрофон этому сайту в настройках браузера.'; } };
  doc.body.append(bar); button.focus({preventScroll: true});
}
export const withdrawMicrophoneOffer = (doc = document) => doc.querySelector('.mic-offer')?.remove();
// The tips, once, on an iPhone or iPad, after the first successful call.
export function showIosTipsOnce({doc = document, win = window, storage = localStorage} = {}) {
  const nav = win.navigator;
  if (!isIos({ua: nav.userAgent, platform: nav.platform, touchPoints: nav.maxTouchPoints})) return false;
  try { if (storage.getItem('voxora-ios-tips') === '1') return false; storage.setItem('voxora-ios-tips', '1'); } catch { return false; }
  const tips = iosTips({standalone: isStandalone({displayMode: win.matchMedia?.('(display-mode: standalone)').matches, navigatorStandalone: nav.standalone})});
  const wrap = doc.createElement('div'); wrap.className = 'modal-bg ios-tips-bg';
  wrap.innerHTML = `<section class="modal ios-tips" role="dialog" aria-modal="true" aria-label="VEYNELO на iPhone"><header><h3>VEYNELO на iPhone</h3><button type="button" data-close aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></header><ol>${tips.map(([t, d]) => `<li><b>${esc(t)}</b><span>${esc(d)}</span></li>`).join('')}</ol><div class="ios-tips-actions"><button type="button" class="primary" data-close>Понятно</button></div></section>`;
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) wrap.remove(); });
  doc.body.append(wrap); return true;
}
