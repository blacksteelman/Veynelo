// Links in chat: http(s) addresses become clickable (the desktop app opens them in the browser),
// and a YouTube link gets a small card with its cover and «Смотреть вместе» for the whole room.
import {youtubeId} from './watch-together.js';

const URL_RE = /\bhttps?:\/\/[^\s<>"']+/gi;
// Trailing punctuation belongs to the sentence, not to the address.
const trimUrl = url => url.replace(/[.,!?;:…»)\]]+$/u, '');

// Works on already-escaped HTML (text plus <mark>/<span> from search and mentions): only text between tags is touched.
export function linkifyHtml(html) {
  return String(html).split(/(<[^>]+>)/).map((part, i, parts) => {
    if (part.startsWith('<')) return part;
    const inLink = parts.slice(0, i).filter(p => /^<a[\s>]/i.test(p)).length > parts.slice(0, i).filter(p => /^<\/a>/i.test(p)).length;
    if (inLink) return part;
    return part.replace(URL_RE, raw => {
      const url = trimUrl(raw), rest = raw.slice(url.length);
      return `<a class="chat-link" href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>${rest}`;
    });
  }).join('');
}

// Telegram-style marks on escaped HTML: **bold**, *italic* / _italic_, ~~strike~~, `code`, ||spoiler||.
// Only plain text between tags is touched, never inside a link or code, so addresses like a_b_c stay intact.
const MARKS = [
  [/`([^`\n]+?)`/g, '<code class="chat-code">$1</code>'],
  [/\|\|(\S(?:[^|]*?\S)??)\|\|/g, '<span class="chat-spoiler" tabindex="0" role="button" aria-label="Скрытый текст, нажми чтобы показать">$1</span>'],
  [/\*\*(\S(?:.*?\S)??)\*\*/g, '<b>$1</b>'],
  [/~~(\S(?:.*?\S)??)~~/g, '<s>$1</s>'],
  [/(^|[\s(«"])\*(\S(?:[^*]*?\S)??)\*(?=$|[\s.,!?:;)»"])/g, '$1<i>$2</i>'],
  [/(^|[\s(«"])_(\S(?:[^_]*?\S)??)_(?=$|[\s.,!?:;)»"])/g, '$1<i>$2</i>']
];
export function formatChatHtml(html) {
  let depth = 0;
  return String(html).split(/(<[^>]+>)/).map(part => {
    if (part.startsWith('<')) { if (/^<(a|code)[\s>]/i.test(part)) depth++; else if (/^<\/(a|code)>/i.test(part)) depth = Math.max(0, depth - 1); return part; }
    if (depth) return part;
    // Code first, then the rest outside the new <code> pieces.
    return part.replace(MARKS[0][0], MARKS[0][1]).split(/(<code class="chat-code">[\s\S]*?<\/code>)/).map(bit =>
      bit.startsWith('<code') ? bit : MARKS.slice(1).reduce((s, [re, to]) => s.replace(re, to), bit)).join('');
  }).join('');
}

// The same text for one-line previews (reply, pinned bar, desktop notification): marks removed, spoilers stay hidden.
export function plainChatText(text) {
  return String(text || '')
    .replace(/\|\|(\S(?:[^|]*?\S)??)\|\|/g, '▒▒▒')
    .replace(/`([^`\n]+?)`/g, '$1')
    .replace(/\*\*(\S(?:.*?\S)??)\*\*/g, '$1')
    .replace(/~~(\S(?:.*?\S)??)~~/g, '$1')
    .replace(/(^|[\s(«"])\*(\S(?:[^*]*?\S)??)\*(?=$|[\s.,!?:;)»"])/g, '$1$2')
    .replace(/(^|[\s(«"])_(\S(?:[^_]*?\S)??)_(?=$|[\s.,!?:;)»"])/g, '$1$2');
}

export function firstYoutubeLink(text) {
  for (const raw of String(text || '').match(URL_RE) || []) {
    const url = trimUrl(raw), id = youtubeId(url);
    if (/^[\w-]{11}$/.test(id)) return {url, id};
  }
  return null;
}

export function youtubeCardMarkup(text, esc) {
  const link = firstYoutubeLink(text); if (!link) return '';
  return `<div class="chat-yt-card"><img src="https://i.ytimg.com/vi/${link.id}/mqdefault.jpg" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"><div><b>Видео YouTube</b><button type="button" data-chat-watch="${esc(link.url)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>Смотреть вместе</button></div></div>`;
}
