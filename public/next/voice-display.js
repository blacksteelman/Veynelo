import {loudness} from '../voice-visual.js';
import {smoothVoice} from '../avatar-visuals.js';
import {frameGap} from '../frame-pace.js';

// One short-lived frame job per room, only for levels in motion. No changes to
// document-wide style and no layout reads. The audio graph is independent of RAF.
export function createVoiceDisplay({state,paintField}) {
  const levels = new Map();
  let raf = 0, timer = 0, previous = 0;
  const stopped = () => document.hidden || state.backgroundVisualsPaused || state.phase !== 'room';
  const still = () => ['off','disabled','minimal'].includes(document.documentElement.dataset.motion)
    || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  function display(id,sample) {
    if (!id || stopped()) return;
    const value = loudness(sample);
    if (id === state.selfId) {
      const mic = document.getElementById('mute');
      const level = state.muted ? 0 : Math.round(value*24)/24;
      if (mic && mic._lv !== level) {
        mic._lv = level;
        mic.style.setProperty('--mic-level',String(level));
        mic.style.setProperty('--self-voice',String(level));
      }
    }
    let row = levels.get(id);
    if (!row && !value) return;
    if (!row) {
      row = {value:0, nodes:null, selector:`[data-avatar-peer="${CSS.escape(String(id))}"]`};
      levels.set(id,row);
    }
    if (row.target === value && row.nodes?.[0]?.isConnected) return;
    row.target = value;
    if (!raf && !timer) {
      previous = performance.now();
      raf = requestAnimationFrame(step);
    }
  }
  function step(now) {
    raf = 0;
    if (stopped()) return;
    const instant = still();
    const elapsed = Math.max(1,Math.min(150,now-previous));
    previous = now;
    let busy = false, dirty = false;
    for (const [id,row] of levels) {
      if (!state.participants.has(id)) { levels.delete(id); continue; }
      if (!row.nodes?.length || row.nodes.some(node=>!node.isConnected)) {
        row.nodes = [...document.querySelectorAll(row.selector)];
        row.shown = null;
      }
      const next = instant ? row.target : smoothVoice(row.value,row.target,elapsed);
      row.value = Math.abs(next-row.target) < .006 ? row.target : next;
      const value = Math.round(row.value*80)/80;
      if (row.shown !== value) {
        row.shown = value;
        for (const node of row.nodes) {
          node._voiceLevel = value;
          node.style.setProperty('--voice-level',String(value));
        }
        dirty = true;
      }
      if (row.value !== row.target) busy = true;
      else if (!row.target) levels.delete(id);
    }
    if (dirty) paintField();
    if (busy) {
      const run = ()=>{timer=0; if (!stopped()) raf=requestAnimationFrame(step);};
      const delay = frameGap(now);
      if (delay > 3) timer = setTimeout(run,delay);
      else run();
    }
  }
  function stop() {
    cancelAnimationFrame(raf);clearTimeout(timer);
    timer = raf = 0;
    levels.clear();
  }
  function sync(onlyId) {
    if (stopped()) return;
    for (const p of state.participants.values()) {
      if (onlyId && onlyId!==p.id)continue;
      const current = levels.get(p.id);
      if (current) current.nodes = null;
      else if (!p.voiceLevel || p.muted) {
        for(const node of document.querySelectorAll(`[data-avatar-peer="${CSS.escape(String(p.id))}"]`)){
          node._voiceLevel = 0;
          node.style.setProperty('--voice-level','0');
        }
      }
      display(p.id,p.muted?0:p.voiceLevel||0);
    }
  }
  return {display,stop,sync,forget:id=>levels.delete(id)};
}
