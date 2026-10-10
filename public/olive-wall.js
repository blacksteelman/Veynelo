// 15.0 «Олива»: the wall behind the menu — near-black with corroded grey blotches and the VEYNELO mark pressed into it.
// Painted once per size; it does not move (what moves is the glow under the title, in v15.css).
const hash = (i, j) => { let n = (i * 374761393 + j * 668265263) | 0; n = (n ^ (n >>> 13)) * 1274126177 | 0; return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
const smooth = t => t * t * (3 - 2 * t);
// Pure, unit-tested: value noise in 0..1, the same for the same point every time.
export function valueNoise(u, v) {
  const i = Math.floor(u), j = Math.floor(v), fu = smooth(u - i), fv = smooth(v - j);
  const p = hash(i, j), q = hash(i + 1, j), r = hash(i, j + 1), s = hash(i + 1, j + 1);
  return p + (q - p) * fu + (r - p) * fv + (p - q - r + s) * fu * fv;
}
export function fbm(u, v, octaves) { let s = 0, a = .5, f = 1, n = 0; for (let k = 0; k < octaves; k++) { s += a * valueNoise(u * f, v * f); n += a; a *= .5; f *= 2.03; } return s / n; }
// Pure, unit-tested: the grey level (4..60) of the wall at a point of the 9 × 5.6 pattern.
export function wallGrey(u, v) {
  const big = fbm(u, v, 6), fine = fbm(u * 6 + 31, v * 6 + 17, 3), mid = fbm(u * 2.2 + 90, v * 2.2 + 40, 4);
  const e = (big - .5) * 3.2 + (fine - .5) * .9, blot = Math.max(0, Math.min(1, (e + .05) / .16)), pit = Math.max(0, Math.min(1, (fine - .62) / .06));
  return Math.max(4, 9 + blot * (20 + mid * 26) - pit * blot * 16 + (fine - .5) * 5);
}
export function paintOliveWall(canvas, {doc = document} = {}) {
  if (canvas.clientWidth < 50 || canvas.clientHeight < 50) return false;   // not laid out yet: painting now would give a small picture stretched over the window
  const W = Math.max(320, Math.round(canvas.clientWidth || 1440)), H = Math.max(240, Math.round(canvas.clientHeight || 900));
  if (canvas.dataset.wall === W + 'x' + H) return false;
  canvas.dataset.wall = W + 'x' + H; canvas.width = W; canvas.height = H;
  const x = canvas.getContext('2d'), w = Math.round(W / 2), h = Math.round(H / 2), low = doc.createElement('canvas'); low.width = w; low.height = h;
  const lx = low.getContext('2d'), id = lx.createImageData(w, h), d = id.data, ku = 9 / 720 * (1440 / W) * 1, kv = 5.6 / 450 * (900 / H);
  for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) { const g = wallGrey(xx * ku * (W / 1440) * 1, yy * kv * (H / 900)), k = (yy * w + xx) * 4; d[k] = g; d[k + 1] = g; d[k + 2] = g * .98; d[k + 3] = 255; }
  lx.putImageData(id, 0, 0); x.imageSmoothingQuality = 'high'; x.drawImage(low, 0, 0, W, H);
  // the mark: a ring and six bars, darker than the wall and eaten by round pits
  const mk = doc.createElement('canvas'); mk.width = W; mk.height = H; const q = mk.getContext('2d'), cx = W * .58, cy = H * .37, R = Math.min(W, H) * .2, s = R / 178;
  q.strokeStyle = 'rgba(0,0,0,.8)'; q.lineWidth = 30 * s; q.beginPath(); q.arc(cx, cy, R, 0, 7); q.stroke(); q.fillStyle = 'rgba(0,0,0,.8)';
  [70, 128, 186, 186, 128, 70].forEach((hh, i) => { q.beginPath(); q.roundRect(cx - 110 * s + i * 40 * s, cy - 90 * s, 22 * s, hh * s, 11 * s); q.fill(); });
  q.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 260; i++) { const a = hash(i, 7) * 6.283, rr = hash(i, 9) * 230 * s, r = (3 + hash(i, 11) * hash(i, 13) * 26) * s; q.fillStyle = `rgba(0,0,0,${.3 + hash(i, 15) * .7})`; q.beginPath(); q.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, r, 0, 7); q.fill(); }
  x.drawImage(mk, 0, 0);
  const gd = x.getImageData(0, 0, W, H), p = gd.data; for (let i = 0; i < p.length; i += 4) { const n = (hash(i, 3) - .5) * 9; p[i] += n; p[i + 1] += n; p[i + 2] += n; } x.putImageData(gd, 0, 0);
  const vg = x.createRadialGradient(W * .58, H * .42, Math.min(W, H) * .3, W * .58, H * .42, Math.max(W, H) * .7); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.72)'); x.fillStyle = vg; x.fillRect(0, 0, W, H);
  return true;
}
