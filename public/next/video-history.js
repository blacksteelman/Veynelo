// Bound the history by both elapsed WebRTC time and a hard sample count.
// A point contains only the five public measurements, no peer/transport IDs.
const seconds=30,limit=40;
const keys=['kbps','fps','rttMs','lossPct','latencyMs'];
const value=n=>Number.isFinite(n)&&n>=0?n:null;
export function trackVideo(previous,entry){
  const {stats:s,cursor}=entry;
  const t=Number(cursor?.stamp);
  let samples=previous?.history||[];
  if(!Number.isFinite(t))return entry;
  if(!s.seconds||s.seconds>6||samples.length&&samples.at(-1).t>=t)samples=[];
  const point={t};
  for(const k of keys)point[k]=value(s[k]);
  samples.push(point);
  while(samples.length>limit||samples[0].t<t-seconds*1000)samples.shift();
  entry.history=samples;
  return entry;
}
function scale(maximum,key){
  if(key==='lossPct'&&maximum>50)return 100;
  if(key==='fps')return Math.max(15,Math.ceil(maximum/15)*15);
  if(maximum<1)return 1;
  const unit=10**Math.floor(Math.log10(maximum));
  return [1,2,2.5,5,10].find(step=>step*unit>=maximum)*unit;
}
const half=n=>Math.round(n*2)/2;

export function pointOnGraph(point,last,key,ceiling){
  const v=value(point[key]);
  if(v===null||!Number.isFinite(ceiling)||ceiling<=0)return null;
  return [half(2+296*(1-(last-point.t)/(seconds*1000))),half(61-58*v/ceiling)];
}

// 300 × 64 graph in CSS-independent SVG coordinates. Pin "now" to the
// right edge. Missing samples, clock discontinuities and hidden windows
// never create invented zeroes or lines across gaps.
export function videoTrace(samples,key){
  if(!keys.includes(key)||!samples?.length)return null;
  const last=samples.at(-1).t;
  const valid=samples.filter(p=>value(p[key])!==null&&p.t>=last-seconds*1000);
  if(!valid.length)return null;
  const values=valid.map(p=>p[key]),min=Math.min(...values),max=Math.max(...values);
  const ceiling=scale(max,key);
  const strokes=[],dots=[];
  let line=[],time=0;
  const segment=()=>{
    if(line.length>1)strokes.push('M'+line.join('L'));
    else if(line.length)dots.push(line[0]);
    line=[];
  };
  for(const point of samples){
    const v=value(point[key]);
    if(v===null||point.t-time>3200)segment();
    if(v===null||point.t<last-seconds*1000)continue;
    const [x,y]=pointOnGraph(point,last,key,ceiling);
    line.push(x+','+y);time=point.t;
  }
  const end=line.at(-1);
  segment();
  if(end&&end!==dots.at(-1))dots.push(end);
  return {min,max,ceiling,valid,last,d:strokes.join(''),dots,
    seconds:Math.round((last-valid[0].t)/1000),count:values.length,now:value(samples.at(-1)[key])};
}
