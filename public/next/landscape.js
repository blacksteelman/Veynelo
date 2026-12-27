// A print made from three families of cubic Béziers. The six bars in the sun
// are VEYNELO's original mark. This is illustration, never an audio meter.
import {MARK_BARS} from '../brand.js';

function ribbon(name, from, to, n) {
  const path=t=>{
    const a=from.map((v,i)=>+(v*(1-t)+to[i]*t).toFixed(1));
    return 'M'+a[0]+' '+a[1]+'C'+a.slice(2).join(' ');
  };
  // One paint node per family, even on 4K. No rAF or raster filters.
  const traces=Array.from({length:n},(_,i)=>path((i+1)/n)).join('');
  return `<path fill="url(#${name}-base)" d="${path(0)} V310H-10Z"/>
    <g fill="none" stroke="url(#${name})"><path opacity=".74" stroke-width=".85" d="${traces}"/><path stroke-width="1.5" d="${path(0)}"/></g>`;
}

const inks=['var(--vn-accent)','var(--vn-signal-end)','var(--vn-signal-echo)'];
function gradient(id, order) {
  return `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2=".1">${order.map((i,j)=>`<stop offset="${j/(order.length-1)}" stop-color="${inks[i]}"/>`).join('')}</linearGradient>
    <linearGradient id="${id}-base" x1="0" y1="0" x2="0" y2="1"><stop stop-color="var(--vn-panel)"/><stop offset=".78" stop-color="var(--vn-canvas)"/></linearGradient>`;
}

const artworks=new Map();
export function landscape(id='vn-sky') {
  if(artworks.has(id))return artworks.get(id);
  const starPositions=[[126,105,1.1],[492,18,1],[312,39,1.3],[656,97,1.3],[712,56,1.7],[625,41,.9],[280,94,1.6],[537,27,.9],[197,72,.8],[574,87,1.1],[437,56,1.2],[386,109,.8],[325,79,.7],[104,52,1.6],[182,39,.9],[607,70,.8],[687,23,.9],[356,56,.7],[740,113,.9]];
  const sky=`<svg class="vn-horizon" aria-hidden="true" viewBox="0 0 760 276" preserveAspectRatio="xMaxYMid slice" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="${id}-haze"><stop stop-color="var(--vn-accent)" stop-opacity=".48"/><stop offset=".45" stop-color="var(--vn-signal-end)" stop-opacity=".18"/><stop offset="1" stop-color="var(--vn-signal-end)" stop-opacity="0"/></radialGradient>
    <linearGradient id="${id}-sun" x1="0" y1="0" x2=".24" y2=".95"><stop stop-color="var(--vn-ink)"/><stop offset=".32" stop-color="var(--vn-accent)"/><stop offset="1" stop-color="var(--vn-signal-end)"/></linearGradient>
    <pattern id="${id}-dot" width="12" height="12" patternUnits="userSpaceOnUse">
      <circle cx="6" cy="6" r=".7" fill="var(--vn-ink)" opacity=".18"/>
    </pattern>
    ${gradient(id+'-far',[2,2,1,0,1])}
    ${gradient(id+'-mid',[2,1,0,1,2])}
    ${gradient(id+'-front',[0,1,2,2,1])}
  </defs>
  <rect width="760" height="276" fill="url(#${id}-dot)"/>
  <ellipse cx="486" cy="124" rx="260" ry="220" fill="url(#${id}-haze)"/>
  <g fill="var(--vn-ink)" opacity=".75">${starPositions.map(([x,y,r])=>`<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>
  <g transform="translate(486 130)">
    <g fill="none" stroke="var(--vn-accent)">
      <circle r="165" opacity=".23" stroke-dasharray="2 8"/><circle r="124" opacity=".18" stroke-width="1"/>
      <circle r="94" opacity=".6" stroke-dasharray="1 6" stroke-width="5"/>
      <circle r="80" opacity=".38" stroke-width=".8"/>
      <path d="M-9 -124H9M0 -130v12M-133 0h18M-124 -7V7M115 0h18M124 -7V7" opacity=".85"/>
    </g>
    ${id==='vn-print'?'':`<circle r="66" fill="url(#${id}-sun)"/>
    <g transform="translate(-40 -48) scale(.625)" fill="none" stroke="var(--design-on-accent)" stroke-width="9" stroke-linecap="round">
      ${MARK_BARS.map(([x,len])=>`<path d="M${x} 38v${len}"/>`).join('')}
    </g>`}
  </g>
  ${ribbon(id+'-far',
    [-10,201, 78,208,160,208,230,154, 341,62,358,157,451,162, 562,172,600,53,696,93, 731,109,749,108,777,100],
    [-10,287, 93,294,151,175,236,211, 318,244,359,178,456,223, 530,256,642,118,693,233, 722,304,760,215,777,214],22)}
  ${ribbon(id+'-mid',
    [-10,209, 52,194,113,114,196,134, 268,151,274,226,420,183, 513,156,539,179,607,159, 691,137,693,52,777,58],
    [-10,295, 75,292,133,182,202,217, 277,255,299,196,419,256, 527,303,565,207,620,226, 689,248,729,181,777,170],23)}
  ${ribbon(id+'-front',
    [-10,215, 96,187,121,236,211,198, 342,140,357,152,451,196, 538,237,556,225,635,172, 692,135,716,133,777,156],
    [-10,338, 108,295,123,277,210,288, 328,304,383,209,455,288, 529,363,585,246,645,275, 713,313,749,211,777,249],24)}
  </svg>`;
  // Profile dialogs have unique gradient IDs. Cache only permanent artwork.
  if (!id.startsWith('vn-cover-')) artworks.set(id,sky);
  return sky;
}
