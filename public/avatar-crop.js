// Avatar editor: crop (zoom + move) and rotate a still picture before it becomes the avatar. Animated GIF and animated
// WebP are not edited — they are kept as they are so the animation survives.
export const CROP_OUT = 512, CROP_MAX_ZOOM = 4;

// Pure, unit-tested. bytes: Uint8Array with the beginning of the file (GIF needs the whole file to count frames).
export function animatedKind(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  const tag = (at, s) => { for (let i = 0; i < s.length; i++) if (b[at + i] !== s.charCodeAt(i)) return false; return true; };
  if (tag(0, 'RIFF') && tag(8, 'WEBP')) {
    if (tag(12, 'VP8X')) return b[20] & 0x02 ? 'webp' : '';
    for (let i = 12; i + 4 <= Math.min(b.length, 4096); i++) if (tag(i, 'ANIM')) return 'webp';
    return '';
  }
  if (tag(0, 'GIF8')) {
    // Walk the blocks and count image descriptors: two or more frames = animated.
    let at = 13; if (b[10] & 0x80) at += 3 * (1 << ((b[10] & 7) + 1));
    let frames = 0;
    while (at < b.length) {
      const kind = b[at];
      if (kind === 0x3B) break;
      if (kind === 0x21) { at += 2; while (at < b.length && b[at]) at += b[at] + 1; at++; continue; }
      if (kind === 0x2C) {
        if (++frames > 1) return 'gif';
        const flags = b[at + 9]; at += 10; if (flags & 0x80) at += 3 * (1 << ((flags & 7) + 1));
        at++; while (at < b.length && b[at]) at += b[at] + 1; at++; continue;
      }
      break;
    }
    return '';
  }
  return '';
}

// Pure, unit-tested. How to draw the picture into a square of `size`: the picture is rotated by rot (0/90/180/270),
// scaled so that its shorter side covers the square times zoom, and moved by dx, dy (−1…1 of the free travel).
export function cropTransform({w, h, rot = 0, zoom = 1, dx = 0, dy = 0, size = CROP_OUT}) {
  const turns = ((Math.round(rot / 90) % 4) + 4) % 4, swap = turns % 2 === 1;
  const rw = swap ? h : w, rh = swap ? w : h;
  const z = Math.max(1, Math.min(CROP_MAX_ZOOM, Number(zoom) || 1));
  const scale = Math.max(size / rw, size / rh) * z;
  const freeX = Math.max(0, (rw * scale - size) / 2), freeY = Math.max(0, (rh * scale - size) / 2);
  const clamp = v => Math.max(-1, Math.min(1, Number(v) || 0));
  return {turns, scale, cx: size / 2 + clamp(dx) * freeX, cy: size / 2 + clamp(dy) * freeY, freeX, freeY, drawW: w * scale, drawH: h * scale};
}
export function drawCrop(ctx, source, state, size = CROP_OUT) {
  const t = cropTransform({...state, size});
  ctx.save(); ctx.fillStyle = '#10131c'; ctx.fillRect(0, 0, size, size);
  ctx.translate(t.cx, t.cy); ctx.rotate(t.turns * Math.PI / 2); ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, -t.drawW / 2, -t.drawH / 2, t.drawW, t.drawH); ctx.restore();
  return t;
}

async function decode(file) {
  if (globalThis.createImageBitmap) { try { const bmp = await createImageBitmap(file); return {source: bmp, w: bmp.width, h: bmp.height, close: () => bmp.close?.()}; } catch {} }
  const url = URL.createObjectURL(file), img = new Image();
  try { await new Promise((ok, bad) => { img.onload = ok; img.onerror = () => bad(Error('Не удалось открыть изображение')); img.src = url; }); } finally { URL.revokeObjectURL(url); }
  return {source: img, w: img.naturalWidth, h: img.naturalHeight, close() {}};
}

// Returns {file, animated}: the edited still picture, the untouched animated one, or null when cancelled.
export async function openAvatarCrop(file) {
  const kind = animatedKind(new Uint8Array(await file.slice(0, file.type === 'image/gif' ? file.size : 4096).arrayBuffer()));
  if (kind || file.type === 'image/gif') return {file, animated: kind};   // a GIF is always kept as it is
  let pic; try { pic = await decode(file); } catch { return {file, animated: ''}; }
  if (!pic.w || !pic.h) { pic.close(); return {file, animated: ''}; }
  return new Promise(resolve => {
    const VIEW = 288, state = {w: pic.w, h: pic.h, rot: 0, zoom: 1, dx: 0, dy: 0};
    const wrap = document.createElement('div'); wrap.className = 'modal-bg conv-dialog-bg avatar-crop-bg';
    wrap.innerHTML = `<section class="modal conv-dialog avatar-crop" role="dialog" aria-modal="true" aria-label="Обрезка фото"><header><h3>Обрезка фото</h3><button type="button" data-close aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></header>
      <div class="conv-dialog-body"><p class="conv-dialog-note">Двигай фото мышью или стрелками, колёсико и ползунок — приближение. В круге то, что увидят остальные.</p>
      <div class="avatar-crop-stage" tabindex="0" aria-label="Положение фото: стрелки двигают, плюс и минус приближают"><canvas width="${VIEW * 2}" height="${VIEW * 2}"></canvas><i aria-hidden="true"></i></div>
      <label class="avatar-crop-zoom"><span>Приближение</span><input type="range" min="1" max="${CROP_MAX_ZOOM}" step="0.01" value="1" data-crop-zoom><output>100%</output></label>
      <div class="avatar-crop-tools"><button type="button" class="secondary-button" data-crop-rot="-90" title="Повернуть влево">⟲ Влево</button><button type="button" class="secondary-button" data-crop-rot="90" title="Повернуть вправо">Вправо ⟳</button><button type="button" class="secondary-button" data-crop-reset>Сбросить</button></div>
      <div class="conv-dialog-actions"><button type="button" class="primary" data-crop-done>Готово</button><button type="button" class="secondary-button" data-crop-cancel>Отмена</button></div></div></section>`.replace('⟲ Влево', '<svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,4v4h4M3.6,8a5,5,0,1,1,1.5,3.6></path></svg><span>Влево</span>').replace('Вправо ⟳', '<span>Вправо</span><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M13,4v4h-4M12.4,8a5,5,0,1,0,-1.5,3.6></path></svg>');
    const canvas = wrap.querySelector('canvas'), ctx = canvas.getContext('2d'), stage = wrap.querySelector('.avatar-crop-stage'), zoom = wrap.querySelector('[data-crop-zoom]'), out = wrap.querySelector('output');
    const paint = () => { drawCrop(ctx, pic.source, state, VIEW * 2); zoom.value = String(state.zoom); out.textContent = Math.round(state.zoom * 100) + '%'; wrap.dataset.rot = String(state.rot); };
    const previous = document.activeElement; let done = false;
    const finish = value => { if (done) return; done = true; wrap.remove(); document.removeEventListener('keydown', onKey, true); pic.close(); previous?.focus?.(); resolve(value); };
    const move = (px, py) => { const t = cropTransform({...state, size: VIEW}); if (t.freeX) state.dx = Math.max(-1, Math.min(1, state.dx + px / t.freeX)); if (t.freeY) state.dy = Math.max(-1, Math.min(1, state.dy + py / t.freeY)); paint(); };
    const setZoom = z => { state.zoom = Math.max(1, Math.min(CROP_MAX_ZOOM, z)); if (state.zoom === 1) { const t = cropTransform({...state, size: VIEW}); if (!t.freeX) state.dx = 0; if (!t.freeY) state.dy = 0; } paint(); };
    let drag = null;
    stage.addEventListener('pointerdown', e => { drag = {x: e.clientX, y: e.clientY}; stage.setPointerCapture?.(e.pointerId); stage.classList.add('is-dragging'); });
    stage.addEventListener('pointermove', e => { if (!drag) return; move(e.clientX - drag.x, e.clientY - drag.y); drag = {x: e.clientX, y: e.clientY}; });
    const drop = () => { drag = null; stage.classList.remove('is-dragging'); };
    stage.addEventListener('pointerup', drop); stage.addEventListener('pointercancel', drop);
    stage.addEventListener('wheel', e => { e.preventDefault(); setZoom(state.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08)); }, {passive: false});
    stage.addEventListener('keydown', e => {
      const step = e.shiftKey ? 24 : 8, k = e.key;
      if (k === 'ArrowLeft') move(step, 0); else if (k === 'ArrowRight') move(-step, 0); else if (k === 'ArrowUp') move(0, step); else if (k === 'ArrowDown') move(0, -step);
      else if (k === '+' || k === '=') setZoom(state.zoom * 1.1); else if (k === '-') setZoom(state.zoom / 1.1); else return;
      e.preventDefault();
    });
    zoom.addEventListener('input', () => setZoom(Number(zoom.value)));
    wrap.querySelectorAll('[data-crop-rot]').forEach(b => b.onclick = () => { state.rot = (state.rot + Number(b.dataset.cropRot) + 360) % 360; state.dx = 0; state.dy = 0; paint(); });
    wrap.querySelector('[data-crop-reset]').onclick = () => { Object.assign(state, {rot: 0, zoom: 1, dx: 0, dy: 0}); paint(); };
    wrap.querySelector('[data-crop-cancel]').onclick = wrap.querySelector('[data-close]').onclick = () => finish(null);
    wrap.querySelector('[data-crop-done]').onclick = () => {
      const result = document.createElement('canvas'); result.width = result.height = CROP_OUT; drawCrop(result.getContext('2d', {alpha: false}), pic.source, state, CROP_OUT);
      result.toBlob(blob => { if (!blob) return finish(null); finish({file: new File([blob], String(file.name || 'avatar').replace(/\.\w+$/, '') + '.webp', {type: blob.type || 'image/webp'}), animated: '', state: {...state}}); }, 'image/webp', .92);
    };
    const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(null); } };
    document.addEventListener('keydown', onKey, true);
    document.body.append(wrap); paint(); stage.focus();
  });
}
export const cropNote = kind => kind === 'gif' ? 'GIF сохранён с анимацией (обрезка для анимации не применяется).' : kind === 'webp' ? 'Анимированный WebP сохранён с анимацией (обрезка не применяется).' : '';
