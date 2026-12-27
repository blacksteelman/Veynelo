import {preferenceOf,syncMotion} from './next/move.js';
import {applyPalette} from './next/color.js';
import {motionAllowed,stopEntranceMotion} from './motion.js';
// Shared, allow-listed design schema. No arbitrary CSS, remote URLs or HTML.
export const ROOM_BANNER_LIMIT=240_000;
const hex=(value,fallback)=>/^#[\da-f]{6}$/i.test(value||'')?value.toLowerCase():fallback;
const choice=(value,values,fallback)=>values.includes(value)?value:fallback;
const number=(value,min,max,fallback)=>Number.isFinite(Number(value))?Math.round(Math.max(min,Math.min(max,Number(value)))):fallback;
export function normalizeRoomDesign(value={}) {
  value=value&&typeof value==='object'?value:{};
  // No accent unless the owner chose one; the old default (#9295ff) counts as unset.
  const accent=hex(value.accent,'');
  return {accent:accent==='#9295ff'?'':accent,description:String(value.description||'').replace(/[<>\u0000-\u001f\u007f]/g,'').trim().slice(0,160),
    banner:typeof value.banner==='string'&&value.banner.length<=ROOM_BANNER_LIMIT&&/^data:image\/(?:jpeg|webp|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(value.banner)?value.banner:'',
    position:number(value.position??50,0,100,50),dim:number(value.dim??45,20,80,45)};
}
// One token table: every surface is designed as a dark AND a light pair, so the
// light theme is not a patch over the dark one. Order: canvas, panel, raised,
// muted text, ink (main text), line (hairlines), soft (tertiary text).
// "Очаг" is the VEYNELO identity: evening conversation by a lamp — warm charcoal,
// warm white, amber light; the light pair is linen and ink.
export const SCHEMES={
  // "Терминал": green phosphor on a black tube (dark); dark green ink on pale terminal paper (light).
  terminal:{dark:['#020b04','#04140a','#072010','#44d672','#8dffae','#39ff7a2e','#2c9a50'],light:['#e4f0dc','#eef7e8','#d6e8cc','#2d6b3c','#0d3a1a','#0d3a1a29','#4f8a5d']},
  // «Зона»: a field PDA in a restricted zone — olive, rust and an amber screen.
  zone:{dark:['#12151a','#171b21','#1f242b','#8f979f','#d6dade','#343b44','#6a727b'],light:['#12151a','#171b21','#1f242b','#8f979f','#d6dade','#343b44','#6a727b']},
  // «Олива»: an early-2000s desktop game launcher — olive panels with bevelled edges, pale text, yellow highlights.
  olive:{dark:['#3e4637','#4c5844','#5a6a50','#a0aa95','#dfe5d8','#2a3025','#8c9585'],light:['#3e4637','#4c5844','#5a6a50','#a0aa95','#dfe5d8','#2a3025','#8c9585']},
  // «Неон»: synthwave night — deep violet, magenta and cyan light.
  neon:{dark:['#0b0320','#170935e6','#22104a','#c9b6ff','#fdf3ff','#ff2fb340','#9c86d6'],light:['#fbf2ff','#ffffffe6','#f3e3ff','#6b3d8f','#2a0845','#ff2fb333','#8e6aa8']},
  glass:{dark:['#0b0d12','#11141c','#171b26','#9aa4b8','#f3f5f9','#ffffff17','#6d768a'],light:['#f4f5f9','#ffffff','#ebeef5','#525c70','#141822','#14182218','#6d778c']},
  midnight:{dark:['#080c15','#0f1523','#151e30','#97a8c4','#eef4ff','#60a5fa26','#6b7d9e'],light:['#eff4fc','#ffffff','#e2ebf8','#445878','#0f1c33','#0f1c331c','#667996']},
  oled:{dark:['#000000','#090b0f','#12161f','#98a1b0','#f5f7fa','#ffffff16','#697282'],light:['#f7f7f8','#ffffff','#eceef2','#525866','#111318','#1113181a','#707685']},
  aurora:{dark:['#090d12','#10171f','#16202b','#9ab5b2','#edf7f5','#34d39926','#6e8b88'],light:['#eff7f5','#ffffff','#e1f0ec','#3f635e','#0f2421','#0f24211a','#62847f']},
  hearth:{dark:['#14110f','#1b1714','#25201c','#a89b8e','#f2ebe3','#ffffff14','#7d7167'],light:['#f5efe7','#fffcf8','#ece4d9','#6c6056','#2a221c','#2a221c1f','#8a7d72']},
  graphite:{dark:['#101216','#16191f','#1e222b','#9ea5b3','#f1f3f7','#ffffff14','#717887'],light:['#f3f5f9','#ffffff','#e9edf5','#536077','#1c273a','#1b315419','#6b798e']},
  slate:{dark:['#151d23','#1d2830','#28353e','#9bacb8','#e9f0f3','#ffffff12','#75878f'],light:['#f1f5f6','#ffffff','#e5ecee','#4f6168','#1a2a30','#1a2a301c','#6a7c83']},
  ink:{dark:['#090c12','#101620','#1b2330','#9aa8bb','#e8eef8','#ffffff10','#6f7d92'],light:['#f2f4f8','#ffffff','#e6eaf2','#4f5c72','#161f2e','#161f2e1a','#697690']},
  warm:{dark:['#1c1918','#272321','#332e2a','#b6a79c','#f3ece6','#ffffff12','#85786e'],light:['#f6f1ec','#fffdfa','#ece5dd','#6b5f55','#2b231e','#2b231e1c','#8a7c71']}
};
const TOKEN_NAMES=['--design-bg','--design-panel','--design-raised','--design-muted','--design-ink','--design-line','--design-soft'];
// Kept for swatches and older callers: the dark tuple of each surface.
export const palettes=Object.fromEntries(Object.entries(SCHEMES).map(([id,scheme])=>[id,scheme.dark]));
// Four ambient options. Weak older effects map to their nearest honest replacement.
export const ATMOSPHERES=[['void','Чисто','Без фона'],['aurora','Сияние','Мягкий свет сверху'],['horizon','Горизонт','Тёплая линия внизу'],['dots','Точки','Тихая сетка к центру']];
const LEGACY_ATMOSPHERE={nebula:'aurora',grid:'dots'};
export function normalizeDesign(value={}) {
  value=value&&typeof value==='object'?value:{};
  const atmosphere=LEGACY_ATMOSPHERE[value.atmosphere]||value.atmosphere;
  return {mode:choice(value.mode,['dark','light','system'],'dark'),surface:choice(value.surface,Object.keys(SCHEMES),'glass'),accent:hex(value.accent,'#ff9c62'),density:choice(value.density,['comfortable','balanced','dense'],'balanced'),
    atmosphere:choice(atmosphere,ATMOSPHERES.map(([id])=>id),'void'),intensity:number(value.intensity??40,0,100,40),
    textSize:number(value.textSize??14,12,18,14),radius:number(value.radius??14,4,24,14),motion:preferenceOf(value)!=='disabled',motionMode:preferenceOf(value),followRoom:value.followRoom!==false};
}
export function loadDesign(){
  try{
    const stored=JSON.parse(localStorage.getItem('voxora-design-v1')||'{}');
    return normalizeDesign(stored);
  }catch{return normalizeDesign();}
}
export function saveDesign(value){localStorage.setItem('voxora-design-v1',JSON.stringify(normalizeDesign(value)));}
export const DESIGN_PRESETS={
  glass:{label:'VEYNELO',surface:'glass',accent:'#ff9c62',density:'balanced',textSize:14,radius:14},
  midnight:{label:'Полночь',surface:'midnight',accent:'#60a5fa',density:'balanced',textSize:14,radius:14},
  oled:{label:'OLED',surface:'oled',accent:'#ff9c62',density:'balanced',textSize:14,radius:12},
  ink:{label:'Чернила',surface:'ink',accent:'#92ace2',density:'balanced',textSize:14,radius:12},
  studio:{label:'Графит',surface:'graphite',accent:'#8b95ff',density:'balanced',textSize:14,radius:12},
  aurora:{label:'Аврора',surface:'aurora',accent:'#34d399',density:'balanced',textSize:14,radius:14},
  olive:{label:'Олива',surface:'olive',accent:'#c4b550',density:'dense',textSize:14,radius:4},
  zone:{label:'Зона',surface:'zone',accent:'#e3a23a',density:'balanced',textSize:14,radius:6},
  neon:{label:'Неон',surface:'neon',accent:'#ff2fb3',density:'balanced',textSize:14,radius:14},
  terminal:{label:'Терминал',surface:'terminal',accent:'#39ff7a',density:'balanced',textSize:14,radius:4},
  hearth:{label:'Очаг',surface:'hearth',accent:'#e9a15b',density:'balanced',textSize:14,radius:14},
  moss:{label:'Мох',surface:'slate',accent:'#7bd4b0',density:'balanced',textSize:14,radius:10},
  ember:{label:'Угли',surface:'warm',accent:'#ebb47d',density:'dense',textSize:14,radius:6}
};
export function accentTextColor(value) {
  const rgb=hex(value,'#9295ff').slice(1).match(/../g).map(channel=>parseInt(channel,16)/255);
  const linear=rgb.map(channel=>channel<=.04045?channel/12.92:((channel+.055)/1.055)**2.4);
  const luminance=linear[0]*.2126+linear[1]*.7152+linear[2]*.0722;
  // Pick the higher-contrast endpoint, including very dark custom room accents.
  return (luminance+.05)/.05 >= 1.05/(luminance+.05) ? '#000000' : '#ffffff';
}
export function applyDesign(value,roomValue,active=false){
  const settings=normalizeDesign(value),room=normalizeRoomDesign(roomValue),root=document.documentElement;
  let accent=active&&settings.followRoom&&room.accent?room.accent:settings.accent;
  root.dataset.density=settings.density;syncMotion(root,settings.motionMode);root.dataset.design=settings.surface;
  root.dataset.atmosphere=settings.intensity===0?'void':settings.atmosphere;
  root.style.setProperty('--ambient-strength',String(settings.intensity/100));
  const light=settings.mode==='light'||settings.mode==='system'&&globalThis.matchMedia?.('(prefers-color-scheme: light)').matches;
  root.dataset.colorScheme=light?'light':'dark';root.style.colorScheme=light?'light':'dark';
  // «Терминал» is phosphor green only: a user or room accent must not tint it amber.
  if(settings.surface==='terminal')accent=light?'#0d6b2c':'#39ff7a';
  // «Олива» keeps its launcher yellow for highlights.
  if(settings.surface==='olive')accent='#c4b550';
  root.style.setProperty('--design-on-accent',accentTextColor(accent));
  if(!motionAllowed(root))stopEntranceMotion(root);
  const tokens=SCHEMES[settings.surface][light?'light':'dark'];
  applyPalette(root,tokens,accent,settings.surface==='glass'&&!light);
  TOKEN_NAMES.forEach((key,index)=>root.style.setProperty(key,tokens[index]));
  for(const [key,value] of Object.entries({'--design-accent':accent,'--design-radius':`${settings.radius}px`,'--design-text':`${settings.textSize}px`}))root.style.setProperty(key,value);
  updateRoomBanner(room,active&&settings.followRoom);
}
export function updateRoomBanner(value,visible){
  const room=normalizeRoomDesign(value),container=document.querySelector('.room-content');if(!container)return;
  let banner=container.querySelector('.room-design-banner');
  if(!visible||(!room.banner&&!room.description)){banner?.remove();return;}
  // A slim line under the header: info mark + description (one line; click to read all). A cover is a thin strip behind it.
  if(!banner){banner=document.createElement('section');banner.className='room-design-banner';banner.setAttribute('aria-label','О комнате');
    banner.innerHTML='<i aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/></svg></i><p></p>';
    banner.addEventListener('click',()=>banner.classList.toggle('is-open'));container.prepend(banner);}
  banner.style.backgroundImage=room.banner?`linear-gradient(rgba(8,10,16,${room.dim/100}),rgba(8,10,16,${Math.min(.92,room.dim/100+.18)})),url("${room.banner}")`:'none';
  banner.style.backgroundPosition=`center ${room.position}%`;banner.classList.toggle('has-cover',Boolean(room.banner));
  banner.querySelector('p').textContent=room.description||'Описание комнаты не задано';
}
export async function bannerData(file){
  if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>20*1024*1024)throw new Error('Выбери PNG, JPG или WebP до 20 МБ.');
  const image=await createImageBitmap(file);
  try{
    if(!image.width||!image.height||image.width*image.height>60_000_000)throw new Error('Слишком большое разрешение изображения.');
    const canvas=document.createElement('canvas');const scale=Math.min(1,1440/image.width,900/image.height);canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    for(const quality of [.85,.7,.5,.3]){const result=canvas.toDataURL('image/webp',quality);if(result.length<=ROOM_BANNER_LIMIT)return result;}
    throw new Error('Изображение слишком сложное. Выбери файл меньшего размера.');
  }finally{image.close();}
}

