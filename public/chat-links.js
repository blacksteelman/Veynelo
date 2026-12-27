// Links in chat: http(s) addresses become clickable (the desktop app opens them in the browser),
// and a YouTube link gets a small card with its cover and «Смотреть вместе» for the whole room.
import {youtubeId} from './watch-together.js';

const URL_RE = /\bhttps?:\/\/[^\s<>"'`|]+/gi;
// Trailing punctuation belongs to the sentence, not to the address.
const trimUrl = url => url.replace(/[.,!?;:…»)\]]+$/u, '');

// Escaped text is consumed exactly once. Generated attributes and raw user input
// never share a parser pass. A spoiler has only one focus target, even if it
// contains a URL, a username or the active search term.
const SECRET = /\|\|([^\s|](?:[^|]*?[^\s|])?)\|\|/g;
const CODE = /`([^`\n]+?)`/g;
const FENCE = /```[\s\S]*?```/g;
const ATOMS = new RegExp([CODE.source,SECRET.source,URL_RE.source].join('|'),'gi');
const MARKS = [
  [/\*\*\*(\S(?:.*?\S)??)\*\*\*/g, '<b><i>$1</i></b>'],
  [/\*\*(\S(?:.*?\S)??)\*\*/g, '<b>$1</b>'],
  [/~~(\S(?:.*?\S)??)~~/g, '<s>$1</s>'],
  [/(^|[\s(«"])\*(\S(?:[^*]*?\S)??)\*(?=$|[\s.,!?:;)»"])/g, '$1<i>$2</i>'],
  [/(^|[\s(«"])_(\S(?:[^_]*?\S)??)_(?=$|[\s.,!?:;)»"])/g, '$1<i>$2</i>']
];

// Skip links in fenced code, literal spans and hidden text when choosing
// a remote preview. The same exclusion prevents spurious mention alerts.
export function previewText(text){
  return String(text||'').replace(FENCE,' ').replace(SECRET,' ').replace(CODE,' ');
}
export function mentionText(text){ return previewText(text).replace(URL_RE,' '); }

const visit=(fragment,render)=>fragment.split(/(<[^>]+>)/).map((part,i)=>
  i%2||!part?part:render(part)).join('');
const asLink=(url,content)=>`<a class="chat-link" href="${url}" target="_blank" rel="noopener noreferrer">${content}</a>`;
const keep=t=>t;

// Called only with escaped text by richChatHtml(). Search is applied last
// and only to visible text nodes, never to an attribute or concealed phrase.
export function formatChatHtml(html,mention=keep,query='') {
  const escaped=String(html);
  const search=query?new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi'):null;
  const mark=search?text=>text.replace(search,m=>`<mark>${m}</mark>`):keep;
  const visible=text=>{
    if(!text)return '';
    let content=text;
    if(/[*_~]/.test(text))for(const [re,to] of MARKS)content=visit(content,s=>s.replace(re,to));
    if(content.includes('@'))content=visit(content,mention);
    return search?visit(content,mark):content;
  };
  let out='',offset=0;
  for(const part of escaped.matchAll(ATOMS)){
    out+=visible(escaped.slice(offset,part.index));
    const [raw,code,secret]=part;
    if(code!==undefined)out+=`<code class="chat-code">${mark(code)}</code>`;
    else if(secret!==undefined)out+=`<span class="chat-spoiler" tabindex="0" role="button" aria-label="Скрытый текст, нажми чтобы показать">${secret}</span>`;
    else{
      const url=trimUrl(raw);
      out+=asLink(url,mark(url))+mark(raw.slice(url.length));
    }
    offset=part.index+raw.length;
  }
  return out+visible(escaped.slice(offset));
}

// Keep this public helper for older consumers with their own inline formatter.
export function linkifyHtml(html) {
  let depth=0;
  return String(html).split(/(<[^>]+>)/).map((part,i)=>{
    if(i%2){
      if(/^<(a|code)[\s>]/i.test(part))depth++;
      if(/^<\/(a|code)>/i.test(part))depth=Math.max(0,depth-1);
      return part;
    }
    if(depth)return part;
    return part.replace(URL_RE,raw=>{
      const url=trimUrl(raw);
      return asLink(url,url)+raw.slice(url.length);
    });
  }).join('');
}

export function bindSpoilers(root){
  function reveal(event){
    if(event.type==='keydown'&&!['Enter',' '].includes(event.key))return;
    const el=event.target.closest?.('.chat-spoiler:not(.is-open)');
    if(!el)return;
    event.preventDefault();
    el.classList.add('is-open');
    for(const attr of ['aria-label','role','tabindex'])el.removeAttribute(attr);
  }
  root.addEventListener('click',reveal);
  root.addEventListener('keydown',reveal);
}

// The same text for one-line previews (reply, pinned bar, desktop notification): marks removed, spoilers stay hidden.
export function plainChatText(text) {
  return String(text || '')
    .replace(SECRET, '▒▒▒')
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
  const link = firstYoutubeLink(previewText(text)); if (!link) return '';
  return `<div class="chat-yt-card"><img src="https://i.ytimg.com/vi/${link.id}/mqdefault.jpg" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"><div><b>Видео YouTube</b><button type="button" data-chat-watch="${esc(link.url)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>Смотреть вместе</button></div></div>`;
}
