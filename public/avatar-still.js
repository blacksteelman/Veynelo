// Keep a still frame for reduced motion, background tabs, and avatar surfaces that animate on interaction.
import {animatedKind} from './avatar-crop.js';
// Pure, unit-tested: is this data URL an animated picture?
export function isAnimatedDataUrl(src) {
  // only the head is looked at: an avatar may be a 20 MB picture
  const m = /^data:image\/(gif|webp);base64,([A-Za-z0-9+/=]{16,6000})/.exec(String(src || '').slice(0, 6100)); if (!m) return false;
  if (m[1] === 'gif') return true;   // a GIF chosen as an avatar is kept only when it moves (see avatar-crop.js)
  try { const bin = atob(m[2].slice(0, 5464)); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); return animatedKind(bytes) === 'webp'; } catch { return false; }
}
const HOSTS = '.r15-av,.h15-av,.field-person,.person-card,.avatar-stage,.avatar-wrap,.vox-profile-entry,.presence-person,.friend-link,.sidebar-profile-button,li,button';
export function installAvatarStill({doc = document, inCall = () => false} = {}) {
  const images = new WeakMap(), observed = new WeakSet();
  const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const paused = () => doc.hidden || doc.documentElement.dataset.background === '1' || reducedMotion?.matches ||
    doc.documentElement.dataset.motion === 'off' || /^(eco|off)$/.test(doc.documentElement.dataset.fx || '');
  const applyHost = host => {
    if (!host) return;
    const off = Boolean(paused());
    host.classList.toggle('avatar-motion-off', off);
    host.toggleAttribute('data-avatar-live', !off && (inCall() || Boolean(host.closest('.studio-hero'))));
  };
  function freeze(img) {
    const src = img.getAttribute('src') || '';
    const previous = images.get(img);
    if (previous?.src === src) return;
    if (previous?.still) { previous.still.remove(); previous.still.width=0; previous.still.height=0; }
    delete img.dataset.animated;
    const image = {src, still:null};
    images.set(img, image);
    if (!(isAnimatedDataUrl(src) || /^\/api\/avatars\/[a-f0-9]{64}\.(gif|webp)$/.test(src))) return;
    const paint = () => {
      if (images.get(img) !== image || img.getAttribute('src') !== src || !img.naturalWidth) return;
      if (!img.isConnected) { images.delete(img); return; }
      const still = doc.createElement('canvas'); still.className = 'avatar-still'; still.setAttribute('aria-hidden', 'true');
      const side = Math.min(256, Math.max(64, Math.round(Math.max(img.clientWidth, img.clientHeight, 48) * 2)));
      const k = Math.max(side / img.naturalWidth, side / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k;
      still.width = side; still.height = side;
      try { still.getContext('2d').drawImage(img, (side - w) / 2, (side - h) / 2, w, h); } catch { return; }
      image.still = still;
      img.dataset.animated = '1'; img.before(still);
      const host=img.closest(HOSTS)||img.parentElement;host?.setAttribute('data-has-animated','1');applyHost(host);
    };
    if (img.complete && img.naturalWidth) paint(); else img.addEventListener('load', paint, {once: true});
  }
  // Only the owner panel and music card create shadow roots. Avoid walking
  // every descendant in a long message or a rebuilt participant list.
  const scan = root => { if (![1,11].includes(root.nodeType)) return; if (root.tagName === 'IMG') freeze(root); else root.querySelectorAll?.('img').forEach(freeze);
    if(root.shadowRoot){observe(root.shadowRoot);scan(root.shadowRoot);}
    for(const node of root.querySelectorAll?.('.o15-shell,veynelo-music-card')||[])if(node.shadowRoot){observe(node.shadowRoot);scan(node.shadowRoot);}
    root.querySelectorAll?.('[data-has-animated]').forEach(applyHost);
  };
  function observe(root) {
    if (observed.has(root)) return;
    observed.add(root);
    new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'attributes' && record.target.tagName === 'IMG') freeze(record.target);
        for (const node of record.addedNodes) scan(node);
      }
    }).observe(root, {childList:true, subtree:true, attributes:true, attributeFilter:['src']});
  }
  observe(doc.body);
  scan(doc.body);
  let last = '';
  const sync = () => {
    const next = String(Boolean(paused())) + String(Boolean(inCall()));
    if (last !== next) { last = next; scan(doc.body); }
  };
  globalThis.addEventListener('focus',sync);globalThis.addEventListener('blur',sync);doc.addEventListener('visibilitychange',sync);
  reducedMotion?.addEventListener('change',sync);
  new MutationObserver(sync).observe(doc.documentElement,{attributes:true,attributeFilter:['data-fx','data-motion','data-activity','data-voice-call','data-background']});
}
