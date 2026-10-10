// 13.0 part В1: a person who opens an invitation in a browser on a computer is offered the app.
//  • «Открыть в приложении» hands the same server and room to the installed app (voxora://join?server=…&room=…);
//  • «Скачать приложение» gives the installer this server holds for auto-update — it already knows this server;
//  • staying in the browser needs nothing: the page under the bar is the room.
// Not shown inside the app itself, on phones, or after it was closed once.
const KEY = 'voxora-open-in-app';
// Pure, unit-tested.
export function appLinks({origin = '', room = '', latest = null} = {}) {
  if (!/^https:\/\/[^\s/]+$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return null;
  const open = `veynelo://join?server=${encodeURIComponent(origin)}${room ? '&room=' + encodeURIComponent(room) : ''}`;
  const file = latest && /^Voxora-Setup-\d+\.\d+\.\d+-x64\.exe$/.test(String(latest.file || '')) ? String(latest.file) : '';
  return {open, download: file ? `${origin}/updates/${file}` : '', version: file ? String(latest.version || '') : ''};
}
export function shouldOffer({desktopApp = false, platform = '', coarse = false, dismissed = false} = {}) {
  return !desktopApp && !coarse && !dismissed && /win/i.test(platform);
}
export async function installOpenInApp({doc = document, win = window, storage = localStorage, fetchImpl = (...a) => fetch(...a)} = {}) {
  let dismissed = false; try { dismissed = storage.getItem(KEY) === '0'; } catch {}
  if (!shouldOffer({desktopApp: Boolean(win.voxoraDesktop?.desktop), platform: win.navigator.userAgentData?.platform || win.navigator.platform || '', coarse: Boolean(win.matchMedia?.('(pointer: coarse)').matches), dismissed})) return null;
  let room = ''; try { room = decodeURIComponent(win.location.pathname.match(/^\/room\/([^/?#]+)/)?.[1] || ''); } catch {}
  let latest = null; try { const r = await fetchImpl('/updates/latest.json', {cache: 'no-store'}); if (r.ok) latest = await r.json(); } catch {}
  const links = appLinks({origin: win.location.origin, room, latest}); if (!links) return null;
  const bar = doc.createElement('aside'); bar.className = 'open-in-app'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Приложение VEYNELO');
  bar.innerHTML = `<p><b>У VEYNELO есть приложение для Windows</b><span>${room ? 'Эту комнату можно открыть в нём — или остаться в браузере.' : 'В нём удобнее: трей, уведомления, оверлей в играх.'}</span></p>
    <a class="open-in-app-open" href="${links.open.replace(/"/g, '&quot;')}">Открыть в приложении</a>
    ${links.download ? `<a class="open-in-app-get" href="${links.download.replace(/"/g, '&quot;')}" download>Скачать${links.version ? ' ' + links.version.replace(/[^\d.]/g, '') : ''}</a>` : ''}
    <button type="button" aria-label="Скрыть и больше не показывать"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button>`;
  bar.querySelector('button').onclick = () => { try { storage.setItem(KEY, '0'); } catch {} bar.remove(); };
  doc.body.append(bar); return bar;
}
