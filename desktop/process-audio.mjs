import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {randomUUID} from 'node:crypto';
import os from 'node:os';
import fs from 'node:fs';
const exec=promisify(execFile);
export function nativeAudioAvailable(helper){return process.platform==='win32'&&Number(os.release().split('.')[2])>=20348&&fs.existsSync(helper);}
export async function resolveWindowProcess(helper,id){
  if(!/^window:\d+:\d+$/.test(String(id)))throw new Error('Звук приложения доступен только при выборе окна, не монитора.');
  const hwnd=String(id).split(':')[1];
  const {stdout}=await exec(helper,['resolve',hwnd],{windowsHide:true,timeout:4000,maxBuffer:4096});
  const pid=Number(stdout.trim());
  if(!Number.isSafeInteger(pid)||pid<=0||pid===process.pid)throw new Error('Нельзя транслировать звук самого VEYNELO. Выбери другое приложение.');
  return {hwnd,pid};
}
export function startProcessAudio(helper,target,{onData,onEnd}){
  const id=randomUUID(),child=spawn(helper,['capture',target.hwnd,String(target.pid)],{windowsHide:true,stdio:['pipe','pipe','pipe']});
  let stopped=false,ready=false,pending=false,diagnostics='',rejectReady;
  const stop=()=>{if(stopped)return;stopped=true;clearTimeout(timeout);child.stdin.end('\n');setTimeout(()=>{if(child.exitCode===null)child.kill();},600).unref();};
  const promise=new Promise((resolve,reject)=>{
    rejectReady=reject;
    child.stderr.on('data',chunk=>{diagnostics=(diagnostics+chunk).slice(-4096);if(!ready&&diagnostics.includes('READY 48000 2 16')){ready=true;clearTimeout(timeout);resolve({id,sampleRate:48000,channels:2});}});
  });
  const timeout=setTimeout(()=>{rejectReady(new Error('Windows не запустила изолированный звук приложения.'));stop();},10000);
  child.stdout.on('data',chunk=>{
    if(stopped)return;
    // At most one IPC packet is in flight. Pause the pipe instead of growing an unbounded queue.
    if(pending)return;
    pending=true;child.stdout.pause();onData(id,new Uint8Array(chunk));
  });
  child.on('error',error=>{rejectReady(error);stop();});
  child.on('exit',code=>{clearTimeout(timeout);if(!ready)rejectReady(new Error('Захват звука недоступен: '+diagnostics.trim()));if(!stopped)onEnd(id,code);stopped=true;});
  child.stdin.on('error',()=>{});
  return {id,ready:promise,stop,ack:()=>{if(stopped)return;pending=false;child.stdout.resume();}};
}
