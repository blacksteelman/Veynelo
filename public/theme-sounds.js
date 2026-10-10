// Themed interface sounds, synthesized live (no recordings, nothing copied from any game):
//  • «Терминал» — a retro wrist computer: square-wave blips, mechanical key clicks, relay clunks, tube hum.
//  • «Зона»     — a field PDA: chirpy two-tone beeps through a tiny speaker, radio squelch, Geiger crackle.
//  • «Олива»    — an old desktop game launcher: dry menu clicks, sine blips, a modem-like handshake.
// Every cue goes through its theme's "speaker" (band limits + soft saturation), so they sound like one device.
// playThemeCue(ctx, out, kind, theme) returns the cue length in seconds, or 0 when the theme has no
// own version of that cue (then the regular VEYNELO tone plays).

function noise(ctx, seconds) {
  const len = Math.max(1, Math.round(ctx.sampleRate * seconds)), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
function tone(ctx, out, {f, t = 0, d = .08, type = 'square', g = .12, to = 0, attack = .004}) {
  const o = ctx.createOscillator(), v = ctx.createGain(), at = ctx.currentTime + t;
  o.type = type; o.frequency.setValueAtTime(f, at); if (to) o.frequency.exponentialRampToValueAtTime(to, at + d);
  v.gain.setValueAtTime(0, at); v.gain.linearRampToValueAtTime(g, at + attack); v.gain.exponentialRampToValueAtTime(.0001, at + d);
  o.connect(v).connect(out); o.start(at); o.stop(at + d + .03);
  return t + d;
}
function burst(ctx, out, {t = 0, d = .03, f = 3000, q = .8, g = .2, type = 'bandpass', to = 0}) {
  const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), v = ctx.createGain(), at = ctx.currentTime + t;
  s.buffer = noise(ctx, d + .02); fl.type = type; fl.frequency.setValueAtTime(f, at); if (to) fl.frequency.exponentialRampToValueAtTime(to, at + d); fl.Q.value = q;
  v.gain.setValueAtTime(g, at); v.gain.exponentialRampToValueAtTime(.0001, at + d);
  s.connect(fl).connect(v).connect(out); s.start(at); s.stop(at + d + .02);
  return t + d;
}
// Geiger counter: a cluster of sharp random clicks.
function geiger(ctx, out, {t = 0, n = 8, span = .35, g = .28}) {
  let end = t;
  for (let i = 0; i < n; i++) { const at = t + Math.random() * span; end = Math.max(end, burst(ctx, out, {t: at, d: .006, f: 4200, q: .5, g, type: 'highpass'})); }
  return end;
}
// Mechanical key presses: a short run of clicks with a little thump each.
function keys(ctx, out, {t = 0, n = 4, gap = .055, g = .22}) {
  let end = t;
  for (let i = 0; i < n; i++) { const at = t + i * gap + Math.random() * .015; end = Math.max(end, burst(ctx, out, {t: at, d: .012, f: 3400, q: 1.6, g}), tone(ctx, out, {f: 180, t: at, d: .02, type: 'sine', g: g * .5})); }
  return end;
}
// Relay: a dull clunk and a bright contact click.
const relay = (ctx, out, t = 0, g = .3) => Math.max(tone(ctx, out, {f: 110, t, d: .06, type: 'sine', g: g * .8, to: 70}), burst(ctx, out, {t: t + .004, d: .01, f: 2400, q: 3, g}));
// Radio squelch: noise that sweeps down with a click on each side.
const squelch = (ctx, out, t = 0, d = .2, g = .14) => Math.max(burst(ctx, out, {t, d: .008, f: 2000, q: 2, g: g * 1.8}), burst(ctx, out, {t, d, f: 2600, to: 900, q: .7, g}), burst(ctx, out, {t: t + d, d: .008, f: 1500, q: 2, g: g * 1.5}));
// PDA chirp: two quick rising square-ish notes, the recognisable "ти-лит".
const chirp = (ctx, out, t = 0, g = .16, base = 1865) => Math.max(tone(ctx, out, {f: base, t, d: .055, type: 'square', g: g * .55}), tone(ctx, out, {f: base * 1.335, t: t + .07, d: .09, type: 'square', g: g * .55}));

const TERMINAL = {
  message: (c, o) => Math.max(keys(c, o, {n: 2, g: .12}), tone(c, o, {f: 988, t: .1, d: .05}), tone(c, o, {f: 1480, t: .17, d: .07})),
  mention: (c, o) => Math.max(tone(c, o, {f: 1320, d: .05}), tone(c, o, {f: 1320, t: .08, d: .05}), tone(c, o, {f: 1760, t: .16, d: .09})),
  join: (c, o) => Math.max(relay(c, o), tone(c, o, {f: 523, t: .05, d: .06}), tone(c, o, {f: 659, t: .12, d: .06}), tone(c, o, {f: 784, t: .19, d: .1})),
  leave: (c, o) => Math.max(tone(c, o, {f: 784, d: .06}), tone(c, o, {f: 523, t: .08, d: .12, to: 392}), relay(c, o, .22, .22)),
  mute: (c, o) => Math.max(relay(c, o, 0, .28), tone(c, o, {f: 220, t: .02, d: .09, type: 'triangle', g: .16})),
  unmute: (c, o) => Math.max(relay(c, o, 0, .28), tone(c, o, {f: 440, t: .02, d: .08, type: 'triangle', g: .15})),
  deafen: (c, o) => Math.max(relay(c, o), tone(c, o, {f: 330, t: .03, d: .14, type: 'triangle', g: .15, to: 180})),
  undeafen: (c, o) => Math.max(relay(c, o), tone(c, o, {f: 180, t: .03, d: .14, type: 'triangle', g: .15, to: 330})),
  'ptt-on': (c, o) => Math.max(burst(c, o, {d: .014, f: 2800, q: 2, g: .3}), tone(c, o, {f: 880, d: .05, g: .09})),
  'ptt-off': (c, o) => Math.max(burst(c, o, {d: .014, f: 1600, q: 2, g: .28}), tone(c, o, {f: 587, d: .06, g: .09})),
  reaction: (c, o) => Math.max(keys(c, o, {n: 1, g: .14}), tone(c, o, {f: 1760, t: .02, d: .04, g: .06})),
  greet: (c, o) => [659, 784, 988].reduce((end, f, i) => Math.max(end, tone(c, o, {f, t: i * .07, d: .07})), 0),
  status: (c, o) => keys(c, o, {n: 2, g: .12}),
  hand: (c, o) => Math.max(tone(c, o, {f: 1175, d: .05}), tone(c, o, {f: 1568, t: .06, d: .08})),
  'game-win': (c, o) => [523, 659, 784, 1047].reduce((end, f, i) => Math.max(end, tone(c, o, {f, t: i * .09, d: i === 3 ? .3 : .08})), 0),
  connected: (c, o) => Math.max(relay(c, o), tone(c, o, {f: 60, t: .05, d: .5, type: 'sine', g: .14, attack: .08}), tone(c, o, {f: 120, t: .05, d: .5, type: 'sine', g: .05, attack: .08}), tone(c, o, {f: 880, t: .4, d: .12})),
  disconnected: (c, o) => Math.max(tone(c, o, {f: 880, d: .08}), tone(c, o, {f: 60, t: .05, d: .4, type: 'sine', g: .12, to: 30}), relay(c, o, .45, .25)),
  'theme-tab': (c, o) => Math.max(keys(c, o, {n: 1, g: .2}), tone(c, o, {f: 1400, d: .03, g: .04})),
  'theme-boot': (c, o) => Math.max(relay(c, o), tone(c, o, {f: 60, d: 1.2, type: 'sine', g: .12, attack: .2}), tone(c, o, {f: 55, d: 1.1, type: 'sawtooth', g: .04, attack: .3}), burst(c, o, {d: .9, f: 700, q: .3, g: .04}), keys(c, o, {t: .5, n: 6, gap: .07, g: .12}), tone(c, o, {f: 1760, t: 1.05, d: .12})),
  'theme-door': (c, o) => Math.max(relay(c, o), tone(c, o, {f: 70, d: 1.2, type: 'sawtooth', g: .08, attack: .1}), burst(c, o, {d: 1.1, f: 400, q: .5, g: .1, type: 'lowpass'}), relay(c, o, 1.15, .35)),
  'theme-level': (c, o) => [784, 988, 1175, 1568].reduce((end, f, i) => Math.max(end, tone(c, o, {f, t: i * .11, d: i === 3 ? .45 : .1})), 0),
};

const ZONE = {
  // The PDA's chirpy message beep, with a tick of radio in front.
  message: (c, o) => Math.max(burst(c, o, {d: .03, f: 2500, g: .04}), chirp(c, o, .02)),
  mention: (c, o) => Math.max(chirp(c, o), chirp(c, o, .2, .18, 2100)),
  join: (c, o) => Math.max(squelch(c, o), tone(c, o, {f: 1318, t: .23, d: .09, type: 'sine', g: .14})),
  leave: (c, o) => Math.max(tone(c, o, {f: 988, d: .1, type: 'sine', g: .1, to: 660}), squelch(c, o, .08, .16)),
  mute: (c, o) => Math.max(burst(c, o, {d: .012, f: 900, q: 2, g: .35}), tone(c, o, {f: 330, t: .01, d: .07, type: 'sine', g: .14})),
  unmute: (c, o) => Math.max(burst(c, o, {d: .012, f: 1400, q: 2, g: .35}), tone(c, o, {f: 660, t: .01, d: .07, type: 'sine', g: .14})),
  deafen: (c, o) => Math.max(squelch(c, o, 0, .12), tone(c, o, {f: 740, t: .14, d: .1, type: 'sine', g: .12, to: 440})),
  undeafen: (c, o) => Math.max(squelch(c, o, 0, .12), tone(c, o, {f: 440, t: .14, d: .1, type: 'sine', g: .12, to: 740})),
  'ptt-on': (c, o) => burst(c, o, {d: .05, f: 2400, to: 1400, q: .8, g: .14}),
  'ptt-off': (c, o) => Math.max(burst(c, o, {d: .09, f: 1800, to: 700, q: .8, g: .12}), burst(c, o, {t: .09, d: .008, f: 1400, q: 2, g: .2})),
  reaction: (c, o) => geiger(c, o, {n: 5, span: .18}),
  greet: (c, o) => Math.max(chirp(c, o, 0, .14, 1568), geiger(c, o, {t: .15, n: 3, span: .1, g: .15})),
  status: (c, o) => geiger(c, o, {n: 3, span: .1}),
  hand: (c, o) => Math.max(tone(c, o, {f: 1865, d: .06, type: 'sine', g: .16}), tone(c, o, {f: 1865, t: .1, d: .06, type: 'sine', g: .16})),
  'game-win': (c, o) => Math.max(geiger(c, o, {n: 10, span: .3, g: .2}), ...[1318, 1865, 2490].map((f, i) => tone(c, o, {f, t: .1 + i * .12, d: .12, type: 'sine', g: .16}))),
  connected: (c, o) => Math.max(squelch(c, o, 0, .28, .1), chirp(c, o, .32)),
  disconnected: (c, o) => Math.max(tone(c, o, {f: 1865, d: .1, type: 'sine', g: .14, to: 700}), squelch(c, o, .12, .35, .12)),
  'theme-tab': (c, o) => menuSelect(c, o),
  'theme-boot': (c, o) => Math.max(squelch(c, o, 0, .5, .08), geiger(c, o, {t: .2, n: 12, span: .6, g: .16}), chirp(c, o, .85, .16)),
  'theme-geiger': (c, o) => geiger(c, o, {n: 4, span: .25, g: .18}),
  'theme-level': (c, o) => Math.max(...[1318, 1865, 2490, 2960].map((f, i) => tone(c, o, {f, t: i * .1, d: .1, type: 'sine', g: .16}))),
};

// «Олива» — an early-2000s game launcher on a desktop PC: dry menu clicks, soft sine blips, a short modem-like
// handshake when connecting. Original synthesis, nothing sampled.
const click = (ctx, out, t = 0, g = .26) => Math.max(burst(ctx, out, {t, d: .009, f: 1900, q: 2.2, g}), tone(ctx, out, {f: 240, t, d: .018, type: 'sine', g: g * .35}));
const blip = (ctx, out, f, t = 0, d = .07, g = .13) => tone(ctx, out, {f, t, d, type: 'sine', g, attack: .006});
const handshake = (ctx, out, t = 0) => [1270, 2225, 1070, 2025, 1650, 1850].reduce((end, f, i) => Math.max(end, tone(ctx, out, {f, t: t + i * .045, d: .04, type: i % 2 ? 'square' : 'triangle', g: .05})), 0);
const OLIVE = {
  message: (c, o) => Math.max(blip(c, o, 880), blip(c, o, 1320, .08, .09)),
  mention: (c, o) => Math.max(blip(c, o, 1175), blip(c, o, 1175, .09), blip(c, o, 1568, .18, .12)),
  join: (c, o) => Math.max(burst(c, o, {d: .22, f: 600, to: 3400, q: 1.4, g: .09}), ring(c, o, [880, 1320, 1975], .18, .2, .04)),
  leave: (c, o) => Math.max(burst(c, o, {d: .22, f: 3000, to: 450, q: 1.4, g: .08}), ring(c, o, [660, 990], .16, .16, .035)),
  mute: (c, o) => Math.max(tone(c, o, {f: 90, d: .08, type: 'sine', g: .2, to: 55}), burst(c, o, {d: .015, f: 1100, q: 1.2, g: .2}), ring(c, o, [760, 1150], .005, .12, .03)),
  unmute: (c, o) => Math.max(tone(c, o, {f: 110, d: .08, type: 'sine', g: .2, to: 70}), burst(c, o, {d: .015, f: 1700, q: 1.2, g: .2}), ring(c, o, [1520, 2300], .005, .14, .035)),
  deafen: (c, o) => Math.max(click(c, o), tone(c, o, {f: 660, t: .02, d: .13, type: 'sine', g: .11, to: 330})),
  undeafen: (c, o) => Math.max(click(c, o), tone(c, o, {f: 330, t: .02, d: .13, type: 'sine', g: .11, to: 660})),
  'ptt-on': (c, o) => Math.max(click(c, o, 0, .3), blip(c, o, 1046, .005, .04, .08)),
  'ptt-off': (c, o) => Math.max(click(c, o, 0, .28), blip(c, o, 698, .005, .05, .08)),
  reaction: (c, o) => Math.max(click(c, o, 0, .16), blip(c, o, 1568, .01, .04, .06)),
  greet: (c, o) => [784, 988, 1175].reduce((end, f, i) => Math.max(end, blip(c, o, f, i * .07)), 0),
  status: (c, o) => click(c, o, 0, .2),
  hand: (c, o) => Math.max(blip(c, o, 1318, 0, .06), blip(c, o, 1760, .07, .08)),
  'game-win': (c, o) => [523, 659, 784, 1047].reduce((end, f, i) => Math.max(end, tone(c, o, {f, t: i * .09, d: i === 3 ? .3 : .08, type: 'triangle', g: .13})), 0),
  connected: (c, o) => Math.max(click(c, o), handshake(c, o, .04), ring(c, o, [1318, 1975, 2637], .34, .3, .05)),
  disconnected: (c, o) => Math.max(tone(c, o, {f: 988, d: .22, type: 'sine', g: .12, to: 330}), click(c, o, .24, .2)),
  'theme-tab': (c, o) => Math.max(burst(c, o, {d: .014, f: 2100, q: 4, g: .16}), ring(c, o, [1760, 2640], .004, .1, .022)),
  // the application starts in «Олива»: a low hum that rises and two rings — the menu is ready
  start: (c, o) => Math.max(tone(c, o, {f: 62, d: .7, type: 'sine', g: .13, to: 124, attack: .18}), ring(c, o, [880, 1320, 2200], .3, .28, .045), ring(c, o, [1175, 1760, 2940], .52, .4, .055)),
  // Old game main menu character (re-synthesized, not sampled): a glassy tick with a short ring under the pointer,
  // a dull mechanical thunk with a metallic ring on select, an airy sweep up/down when a window opens/closes.
  'theme-hover': (c, o) => Math.max(burst(c, o, {d: .012, f: 3300, q: 6, g: .12}), ring(c, o, [3150, 4420], .002, .09, .018)),
  'theme-select': (c, o) => menuSelect(c, o),
  'theme-menu-up': (c, o) => Math.max(burst(c, o, {d: .26, f: 500, to: 3600, q: 1.4, g: .1}), ring(c, o, [1480, 2210], .2, .16, .02)),
  // Power-up when the theme is chosen: a hum that rises, three rings going up, a last bright blip.
  'theme-boot': (c, o) => Math.max(tone(c, o, {f: 55, d: 1.15, type: 'sine', g: .16, to: 110, attack: .25}), tone(c, o, {f: 110, d: 1.1, type: 'triangle', g: .04, to: 220, attack: .3}),
    ring(c, o, [660, 990, 1650], .22, .3, .05), ring(c, o, [880, 1320, 2200], .5, .3, .05), ring(c, o, [1175, 1760, 2940], .78, .42, .06), blip(c, o, 2349, 1.12, .09, .07)),
  // "No": two low dry buzzes. "Yes": two quick bright notes with a ring.
  'theme-deny': (c, o) => Math.max(tone(c, o, {f: 196, d: .09, type: 'square', g: .07}), tone(c, o, {f: 147, t: .12, d: .15, type: 'square', g: .07}), burst(c, o, {d: .012, f: 900, q: 2, g: .12})),
  'theme-confirm': (c, o) => Math.max(blip(c, o, 1175, 0, .05), blip(c, o, 1568, .06, .09), ring(c, o, [1568, 2350], .06, .16, .02)),
  'theme-menu-down': (c, o) => Math.max(burst(c, o, {d: .24, f: 3200, to: 420, q: 1.4, g: .09}), tone(c, o, {f: 120, t: .18, d: .08, type: 'sine', g: .1, to: 70})),
};
// A few inharmonic sine partials that decay together: the metallic "ring" of the old menu sounds.
function ring(ctx, out, freqs, t = 0, d = .12, g = .03) { return freqs.reduce((end, f, i) => Math.max(end, tone(ctx, out, {f, t, d: d * (1 - i * .18), type: 'sine', g: g / (1 + i * .6), attack: .002})), 0); }
function menuSelect(ctx, out) {
  return Math.max(tone(ctx, out, {f: 95, d: .09, type: 'sine', g: .22, to: 55, attack: .002}), burst(ctx, out, {d: .018, f: 1400, q: 1.2, g: .22}),
    ring(ctx, out, [1130, 1710, 2890], .006, .22, .045));
}

// Each theme's "speaker": band limits + gentle saturation.
const SPEAKERS = {terminal: {low: 180, high: 5200, drive: 1.6}, zone: {low: 520, high: 3900, drive: 2.4}, olive: {low: 120, high: 7000, drive: 1.2}};
function speaker(ctx, out, theme) {
  const s = SPEAKERS[theme], hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), shaper = ctx.createWaveShaper();
  hp.type = 'highpass'; hp.frequency.value = s.low; lp.type = 'lowpass'; lp.frequency.value = s.high;
  const curve = new Float32Array(1024); for (let i = 0; i < curve.length; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(x * s.drive) / Math.tanh(s.drive); }
  shaper.curve = curve; shaper.oversample = '2x';
  const trim = ctx.createGain(); trim.gain.value = .85;
  hp.connect(shaper).connect(lp).connect(trim).connect(out);
  return {input: hp, nodes: [hp, shaper, lp, trim]};
}

const THEMES = {terminal: TERMINAL, zone: ZONE, olive: OLIVE};
export const hasThemeCue = (kind, theme) => Boolean(THEMES[theme]?.[kind]);
export function playThemeCue(ctx, out, kind, theme) {
  const cue = THEMES[theme]?.[kind]; if (!cue) return 0;
  const chain = speaker(ctx, out, theme), bus = ctx.createGain(); bus.gain.value = .95; bus.connect(chain.input);
  const length = cue(ctx, bus) || .2;
  // Live contexts only: an offline render keeps the graph until it finishes on its own.
  if (!(typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext)) setTimeout(() => { for (const n of [bus, ...chain.nodes]) try { n.disconnect(); } catch {} }, Math.ceil((length + .3) * 1000));
  return length;
}
