// Offline capture fixture 1. A real glTF scene, no rendering in the VEYNELO
// webview. A frame is requested only on a user gesture or a resize.
import {Scene,OrthographicCamera,WebGLRenderer,Color,DirectionalLight,AmbientLight,
  Box3,Vector3,Group,ACESFilmicToneMapping,LinearSRGBColorSpace} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {Motor} from './node_modules/lume/dist/core/Motor.js';

export async function mount({geometry,poster}){
  document.body.innerHTML=`<main id="scene"></main><div class="info"><b>headset.glb</b><span id="spec"></span></div>
    <div class="corner"><button aria-pressed="false">Сетка</button></div>
    <output></output>`;
  const root=document.querySelector('main');
  const toggle=document.querySelector('button');
  const status=document.querySelector('output');
  const scene=new Scene(),holder=new Group();
  scene.add(holder);
  let renderer;
  const fallback=()=>{
    root.innerHTML=`<img style="width:100%;height:100%;object-fit:contain;" alt="Blender" src="${poster}">`;
    toggle.hidden=true;
    document.querySelector('#spec').textContent='Blender · статический рендер';
    window.ready='poster';
  };
  try{renderer=new WebGLRenderer({alpha:true,antialias:true});}catch{return fallback();}
  const model=(await new GLTFLoader().parseAsync(Uint8Array.from(atob(geometry),c=>c.charCodeAt(0)).buffer,'')).scene;
  const centre=new Box3().setFromObject(model);
  const extent=centre.getSize(new Vector3());
  model.position.sub(centre.getCenter(new Vector3()));
  const scale=3.92/Math.max(extent.x,extent.y,extent.z);
  holder.add(model);
  holder.scale.setScalar(scale);
  const nodes=[],materials=new Set();
  let triangles=0;
  model.traverse(o=>{
    if(!o.isMesh)return;
    nodes.push(o);materials.add(o.material);
    triangles+=(o.geometry.index?.count||o.geometry.getAttribute('position').count)/3;
  });
  document.querySelector('#spec').textContent=triangles.toLocaleString('ru')+' треуг.  /  '+materials.size+' материалов';
  const camera=new OrthographicCamera(-4,4,2.5,-2.5,.1,100);
  camera.position.set(0,0,10);camera.lookAt(0,0,0);
  let a=-.84,b=.23,drag,done=false;
  function paint(){
    if(done)return;
    holder.rotation.set(b,a,.14);
    renderer.render(scene,camera);
    status.textContent=Math.round(a*180/Math.PI)+'°  /  '+Math.round(b*180/Math.PI)+'°';
  }
  function wake(){Motor.once(paint,false);}
  function resize(){
    const w=innerWidth,h=innerHeight;
    renderer.setSize(w,h,false);
    const radius=Math.max(2.48,2.45*h/w);
    camera.top=radius;camera.bottom=-radius;
    camera.left=-radius*w/h;camera.right=-camera.left;camera.updateProjectionMatrix();wake();
  }
  scene.add(new AmbientLight(0xb3c1e0,1.9));
  function light(color,strength,...p){
    const lamp=new DirectionalLight(new Color(color),strength);
    lamp.position.set(...p);
    scene.add(lamp);
  }
  light(0xffe9da,3.6,2,5,5);
  light(0xff9340,9,-4,-1,1);
  light(0xbbf6ff,11,1,3,-3);
  light(0xa295ff,7,5,-2,-1);
  renderer.toneMapping=ACESFilmicToneMapping;renderer.toneMappingExposure=1.3;
  root.append(renderer.domElement);
  root.onpointerdown=e=>{root.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,a,b];};
  root.onpointermove=e=>{
    if(!drag)return;
    a=drag[2]+(e.clientX-drag[0])/160;
    b=Math.max(-1.3,Math.min(1.3,drag[3]+(e.clientY-drag[1])/165));wake();
  };
  root.onlostpointercapture=()=>{drag=null;};
  toggle.onclick=()=>{
    const active=toggle.getAttribute('aria-pressed')!=='true';
    toggle.setAttribute('aria-pressed',active);
    for(const mat of materials)mat.wireframe=active;
    wake();
  };
  addEventListener('resize',resize);resize();
  addEventListener('pagehide',()=>{
    done=true;removeEventListener('resize',resize);
    for(const el of nodes)el.geometry.dispose();
    for(const m of materials)m.dispose();
    renderer.dispose();renderer.forceContextLoss();root.replaceChildren();
  },{once:true});
  Motor.once(()=>{window.ready='three';});
}
