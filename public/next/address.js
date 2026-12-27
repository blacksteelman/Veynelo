// First-party address migration. Joint contract with native/address-migration.
// Never send credentials, display names or storage across origins.
export const OFFICIAL='https://veynelo.ru';
export const LEGACY='5.16.20.122';
const field=/^(?:(https?|wss?):\/\/)?5\.16\.20\.122(:[0-9]+)?([/?#].*)?$/i;

export function migrateEndpoint(value){
  if(typeof value!=='string')return null;
  const raw=value.trim();
  if(/[\s\\\u0000-\u001f\u007f-\u009f]/.test(raw))return null;
  const match=field.exec(raw);
  if(!match)return null;
  const [,proto='',port='',rest='']=match;
  const scheme=proto.toLowerCase();
  if(port&&!((port===':80'&&['','http','ws'].includes(scheme))||
    (port===':443'&&['','https','wss'].includes(scheme))))return null;
  return (scheme.startsWith('ws')?'wss://veynelo.ru':OFFICIAL)+rest;
}
export function serverAddress(value) {
  if(typeof value!=='string')return value;
  const migrated=migrateEndpoint(value);
  if(migrated)return migrated;
  // Keep invitation fields and their order. Change one validated server
  // parameter only. Unknown protocol/host and duplicate fields stay invalid.
  if(!/^(?:veynelo|voxora):\/\/join\?/i.test(value)||/[\s\\#]/.test(value))return value;
  let url;
  try {url=new URL(value);} catch {return value;}
  if(url.username||url.password||url.host!=='join'||url.pathname)return value;
  const hosts=url.searchParams.getAll('server');
  if(hosts.length!==1)return value;
  const server=migrateEndpoint(hosts[0]);
  if(![OFFICIAL,OFFICIAL+'/'].includes(server))return value;
  url.searchParams.set('server',OFFICIAL);
  return url.href;
}

// Local test instances can announce the public host too. Never silently
// redirect an invitation from a private installation to the official service.
export function linkOrigin(origin,preferred='') {
  const active=migrateEndpoint(origin)||origin;
  if(active===OFFICIAL)return OFFICIAL;
  const next=migrateEndpoint(preferred)||preferred;
  if(!next||next===OFFICIAL||next===OFFICIAL+'/')return active;
  try{
    const parsed=new URL(next);
    return parsed.origin===next&&parsed.protocol==='https:'?parsed.origin:active;
  }catch{return active;}
}

function officialRoot(input) {
  const value=migrateEndpoint(input);
  return value===OFFICIAL||value===OFFICIAL+'/';
}
export function startupTarget(current,connection) {
  const old=officialRoot(current);
  const fallback=connection?.mode==='local'&&Boolean(connection.error)&&
    officialRoot(connection.preferredUrl)&&
    /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::[0-9]+)?$/i.test(current);
  if(!old&&!fallback)return '';
  if(old&&connection&&connection.mode!=='remote')return '';
  if(old&&connection?.url&&!officialRoot(connection.url))return '';
  return OFFICIAL;
}
function timeout(promise,ms) {
  let timer=0;
  return Promise.race([promise,new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(Error('timeout')),ms);
  })]).finally(()=>clearTimeout(timer));
}
function invitationSuffix(page) {
  if(/^\/i\/[a-f0-9]{24}$/.test(page.pathname))return page.pathname;
  if(!/^\/room\/[^/\\]+\/?$/.test(page.pathname))return '';
  try {
    const room=decodeURIComponent(page.pathname.split('/')[2]);
    if(!/^[\p{L}\p{N}_-]{1,48}$/u.test(room))return '';
    const tokens=new URLSearchParams(page.search).getAll('invite');
    const token=tokens.length===1?tokens[0]:'';
    return '/room/'+encodeURIComponent(room)+(/^[a-f0-9]{24}$/.test(token||'')?'?invite='+token:'');
  }catch{return '';}
}

// Run only on a cold start. Desktop "connect" performs its own TLS and
// /api/ready verification, persists the origin and owns WebView navigation.
export async function upgradeAtStartup({page,desktop,busy=()=>false}) {
  const current=page.origin;
  const old=officialRoot(current);
  if(!old&&(!desktop?.desktop||!/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::[0-9]+)?$/i.test(current)))return 'current';
  if(busy())return 'deferred';
  let recognized=old;
  try{
    if(desktop?.desktop) {
      if(!desktop.getConnection||!desktop.connectToServer)return old?'failed':'current';
      const info=await timeout(desktop.getConnection(),2200);
      const target=startupTarget(current,info);
      if(!target)return 'current';
      recognized=true;
      if(busy())return 'deferred';
      const result=await timeout(desktop.connectToServer(target+(old?invitationSuffix(page):'')),12000);
      return result?.ok?'switching':'failed';
    }
    if(!old)return 'current';
    // No cross-origin fetch. The browser checks the HTTPS certificate during
    // navigation. Never forward arbitrary query strings, tokens or fragments.
    page.replace(OFFICIAL+(invitationSuffix(page)||'/'));
    return 'switching';
  }catch{return recognized?'failed':'unavailable';}
}
