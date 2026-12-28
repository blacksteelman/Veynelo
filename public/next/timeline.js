import {enterRow,reachedLatest as nearEnd} from './reading.js';
// Variable-height list for conversations. The list itself retains delegated mouse,
// keyboard and swipe handlers. A row is not replaced on a neighbouring edit.
const WINDOW_AT = 48;
let toolkit;
const loadVirtual = () => toolkit ||= import('../vendor/virtual/index.js').catch(() => {
  toolkit = null;
  return null; // ordinary keyed list still allows reading if optional assets failed
});
function size(node,pixels) {
  const value=Math.max(0,pixels)+'px';
  if(node.style.height!==value)node.style.height=value;
}

export function createTimeline(box, afterPaint) {
  const top = document.createElement('div'), bottom = document.createElement('div');
  top.className = bottom.className = 'vn-space';
  top.setAttribute('aria-hidden', 'true'); bottom.setAttribute('aria-hidden', 'true');
  box.replaceChildren(top, bottom);
  let rows = [], nodes = new Map(), virtual, cleanup, scheduled, disposed = false;
  let pending = false;
  const format = document.createElement('template');

  function schedule() {
    if (!disposed && !scheduled) scheduled = requestAnimationFrame(() => {
      scheduled = 0;
      paint();
    });
  }

  function paint() {
    if (disposed) return;
    const window = virtual?.getVirtualItems();
    const first = window?.[0]?.index ?? 0;
    const last = Math.min(rows.length-1, window?.at(-1)?.index ?? (virtual ? -1 : rows.length - 1));
    // Retire rows before walking the visible window. With the old leading
    // node still attached, advancing by one row moved *every* survivor in
    // front of it, which also lost focus and restarted embedded players.
    const visible = new Set();
    for (let i=first;i<=last;i++)visible.add(rows[i].key);
    let retired=false;
    for (const [key,{el}] of nodes) if (!visible.has(key)) {
      el.remove();
      retired=true;
    }
    const next = new Map();
    let cursor = top.nextElementSibling, changed = false;
    const measure = [];
    if (window) {
      size(top, window[0]?.start || 0);
      size(bottom, virtual.getTotalSize() - (window.at(-1)?.end || 0));
    }
    for (let i = first; i <= last; i++) {
      const row = rows[i];
      let cached = nodes.get(row.key);
      if (!cached || cached.source !== row.source || cached.stamp !== row.stamp) {
        format.innerHTML = row.view();
        const el = format.content.firstElementChild;
        if (!el) continue;
        if (cached?.el === cursor) cursor = el;
        cached?.el.replaceWith(el);
        cached = {el, source:row.source, stamp:row.stamp};
        changed = true;
      }
      const {el} = cached;
      if (el !== cursor) box.insertBefore(el, cursor);
      if (el.dataset.index !== String(i)) el.dataset.index = i;
      cursor = el.nextElementSibling;
      next.set(row.key, cached);
      if (virtual && virtual.elementsCache.get(row.key) !== el) measure.push(el);
    }
    nodes = next;
    if (virtual && (retired || measure.length)) {
      virtual.measureElement(null);
      for (const el of measure) virtual.measureElement(el);
    }
    if (changed) afterPaint?.(box);
  }

  function options(lib) {
    const snapshot = rows;
    return {
      count:snapshot.length, getItemKey:i => snapshot[i].key,
      estimateSize:i => snapshot[i].height || 74, overscan:7,
      getScrollElement:() => box, anchorTo:'end', followOnAppend:'auto',
      observeElementRect:lib.observeElementRect, observeElementOffset:lib.observeElementOffset,
      scrollToFn:lib.elementScroll, initialOffset:box.scrollTop, scrollEndThreshold:76,
      onChange:schedule, initialRect:{height:box.clientHeight, width:box.clientWidth},
    };
  }

  let lib;
  function activate() {
    const stick = nearEnd(box);
    const before = readAnchor();
    virtual = new lib.Virtualizer(options(lib));
    cleanup = virtual._didMount();
    virtual._willUpdate();
    box.dataset.virtual = 'true';
    paint();
    if (stick) end();
    else if (before) restore(before);
  }

  function readAnchor() {
    const start = box.getBoundingClientRect().top;
    for (const [key, {el}] of nodes) {
      const bounds = el.getBoundingClientRect();
      if (bounds.bottom >= start && el.matches('article')) return {key, delta:bounds.top - start};
    }
  }

  function restore(anchor) {
    const el = nodes.get(anchor.key)?.el;
    if (!el) {
      const i = rows.findIndex(r => r.key === anchor.key);
      const offset = i >= 0 && virtual?.getOffsetForIndex(i,'start');
      if (offset) virtual.scrollToOffset(Math.max(0,offset[0]-anchor.delta));
      return;
    }
    const delta = el.getBoundingClientRect().top - box.getBoundingClientRect().top - anchor.delta;
    if (Math.abs(delta) < .5) return;
    if (virtual) virtual.scrollBy(delta);
    else box.scrollTop += delta;
  }

  function update(next, {stick = false, keepTop = false} = {}) {
    if (disposed) return;
    const follow = stick || (!keepTop && nearEnd(box));
    const anchor = !follow && (keepTop || !virtual) && readAnchor();
    const appended=follow&&rows.length&&rows.at(-1).key===next.at(-2)?.key
      &&next.at(-1)?.key!==rows.at(-1).key;
    rows = next;
    box.dataset.rows = String(rows.length);
    if (virtual) virtual.setOptions(options(lib));
    paint();
    virtual?._willUpdate();
    if (follow)end();
    else if(anchor)restore(anchor);
    if(appended)enterRow(nodes.get(rows.at(-1).key)?.el);
    if (!virtual && rows.length >= WINDOW_AT && !pending) {
      pending = true;
      loadVirtual().then(library => {
        pending = false;
        if (!library || disposed || rows.length < WINDOW_AT || virtual) return;
        lib = library;
        activate();
      });
    }
  }

  function end(smooth = false) {
    // Do not animate through thousands of unmeasured items.
    smooth = smooth && box.scrollHeight - box.scrollTop < box.clientHeight * 3;
    const behavior = smooth ? 'smooth' : 'instant';
    if (virtual) virtual.scrollToEnd({behavior:smooth ? 'smooth' : 'auto'});
    else box.scrollTo({top:box.scrollHeight, behavior});
  }

  function show(key, callback, missed) {
    const index = rows.findIndex(r => r.key === key);
    if (index < 0) return false;
    const reveal = () => {
      if (disposed) return;
      paint();
      const el = nodes.get(key)?.el;
      if (el) callback(el);
      else missed?.();
    };
    if (virtual) virtual.scrollToIndex(index, {align:'center', onSettled:reveal});
    else reveal();
    return true;
  }

  function destroy() {
    disposed = true;
    cancelAnimationFrame(scheduled);
    cleanup?.();
    nodes.clear();
    rows = [];
    delete box.dataset.virtual;
    box.replaceChildren();
  }
  return {update, show, destroy, end, readAnchor, atEnd:() => nearEnd(box)};
}
