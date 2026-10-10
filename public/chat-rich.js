// Block formatting of a chat message: ```code``` with highlighting, > quotes, - lists, 1. lists, # headings.
// Everything else goes line by line through `inline` (mentions, links, **bold** …) which receives ESCAPED text.
// Pure functions: the result is HTML built only from escaped pieces.
const escHtml = v => String(v ?? '').replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));

const KEYWORDS = new Set(('async await break case catch class const continue def default delete do elif else enum export extends false finally for from func function if implements import in instanceof interface is lambda let match new nil none not null of or package private protected public return static struct super switch this throw true try type typeof undefined var void while with yield and as fn impl mut pub use int float string bool char double long namespace using select where insert update echo end then fi done local')
  .split(' '));
const HASH_COMMENT = new Set(['py', 'python', 'sh', 'bash', 'zsh', 'shell', 'yaml', 'yml', 'rb', 'ruby', 'ps1', 'powershell', 'toml', 'ini', 'conf', 'dockerfile', 'make', 'r', 'perl', 'pl']);
const LANG_NAMES = {js: 'JavaScript', javascript: 'JavaScript', ts: 'TypeScript', typescript: 'TypeScript', py: 'Python', python: 'Python', sh: 'Shell', bash: 'Bash', json: 'JSON', html: 'HTML', css: 'CSS', sql: 'SQL', c: 'C', cpp: 'C++', cs: 'C#', java: 'Java', go: 'Go', rs: 'Rust', rust: 'Rust', php: 'PHP', lua: 'Lua', yaml: 'YAML', yml: 'YAML', ps1: 'PowerShell', powershell: 'PowerShell', xml: 'XML', kt: 'Kotlin', rb: 'Ruby'};

// One pass over the raw code: comments, strings, numbers, keywords. Unknown languages get the same light treatment.
export function highlightCode(code, lang = '') {
  const hash = HASH_COMMENT.has(String(lang).toLowerCase());
  const re = new RegExp(String.raw`(\/\/[^\n]*|\/\*[\s\S]*?\*\/${hash ? String.raw`|#[^\n]*` : ''}|--[^\n]*(?=\n|$))|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|` + '`(?:\\\\.|[^`\\\\])*`' + String.raw`)|\b(0x[\da-fA-F]+|\d+(?:\.\d+)?)\b|\b([A-Za-z_][A-Za-z0-9_]*)\b`, 'g');
  let out = '', last = 0;
  for (const m of String(code).matchAll(re)) {
    out += escHtml(code.slice(last, m.index)); last = m.index + m[0].length;
    if (m[1]) out += `<i class="tok-c">${escHtml(m[1])}</i>`;
    else if (m[2]) out += `<i class="tok-s">${escHtml(m[2])}</i>`;
    else if (m[3]) out += `<i class="tok-n">${escHtml(m[3])}</i>`;
    else out += KEYWORDS.has(m[4]) || KEYWORDS.has(m[4].toLowerCase()) && /^(select|where|insert|update|from|and|or|not|null|true|false|none)$/i.test(m[4]) ? `<i class="tok-k">${escHtml(m[4])}</i>` : escHtml(m[4]);
  }
  return out + escHtml(code.slice(last));
}

// Text blocks between code fences.
function textBlocks(text, inline) {
  const lines = text.split('\n'), out = []; let para = [], list = null, quote = [];
  const flushPara = () => { if (para.length) { out.push(`<p>${para.map(l => inline(escHtml(l))).join('\n')}</p>`); para = []; } };
  const flushList = () => { if (list) { out.push(`<${list.tag} class="chat-list">${list.items.map(i => `<li>${inline(escHtml(i))}</li>`).join('')}</${list.tag}>`); list = null; } };
  const flushQuote = () => { if (quote.length) { out.push(`<blockquote class="chat-quote">${quote.map(l => inline(escHtml(l))).join('\n')}</blockquote>`); quote = []; } };
  const flush = () => { flushPara(); flushList(); flushQuote(); };
  for (const line of lines) {
    let m;
    if ((m = /^(#{1,3})\s+(\S.*)$/.exec(line))) { flush(); out.push(`<h${m[1].length + 3} class="chat-heading">${inline(escHtml(m[2]))}</h${m[1].length + 3}>`); }
    else if ((m = /^>\s?(.*)$/.exec(line))) { flushPara(); flushList(); quote.push(m[1]); }
    else if ((m = /^\s{0,3}[-*•]\s+(\S.*)$/.exec(line))) { flushPara(); flushQuote(); if (list?.tag !== 'ul') { flushList(); list = {tag: 'ul', items: []}; } list.items.push(m[1]); }
    else if ((m = /^\s{0,3}\d{1,3}[.)]\s+(\S.*)$/.exec(line))) { flushPara(); flushQuote(); if (list?.tag !== 'ol') { flushList(); list = {tag: 'ol', items: []}; } list.items.push(m[1]); }
    else if (!line.trim()) flush();
    else { flushList(); flushQuote(); para.push(line); }
  }
  flush();
  return out.join('');
}

// rawText is NOT escaped; inline(escapedLine) returns HTML for one line.
export function richChatHtml(rawText, inline = v => v) {
  const text = String(rawText || '');
  if (!/```|^\s{0,3}(?:[-*•]|\d{1,3}[.)])\s|^>|^#{1,3}\s/m.test(text)) return `<p>${inline(escHtml(text))}</p>`;   // the common case: plain lines
  const parts = text.split(/```/), out = [];
  parts.forEach((part, i) => {
    if (i % 2 === 1 && i < parts.length - 1 || i % 2 === 1 && parts.length % 2 === 1) {
      const first = /^([A-Za-z0-9+#.-]{0,16})\n/.exec(part), lang = first ? first[1].toLowerCase() : '', code = (first ? part.slice(first[0].length) : part).replace(/^\n|\n$/g, '');
      if (!code.trim()) return;
      out.push(`<div class="chat-pre"><div class="chat-pre-head"><span>${escHtml(LANG_NAMES[lang] || lang || 'код')}</span><button type="button" data-copy-code aria-label="Скопировать код">Копировать</button></div><pre><code>${highlightCode(code, lang)}</code></pre></div>`);
    } else if (i % 2 === 1) out.push(textBlocks('```' + part, inline));   // an unclosed fence stays plain text
    else if (part.trim()) out.push(textBlocks(part.replace(/^\n+|\n+$/g, ''), inline));
  });
  return out.join('');
}
// Is it worth offering a preview before sending? (long, several lines, or with block marks)
export const worthPreview = text => { const t = String(text || ''); return t.length > 280 || t.split('\n').length > 5 || /```|^\s{0,3}(?:[-*•]|\d{1,3}[.)])\s|^>|^#{1,3}\s/m.test(t); };
// Copy text: the clipboard API first; when the window is not focused (it refuses then) — the old selection way.
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  try { const t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'; document.body.append(t); const prev = document.activeElement; t.select(); const ok = document.execCommand('copy'); t.remove(); prev?.focus?.({preventScroll: true}); return ok; } catch { return false; }
}
// One click handler for every «Копировать» button of code blocks inside `root`.
export function bindCodeCopy(root, toast = () => {}) {
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-copy-code]'); if (!b) return;
    const code = b.closest('.chat-pre')?.querySelector('code')?.textContent || '';
    copyText(code).then(ok => { if (!ok) return toast('Не удалось скопировать', 'warn'); b.textContent = 'Скопировано'; setTimeout(() => { b.textContent = 'Копировать'; }, 1400); });
  });
}
