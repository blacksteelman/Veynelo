// «Олива» world: the look of an old desktop game's main menu, made from scratch (no art, sound or mark of any game).
//  • ONE backdrop under the whole window (canvas.olive-backdrop): a long dark hall seen in depth — ribs and pillars
//    coming slowly towards the viewer, a warm light at the far end with VEYNELO's own ring and «V», a shaft of light
//    with dust in it. Panels of the app are translucent, so the same scene is seen behind the lobby, the room and
//    the windows;
//  • the lobby actions are a vertical menu list with a short explanation next to each line;
//  • a short power-up sequence when the theme is chosen by hand, a "deny" buzz on an error toast and a confirm
//    beep on a good one (synthesized in theme-sounds.js).
// Drawing stops while the window is hidden or out of focus, with animations switched off, with «движение фона»
// switched off and in the economy mode (one still frame).

const TAU = Math.PI * 2;
export const OLIVE_MOTION_KEY = 'voxora-olive-motion';

// Pure, unit-tested: frames per second for the current settings (0 = one still frame).
export function oliveFps({motion = 'on', fx = '', hidden = false, reduced = false, blurred = false, still = false} = {}) {
  if (hidden || blurred || still) return 0;
  if (motion === 'off' || reduced || /eco|low|lite|off/.test(fx)) return 0;
  return /balanced|medium/.test(fx) ? 15 : 30;
}
// Pure, unit-tested: a dust mote at time t (seconds). Deterministic from its seed, so there is no state to keep.
export function ember(seed, t, w, h) {
  const r = n => { const x = Math.sin(seed * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x); };
  const life = 9 + r(1) * 14, age = ((t + r(2) * life) % life) / life;
  const x = (r(3) + Math.sin(t * (.12 + r(4) * .2) + r(5) * TAU) * .035) * w;
  const y = h * (1.05 - age * 1.15);
  const size = .8 + r(6) * 1.9, flicker = .55 + .45 * Math.sin(t * (2 + r(7) * 5) + r(8) * TAU);
  const alpha = Math.max(0, Math.sin(age * Math.PI)) * flicker * (.25 + r(9) * .5);
  return {x, y, size, alpha};
}
// Pure, unit-tested: the ribs of the hall at time t, far to near. depth 0 = at the viewer, 1 = the far end;
// scale is the size on screen (1 = the hall fills the picture), fade is 0 at both ends so ribs never pop.
export const RIBS = 9;
export function ribs(t, speed = .13) {
  const f = ((t * speed) % 1 + 1) % 1, out = [];
  for (let k = RIBS - 1; k >= 0; k--) {
    const d = k + 1 - f, z = .32 + d * .5;
    out.push({depth: d / RIBS, scale: 1 / z, fade: Math.min(1, (RIBS - d) / 2.5, d / .7)});
  }
  return out;
}

const PAL = {
  dark: {top: '#090705', mid: '#1c1209', low: '#050403', glow: '#ff9a2e', line: '#f0a040', slab: [7, 6, 5], fog: [34, 21, 10], rim: '#ffb050', dust: '#ffc878', dust2: '#ffe6b0', veil: '0,0,0'},
  light: {top: '#cfc5a2', mid: '#efe3bb', low: '#b3a67f', glow: '#fff8d8', line: '#5b4a1c', slab: [128, 117, 86], fog: [226, 214, 176], rim: '#fffbe6', dust: '#6b5622', dust2: '#8a7434', veil: '226,216,182'},
};
const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${Math.max(0, Math.min(1, a)).toFixed(3)})`;

export const OLIVE_SCENES = ['menu', 'hall', 'skyline', 'haze'];   // «Стена» was dropped in 12.1: it only repeated «Меню», weaker
// Blotchy grey noise for the «menu» scene: a small picture stretched large. Built once per range.
const mottles = new Map();
function mottle(doc, seed, lo, hi, gamma) {
  const key = seed + ':' + lo + ':' + hi; if (mottles.has(key)) return mottles.get(key);
  const n = doc.createElement('canvas'); n.width = 96; n.height = 64; const x = n.getContext('2d'), d = x.createImageData(96, 64); let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < d.data.length; i += 4) { const v = lo + Math.pow(rnd(), gamma) * (hi - lo); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0); mottles.set(key, n); return n;
}
export const OLIVE_SCENE_KEY = 'voxora-olive-scene';
// Pure, unit-tested: one layer of the skyline — towers from a seed, the same every time. Returns [x, width, height] in 0..1.
export function skyline(seed, count = 14) {
  const r = n => { const x = Math.sin(seed * 91.7 + n * 47.3) * 43758.5453; return x - Math.floor(x); }, out = [];
  let x = 0; for (let i = 0; x < 1 && i < count * 3; i++) { const wd = (.5 + r(i) * 1.1) / count; out.push([x, wd, .25 + r(i + 100) * .75]); x += wd * (1 + r(i + 200) * .5); }
  return out;
}
// The wall of the «menu» scene, painted once per size. Everything is made here from random numbers: stains, drips,
// scratches, lines of made-up telemetry and the six bars of the VEYNELO mark, eaten away like old paint.
let wallCache = null;
function grunge(doc, w, h, k) {
  if (wallCache && wallCache.width === w && wallCache.height === h) return wallCache;
  let seed = 20241; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cv = doc.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d');
  // cloudy base: a few random grids stretched over the picture, then pushed towards "stain or no stain"
  const cloud = doc.createElement('canvas'); cloud.width = w; cloud.height = h; const cx = cloud.getContext('2d');
  cx.fillStyle = '#000'; cx.fillRect(0, 0, w, h); cx.globalCompositeOperation = 'lighter'; cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high';
  for (const [gw, gh, a] of [[5, 3, .5], [9, 6, .34], [18, 11, .24], [40, 24, .15], [90, 54, .09]]) {
    const n = doc.createElement('canvas'); n.width = gw; n.height = gh; const nx = n.getContext('2d'), d = nx.createImageData(gw, gh);
    for (let i = 0; i < d.data.length; i += 4) { const v = rnd() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    nx.putImageData(d, 0, 0); cx.globalAlpha = a; cx.drawImage(n, -w * .08, -h * .08, w * 1.16, h * 1.16);
  }
  const img = cx.getImageData(0, 0, w, h), p = img.data;
  for (let i = 0; i < p.length; i += 4) {
    const v = p[i] / 255, st = Math.min(1, Math.max(0, (v - .7) / .2)), stain = st * st * (3 - 2 * st);     // smooth step: soft-edged stains
    const out = 9 + v * 15 + stain * (20 + v * 34) + (rnd() - .5) * 11;
    p[i] = p[i + 1] = p[i + 2] = Math.max(0, Math.min(255, out)); p[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const at = (px, py) => p[((Math.min(h - 1, Math.max(0, py | 0)) * w) + Math.min(w - 1, Math.max(0, px | 0))) * 4];
  // drips under the pale stains, specks, scratches
  for (let i = 0; i < 260; i++) { const px = rnd() * w, py = rnd() * h * .8; if (at(px, py) < 44) continue; const len = (30 + rnd() * 190) * k, g = x.createLinearGradient(0, py, 0, py + len);
    g.addColorStop(0, 'rgba(150,150,146,' + (.1 + rnd() * .16).toFixed(2) + ')'); g.addColorStop(1, 'rgba(150,150,146,0)'); x.fillStyle = g; x.fillRect(px, py, Math.max(1, (1 + rnd() * 2.4) * k), len); }
  for (let i = 0; i < 900; i++) { const px = rnd() * w, py = rnd() * h, r = (0.5 + rnd() * rnd() * 5) * k; x.fillStyle = rnd() < .45 ? 'rgba(0,0,0,' + (.2 + rnd() * .4).toFixed(2) + ')' : 'rgba(175,175,170,' + (.06 + rnd() * .2).toFixed(2) + ')'; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill(); }
  x.lineWidth = Math.max(1, k * .8); for (let i = 0; i < 26; i++) { const px = rnd() * w, py = rnd() * h, len = (40 + rnd() * 240) * k, an = -1.2 + rnd() * .5; x.strokeStyle = 'rgba(190,190,186,' + (.03 + rnd() * .06).toFixed(2) + ')'; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(an) * len, py + Math.sin(an) * len); x.stroke(); }
  // the mark: a heavy ring and «V», then eaten away
  const m = doc.createElement('canvas'); m.width = w; m.height = h; const mx = m.getContext('2d'), R = Math.min(w * .17, h * .27), ex = w * .6, ey = h * .5;
  // six bars, tall in the middle and short at the edges — the mark of the app (brand.js MARK_BARS), stamped large
  mx.strokeStyle = '#8f8f8a'; mx.lineCap = 'round'; mx.lineWidth = R * .2;
  for (const [bx, len] of [[-38, 14], [-23, 34], [-8, 52], [8, 52], [23, 34], [38, 14]]) { const x0 = ex + bx * R / 34, y0 = ey - R * .78; mx.beginPath(); mx.moveTo(x0, y0); mx.lineTo(x0, y0 + len * R / 34); mx.stroke(); }
  mx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 520; i++) { const an = rnd() * TAU, d = R * (.1 + rnd() * 1.15), px = ex + Math.cos(an) * d, py = ey + Math.sin(an) * d, dark = at(px, py) < 30; mx.globalAlpha = dark ? .75 : .3; mx.beginPath(); mx.arc(px, py, (1 + rnd() * rnd() * (dark ? 15 : 7)) * k, 0, TAU); mx.fill(); }
  x.globalAlpha = .34; x.drawImage(m, 0, 0); x.globalAlpha = 1;
  // lines of small print, upper left: made-up call telemetry, fading to the right
  const words = ['bitrate', 'jitter', 'peers', 'opus', 'relay', 'direct', 'latency', 'packet', 'room', 'signal', 'level', 'gate', 'voice', 'stream', 'frame', 'buffer', 'unknown', 'breakdown', 'thermal', 'route'];
  x.font = Math.round(13 * k) + 'px Consolas, "Lucida Console", monospace'; x.textBaseline = 'top';
  for (let r = 0; r < 7; r++) { let line = ''; while (line.length < 86) { const wd = words[Math.floor(rnd() * words.length)], roll = rnd(); line += roll < .3 ? wd + '=' + (rnd() * (rnd() < .5 ? 1 : 4000)).toFixed(rnd() < .5 ? 3 : 0) + '; ' : roll < .5 ? '1'.repeat(3 + Math.floor(rnd() * 9)) + ' ' : wd + (rnd() < .4 ? '3333 ' : ' '); }
    const y = h * (.035 + r * .042), g = x.createLinearGradient(0, 0, w * .62, 0), a0 = .16 + rnd() * .2; g.addColorStop(0, 'rgba(200,200,196,' + a0.toFixed(2) + ')'); g.addColorStop(.7, 'rgba(200,200,196,' + (a0 * .6).toFixed(2) + ')'); g.addColorStop(1, 'rgba(200,200,196,0)');
    x.fillStyle = g; x.fillText(line, w * (.01 + rnd() * .05), y); }
  // stains over the print and the mark again, lightly, so both sit *in* the wall; then the shadowed edges
  x.globalCompositeOperation = 'multiply'; x.globalAlpha = .3; x.drawImage(cloud, 0, 0);
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  const v = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .45, w / 2, h / 2, Math.max(w, h) * .8); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.6)'); x.fillStyle = v; x.fillRect(0, 0, w, h);
  wallCache = cv; return cv;
}
function draw(canvas, t) {
  const w = canvas.width, h = canvas.height, c = canvas.getContext('2d'); if (!w || !h) return;
  const light = canvas.dataset.scheme === 'light', P = light ? PAL.light : PAL.dark, add = light ? 'source-over' : 'lighter';
  const k = Number(canvas.dataset.scale) || 1, scene = canvas.dataset.scene || 'menu';
  const finish = () => {
    c.globalCompositeOperation = add;
    const count = Math.round(Math.min(90, Math.max(24, w * h / 12000)));
    for (let i = 0; i < count; i++) { const e = ember(i + 1, t, w, h); if (e.alpha < .02) continue; c.globalAlpha = e.alpha * (light ? .75 : 1); c.fillStyle = i % 5 ? P.dust : P.dust2; c.beginPath(); c.arc(e.x, e.y, e.size * k, 0, TAU); c.fill(); }
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    let g = c.createLinearGradient(0, 0, w * .5, 0); g.addColorStop(0, `rgba(${P.veil},${light ? .6 : .72})`); g.addColorStop(1, `rgba(${P.veil},0)`); c.fillStyle = g; c.fillRect(0, 0, w * .5, h);
    g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .35, w / 2, h / 2, Math.max(w, h) * .78); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, light ? 'rgba(70,58,24,.3)' : 'rgba(0,0,0,.62)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  };
  const emblem = (x, y, R, a, lw = .09) => { c.save(); c.translate(x, y); c.strokeStyle = light ? P.line : '#ffd9a0'; c.lineCap = 'round'; c.globalAlpha = a * (.9 + .1 * Math.sin(t * .6)); c.lineWidth = Math.max(1.5, R * lw * 2.2);
    for (const [bx, len] of [[-38, 14], [-23, 34], [-8, 52], [8, 52], [23, 34], [38, 14]]) { const x0 = bx * R / 34, y0 = -R * .78; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0, y0 + len * R / 34); c.stroke(); }
    c.restore(); };
  const base = () => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, P.top); g.addColorStop(.5, P.mid); g.addColorStop(1, P.low); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.fillStyle = g; c.fillRect(0, 0, w, h); };
  if (scene === 'menu') {
    // The old game menu: a worn dark-grey wall. The wall itself is painted once (it is a still picture, as it was
    // there); what moves is a slow light across it and one line of the small print lighting up at a time.
    const wall = grunge(canvas.ownerDocument, w, h, k);
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.filter = light ? 'invert(.86) sepia(.3)' : 'none'; c.drawImage(wall, 0, 0); c.filter = 'none';
    c.globalCompositeOperation = light ? 'multiply' : 'lighter';
    const lx = w * (.5 + Math.sin(t * .11) * .32), ly = h * (.45 + Math.cos(t * .08) * .2), g = c.createRadialGradient(lx, ly, 0, lx, ly, Math.max(w, h) * .45);
    if (light) { g.addColorStop(0, 'rgba(120,112,90,.16)'); g.addColorStop(1, 'rgba(255,255,255,0)'); } else { g.addColorStop(0, 'rgba(255,255,255,.075)'); g.addColorStop(1, 'rgba(255,255,255,0)'); }
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    const row = Math.floor(t * .6) % 7, y = h * (.03 + row * .042), band = c.createLinearGradient(0, 0, w * .6, 0);
    band.addColorStop(0, light ? 'rgba(60,54,40,.14)' : 'rgba(255,255,255,.07)'); band.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = band; c.fillRect(0, y, w * .6, h * .036);
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    return;
  }
  if (scene === 'skyline') {
    // a low sun behind four rows of towers; the rows slide past each other at different speeds
    base(); const hy = h * .62, sx = w * (.64 + Math.sin(t * .03) * .02);
    c.globalCompositeOperation = add; let g = c.createRadialGradient(sx, hy, 0, sx, hy, Math.max(w, h) * .7);
    g.addColorStop(0, rgba(P.glow, .7)); g.addColorStop(.12, rgba(P.glow, .34)); g.addColorStop(.5, rgba(P.glow, .08)); g.addColorStop(1, rgba(P.glow, 0)); c.fillStyle = g; c.fillRect(0, 0, w, h);
    g = c.createLinearGradient(0, hy - h * .2, 0, hy); g.addColorStop(0, rgba(P.glow, 0)); g.addColorStop(1, rgba(P.glow, .2)); c.fillStyle = g; c.fillRect(0, hy - h * .2, w, h * .2);
    emblem(sx, hy - h * .2, Math.min(w, h) * .11, light ? .4 : .32, .07);
    c.globalCompositeOperation = 'source-over';
    for (let L = 0; L < 4; L++) {
      const near = L / 3, speed = (.004 + near * .012), off = (t * speed) % 1, top = h * (.2 + near * .1), ground = hy + h * near * .12;
      const mix = i => Math.round(P.fog[i] + (P.slab[i] - P.fog[i]) * (.25 + near * .75));
      c.globalAlpha = 1; c.fillStyle = `rgb(${mix(0)},${mix(1)},${mix(2)})`;
      for (const shift of [0, 1]) for (const [x, wd, ht] of skyline(L + 3, 10 + L * 3)) { const px = (x + shift - off) * w * 1.25; if (px > w || px + wd * w * 1.25 < 0) continue; c.fillRect(px, ground - ht * top, Math.ceil(wd * w * 1.25), h); }
      c.fillRect(0, ground, w, h - ground);
      c.globalCompositeOperation = add; c.globalAlpha = (1 - near) * .5; g = c.createLinearGradient(0, ground - top, 0, ground + h * .1); g.addColorStop(0, rgba(P.glow, 0)); g.addColorStop(1, rgba(P.glow, .16)); c.fillStyle = g; c.fillRect(0, ground - top, w, top + h * .1); c.globalCompositeOperation = 'source-over';
    }
    return finish();
  }
  if (scene === 'wall') {
    // a plain wall of large plates with the mark set into it; one lamp travels slowly across
    base(); c.strokeStyle = P.line; c.lineWidth = Math.max(1, k);
    for (let i = 1; i < 4; i++) { c.globalAlpha = light ? .14 : .07; c.beginPath(); c.moveTo(0, h * i / 4); c.lineTo(w, h * i / 4); c.stroke(); }
    for (let i = 1; i < 6; i++) { c.globalAlpha = light ? .1 : .05; c.beginPath(); c.moveTo(w * i / 6, 0); c.lineTo(w * i / 6, h); c.stroke(); }
    const lx = w * (.62 + Math.sin(t * .09) * .2), ly = h * (.42 + Math.cos(t * .07) * .08);
    c.globalCompositeOperation = add; const g = c.createRadialGradient(lx, ly, 0, lx, ly, Math.max(w, h) * .55);
    g.addColorStop(0, rgba(P.glow, .3)); g.addColorStop(.3, rgba(P.glow, .11)); g.addColorStop(1, rgba(P.glow, 0)); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over'; const R = Math.min(w * .26, h * .4), ex = w * .7, ey = h * .5;
    c.save(); c.translate(2 * k, 3 * k); const keep = P.line; emblem(ex, ey, R, 0); c.restore();
    c.save(); c.strokeStyle = '#000'; c.globalAlpha = light ? .12 : .5; c.lineWidth = R * .1; c.beginPath(); c.arc(ex + 2 * k, ey + 3 * k, R, 0, TAU); c.stroke(); c.restore();
    emblem(ex, ey, R, light ? .3 : .2, .1);
    return finish();
  }
  if (scene === 'haze') {
    // wide warm lights drifting on slow, unrelated orbits, with the mark turning inside
    base(); c.globalCompositeOperation = add;
    [[.3, .35, .55, '#b8611c', .11, .07], [.74, .6, .62, '#8a5a12', .08, .05], [.55, .12, .45, '#5c6b2a', .06, .09], [.62, .5, .3, '#ff9a2e', .05, .06]].forEach(([px, py, rad, col, sx, sy], i) => {
      const x = (px + Math.sin(t * sx + i * 2.1) * .18) * w, y = (py + Math.cos(t * sy + i * 1.3) * .2) * h, r = rad * Math.max(w, h), rg = c.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, rgba(light ? P.glow : col, light ? .5 : .36)); rg.addColorStop(.5, rgba(light ? P.glow : col, .1)); rg.addColorStop(1, rgba(col, 0)); c.fillStyle = rg; c.fillRect(0, 0, w, h); });
    emblem(w * .72, h * .48, Math.min(w * .22, h * .36), light ? .28 : .16, .07);
    return finish();
  }
  // the far end of the hall: a little right of the middle, swaying slowly (the "camera" breathes)
  const vx = w * (.6 + Math.sin(t * .07) * .022), vy = h * (.5 + Math.sin(t * .05 + 1) * .012);
  let g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, P.top); g.addColorStop(.5, P.mid); g.addColorStop(1, P.low);
  c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.fillStyle = g; c.fillRect(0, 0, w, h);
  // light at the far end
  const breathe = .86 + .14 * Math.sin(t * .42);
  c.globalCompositeOperation = add;
  g = c.createRadialGradient(vx, vy, 0, vx, vy, Math.max(w, h) * .6);
  g.addColorStop(0, rgba(P.glow, .62 * breathe)); g.addColorStop(.18, rgba(P.glow, .24 * breathe)); g.addColorStop(.55, rgba(P.glow, .06)); g.addColorStop(1, rgba(P.glow, 0));
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  // VEYNELO's ring and «V» in the far light
  const R = Math.min(w, h) * .075;
  c.save(); c.translate(vx, vy); c.strokeStyle = light ? P.line : '#ffd9a0'; c.lineCap = 'butt';
  c.globalAlpha = light ? .5 : .55; c.lineWidth = Math.max(1.5, R * .09);
  c.rotate(t * .06); for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(0, 0, R, i * TAU / 3 + .14, (i + 1) * TAU / 3 - .14); c.stroke(); }
  c.rotate(-t * .06); c.lineWidth = Math.max(1.5, R * .11); c.lineJoin = 'miter';
  c.beginPath(); c.moveTo(-R * .36, -R * .32); c.lineTo(0, R * .38); c.lineTo(R * .36, -R * .32); c.stroke();
  c.restore();
  // floor and ceiling: lines running to the far end
  const HW = w * .98, HH = h * .8;
  c.lineWidth = Math.max(1, k); c.strokeStyle = P.line;
  for (let i = -7; i <= 7; i++) {
    const x = vx + (i / 7) * HW * 3;
    c.globalAlpha = light ? .16 : .1; c.beginPath(); c.moveTo(vx, vy); c.lineTo(x, vy + HH * 3); c.stroke();
    c.globalAlpha = light ? .08 : .045; c.beginPath(); c.moveTo(vx, vy); c.lineTo(x, vy - HH * 3); c.stroke();
  }
  // ribs of the hall, far to near: two pillars and a beam each, lit on the inside by the far light
  c.globalCompositeOperation = 'source-over';
  for (const rib of ribs(t)) {
    const hw = HW * rib.scale * .5, hh = HH * rib.scale * .5, pw = hw * .2, near = 1 - rib.depth;
    const mix = i => Math.round(P.fog[i] + (P.slab[i] - P.fog[i]) * Math.min(1, near * 1.5));
    c.globalAlpha = rib.fade * (.5 + .5 * near); c.fillStyle = `rgb(${mix(0)},${mix(1)},${mix(2)})`;
    c.fillRect(vx - hw - pw, vy - hh - pw * .55, pw, hh * 2 + pw * .55);
    c.fillRect(vx + hw, vy - hh - pw * .55, pw, hh * 2 + pw * .55);
    c.fillRect(vx - hw, vy - hh - pw * .55, hw * 2, pw * .55);
    c.globalAlpha = rib.fade * (light ? .5 : .42) * (.35 + .65 * rib.depth + .2 * near); c.strokeStyle = P.rim; c.lineWidth = Math.max(1, k * (1 + near * 1.5));
    c.beginPath(); c.moveTo(vx - hw, vy + hh); c.lineTo(vx - hw, vy - hh); c.lineTo(vx + hw, vy - hh); c.lineTo(vx + hw, vy + hh); c.stroke();
    c.globalAlpha = rib.fade * (light ? .3 : .22); c.strokeStyle = P.line;
    c.beginPath(); c.moveTo(vx - hw - pw, vy + hh); c.lineTo(vx + hw + pw, vy + hh); c.stroke();
  }
  // a shaft of light from the upper right, swaying a little
  c.globalCompositeOperation = add;
  const sway = Math.sin(t * .11) * w * .03;
  g = c.createLinearGradient(w * .9, 0, w * .45 + sway, h); g.addColorStop(0, rgba(P.glow, light ? .3 : .13)); g.addColorStop(.7, rgba(P.glow, .03)); g.addColorStop(1, rgba(P.glow, 0));
  c.globalAlpha = 1; c.fillStyle = g; c.beginPath(); c.moveTo(w * .8, 0); c.lineTo(w * 1.02, 0); c.lineTo(w * .62 + sway, h); c.lineTo(w * .3 + sway, h); c.closePath(); c.fill();
  // dust
  const count = Math.round(Math.min(90, Math.max(24, w * h / 12000)));
  for (let i = 0; i < count; i++) {
    const e = ember(i + 1, t, w, h); if (e.alpha < .02) continue;
    c.globalAlpha = e.alpha * (light ? .75 : 1); c.fillStyle = i % 5 ? P.dust : P.dust2;
    c.beginPath(); c.arc(e.x, e.y, e.size * k, 0, TAU); c.fill();
  }
  // a pale band passing every 13 seconds
  const band = (t % 13) / 2.6;
  if (band < 1) { const y = band * h * 1.2 - h * .1, bg = c.createLinearGradient(0, y - 50 * k, 0, y + 50 * k); bg.addColorStop(0, rgba(P.glow, 0)); bg.addColorStop(.5, rgba(P.glow, .06)); bg.addColorStop(1, rgba(P.glow, 0)); c.globalAlpha = 1; c.fillStyle = bg; c.fillRect(0, y - 50 * k, w, 100 * k); }
  // the left side is kept calm for the menu; the edges fall into shadow
  c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
  g = c.createLinearGradient(0, 0, w * .5, 0); g.addColorStop(0, `rgba(${P.veil},${light ? .6 : .72})`); g.addColorStop(1, `rgba(${P.veil},0)`);
  c.fillStyle = g; c.fillRect(0, 0, w * .5, h);
  const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .35, w / 2, h / 2, Math.max(w, h) * .78); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, light ? 'rgba(70,58,24,.3)' : 'rgba(0,0,0,.62)');
  c.fillStyle = v; c.fillRect(0, 0, w, h);
}

// The lobby menu: the lines the old sidebar links and top bar used to hold, in one list. A line either belongs to
// the page already (id) or presses the real button it stands for (proxy).
const MENU = [
  {own: '#newRoomRail', hint: 'Новая комната', order: 1},
  {own: '.lobby-return', hint: 'Где был в прошлый раз', order: 2},
  {own: '#lobbyJoinByAddress', hint: 'По адресу или ссылке', order: 3},
  {own: '#lobbyQuickSetup', hint: 'Имя и микрофон', order: 4},
  {own: '#lobbyEditProfile', hint: 'Имя, аватар, статус', order: 5},
  {proxy: '#lobbySounds', label: 'Саундборд', hint: 'Звуки для комнаты', order: 6},
  {proxy: '#lobbySettings', label: 'Настройки', hint: 'Звук, вид, клавиши', order: 7},
  {proxy: '#lobbyServerRail', label: 'Сервер', hint: 'Адрес и приглашение', order: 8},
  {proxy: '#lobbyHow', label: 'Справка', hint: 'Как всё устроено', order: 9},
];

export function installOliveWorld({doc = document, tone = () => {}} = {}) {
  const root = doc.documentElement, on = () => root.dataset.design === 'olive';
  const reduced = () => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const still = () => { try { return localStorage.getItem(OLIVE_MOTION_KEY) === '0'; } catch { return false; } };
  let blurred = false;
  // 15.0: under the new screens the wall is a still picture (one frame per size) — nothing moves on a resting «Дом»
  const fps = () => root.classList.contains('vx15') ? 0 : oliveFps({motion: root.dataset.motion, fx: root.dataset.fx || root.dataset.performance || '', hidden: doc.hidden, reduced: reduced(), blurred: blurred || globalThis.__voxoraPace?.focused?.() === false, still: still()});
  let raf = 0, last = 0, pending = 0, started = performance.now(), drawn = 0;
  const backdrop = () => doc.querySelector('body > canvas.olive-backdrop');
  function fit(canvas) {
    const k = Math.min(1, 1100 / Math.max(1, innerWidth));   // never more than ~1100 px wide inside: it is a soft picture
    const w = Math.max(2, Math.round(innerWidth * k)), h = Math.max(2, Math.round(innerHeight * k));
    canvas.dataset.scheme = root.dataset.colorScheme === 'light' ? 'light' : 'dark';
    let scene = 'menu'; try { scene = localStorage.getItem(OLIVE_SCENE_KEY) || 'menu'; } catch {} canvas.dataset.scene = OLIVE_SCENES.includes(scene) ? scene : 'menu';
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; canvas.dataset.scale = String(Math.max(.6, w / 1100)); }
  }
  function frame(now) {
    raf = 0; const rate = fps(), canvas = backdrop();
    if (!on() || !canvas) return;
    if (rate && now - last < 1000 / rate - 2) { raf = requestAnimationFrame(frame); return; }
    last = now; if (rate) drawn = (now - started) / 1000;
    fit(canvas); draw(canvas, drawn || 42); canvas.dataset.t = String(Math.round((drawn || 42) * 10) / 10);
    // 13.0: the next frame is asked for when it is due, not on every display frame. «Меню» is a still wall with a
    // slow light — 12 frames a second are plenty.
    if (rate) { const cap = Math.min(rate, canvas.dataset.scene === 'menu' ? 12 : 24); wake = setTimeout(() => { wake = 0; raf = requestAnimationFrame(frame); }, Math.max(0, 1000 / cap - 4)); }
  }
  let wake = 0;
  const kick = () => { last = 0; if (!raf && !wake && on()) raf = requestAnimationFrame(frame); };
  function menu() {
    const list = doc.querySelector('.lobby-primary-actions'); if (!list) return;
    for (const item of MENU) {
      if (item.own) { const b = list.querySelector(item.own); if (b && !b.dataset.hint) { b.dataset.hint = item.hint; b.style.order = item.order;
        // The profile line is called «Профиль»; the person's name moves into the explanation.
        if (item.own === '#lobbyEditProfile') { const name = b.textContent.trim(); [...b.childNodes].forEach(n => { if (n.nodeType === 3) n.remove(); }); b.append('Профиль'); if (name && !/^(мой )?профиль$/i.test(name)) b.dataset.hint = name + ' — имя, аватар, статус'; } } continue; }
      if (!doc.querySelector(item.proxy) || list.querySelector(`[data-olive-proxy="${item.proxy}"]`)) continue;
      const b = doc.createElement('button'); b.type = 'button'; b.className = 'olive-menu-line'; b.dataset.oliveProxy = item.proxy; b.dataset.hint = item.hint; b.style.order = item.order; b.textContent = item.label;
      list.append(b);
    }
  }
  function sync() {
    pending = 0;
    doc.querySelectorAll('canvas.olive-sky').forEach(c => c.remove());   // the old per-panel pictures
    if (!on()) { backdrop()?.remove(); doc.querySelectorAll('.olive-menu-line').forEach(b => b.remove()); return; }
    if (!backdrop()) { const c = doc.createElement('canvas'); c.className = 'olive-backdrop'; c.setAttribute('aria-hidden', 'true'); doc.body.prepend(c); }
    menu(); kick();
  }
  const schedule = () => { if (!pending) pending = requestAnimationFrame(sync); };
  new MutationObserver(schedule).observe(doc.getElementById('app') || doc.body, {childList: true, subtree: true});
  // The list is walked with the arrow keys, like a game menu; Enter presses the line (the button does that itself).
  doc.addEventListener('keydown', e => {
    if (!on() || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key) || e.ctrlKey || e.altKey || e.metaKey) return;
    const list = doc.querySelector('.lobby-primary-actions'); if (!list || doc.querySelector('.modal-bg,.channel-sheet,.command-palette')) return;
    const inList = list.contains(doc.activeElement), idle = !doc.activeElement || doc.activeElement === doc.body;
    if (!inList && !idle) return;
    const lines = [...list.querySelectorAll(':scope > button')].filter(b => b.getClientRects().length && !b.disabled).sort((a, b) => (Number(a.style.order) || 5) - (Number(b.style.order) || 5)); if (!lines.length) return;
    const at = lines.indexOf(doc.activeElement), next = e.key === 'Home' ? 0 : e.key === 'End' ? lines.length - 1 : at < 0 ? (e.key === 'ArrowUp' ? lines.length - 1 : 0) : (at + (e.key === 'ArrowDown' ? 1 : -1) + lines.length) % lines.length;
    e.preventDefault(); lines[next].focus(); tone('theme-hover');
  });
  doc.addEventListener('click', e => {
    const line = e.target.closest?.('[data-olive-proxy]'); if (!line) return;
    e.preventDefault(); doc.querySelector(line.dataset.oliveProxy)?.click();
  });
  // Chosen by hand (not on start-up): the power-up sequence, once per switch.
  let shown = root.dataset.design;
  new MutationObserver(() => {
    schedule(); kick();
    const now = root.dataset.design; if (now === shown) return; shown = now;
    if (now === 'olive' && root.dataset.motion !== 'off') { tone('theme-boot'); root.classList.add('olive-boot'); setTimeout(() => root.classList.remove('olive-boot'), 1600); }
  }).observe(root, {attributes: true, attributeFilter: ['data-design', 'data-color-scheme', 'data-motion', 'data-fx']});
  doc.addEventListener('visibilitychange', kick);
  addEventListener('blur', () => { blurred = true; }); addEventListener('focus', () => { blurred = false; started = performance.now() - drawn * 1000; kick(); });
  addEventListener('resize', kick); addEventListener('storage', kick); addEventListener('voxora-olive-motion', kick); addEventListener('voxora-pace', kick);
  // Toasts: a deny buzz for an error, a confirm beep for a success.
  new MutationObserver(records => {
    if (!on()) return;
    for (const r of records) for (const n of r.addedNodes) {
      if (!n.classList?.contains('voxora-toast')) continue;
      if (/bad|error|danger|warn/.test(n.className)) tone('theme-deny'); else if (/good|success/.test(n.className)) tone('theme-confirm');
      return;
    }
  }).observe(doc.body, {childList: true, subtree: true});
  schedule();
  return {sync, fps, draw: (canvas, t) => draw(canvas, t)};
}
