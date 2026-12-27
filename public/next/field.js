// Acoustic dial. The only numeric scale here is playback gain, 0 … 200%.
// These etched contours are a static engraving, never a waveform or telemetry.
import {beamPath} from './interactions.js';

const tau=Math.PI*2;
const clamp=x=>Math.max(0,Math.min(1,x));
const svgNS='http://www.w3.org/2000/svg';
export function backingScale(width,height,deviceScale,eco) {
  return Math.min(Math.max(1,Number(deviceScale)||1),eco?1:2,
    Math.sqrt((eco?1152000:3300000)/Math.max(1,width*height)));
}
export function fieldColors(style) {
  const token=key=>style.getPropertyValue('--vn-'+key).trim();
  return {accent:token('action'),ink:token('ink'),muted:token('muted'),dark:token('canvas'),
    start:token('accent'),end:token('signal-end'),echo:token('signal-echo')};
}
const clearTint=ink=>/^#[0-9a-f]{6}$/i.test(ink)?ink+'00':'transparent';
function fog(ctx,x,y,radius,ink,opacity) {
  const g=ctx.createRadialGradient(x,y,0,x,y,radius);
  g.addColorStop(0,ink);g.addColorStop(1,clearTint(ink));
  ctx.globalAlpha=opacity;
  ctx.fillStyle=g;ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
}
// Lines are sampled only at window, palette, and gain-mode changes.
// Each side uses a different focal point, like a pair of speaker grilles.
function contours(ctx,width,height,geo,palette) {
  const {cx,cy,inner,outer}=geo;
  const x0=width*.1,y0=cy+inner*.39;
  const g=ctx.createLinearGradient(0,cy,width,cy);
  g.addColorStop(0,clearTint(palette.start));
  g.addColorStop(.12,palette.start);
  g.addColorStop(.43,palette.end);
  g.addColorStop(.62,palette.echo);
  g.addColorStop(.9,palette.echo);
  g.addColorStop(1,clearTint(palette.echo));
  ctx.strokeStyle=g;
  ctx.lineWidth=.85;
  const lineCount=Math.max(14,Math.min(38,Math.floor(outer/10)));
  for(let i=0;i<=lineCount;i++){
    const t=i/lineCount,q=t-.5;
    const s=outer*(.34+q*.56);
    ctx.globalAlpha=.04+.23*Math.sin(t*Math.PI);
    ctx.beginPath();
    ctx.moveTo(0,y0-inner*.54+q*outer*.72);
    ctx.bezierCurveTo(x0,y0-s-outer*.5, cx-outer*.97,y0+s*.74, cx-inner*.62,cy+q*inner*.47);
    ctx.bezierCurveTo(cx,cy-inner*.22+q*inner*.26, cx+inner*.11,cy+inner*.36, cx+inner*.64,cy+q*inner*.56);
    ctx.bezierCurveTo(cx+outer*.97,cy-s*1.6, width-x0,cy+inner*.52-s*.94, width,cy+inner*.23+q*outer*.91);
    ctx.stroke();
  }
}
function circle(c,cx,cy,radius,stroke,alpha,width=1,from=0,to=tau) {
  c.strokeStyle=stroke;c.globalAlpha=alpha;c.lineWidth=width;
  c.beginPath();c.arc(cx,cy,radius,from,to);c.stroke();
}
function ticks(c,cx,cy,r,n,step,h,l,stroke,alpha) {
  c.strokeStyle=stroke;c.globalAlpha=alpha;c.lineWidth=1;
  c.beginPath();
  for(let i=0;i<n;i++){
    const angle=tau*i/n;
    const len=i%step===0?h:l, x=Math.cos(angle),y=Math.sin(angle);
    c.moveTo(cx+r*x,cy+r*y);c.lineTo(cx+(r+len)*x,cy+(r+len)*y);
  }
  c.stroke();
}
export function engrave(c,{width,height,geo,colors,eco,adjusting,angle,dots}) {
  const {inner,outer,near,cx,cy}=geo;
  const {start,accent,echo,ink,dark}=colors;
  const span=Math.min(width,outer*2.42);
  c.save();c.clearRect(0,0,width,height);
  const satin=c.createLinearGradient(cx-span*.5,cy,cx+span*.5,cy);
  satin.addColorStop(0,start);
  satin.addColorStop(.32,accent);
  satin.addColorStop(.64,colors.end);
  satin.addColorStop(1,echo);
  if(!eco){
    fog(c,cx-inner*.7,cy-inner*.38,Math.max(140,outer*1.32),start,.095);
    fog(c,cx+inner*.8,cy+inner*.3,Math.max(140,outer*1.36),echo,.145);
    if(width>outer*3.3)contours(c,width,height,geo,colors);
    c.fillStyle=ink;
    for(const [x,y] of dots) {
      const a=clamp(1-Math.max(0,Math.hypot(x-cx,y-cy)-inner)/(outer*.76));
      if(a<.01)continue;
      c.globalAlpha=a*.135;c.fillRect(x-.7,y-.7,1.4,1.4);
    }
  }
  // Keep the person in the centre readable over the engraving.
  fog(c,cx,cy,inner*.89,dark,.88);
  fog(c,cx,cy,near*.98,start,.17);
  c.lineCap='round';
  const roomy=outer>154;
  circle(c,cx,cy,outer,satin,adjusting?.75:.27);
  if(roomy&&!eco) {
    ticks(c,cx,cy,outer+5,180,15,9,2.4,ink,.3);
    for(let i=0;i<4;i++){
      const u=i*Math.PI/2;
      circle(c,cx,cy,outer,satin,.91,2,u-.066,u+.066);
    }
    circle(c,cx,cy,(inner+outer)*.5,ink,.065);
  }
  c.setLineDash([1,5]);
  circle(c,cx,cy,near,accent,adjusting?.65:.29);
  c.setLineDash([]);
  if(!eco&&roomy){
    circle(c,cx,cy,inner-7,satin,.13);
    circle(c,cx,cy,inner,satin,.085,7);
  }
  circle(c,cx,cy,inner,satin,adjusting?.98:.6,adjusting?2:1.3);
  if(inner>72) {
    const n=roomy?120:40;
    ticks(c,cx,cy,inner+3,n,n/8,roomy?11:5,roomy?4:1,satin,adjusting?.86:.48);
    for(const angle of [-.5,0,.5,1]) {
      circle(c,cx,cy,inner,satin,.93,2,Math.PI*angle-.054,Math.PI*angle+.054);
    }
  }
  if(adjusting&&outer-inner>56) {
    c.globalAlpha=1;c.fillStyle=colors.ink;c.strokeStyle=dark;c.lineJoin='round';c.lineWidth=5;
    c.font='550 13px "Maple Mono Variable", monospace';c.textBaseline='middle';c.textAlign='center';
    const ux=Math.cos(angle),uy=Math.sin(angle);
    for(const [copy,r] of [['100%',inner+21],['0%',outer-21],['200%',near-3]]) {
      const x=cx+ux*r,y=cy+uy*r;
      c.strokeText(copy,x,y);c.fillText(copy,x,y);
    }
  }
  c.restore();
}

// UI Layouts' quadratic join, tied to the true gain radius. Geometry is
// computed only on layout changes. Never read SVG layout in the audio loop.
export function connectBeam(svg,node,x,y,geo,muted,selfRadius=44){
  if(!svg)return;
  const dx=geo.cx-x,dy=geo.cy-y,r=Math.hypot(dx,dy);
  if(r<1)return;
  let path=node.beam;
  if(!path) {
    path=document.createElementNS(svgNS,'path');
    path.setAttribute('fill','none');
    path.setAttribute('pathLength','100');
    const trace=document.createElementNS(svgNS,'path');
    trace.classList.add('vn-line-levels');
    svg.append(path,trace);node.beam=path;node.trace=trace;
  }
  const edge=Math.min((node.radius||30)+6,r*.45),center=Math.min(selfRadius+5,r*.5);
  const key=[x,y,edge,center,geo.cx,geo.cy].map(n=>Math.round(n*10)).join(' ');
  if(node.track!==key){
    node.track=key;
    const padding=dx/r* Math.min(34,r*.21);
    const x0=x+dx*edge/r, y0=y+dy*edge/r, x1=geo.cx-dx*center/r,y1=geo.cy-dy*center/r;
    path.setAttribute('d',beamPath(x0,y0,x1,y1,padding));
    node.samples=levelContour(x0,y0,x1,y1,padding);
    clearContour(node);
  }
  if(node.beamRgb!==node.rgb) {
    node.beamRgb=node.rgb;
    path.style.setProperty('--vn-line','rgb('+node.rgb+')');
    node.trace.style.setProperty('--vn-line','rgb('+node.rgb+')');
  }
  path.classList.toggle('vn-silent',muted);
  if(muted)clearContour(node);
}

// Short, local history of the smoothed received level. The newest value
// is next to its speaker. No FFT, audio buffer, synthetic input or own clock.
export function levelContour(x0,y0,x1,y1,bend) {
  const dx=x1-x0,dy=y1-y0,len=Math.hypot(dx,dy);
  if(!Number.isFinite(len)||len<54)return null;
  const count=Math.min(16,Math.floor((len-14)/5));
  const ticks=[];
  for(let i=0;i<count;i++){
    const t=(i+1)/(count+1),slope=dy-2*bend*(1-2*t);
    const by=Math.hypot(dx,slope)||1;
    const reach=Math.min(12,len*.096)*Math.min(1,3.6*t,3.6*(1-t));
    ticks.push({x:x0+t*dx,y:y0+t*dy-2*t*(1-t)*bend,nx:-slope/by*reach,ny:dx/by*reach});
  }
  return {ticks,bins:new Uint8Array(count),last:-1};
}

export function recordContour(samples,level,time){
  const stamp=Math.floor(time*16/1000);
  const {bins,ticks,last}=samples;
  const peak=Math.round(clamp(level)*16);
  if(last===stamp){
    bins[0]=Math.max(bins[0],peak);
    return;
  }
  const delta=Math.max(1,Math.min(bins.length,stamp-last));
  if(last<0||delta===bins.length)bins.fill(0);
  else {bins.copyWithin(delta,0);bins.fill(0,0,delta);}
  samples.last=stamp;
  bins[0]=peak;
  let path='';
  for(let i=0;i<bins.length;i++){
    if(!bins[i])continue;
    const {x,y,nx,ny}=ticks[i],scale=bins[i]/16;
    const ax=nx*scale,ay=ny*scale;
    path+=`M${(x-ax).toFixed(1)} ${(y-ay).toFixed(1)}L${(x+ax).toFixed(1)} ${(y+ay).toFixed(1)}`;
  }
  return path;
}

export function clearContour(node){
  if(node.samples?.last>=0){node.samples.last=-1;node.samples.bins.fill(0);}
  if(node.drawn){node.trace.removeAttribute('d');node.drawn='';}
}

export function showContour(node,level,time){
  if(!node.samples||!level){clearContour(node);return;}
  const d=recordContour(node.samples,level,time);
  if(d!=null&&d!==node.drawn){node.trace.setAttribute('d',d);node.drawn=d;}
}
