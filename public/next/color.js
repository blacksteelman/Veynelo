// The base palettes live in design.js. Only semantic derivatives belong here.
const rgba = hex => hex.slice(1).match(/../g).map(v=>parseInt(v,16));
const hex = a => '#' + a.map(c=>Math.round(c).toString(16).padStart(2,'0')).join('');
function mix(fg, bg, share) {
  const a=rgba(fg), b=rgba(bg);
  return hex(a.slice(0,3).map((v,i)=>v*share+b[i]*(1-share)));
}
export function luminance(color) {
  const [r,g,b]=rgba(color).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  return .2126*r+.7152*g+.0722*b;
}
export function contrast(a,b) {
  const la=luminance(a),lb=luminance(b);
  return (Math.max(la,lb)+.05)/(Math.min(la,lb)+.05);
}
// Keep a custom accent intact for fills. Adjust only ink over the active surfaces.
function readable(color, backgrounds, ink, limit=4.5) {
  const passes=t=>backgrounds.every(bg=>contrast(t,bg)>=limit);
  if(passes(color))return color;
  const fallback=passes(ink)?ink:luminance(backgrounds[0])<.179?'#ffffff':'#000000';
  let lo=0,hi=1;
  for(let i=0;i<10;i++) {
    const mid=(lo+hi)/2;
    if(passes(mix(fallback,color,mid)))hi=mid;else lo=mid;
  }
  return mix(fallback,color,hi);
}
export function semanticPalette(scheme,accent,glass=false) {
  let [canvas,panel,raised,muted,ink]=scheme;
  if(glass) [canvas,panel,raised]=['#0d0b14','#181622','#211d2c'];
  if(panel.length===9)panel=mix(panel,canvas,rgba(panel)[3]/255);
  const dark=luminance(panel)<.179;
  const back=[canvas,panel,raised];
  const tone=(color,bgs=back)=>readable(color,bgs,ink);
  return {
    canvas,panel,raised,ink:tone(ink),muted:tone(muted),
    detail:tone(mix(muted,ink,.7)),accent,action:tone(accent),
    success:tone(dark?'#45d69a':'#127549'),
    caution:tone(dark?'#f5b952':'#8b510b'),
    danger:tone(dark?'#ff7084':'#b01e40'),
    focus:readable(accent,back,ink,3.2),
    highlight:tone(accent,[...back,mix(accent,panel,.09)]),
    shadow:dark?'#000000':'#141822',
    'signal-end':glass?'#e2735f':mix(accent,ink,.66),
    'signal-echo':glass?'#8574de':mix(ink,accent,.47)
  };
}
export function applyPalette(root,scheme,accent,glass) {
  const colors=semanticPalette(scheme,accent,glass);
  for (const [key,value] of Object.entries(colors)) {
    const name='--vn-'+key;
    if (root.style.getPropertyValue(name)!==value)root.style.setProperty(name,value);
  }
  root.dataset.tone=luminance(colors.panel)<.179?'dark':'light';
  root.ownerDocument.querySelector('meta[name="theme-color"]')?.setAttribute('content',colors.canvas);
}
