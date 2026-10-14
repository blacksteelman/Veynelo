// Tool: puts screenshots Diag-<prefix>-*.png side by side, 6 to a sheet (SHEET_DIR, SHEET_PREFIX, SHEET_OUT).
import {app,BrowserWindow} from 'electron';import fs from 'node:fs';import path from 'node:path';
const dir=process.env.SHEET_DIR,prefix=process.env.SHEET_PREFIX,out=process.env.SHEET_OUT;
app.on('window-all-closed',()=>{});app.whenReady().then(async()=>{const files=fs.readdirSync(dir).filter(f=>f.startsWith('Diag-'+prefix+'-')).sort();let n=0;
for(let i=0;i<files.length;i+=6){const part=files.slice(i,i+6);const html='<body style="margin:0;background:#888;display:grid;grid-template-columns:640px 640px;gap:4px">'+part.map(f=>`<div style="position:relative"><img src="file:///${path.join(dir,f).split(path.sep).join('/')}" style="width:640px;height:400px;display:block"><b style="position:absolute;left:4px;top:4px;background:#f0f;color:#fff;font:14px sans-serif;padding:2px 6px">${f.replace('Diag-'+prefix+'-','').replace('.png','')}</b></div>`).join('')+'</body>';
const w=new BrowserWindow({show:false,width:1284,height:1208,webPreferences:{offscreen:true}});const page=path.join(out,'sheet.html');fs.writeFileSync(page,html);await w.loadFile(page).catch(()=>{});await new Promise(r=>setTimeout(r,600));const img=await w.webContents.capturePage();fs.writeFileSync(path.join(out,`sheet-${prefix}-${++n}.png`),img.toPNG());w.destroy();}
console.log('sheets',n);app.exit(0);});
