// 14.0 Е1: what Enter does in a chat field. 'enter' (default): Enter sends, Shift+Enter is a new line.
// 'ctrl': Enter is a new line, Ctrl+Enter (or ⌘+Enter) sends.
export const ENTER_KEY = 'voxora-enter-send';
export function enterMode(raw) { return raw === 'ctrl' ? 'ctrl' : 'enter'; }
export function sendsNow(event, mode = 'enter') {
  if (!event || event.key !== 'Enter' || event.isComposing) return false;
  return enterMode(mode) === 'ctrl' ? Boolean(event.ctrlKey || event.metaKey) : !event.shiftKey;
}
export function storedEnterMode(storage = globalThis.localStorage) { try { return enterMode(storage?.getItem(ENTER_KEY)); } catch { return 'enter'; } }
