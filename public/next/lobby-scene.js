// One quiet Three.js scene behind the glass lobby hero.
// Olive, Terminal and Zone keep their own frames. The call never starts this loop.
import {modeFor} from './move.js';

const HERITAGE=new Set(['olive','terminal','zone']);
let watching=false;
let live=null;
let loading=0;

function glassLobby(){
  const design=document.documentElement.dataset.design;
  return !HERITAGE.has(design);
}
function still(){
  const mode=modeFor();
  return mode==='disabled'||mode==='minimal';
}
function host(){
  if(!glassLobby()||document.querySelector('#leave'))return null;
  const print=document.querySelector('.classic-lobby .lobby-header-main .vn-horizon-print');
  if(!print||print.closest('.classic-lobby')?.classList.contains('connect-open'))return null;
  return print;
}
function tone(name,fallback){
  const value=getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value||fallback;
}
function stop(){
  if(!live)return;
  live.stop();
  live=null;
}
async function mount(print){
  const ticket=++loading;
  let THREE;
  try{THREE=await import('../vendor/three/three.module.min.js');}
  catch{return;}
  if(ticket!==loading||host()!==print||print.querySelector('.vn-lobby-scene'))return;
  const canvas=document.createElement('canvas');
  canvas.className='vn-lobby-scene';
  canvas.setAttribute('aria-hidden','true');
  canvas.tabIndex=-1;
  let renderer;
  try{renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});}
  catch{return;}
  if(ticket!==loading||host()!==print){renderer.dispose();return;}
  print.prepend(canvas);

  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(32,1,.1,20);
  camera.position.set(0,0.12,4.4);
  const accent=new THREE.Color(tone('--vn-accent','#ff9c62'));
  const echo=new THREE.Color(tone('--vn-signal-echo',tone('--vn-ink','#f3f5f9')));
  const group=new THREE.Group();
  const ring=new THREE.Mesh(
    new THREE.TorusGeometry(1.02,.038,12,80),
    new THREE.MeshStandardMaterial({color:accent,roughness:.4,metalness:.2,transparent:true,opacity:.78})
  );
  ring.rotation.x=1.12;
  const knot=new THREE.Mesh(
    new THREE.TorusKnotGeometry(.4,.1,96,12),
    new THREE.MeshStandardMaterial({color:echo,roughness:.52,metalness:.1,transparent:true,opacity:.46})
  );
  group.add(ring,knot);
  scene.add(group);
  scene.add(new THREE.AmbientLight(0xffffff,.78));
  const key=new THREE.DirectionalLight(0xffffff,.9);
  key.position.set(2.2,1.6,3);
  scene.add(key);

  const fit=()=>{
    const box=canvas.getBoundingClientRect();
    const width=Math.max(1,Math.round(box.width));
    const height=Math.max(1,Math.round(box.height));
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.25));
    renderer.setSize(width,height,false);
    camera.aspect=width/height;
    camera.updateProjectionMatrix();
    // Keep the orbit in the open wave field, left of the headset.
    group.position.x=width<420?-.18:-1.05;
    group.scale.setScalar(width<420?.78:1);
  };
  const draw=time=>{
    const t=time/1000;
    ring.rotation.z=t*.12;
    knot.rotation.y=t*.18;
    knot.rotation.x=.4+Math.sin(t*.2)*.04;
    renderer.render(scene,camera);
  };
  let frame=0;
  const loop=time=>{
    frame=0;
    if(!live||live.canvas!==canvas)return;
    if(document.hidden||still()||host()!==print){canvas.dataset.vnScene=still()?'still':'paused';if(still())draw(0);return;}
    draw(time);
    frame=requestAnimationFrame(loop);
  };
  const start=()=>{
    fit();
    if(still()||document.hidden){draw(0);canvas.dataset.vnScene='still';return;}
    canvas.dataset.vnScene='live';
    if(!frame)frame=requestAnimationFrame(loop);
  };
  const resize=new ResizeObserver(start);
  resize.observe(print);
  live={
    canvas,
    start,
    stop(){
      loading++;
      if(frame)cancelAnimationFrame(frame);
      resize.disconnect();
      ring.geometry.dispose();
      knot.geometry.dispose();
      ring.material.dispose();
      knot.material.dispose();
      renderer.dispose();
      canvas.remove();
    }
  };
  start();
}
function sync(){
  const print=host();
  if(!print){stop();return;}
  if(live?.canvas.isConnected&&print.contains(live.canvas)){
    live.start();
    return;
  }
  stop();
  mount(print);
}
export function watchLobbyScene(){
  if(watching)return;
  watching=true;
  const observer=new MutationObserver(sync);
  observer.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['data-design','data-motion','data-motion-mode','data-motion-effective','data-fx','class']});
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  sync();
}
