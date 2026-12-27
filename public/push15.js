
async function request(action, extra = {}) {
  const response = await fetch('/api/push/' + action, {
    method:'POST', cache:'no-store', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...extra, memberKey:localStorage.getItem('voxora-member-key') || ''}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || 'Сервер уведомлений не ответил');
    error.code = response.status;
    throw error;
  }
  return data;
}

export function pushObstacle({secure = true, browser = true, ios = false, standalone = false, permission = 'default'} = {}) {
  if (!secure) return 'Для уведомлений открой VEYNELO по HTTPS.';
  if (ios && !standalone) return 'На iPhone открой сайт в Safari, нажми «Поделиться» и «На экран Домой». Затем запусти VEYNELO со значка.';
  if (!browser) return 'Этот браузер не поддерживает фоновые уведомления.';
  if (permission === 'denied') return 'Разреши уведомления для этого сайта в настройках браузера.';
  return '';
}

function obstacle() {
  return pushObstacle({
    secure:window.isSecureContext && location.protocol === 'https:',
    browser:'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
    ios:/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
    standalone:matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
    permission:window.Notification?.permission,
  });
}

export function keyBytes(encoded) {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - encoded.length % 4) % 4);
  return Uint8Array.from(atob(padded), c => c.charCodeAt(0));
}

async function manager() {
  const current = await navigator.serviceWorker.getRegistration();
  if (current?.active) return current.pushManager;
  if (!current) await navigator.serviceWorker.register('/sw.js', {updateViaCache:'none'});
  let timer;
  try {
    const reg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Браузер не успел запустить уведомления. Обнови страницу.')), 8000);
      }),
    ]);
    return reg.pushManager;
  } finally {
    clearTimeout(timer);
  }
}

async function enable() {
  if (await Notification.requestPermission() !== 'granted') throw Error('Разреши уведомления в браузере.');
  const {key} = await request('key');
  const applicationServerKey = keyBytes(key);
  const push = await manager();
  let sub = await push.getSubscription();
  const previous = sub?.options?.applicationServerKey;
  if (previous && (previous.byteLength !== applicationServerKey.length ||
      !new Uint8Array(previous).every((byte, i) => byte === applicationServerKey[i]))) {
    await sub.unsubscribe();
    sub = null;
  }
  const subscribe = () => push.subscribe({userVisibleOnly:true, applicationServerKey});
  const save = device => request('subscribe', {subscription:device.toJSON()});
  sub ||= await subscribe();
  try {
    await save(sub);
  } catch (error) {
    if (error.code !== 409) throw error;
    await sub.unsubscribe();
    await save(await subscribe());
  }
}

export async function mountPushSettings(root, toast) {
  const note = root.querySelector('[data-push-note]');
  const toggle = root.querySelector('[data-push-toggle]');
  const test = root.querySelector('[data-push-test]');
  let sub, on = false;
  async function paint() {
    toggle.hidden = test.hidden = true;
    try {
      const why = obstacle();
      if (why) { note.textContent = why; return; }
      const registration = await navigator.serviceWorker.getRegistration();
      sub = await registration?.pushManager?.getSubscription();
      on = (await request('status', {endpoint:sub?.endpoint || ''})).enabled;
      note.textContent = on ? 'Уведомления включены на этом устройстве.' : 'Уведомления выключены.';
      toggle.textContent = on ? 'Выключить на этом устройстве' : 'Включить уведомления';
      toggle.hidden = false;
      test.hidden = !on;
    } catch (error) {
      note.textContent = error.message || 'Не удалось проверить уведомления.';
    }
  }
  toggle.onclick = async () => {
    toggle.disabled = test.disabled = true;
    try {
      if (on) {
        const endpoint = sub.endpoint;
        await sub.unsubscribe();
        await request('unsubscribe', {endpoint}).catch(() => {});
      } else {
        await enable();
      }
      toast(on ? 'Уведомления выключены' : 'Уведомления включены', 'good');
    } catch (error) {
      toast(error.message, 'warn');
    } finally {
      await paint();
      toggle.disabled = test.disabled = false;
    }
  };
  test.onclick = async () => {
    test.disabled = true;
    try {
      const result = await request('test', {endpoint:sub?.endpoint || ''});
      toast(result.sent ? 'Пробное уведомление поставлено в очередь' : 'Подписка недоступна. Включи уведомления заново.',
        result.sent ? 'good' : 'warn');
    } catch (error) {
      toast(error.message, 'warn');
    } finally {
      test.disabled = false;
    }
  };
  await paint();
}
