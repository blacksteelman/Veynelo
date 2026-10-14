// 13.0 part Е: animated avatars (GIF, animated WebP) stand still and move only under the pointer. A still copy of the
// first frame is drawn once; the moving picture is shown while the pointer is over that person. Besides being calmer,
// a room with several animated avatars no longer decodes all of them all the time.
import {animatedKind} from './avatar-crop.js';
// Pure, unit-tested: is this data URL an animated picture?
export function isAnimatedDataUrl(src) {
  // only the head is looked at: an avatar may be a 20 MB picture
  const m = /^data:image\/(gif|webp);base64,([A-Za-z0-9+/=]{16,6000})/.exec(String(src || '').slice(0, 6100)); if (!m) return false;
  if (m[1] === 'gif') return true;   // a GIF chosen as an avatar is kept only when it moves (see avatar-crop.js)
  try { const bin = atob(m[2].slice(0, 5464)); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); return animatedKind(bytes) === 'webp'; } catch { return false; }
}
const HOSTS = '.field-person,.person-card,.avatar-stage,.avatar-wrap,.vox-profile-entry,.presence-person,.friend-link,.sidebar-profile-button,li,button';
export function installAvatarStill({doc = document} = {}) {
  const seen = new WeakSet(),observed=new WeakSet();
  const paused=()=>doc.hidden||globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches||/^(eco|off)$/.test(doc.documentElement.dataset.fx||'');
  const applyHost=host=>host?.classList.toggle('avatar-motion-off',Boolean(paused()));
  function freeze(img) {
    const src=img.getAttribute('src')||'';
    if (seen.has(img) || !(isAnimatedDataUrl(src)||/^\/api\/avatars\/[a-f0-9]{64}\.(gif|webp)$/.test(src))) return; seen.add(img);
    const paint = () => {
      if (!img.isConnected || !img.naturalWidth) return;
      const still = doc.createElement('canvas'); still.className = 'avatar-still'; still.setAttribute('aria-hidden', 'true');
      const side = Math.min(256, Math.max(64, Math.round(Math.max(img.clientWidth, img.clientHeight, 48) * 2)));
      const k = Math.max(side / img.naturalWidth, side / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k;
      still.width = side; still.height = side;
      try { still.getContext('2d').drawImage(img, (side - w) / 2, (side - h) / 2, w, h); } catch { return; }
      img.dataset.animated = '1'; img.before(still);
      const host=img.closest(HOSTS)||img.parentElement;host?.setAttribute('data-has-animated','1');applyHost(host);
    };
    if (img.complete && img.naturalWidth) paint(); else img.addEventListener('load', paint, {once: true});
  }
  const scan = root => { if (![1,11].includes(root.nodeType)) return; if (root.tagName === 'IMG') freeze(root); else root.querySelectorAll?.('img').forEach(freeze);
    if(root.shadowRoot){observe(root.shadowRoot);scan(root.shadowRoot);}
    for(const node of root.querySelectorAll?.('*')||[])if(node.shadowRoot){observe(node.shadowRoot);scan(node.shadowRoot);}
    root.querySelectorAll?.('[data-has-animated]').forEach(applyHost);
  };
  function observe(root){if(observed.has(root))return;observed.add(root);new MutationObserver(records => { for (const r of records) { if (r.type === 'attributes') { seen.delete(r.target); r.target.previousElementSibling?.classList?.contains('avatar-still') && r.target.previousElementSibling.remove(); delete r.target.dataset.animated; freeze(r.target); } else for (const n of r.addedNodes) scan(n); } }).observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});}
  observe(doc.body);
  scan(doc.body);
  let last=Boolean(paused());const sync=()=>{const next=Boolean(paused());if(last!==next){last=next;scan(doc.body);}};
  globalThis.addEventListener('focus',sync);globalThis.addEventListener('blur',sync);doc.addEventListener('visibilitychange',sync);
  globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener('change',sync);
  new MutationObserver(sync).observe(doc.documentElement,{attributes:true,attributeFilter:['data-fx','data-activity']});
}
