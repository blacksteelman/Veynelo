// Real-time desktop updater toast and Settings diagnostics/control panel.
export function readyAction({inRoom = false, waitedMs = 0, grace = 5000} = {}) {
  return inRoom ? 'wait' : waitedMs >= grace ? 'install' : 'countdown';
}

const esc = v => String(v ?? '').replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));
const fmtSize = bytes => {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return '';
  return n >= 1024 * 1024 ? `${(n / (1024 * 1024)).toFixed(1)} МБ` : `${Math.max(1, Math.round(n / 1024))} КБ`;
};
const fmtTime = ts => {
  const n = Number(ts);
  if (!Number.isFinite(n) || n <= 0) return '';
  try { return new Date(n * 1000).toLocaleString('ru-RU', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'}); } catch { return ''; }
};

// Desktop and web resources can be upgraded independently. Only export
// fields that were explicitly selected, even when an older bridge includes
// full installation paths, server addresses and unstructured error text.
const reportStates = new Set(['checking','downloading','verifying','ready','installing','needs-setup','up-to-date','error','installed','failed']);
const reportErrors = new Set(['E_SIGNATURE','E_SHA256','E_DISK_SPACE','E_PERMISSION','E_LOCKED','E_NETWORK','E_UPDATE','E_STARTUP']);
const reportVersion = v => typeof v === 'string' && /^\d{1,10}\.\d{1,10}\.\d{1,10}$/.test(v) ? v : undefined;
const reportTime = t => Number.isSafeInteger(t) && t > 0 && t <= 253402300799 ? t : undefined;

export function updateReport(diag) {
  const state = entry => ({
    status: reportStates.has(entry?.status) ? entry.status : undefined,
    errorCode: reportErrors.has(entry?.errorCode) ? entry.errorCode : undefined,
  });
  const data = diag?.state;
  return JSON.stringify({
    currentVersion: reportVersion(diag?.currentVersion),
    targetVersion: reportVersion(data?.version),
    checkedAt: reportTime(data?.checkedAt),
    ...state(data),
    keyPresent: typeof diag?.keyPresent === 'boolean' ? diag.keyPresent : undefined,
    exeWritable: typeof diag?.exeWritable === 'boolean' ? diag.exeWritable : undefined,
    history: (Array.isArray(diag?.history) ? diag.history : []).slice(0,8).map(item => ({
      version: reportVersion(item?.toVersion), ts: reportTime(item?.ts), ...state(item),
    })),
  }, null, 2);
}

export function installerPath(url,version,base=globalThis.location?.origin) {
  if(typeof version!=='string'||!/^17\.\d{1,8}\.\d{1,8}$/.test(version))return '/download';
  const expected=['Voxora','Veynelo','VEYNELO'].map(name=>`/updates/${name}-Setup-${version}-x64.exe`);
  if(!url)return expected[0];
  try{
    const link=new URL(url,base);
    if(link.origin===base&&!link.username&&!link.password&&!link.hash&&!link.search&&expected.includes(link.pathname))return link.pathname;
  }catch{}
  return '/download';
}
function manifestHost(url){
  if(!url)return '';
  try {
    const parsed=new URL(url);
    return parsed.protocol==='https:'?' · '+esc(parsed.host):'';
  } catch {return '';}
}
const percent=value=>Math.round(Math.min(1,Math.max(0,Number(value)||0))*100);
const preferenceChange = new WeakMap();
const installingNow = new WeakSet();
const supportedReady = item=>item?.status==='ready' && typeof item.version==='string' && /^17\.\d{1,8}\.\d{1,8}$/.test(item.version);

// The native host remains responsible for its Ed25519 signature, version and
// SHA-256 gates. Both buttons and the automatic timer share a single UI gate.
export async function installWhenIdle(desktop,item,blocked) {
  if(!desktop?.installUpdate || !supportedReady(item) || blocked() || installingNow.has(desktop))return false;
  const target=item.version;
  installingNow.add(desktop);
  try {
    const latest=desktop.getUpdateState ? await desktop.getUpdateState() : item;
    if (!supportedReady(latest) || latest.version!==target || blocked())return false;
    return (await desktop.installUpdate())!==false;
  } finally {installingNow.delete(desktop);}
}

export function installAppUpdateCard({desktop = globalThis.voxoraDesktop, icon = () => '', inRoom = () => false, toast = () => {}, grace = 5000} = {}) {
  if (!desktop?.onUpdateState) return null;
  let card = null, last = null, readySince = 0, timer = 0, installing = false, shown = '', dismissedVersion = '';
  let autoInstall = !desktop.getSettings, saving = false, preferenceSeq = 0;

  function applyPref(enabled) {
    if (autoInstall === enabled) return;
    autoInstall = enabled;
    readySince = Date.now();
    if (!installing) step();
  }

  async function refreshPrefs() {
    if (saving || !desktop.getSettings) return;
    const seq = ++preferenceSeq;
    try {
      const settings = await desktop.getSettings();
      if (seq === preferenceSeq) applyPref(settings?.autoInstallUpdates === true);
    } catch {
      if (seq === preferenceSeq) applyPref(false);
    }
  }
  preferenceChange.set(desktop, settings => {
    ++preferenceSeq;
    saving = !settings;
    applyPref(settings?.autoInstallUpdates === true);
  });

  function paint(html, key, state) {
    if (!card) {
      card = document.createElement('section');
      card.className = 'app-update-card';
      card.setAttribute('role', 'status');
      card.setAttribute('aria-live', 'polite');
      document.body.append(card);
    }
    card.dataset.state = state;
    if (shown !== key) {
      shown = key;
      card.innerHTML = html;
      card.querySelector('[data-up-install]')?.addEventListener('click', () => install());
      card.querySelector('[data-up-retry]')?.addEventListener('click', () => desktop.checkForUpdates?.());
      card.querySelector('[data-up-later]')?.addEventListener('click', () => {
        dismissedVersion = last?.version || '1';
        clearInterval(timer);
        timer = 0;
        card?.remove();
        card = null;
        shown = '';
      });
      card.querySelector('[data-up-setup]')?.addEventListener('click', () => {
        if(inRoom())return toast('Дождись завершения разговора','neutral');
        const path = card.querySelector('[data-up-setup]')?.dataset.upSetup || '/download';
        desktop.openUpdateInstaller?.(path)?.catch(err => toast(err.message || 'Не удалось открыть установщик', 'warn'));
      });
    }
  }

  async function install(automatic = false) {
    if (installing) return;
    if (inRoom()) {
      toast('Установить обновление можно после выхода из комнаты', 'neutral');
      return;
    }
    installing = true;
    clearInterval(timer);
    timer = 0;
    try {
      const version = last?.version;
      if (automatic) await refreshPrefs();
      const blocked=()=>inRoom()||saving||(automatic&&!autoInstall)||!supportedReady(last)||
        last.version!==version||dismissedVersion===version;
      if (await installWhenIdle(desktop,last,blocked))return;
    } catch (error) {
      toast(error.message || 'Не удалось установить обновление', 'warn');
    }
    installing = false;
    readySince = Date.now();
    if (last?.status === 'ready') watch();
  }

  function step() {
    const s = last;
    if (!s || s.status !== 'ready' || dismissedVersion === s.version) return;
    const roomActive = Boolean(inRoom());
    const sizeText = s.size ? ` · ${fmtSize(s.size)}` : '';
    const noteText = s.notes ? ` ${esc(s.notes)}` : '';
    if (!autoInstall) {
      paint(
        `<span class="app-update-mark">${icon('spark')}</span><div><b>Доступна VEYNELO ${esc(s.version)}${sizeText}</b><small>${roomActive ? 'Установка возможна после выхода из комнаты.' : 'Обновление проверено (Ed25519 + SHA-256) и готово к установке.'}${noteText}</small><div class="app-update-actions"><button type="button" class="primary" data-up-install ${roomActive ? 'disabled' : ''}>Установить</button><button type="button" class="secondary-button" data-up-later>Позже</button></div></div>`,
        'manual' + s.version + roomActive,
        'ready'
      );
      return;
    }
    const act = readyAction({inRoom: roomActive, waitedMs: Date.now() - readySince, grace});
    if (act === 'wait') {
      readySince = Date.now();
      return paint(
        `<span class="app-update-mark">${icon('spark')}</span><div><b>VEYNELO ${esc(s.version)} готова${sizeText}</b><small>Поставится сразу после выхода из комнаты — разговор не прервётся.${noteText}</small></div>`,
        'wait' + s.version,
        'ready'
      );
    }
    paint(
      `<span class="app-update-mark">${icon('spark')}</span><div><b>VEYNELO ${esc(s.version)} готова${sizeText}</b><small>${esc(s.notes || 'Целостность проверена.')} Перезапуск через несколько секунд.</small><div class="app-update-actions"><button type="button" class="primary" data-up-install>Установить сейчас</button><button type="button" class="secondary-button" data-up-later>Позже</button></div></div>`,
      'go' + s.version,
      'ready'
    );
    if (act === 'install') install(true);
  }

  const watch = () => { if (!timer) timer = setInterval(step, 1000); };

  function render(s) {
    if (s?.status==='ready' && !supportedReady(s))
      s={status:'error',error:'Получена неподдерживаемая версия обновления.'};
    if (last?.version !== s?.version || last?.status !== 'ready') readySince = 0;
    last = s;
    if (s?.status === 'needs-setup' && /^17\.\d+\.\d+$/.test(s.version)) {
      clearInterval(timer);
      timer = 0;
      const installerUrl = esc(installerPath(s.installerUrl,s.version));
      const act = desktop.openUpdateInstaller
        ? `<button type="button" class="primary" data-up-setup="${installerUrl}">Открыть установщик</button>`
        : `<a href="${installerUrl}" download>Скачать установщик</a>`;
      return paint(
        `<span class="app-update-mark">${icon('refresh')}</span><div><b>Доступна VEYNELO ${esc(s.version)}</b><small>Установщик добавит ключ автообновлений и сохранит ваш профиль.</small><div class="app-update-actions">${act}</div></div>`,
        'setup' + s.version,
        'ready'
      );
    }
    if (s?.status === 'error') {
      clearInterval(timer);
      timer = 0;
      return paint(
        `<span class="app-update-mark">${icon('refresh')}</span><div><b>Не удалось обновить VEYNELO</b><small>${esc(String(s.error || 'Сервер сейчас недоступен').slice(0, 160))}</small><div class="app-update-actions"><button type="button" class="secondary-button" data-up-retry>Повторить</button></div></div>`,
        'error' + s.error,
        'error'
      );
    }
    if (s?.status === 'verifying') {
      return paint(
        `<span class="app-update-mark">${icon('shield')}</span><div><b>Проверяем VEYNELO ${esc(s.version)}</b><small>Сверка цифровой подписи Ed25519 и контрольной суммы SHA-256…</small></div>`,
        'verify' + s.version,
        'downloading'
      );
    }
    if(s?.status==='installing') {
      clearInterval(timer);timer=0;
      return paint(`<span class="app-update-mark">${icon('download')}</span><div><b>Устанавливаем VEYNELO ${esc(s.version)}</b><small>Приложение перезапустится автоматически</small></div>`,'install'+s.version,'installing');
    }
    if (!s || (s.status !== 'downloading' && s.status !== 'ready')) {
      clearInterval(timer);
      timer = 0;
      card?.remove();
      card = null;
      shown = '';
      return;
    }
    if (s.status === 'downloading') {
      const pct = percent(s.progress);
      const sz = s.size ? ` · ${fmtSize(s.downloaded || 0)} / ${fmtSize(s.size)}` : '';
      const bar=card?.querySelector('.app-update-bar');
      if(bar && card.dataset.state==='downloading' && card.dataset.version===String(s.version)){
        bar.firstElementChild.style.width=pct+'%';
        bar.setAttribute('aria-valuenow',String(pct));
        const status=card.querySelector('small'),text=`${pct}%${sz} · можно продолжать разговор`;
        if(status.textContent!==text)status.textContent=text;
        return;
      }
      paint(
        `<span class="app-update-mark">${icon('refresh')}</span><div><b>Скачиваем VEYNELO ${esc(s.version)}</b><small>${pct}%${sz} · можно продолжать разговор</small><i class="app-update-bar" role="progressbar" aria-label="Загрузка обновления" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><em style="width:${pct}%"></em></i></div>`,
        'dl' + s.version + pct,
        'downloading'
      );
      if(card)card.dataset.version=String(s.version);
      return;
    }
    if (!readySince) readySince = Date.now();
    refreshPrefs();
    step();
    watch();
  }

  const unsubscribe=desktop.onUpdateState(render);
  function check() {
    refreshPrefs();
    desktop.getUpdateState?.().then(render).catch(() => {});
    desktop.getUpdateNote?.().then(note => { if (note) toast(note, 'warn'); }).catch(() => {});
  }
  desktop.onUpdateNote?.(note => toast(note, 'warn'));
  check();
  const watchTimer=setInterval(check,15*60*1000);
  return {render,dispose(){
    clearInterval(timer);clearInterval(watchTimer);card?.remove();
    if(typeof unsubscribe==='function')unsubscribe();
    preferenceChange.delete(desktop);
  }};
}

export function mountUpdateSettingsPanel(host, {
  desktop = globalThis.voxoraDesktop,
  clientVersion = globalThis.veyneloNative?.version || '',
  inRoom = () => false,
  toast = () => {},
} = {}) {
  if (!host) return () => {};
  if (!desktop?.getUpdateDiagnostics && !desktop?.getUpdateState) {
    host.hidden = true;
    return () => {};
  }

  let diag = null;
  let settings = {autoCheckUpdates: true, autoInstallUpdates: true};
  let busy = false, saving = false, revision = 0;
  let disposed = false;

  const badgeText = s => {
    switch (s?.status) {
      case 'checking': return ['Проверяю…', 'neutral'];
      case 'downloading': return [`Загрузка ${percent(s.progress)}%`, 'neutral'];
      case 'verifying': return ['Проверка подписи…', 'neutral'];
      case 'ready': return [`Готова v${s.version}`, 'ok'];
      case 'installing': return ['Установка…', 'neutral'];
      case 'needs-setup': return [`Требуется ключ (v${s.version})`, 'warn'];
      case 'up-to-date': return ['Актуальна', 'ok'];
      case 'error': return [s.errorCode ? `Ошибка (${s.errorCode})` : 'Ошибка', 'bad'];
      default: return ['Ожидание', 'neutral'];
    }
  };

  function draw() {
    if (disposed || !host.isConnected) return;
    const s = diag?.state || {};
    const current = diag?.currentVersion || globalThis.veyneloNative?.version || clientVersion || '—';
    const [badge, tone] = badgeText(s);
    const pct = percent(s.progress);
    const history = Array.isArray(diag?.history) ? diag.history : [];
    const roomActive = Boolean(inRoom());
    const report = updateReport(diag);
    const infoLine = s.status === 'ready'
      ? `Версия ${esc(s.version)}${s.size ? ` (${fmtSize(s.size)})` : ''} проверена (Ed25519 + SHA-256). ${roomActive ? 'Для установки выйди из комнаты.' : 'Готова к установке и перезапуску.'}`
      : s.status === 'downloading'
        ? `Загрузка VEYNELO ${esc(s.version)}: ${pct}% (${fmtSize(s.downloaded || 0)} / ${fmtSize(s.size)})`
        : s.status === 'verifying'
          ? `Проверяем Ed25519-подпись и SHA-256 для VEYNELO ${esc(s.version)}…`
          : s.status === 'error'
            ? esc(s.error || 'Не удалось проверить обновление.')
            : s.status === 'needs-setup'
              ? `Доступна VEYNELO ${esc(s.version)}, но в папке отсутствует ключ подписи (update-public-key.txt). Откройте установщик с сервера.`
              : s.status === 'up-to-date'
                ? `Установлена актуальная версия VEYNELO ${esc(current)}.`
                : 'Проверка доступных обновлений с подключённого сервера HTTPS.';

    host.innerHTML = `
      <div class="vx-updater-box">
        <div class="vx-updater-head">
          <div>
            <b>Автообновление Windows-клиента</b>
            <small>Текущая версия: ${esc(current)}${manifestHost(diag?.manifestUrl)}</small>
          </div>
          <span class="mini-status ${tone === 'ok' ? 'ok' : tone === 'bad' ? 'bad' : ''}">${esc(badge)}</span>
        </div>
        <p class="vx-updater-status">${infoLine}</p>
        ${s.notes ? `<p class="vx-updater-notes"><b>Что нового:</b> ${esc(s.notes)}</p>` : ''}
        ${s.status === 'downloading' ? `<div class="vx-updater-progress"><i style="width:${pct}%"></i></div>` : ''}
        <div class="vx-updater-actions">
          <button type="button" class="primary" data-vx-check ${busy || ['checking','downloading','verifying','installing'].includes(s.status) ? 'disabled' : ''}>Проверить обновления</button>
          ${s.status === 'ready' ? `<button type="button" class="secondary-button" data-vx-install ${roomActive ? 'disabled title="Доступно после выхода из комнаты"' : ''}>Установить и перезапустить</button>` : ''}
          ${s.status === 'error' ? `<button type="button" class="secondary-button" data-vx-retry>Повторить</button>` : ''}
          ${s.status === 'needs-setup' ? `<button type="button" class="secondary-button" data-vx-setup="${esc(installerPath(s.installerUrl,s.version))}">Открыть установщик</button>` : ''}
        </div>
        <details class="about-licenses vx-updater-history">
          <summary>Отчёт об обновлении</summary>
          <small>Здесь только версии, состояние проверки, коды ошибок и время. Отчёт остаётся на компьютере.</small>
          <pre>${esc(report)}</pre>
          <button type="button" class="secondary-button" data-vx-copy-log>Скопировать отчёт</button>
        </details>
        <label class="toggle-row">
          <div><b>Проверять обновления автоматически</b><span>Фоновая проверка каждые 15 минут через HTTPS с проверкой Ed25519</span></div>
          <input type="checkbox" data-vx-pref="autoCheckUpdates" ${settings.autoCheckUpdates !== false ? 'checked' : ''}><i></i>
        </label>
        <label class="toggle-row">
          <div><b>Устанавливать автоматически после разговора</b><span>Если выключить, VEYNELO спросит разрешение перед перезапуском</span></div>
          <input type="checkbox" data-vx-pref="autoInstallUpdates" ${settings.autoInstallUpdates !== false ? 'checked' : ''}><i></i>
        </label>
        ${history.length ? `<details class="about-licenses vx-updater-history"><summary>История обновлений (${history.length})</summary><ul>${history.slice(0, 8).map(item => `<li><b>${esc(item.status === 'installed' ? 'Установлено' : 'Сбой')} → ${esc(item.toVersion || '—')}</b> <small>${esc(fmtTime(item.ts))}</small>${reportErrors.has(item.errorCode) ? ` — ${esc(item.errorCode)}` : ''}</li>`).join('')}</ul></details>` : ''}
      </div>`;

    host.querySelector('[data-vx-check]')?.addEventListener('click', runCheck);
    host.querySelector('[data-vx-retry]')?.addEventListener('click', runCheck);
    host.querySelector('[data-vx-install]')?.addEventListener('click', async () => {
      if(inRoom()||disposed||diag?.state?.status!=='ready'){
        toast('Установить обновление можно после выхода из комнаты','neutral');return;
      }
      if(busy)return;
      busy=true;
      try {
        const target=diag.state.version;
        if(!await installWhenIdle(desktop,diag.state,()=>inRoom()||disposed||!supportedReady(diag?.state)||diag.state.version!==target)){
          if(!disposed)toast(inRoom()?'Обновление подождёт завершения разговора':'Не удалось запустить установку','warn');
        }
      } catch(err){toast(err.message||'Не удалось запустить установку','warn');}
      finally {busy=false;}
    });
    host.querySelector('[data-vx-setup]')?.addEventListener('click', e => {
      if(inRoom())return toast('Дождись завершения разговора','neutral');
      desktop.openUpdateInstaller?.(e.currentTarget.dataset.vxSetup || '/download')?.catch(err => toast(err.message, 'warn'));
    });
    host.querySelector('[data-vx-copy-log]')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(report);
        toast('Отчёт скопирован', 'good');
      } catch {
        toast('Скопируй выделенный текст отчёта вручную', 'warn');
      }
    });
    host.querySelectorAll('[data-vx-pref]').forEach(el => el.addEventListener('change', async () => {
      if (saving) return;
      saving = true;
      ++revision;
      const key = el.dataset.vxPref;
      if (key === 'autoInstallUpdates') preferenceChange.get(desktop)?.(null);
      for (const input of host.querySelectorAll('[data-vx-pref]')) input.disabled = true;
      try {
        // Older desktop versions require the whole settings object.
        const current = await desktop.getSettings();
        settings = await desktop.setSettings({...current, [key]: el.checked});
      } catch (err) {
        toast(err.message || 'Не удалось сохранить настройку', 'warn');
      } finally {
        saving = false;
        ++revision;
        if (key === 'autoInstallUpdates') preferenceChange.get(desktop)?.(settings);
        draw();
        if (!disposed && host.isConnected) host.querySelector(`[data-vx-pref="${key}"]`)?.focus();
      }
    }));
    if (saving) for (const input of host.querySelectorAll('[data-vx-pref]')) input.disabled = true;
  }

  async function loadDiag() {
    const seq = ++revision;
    try {
      const [d, cfg] = await Promise.all([
        desktop.getUpdateDiagnostics?.() ?? desktop.getUpdateState?.().then(state => ({state})),
        desktop.getSettings?.(),
      ]);
      if (seq !== revision || disposed) return;
      if (d) diag = d;
      if (cfg && !saving) settings = {...settings, ...cfg};
      draw();
    } catch {
      if (seq === revision && !disposed) toast('Не удалось загрузить сведения об обновлениях', 'warn');
    }
  }

  async function runCheck() {
    if (busy) return;
    busy = true;
    try {
      const state = await (desktop.checkForUpdates?.() ?? desktop.getUpdateState?.());
      if (state) diag = {...(diag || {}), state};
    } catch (err) {
      toast(err.message || 'Не удалось проверить обновления', 'warn');
    } finally {
      busy = false;
      draw();
    }
  }

  const unsub = desktop.onUpdateState?.(state => {
    diag = {...(diag || {}), state};
    draw();
    if (state?.status && !['checking', 'downloading', 'verifying'].includes(state.status)) loadDiag();
  });
  loadDiag();
  return () => { disposed = true; unsub?.(); };
}
