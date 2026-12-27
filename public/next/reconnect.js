// A bounded backoff per connection. Jitter is for reconnect scheduling only.
export function reconnectDelay(attempt, random = Math.random) {
  const base = Math.min(25000, 600 * 2 ** Math.max(0, Math.min(6, attempt)));
  return Math.round(base * (0.8 + random() * 0.4));
}

export function reconnectQueue(connect) {
  let timer = 0, attempts = 0;
  function stop() { clearTimeout(timer); timer = 0; }
  function reset() { stop(); attempts = 0; }
  function schedule() {
    if (timer || !navigator.onLine) return;
    timer = setTimeout(() => { timer = 0; connect(); }, reconnectDelay(attempts++));
  }
  return {reset, schedule, stop};
}
