import {anchorSurface} from './anchor.js';
import {icon} from './icons.js';
import {escapeText as esc} from './controls.js';

// Roving focus and typeahead follow the WAI-ARIA menu pattern / Radix menu.
// Action availability is always inherited from the controller for that view.
export function installContextMenus({state,profile,peer,volume,mute,solo,copy,roomUrl,toast,doc=document}){
  const targets='.person-card[data-peer-card],.vox-chat-message,.directory-room[data-directory-room],button[data-channel-open],.vn-room-block [data-peer-inspect],button[data-recent-room]';
  let current=null;
  function actions(row){
    const entries=[];
    const use=(name,label,run,tone='')=>entries.push({name,label,run,tone});
    const from=(selector,name,title,tone)=>{
      const original=row.querySelector(selector);
      if(!original||original.disabled||original.hidden||original.getAttribute('aria-disabled')==='true')return;
      use(name,title||original.getAttribute('aria-label')||original.title,()=>{
        if(original.isConnected&&!original.disabled&&!original.hidden)original.click();
      },tone);
    };
    const copyValue=async(value,line)=>{
      const ok=await copy(value);
      toast(ok?line:'Нет доступа к буферу обмена',ok?'good':'warn');
    };
    if(row.matches('.vox-chat-message')){
      from('[data-chat-reply],[data-act=reply]','reply','Ответить');
      from('[data-chat-react-open],[data-act=react]','smile','Добавить реакцию');
      if(row.querySelector('[data-chat-copy]'))from('[data-chat-copy]','copy','Скопировать сообщение');
      else {
        const text=row.querySelector('.chat-rich')?.innerText;
        if(text)use('copy','Скопировать текст',()=>copyValue(text,'Текст скопирован'));
      }
      from('[data-chat-forward]','forward','Переслать');
      from('[data-chat-save]','bookmark');
      from('[data-chat-pin]','pin');
      from('[data-act=history]','clock','История изменений');
      from('[data-thread]','chat','Открыть ответы');
      from('[data-chat-edit],[data-act=edit]','edit','Редактировать');
      from('[data-act=more]','more','Другие действия');
      from('[data-chat-delete],[data-act=delete]','trash','Удалить','danger');
    }else if(row.matches('[data-channel-open]')){
      const label=row.querySelector('b')?.textContent;
      use('hash','Открыть канал',()=>row.click());
      if(label)use('copy','Скопировать название',()=>copyValue(label,'Название канала скопировано'));
      const find=row.closest('[data-channels-nav]')?.querySelector('[data-global-search]');
      if(find)use('search','Найти сообщение',()=>find.click());
    }else if(row.matches('[data-directory-room],[data-recent-room]')){
      const id=row.dataset.directoryRoom||row.dataset.recentRoom;
      if(!row.disabled)use('headphones','Открыть комнату',()=>row.click());
      if(id)use('copy','Скопировать ссылку',()=>copyValue(roomUrl(id),'Ссылка скопирована'));
    }else{
      const id=row.dataset.peerCard||row.dataset.peerInspect;
      const p=state.participants.get(id);
      if(!p)return entries;
      if(id===state.selfId){
        use('profile','Изменить профиль',profile);
        for(const [selector,glyph] of [['#mute','mic'],['#deafen','headphones'],['#settings','settings']]){
          const button=doc.querySelector(selector);
          if(button&&!button.disabled)use(glyph,button.getAttribute('aria-label')||'Настройки',()=>button.click());
        }
      }else{
        const silent=(p.volume??100)===0;
        use('profile','Профиль и громкость',()=>peer(id,row.querySelector('[data-peer-inspect]')||row));
        use(silent?'volume':'volumeOff',silent?'Вернуть звук':'Заглушить у себя',()=>mute(id));
        use('headphones',state.voiceSoloId===id?'Слушать всех':'Только этот голос',()=>solo(id));
        if(p.volume!==100)use('sliders','Вернуть громкость 100%',()=>volume(id,100));
      }
    }
    return entries;
  }
  function open(row,point) {
    const items=actions(row);
    if(!items.length)return false;
    current?.(false);
    const trigger=doc.activeElement;
    const node=doc.createElement('div');
    node.className='vn-popover vn-context';
    node.setAttribute('role','menu');
    node.setAttribute('aria-label','Действия');
    node.innerHTML=items.map(({name,label,tone},i)=>
      `<button tabindex="${i?-1:0}" type="button" role="menuitem" data-tone="${tone}">${icon(name)}<span>${esc(label)}</span></button>`).join('');
    doc.body.append(node);
    const choices=Array.from(node.children);
    const ctrl=new AbortController();
    const capture={capture:true,signal:ctrl.signal};
    let stop=null,word='',start=0;
    function close(restore=true){
      if(ctrl.signal.aborted)return;
      ctrl.abort();stop?.();node.remove();
      if(current===close)current=null;
      if(restore){
        const previous=trigger?.isConnected&&trigger!==doc.body?trigger:row.matches('button')?row:row.querySelector('button:not(:disabled)');
        previous?.focus?.({preventScroll:true});
      }
    }
    function focus(i){
      const to=(i+choices.length)%choices.length;
      choices.forEach((el,index)=>el.tabIndex=to===index?0:-1);
      choices[to].focus({preventScroll:true});
      if(node.scrollHeight>node.clientHeight)choices[to].scrollIntoView({block:'nearest',behavior:'instant'});
    }
    function key(e){
      if(e.key==='Tab'){close();return;}
      const at=choices.indexOf(doc.activeElement);
      const idx={ArrowDown:at+1,ArrowUp:at-1,Home:0,End:choices.length-1}[e.key];
      if(Number.isInteger(idx))focus(idx);
      else if(e.key==='Escape')close();
      else if(!e.ctrlKey&&!e.altKey&&!e.metaKey&&e.key.length===1&&e.key!==' '){
        const now=performance.now();
        word=(now-start>580?'':word)+e.key.toLocaleLowerCase('ru');start=now;
        for(let i=1;i<=choices.length;i++){
          const index=(i+at)%choices.length;
          if(choices[index].textContent.toLocaleLowerCase('ru').startsWith(word)){focus(index);break;}
        }
      }else return;
      e.preventDefault();e.stopImmediatePropagation();
    }
    current=close;
    choices.forEach((button,i)=>{
      button.onclick=e=>{
        e.preventDefault();e.stopPropagation();close(false);
        if(row.isConnected)items[i].run();
      };
    });
    doc.addEventListener('keydown',key,capture);
    doc.addEventListener('pointerdown',e=>{if(!node.contains(e.target))close(false);},capture);
    doc.addEventListener('focusin',e=>{if(!node.contains(e.target))close(false);},capture);
    doc.addEventListener('scroll',e=>{if(!node.contains(e.target))close(false);},capture);
    doc.addEventListener('visibilitychange',()=>close(false),capture);
    doc.defaultView.addEventListener('blur',()=>close(false),{signal:ctrl.signal});
    stop=anchorSurface(node,row,{point,placement:'bottom-start',gap:point?2:6,ready:()=>focus(0),detached:()=>close(false)});
    return true;
  }
  doc.addEventListener('contextmenu',event=>{
    if(event.defaultPrevented||event.shiftKey||event.target.closest('input,textarea,[contenteditable],a,video,img:not(.vn-portrait-image)'))return;
    const row=event.target.closest(targets);
    if(!row||row.closest('[inert]')||doc.defaultView.getSelection()?.toString())return;
    const point=event.clientX||event.clientY?{x:event.clientX,y:event.clientY}:null;
    if(open(row,point))event.preventDefault();
  });
  doc.addEventListener('keydown',event=>{
    if(event.key!=='ContextMenu'&&!(event.shiftKey&&event.key==='F10'))return;
    const row=event.target.closest(targets);
    if(row&&!event.target.closest('input,textarea,[contenteditable]')&&open(row))event.preventDefault();
  });
  return ()=>current?.(false);
}
