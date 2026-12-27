import {serverAddress} from './address.js';

// Some 17.x WebViews persist a whole object on each setSettings call. Serialize
// the pair for every dialog, including the updater. Never start with defaults
// if the native read failed. Device and account data stay in the native process.
const queue=new WeakMap();
const switches=new Set(['closeToTray','notifications','startAtLogin','startMinimized',
  'autoCheckUpdates','autoInstallUpdates']);
function confirmable(settings) {
  return settings && typeof settings==='object'&&!Array.isArray(settings)&&settings.ok!==false;
}
export function writePreference(bridge,key,value) {
  if(!bridge?.getSettings || !bridge?.setSettings || !switches.has(key) || typeof value!=='boolean')
    return Promise.reject(Error('Настройка недоступна в этой версии приложения'));
  const task=async()=>{
    const current=await bridge.getSettings();
    if(!confirmable(current))throw Error('Не удалось прочитать настройки приложения');
    const result=await bridge.setSettings({...current,[key]:value});
    if(result===false||result?.ok===false)throw Error('Приложение отклонило изменение настройки');
    const actual=confirmable(result)&&Object.hasOwn(result,key)?result:await bridge.getSettings();
    if(!confirmable(actual)||actual[key]!==value)throw Error('Не удалось подтвердить сохранение');
    return {...current,...actual};
  };
  const before=queue.get(bridge);
  const next=before?before.then(task,task):Promise.resolve().then(task);
  queue.set(bridge,next);
  const cleanup=()=>{if(queue.get(bridge)===next)queue.delete(bridge);};
  next.then(cleanup,cleanup);
  return next;
}

const invalidAddress='Вставь приглашение, домен или адрес сервера без учётных данных.';
function parseWeb(value) {
  if(typeof value!=='string'||!value||/[\s\\#\u0000-\u001f\u007f-\u009f]/.test(value)||value.startsWith('//'))return null;
  if(/^(?:javascript|blob|data|file|vbscript|ws|wss|about|ftp|mailto):/i.test(value))return null;
  if(value.includes('://')&&!/^https?:\/\/[^/]/i.test(value))return null;
  try{
    const u=new URL(/^https?:\/\//i.test(value)?value:'https://'+value);
    if(!['http:','https:'].includes(u.protocol)||u.username||u.password||!u.host)return null;
    return u;
  }catch{return null;}
}
// Preserve arbitrary custom servers. Only the separate, exact first-party
// migration can rewrite their bytes. The native host still checks TLS and API.
export function desktopAddress(input) {
  if(typeof input!=='string'||!input.trim()||input.length>4096)throw Error(invalidAddress);
  const value=serverAddress(input.trim());
  if(/[\s\\#\u0000-\u001f\u007f-\u009f]/.test(value))throw Error(invalidAddress);
  if(/^(?:veynelo|voxora):\/\/join\?/i.test(value)){
    const args=new URL(value).searchParams;
    const targets=args.getAll('server');
    const host=targets.length===1?parseWeb(targets[0]):null;
    if(!host||host.pathname!=='/'||host.search||[...args.keys()].some(key=>
        !['server','room','invite'].includes(key)||args.getAll(key).length!==1))throw Error(invalidAddress);
    if(!args.get('room')&&!args.get('invite'))throw Error(invalidAddress);
  }else if(!parseWeb(value))throw Error(invalidAddress);
  return value;
}
export function displayServer(input) {
  const url=parseWeb(serverAddress(input||''));
  return url?.host||'Адрес не определён';
}
