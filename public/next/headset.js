// Draw on demand, never on a timer. Only the fixed local Blender export
// is supported. It has 13 triangle primitives, flat scene and no textures,
// animations, external buffers, plug-ins, skins or optional extensions.
import {modelHash} from './mesh.js';

const VERTEX=`#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
uniform vec4 rotation;
uniform vec3 offset;
uniform vec2 scale;
uniform mat3 camera;
out vec3 n;
out vec3 world;
out vec3 viewPos;
vec3 turn(vec3 p){return p+2.*cross(rotation.xyz,cross(rotation.xyz,p)+rotation.w*p);}
void main(){
  world=turn(position)+offset;
  n=camera*turn(normal);
  viewPos=camera*(world-vec3(0.,.208,.04));
  gl_Position=vec4(viewPos.xy*scale,-viewPos.z*.2,1.);
}`;

const PIXEL=`#version 300 es
precision highp float;
in vec3 n;
in vec3 world;
in vec3 viewPos;
uniform vec3 accent;
uniform vec3 edge;
uniform vec3 studio;
uniform float daylight;
uniform int finish;
uniform float channel;
out vec4 colour;

float spot(vec3 direction,vec3 origin,float power){
  return pow(clamp(dot(direction,normalize(origin)),0.,1.),power);
}
float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
void main(){
  vec3 N=normalize(n)*(gl_FrontFacing?1.:-1.);
  vec3 V=vec3(0.,0.,1.);
  vec3 R=reflect(-V,N);
  float rim=pow(1.-max(0.,N.z),3.5);
  float top=max(0.,dot(N,normalize(vec3(-.4,1.,.3))));
  float bottom=max(0.,dot(N,normalize(vec3(.5,-1.,-.1))));
  float highlight=spot(R,vec3(-.54,.8,.62),7.);
  float narrow=spot(R,vec3(.77,.34,.70),53.);
  float glow=spot(R,vec3(.2,.82,-.58),14.);
  float strip=exp(-abs(dot(R,normalize(vec3(.18,1.,-.35))))*25.);
  float reflectivity=.40;
  vec3 base=mix(vec3(.115,.115,.15),studio,.1);
  bool cloth=finish==4||finish==7;
  bool copper=finish==2||finish==3||finish==9;
  bool bright=finish>=11||finish==9;
  if(finish==0){base=vec3(.34,.36,.40);reflectivity=.72;}
  if(finish==1){base=mix(vec3(.12,.1,.17),edge,.13);reflectivity=.54;}
  if(finish==5){base=vec3(.056,.06,.095);reflectivity=.64;}
  if(finish==6){base=vec3(.14,.16,.20);reflectivity=.54;}
  if(finish==8){base=vec3(.11,.12,.16);reflectivity=.36;}
  if(finish==10){base=vec3(.082,.09,.14);reflectivity=.32;}
  if(copper){base=accent*(finish==3?.78:.88);reflectivity=.55;}
  if(cloth){
    base=finish==4?vec3(.115,.125,.145):vec3(.062,.065,.091);
    reflectivity=.07;
    base+=.023*(hash(floor(world.zy*238.)+world.x)-.5);
  }
  float lit=step(.48,world.x*channel)*(1.-smoothstep(.16,.82,world.y));
  vec3 cool=mix(vec3(.7,.86,1.),edge,.14);
  vec3 diffuse=(.62+.16*daylight+top*.66+bottom*.09)*base;
  vec3 spec=cool*(highlight*.94+narrow*.74+glow*.9);
  spec+=mix(edge,cool,.46)*(strip*.33+.18*max(0.,R.x));
  spec+=accent*spot(R,vec3(-.90,.07,-.32),5.)*.92;
  spec+=edge*spot(R,vec3(.90,.3,-.67),6.)*1.25;
  vec3 col=diffuse+reflectivity*spec;
  col+=rim*(.38+.33*top)*mix(accent,edge,smoothstep(-1.,.4,N.x))*(cloth?.49:1.);
  if(bright)col=mix(finish==11?vec3(1.):accent,vec3(1.),.15+.35*lit);
  if(channel!=0.){
    col*=mix(1.-.42*step(.2,-world.x*channel),1.,smoothstep(.3,1.3,world.y));
    col+=accent*lit*(.1+.22*rim+.24*reflectivity);
    if(copper||bright)col+=lit*accent*.44;
  }
  colour=vec4(clamp(col,0.,1.),1.);
}`;

// Validate the small subset used by this single asset before creating a GL context.
export function geometry(data){
  const dv=new DataView(data),u=i=>dv.getUint32(i,true);
  const require=ok=>{if(!ok)throw Error('Unexpected stereo model layout');};
  require(data.byteLength>=32&&data.byteLength<2e6&&u(0)===0x46546c67&&u(4)===2&&u(8)===data.byteLength&&u(16)===0x4E4F534A);
  const start=20+u(12);
  require(start+8<=data.byteLength&&u(start+4)===0x004e4942&&start+8+u(start)===data.byteLength);
  const scene=JSON.parse(new TextDecoder().decode(new Uint8Array(data,20,u(12))));
  require(!scene.buffers[0].uri&&scene.buffers.length===1&&scene.nodes.length===13);
  const raw=new Uint8Array(data,start+8);
  const describe=(i,index=false)=>{
    const a=scene.accessors[i],v=scene.bufferViews[a.bufferView];
    const offset=(a.byteOffset||0)+(v.byteOffset||0);
    const size=index?2:12;
    require(v.buffer===0&&!v.byteStride&&a.componentType===(index?5123:5126)&&a.type===(index?'SCALAR':'VEC3')&&
      a.count>0&&offset>=0&&offset+a.count*size<=raw.byteLength);
    return {offset,count:a.count};
  };
  const objects=scene.nodes.map(node=>{
    const mesh=scene.meshes[node.mesh],p=mesh.primitives[0];
    require(!node.children&&!node.scale&&!node.matrix&&mesh.primitives.length===1&&(p.mode??4)===4);
    const pos=describe(p.attributes.POSITION),norm=describe(p.attributes.NORMAL),indices=describe(p.indices,true);
    require(pos.count===norm.count&&indices.count%3===0);
    return {offset:node.translation||[0,0,0],rotation:node.rotation||[0,0,0,1],finish:p.material,pos,norm,indices};
  });
  return {raw,objects};
}

function camera(yaw,pitch){
  const c=Math.cos(yaw),s=Math.sin(yaw),u=Math.cos(pitch),t=Math.sin(pitch);
  return [c,t*s,-u*s, 0,u,t, s,-t*c,u*c];
}
// ThreeUI's renderer separates drawing, backing size and disposal. This one
// has one VAO per material, no dynamic textures, no simulation or post-pass.
function renderContext(canvas,model){
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,stencil:false,
    depth:true,preserveDrawingBuffer:false,powerPreference:'low-power'});
  if(!gl)throw Error('WebGL2 unavailable');
  const program=gl.createProgram(),buffers=[],shaders=[],arrays=[];
  let dead=false;
  function dispose(){
    if(dead)return;
    dead=true;
    gl.bindVertexArray(null);gl.useProgram(null);
    for(const va of arrays)gl.deleteVertexArray(va);
    for(const b of buffers)gl.deleteBuffer(b);
    for(const s of shaders)gl.deleteShader(s);
    gl.deleteProgram(program);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    canvas.width=canvas.height=1;
  }
  try{
    for(const [kind,src] of [[gl.VERTEX_SHADER,VERTEX],[gl.FRAGMENT_SHADER,PIXEL]]){
      const shader=gl.createShader(kind);
      shaders.push(shader);gl.shaderSource(shader,src);gl.compileShader(shader);
      gl.attachShader(program,shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Renderer unsupported');
    gl.useProgram(program);
    const keys=['accent','edge','studio','daylight','offset','rotation','scale','camera','channel','finish'];
    const uniform=Object.fromEntries(keys.map(k=>[k,gl.getUniformLocation(program,k)]));
    // WebGL buffers used for element indices may not be used for attributes.
    for(const target of [gl.ARRAY_BUFFER,gl.ELEMENT_ARRAY_BUFFER]){
      const b=gl.createBuffer();buffers.push(b);gl.bindBuffer(target,b);
      gl.bufferData(target,model.raw,gl.STATIC_DRAW);
    }
    for(const o of model.objects){
      const va=gl.createVertexArray();
      arrays.push(va);
      gl.bindVertexArray(va);
      gl.bindBuffer(gl.ARRAY_BUFFER,buffers[0]);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffers[1]);
      gl.enableVertexAttribArray(0);gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,o.pos.offset);
      gl.vertexAttribPointer(1,3,gl.FLOAT,false,0,o.norm.offset);
    }
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0,0,0,0);
    const draw=({yaw,pitch,channel,accent,edge,studio,daylight,ratio})=>{
      if(dead||gl.isContextLost())return;
      const width=Math.round(canvas.clientWidth*ratio),height=Math.round(canvas.clientHeight*ratio);
      if(width<1||height<1)return;
      if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
      const frame=Math.max(2.32,2.36*height/width);
      gl.viewport(0,0,width,height);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(uniform.scale,height/width/frame,1/frame);
      gl.uniformMatrix3fv(uniform.camera,false,camera(yaw,pitch));
      gl.uniform1f(uniform.channel,channel);
      gl.uniform1f(uniform.daylight,daylight);
      for(const [key,v] of Object.entries({accent,edge,studio}))gl.uniform3fv(uniform[key],v);
      model.objects.forEach((o,i)=>{
        gl.bindVertexArray(arrays[i]);
        gl.uniform3fv(uniform.offset,o.offset);
        gl.uniform4fv(uniform.rotation,o.rotation);
        gl.uniform1i(uniform.finish,o.finish);
        gl.drawElements(gl.TRIANGLES,o.indices.count,gl.UNSIGNED_SHORT,o.indices.offset);
      });
      gl.bindVertexArray(null);
    };
    return {draw,dispose};
  }catch(e){dispose();throw e;}
}

// Model is optional. No range or cross-origin request; SRI is generated from
// the Blender export. Fallback artwork and channel checks work independently.
export async function createHeadset(canvas,signal) {
  const response=await fetch('/next/headset.glb',{integrity:modelHash,signal,credentials:'omit',mode:'same-origin',redirect:'error'});
  if(!response.ok||signal.aborted)throw Error('Model unavailable');
  const model=geometry(await response.arrayBuffer());
  signal.throwIfAborted();
  return renderContext(canvas,model);
}
