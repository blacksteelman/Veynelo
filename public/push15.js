// 15.0: notifications to this device when the page is closed (a phone, or a browser on a computer).
// Works where the browser has a push service and the page is opened over real HTTPS. On an iPhone — only from the
// icon on the Home Screen (iOS 16.4+). The desktop app does not need this: it notifies by itself.
const KEY = () => { try { return localStorage.getItem('voxora-member-key') || ''; } catch { return ''; } };
const NAME = () => { try { return localStorage.getItem('voxora-name') || ''; } catch { return ''; } };
const call = async (path, body = {}) => { const r = await fetch(path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({...body, memberKey: KEY(), name: NAME()}), cache: 'no-store'}); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Сервер не ответил'); return d; };
// Pure, unit-tested: why notifications cannot be switched on here ('' = they can). env — what the device offers.
export function pushObstacle({desktopApp = false, secure = true, hasSW = true, hasPush = true, hasNotification = true, ios = false, standalone = false, permission = 'default'} = {}) {
  if (desktopApp) return 'В приложении для компьютера это не нужно: оно само показывает уведомления, пока запущено.';
  if (!secure) return 'Нужен HTTPS с настоящим сертификатом. По адресу без сертификата браузер не даёт сайту присылать уведомления.';
  if (ios && !standalone) return 'На айфоне: открой сайт в Safari → «Поделиться» → «На экран „Домой“». Запусти VEYNELO с появившегося значка и включи уведомления здесь. Нужна iOS 16.4 или новее.';
  if (!hasSW || !hasPush || !hasNotification) return 'Этот браузер не умеет присылать уведомления от сайта.';
  if (permission === 'denied') return 'Уведомления для этого сайта запрещены в настройках браузера. Разреши их там и вернись сюда.';
  return '';
}
export function keyBytes(base64url) { const pad = '='.repeat((4 - base64url.length % 4) % 4), raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(raw, c => c.charCodeAt(0)); }
const env = () => ({desktopApp: Boolean(window.voxoraDesktop), secure: window.isSecureContext, hasSW: 'serviceWorker' in navigator, hasPush: 'PushManager' in window, hasNotification: 'Notification' in window,
  ios: /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), standalone: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true, permission: 'Notification' in window ? Notification.permission : 'default'});
export const obstacle = () => pushObstacle(env());
async function registration() { return (await navigator.serviceWorker.getRegistration()) || navigator.serviceWorker.register('/sw.js'); }
export async function pushIsOn() { if (obstacle()) return false; try { return Boolean(await (await registration()).pushManager.getSubscription()); } catch { return false; } }
export async function enablePush() {
  const why = obstacle(); if (why) throw new Error(why);
  if (await Notification.requestPermission() !== 'granted') throw new Error('Без разрешения браузера уведомления не придут.');
  const reg = await registration(); await navigator.serviceWorker.ready;
  const {key} = await call('/api/push/key'), sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: keyBytes(key)});
  await call('/api/push/subscribe', {subscription: sub.toJSON()}); return true;
}
export async function disablePush() { try { const sub = await (await registration()).pushManager.getSubscription(); if (sub) { await call('/api/push/unsubscribe', {endpoint: sub.endpoint}).catch(() => {}); await sub.unsubscribe(); } } catch {} return true; }
export const testPush = () => call('/api/push/test');
