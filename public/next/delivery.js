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
