import assert from 'node:assert/strict';
import {CHAT_REACTIONS,normalizeReactions,reactionsMarkup,mentionedIds,highlightMentions} from '../public/chat-extras.js';
const esc = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const people = [{id:'a',name:'Анна'},{id:'am',name:'Анна Мария'},{id:'d',name:'Денис'},{id:'x',name:'<b>'}];
// Mentions: word boundaries, case, longest name first, no e-mail false positives.
assert.deepEqual(mentionedIds('Привет, @денис!', people), ['d']);
assert.deepEqual(mentionedIds('@Анна Мария, глянь', people).sort(), ['am']);
assert.deepEqual(mentionedIds('@Анна и @Денис', people).sort(), ['a','d']);
assert.deepEqual(mentionedIds('почта anna@Денис.ru', people), []);
assert.deepEqual(mentionedIds('@Денисов тут', people), []);
assert.deepEqual(mentionedIds('без упоминаний', people), []);
// Highlighting runs on escaped HTML and never breaks tags or injects markup.
const html = highlightMentions(esc('@Анна Мария и @денис <script>'), people, 'd', esc);
assert.equal(html, '<mark class="chat-mention ">@Анна Мария</mark> и <mark class="chat-mention is-me">@денис</mark> &lt;script&gt;');
assert.equal(highlightMentions(esc('@<b> hi'), people, '', esc), '<mark class="chat-mention ">@&lt;b&gt;</mark> hi');
assert.equal(highlightMentions('<mark>@Анна</mark>', people, '', esc), '<mark><mark class="chat-mention ">@Анна</mark></mark>');
// Reactions: any single emoji (flags, ZWJ, keycaps) survives; text, several emoji and empty groups vanish.
assert.equal(CHAT_REACTIONS.length, 6);
const reactions = normalizeReactions([{emoji:'👍',peers:[{id:'a',name:'Анна'},{id:'me',name:'Я'}]},{emoji:'🇷🇺',peers:[{id:'a'}]},{emoji:'👩‍💻',peers:[{id:'a'}]},{emoji:'1️⃣',peers:[{id:'a'}]},
  {emoji:'🔥',peers:[]},{emoji:'ok',peers:[{id:'a'}]},{emoji:'👍👍',peers:[{id:'a'}]},{emoji:'<b>',peers:[{id:'a'}]},'bad']);
assert.deepEqual(reactions.map(r => r.emoji), ['👍','🇷🇺','👩‍💻','1️⃣']);
const markup = reactionsMarkup({id:'m1', reactions}, 'me', esc);
assert.match(markup, /aria-pressed="true"/); assert.match(markup, /<b>2<\/b>/); assert.match(markup, /title="Анна, ты"/);
assert.equal(reactionsMarkup({id:'m2', reactions:[]}, 'me', esc), '');
console.log('PASS: mentions (boundaries, case, longest name, e-mail safe), escaped highlighting, reaction validation and markup');
