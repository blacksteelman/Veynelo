import {categories} from './preferences.js';
import {shortcuts} from './settings-search.js';
import {roomChoices} from './room.js';

// The same routes and field anchors are used by Settings and by Ctrl+K.
// Text typed in the switcher stays local until the user requests a history search.
export function quickItems(ctx){
  const {state,people,bridge,rooms,channels,friends,settings,keys,run}=ctx;
  const items=[];
  const add=(group,iconName,title,hint,action,extra={})=>
    items.push({group,iconName,title,hint,run:action,...extra});
  const call=state.phase==='room',sound=state.deafened;
  if(call){
    add('action','sliders','Пульт звука','Громкость участников, микрофон и наушники',run.mixer,
      {tags:'микшер уровни голос'});
    add('chats','replies','Чат комнаты',state.roomTitle||state.roomId,run.chat,
      {keys:'Ctrl+J',role:'Разговор'});
    if(!state.ptt&&!sound){
      add('action',state.muted?'mic':'micOff',state.muted?'Включить микрофон':'Выключить микрофон',
        state.muted?'Сейчас тебя не слышно':'Голосовой канал',run.mute,
        {keys:keys.mute,tags:'mute микрофон свой звук',verb:state.muted?'Включить':'Выключить'});
    }
    add('action',sound?'headphones':'headphonesOff',sound?'Вернуть звук':'Не слышать никого',
      'Голоса, трансляция и звуковые эффекты',run.deafen,
      {keys:keys.deafen,tags:'deafen заглушить наушники',verb:sound?'Включить':'Выключить'});
    add('action','link','Пригласить друзей','Поделиться ссылкой на комнату',run.invite,{keys:keys.invite});
    if(run.share)add('action','screenLink','Экран или камера','Выбрать окно, монитор или камеру и настроить звук',run.share,
      {tags:'запустить трансляцию демонстрацию видео'});
    add('action','keyboard',state.ptt?'Выключить PTT':'Включить PTT','Говорить по нажатию клавиши',run.ptt,
      {tags:'рация push to talk',verb:state.ptt?'Выключить':'Включить'});
    add('action','tiles','Вид комнаты','Расположение участников',run.choose);
    for(const [id,title,glyph,tip] of roomChoices){
      const current=id===state.roomView;
      add('action',glyph,title,tip,()=>run.view(id),
        {current,role:current?'Сейчас':'Вид комнаты',tags:'вид комнаты расположение '+id,verb:'Перейти'});
    }
    add('action','monitorPlay','Смотреть вместе','Синхронное воспроизведение видео',run.watch,{keys:keys.watch});
    add('action','music','Саундборд','Свои звуки и эффекты',run.soundboard,{keys:keys.soundboard});
    add('action','clock','События комнаты','Что произошло за время разговора',run.events);
    add('action','refresh','Восстановить связь','Повторная проверка соединения с участниками',run.repair,
      {verb:'Проверить'});
    ctx.sounds.forEach((item,i)=>add('action','wave',item.name,'Избранный звук · саундборд',()=>run.sound(item),
      {keys:'Alt+'+(i+1),verb:'Сыграть'}));
  }
  for(const room of rooms){
    const current=call&&room.id===state.roomId;
    const count=Number(room.participants);
    const activity=Number.isInteger(count)&&count>0?'В разговоре · '+count:'Голосовая комната';
    add('room','headphones',room.title||room.id,[current?'Ты здесь':activity,room.topic].filter(Boolean).join('   ·   '),
      ()=>run.room(room),{current,tags:'голос',verb:current?'Вернуться':'Перейти'});
  }
  for(const ch of channels.channels()){
    add('chats','hash',ch.name,'Текстовый канал',()=>channels.open(ch.id),{role:'Канал',verb:'Перейти'});
  }
  add('people','contact','Друзья и беседы','Все контакты, избранные и заявки',()=>friends.contacts(),
      {role:'Контакты',tags:'найти добавить друзей'});
  if(call)for(const person of people){
    if(person.id===state.selfId)continue;
    const extra=person.deafened?' · без звука':person.muted?' · без микрофона':'';
    add('people','profile',person.name,'В комнате · громкость и профиль'+extra,()=>run.person(person.id),
      {face:{src:person.profile?.avatarData},role:'Участник'});
  }
  for(const f of friends.friends()){
    add('people','users',f.name,'Друг · написать лично',()=>channels.openDm({id:f.id,name:f.name}),
      {role:'Личный чат',face:{src:f.avatar||f.profile?.avatarData,status:f.online||f.room?'online':'offline'},verb:'Написать',tags:'сообщение лс dm'});
  }
  for(const g of friends.groups()){
    add('chats','usersRound',g.name,'Групповая беседа',()=>channels.openGroup({id:g.id,name:g.name}),
      {role:'Беседа'});
  }
  add('chats','search','Поиск по всей переписке','Каналы, личные сообщения и чат комнаты',()=>channels.openSearch(),{role:'Поиск'});
  add('chats','bookmark','Сохранённое','Сообщения, которые ты отложил',()=>channels.openSearch({saved:true}),{role:'Закладки'});
  add('action','calendar','События сервера','Создать встречу или подтвердить участие',run.schedule);
  add('action','bell','Центр уведомлений','Новые сообщения и события',run.inbox,{keys:keys.notifications});
  add('action','profile','Мой профиль','Статус, сведения о себе и чёрный список',()=>friends.profileDialog());
  add('action','palette',call?'Профиль и оформление VEYNELO':'Оформление','Тема, аватар, рамка и анимации',run.look,{keys:call?keys.appearance:''});
  add('action','keyboard','Назначить клавиши','Управление во время разговора',run.keys);
  if(bridge?.getConnection)add('action','server','Серверы и приложение','Переключить сервер, трей и автозапуск',run.servers);
  if(bridge?.setOverlay)add('option','game','Оверлей поверх игр','Участники и активный голос',()=>settings('app','#overlayToggle'));
  add('option','settings','Настройки','Все параметры VEYNELO',()=>settings(),{keys:keys.settings});
  const panes=new Map();
  for(const [tab,title,glyph,hint] of categories){
    panes.set(tab,{title,glyph});
    add('option',glyph,title,hint,()=>settings(tab),{role:'Раздел',tags:'настройки'});
  }
  for(const [tab,anchor,title,tags] of shortcuts){
    if(anchor==='#outputSelect'&&!ctx.hasOutput)continue;
    if(['#settingsOpenMusic','#settingsOpenActivity'].includes(anchor)&&!bridge?.desktop)continue;
    const pane=panes.get(tab);
    if(!pane||pane.title===title)continue;
    add('option',pane.glyph,title,pane.title,()=>settings(tab,anchor),{tags,direct:true,role:'Параметр',verb:'Перейти'});
  }
  return items;
}
