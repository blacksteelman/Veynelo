// The themed notification card (desktop/notify-window.mjs) as plain HTML: text is escaped, there is no script,
// only the two allowed links, unknown themes and colours fall back, every theme has its own look.
import assert from 'node:assert/strict';
import {notificationHtml, NOTIFY_THEMES, NOTIFY_SIZE} from '../desktop/notify-window.mjs';

const evil = notificationHtml({title: '<img src=x onerror=alert(1)>"\'', body: '</span><script>alert(1)</script>&', theme: 'zone'});
assert.ok(!/<script/i.test(evil), 'no script element at all');
assert.ok(!/<img/i.test(evil), 'markup in the title is text');
assert.ok(evil.includes('&lt;img src=x onerror=alert(1)&gt;&quot;&#39;'), 'title escaped');
assert.ok(evil.includes('&lt;/span&gt;&lt;script&gt;alert(1)&lt;/script&gt;&amp;'), 'body escaped');
assert.match(evil, /Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"/, 'strict CSP');
assert.deepEqual([...evil.matchAll(/href="([^"]+)"/g)].map(m => m[1]), ['voxora-notify://open', 'voxora-notify://close'], 'only the open and close links');

for (const theme of NOTIFY_THEMES) {
  const html = notificationHtml({title: 'Т', body: 'б', theme});
  assert.match(html, new RegExp(`data-theme="${theme}"`), `${theme} is used`);
}
assert.equal(new Set(['terminal', 'zone', 'olive', 'neon', 'glass'].map(theme => notificationHtml({title: 'Т', body: 'б', theme}).match(/\.card\{[^}]*\}/g).at(-1))).size, 5, 'device and base themes look different');
assert.match(notificationHtml({theme: 'nope', title: 'a'}), /data-theme="glass"/, 'unknown theme falls back');
assert.match(notificationHtml({theme: 'glass', accent: 'red;}body{display:none', title: 'a'}), /background:#ff8a5c/, 'a bad accent cannot inject CSS');
assert.match(notificationHtml({theme: 'glass', accent: '#12AB34', title: 'a'}), /background:#12ab34/, 'a good accent is used');
assert.match(notificationHtml({theme: 'terminal', scheme: 'light', title: 'a'}), /data-scheme="light"/);
assert.match(notificationHtml({theme: 'zone', scheme: 'light', title: 'a'}), /data-scheme="dark"/, 'Zone has no light look');
assert.ok(!/#d9a441|amber/i.test(notificationHtml({theme: 'terminal', accent: '#d9a441', title: 'a'})), 'Terminal stays green whatever the accent');
assert.match(notificationHtml({title: 'привет'}), /<span class="mark" aria-hidden="true">П<\/span>/, 'initial in the mark');
assert.ok(NOTIFY_SIZE.width >= 320 && NOTIFY_SIZE.height >= 80);
console.log('PASS: notification card HTML — escaped, script-free, strict CSP, two links only, 10 themes, safe fallbacks');
