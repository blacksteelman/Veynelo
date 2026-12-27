// ICE credential lifetime. TURN REST credentials expire; a live call must renew
// them before ICE restarts or new peers need the relay path.
export const DEFAULT_ICE_TTL_MS=3600_000;
export function iceTtlMs(seconds){const n=Number(seconds);return Number.isFinite(n)&&n>0?Math.max(60,Math.min(86_400,n))*1000:DEFAULT_ICE_TTL_MS;}
// Renew at ~55% of the lifetime (never sooner than 30 s) so one failed attempt still has time to retry.
export function iceRefreshDelay(ttl,issuedAt,now=Date.now()){return Math.max(30_000,Math.round(issuedAt+ttl*.55-now));}
export function iceCredentialsStale(ttl,issuedAt,now=Date.now()){return !issuedAt||now-issuedAt>=ttl*.8;}
export function candidateType(candidate){
  const direct=String(candidate?.type||'').toLowerCase();if(direct)return direct;
  return String(candidate?.candidate||candidate||'').match(/\styp\s(host|srflx|relay|prflx)\b/i)?.[1]?.toLowerCase()||'';
}
// Relay transport as the browser reports it: udp, tcp or tls (TURN over TLS).
export function relayTransport(candidate){
  const relay=String(candidate?.relayProtocol||'').toLowerCase();if(relay)return relay;
  return String(candidate?.protocol||'').toLowerCase()||'';
}

// Share a refresh only within the current room session.
export function createIceRefresher({session, load, apply}) {
  let pending;
  return {
    refresh() {
      const token = session();
      if (!token) return Promise.resolve();
      if (pending?.token === token) return pending.promise;
      const request = {token, controller:new AbortController()};
      pending = request;
      const current = () => pending === request && session() === token;
      request.promise = Promise.resolve().then(async () => {
        if (!current()) return;
        try {
          const data = await load(request.controller.signal);
          if (current()) apply(data);
        } catch (error) {
          if (current()) throw error;
        }
      }).finally(() => {
        if (pending === request) pending = undefined;
      });
      return request.promise;
    },
    reset() {
      const request = pending;
      pending = undefined;
      request?.controller.abort();
    }
  };
}

export function createPeerSignalQueue() {
  const peers = new Map();
  return {
    enqueue(peerId, run, onError = () => {}) {
      let queue = peers.get(peerId);
      if (!queue) {
        queue = {tail:Promise.resolve()};
        peers.set(peerId, queue);
      }
      const current = () => peers.get(peerId) === queue;
      const task = queue.tail.then(() => {
        if (current()) return run(current);
      }).catch(error => {
        if (current()) onError(error);
      }).finally(() => {
        if (current() && queue.tail === task) peers.delete(peerId);
      });
      queue.tail = task;
      return task;
    },
    discard: peerId => peers.delete(peerId),
    clear: () => peers.clear()
  };
}

export async function sendIceCandidateWithRetry(send, isCurrent, wait = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  for (let attempt = 0; attempt < 3 && isCurrent(); attempt++) {
    try {
      await send();
      return;
    } catch {
      if (attempt < 2 && isCurrent()) await wait(600 * (attempt + 1));
    }
  }
}
