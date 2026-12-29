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
    new THREE.TorusGeometry(1.08,.046,14,96),
    new THREE.MeshStandardMaterial({color:accent,roughness:.34,metalness:.28,transparent:true,opacity:.92})
  );
  ring.rotation.x=1.12;
  const inner=new THREE.Mesh(
    new THREE.TorusGeometry(.72,.016,10,80),
    new THREE.MeshStandardMaterial({color:accent,roughness:.4,metalness:.16,transparent:true,opacity:.55})
  );
  inner.rotation.x=1.05;
  inner.rotation.z=-.35;
  const halo=new THREE.Mesh(
    new THREE.TorusGeometry(1.36,.016,8,112),
    new THREE.MeshStandardMaterial({color:echo,roughness:.3,metalness:.14,transparent:true,opacity:.58})
  );
  halo.rotation.x=1.28;
  halo.rotation.z=.4;
  const knot=new THREE.Mesh(
    new THREE.TorusKnotGeometry(.42,.11,112,14),
    new THREE.MeshStandardMaterial({color:echo,roughness:.46,metalness:.12,transparent:true,opacity:.62})
  );
  const dust=new THREE.BufferGeometry();
  const dots=new Float32Array(72*3);
  for(let i=0;i<72;i++){
    const a=i*2.399;
    const r=.48+(i%9)*.1;
    dots[i*3]=Math.cos(a)*r;
    dots[i*3+1]=Math.sin(a*1.7)*.48;
    dots[i*3+2]=Math.sin(a)*r*.38;
  }
  dust.setAttribute('position',new THREE.BufferAttribute(dots,3));
  const sparks=new THREE.Points(dust,new THREE.PointsMaterial({color:accent,size:.042,transparent:true,opacity:.74,depthWrite:false}));
  group.add(ring,inner,halo,knot,sparks);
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
    inner.rotation.z=-.35+t*.16;
    halo.rotation.z=.4-t*.08;
    knot.rotation.y=t*.18;
    knot.rotation.x=.4+Math.sin(t*.2)*.04;
    sparks.rotation.y=t*.05;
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
      inner.geometry.dispose();
      halo.geometry.dispose();
      knot.geometry.dispose();
      dust.dispose();
      ring.material.dispose();
      inner.material.dispose();
      halo.material.dispose();
      knot.material.dispose();
      sparks.material.dispose();
      renderer.dispose();
      canvas.remove();
    }
  };
  start();
}
let syncing=false;
function sync(){
  if(syncing)return;
  syncing=true;
  try{
    const print=host();
    if(!print){stop();return;}
    if(live?.canvas.isConnected&&print.contains(live.canvas)){
      live.start();
      return;
    }
    stop();
    mount(print);
  }finally{syncing=false;}
}
export function watchLobbyScene(){
  if(watching)return;
  watching=true;
  const tree=new MutationObserver(()=>{watchLobby();sync();});
  tree.observe(document.documentElement,{childList:true,subtree:true});
  const root=new MutationObserver(sync);
  root.observe(document.documentElement,{attributes:true,attributeFilter:['data-design','data-motion','data-motion-mode','data-motion-effective','data-fx','class']});
  const lobby=new MutationObserver(sync);
  const watchLobby=()=>{
    const node=document.querySelector('.classic-lobby');
    if(node)lobby.observe(node,{attributes:true,attributeFilter:['class']});
  };
  watchLobby();
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  sync();
}
