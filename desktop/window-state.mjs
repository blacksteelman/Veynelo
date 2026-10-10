// Size and place of the main window, remembered separately for every monitor: the window comes back to the monitor
// it was on, with the size it had there; if that monitor is gone it opens on the main one. Pure functions.
const MIN_W = 900, MIN_H = 640;
const num = v => Number.isFinite(v);

// saved: {last, maximized, displays: {[id]: {x,y,width,height}}}; older versions stored one flat {x,y,width,height}.
export function normalizeWindowState(value) {
  const v = value && typeof value === 'object' ? value : {};
  if (v.displays && typeof v.displays === 'object') {
    const displays = {};
    for (const [id, b] of Object.entries(v.displays).slice(0, 12)) if (b && num(b.width) && num(b.height)) displays[id] = { x: num(b.x) ? b.x : undefined, y: num(b.y) ? b.y : undefined, width: b.width, height: b.height };
    return { last: String(v.last || ''), maximized: v.maximized === true, displays };
  }
  if (num(v.width) && num(v.height)) return { last: 'legacy', maximized: false, displays: { legacy: { x: num(v.x) ? v.x : undefined, y: num(v.y) ? v.y : undefined, width: v.width, height: v.height } } };
  return { last: '', maximized: false, displays: {} };
}
// displays: [{id, workArea:{x,y,width,height}}]. Returns bounds that are fully usable on an existing display.
export function pickWindowBounds(saved, displays, primaryId) {
  const state = normalizeWindowState(saved), byId = new Map(displays.map(d => [String(d.id), d]));
  const primary = byId.get(String(primaryId)) || displays[0];
  let display = byId.get(state.last), bounds = display && state.displays[state.last];
  if (!bounds && state.displays.legacy) {   // an old file: find the display the remembered corner is on
    bounds = state.displays.legacy;
    display = displays.find(d => num(bounds.x) && num(bounds.y) && bounds.x >= d.workArea.x - 20 && bounds.x < d.workArea.x + d.workArea.width && bounds.y >= d.workArea.y - 20 && bounds.y < d.workArea.y + d.workArea.height) || primary;
  }
  if (!bounds || !display) { display = primary; bounds = state.displays[String(primary?.id)] || null; }
  const area = display?.workArea || { x: 0, y: 0, width: 1280, height: 800 };
  const width = Math.round(Math.max(MIN_W, Math.min(area.width, bounds?.width || 1280))), height = Math.round(Math.max(MIN_H, Math.min(area.height, bounds?.height || 800)));
  let x = num(bounds?.x) ? bounds.x : area.x + (area.width - width) / 2, y = num(bounds?.y) ? bounds.y : area.y + (area.height - height) / 2;
  x = Math.round(Math.max(area.x, Math.min(area.x + area.width - width, x))); y = Math.round(Math.max(area.y, Math.min(area.y + area.height - height, y)));
  return { x, y, width, height, maximized: state.maximized };
}
// Remember where the window is now. A maximised window keeps its last normal size and only sets the flag.
export function storeWindowBounds(saved, bounds, displayId, maximized = false) {
  const state = normalizeWindowState(saved); delete state.displays.legacy;
  const id = String(displayId);
  if (!maximized && bounds && num(bounds.width) && num(bounds.height)) state.displays[id] = { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height };
  return { last: id, maximized: Boolean(maximized), displays: state.displays };
}
