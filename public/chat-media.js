// Pictures in chat: paste (Ctrl+V), drop or pick a file. Big photos are resized on this device
// (max 1600 px, WebP) before upload; small GIFs stay animated. Viewer opens a picture full screen.
const MAX_SIDE = 1600, MAX_BYTES = 4 * 1024 * 1024;

const readAsDataUrl = blob => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(r.error); r.readAsDataURL(blob); });

export async function prepareChatImage(file) {
  if (!file || !/^image\/(png|jpeg|webp|gif)$/.test(file.type)) throw new Error('Можно отправить PNG, JPG, WebP или GIF');
  if (file.size > 25 * 1024 * 1024) throw new Error('Файл больше 25 МБ');
  const bitmap = await createImageBitmap(file);
  try {
    const {width: w, height: h} = bitmap;
    if (file.type === 'image/gif' && file.size <= MAX_BYTES) return {data: await readAsDataUrl(file), w, h};
    const scale = Math.min(1, MAX_SIDE / Math.max(w, h)), cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
    const canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
    canvas.getContext('2d').drawImage(bitmap, 0, 0, cw, ch);
    for (const q of [.86, .74, .6, .45]) {
      const blob = await new Promise(r => canvas.toBlob(r, 'image/webp', q));
      if (blob && blob.size <= MAX_BYTES) return {data: await readAsDataUrl(blob), w: cw, h: ch};
    }
    throw new Error('Картинка слишком большая даже после сжатия');
  } finally { bitmap.close?.(); }
}

export function chatImageMarkup(message, esc) {
  const img = message.image; if (!/^[a-z0-9_-]{8,96}(?:\.(?:png|jpe?g|gif|webp))?$/i.test(img?.id || '')) return '';
  const ratio = Math.max(.3, Math.min(3, img.w / img.h)), w = Math.min(320, Math.round(240 * ratio));
  return `<button type="button" class="chat-image" data-chat-image="${esc(img.id)}" style="--ratio:${ratio.toFixed(3)};width:${w}px" aria-label="Открыть картинку"><img src="/api/chat/image/${encodeURIComponent(img.id)}" alt="" loading="lazy" decoding="async"></button>`;
}

export function openImageViewer(id) {
  document.querySelector('.chat-image-viewer')?.remove();
  const box = document.createElement('div'); box.className = 'chat-image-viewer'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Картинка');
  box.innerHTML = `<img src="/api/chat/image/${encodeURIComponent(id)}" alt=""><button type="button" aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button>`;
  const close = () => { box.classList.add('is-closing'); setTimeout(() => box.remove(), 160); document.removeEventListener('keydown', onKey, true); };
  const onKey = e => { if (e.key === 'Escape') { e.stopImmediatePropagation(); close(); } };
  box.addEventListener('click', e => { if (e.target === box || e.target.closest('button')) close(); });
  document.addEventListener('keydown', onKey, true);
  document.body.append(box);
}
