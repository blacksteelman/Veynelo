import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const source=fs.readFileSync(new URL('../public/appearance-studio.js',import.meta.url),'utf8');
const marker="wrap.querySelector('#applyAppearanceButton')?.addEventListener('click', async e => {";
const start=source.indexOf(marker),end=source.indexOf('\n    });',start);assert(start>0&&end>start);
function fixture(){
 let resolve,reject,calls=0;const pending=new Promise((yes,no)=>{resolve=yes;reject=no;});
 const classes=new Set(),toasts=[],label={textContent:''};
 const button={disabled:false,classList:{add:x=>classes.add(x),remove:x=>classes.delete(x)},querySelector:()=>label};
 const input={disabled:false},disabledInput={disabled:true},attrs=new Map();
 const wrap={isConnected:true,classList:{contains:()=>false},querySelectorAll:()=>[button,input,disabledInput],setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k),remove(){this.isConnected=false;}};
 const original={name:'Old',design:{}},draft={name:'New',design:{}},state={name:'Old',phase:'lobby'};
 const context=vm.createContext({wrap,state,draft,original,saving:false,applied:false,canStyleRoom:false,AbortSignal,showToast:t=>toasts.push(t),normalizeDesign:x=>x,applyAppearance:()=>{},pushProfile:({signal})=>{assert(signal instanceof AbortSignal);calls++;return pending;},avatarStorage:async()=>{},localStorage:{setItem:()=>{}},saveAppearancePrefs:()=>{},saveDesign:()=>{},renderLobby:()=>{},renderRoom:()=>{},document:{removeEventListener:()=>{}},onKey:()=>{}});
 vm.runInContext('globalThis.save=async e => {'+source.slice(start+marker.length,end)+'};',context);
 return {context,button,input,disabledInput,wrap,attrs,label,toasts,resolve,reject,calls:()=>calls};
}
{
 const f=fixture(),task=f.context.save({currentTarget:f.button});
 assert(f.context.saving);assert(f.input.disabled);assert.equal(f.attrs.get('aria-busy'),'true');
 await f.context.save({currentTarget:f.button});assert.equal(f.calls(),1,'Duplicate submission ignored');
 f.resolve();await task;assert(!f.context.saving);assert(!f.wrap.isConnected);assert.equal(f.context.state.name,'New');assert(f.context.applied);
}
{
 const f=fixture(),task=f.context.save({currentTarget:f.button});f.reject(Error('Server unavailable'));await task;
 assert(!f.context.saving);assert(f.wrap.isConnected);assert(!f.input.disabled);assert(f.disabledInput.disabled);assert(!f.attrs.has('aria-busy'));assert.equal(f.context.state.name,'Old');assert.equal(f.context.draft.name,'New');assert.equal(f.label.textContent,'Сохранить');assert(f.toasts[0].includes('Server unavailable'));
}
{
 const f=fixture();f.wrap.classList.contains=()=>true;await f.context.save({currentTarget:f.button});assert.equal(f.calls(),0);assert(!f.context.saving);assert(f.toasts[0].includes('аватара'));
}
console.log('PASS: save lock, duplicate rejection, success, failure rollback and retry controls, draft retention, pending avatar guard, request signal');
