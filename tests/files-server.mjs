// 12.0 chat on the server: files of any type (upload, limits, download, ranges, safe headers), a message with several
// files, forward, pins, edit history, search across everything with filters, DM «прочитано», link previews (parsed from
// a page; the inside of the network is refused). Plain node; starts server.mjs twice on free ports.
import {spawn} from 'node:child_process';import crypto from 'node:crypto';import http from 'node:http';import {once} from 'node:events';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const key=()=>crypto.randomBytes(32).toString('hex');
let child,base;
async function start(env={}){const data=fs.mkdtempSync(path.join(os.tmpdir(),'voxora-files-')),port=21000+Math.floor(Math.random()*3000);base=`http://127.0.0.1:${port}`;
 child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port),HOST:'127.0.0.1',BUILTIN_STUN:'0',DATA_DIR:data,MAX_FILE_MB:'1',...env},stdio:'ignore',windowsHide:true});
 for(let n=0;n<100;n++){try{if((await fetch(base+'/api/health')).ok)return data;}catch{}await wait(80);}throw Error('server did not start');}
async function stop(){if(child&&child.exitCode===null&&child.signalCode===null){const ended=once(child,'exit');child.kill();await ended;}}
const post=async(p,body)=>{const r=await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,body:await r.json().catch(()=>({}))};};
const get=async(p,k)=>{const r=await fetch(base+p,{headers:k?{'x-voxora-key':k}:{}});return {status:r.status,body:await r.json().catch(()=>({}))};};
const upload=(k,name,type,buf,extra={})=>fetch(base+'/api/files/upload',{method:'POST',headers:{'x-voxora-key':k,'x-file-name':encodeURIComponent(name),'Content-Type':type,...extra},body:buf}).then(async r=>({status:r.status,body:await r.json().catch(()=>({}))}));
try{
 const data=await start();
 const A={memberKey:key(),name:'Пегма'},B={memberKey:key(),name:'Андуча'};
 // ---- upload ----
 assert.equal((await upload('nope','a.txt','text/plain',Buffer.from('x'))).status,401,'upload needs the device key');
 const zip=crypto.randomBytes(300000);
 const up=await upload(A.memberKey,'отчёт <за> год?.zip','application/zip',zip);assert.equal(up.status,200,JSON.stringify(up.body));
 assert.equal(up.body.file.name,'отчёт за год.zip','unsafe characters leave the name');assert.equal(up.body.file.size,300000);
 const pic=await upload(A.memberKey,'кот.png','image/png',Buffer.from('89504e470d0a1a0a','hex'),{'x-image-size':'640x480'});assert.deepEqual([pic.body.file.w,pic.body.file.h],[640,480]);
 const page=await upload(A.memberKey,'page.html','text/html',Buffer.from('<script>alert(1)</script>'));
 const big=await upload(A.memberKey,'big.bin','application/octet-stream',Buffer.alloc(1024*1024+10));assert.equal(big.status,413,'a file over the server limit is refused');
 assert.equal(fs.readdirSync(path.join(data,'files')).filter(n=>n.endsWith('.part')).length,0,'no partial file is left behind');
 // ---- download ----
 const d=await fetch(base+up.body.file.url);assert.equal(d.status,200);assert.ok(Buffer.from(await d.arrayBuffer()).equals(zip),'the same bytes come back');
 assert.match(d.headers.get('content-disposition'),/^attachment; filename\*=UTF-8''/);assert.equal(d.headers.get('content-type'),'application/octet-stream');assert.equal(d.headers.get('x-content-type-options'),'nosniff');
 const html=await fetch(base+page.body.file.url);assert.equal(html.headers.get('content-type'),'application/octet-stream','an HTML file is never served as a page');assert.match(html.headers.get('content-disposition'),/^attachment/);assert.match(html.headers.get('content-security-policy'),/sandbox/);
 const img=await fetch(base+pic.body.file.url);assert.equal(img.headers.get('content-type'),'image/png');assert.match(img.headers.get('content-disposition'),/^inline/);
 const part=await fetch(base+up.body.file.url,{headers:{Range:'bytes=100-199'}});assert.equal(part.status,206);assert.equal(part.headers.get('content-range'),'bytes 100-199/300000');assert.ok(Buffer.from(await part.arrayBuffer()).equals(zip.subarray(100,200)));
 assert.equal((await fetch(base+up.body.file.url,{headers:{Range:'bytes=999999-'}})).status,416);
 assert.equal((await fetch(base+'/api/files/'+crypto.randomUUID()+'/x')).status,404);
 assert.equal((await fetch(base+'/api/files/..%2f..%2fserver.mjs')).status,404);
 // ---- a message with several files; forward; old clients still get text ----
 const sent=await post('/api/channels/general/send',{...A,text:'смотри',files:[up.body.file.id,pic.body.file.id,'not-an-id',crypto.randomUUID()]});
 assert.equal(sent.status,200);assert.deepEqual(sent.body.message.files.map(x=>x.name),['отчёт за год.zip','кот.png'],'unknown ids are dropped');
 const only=await post('/api/channels/general/send',{...A,text:'',files:[pic.body.file.id]});assert.equal(only.status,200,'a file alone is a message');
 assert.equal((await post('/api/channels/general/send',{...A,text:'',files:['x']})).status,400,'nothing real attached and no text');
 const fwd=await post('/api/channels/general/send',{...B,text:'смотри',files:[up.body.file.id],forwardFrom:'Пегма <b>'});assert.equal(fwd.body.message.forwardFrom,'Пегма <b>'.replace(/[<>]/g,'')||fwd.body.message.forwardFrom);assert.equal(fwd.body.message.files.length,1,'a forwarded message keeps its file');
 assert.equal((await get('/api/channels')).body.channels[0].last.text,'смотри');
 // ---- pins and edit history ----
 const target=sent.body.message.id;
 assert.equal((await post('/api/channels/general/pin',{...B,messageId:target})).body.message.pinned,true,'anyone may pin');
 assert.deepEqual((await get('/api/channels/general/pins')).body.messages.map(m=>m.id),[target]);
 assert.equal((await post('/api/channels/general/pin',{...A,messageId:target})).body.message.pinned,false,'pin again = unpin');
 await post('/api/channels/general/edit',{...A,messageId:target,text:'смотри внимательно'});const e2=await post('/api/channels/general/edit',{...A,messageId:target,text:'смотри очень внимательно'});
 assert.equal(e2.body.message.edits,2);
 const hist=await get('/api/channels/general/history?id='+target);assert.deepEqual(hist.body.history.map(h=>h.text),['смотри','смотри внимательно']);assert.equal(hist.body.current.text,'смотри очень внимательно');
 assert.equal((await post('/api/channels/general/typing',{...A})).status,200);
 // ---- accounts, DM, read ----
 const ra=await post('/api/account/register',{...A,password:'секрет123'}),rb=await post('/api/account/register',{...B,password:'секрет123'});assert.equal(ra.status,200);assert.equal(rb.status,200);
 await post('/api/friends/request',{...A,name:'Андуча'});await post('/api/friends/request',{...B,name:'Пегма'});
 const aId=ra.body.account.id,bId=rb.body.account.id;
 const dm=await post(`/api/dm/${bId}/send`,{...A,text:'личное про отчёт',files:[up.body.file.id]});assert.equal(dm.status,200);
 assert.equal((await get(`/api/dm/${bId}/messages`,A.memberKey)).body.readAt,0,'not read yet');
 assert.equal((await post(`/api/dm/${aId}/read`,{...B,at:dm.body.message.at})).status,200);
 assert.equal((await get(`/api/dm/${bId}/messages`,A.memberKey)).body.readAt,dm.body.message.at,'the sender sees how far the other has read');
 // ---- search across everything ----
 assert.equal((await get('/api/search?q=отчёт')).status,401);
 const all=await get('/api/search?q='+encodeURIComponent('отчёт'),A.memberKey);
 assert.deepEqual([...new Set(all.body.results.map(r=>r.kind))].sort(),['channel','dm'],'channels and direct messages in one answer (a file name matches too)');
 assert.ok(all.body.results[0].message.at>=all.body.results.at(-1).message.at,'newest first');
 const stranger=await get('/api/search?q='+encodeURIComponent('личное'),key());assert.equal(stranger.body.results.length,0,'someone else never sees my direct messages');
 const byB=await get('/api/search?q='+encodeURIComponent('смотри')+'&from='+encodeURIComponent('Андуча'),A.memberKey);assert.ok(byB.body.results.length>=1&&byB.body.results.every(r=>r.message.name==='Андуча'),'filter: from');
 const inDm=await get('/api/search?q='+encodeURIComponent('отчёт')+'&in='+encodeURIComponent('dm:'+bId),A.memberKey);assert.ok(inDm.body.results.length===1&&inDm.body.results[0].kind==='dm','filter: where');
 const withFiles=await get('/api/search?files=1&in=channel:general',A.memberKey);assert.ok(withFiles.body.results.length>=3&&withFiles.body.results.every(r=>r.message.files.length),'filter: with files');
 assert.equal((await get('/api/search?q='+encodeURIComponent('отчёт')+'&before=1000',A.memberKey)).body.results.length,0,'filter: time');
 // ---- link preview: the inside of the network is refused ----
 const site=http.createServer((rq,rs)=>{if(rq.url==='/pic.png'){rs.writeHead(200,{'Content-Type':'image/png'});return rs.end(Buffer.from('89504e470d0a1a0a','hex'));}
  if(rq.url==='/redirect'){rs.writeHead(302,{Location:'/page'});return rs.end();}
  rs.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});rs.end('<html><head><title>Запасной заголовок</title><meta property="og:title" content="Статья &quot;про&quot; VEYNELO &amp; друзей"><meta name="description" content="Короткое   описание\nстраницы"><meta property="og:image" content="/pic.png"><meta property="og:site_name" content="Пример"></head><body>'+'x'.repeat(1000)+'</body></html>');});
 site.listen(0,'127.0.0.1');await once(site,'listening');const siteUrl=`http://127.0.0.1:${site.address().port}`;
 assert.equal((await post('/api/preview',{memberKey:'x',url:siteUrl})).status,401);
 for(const bad of [siteUrl+'/page','http://localhost:'+site.address().port,'http://[::1]/','http://169.254.169.254/latest/meta-data','http://10.0.0.1/','http://192.168.1.1/','ftp://example.com/x','file:///etc/passwd','http://user:pass@example.com/'])
  {const r=await post('/api/preview',{...A,url:bad});assert.ok(r.status===400||r.body.preview===null,'refused: '+bad+' → '+JSON.stringify(r.body).slice(0,80));}
 await stop();
 // ---- link preview: a page is parsed (local addresses allowed only by the test switch) ----
 await start({LINK_PREVIEW_ALLOW_LOCAL:'1'});
 const pv=await post('/api/preview',{...A,url:siteUrl+'/redirect'});assert.equal(pv.status,200,JSON.stringify(pv.body));
 assert.equal(pv.body.preview.title,'Статья "про" VEYNELO & друзей');assert.equal(pv.body.preview.description,'Короткое описание страницы');assert.equal(pv.body.preview.site,'Пример');
 assert.match(pv.body.preview.image,/^\/api\/preview\/image\/[0-9a-f]{32}$/,'the picture goes through the server, not from the foreign site');
 const pimg=await fetch(base+pv.body.preview.image);assert.equal(pimg.status,200);assert.equal(pimg.headers.get('content-type'),'image/png');
 assert.equal((await fetch(base+'/api/preview/image/'+'0'.repeat(32))).status,404,'not an open proxy');
 await stop();
 await start({LINK_PREVIEW:'0'});
 assert.deepEqual((await post('/api/preview',{...A,url:siteUrl+'/page'})).body,{preview:null,off:true},'previews can be switched off on the server');
 site.close();
 console.log('PASS: files (upload limit, safe names and headers, ranges), messages with several files, forward, pins, edit history, DM read mark, search across channels and DMs with filters, link previews (parsed, proxied picture, inner network refused, switch-off)');
}finally{await stop();}
