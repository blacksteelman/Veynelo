(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const {scenes,images}=JSON.parse($('items').textContent);
  const choice=$('choice'), tree=$('tree'), modes=$('modes'), alternate=$('alternate');
  const previous=$('old'), updated=$('now'), stage=$('stage'), compare=$('compare');
  const full=$('full'), info=$('info');
  const oldImage=previous.querySelector('img'), nextImage=updated.querySelector('img');
  const buttons=new Map();
  const groups=new Map();
  const order=['old','now','reveal','pair'];
  const number=val=>String(val).padStart(2,'0');
  const source=key=>images[key].src||key;
  const size=key=>images[key].w+' × '+images[key].h;
  let mode='now', filtered=scenes, active, alt=false;
  const current=()=>alt&&active.alt?active.alt:active.now;
  const primary=()=>mode==='old'?active.was:current();
  const el=(tag,parent,content)=>{
    const node=document.createElement(tag);
    if(content!=null)node.textContent=content;
    parent.append(node);
    return node;
  };
  function curtain(){
    const x=Number(compare.value);
    compare.setAttribute('aria-valuetext','17.0.41 слева '+x+'%, NEXT справа '+(100-x)+'%');
    stage.style.setProperty('--x',x+'%');
  }
  function display(value){
    if(!active)return;
    mode=active.was&&order.includes(value)?value:'now';
    stage.dataset.mode=mode;
    for(const b of modes.children){
      b.setAttribute('aria-pressed',String(mode===b.dataset.mode));
      b.disabled=b.dataset.mode!=='now'&&!active.was;
    }
    previous.hidden=mode==='now';
    updated.hidden=mode==='old';
    if(previous.hidden)oldImage.removeAttribute('src');
    else if(oldImage.getAttribute('src')!==source(active.was))oldImage.setAttribute('src',source(active.was));
    for(const img of [oldImage,nextImage])img.parentNode.inert=mode==='reveal';
    compare.hidden=$('seam').hidden=mode!=='reveal';
    curtain();
    const key=primary();
    $('size').textContent=size(key);
    $('save').href=source(key);
    $('save').download='VEYNELO-'+key.replaceAll('/','-');
    $('save').title=key;
  }
  function show(item,replace=true){
    if(!item)return;
    const was=active;
    if(was){
      buttons.get(was).removeAttribute('aria-current');
      if(was.id!==item.id&&!(was.alt&&item.alt))alt=false;
    }
    active=item;
    if(!active.alt)alt=false;
    const idx=filtered.indexOf(item);
    const b=buttons.get(item);
    b.setAttribute('aria-current','true');
    if(tree.offsetWidth&&idx!==-1){
      const {top,bottom}=b.getBoundingClientRect();
      const box=tree.getBoundingClientRect();
      if(top<box.top||bottom>box.bottom)tree.scrollTop+=top-box.top-box.height*.36;
    }
    const suffix=active.alt?(alt?' · Круг':' · Комнаты'):'';
    $('heading').textContent=active.title+suffix;
    document.title=active.title+suffix+' · VEYNELO';
    choice.value=active.id;
    $('note').textContent=active.note;
    $('count').textContent=idx>=0?number(idx+1)+' / '+number(filtered.length):'0 / 0';
    $('prev').disabled=$('next').disabled=filtered.length<2;
    alternate.hidden=!active.alt;
    alternate.setAttribute('aria-pressed',String(alt));
    alternate.title=alt?'Показать комнаты':'Показать Круг';
    if(alt) $('note').textContent='В этой паре слева исходное лобби, справа Круг. «Другой экран» вернёт сравнение лобби.';
    nextImage.alt=active.title+suffix+' в VEYNELO NEXT';
    nextImage.src=source(current());
    oldImage.alt=active.title+' в VEYNELO 17.0.41';
    if(replace&&location.hash.slice(1)!==item.id){
      try{history.replaceState(null,'','#'+item.id)}catch{}
    }
    display(mode);
  }
  function advance(direction){
    if(!filtered.length)return;
    const i=filtered.indexOf(active);
    show(filtered[(i+direction+filtered.length)%filtered.length]);
  }
  function zoom(key){
    if(!key)return;
    full.querySelector('b').textContent=active.title+' · '+(key===active.was?'17.0.41':'NEXT')+' · '+size(key);
    const img=full.querySelector('img');
    img.src=source(key);
    img.alt=full.querySelector('b').textContent;
    full.showModal();
    full.querySelector('div').scrollTo(0,0);
  }
  function normalize(s){return s.toLocaleLowerCase('ru').replaceAll('ё','е').trim()}
  function filter(){
    const query=normalize($('find').value).split(/\s+/);
    const matches=new Set();
    filtered=scenes.filter(it=>{
      const hay=normalize(it.title+' '+it.group+' '+it.id);
      const pass=query.every(term=>hay.includes(term));
      buttons.get(it).hidden=!pass;
      if(pass)matches.add(it.group);
      return pass;
    });
    for(const [title,{section}] of groups)section.hidden=!matches.has(title);
    $('total').textContent=filtered.length;
    empty.hidden=!!filtered.length;
    if(!filtered.includes(active))show(filtered[0]||active);
    else show(active);
  }
  for(const item of scenes){
    if(!groups.has(item.group)){
      const section=el('section',tree);
      el('h2',section,item.group);
      const menu=el('optgroup',choice);
      menu.label=item.group;
      groups.set(item.group,{section,menu});
    }
    const group=groups.get(item.group);
    const button=el('button',group.section,item.title);
    if(item.was){
      const mark=el('span',button,'↔');
      mark.title='Доступны обе версии';mark.setAttribute('aria-hidden','true');
    }
    button.addEventListener('click',()=>show(item));
    buttons.set(item,button);
    el('option',group.menu,item.title).value=item.id;
  }
  const empty=el('p',tree,'Нет совпадений');
  empty.hidden=true;
  $('total').textContent=scenes.length;
  modes.addEventListener('click',e=>{if(e.target.dataset.mode)display(e.target.dataset.mode)});
  $('find').addEventListener('input',filter);
  choice.addEventListener('change',()=>{
    const selected=scenes.find(it=>it.id===choice.value);
    if(filtered.length!==scenes.length){$('find').value='';filter()}
    show(selected);
  });
  compare.addEventListener('input',curtain);
  $('prev').onclick=()=>advance(-1);
  $('next').onclick=()=>advance(1);
  alternate.onclick=()=>{alt=!alt;show(active)};
  $('zoom').onclick=()=>zoom(primary());
  $('help').onclick=()=>info.showModal();
  oldImage.parentNode.onclick=()=>zoom(active.was);
  nextImage.parentNode.onclick=()=>zoom(current());
  full.querySelector('img').onclick=()=>full.close();
  full.onclose=()=>full.querySelector('img').removeAttribute('src');
  for(const dialog of [full,info])dialog.querySelector('button').onclick=()=>dialog.close();
  addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey||full.open||info.open)return;
    if(e.key==='Escape'&&e.target===$('find')){$('find').value='';filter();return}
    if(e.target.closest('input,select,textarea'))return;
    if(e.key==='?')info.showModal();
    if(e.key==='/'&&$('find').offsetWidth){e.preventDefault();$('find').focus()}
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      e.preventDefault();
      advance(e.key==='ArrowRight'?1:-1);
      if(tree.contains(e.target))buttons.get(active).focus({preventScroll:true});
    }
    if(/^[1-4]$/.test(e.key))display(order[Number(e.key)-1]);
  });
  const selectHash=()=>show(scenes.find(it=>it.id===location.hash.slice(1))||scenes[0],false);
  addEventListener('hashchange',selectHash);
  selectHash();
})();
