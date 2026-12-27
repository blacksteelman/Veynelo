import {segments,bindSegments} from './segments.js';
import {pointOnGraph,videoTrace} from './video-history.js';

const metrics=[
  ['fps','FPS','','Частота видео'],
  ['kbps','Битрейт','','Количество данных в секунду'],
  ['rttMs','RTT','','Путь пакета туда и обратно'],
  ['lossPct','Потери','','Доля потерянных пакетов'],
  ['latencyMs','Показ','','От захвата кадра до его показа']
];
const label={
  fps:'Частота кадров',kbps:'Битрейт',rttMs:'Задержка RTT',
  lossPct:'Потеря пакетов',latencyMs:'Захват → показ'
};
const short=(key,v)=>{
  if(!Number.isFinite(v))return '—';
  const units={fps:' кадр/с',rttMs:' мс',lossPct:' %',latencyMs:' мс',kbps:' кбит/с'};
  if(key==='kbps'&&v>=1000)return (v/1000).toFixed(2).replace('.',',')+' Мбит/с';
  return v.toFixed(['fps','lossPct'].includes(key)?1:0).replace('.',',')+units[key];
};
const put=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
const attr=(node,key,value)=>{
  if(node.getAttribute(key)!==String(value))node.setAttribute(key,String(value));
};

// Keep selectors and the focusable graph mounted. No new timers, sampling or
// video callbacks. The renderer is called by the existing statistics monitor.
export function videoInspector(report,details){
  const root=report.querySelector('[data-vn-stats-body]');
  const q=s=>root.querySelector(s);
  let entries=[],source=null,key='fps',trace=null,reading=null,frame=0;
  let direction='',lastX=0;
  root.innerHTML=`<p data-report-pending role="status"></p>
    <div data-report-ready hidden>
      <div class="vn-leg-picker">
        <span data-leg-label></span><strong data-leg-face dir="auto"></strong>
        <label class="vn-leg-select"><select aria-label="Участник трансляции"></select></label>
      </div>
      <div class="vn-rate-plot">
        <div class="vn-plot-legend"><b data-metric-title></b><small data-metric-period></small></div>
        <div class="vn-plot-value"><output data-metric-value aria-live="off"></output><span data-metric-time></span></div>
        <div class="vn-plot-strip" role="slider" tabindex="-1" aria-orientation="horizontal"
          aria-valuemin="1" aria-valuemax="1" aria-valuenow="1" aria-disabled="true">
          <svg aria-hidden="true" viewBox="0 0 300 64" preserveAspectRatio="none">
            <path class="vn-plot-scale" d="M0,3H300 M0,32H300 M0,61H300"/>
            <path class="vn-plot-wave"/>
            <g class="vn-plot-ticks"></g>
            <g data-pointer visibility="hidden">
              <path class="vn-plot-cursor" d="M0,1V63"/><circle class="vn-plot-spot" r="3.2" cx="0" cy="0"/>
            </g>
          </svg>
          <span data-no-plot></span>
        </div>
        <div class="vn-plot-range"><span data-metric-min></span><span data-metric-max></span></div>
      </div>
      <div data-metric-tabs></div>
      <div data-metric-details></div>
    </div>`;
  const pending=q('[data-report-pending]'),ready=q('[data-report-ready]');
  const select=q('select'),badge=q('[data-leg-face]'),leg=q('.vn-leg-select');
  const tabs=q('[data-metric-tabs]'),chart=q('.vn-plot-strip');
  const point=q('[data-pointer]'),focusLine=q('.vn-plot-cursor'),dot=q('.vn-plot-spot');
  const value=q('[data-metric-value]'),time=q('[data-metric-time]');
  const wave=q('.vn-plot-wave'),ticks=q('.vn-plot-ticks');
  const section=q('[data-metric-details]');
  const empty=q('[data-no-plot]');
  const selected=()=>entries.find(e=>e.id===source);
  const activeIndex=()=>{
    const i=trace?.valid.findIndex(p=>p.t===reading)??-1;
    return i<0?null:i;
  };
  function focusSample(index){
    if(!trace)return;
    if(index===null||index<0||index>=trace.count){
      reading=null;
      point.setAttribute('visibility','hidden');
      put(value,short(key,trace.now));
      put(time,trace.now===null?'Нет нового замера':'Сейчас');
      attr(chart,'aria-valuenow',trace.count);
      attr(chart,'aria-valuetext','Сейчас · '+short(key,trace.now));
      return;
    }
    const sample=trace.valid[index];
    reading=sample.t;
    const xy=pointOnGraph(sample,trace.last,key,trace.ceiling);
    if(!xy)return;
    const [x,y]=xy;
    const age=(trace.last-sample.t)/1000;
    const when=age<.2?'Сейчас':age.toFixed(1).replace('.',',')+' с назад';
    point.setAttribute('visibility','visible');
    attr(focusLine,'transform',`translate(${x} 0)`);
    attr(dot,'cx',x);attr(dot,'cy',y);
    put(value,short(key,sample[key]));put(time,when);
    attr(chart,'aria-valuenow',index+1);
    attr(chart,'aria-valuetext',when+' · '+value.textContent);
  }
  function plot(){
    const current=selected();
    if(!current)return;
    trace=videoTrace(current.history,key);
    put(q('[data-metric-title]'),label[key]);
    attr(chart,'aria-label',label[key]+'. История. Используй стрелки для выбора замера.');
    attr(chart,'aria-valuemax',trace?.count||1);
    attr(chart,'aria-disabled',!trace);
    chart.tabIndex=trace?0:-1;
    put(q('[data-metric-period]'),trace?.seconds?'За '+trace.seconds+' с':'');
    put(q('[data-metric-min]'),trace?'Мин. '+short(key,trace.min):'');
    put(q('[data-metric-max]'),trace?'Макс. '+short(key,trace.max):'');
    attr(wave,'d',trace?.d||'');
    const circles=trace?.dots||[];
    while(ticks.childElementCount>circles.length)ticks.lastElementChild.remove();
    circles.forEach((pair,i)=>{
      if(!ticks.children[i]){
        const node=document.createElementNS('http://www.w3.org/2000/svg','circle');
        attr(node,'r',1.8);ticks.append(node);
      }
      const [x,y]=pair.split(',');
      attr(ticks.children[i],'cx',x);attr(ticks.children[i],'cy',y);
    });
    empty.hidden=Boolean(trace);
    if(!trace){
      reading=null;point.setAttribute('visibility','hidden');
      put(empty,key==='latencyMs'?'Нет точной метки захвата':'Ожидаем данные WebRTC');
      put(value,'—');put(time,'');
      attr(chart,'aria-valuenow',1);attr(chart,'aria-valuetext','Нет данных');
    }else focusSample(activeIndex());
  }
  function cancel(){
    cancelAnimationFrame(frame);frame=0;
  }
  function hover(event){
    if(!trace)return;
    lastX=event.clientX;
    if(frame)return;
    frame=requestAnimationFrame(()=>{
      frame=0;
      if(!trace||report.hidden||!report.isConnected)return;
      const rect=chart.getBoundingClientRect();
      if(!rect.width)return;
      const x=300*(lastX-rect.x)/rect.width;
      let best=Infinity,index=null;
      for(let i=0;i<trace.count;i++){
        const xy=pointOnGraph(trace.valid[i],trace.last,key,trace.ceiling);
        const distance=Math.abs(x-xy[0]);
        if(distance<best){best=distance;index=i;}
      }
      // Leave the cursor empty over unmeasured gaps.
      focusSample(best<18?index:null);
    });
  }
  chart.addEventListener('pointermove',hover,{passive:true});
  chart.addEventListener('pointerdown',hover,{passive:true});
  chart.addEventListener('pointerleave',event=>{
    if(event.pointerType==='mouse'){cancel();focusSample(null);}
  });
  chart.addEventListener('blur',()=>{cancel();focusSample(null);});
  chart.addEventListener('keydown',e=>{
    if(!trace)return;
    const i=activeIndex()??trace.count-1;
    const next={
      ArrowLeft:i-1,ArrowDown:i-1,ArrowRight:i+1,ArrowUp:i+1,Home:0,End:trace.count-1
    }[e.key];
    if(e.key==='Escape'&&reading!==null){
      e.stopPropagation();e.preventDefault();focusSample(null);return;
    }
    if(!Number.isInteger(next))return;
    e.stopPropagation();e.preventDefault();cancel();focusSample(Math.min(Math.max(0,next),trace.count-1));
  });
  function updateDetails(){
    while(section.childElementCount>entries.length)section.lastElementChild.remove();
    entries.forEach((entry,i)=>{
      let row=section.children[i];
      if(!row){row=document.createElement('section');section.append(row);}
      const show=entry.id===source;
      // Keep other headings available to assistive tools via the selector.
      // Only the visible leg's data is regenerated on each tick.
      if(show||!row.firstElementChild){
        const html=details(entry.stats);
        if(row.lastData!==html){row.innerHTML=html;row.lastData=html;}
      }
      row.hidden=!show;
    });
  }
  function activate(){
    reading=null;cancel();source=entries[select.selectedIndex]?.id??entries[0]?.id;
    updateDetails();plot();
  }
  select.onchange=activate;
  function render(next,isSelf,message){
    entries=next;
    pending.hidden=entries.length>0;
    ready.hidden=!pending.hidden;
    if(!pending.hidden){
      put(pending,message);clear();return;
    }
    put(q('[data-leg-label]'),isSelf?'Передача':'Приём');
    if(!selected()){source=entries[0].id;reading=null;cancel();}
    leg.hidden=entries.length<=1;badge.hidden=!leg.hidden;
    put(badge,selected().name);
    while(select.length>entries.length)select.remove(select.length-1);
    entries.forEach((entry,i)=>{
      if(!select[i])select.add(new Option());
      if(select[i].text!==entry.name)select[i].text=entry.name;
      if(entry.id===source&&select.selectedIndex!==i)select.selectedIndex=i;
    });
    const type=isSelf?'out':'in';
    if(direction!==type){
      direction=type;
      if(isSelf&&key==='latencyMs')key='fps';
      const choices=isSelf?metrics.slice(0,-1):metrics;
      tabs.innerHTML=segments('vnMetricOptions','Показатель на графике',choices,key);
      bindSegments(tabs.firstElementChild,nextKey=>{
        key=nextKey;reading=null;cancel();plot();
      });
    }
    updateDetails();plot();
  }
  function clear(){
    cancel();entries=[];source=trace=reading=null;
    section.replaceChildren();select.replaceChildren();badge.textContent='';
    wave.removeAttribute('d');ticks.replaceChildren();point.setAttribute('visibility','hidden');
    ready.hidden=true;
  }
  return {render,clear};
}
