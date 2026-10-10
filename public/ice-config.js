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
