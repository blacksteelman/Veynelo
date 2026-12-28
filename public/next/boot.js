// Tiny independent recovery path. It still works when a static module of the
// app is missing during a partial update. No API access or credential reads.
(() => {
  const root=document.documentElement;
  const schemes=/* palette */{"terminal":[["#020b04","#8dffae","#39ff7a"],["#e4f0dc","#0d3a1a","#0d6b2c"]],"zone":[["#12151a","#d6dade","#e3a23a"],["#12151a","#d6dade","#e3a23a"]],"olive":[["#3e4637","#dfe5d8","#c4b550"],["#3e4637","#dfe5d8","#c4b550"]],"neon":[["#0b0320","#fdf3ff","#ff2fb3"],["#fbf2ff","#2a0845","#ff2fb3"]],"glass":[["#0b0d12","#f3f5f9","#ff9c62"],["#f4f5f9","#141822","#ff9c62"]],"midnight":[["#080c15","#eef4ff","#60a5fa"],["#eff4fc","#0f1c33","#60a5fa"]],"oled":[["#000000","#f5f7fa","#ff9c62"],["#f7f7f8","#111318","#ff9c62"]],"aurora":[["#090d12","#edf7f5","#34d399"],["#eff7f5","#0f2421","#34d399"]],"hearth":[["#14110f","#f2ebe3","#e9a15b"],["#f5efe7","#2a221c","#e9a15b"]],"graphite":[["#101216","#f1f3f7","#8b95ff"],["#f3f5f9","#1c273a","#8b95ff"]],"slate":[["#151d23","#e9f0f3","#7bd4b0"],["#f1f5f6","#1a2a30","#7bd4b0"]],"ink":[["#090c12","#e8eef8","#92ace2"],["#f2f4f8","#161f2e","#92ace2"]],"warm":[["#1c1918","#f3ece6","#ebb47d"],["#f6f1ec","#2b231e","#ebb47d"]]}/* end-palette */;
  let pref;
  try {pref=JSON.parse(localStorage.getItem('voxora-design-v1')||'{}');}catch{}
  const light=pref?.mode==='light'||(pref?.mode==='system'&&matchMedia('(prefers-color-scheme: light)').matches);
  const skin=Object.hasOwn(schemes,pref?.surface)?pref.surface:'glass';
  const [base,ink,defaultAccent]=schemes[skin][+light];
  const accent=!['terminal','olive'].includes(skin)&&/^#[a-f0-9]{6}$/i.test(pref?.accent)?pref.accent:defaultAccent;
  for(const [key,value] of Object.entries({base,ink,accent}))root.style.setProperty('--vnb-'+key,value);
  if(['minimal','disabled'].includes(pref?.motionMode)||pref?.motion===false)root.setAttribute('data-start-still','');
  document.querySelector('meta[name=theme-color]')?.setAttribute('content',base);
  let disposed=false,watch,timer,failed=false;
  function report(type){
    const status=document.getElementById('vnBootState');
    if(disposed||!status)return;
    status.textContent=type==='pending'?'Загрузка занимает больше времени, чем обычно':
      type==='offline'?'Нет связи с сервером':'Не удалось загрузить интерфейс';
    const box=document.getElementById('vnBoot');
    box.dataset.state=type;
    const retry=document.getElementById('vnBootRetry');
    retry.hidden=false;
  }
  function fail(){
    failed=true;
    report(navigator.onLine?'fail':'offline');
  }
  const events=new AbortController();
  addEventListener('error',event=>{
    const el=event.target;
    if(el?.matches?.('link[data-vn-required]')){
      el.setAttribute('data-vn-failed','');
      fail();
    }else if(el?.matches?.('script[src*="/layout.js"]'))fail();
  },{capture:true,signal:events.signal});
  addEventListener('vn-launch-error',fail,{signal:events.signal});
  function clear() {
    disposed=true;events.abort();
    watch?.disconnect();clearTimeout(timer);
    root.removeAttribute('data-start-still');
    for(const key of ['base','ink','accent'])root.style.removeProperty('--vnb-'+key);
  }
  function setup() {
    const mount=document.getElementById('app'),boot=document.getElementById('vnBoot');
    if(!mount||!boot)return clear();
    const progress=()=>{
      if(!boot.isConnected)return clear();
      if(!failed&&!navigator.onLine)report('offline');
    };
    watch=new MutationObserver(progress);watch.observe(mount,{childList:true});
    const retry=document.getElementById('vnBootRetry');
    retry.addEventListener('click',()=>{if(boot.isConnected)location.reload();},{signal:events.signal});
    document.addEventListener('visibilitychange',()=>{boot.toggleAttribute('data-paused',document.hidden);},{signal:events.signal});
    boot.toggleAttribute('data-paused',document.hidden);
    timer=setTimeout(()=>{if(!failed)report(navigator.onLine?'pending':'offline');},12000);
    if(failed)fail();
    else progress();
  }
  if(!document.getElementById('vnBoot')&&document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup,{once:true});
  else setup();
})();
