// How often the decorative parts of the app may redraw. Before 13.0 the room field and the voice levels were redrawn
// at the rate of the monitor (144–165 times a second on a gaming display) for as long as anyone spoke, and the
// endless decorative animations of the lobby never stopped — the graphics card worked even when nobody looked.
//  • one frame rate for everything drawn by script: 30 a second in focus, 10 when the window is not in focus,
//    nothing while it is hidden or minimised; «Сбалансированно» 24, «Экономно» 15;
//  • endless CSS animations (rings, mascots, the terminal flicker) rest while the window is not in focus, hidden,
//    or nobody has touched the mouse or keyboard for a quarter of a minute (what shows a person speaking, or that
//    something is loading, keeps moving). One-off animations (a window opening, a toast)
//    are never touched.

// Pure, unit-tested.
export function paceFps({focused = true, hidden = false, fx = ''} = {}) {
  if (hidden) return 0;
  if (!focused) return 10;
  if (/eco|low|lite|off/.test(fx)) return 15;
  if (/balanced|medium/.test(fx)) return 24;
  return 30;
}
// Pure, unit-tested: should the endless decorative animations rest now?
export const IDLE_REST_MS = 15000;
export function shouldRest({focused = true, hidden = false, idleMs = 0} = {}) { return hidden || !focused || idleMs >= IDLE_REST_MS; }

const pace = {focused: true, lastInput: 0, installed: false};
const now = () => (globalThis.performance?.now?.() ?? Date.now());
export function currentFps(doc = globalThis.document) {
  const root = doc?.documentElement;
  return paceFps({focused: pace.installed ? pace.focused : true, hidden: Boolean(doc?.hidden), fx: root?.dataset.fx || root?.dataset.performance || ''});
}
// Milliseconds to wait before the next frame of a loop whose current frame started at `startedAt`.
// 0 = draw on the next display frame; a loop should stop altogether when the page is hidden.
export function frameGap(startedAt, cap = 0) {
  let fps = currentFps(); if (cap) fps = Math.min(fps, cap);
  if (!fps) return 500;
  return Math.max(0, 1000 / fps - (now() - startedAt) - 2);
}
// Schedules `cb` like requestAnimationFrame, but not more often than the pace allows. Returns a cancel function.
export function paced(cb, startedAt = now(), cap = 0) {
  const gap = frameGap(startedAt, cap); let raf = 0, timer = 0;
  if (gap > 3) timer = setTimeout(() => { timer = 0; raf = requestAnimationFrame(cb); }, gap); else raf = requestAnimationFrame(cb);
  return () => { if (timer) clearTimeout(timer); if (raf) cancelAnimationFrame(raf); };
}

export function installFramePace({doc = document, win = window} = {}) {
  if (pace.installed) return pace;
  pace.installed = true; pace.focused = doc.hasFocus?.() ?? true; pace.lastInput = now();
  const rested = new Set(); let resting = false, sweep = 0;
  const KEEP = '.is-talking,.speaking,.active-speaker,.spinner,.loading,[aria-busy="true"],[data-keep-motion],.screen-player,video';
  const endless = animations => animations.filter(a => a.effect?.getComputedTiming?.().iterations === Infinity && !a.effect.target?.closest?.(KEEP));
  function apply() {
    const rest = shouldRest({focused: pace.focused, hidden: doc.hidden, idleMs: now() - pace.lastInput});
    const activity=rest?'resting':'active';
    if(doc.documentElement.dataset.activity!==activity)doc.documentElement.dataset.activity=activity;
    clearTimeout(sweep);
    for(const a of rested)if(!a.effect?.target?.isConnected||a.playState==='idle')rested.delete(a);
    // No animation enumeration (a synchronous style flush) in a hidden window.
    const animations=doc.hidden?[]:doc.getAnimations();
    for(const a of animations)cap(a);
    if (rest) { for (const a of endless(animations)) if (a.playState === 'running') { try { a.pause(); rested.add(a); } catch {} } }
    else if (resting) { for (const a of rested) { try { if (a.playState === 'paused') a.play(); } catch {} } rested.clear(); }
    if (rest !== resting) { resting = rest; win.dispatchEvent(new Event('voxora-pace')); }
    // while resting, new endless animations (a re-rendered lobby) are caught by a slow sweep; while active, one check a
    // quarter of a minute notices that the person went away
    if(!doc.hidden)sweep = setTimeout(apply, rest ? 4000 : 15000);
  }
  // Endless CSS animations are drawn by the browser on every frame of the monitor (144–165 a second on a gaming
  // display). Their time is made to advance in steps — 24 a second — so the picture changes, and the graphics card
  // works, 24 times a second at most. The motion itself (path, duration) stays as the theme describes it.
  const capped = new WeakSet(), STEP_FPS = 24;
  const cap = a => { try { const t = a.effect?.getComputedTiming?.(); if (!t || t.iterations !== Infinity || capped.has(a)) return; const d = Number(t.duration) || 0; if (d < 500) return;
    a.effect.updateTiming({easing: `steps(${Math.max(2, Math.round(d / 1000 * STEP_FPS))}, end)`}); capped.add(a); } catch {} };
  // A logo can start several bars together. Batch that work and avoid
  // re-enumerating every animation in the document for every single bar.
  const targets=new Set();
  let scheduled=false;
  doc.addEventListener('animationstart',event=>{
    if(doc.hidden||!event.target?.getAnimations)return;
    targets.add(event.target);
    if(scheduled)return;
    scheduled=true;
    win.requestAnimationFrame(()=>{
      scheduled=false;
      for(const target of targets){
        if(!target.isConnected||doc.hidden)continue;
        for(const a of target.getAnimations({subtree:false}))cap(a);
      }
      targets.clear();
    });
  },true);
  const input = () => { pace.lastInput = now(); if (resting) apply(); };
  win.addEventListener('focus', () => { pace.focused = true; pace.lastInput = now(); apply(); });
  win.addEventListener('blur', () => { pace.focused = false; apply(); });
  doc.addEventListener('visibilitychange', apply);
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel']) doc.addEventListener(type, input, {passive: true, capture: true});
  apply();
  win.__voxoraPace = {stepped: () => doc.getAnimations().filter(a => capped.has(a)).length, fps: () => currentFps(doc), resting: () => resting, focused: () => pace.focused, rested: () => rested.size};
  return pace;
}
