// Server 17.0.41 issues message IDs and does not deduplicate an extra clientMessageId.
// Treat its HTTP response and its SSE event as two witnesses of the same operation.
export const visibleMessage = m => Boolean(m?.id && (m.text || m.image || m.files?.length));

export function ordered(messages, limit = Infinity) {
  const byId = new Map();
  for (const m of messages || []) {
    if (!visibleMessage(m)) continue;
    const previous = byId.get(m.id);
    if (!previous || (Number(m.editedAt) || 0) >= (Number(previous.editedAt) || 0)) byId.set(m.id, m);
  }
  // Stable sorting preserves the server's order for the same millisecond.
  const result = [...byId.values()].sort((x,y) => x.at - y.at);
  return result.length > limit ? result.slice(-limit) : result;
}

export function mergeHistory(previous, page, {older = false, more = false, changes = new Map()} = {}) {
  const index = new Map(page.map(m => [m.id,m]));
  const overlap = more && page.length > 0 && previous.some(m => index.has(m.id));
  // A discontinuous window needs another cursor instead of concealing a missing range.
  const retained = older ? previous : overlap ? previous.filter(m => m.at < page[0].at) : [];
  for (const m of retained) if (!index.has(m.id)) index.set(m.id,m);
  for (const [id, event] of changes) {
    if (!event.message) index.delete(id);
    else if (event.insert || index.has(id)) index.set(id, event.message);
  }
  return ordered(index.values());
}

function fileIds(files = []) {
  return (files || []).map(item => typeof item === 'string' ? item : item.id);
}

export function fingerprint({text, replyToId, replyTo, files, image, messageId}) {
  return JSON.stringify([messageId || '', String(text || '').replace(/\r/g,'').trim(),
    replyToId || replyTo?.id || '', fileIds(files), Boolean(image)]);
}

// Optional protection in the local guarded host. The original 17.0.41
// ignores the header, so history confirmation remains the first line of defence.
// Only one attempt can reuse a receipt. Neither the body nor its UUID is logged,
// put in localStorage or shared with another conversation or browser session.
const receipts = new WeakMap();
const sendRoute = /^\/api\/(?:chat|(?:channels|group|dm)\/[^/?#]+)\/send$/;
export function operationId(source = globalThis.crypto) {
  if (typeof source?.randomUUID === 'function') return source.randomUUID();
  if (!source?.getRandomValues) return '';
  const bytes = source.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  return Array.from(bytes, (value,i) => ([4,6,8,10].includes(i) ? '-' : '') + value.toString(16).padStart(2,'0')).join('');
}
export function postHeaders(path, wireBody, attempt) {
  const headers = {'Content-Type':'application/json'};
  if (!attempt || attempt.editId || !sendRoute.test(path) || typeof wireBody !== 'string') return headers;
  let entry = receipts.get(attempt);
  // Rotated credentials, an altered attachment or a name change also count as
  // a different request to the server, even when the visible draft is unchanged.
  if (!entry || entry.path !== path || entry.body !== wireBody) {
    entry = {path,body:wireBody,operation:operationId()};
    if (entry.operation) receipts.set(attempt, entry);
  }
  if (entry.operation) headers['X-Veynelo-Operation'] = entry.operation;
  return headers;
}

export function prepareAttempt(payload, history) {
  const last = history.at(-1);
  const at = Number(last?.at) || 0;
  return {
    signature: fingerprint(payload),
    editId: payload.messageId || '',
    text: String(payload.text || '').trim(),
    at,
    before: new Set(history.filter(m => m.at >= at).map(m => m.id)),
    tail: last?.id,
    uncertain: false,
  };
}

// Ignore a stale page, somebody with our display name, or an identical *earlier* send.
// A match prevents a duplicate. Absent a server-side idempotency key, this is not
// exactly-once delivery. Retrying always needs an explicit user action.
export function findConfirmation(attempt, messages, isOwner) {
  if (!attempt) return;
  return messages.find(m => {
    if (!m?.id || !isOwner(m)) return false;
    if (attempt.editId) return m.id === attempt.editId && m.text === attempt.text;
    return m.at >= attempt.at && !attempt.before.has(m.id) && fingerprint(m) === attempt.signature;
  });
}

export function canVerify(attempt, page, more) {
  if (!more) return true;
  if (attempt.editId) return page.some(m => m.id === attempt.editId);
  return Boolean(attempt.tail && page.some(m => m.id === attempt.tail));
}

export function uncertain(error) {
  return Boolean(error?.network || error?.status >= 500 || error?.name === 'TimeoutError' ||
                 error instanceof TypeError || error?.unconfirmed);
}

export const deliveryUnknown = 'Сервер не подтвердил отправку. Перед повтором проверим историю.';
export const verificationFailed = 'Не удалось сверить историю. Проверь подключение и повтори проверку.';
export const offlineDraft = 'Нет подключения. Сообщение осталось в черновике.';
export const changedDraft = 'Черновик изменён. Проверь текст перед отправкой.';
export const unconfirmed = () => Object.assign(new Error(deliveryUnknown), {unconfirmed:true});

// Message IDs are immutable on .41. An HTTP receipt can arrive after the
// sender's second device has edited the same message, or after moderation
// has removed it. Only retain IDs within the current conversation, no text.
export function createDeliveryOrder(limit=2048) {
  const removed=new Set();
  function hide(id) {
    if(!id||removed.has(id))return;
    if(removed.size>=limit)removed.delete(removed.values().next().value);
    removed.add(id);
  }
  function accepts(message,previous) {
    if (!message?.id||removed.has(message.id))return false;
    if (!previous)return true;
    if (previous.id!==message.id)return false;
    const revision=(Number(message.editedAt)||0)-(Number(previous.editedAt)||0);
    if(revision!==0)return revision>0;
    return (Number(message.edits)||0)>=(Number(previous.edits)||0);
  }
  return {hide,accepts,clear:()=>removed.clear()};
}
