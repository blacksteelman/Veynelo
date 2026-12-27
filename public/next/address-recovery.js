import {icon} from './icons.js';

// A missed native readiness check must not leave the user with an IP to
// retype. Retry only the recognized official endpoint, at most three times
// in this document. Old and new storage stay with their respective origins.
export function addressRecovery({blocked,attempt,toast,root=document.documentElement}){
  const delays=[8_000,30_000,90_000];
  let busy=false,later=false,scheduled=0,round=0;
  const cancel=()=>{clearTimeout(scheduled);scheduled=0;};
  function schedule(){
    if(scheduled||later||busy||round>=delays.length||root.dataset.addressPending!=='failed')return;
    scheduled=setTimeout(()=>{
      scheduled=0;
      if(document.hidden||!navigator.onLine)return;
      // A login, call or message in progress takes priority. Do not keep
      // polling a busy UI. The next lobby render or online event can retry.
      if(!blocked()){round++;void retry('timer');}
    },delays[round]);
  }
  function paint(){
    const host=document.querySelector('.classic-lobby .v55-connect-surface');
    if(!host)return;
    let panel=host.querySelector('.vn-address-retry');
    if(root.dataset.addressPending!=='failed'){
      panel?.remove();cancel();return;
    }
    if(!panel){
      panel=document.createElement('section');
      panel.className='vn-address-retry';
      panel.setAttribute('aria-label','Переход на новый адрес');
      panel.innerHTML=`${icon('server')}
        <div role="status"><strong></strong><span></span></div>
        <div class="vn-retry-actions">
          <button type="button" data-retry-later>Позже</button>
          <button type="button" data-retry-address>${icon('refresh')}Повторить</button>
        </div>`;
      host.prepend(panel);
      panel.querySelector('[data-retry-address]').onclick=()=>{void retry('manual');};
      panel.querySelector('[data-retry-later]').onclick=()=>{
        cancel();later=true;paint();
        panel.querySelector('[data-retry-address]').focus({preventScroll:true});
      };
    }
    panel.setAttribute('aria-busy',String(busy));
    panel.querySelector('strong').textContent=busy?'Проверяем соединение с veynelo.ru':'Не удалось подключиться к veynelo.ru';
    panel.querySelector('span').textContent=busy?'Текущие настройки сохранены.':
      later||round>=delays.length?'Адрес сохранён. Можно повторить сейчас или при следующем запуске.':
      'Адрес сохранён. Повторим попытку, когда появится связь.';
    for(const b of panel.querySelectorAll('button'))b.disabled=busy;
    panel.querySelector('[data-retry-later]').hidden=later||round>=delays.length;
    schedule();
  }
  async function retry(reason='resume'){
    const pending=root.dataset.addressPending;
    const manual=reason==='manual';
    if(!pending||busy||(!manual&&later)||(!manual&&reason==='resume'&&pending!=='deferred'))return;
    if(!navigator.onLine||blocked()){
      if(manual)toast(navigator.onLine?'Заверши текущее действие и повтори переход.':'Нет сети. Проверь подключение.','warn');
      return;
    }
    cancel();busy=true;paint();
    try{
      // The attempt re-checks the saved address and busy state after reading
      // the native profile. No destination is taken from DOM or storage here.
      const result=await attempt();
      if(result==='current'||result==='switching')delete root.dataset.addressPending;
      else if(!(pending==='failed'&&['unavailable','deferred'].includes(result)))
        root.dataset.addressPending=result;
      if(manual&&result==='failed')toast('Соединение не подтверждено. Сохранён прежний адрес.','warn');
    }finally{busy=false;paint();}
  }
  return {retry,paint,waiting:()=>busy};
}
