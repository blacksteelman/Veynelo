// WebView2 document-start script in the top-level lab page only.
// The original .41 client's voxoraDesktop object is never replaced.
(() => {
  'use strict';
  if (window !== window.top || location.origin !== '@@ORIGIN@@' || window.veyneloLab) return;
  let handler, previous;
  const allowed = new Set(['toggle-mute','toggle-deafen','show-chat','leave','system-resume']);
  Object.defineProperty(window,'veyneloLab',{value:Object.freeze({
    onAction(fn) { if (!handler && typeof fn === 'function') handler = fn; },
    dispatch(action) { if (allowed.has(action)) handler?.(action); },
    state(joined, muted, deafened, ptt, participants, unread) {
      const json = JSON.stringify({
        joined: !!joined, muted: !!muted, deafened: !!deafened, ptt: !!ptt,
        participants: Math.min(10000,Math.max(0,participants|0)),
        unread: Math.min(999,Math.max(0,unread|0))
      });
      if (json === previous || !window.ipc?.postMessage) return;
      try { window.ipc.postMessage(json); previous = json; } catch {}
    }
  })});
})();
