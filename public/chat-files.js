// Files in chat (room, channels, direct messages): upload with progress and cancel, the markup of attachments
// (pictures as a grid, video and audio played in place, everything else as a download card), a viewer with paging,
// and link preview cards. The server side is server.mjs handleExtras.
const escHtml = v => String(v ?? '').replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));
export const formatSize = bytes => { const n = Number(bytes) || 0; return n < 1024 ? `${n} Б` : n < 1048576 ? `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} КБ` : n < 1073741824 ? `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0)} МБ` : `${(n / 1073741824).toFixed(1)} ГБ`; };
const isImage = f => /^image\/(png|jpeg|webp|gif)$/.test(f.type), isVideo = f => /^video\/(mp4|webm)$/.test(f.type), isAudio = f => /^audio\/(mpeg|ogg|wav|mp4)$/.test(f.type);
// 17 sends /file, older servers can use a single encoded filename.
// Reject path traversal, mixed origins, query parameters and a mismatched file ID.
const filePath = /^\/api\/files\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\/([^/\\?#]+)$/i;
export function safeUrl(file) {
  const url = String(file?.url || '');
  const record = filePath.exec(url);
  if (!record || (file.id && record[1] !== file.id)) return '';
  try {
    const name = decodeURIComponent(record[2]);
    if (/^\.{1,2}$|[\/\\\u0000-\u001f\u007f]|%(?:2f|5c|2e)/i.test(name)) return '';
  } catch { return ''; }
  return url;
}
export function safeImageUrl(value) {
  const url = String(value || '');
  return /^\/api\/(?:channels\/file|chat\/image)\/[0-9a-f-]{36}\.(?:png|jpe?g|webp|gif)$/i.test(url) ? url : safeUrl({url});
}

let limits = null;
export async function fileLimits() {
  if (!limits) { try { limits = await (await fetch('/api/files/limits', {cache: 'no-store', signal: AbortSignal.timeout(8000)})).json(); } catch { limits = {maxBytes: 50 * 1048576, perMessage: 10, linkPreview: true}; } }
  return limits;
}
// Width and height of a picture before upload (so the grid does not jump while it loads).
async function imageSize(file) {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return '';
  try { const bitmap = await createImageBitmap(file); const size = `${bitmap.width}x${bitmap.height}`; bitmap.close?.(); return size; } catch { return ''; }
}
// One upload. Returns {promise, cancel}; onProgress gets 0..1.
export function uploadFile(file, {key, pictureOnly=false, onProgress = () => {}} = {}) {
  const xhr = new XMLHttpRequest();
  const cancellation = Object.assign(new Error('Загрузка отменена'), {cancelled: true});
  let cancelled = false;
  const promise = (async () => {
    const lim = await fileLimits();
    if (cancelled) throw cancellation;
    if (file.size > lim.maxBytes) throw new Error(`«${file.name}» больше ${formatSize(lim.maxBytes)} — сервер такие файлы не принимает`);
    if (!file.size) throw new Error(`«${file.name}» пустой`);
    const size = await imageSize(file);
    if (cancelled) throw cancellation;
    if (pictureOnly && !size) throw new Error('Выбери изображение в формате PNG, JPEG, WebP или GIF');
    return new Promise((resolve, reject) => {
      xhr.open('POST', '/api/files/upload');
      xhr.setRequestHeader('X-Voxora-Key', key);
      xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name || 'файл'));
      xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
      if (size) xhr.setRequestHeader('X-Image-Size', size);
      let timer;
      function waitForProgress() {
        clearTimeout(timer);
        timer = setTimeout(() => {
          reject(new Error('Загрузка остановилась — проверь соединение'));
          xhr.abort();
        }, 30_000);
      }
      xhr.onloadend = () => clearTimeout(timer);
      xhr.upload.onprogress = event => {
        waitForProgress();
        if (event.lengthComputable) onProgress(event.loaded / event.total);
      };
      xhr.onload = () => {
        let data = {};
        try { data = JSON.parse(xhr.responseText); } catch {}
        if (xhr.status === 200 && data.file?.id && safeUrl(data.file)) {
          onProgress(1);
          resolve(data.file);
        } else {
          reject(new Error(data.error || 'Файл не загрузился'));
        }
      };
      xhr.onerror = () => reject(new Error('Файл не загрузился — проверь соединение'));
      xhr.onabort = () => reject(cancellation);
      xhr.send(file);
      waitForProgress();
    });
  })();
  return {promise, cancel: () => { cancelled = true; xhr.abort(); }};
}

// A tray of files being attached to the next message.
export function createAttachTray(firstHost, {key, toast = () => {}, onChange = () => {}, retainFailed = false} = {}) {
  let host = firstHost;
  let revision = 0;
  const items = [];
  function paint() {
    host.hidden = !items.length;
    host.innerHTML = items.map((it, i) => {
      const loading = it.state === 'loading';
      const failed = it.state === 'failed';
      const progress = Math.round(it.progress * 100) + '%';
      return `<div class="attach-chip is-${it.state}" data-attach-item="${i}">
        <span class="attach-chip-name" title="${escHtml(it.name)}">${escHtml(it.name)}</span>
        <small>${loading ? progress : failed ? 'Ошибка' : formatSize(it.file.size)}</small>
        ${failed ? `<button type="button" data-attach-retry="${i}" title="${escHtml(it.error)}" aria-label="Повторить загрузку ${escHtml(it.name)}">Повторить</button>` : ''}
        <button type="button" data-attach-remove="${i}" aria-label="${loading ? 'Отменить загрузку' : 'Убрать файл'}"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button>
        ${loading ? `<i style="width:${progress}"></i>` : ''}</div>`;
    }).join('');
    onChange();
  }
  function start(it) {
    it.state = 'loading';
    it.progress = 0;
    paint();
    const up = uploadFile(it.file, {key, onProgress: progress => {
      it.progress = progress;
      const chip = host.querySelector(`[data-attach-item="${items.indexOf(it)}"]`);
      const value = Math.round(progress * 100) + '%';
      const bar = chip?.querySelector('i'), label = chip?.querySelector('small');
      if (bar) bar.style.width = value;
      if (label) label.textContent = value;
    }});
    it.cancel = up.cancel;
    up.promise.then(uploaded => {
      if (!items.includes(it)) return;
      it.uploaded = uploaded;
      it.state = 'ready';
      it.cancel = null;
      paint();
    }).catch(error => {
      const index = items.indexOf(it);
      if (index === -1 || error.cancelled) return;
      if (retainFailed) {
        it.state = 'failed';
        it.error = error.message;
        it.cancel = null;
      } else {
        items.splice(index, 1);
      }
      toast(error.message, 'warn');
      paint();
    });
  }
  function click(event) {
    const retry = event.target.closest('[data-attach-retry]');
    if (retry) {
      const it = items[Number(retry.dataset.attachRetry)];
      if (it?.state === 'failed') start(it);
      return;
    }
    const remove = event.target.closest('[data-attach-remove]');
    if (!remove) return;
    const index = Number(remove.dataset.attachRemove);
    const [it] = items.splice(index, 1);
    it?.cancel?.();
    paint();
  }
  host.addEventListener('click', click);
  function mount(next) {
    if (!next || next === host) return;
    host.removeEventListener('click', click);
    host = next;
    host.addEventListener('click', click);
    paint();
  }
  async function add(fileList) {
    const adding = revision;
    const lim = await fileLimits();
    if (adding !== revision) return;
    for (const file of fileList) {
      if (items.length >= lim.perMessage) {
        toast(`В одном сообщении не больше ${lim.perMessage} файлов`, 'warn');
        break;
      }
      const item = {file, name: file.name || 'файл'};
      items.push(item);
      start(item);
    }
  }
  function removeReady(ids) {
    for (let i = items.length - 1; i >= 0; i--) {
      if (ids.includes(items[i].uploaded?.id)) items.splice(i, 1);
    }
    paint();
  }
  function clear() {
    revision++;
    for (const it of items.splice(0)) it.cancel?.();
    paint();
  }
  return {add, mount, clear, removeReady,
    ready: () => items.filter(it => it.state === 'ready').map(it => it.uploaded.id),
    busy: () => items.some(it => it.state === 'loading'),
    failed: () => items.some(it => it.state === 'failed'),
    count: () => items.length};
}

// Attachments of one message.
export function filesMarkup(files, icon = () => '') {
  const list = (Array.isArray(files) ? files : []).filter(f => f && safeUrl(f)); if (!list.length) return '';
  const images = list.filter(isImage), rest = list.filter(f => !isImage(f));
  const grid = images.length ? `<div class="chat-gallery count-${Math.min(images.length, 4)}${images.length > 4 ? ' is-many' : ''}" data-gallery='${escHtml(JSON.stringify(images.map(f => ({url: safeUrl(f), name: f.name}))))}'>${images.slice(0, 4).map((f, i) =>
    `<button type="button" class="chat-gallery-item" data-gallery-open="${i}" style="--ratio:${f.w && f.h ? (f.w / f.h).toFixed(3) : '1.333'}" aria-label="Открыть картинку ${escHtml(f.name)}"><img src="${escHtml(safeUrl(f))}" alt="${escHtml(f.name)}" loading="lazy" decoding="async">${i === 3 && images.length > 4 ? `<span>+${images.length - 4}</span>` : ''}</button>`).join('')}</div>` : '';
  const others = rest.map(f => {
    const url = escHtml(safeUrl(f));
    if (isVideo(f)) return `<div class="chat-file-media"><video src="${url}" controls preload="metadata" playsinline></video><a class="chat-file-name" href="${url}?download=1" download="${escHtml(f.name)}">${escHtml(f.name)} · ${formatSize(f.size)}</a></div>`;
    if (isAudio(f)) return `<div class="chat-file-media is-audio"><audio src="${url}" controls preload="none"></audio><a class="chat-file-name" href="${url}?download=1" download="${escHtml(f.name)}">${escHtml(f.name)} · ${formatSize(f.size)}</a></div>`;
    return `<a class="chat-file" href="${url}?download=1" download="${escHtml(f.name)}" title="Скачать"><span class="chat-file-icon">${icon('file') || '📎'}</span><span class="chat-file-text"><b>${escHtml(f.name)}</b><small>${formatSize(f.size)}</small></span><span class="chat-file-get">${icon('download') || '↓'}</span></a>`;
  }).join('');
  return `<div class="chat-files">${grid}${others}</div>`;
}
// Viewer with paging for the pictures of one message. Bind once on a container.
export function bindGallery(root) {
  root.addEventListener('click', e => {
    const item = e.target.closest('[data-gallery-open]'); if (!item) return;
    let images = []; try { images = JSON.parse(item.closest('[data-gallery]').dataset.gallery); } catch {}
    if (images.length) openGallery(images, Number(item.dataset.galleryOpen) || 0);
  });
}
export function openGallery(images, start = 0) {
  images = (images || []).filter(safeUrl);
  if (!images.length) return;
  document.querySelector('.chat-lightbox')?.remove();
  const box = document.createElement('div'); box.className = 'chat-lightbox'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Просмотр картинок'); box.tabIndex = -1;
  let at = Math.max(0, Math.min(images.length - 1, start));
  box.innerHTML = `<button type="button" class="lightbox-close" data-lb-close aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button><button type="button" class="lightbox-nav prev" data-lb-step="-1" aria-label="Предыдущая"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M10,3L5,8l5,5></path></svg></button><figure><img alt=""><figcaption></figcaption></figure><button type="button" class="lightbox-nav next" data-lb-step="1" aria-label="Следующая"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M6,3l5,5l-5,5></path></svg></button>`;
  const img = box.querySelector('img'), cap = box.querySelector('figcaption'), previous = document.activeElement;
  const show = () => { const it = images[at]; img.src = it.url; img.alt = it.name || ''; cap.innerHTML = `${escHtml(it.name || '')}${images.length > 1 ? ` · ${at + 1} из ${images.length}` : ''} · <a href="${escHtml(it.url)}?download=1" download="${escHtml(it.name || '')}">Скачать</a>`; box.querySelectorAll('.lightbox-nav').forEach(b => { b.hidden = images.length < 2; }); };
  const close = () => { box.remove(); document.removeEventListener('keydown', onKey, true); previous?.focus?.(); };
  const step = d => { at = (at + d + images.length) % images.length; show(); };
  const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } else if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'ArrowRight') step(1); };
  box.addEventListener('click', e => { if (e.target.closest('[data-lb-close]') || e.target === box || e.target.tagName === 'FIGURE') close(); const s = e.target.closest('[data-lb-step]'); if (s) step(Number(s.dataset.lbStep)); });
  document.addEventListener('keydown', onKey, true); document.body.append(box); show(); box.focus();
  return {close};
}

// ---- link previews ----
const URL_RE = /\bhttps?:\/\/[^\s<>"']+/gi, previews = new Map();
export function firstPreviewLink(text) {
  for (const raw of String(text || '').match(URL_RE) || []) {
    const url = raw.replace(/[.,!?;:…»)\]]+$/u, '');
    if (/(^https?:\/\/)(www\.)?(youtube\.com|youtu\.be)\//i.test(url)) continue;   // YouTube has its own card
    try { const u = new URL(url); if (u.origin === location.origin || u.username || u.password || u.href.length > 2048 ||
      /^(?:localhost|.*\.localhost|.*\.local|\[[^\]]+\]|\d+(?:\.\d+){3})$/i.test(u.hostname)) continue; } catch { continue; }
    return url;
  }
  return '';
}
export const previewSlot = text => { const url = firstPreviewLink(text); return url ? `<div class="chat-preview" data-preview-url="${escHtml(url)}" hidden></div>` : ''; };
function previewCard(p) {
  const image = /^\/api\/preview\/image\/[0-9a-f]{32}$/.test(p.image || '') ? `<img src="${p.image}" alt="" loading="lazy" decoding="async">` : '';
  const href = firstPreviewLink(p?.url || '') || '#';
  return `<a class="chat-preview-card${image ? ' has-image' : ''}" href="${escHtml(href)}" target="_blank" rel="noopener noreferrer">${image}<span><small>${escHtml(p.site || '')}</small><b>${escHtml(p.title)}</b>${p.description ? `<em>${escHtml(p.description)}</em>` : ''}</span></a>`;
}
// Fill every empty preview slot inside root (called after a list is rendered). One request per address, cached.
export async function fillPreviews(root, key) {
  if (limits && limits.linkPreview === false) return;
  for (const slot of root.querySelectorAll('.chat-preview[data-preview-url]:not([data-done])')) {
    slot.dataset.done = '1'; const url = slot.dataset.previewUrl;
    if (!slot.isConnected || !firstPreviewLink(url)) continue;
    if (!previews.has(url) && previews.size >= 128) previews.delete(previews.keys().next().value);
    if (!previews.has(url)) previews.set(url, fetch('/api/preview', {method: 'POST', signal:AbortSignal.timeout(8000), headers: {'Content-Type': 'application/json'}, body: JSON.stringify({memberKey: key, url})}).then(r => r.ok ? r.json() : {preview: null}).then(d => d.preview || null).catch(() => null));
    const p = await previews.get(url);
    if (p && slot.isConnected) { slot.innerHTML = previewCard(p); slot.hidden = false; }
  }
}
