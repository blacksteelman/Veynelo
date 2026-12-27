import {milliseconds,modeFor} from './next/move.js';
export const musicService = Object.freeze({spotify:'Spotify', yandex:'Яндекс Музыка', zvuk:'Звук', youtube:'YouTube Music', apple:'Apple Music', vk:'VK Музыка', deezer:'Deezer', aimp:'AIMP', chrome:'Chrome', edge:'Edge', firefox:'Firefox', browser:'Браузер', other:'Медиаплеер'});
const icons = {
  spotify:'<circle cx="10" cy="10" r="9" fill="currentColor"/><path d="M4.5 7.6q5.5-2 11 1M5.5 10.5q4.6-1.5 9 1M6.5 13.3q3.5-1 7 .8" fill="none" stroke="var(--music-ink)" stroke-width="1.4" stroke-linecap="round"/>',
  youtube:'<circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 6v8l6-4z" fill="currentColor"/>',
  deezer:'<path d="M2 13v3m4-8v8m4-12v12m4-10v10m4-6v6" stroke="currentColor" stroke-width="2.6"/>',
  aimp:'<path d="M10 2l9 15H1z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9 8v6l4-3z" fill="currentColor"/>'
};
const initials={yandex:'Я',zvuk:'З',vk:'VK',chrome:'C',edge:'e',firefox:'F'};
const colors={spotify:'#61dc91',yandex:'#ffc84a',zvuk:'#bcacff',youtube:'#ff777d',apple:'#fb97ac',vk:'#78baff',deezer:'#c8a5ff',aimp:'#ffbe68'};
const note='<path d="M7 14V5l9-2v9m-9-4 9-2" fill="none" stroke="currentColor" stroke-width="2"/><ellipse cx="4.7" cy="14.8" rx="3.2" ry="2.5" fill="currentColor"/><ellipse cx="13.7" cy="12.8" rx="3.2" ry="2.5" fill="currentColor"/>';
function glyph(service) {
  if (Object.hasOwn(initials, service)) return `<b aria-hidden="true">${initials[service]}</b>`;
  return `<svg viewBox="0 0 20 20" aria-hidden="true">${icons[service] || note}</svg>`;
}
export const safeCover = cover => typeof cover === 'string' && cover.length <= 32792 && /^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(cover);
const validMs = value => Number.isSafeInteger(value) && value >= 0;
export function positionAt(track, now = Date.now()) {
  if (!validMs(track?.positionMs)) return null;
  const sample = track.updatedAt ?? track.sampledAt;
  const delta = track.status !== 'paused' && validMs(sample) ? Math.max(0,now - sample) : 0;
  return Math.min(track.positionMs + delta, validMs(track.durationMs) ? track.durationMs : Number.MAX_SAFE_INTEGER);
}
const time = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2,'0')}`;
export function musicMarkup(track, esc, expanded = false) {
  if (!track?.title || track.status === 'stopped') return '';
  const service = Object.hasOwn(musicService,track.service) ? track.service : 'other';
  const name = (service === 'browser' || service === 'other') && track.source ? track.source : musicService[service];
  const cover = /^[a-f0-9]{48}$/.test(track.artworkId || '') ? '/api/music/cover/' + track.artworkId : safeCover(track.cover) ? track.cover : '';
  const duration = track.durationMs;
  const progress = validMs(track.positionMs) && validMs(duration) && duration > 0;
  const sampled = track.updatedAt ?? track.sampledAt;
  const paused = track.status === 'paused';
  return `<veynelo-music-card class="person-music" ${expanded ? 'expanded' : ''} ${paused ? 'paused' : ''} data-service="${service}" ${progress ? `data-position="${track.positionMs}" data-duration="${duration}" data-sampled="${validMs(sampled) ? sampled : Date.now()}"` : ''}>
    <span slot="title">${esc(track.title)}</span><span slot="artist">${esc([track.artist,expanded && track.album].filter(Boolean).join(' · '))}</span><span slot="provider">${esc(name)}</span><span slot="status">${paused ? 'На паузе' : 'Слушает'}</span>${cover ? `<img slot="cover" alt="" loading="lazy" decoding="async" src="${esc(cover)}">` : ''}
  </veynelo-music-card>`;
}
const css=`
:host{--music-ink:var(--vn-panel);display:block;min-width:0;max-width:100%;text-align:start;font:inherit;color:inherit;line-height:1.22;animation:arrive var(--vn-panel-ms,0ms) ease-out}
:host([hidden]){display:none}.card{display:grid;grid-template-columns:27px minmax(0,1fr);align-items:center;gap:7px;max-width:100%;padding-block:2px}
.art{position:relative;display:grid;place-items:center;width:100%;aspect-ratio:1;border-radius:5px;overflow:hidden;background:color-mix(in srgb,currentColor 10%,transparent);color:inherit}
.art svg,.service-icon svg{width:62%;height:62%}::slotted(img){position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.meta{min-width:0;display:grid;gap:2px}.track,.artist,.service{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.track{font-weight:595;font-size:var(--vn-sm)}.artist,.service{font-size:var(--vn-note);color:var(--vn-detail);opacity:1}.service{display:flex;align-items:center;gap:4px}.service-icon{display:inline-grid;place-items:center;flex:none;background:#24252b;color:var(--tone,#eee);border-radius:3px;width:15px;height:15px;font:700 10px system-ui;--music-ink:#24252b}.service-icon svg{width:13px;height:13px}
.indicator{color:inherit;letter-spacing:1px;font-size:9px}.times,.timeline{display:none}.art b{font:700 1em system-ui} .artist:has(slot:empty){min-width:0}
:host([expanded]) .card{grid-template-columns:54px minmax(0,1fr);column-gap:12px;row-gap:6px;border-block-start:1px solid color-mix(in srgb,currentColor 16%,transparent);padding-block:12px 4px}
:host([expanded]) .track{font-size:15px}:host([expanded]) .artist{font-size:12px}:host([expanded]) .meta{gap:3px}
:host([data-duration][expanded]) .timeline{display:block;grid-column:1/-1;height:4px;border-radius:4px;background:var(--vn-edge);overflow:hidden}
.fill{display:block;width:100%;height:100%;transform-origin:left;transform:scaleX(0);background:var(--vn-action);border-radius:inherit}
:host([data-duration][expanded]) .times{display:flex;justify-content:space-between;grid-column:1/-1;font:475 var(--vn-note)/1.4 var(--vn-mono);color:var(--vn-muted);font-variant-numeric:tabular-nums}
@keyframes arrive{from{opacity:0;transform:translateY(2px)}to{opacity:1;transform:none}}@media(prefers-reduced-motion:reduce){:host{animation:none}.fill{transition:none!important}}
`;
const active = new Set();
let timer;
function visible(){
  return !document.hidden&&document.documentElement.dataset.background!=='1';
}
function syncClocks(){
  if(active.size&&visible()){
    if(!timer){timer=setInterval(updateClocks,1000);updateClocks();}
  }else if(timer){clearInterval(timer);timer=0;}
}
globalThis.document?.addEventListener('visibilitychange',syncClocks);
globalThis.window?.addEventListener('veynelo-background',syncClocks);
function updateClocks() {
  if (!document.hidden) for (const card of active) card.tick();
}
function watch(card,visible) {
  if (visible && card.isConnected) { active.add(card); card.tick(true); }
  else active.delete(card);
  syncClocks();
}
if (globalThis.customElements && !customElements.get('veynelo-music-card')) {
  const observer = globalThis.IntersectionObserver ? new IntersectionObserver(entries => {
    for (const {target,isIntersecting} of entries) watch(target,isIntersecting);
  }) : null;
  customElements.define('veynelo-music-card', class extends HTMLElement {
    connectedCallback() {
      const root = this.shadowRoot || this.attachShadow({mode:'open'});
      const service = Object.hasOwn(musicService,this.dataset.service) ? this.dataset.service : 'other';
      root.innerHTML = `<style>${css}</style><div class="card"><div class="art">${glyph(service)}<slot name="cover"></slot></div><div class="meta"><div class="track"><slot name="title"></slot></div><div class="artist"><slot name="artist"></slot></div><div class="service"><i class="service-icon" style="--tone:${colors[service] || 'var(--vn-action)'}">${glyph(service)}</i><span class="indicator" aria-hidden="true">${this.hasAttribute('paused')?'Ⅱ':'♪'}</span><slot name="status"></slot> · <slot name="provider"></slot></div></div><div class="timeline" aria-hidden="true"><i class="fill"></i></div><div class="times"><span></span><span></span></div></div>`;
      if (!this.dataset.duration || !this.hasAttribute('expanded')) return;
      this.tick(true);
      if (!this.hasAttribute('paused')) observer ? observer.observe(this) : watch(this,true);
    }
    disconnectedCallback() { observer?.unobserve(this); watch(this,false); }
    tick(immediate=false) {
      const duration = Number(this.dataset.duration), paused = this.hasAttribute('paused');
      const position = positionAt({positionMs:Number(this.dataset.position),updatedAt:Number(this.dataset.sampled),durationMs:duration,status:paused?'paused':'playing'});
      if (position === null || !duration) return;
      const [elapsed,remaining]=this.shadowRoot.querySelector('.times').children;
      elapsed.textContent = time(position); remaining.textContent = '−' + time(duration-position);
      const fill=this.shadowRoot.querySelector('.fill');
      const smooth=!immediate&&!paused&&milliseconds('layout',modeFor())>0;
      const anim=smooth?'transform 1s linear':'none';
      if(fill.style.transition!==anim)fill.style.transition=anim;
      fill.style.transform=`scaleX(${Math.min(duration,position+(smooth?1000:0))/duration})`;
      if (position >= duration) watch(this,false);
    }
  });
}
