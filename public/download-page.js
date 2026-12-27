import {verifiedInstaller} from './open-in-app.js';

function releaseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : '';
}

export async function installerInfo(origin, fetchImpl = fetch) {
  const installer = await verifiedInstaller(origin, fetchImpl);
  if (!installer) return null;
  const {links, manifest} = installer;
  const digest = Array.from(atob(manifest.sha512), byte => byte.charCodeAt(0).toString(16).padStart(2, '0')).join('');
  return {
    ...links, digest, size: manifest.size, filename: manifest.file, releaseDate: releaseDate(manifest.releaseDate),
    notes: typeof manifest.notes === 'string' ? manifest.notes.trim().slice(0, 1200) : '',
  };
}

function mount() {
  const node = id => document.getElementById(id);
  async function renderDownload() {
    node('download-status').textContent = 'Проверяем наличие установщика…';
    let info;
    try { info = await installerInfo(location.origin); } catch {}
    if (!info) {
      node('download-status').textContent = 'Установщик сейчас недоступен. Подключиться можно в браузере.';
      return;
    }
    const link = node('installer-link');
    link.href = info.download;
    link.textContent = `Скачать ${info.version} для Windows x64`;
    link.hidden = false;
    const [divisor, unit] = info.size >= 1024 ** 2 ? [1024 ** 2, 'МБ'] : info.size >= 1024 ? [1024, 'КБ'] : [1, 'Б'];
    const size = new Intl.NumberFormat('ru', {maximumFractionDigits: 1}).format(info.size / divisor);
    node('download-status').textContent = `Windows x64 · ${info.version} · ${size} ${unit}`;
    node('release-summary').textContent = `Опубликованная версия ${info.version}`;
    if (info.releaseDate) {
      const date = node('release-date');
      date.dateTime = info.releaseDate;
      date.textContent = new Intl.DateTimeFormat('ru', {dateStyle: 'long', timeZone: 'UTC'})
        .format(new Date(info.releaseDate));
      date.parentElement.hidden = false;
    }
    node('release-notes').textContent = info.notes;
    node('release-notes').hidden = !info.notes;
    node('release-digest').textContent = info.digest;
    node('hash-command').textContent = `Get-FileHash -Algorithm SHA512 ".\\${info.filename}"`;
    node('release').hidden = false;
  }

  const refresh = node('refresh-status');
  async function renderStatus() {
    refresh.disabled = true;
    const service = node('service-api'), relay = node('service-relay');
    service.textContent = 'Проверяем…';
    relay.textContent = 'Проверяем…';
    try {
      const response = await fetch('/api/public-status', {cache: 'no-store', signal: AbortSignal.timeout(5000)});
      const status = await response.json();
      if (response.status === 503 && status.api === 'stopping') service.textContent = 'Сервер останавливается';
      else if (response.ok && status.api === 'ready') service.textContent = 'Сервер отвечает';
      else throw new Error('Status unavailable');
      relay.textContent = typeof status.relayConfigured !== 'boolean'
        ? 'Нет данных' : status.relayConfigured ? 'Настроен' : 'Не настроен';
    } catch {
      service.textContent = 'Статус недоступен';
      relay.textContent = 'Нет данных';
    } finally {
      refresh.disabled = false;
    }
  }
  refresh.hidden = false;
  refresh.addEventListener('click', renderStatus);
  renderDownload();
  renderStatus();
}

if (typeof document !== 'undefined') mount();
