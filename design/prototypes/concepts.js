// Only in the local, fixed-revision trial. No second mixer, audio or network.
const doc=document.documentElement;
const layouts=['mixer','panorama','focus'];
const views=['compact','grid','stage'];
const get=id=>document.getElementById(id);
let current=Number(sessionStorage.getItem('layout-test')||1);

function choose(index,opening=false) {
  if(!layouts[index])return;
  current=index;
  sessionStorage.setItem('layout-test',index);
  doc.dataset.concept=layouts[index];
  if(!get('vnViews'))return;
  if(doc.dataset.roomView!==views[index]){
    get('vnViews').querySelector(`[data-option="${views[index]}"]`)?.click();
  }
  if(opening&&innerWidth>=1260){
    const mix=get('vnMix');
    const chatOpen=get('chatToggle').getAttribute('aria-expanded')==='true';
    if(index===1&&mix?.hidden)get('vnMixButton').click();
    if(index!==1&&!chatOpen)get('chatToggle').click();
  }
  attach();
}
window.addEventListener('keydown',event=>{
  if(event.repeat||!event.altKey||event.ctrlKey||event.shiftKey)return;
  if(!/^Digit[123]$/.test(event.code))return;
  event.preventDefault();event.stopPropagation();
  choose(Number(event.code.slice(-1))-1,true);
},true);
let gui;
const holders=new WeakSet();
function attach(){
  // A vertical native range uses the very same pointer and keyboard input
  // pipeline as the levels in the shipping console.
  const desk=document.querySelector('.people-grid');
  if(!desk)return;
  for(const tile of desk.querySelectorAll('.person-card')){
    if(holders.has(tile))continue;
    holders.add(tile);
    const self=tile.dataset.local==='true';
    const base=self?get('vnInput'):tile.querySelector('[data-volume]');
    if(!base)continue;
    const control=document.createElement('div');
    control.className='test-throw';
    const max=Number(base.max);
    control.innerHTML=`<label>${self?'Микрофон':'Приём'}<output>${base.value}%</output></label>
      <div><input type="range" min="${base.min}" max="${base.max}" step="1" value="${Number(base.value)}">
      <span aria-hidden="true">${[1,.75,.5,.25,0].map(s=>`<b>${Math.max(+base.min,Math.round(s*max))}</b>`).join('')}</span></div>`;
    tile.append(control);
    const range=control.querySelector('input');
    range.setAttribute('aria-label',base.getAttribute('aria-label'));
    const sync=()=>{
      range.value=base.value;
      range.setAttribute('aria-valuetext',base.value+'%');
      control.querySelector('output').value=base.value+'%';
      control.style.setProperty('--deep',Number(base.value)/max);
    };
    range.addEventListener('input',()=>{
      base.value=range.value;
      base.dispatchEvent(new Event('input',{bubbles:true}));
      sync();
    });
    base.addEventListener('input',sync);
    sync();
  }
}
function install(){
  const viewMenu=get('vnViews');
  if(!viewMenu||gui===viewMenu)return;
  gui=viewMenu;
  choose(current,true);
}
const root=get('app')||document.body;
new MutationObserver(records=>{
  if(records.some(r=>r.target===root))install();
  if(records.some(r=>r.target.classList?.contains('people-grid')))attach();
}).observe(root,{childList:true,subtree:true});
choose(current);
install();
