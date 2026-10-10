// Game overlay: a small transparent always-on-top window that shows who is in the call and who is talking.
// Clicks pass through to the game; it is shown only while VEYNELO itself is not focused.
// Works over windowed and borderless-fullscreen games (exclusive fullscreen draws over every window on Windows).
import { BrowserWindow, screen } from 'electron';
import path from 'node:path';

const clean = (v, n = 32) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
const CORNERS = new Set(['top-left', 'top-right', 'bottom-left', 'bottom-right']);

export function createOverlay({ dir, getMainWindow }) {
  let win = null, state = { enabled: false, corner: 'top-left', title: '', people: [] }, ready = false;
  const size = () => ({ width: 270, height: Math.min(520, 46 + Math.max(1, state.people.length) * 42) });
  function place() {
    if (!win) return;
    const area = screen.getPrimaryDisplay().workArea, { width, height } = size(), m = 16;
    const x = state.corner.endsWith('right') ? area.x + area.width - width - m : area.x + m;
    const y = state.corner.startsWith('bottom') ? area.y + area.height - height - m : area.y + m;
    win.setBounds({ x: Math.round(x), y: Math.round(y), width, height });
  }
  function ensure() {
    if (win && !win.isDestroyed()) return win;
    win = new BrowserWindow({
      width: 260, height: 120, show: false, frame: false, transparent: true, resizable: false, movable: false, focusable: false,
      skipTaskbar: true, alwaysOnTop: true, hasShadow: false, backgroundColor: '#00000000', title: 'VEYNELO overlay',
      webPreferences: { preload: path.join(dir, 'overlay-preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false }
    });
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setIgnoreMouseEvents(true);
    win.setVisibleOnAllWorkspaces?.(true, { visibleOnFullScreen: true });
    ready = false;
    win.webContents.once('did-finish-load', () => { ready = true; push(); });
    win.loadFile(path.join(dir, 'overlay.html'));
    win.on('closed', () => { win = null; ready = false; });
    return win;
  }
  function push() { if (win && ready) win.webContents.send('overlay-state', state); }
  function shouldShow() {
    const main = getMainWindow();
    return state.enabled && state.people.length > 0 && !(main && !main.isDestroyed() && main.isFocused() && main.isVisible() && !main.isMinimized());
  }
  function refresh() {
    if (!shouldShow()) { if (win && win.isVisible()) win.hide(); return; }
    ensure(); place(); push();
    if (!win.isVisible()) win.showInactive();
  }
  function set(value = {}) {
    const ACCENTS = ['violet', 'blue', 'cyan', 'green', 'amber', 'rose'];
    const people = Array.isArray(value.people) ? value.people.slice(0, 12).map(p => ({ name: clean(p?.name), speaking: Boolean(p?.speaking), muted: Boolean(p?.muted), deafened: Boolean(p?.deafened), self: Boolean(p?.self),
      accent: ACCENTS.includes(p?.accent) ? p.accent : 'violet', level: Math.max(0, Math.min(1, Number(p?.level) || 0)),
      avatar: typeof p?.avatar === 'string' && p.avatar.length < 120000 && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(p.avatar) ? p.avatar : '' })).filter(p => p.name) : [];
    state = { enabled: value.enabled === true, corner: CORNERS.has(value.corner) ? value.corner : 'top-left', title: clean(value.title, 40), people };
    refresh();
    return true;
  }
  function destroy() { if (win && !win.isDestroyed()) win.destroy(); win = null; }
  return { set, refresh, destroy, window: () => win, state: () => state };
}
