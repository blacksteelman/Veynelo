// Motion DOM curves are sampled once by the asset build. Playback and
// interruption use the WebView compositor, without an idle animation loop.
import {curves} from './curves.js';
import {iconSpring} from './inks.js';

const active = new Set();
const jobs = new WeakMap();
const modes=['full','balanced','minimal','disabled'];
const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const ease = value => globalThis.CSS?.supports?.('animation-timing-function',value) ? value : 'cubic-bezier(.2,.72,.2,1)';
export const easing = Object.freeze({
  settle:ease(curves.settle), tap:ease(curves.tap), icon:ease(iconSpring),
  // easeOutCubic stays within the control even when reversing mid-flight.
  // See media/calibration for the interruption and overshoot experiment.
  select:'cubic-bezier(.3333333333,1,.6666666667,1)',
  out:'cubic-bezier(.16,.8,.24,1)', close:'cubic-bezier(.28,.08,.6,1)'
});
export const times=Object.freeze({hover:100,press:80,menu:148,panel:194,dialog:218,leave:134,layout:210,icon:166});
export function modeFor(root=globalThis.document?.documentElement) {
  if (!root || root.ownerDocument?.hidden || root.dataset.background==='1' ||
      (root.dataset.motion==='off'&&root.dataset.motionEffective!=='minimal'&&root.dataset.motionMode!=='minimal') || root.dataset.motionMode==='disabled' || reduce?.matches) return 'disabled';
  if (root.dataset.fx==='eco' || root.dataset.motionMode==='minimal') return 'minimal';
  return root.dataset.motionMode==='full'?'full':'balanced';
}
export function milliseconds(kind,mode=modeFor()) {
  if (mode==='disabled') return 0;
  if (mode==='minimal') return ['menu','panel','dialog','leave'].includes(kind)?76:0;
  return Math.round((times[kind]??times.panel)*(mode==='full'?1.07:1));
}
export function cancelMoves(){for(const job of [...active])job.cancel();}
export function cancelOn(node,key){jobs.get(node)?.get(key)?.cancel();}
export function move(node,key,frames,{kind='panel',mode=modeFor(),duration=milliseconds(kind,mode),
  curve=easing.out,delay=0,done=()=>{},fill='backwards'}={}) {
  cancelOn(node,key);
  if (!node?.animate || !duration || mode==='disabled' || !node.isConnected) {done();return null;}
  let animation;
  try {animation=node.animate(frames,{duration,delay,easing:curve,fill});}
  catch {done();return null;}
  animation.id='vn-'+key;
  let entries=jobs.get(node);
  if (!entries) {entries=new Map();jobs.set(node,entries);}
  entries.set(key,animation);
  active.add(animation);
  const cleanup=()=>{
    if (!active.delete(animation))return;
    if (entries.get(key)===animation)entries.delete(key);
    done();
  };
  animation.onfinish=animation.oncancel=cleanup;
  return animation;
}
export function stagger(index,mode=modeFor()){
  return mode==='full'?curves.sequence[Math.min(curves.sequence.length-1,index)]:mode==='balanced'?Math.min(index,4)*14:0;
}
export function beforeMove(nodes,key=node=>node) {
  if (!milliseconds('layout'))return null;
  const before=new Map();
  for (const n of nodes) {
    if (!n.isConnected)continue;
    const r=n.getBoundingClientRect();
    if (r.width && r.height && r.bottom>0 && r.top<n.ownerDocument.defaultView.innerHeight)before.set(key(n),r);
  }
  return before;
}
export function afterMove(before,nodes,key=node=>node) {
  if (!before?.size)return;
  const list=Array.from(nodes).filter(n=>before.has(key(n))&&n.isConnected);
  for(const node of list)cancelOn(node,'layout');
  const mode=modeFor();
  if(!milliseconds('layout',mode))return;
  const positions=list.map(n=>n.getBoundingClientRect());
  list.forEach((node,index)=>{
    const a=before.get(key(node)),b=positions[index];
    if (!b.width||!b.height)return;
    const x=a.left+(a.width-b.width)/2-b.left,y=a.top+(a.height-b.height)/2-b.top;
    if (Math.max(Math.abs(x),Math.abs(y),Math.abs(a.width-b.width),Math.abs(a.height-b.height))<2)return;
    // Never squash text across a large change of aspect ratio. A short
    // reveal keeps the new controls legible and at their final hit targets.
    if (Math.max(a.width/b.width,b.width/a.width,a.height/b.height,b.height/a.height)>1.6) {
      move(node,'layout',[{opacity:.5,scale:'.97'},{opacity:1,scale:'1'}],{kind:'layout',mode});
    } else {
      move(node,'layout',[
        {translate:`${x}px ${y}px`,scale:`${a.width/b.width} ${a.height/b.height}`},
        {translate:'0px 0px',scale:'1 1'}
      ],{kind:'layout',mode,curve:easing.settle});
    }
  });
}
reduce?.addEventListener?.('change',cancelMoves);
globalThis.document?.addEventListener('visibilitychange',()=>{if(document.hidden)cancelMoves();});

export const motionLabels = Object.freeze({
  full:'Полное', balanced:'Сбалансированное', minimal:'Минимальное', disabled:'Выключено'
});
export const motionHints = Object.freeze({
  full:'Пружины, последовательное появление элементов и реакция пульта на курсор.',
  balanced:'Короткие переходы между экранами и плавная индикация голоса.',
  minimal:'Только короткое затухание при смене панелей. Индикаторы показывают текущий уровень.',
  disabled:'Мгновенная смена состояний. Измерители громкости и прогресса продолжают работать.'
});
export function preferenceOf(value={}) {
  const mode=value?.motionMode;
  if(value?.motion===false)return 'disabled';
  if(modes.includes(mode))return mode;
  return 'balanced';
}
export function syncMotion(root,chosen) {
  const mode=modes.includes(chosen)?chosen:'balanced';
  const effective=reduce?.matches||mode==='disabled'?'disabled':root.dataset.fx==='eco'?'minimal':mode;
  if(root.dataset.motionMode!==mode)root.dataset.motionMode=mode;
  if(root.dataset.motionEffective!==effective){
    root.dataset.motionEffective=effective;
    // Existing theme painters rely on this boolean. Never briefly start them
    // when accessibility or the low-overhead mode has disabled motion.
    root.dataset.motion=['minimal','disabled'].includes(effective)?'off':'on';
    for(const name of ['hover','press','menu','dialog','panel'])
      root.style.setProperty('--vn-'+name+'-ms',milliseconds(name,effective)+'ms');
    if(['minimal','disabled'].includes(effective))cancelMoves();
  }
  return effective;
}
export function reveal(node,kind='panel',side='bottom') {
  const mode=modeFor();
  const duration=milliseconds(kind,mode);
  if (!node||!duration)return;
  const distance=kind==='menu'?4:8;
  const delta={top:'0 -'+distance+'px',bottom:'0 '+distance+'px',left:'-'+distance+'px 0',right:distance+'px 0'}[side];
  const frames=mode==='minimal'?[{opacity:.65},{opacity:1}]:
    [{opacity:.32,translate:delta,scale:kind==='dialog'?'.978':'.992'},{opacity:1,translate:'0px 0px',scale:'1'}];
  return move(node,'reveal',frames,{mode,kind,duration,curve:kind==='dialog'?easing.settle:easing.out});
}
export const scrolling=()=>milliseconds('layout')?'smooth':'auto';
reduce?.addEventListener?.('change',()=>{
  const root=globalThis.document?.documentElement;
  if(root?.dataset.motionMode)syncMotion(root,root.dataset.motionMode);
});
