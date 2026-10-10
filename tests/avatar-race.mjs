// Execute the production handler with controllable image-processing promises.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source=fs.readFileSync(new URL('../public/appearance-studio.js',import.meta.url),'utf8');
const start=source.indexOf('  const loadAvatar=async file=>{');
const end=source.indexOf('  function bindPreview(){',start);
assert(start>=0&&end>start);
function fixture(){
 const pending=new Map(),classes=new Set(),toasts=[];
 const button={disabled:false,querySelector:()=>({textContent:''})};
 const context=vm.createContext({saving:false,wrap:{isConnected:true,classList:{add:c=>classes.add(c),remove:c=>classes.delete(c)},querySelector:()=>button},draft:{avatarData:'',tab:'profile'},avatarRequest:0,avatarFileName:'',avatarFileToData:file=>new Promise((resolve,reject)=>pending.set(file.name,{resolve,reject})),openAvatarCrop:async file=>({file,animated:''}),cropNote:()=>'',renderTab:()=>{},profileChanged:()=>{},showToast:text=>toasts.push(text)});
 vm.runInContext(source.slice(start,end)+'globalThis.load=loadAvatar;',context);
 return {context,pending,classes,toasts};
}
{
 const f=fixture(),first=f.context.load({name:'old'}),second=f.context.load({name:'new'});await new Promise(r=>setTimeout(r,5));   // the editor step answers first
 f.pending.get('old')?.resolve('old-image');await first;
 assert.equal(f.context.draft.avatarData,'');assert(f.classes.has('avatar-processing'),'Old completion must not clear new loading state');
 f.pending.get('new')?.resolve('new-image');await second;
 assert.equal(f.context.draft.avatarData,'new-image');assert.equal(f.toasts.length,1);assert(!f.classes.has('avatar-processing'));
}
{
 const f=fixture(),first=f.context.load({name:'old'}),second=f.context.load({name:'new'});await new Promise(r=>setTimeout(r,5));   // the editor step answers first
 f.pending.get('new')?.resolve('new-image');await second;
 f.pending.get('old')?.reject(Error('Late error'));await first;
 assert.equal(f.context.draft.avatarData,'new-image');assert.equal(f.toasts.length,1);
}
for(const reject of [false,true]){
 const f=fixture(),task=f.context.load({name:'closed'});f.context.wrap.isConnected=false;
 f.pending.get('closed')?.[reject?'reject':'resolve'](reject?Error('Closed'):'image');await task;
 assert.equal(f.context.draft.avatarData,'');assert.equal(f.toasts.length,0);
}
{
 const f=fixture(),task=f.context.load({name:'removed'});f.context.avatarRequest++;
 f.pending.get('removed')?.resolve('image');await task;assert.equal(f.context.draft.avatarData,'');
}
console.log('PASS: latest avatar wins; stale success/error ignored; loading ownership; close/removal invalidate pending results');
