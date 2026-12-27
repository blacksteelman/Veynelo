// Laboratory only. No application imports this file or its dependencies.
// Run from this folder after probe.py. Output is a diagnostic trace without
// avatars, calls, screen content, branding, network access, sound or user data.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import vm from 'node:vm';
import {build} from 'esbuild';
import gifenc from 'gifenc';
import {interpolate} from 'shifty';
import {curves} from '../../public/next/curves.js';
import {milliseconds,easing} from '../../public/next/move.js';

const input=async path=>readFile(path,'utf8');
let t=0;
const clock=vm.createContext({performance:{now:()=>t},Date:class extends Date{constructor(){super(t)}}});
clock.window=clock;clock.self=clock;
for(const path of ['tweenjs/lib/tweenjs.js','ola/ola.min.js']){
  new vm.Script(await input('node_modules/'+path),{filename:path}).runInContext(clock);
}
const module=await build({
  entryPoints:['node_modules/@motion-canvas/core/lib/tweening/timingFunctions.js'],
  platform:'node',format:'cjs',bundle:true,write:false
});
const m={exports:{}};
new vm.Script(module.outputFiles[0].text).runInNewContext({module:m,exports:m.exports});
const {easeOutCubic}=m.exports;
const manim=JSON.parse(await input('out/manim.json'));
const bezier=easing.select.match(/^cubic-bezier\((.+)\)$/)[1].split(',').map(Number);
function selection(u){
  const [x0,y0,x1,y1]=bezier;
  const cubic=(t,a,b)=>t*(3*(1-t)*(1-t)*a+3*(1-t)*t*b+t*t);
  let lo=0,hi=1;
  for(let i=0;i<48;i++){
    const t=(lo+hi)/2;
    if(cubic(t,x0,x1)<u)lo=t;
    else hi=t;
  }
  return u===1||u===0?u:cubic((lo+hi)/2,y0,y1);
}
const errors={Manim:0,TweenJS:0,Shifty:0,selection:0};
for(let i=0;i<=100;i++){
  const value=easeOutCubic(i/100);
  errors.selection=Math.max(errors.selection,Math.abs(value-selection(i/100)));
  errors.Manim=Math.max(errors.Manim,Math.abs(value-manim.samples[i]));
  errors.TweenJS=Math.max(errors.TweenJS,Math.abs(value-clock.createjs.Ease.cubicOut(i/100)));
  errors.Shifty=Math.max(errors.Shifty,Math.abs(value-interpolate({x:0},{x:1},i/100,'easeOutCubic').x));
}
for(const err of Object.values(errors))assert(err<1e-7);
const lookup=css=>{
  const values=css.slice(7,-1).split(',').map(Number);
  assert(values.length>=32&&values.every(Number.isFinite));
  return u=>{
    const i=u*(values.length-1),k=Math.floor(i);
    return values[k]+((values[k+1]??values[k])-values[k])*(i-k);
  };
};

function marker(curve,span){
  let x=0,start=0,goal=0;
  const read=()=>x+(goal-x)*curve(Math.min(1,(t-start)/span));
  return {read,to:value=>{x=read();goal=value;start=t;}};
}
const events=[[0,1],[39,3],[84,2],[123,0],[372,1],[417,2],[468,3],[753,0]];
const summary={node:process.version,curve:easing.select,scope:'Scripted selection restarts in units of a fixed-width segment. Offline samples every 1 ms, no wall-clock performance claims.',maxCubicError:errors,manim:manim.version,modes:{}};
const plot=[];
for(const mode of ['full','balanced','minimal','disabled']){
  t=0;
  const duration=milliseconds('layout',mode)&&milliseconds('panel',mode);
  const data=summary.modes[mode]={duration};
  if(!duration)continue;
  const ola=clock.Ola({x:0},duration);
  const models={Motion:marker(lookup(curves.settle),duration),cubic:marker(selection,duration),
                Ola:{read:()=>ola.x,to:x=>{ola.x=x;}}};
  let goal=0;
  for(const name in models)data[name]={peakJump:0,outside:0,distanceMs:0,recoveryMs:0};
  for(t=0;t<=1080;t++){
    const row=[t],next=events.find(([at])=>t===at);
    if(next)goal=next[1];
    row.push(goal);
    for(const [name,model] of Object.entries(models)){
      const s=data[name],before=model.read();
      if(next)model.to(goal);
      const x=model.read();
      assert(Number.isFinite(x));
      row.push(x);
      s.peakJump=Math.max(s.peakJump,Math.abs(x-before));
      s.outside=Math.max(s.outside,x-3,-x);
      s.distanceMs+=Math.abs(goal-x);
      if(t>=events.at(-1)[0]&&Math.abs(goal-x)>.01)s.recoveryMs=t-events.at(-1)[0]+1;
    }
    if(mode==='balanced')plot.push(row);
  }
  for(const m of Object.keys(models)){
    const s=data[m];
    for(const k in s)s[k]=+s[k].toFixed(5);
  }
  assert.equal(data.cubic.outside,0);
  assert.equal(data.cubic.peakJump,0);
  assert(data.cubic.recoveryMs<=duration);
}

const gif=gifenc.GIFEncoder();
const width=360,height=160;
const palette=[[17,16,26],[63,60,74],[223,224,230],[243,144,89],[58,222,176],[167,141,231]];
// Dots encode samples from the simulation. The output does not measure FPS.
for(let to=0;to<=1080;to+=20){
  const pic=new Uint8Array(width*height);
  for(let x=0;x<width;x++){
    for(let y=0;y<height;y++)if(x%40===0||(y-20)%40===0)pic[x+y*width]=1;
  }
  for(let i=0;i<=to;i++){
    const x=Math.min(width-2,Math.round(i/3));
    for(let j=1;j<plot[i].length;j++){
      const y=Math.max(0,Math.min(height-2,Math.round(140-40*plot[i][j])));
      pic[x+y*width]=pic[x+1+y*width]=pic[x+(y+1)*width]=j+1;
    }
  }
  gif.writeFrame(pic,width,height,{palette,delay:40,repeat:-1});
}
gif.finish();
await writeFile('out/response.gif',gif.bytes());
await writeFile('out/response.json',JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify(summary.modes.balanced));
