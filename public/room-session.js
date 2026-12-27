const SESSION_KEY = 'voxora-session';
const DESKTOP_SESSION_KEY = 'veynelo-desktop-session';
const MAX_AGE_MS = 5 * 60_000;

export function rememberSession(state) {
  if (!state.selfId || !state.token || !state.roomId) return;
  const value = JSON.stringify({
    peerId: state.selfId,
    token: state.token,
    roomId: state.roomId,
    name: state.name,
    createdAt: state.roomCreatedAt,
    muted: Boolean(state.ptt || state.muted),
    listener: !state.localTrack,
    deafened: state.deafened,
    mutedBeforeDeafen: state.mutedBeforeDeafen,
    savedAt: Date.now()
  });
  try { sessionStorage.setItem(SESSION_KEY, value); } catch {}
  if (window.voxoraDesktop?.desktop) {
    try { localStorage.setItem(DESKTOP_SESSION_KEY, value); } catch {}
  }
}

export function readSession() {
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch {}
  if (saved?.peerId && saved?.token && saved?.roomId) {
    const age = Date.now() - Number(saved.savedAt);
    if (age >= 0 && age < MAX_AGE_MS) return saved;
    try { sessionStorage.removeItem(SESSION_KEY); } catch {}
  }
  if (!window.voxoraDesktop?.desktop) return null;
  try {
    saved = JSON.parse(localStorage.getItem(DESKTOP_SESSION_KEY));
    const age = Date.now() - Number(saved?.savedAt);
    if (saved?.peerId && saved?.token && saved?.roomId && age >= 0 && age < MAX_AGE_MS) return saved;
    localStorage.removeItem(DESKTOP_SESSION_KEY);
  } catch {}
  return null;
}

export function clearStoredSession() {
  try { sessionStorage.removeItem(SESSION_KEY); } catch {}
  if (window.voxoraDesktop?.desktop) {
    try { localStorage.removeItem(DESKTOP_SESSION_KEY); } catch {}
  }
}

export function restoredAudioState(saved, peer, pushToTalk) {
  const deafened = typeof saved.deafened === 'boolean' ? saved.deafened : Boolean(peer.deafened);
  return {
    muted: Boolean(pushToTalk || deafened || saved.listener || saved.muted !== false || peer.muted || peer.canSpeak === false),
    deafened,
    mutedBeforeDeafen: deafened && (Boolean(saved.listener) || saved.mutedBeforeDeafen !== false)
  };
}

// Spread reconnects after an outage, retaining a strictly bounded automatic retry window.
// Five promptly rejected attempts take 20–26 s, leaving time for a manual retry
// within the server's default 45 s disconnection grace period.
export const MAX_RECOVERY_ATTEMPTS = 5;
export function signalingRecoveryDelay(attempt, random = Math.random) {
  const base = Math.min(12000, 900 * 2 ** Math.min(4, Math.max(0, attempt)));
  return Math.round(base * (0.8 + 0.2 * random()));
}

// Keep only the latest outstanding update for one authenticated room session.
export function createRoomStateSender(send) {
  let active;
  const reset = () => {
    const previous = active;
    active = undefined;
    previous?.controller.abort();
  };
  async function flush(session) {
    while (active === session && session.pending) {
      const update = session.pending;
      session.pending = null;
      try { await send(update, session.controller.signal); } catch {}
    }
    session.running = false;
  }
  return {
    post(update) {
      const {peerId, token} = update;
      if (!peerId || !token) return;
      if (active?.peerId !== peerId || active?.token !== token) {
        reset();
        active = {peerId, token, controller:new AbortController(), pending:null, running:false};
      }
      active.pending = update;
      if (!active.running) {
        active.running = true;
        void flush(active);
      }
    },
    reset
  };
}
