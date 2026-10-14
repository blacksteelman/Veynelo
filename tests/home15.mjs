import assert from 'node:assert/strict';
import {headline, sceneOrder, nameHue, plural, clock, picKey, PIC, placeLine} from '../public/home15.js';
import {valueNoise, fbm, wallGrey} from '../public/olive-wall.js';
// «Дом»: the headline
assert.deepEqual(headline(0), {lead: 'Сейчас', em: 'тихо'});
assert.equal(headline(1).em, 'один'); assert.equal(headline(7).em, 'семеро'); assert.equal(headline(23).em, '23 человека'); assert.equal(headline(11).em, '11 человек');
// scenes: talking rooms first, the fullest on top, streams break ties, closed rooms are not shown
const order = sceneOrder([{id: 'a', title: 'А', participants: 0}, {id: 'b', title: 'Б', participants: 2}, {id: 'c', title: 'В', participants: 4}, {id: 'd', title: 'Г', participants: 2, sharing: 1}, {id: 'e', title: 'Д', participants: 9, closed: true}]).map(r => r.id);
assert.deepEqual(order, ['c', 'd', 'b', 'a']);
assert.equal(nameHue('Андуча'), nameHue('Андуча')); assert.ok(nameHue('Андуча') >= 0 && nameHue('Андуча') < 360); assert.notEqual(nameHue('Андуча'), nameHue('Пегма'));
assert.equal(plural(1, 'а', 'б', 'в'), 'а'); assert.equal(plural(3, 'а', 'б', 'в'), 'б'); assert.equal(plural(12, 'а', 'б', 'в'), 'в');
assert.equal(clock(Date.now()).day, 'сегодня');
// «Олива»: the wall is the same every time and stays dark
assert.equal(valueNoise(3.3, 7.7), valueNoise(3.3, 7.7)); const f = fbm(1.2, 3.4, 5); assert.ok(f >= 0 && f <= 1);
let lo = 255, hi = 0; for (let i = 0; i < 400; i++) { const g = wallGrey(i * .0231, i * .0147); lo = Math.min(lo, g); hi = Math.max(hi, g); }
assert.ok(lo >= 4 && hi <= 62 && hi - lo > 12, `wall grey ${lo.toFixed(1)}..${hi.toFixed(1)}`);
// portrait pictures: a server address is its own key; a picture kept in the browser (it may be megabytes of GIF) gets a
// short key, so the long text is never written into the page again and again; anything else is refused
const stored = '/api/avatars/' + 'a'.repeat(64) + '.gif', inRoom = '/api/peer-avatar/123e4567-e89b-12d3-a456-426614174000?v=4096', local = 'data:image/gif;base64,' + 'R0lGOD'.repeat(4000);
assert.equal(picKey(stored), stored); assert.equal(picKey(inRoom), inRoom); assert.ok(picKey(local).length < 80 && picKey(local) === picKey(local)); assert.notEqual(picKey(local), picKey(local + 'AAAA'));
for (const bad of ['', null, 'https://evil.example/a.gif', 'javascript:alert(1)', 'data:text/html;base64,AAAA', '/api/avatars/../x.gif', "x') url(evil"]) assert.equal(picKey(bad), '', String(bad));
assert.ok(PIC.test(stored));
// a quiet room says when people gather next, else when it was last alive, else its topic
assert.match(placeLine({nextEvent: {at: Date.now() + 3600000}}), /^Соберутся сегодня в /); assert.match(placeLine({place: {lastActiveAt: Date.now() - 3600000, lastPeople: 4}}), /^Были 1 ч назад · 4 человека$/);assert.equal(placeLine({place: {lastActiveAt: Date.now() - 3 * 86400000, lastPeople: 4}}), 'Свободно — заходи'); assert.equal(placeLine({topic: 'о погоде'}), 'о погоде'); assert.equal(placeLine({}), 'Свободно — заходи');
console.log('PASS: home15 — headline, scene order, name colours; olive wall is deterministic and dark');

// 15.0: the entrance of «Дом» never delays the first screen
{ const {shouldEnter, ENTER_AFTER_LAUNCH, ENTER_GAP} = await import('../public/home15.js'); const a = (await import('node:assert/strict')).default;
  a.equal(shouldEnter(300, -1e9), false, 'at launch the screen is simply there'); a.equal(shouldEnter(ENTER_AFTER_LAUNCH + 1, -1e9), true, 'coming back from a room later — it rises');
  a.equal(shouldEnter(20000, 20000 - 200), false, 'a redraw a moment later is not an arrival'); a.equal(shouldEnter(20000, 20000 - ENTER_GAP - 1), true);
  console.log('PASS: home15 — no entrance at launch or on a redraw'); }
