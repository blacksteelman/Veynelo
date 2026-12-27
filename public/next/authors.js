// A message author is a device member ID. The same account may have several.
// Never grant edit controls based solely on an equal display name. The authoritative
// permission check remains the server's, including when it revokes a linked device.
export function createAuthors(lookup, repaint) {
  const known = new Set(), pending = new Set(), checked = new Map();
  let account = null;
  function update(value) {
    if ((value?.id || '') === (account?.id || '')) return;
    account = value?.id ? {id:value.id, name:value.name} : null;
    known.clear();
    checked.clear();
    pending.clear();
  }
  function remember(id, owner) {
    if (!account || !id || owner !== account.id || known.has(id)) return;
    known.add(id);
    if (known.size > 32) known.delete(known.values().next().value);
    repaint();
  }
  function scan(messages, device, direct = false) {
    if (!account) return;
    const expected = account.id;
    let count = 0;
    for (let i = messages.length - 1; i >= 0 && count < 4 && pending.size < 4; i--) {
      const {peerId:id, name, accountId} = messages[i];
      if (accountId) continue; // No redundant request when the server resolved the account.
      if (!id || id === device || known.has(id) || pending.has(id) || checked.has(id)) continue;
      if (!direct && name !== account.name) continue;
      pending.add(id);
      count++;
      lookup(id).then(result => {
        if (expected !== account?.id) return;
        checked.set(id,true);
        if (checked.size > 128) checked.delete(checked.keys().next().value);
        remember(id,result.account?.id);
      }).catch(() => {}).finally(() => { if (expected === account?.id) pending.delete(id); });
    }
  }
  function mine(message,device) {
    if (!message) return false;
    // A shared device can be linked to a different account.
    if (message.accountId) return Boolean(account && account.id === message.accountId);
    return message.peerId === device || known.has(message.peerId);
  }
  return {update,scan,remember,mine,has:id=>known.has(id)};
}
