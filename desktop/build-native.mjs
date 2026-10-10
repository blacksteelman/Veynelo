import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const directory=path.join(path.dirname(fileURLToPath(import.meta.url)),'native');
if(process.platform!=='win32')throw new Error('Build the Windows helper on Windows');
const compiler=path.join(process.env.WINDIR||'C:\\Windows','Microsoft.NET','Framework64','v4.0.30319','csc.exe');
const result=spawnSync(compiler,['/nologo','/target:exe','/platform:x64','/optimize+','/reference:System.Drawing.dll','/out:'+path.join(directory,'Voxora.ProcessAudio.exe'),path.join(directory,'ProcessAudio.cs')],{stdio:'inherit',windowsHide:true});
if(result.error)throw result.error;
process.exitCode=result.status??1;
