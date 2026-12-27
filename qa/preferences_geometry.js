async()=> {
  const dialog=document.querySelector('.settings-modal-v55');
  const panel=dialog.querySelector('.settings-content');
  const pages=Array.from(dialog.querySelectorAll('[data-settings-tab]'));
  const result={};
  function identify(n){
    return n.id||n.dataset.settingsTab||n.getAttribute('aria-label')||
      n.classList[0]||n.closest('.settings-section')?.classList?.[1]||n.localName;
  }
  for (const nav of pages){
    nav.click();
    await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
    const get=n=>n.getBoundingClientRect();
    const r=get(panel),windowRect=get(dialog),issues=new Set();
    const fail=str=>issues.add(str);
    if(windowRect.left<-1||windowRect.top<-1||windowRect.right>innerWidth+1||windowRect.bottom>innerHeight+1)fail('window bounds');
    if(panel.clientWidth+2<panel.scrollWidth)fail('overflow '+(panel.scrollWidth-panel.clientWidth)+'px');
    const items=Array.from(panel.querySelectorAll('button,input,select,textarea,summary,[role="button"],a[href]'));
    let visible=0;
    for (const button of items){
      if(button.closest('[inert],[hidden]'))continue;
      const b=get(button);
      if(!b.width||!b.height)continue;
      if(getComputedStyle(button).opacity==='0')continue;
      visible++;
      if(b.left<r.left-2||b.right>r.right+2)fail('outside '+identify(button));
      if(!button.matches('button,summary'))continue;
      if(button.scrollWidth>button.clientWidth+3)fail('clipped '+identify(button)+' '+(button.scrollWidth-button.clientWidth));
    }
    const tab=nav.dataset.settingsTab;
    if (!visible)fail('no interactive controls');
    result[tab]={visible,issues:[...issues]};
  }
  return result;
}
