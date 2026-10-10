// VEYNELO's own notifications outside the app: a small always-on-top card in the corner of the screen, drawn in the
// look of the current theme (instead of the generic Windows toast). No focus stealing, click opens what it is about,
// up to three cards stack upwards and each leaves by itself.
// notificationHtml() is pure and tested on its own (tests/notify-window.mjs).

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));
const hexColor = (value, fallback) => (/^#[\da-f]{6}$/i.test(String(value || '')) ? String(value).toLowerCase() : fallback);
export const NOTIFY_THEMES = ['glass', 'neon', 'hearth', 'graphite', 'slate', 'ink', 'warm', 'terminal', 'zone', 'olive'];
export const NOTIFY_CORNERS = ['bottom-right', 'bottom-left', 'top-right', 'top-left'];
export const NOTIFY_SIZE = {width: 372, height: 96, gap: 10, margin: 18};
// The card (360×84) keeps its place on the screen; the window around it is larger so that the shadow is not cut by the
// window edge (it used to be: a square shadow around a rounded card). Shadows must fit: 12 px up, 18 px sideways, 22 px down.
export const NOTIFY_SHADOW = {top: 12, side: 18, bottom: 22};
export const NOTIFY_WINDOW = {width: NOTIFY_SIZE.width - 12 + NOTIFY_SHADOW.side * 2, height: NOTIFY_SIZE.height - 12 + NOTIFY_SHADOW.top + NOTIFY_SHADOW.bottom, dx: NOTIFY_SHADOW.side - 6, dy: NOTIFY_SHADOW.top - 6};

// Looks. Each returns the CSS of the card; text colours keep at least 4.5:1 on their background.
function themeCss(theme, light, accent) {
  if (theme === 'terminal') {
    const ink = light ? '#0d3a1a' : '#8dffae', line = light ? '#0d6b2c' : '#39ff7a', bg = light ? '#eef7e8' : '#020b04';
    return `.card{background:${bg};border:1px solid ${line};color:${ink};font-family:"Cascadia Mono",Consolas,"Lucida Console",monospace;${light ? '' : `box-shadow:0 0 12px ${line}44,inset 0 0 22px ${line}14;`}}
      .card::before{content:'';position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(0deg,${light ? '#0d3a1a0a' : '#39ff7a0d'} 0 1px,transparent 1px 3px)}
      .title{color:${line};text-transform:uppercase;letter-spacing:.06em}.title::before{content:'> '}.mark{border:1px solid ${line};color:${line};border-radius:0;background:transparent}.x{color:${line}}`;
  }
  if (theme === 'zone') return `.card{background:linear-gradient(#1c2027,#12151a);border:1px solid #59626d;border-radius:3px;color:#d6dade;font-family:"Segoe UI",Arial,sans-serif;box-shadow:0 0 0 2px #0b0d10,0 6px 14px #000b}
      .title{color:#e8a33a;font-weight:600}.title::before{content:'';display:inline-block;width:7px;height:7px;margin-right:7px;background:#46b04a;box-shadow:inset 0 0 0 1px #1d4d20;vertical-align:1px}
      .mark{border-radius:2px;background:#232830;border:1px solid #59626d;color:#e8a33a}.x{color:#8f979f}`;
  if (theme === 'olive') return `.card{background:#4c5844;border:1px solid;border-color:#8c9a80 #282e23 #282e23 #8c9a80;border-radius:0;color:#dfe5d8;font-family:Tahoma,Verdana,sans-serif;box-shadow:1px 1px 0 #000,0 6px 14px #0009}
      .title{color:#e6d870;font-weight:700;text-transform:uppercase;letter-spacing:.04em;font-size:12px}.mark{border-radius:0;background:#3e4637;border:1px solid;border-color:#282e23 #8c9a80 #8c9a80 #282e23;color:#c4b550}.x{color:#a0aa95}`;
  if (theme === 'neon') {
    const bg = light ? '#fbf2ff' : '#170935', ink = light ? '#2a0845' : '#fdf3ff';
    return `.card{background:${bg};border:1px solid #ff2fb3;border-radius:14px;color:${ink};font-family:"Segoe UI",Arial,sans-serif;box-shadow:0 0 0 1px #2fe6ff55,0 0 14px #ff2fb355,0 6px 16px #0008}
      .title{color:${light ? '#a3126f' : '#ff7fd2'};font-weight:700}.mark{background:linear-gradient(135deg,#ff2fb3,#2fe6ff);color:#1a0530;border-radius:10px}.x{color:${light ? '#6b3d8f' : '#c9b6ff'}}`;
  }
  const palette = {
    glass: light ? ['#ffffff', '#1c1530', '#4d4466', '#1c153026'] : ['#1d1433', '#ffffff', '#d9d0ee', '#ffffff2e'],
    hearth: light ? ['#fffcf8', '#2a221c', '#6c6056', '#2a221c26'] : ['#1b1714', '#f2ebe3', '#b8ab9e', '#ffffff24'],
    graphite: light ? ['#ffffff', '#1c273a', '#536077', '#1b315426'] : ['#151920', '#edf0f7', '#a9b3c4', '#ffffff24'],
    slate: light ? ['#ffffff', '#1a2a30', '#4f6168', '#1a2a3026'] : ['#1d2830', '#e9f0f3', '#a9b9c4', '#ffffff24'],
    ink: light ? ['#ffffff', '#161f2e', '#4f5c72', '#161f2e26'] : ['#101620', '#e8eef8', '#a8b5c7', '#ffffff22'],
    warm: light ? ['#fffdfa', '#2b231e', '#6b5f55', '#2b231e26'] : ['#272321', '#f3ece6', '#c2b4a9', '#ffffff24'],
  };
  const [bg, ink, soft, line] = palette[theme] || palette.glass;
  return `.card{background:${bg};border:1px solid ${line};border-radius:16px;color:${ink};font-family:"Segoe UI",Arial,sans-serif;box-shadow:0 6px 16px #0008}
      .card::after{content:'';position:absolute;left:0;top:14px;bottom:14px;width:3px;border-radius:0 3px 3px 0;background:${accent}}
      .title{font-weight:650}.body{color:${soft}}.mark{background:${accent};color:#1a1020;border-radius:11px}.x{color:${soft}}`;
}

// A whole page for one card. All text is escaped; the theme and accent are checked against allow-lists.
export function notificationHtml({title = 'VEYNELO', body = '', theme = 'glass', scheme = 'dark', accent = '#ff8a5c'} = {}) {
  const look = NOTIFY_THEMES.includes(theme) ? theme : 'glass', light = scheme === 'light' && !['zone', 'olive'].includes(look);
  const color = hexColor(accent, '#ff8a5c'), initial = esc((String(title).trim()[0] || 'V').toUpperCase());
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>VEYNELO notification</title><style>
html,body{margin:0;height:100%;background:transparent;overflow:hidden;user-select:none;-webkit-user-select:none}
.card{position:absolute;inset:${NOTIFY_SHADOW.top}px ${NOTIFY_SHADOW.side}px ${NOTIFY_SHADOW.bottom}px;box-sizing:border-box;display:grid;grid-template-columns:minmax(0,1fr) 18px;gap:10px;align-items:center;padding:12px 12px 12px 16px;overflow:hidden;animation:in .22s ease-out both}
.open{display:grid;grid-template-columns:38px minmax(0,1fr);gap:12px;align-items:center;min-width:0;color:inherit;text-decoration:none;cursor:pointer}
.mark{width:38px;height:38px;display:grid;place-items:center;font:700 16px/1 inherit}
.text{min-width:0;display:grid;gap:3px}
.title{font-size:14px;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.body{font-size:13px;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word}
.x{align-self:start;font:400 16px/1 Arial,sans-serif;text-decoration:none;cursor:pointer;opacity:.8}
.x:hover{opacity:1}
@keyframes in{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.card{animation:none}}
${themeCss(look, light, color)}
</style></head><body data-theme="${look}" data-scheme="${light ? 'light' : 'dark'}">
<div class="card"><a class="open" href="voxora-notify://open" draggable="false"><span class="mark" aria-hidden="true">${initial}</span><span class="text"><span class="title">${esc(title)}</span><span class="body">${esc(body)}</span></span></a><a class="x" href="voxora-notify://close" draggable="false" aria-label="Закрыть">×</a></div>
</body></html>`;
}

// Electron side. `deps` = {BrowserWindow, screen}; onOpen(payload) runs when a card is clicked.
export function createNotifier({BrowserWindow, screen}, {onOpen = () => {}, lifetime = 6500, limit = 3} = {}) {
  const cards = []; let corner = 'bottom-right';
  const place = () => {
    const area = screen.getPrimaryDisplay().workArea, right = !corner.endsWith('left'), bottom = !corner.startsWith('top');
    cards.forEach((card, index) => {
      if (card.win.isDestroyed()) return;
      const step = index * (NOTIFY_SIZE.height + NOTIFY_SIZE.gap);
      const x = right ? area.x + area.width - NOTIFY_SIZE.width - NOTIFY_SIZE.margin : area.x + NOTIFY_SIZE.margin;
      const y = bottom ? area.y + area.height - NOTIFY_SIZE.margin - NOTIFY_SIZE.height - step : area.y + NOTIFY_SIZE.margin + step;
      card.win.setBounds({x: x - NOTIFY_WINDOW.dx, y: y - NOTIFY_WINDOW.dy, width: NOTIFY_WINDOW.width, height: NOTIFY_WINDOW.height});
    });
  };
  const drop = card => { clearTimeout(card.timer); const at = cards.indexOf(card); if (at >= 0) cards.splice(at, 1); if (!card.win.isDestroyed()) card.win.destroy(); place(); };
  function show(payload = {}) {
    if (NOTIFY_CORNERS.includes(payload.corner)) corner = payload.corner;
    const life = Math.max(2000, Math.min(15000, Number(payload.lifetime) || lifetime));
    while (cards.length >= limit) drop(cards[cards.length - 1]);            // the oldest card (top of the stack) leaves
    const win = new BrowserWindow({width: NOTIFY_WINDOW.width, height: NOTIFY_WINDOW.height, show: false, frame: false, transparent: true, resizable: false, movable: false,
      minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, focusable: false, hasShadow: false, title: 'VEYNELO notification',
      webPreferences: {sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false}});
    win.setAlwaysOnTop(true, 'screen-saver'); win.setVisibleOnAllWorkspaces?.(true, {visibleOnFullScreen: true});
    const card = {win, payload, timer: 0};
    // The card has two "links": open and close. Nothing else may be navigated to or opened.
    win.webContents.on('will-navigate', (event, url) => { event.preventDefault(); const open = url.startsWith('voxora-notify://open'); drop(card); if (open) onOpen(payload); });
    win.webContents.setWindowOpenHandler(() => ({action: 'deny'}));
    cards.unshift(card); place();
    win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(notificationHtml(payload))).then(() => { if (!win.isDestroyed()) win.showInactive(); }).catch(() => drop(card));
    card.timer = setTimeout(() => drop(card), life);
    return card;
  }
  return {show, closeAll: () => [...cards].forEach(drop), count: () => cards.length, windows: () => cards.map(c => c.win)};
}
