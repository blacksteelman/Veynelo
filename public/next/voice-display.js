import {loudness} from '../voice-visual.js';
import {smoothVoice} from '../avatar-visuals.js';
import {frameGap} from '../frame-pace.js';
import {modeFor} from './move.js';

// Resolve targets once per participant revision, without measuring layout. An
// inherited level on the whole avatar also invalidates the photo, frame, glyphs
// and every piece of text in some themes, even when all of them are stationary.
function targets(node) {
  const orbit = node.classList.contains('field-avatar-media');
  const bars = node.classList.contains('motion-reactive') && !orbit ||
    node.classList.contains('motion-scan') || node.classList.contains('motion-particles');
  const ring = bars ? node.querySelector('.avatar-voice') : null;
  const scale = node.classList.contains('vn-seated') && !node.classList.contains('motion-off')
    && !node.classList.contains('motion-quiet') ? node.querySelector('.vn-vu-level') : null;
  return {node,ring,scale,orbit};
}
function write({node,ring,scale},value) {
  node._voiceLevel = value;
  if(!ring&&!scale)return;
  const amount=String(value);
  for(const layer of [ring,scale])if(layer&&layer._level!==amount){
    layer._level=amount;
    layer.style.setProperty('--voice-level',amount);
  }
}

// The analyser and WebRTC callbacks supply numbers only. The room has a
// single, short-lived batch for the input meter and all changing amplitudes.
export function createVoiceDisplay({state,paintField,paintInput}) {
  const levels = new Map();
  let raf = 0, timer = 0, previous = 0, input = null, lastInput;
  const stopped = () => document.hidden || state.backgroundVisualsPaused
    || document.documentElement.dataset.background==='1' || state.phase !== 'room';
  const pending = () => raf || timer;
  function schedule() {
    if(pending())return;
    previous=performance.now();
    raf=requestAnimationFrame(step);
  }
  function displayInput(fraction,threshold) {
    if(stopped())return;
    const level=state.muted?0:Math.round(100*loudness(fraction));
    const raw=Math.round(fraction*100);
    const gate=Math.min(98,Math.max(2,Math.round(threshold/.0012)));
    if(lastInput?.level===level&&lastInput.raw===raw&&lastInput.gate===gate){
      input=null;
      return;
    }
    input={level,raw,gate};
    schedule();
  }
  function display(id,sample) {
    if (!id || stopped()) return;
    const value = loudness(sample);
    let row = levels.get(id);
    if (!row && !value) return;
    if (!row) {
      row = {value:0, nodes:null, selector:`[data-avatar-peer="${CSS.escape(String(id))}"]`};
      levels.set(id,row);
    }
    if (row.target === value && row.nodes?.length && row.nodes.every(x=>x.node.isConnected)) return;
    row.target = value;
    schedule();
  }
  function step(now) {
    raf=0;
    if(stopped())return;
    if(input){
      lastInput=input;
      input=null;
      paintInput?.(lastInput);
    }
    const mode=modeFor();
    const instant=mode==='minimal'||mode==='disabled';
    const elapsed=Math.max(1,Math.min(150,now-previous));
    previous=now;
    let busy=false, dirty=false;
    for (const [id,row] of levels) {
      if (!state.participants.has(id)) { levels.delete(id); continue; }
      if (!row.nodes?.length || row.nodes.some(x=>!x.node.isConnected)) {
        row.nodes = Array.from(document.querySelectorAll(row.selector),targets);
        row.shown = null;
      }
      const next = instant ? row.target : smoothVoice(row.value,row.target,elapsed);
      row.value = Math.abs(next-row.target) < .006 ? row.target : next;
      const value = Math.round(row.value*80)/80;
      if (row.shown !== value) {
        row.shown = value;
        for (const item of row.nodes) {
          write(item,value);
          if(item.orbit)dirty=true;
        }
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
    input = lastInput = null;
    levels.clear();
  }
  function sync(onlyId) {
    if (stopped()) return;
    lastInput=null;
    for (const p of state.participants.values()) {
      if (onlyId && onlyId!==p.id)continue;
      const current = levels.get(p.id);
      if (current) current.nodes = null;
      else if (!p.voiceLevel || p.muted) {
        for(const node of document.querySelectorAll(`[data-avatar-peer="${CSS.escape(String(p.id))}"]`)){
          write(targets(node),0);
        }
      }
      display(p.id,p.muted?0:p.voiceLevel||0);
    }
  }
  return {display,displayInput,stop,sync,forget:id=>levels.delete(id)};
}
