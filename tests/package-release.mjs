// Reproducible staging. Never overwrite a previous release or copy user data.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const source=fileURLToPath(new URL('../',import.meta.url));
const output=fileURLToPath(new URL('../../../outputs/',import.meta.url));
const version=fs.readFileSync(path.join(source,'VERSION'),'utf8').trim();
const short=version.split('.').slice(0,2).join('.');
const release=version.endsWith('.0')?short:version;
const common=['public','.github','.replit','CHANGELOG_RU.md','DESKTOP_RU.md','OPEN_SOURCE_NOTES.md','README_START_HERE_RU.md','REPLIT_RU.md','self-test.mjs','server.mjs','SOUND_LICENSES.md','START_HERE_RU.txt','VERSION',`QA_V${short.replace('.','_')}_RU.md`];
const targets=[['Windows',['windows','INSTALL_FIRST_TIME.bat','SELF_TEST.bat','SETUP_HOME_SERVER.bat','START_VOXORA.bat','START_VOXORA.cmd']],['Linux',['linux','INSTALL_LINUX_RU.md','START_LINUX.sh','Dockerfile','docker-compose.yml','.dockerignore']]];
for(const [platform] of targets){const target=path.join(output,`Voxora-${platform}-v${release}`);if(fs.existsSync(target))throw new Error(`Release already exists: ${target}`);}
for(const [platform,extra] of targets){
  const target=path.join(output,`Voxora-${platform}-v${release}`);fs.mkdirSync(target,{recursive:true});
  for(const file of [...common,`UPDATE_${short.replace('.','_')}_RU.txt`,...extra])fs.cpSync(path.join(source,file),path.join(target,file),{recursive:true,errorOnExist:true,force:false});
  fs.mkdirSync(path.join(target,'data','sounds'),{recursive:true});
  fs.writeFileSync(path.join(target,'package.json'),JSON.stringify({name:'voxora-server',version,private:true,type:'module',scripts:{start:'node server.mjs','self-test':'node self-test.mjs'},engines:{node:'>=22'}})+'\n',{flag:'wx'});
  console.log(target);
}
