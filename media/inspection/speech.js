// Offline capture fixture 2. This data is the actual mono QA WAV.
// Konva shows peaks and seeks, Two.js renders the selected 1024-sample spectrum.
import Konva from 'konva';
import Two from 'two.js';

export function mount({pcm,hz}){
  const audio=new Int16Array(Uint8Array.from(atob(pcm),c=>c.charCodeAt(0)).buffer);
  document.body.innerHTML=`<div class="info"><b>fixture.wav</b><span>PCM 16 · ${hz/1000} кГц · моно</span></div>
    <small class="corner">${(audio.length/hz).toFixed(2)} с</small>
    <main class="audio"><div id="waveform"></div><div class="scale"><b>Спектр</b><span>0 – 8 кГц · 1024 отсчёта</span></div><div id="spectrum"></div></main>
    <output></output>`;
  const W=1160,H=208;
  const stage=new Konva.Stage({container:'waveform',width:W,height:H});
  const plot=new Konva.Layer(),seek=new Konva.Layer();
  stage.add(plot,seek);
  const line=(cont,points,stroke,strokeWidth,extra={})=>{
    const item=new Konva.Line({points,stroke,strokeWidth,listening:false,lineCap:'round',...extra});
    cont.add(item);return item;
  };
  for(let i=0;i<=4;i++)line(plot,[0,i*H/4,W,i*H/4],'#3d454e',1);
  const num=290;
  for(let i=0;i<num;i++){
    const start=Math.floor(i*audio.length/num),end=Math.floor((i+1)*audio.length/num);
    let v=0;
    for(let j=start;j<end;j++)v=Math.max(v,Math.abs(audio[j]));
    const x=(i+.5)*W/num,h=Math.max(1,v/32768*H*.49);
    line(plot,[x,H/2-h,x,H/2+h],'#ffb278',2.2);
  }
  const cursor=line(seek,[0,0,0,H],'#f2faff',2);
  plot.draw();
  const spectrum=new Two({width:W,height:176,type:Two.Types.svg,autostart:false}).appendTo(document.querySelector('#spectrum'));
  const bars=Array.from({length:116},(_,i)=>{
    const bar=spectrum.makeRoundedRectangle(i*10+5,175,7,2,2);
    bar.fill='#a0d7e2';bar.noStroke();return bar;
  });
  function select(at){
    const n=1024,start=Math.max(0,Math.min(Math.round(audio.length*at),audio.length-n));
    cursor.x(start/audio.length*W);seek.batchDraw();
    const samples=Float32Array.from(audio.subarray(start,start+n),(x,i)=>
      x/32768*(1-Math.cos(2*Math.PI*i/(n-1)))/2);
    bars.forEach((bar,index)=>{
      let real=0,imag=0;
      const step=(8000*index/(bars.length-1))*2*Math.PI/hz;
      for(let i=0;i<n;i++){
        real+=samples[i]*Math.cos(i*step);
        imag-=samples[i]*Math.sin(i*step);
      }
      const db=20*Math.log10(Math.max(1e-7,Math.hypot(real,imag)*4/n));
      const h=Math.max(2,Math.min(174,(db+88)*174/88));
      bar.height=h;
      bar.translation.y=175-h/2;
    });
    spectrum.update();
    document.querySelector('output').textContent=(start/hz).toFixed(3)+' с';
  }
  select(.24);
  stage.on('pointermove pointerdown',()=>select(stage.getPointerPosition().x/W));
  addEventListener('pagehide',()=>{stage.destroy();spectrum.pause();spectrum.clear();},{once:true});
  window.ready='wave';
}
