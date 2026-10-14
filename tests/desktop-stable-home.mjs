import {app, BrowserWindow} from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'veynelo-stable-home-')));
process.env.VOXORA_DESKTOP_SMOKE = '1';
process.env.VOXORA_DESKTOP_TEST_DRIVER = '1';
let win, code = 1;
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => { try {
  await import('../desktop/main.mjs');
  for (let i = 0; i < 150; i++) {
    win = BrowserWindow.getAllWindows()[0];
    if (win && !win.webContents.isLoading() && await win.webContents.executeJavaScript('Boolean(document.querySelector(".h15-shell"))')) break;
    await wait(100);
  }
  assert.ok(win && !win.webContents.isLoading(), 'application started');
  win.setContentSize(1280,800); win.setOpacity(0); win.setSkipTaskbar(true); win.showInactive();
  const result = await win.webContents.executeJavaScript(`(async () => {
    const {createHome15} = await import('/home15.js');
    const escape = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const rooms = [{id:'a',title:'Комната А',participants:2,maxParticipants:12,people:[]},{id:'b',title:'Комната Б',participants:1,maxParticipants:12,people:[]}];
    const host = document.createElement('div'); document.body.append(host);
    let clicks = 0;
    const home = createHome15({state:{name:'Тест'},esc:escape,icon:()=>'',markSvg:()=>'',wordmarkSvg:()=>'',rooms:()=>rooms,people:()=>[],events:()=>[],notices:()=>[],actions:{enterRoom:()=>clicks++}});
    const shell = home.mount(host), root = home.el(), shadow = shell.shadowRoot;
    const button = root.querySelector('.h15-rooms [data-h15-room="a"]');
    button.focus();
    rooms[0].participants = 3; home.paint();
    const focus = shadow.activeElement === button, identity = root.querySelector('.h15-rooms [data-h15-room="a"]') === button;
    rooms[1].participants = 4; home.paint();
    const reordered = root.querySelector('.h15-rooms [data-h15-room="a"]') === button && shadow.activeElement === button;
    button.click();
    const updated = root.querySelector('.h15-rooms [data-h15-room="b"]') === root.querySelector('.h15-rooms button');
    const {patchMarkup} = await import('/stable-markup.js').catch(()=>({patchMarkup:null}));
    let image = false, draft = false, removed = false, dock = false;
    if (patchMarkup) {
      const box = document.createElement('div'); root.append(box);
      patchMarkup(box,'<button data-h15="profile"><span data-pic="same"></span></button><input id="draft" value="initial"><button data-h15="gone">Gone</button>');
      const span = box.querySelector('[data-pic]'), img = document.createElement('img'); span.append(img);
      box.querySelector('input').value = 'unfinished message';
      patchMarkup(box,'<button data-h15="profile"><span data-pic="same"></span><b>New status</b></button><input id="draft" value="initial">');
      image = box.querySelector('img') === img;
      draft = box.querySelector('input').value === 'unfinished message';
      removed = !box.querySelector('[data-h15="gone"]');
      patchMarkup(box,'<button data-r15="mute" aria-pressed="false">Микрофон</button><button data-r15="leave">Выйти</button>');
      const mic = box.querySelector('[data-r15="mute"]'); mic.focus();
      patchMarkup(box,'<button data-r15="mute" aria-pressed="true">Микрофон выключен</button><button data-r15="leave">Выйти</button>');
      dock = box.querySelector('[data-r15="mute"]') === mic && shadow.activeElement === mic && mic.getAttribute('aria-pressed') === 'true';
    }
    host.remove(); return {focus,identity,reordered,updated,clicks,image,draft,removed,dock};
  })()`, true);
  assert.equal(result.focus, true, 'room updates keep keyboard focus');
  assert.equal(result.identity, true, 'room update keeps the pressed button');
  assert.equal(result.reordered, true, 'sorting keeps room identity');
  assert.equal(result.updated, true, 'updated room order is rendered');
  assert.equal(result.clicks, 1, 'retained button still enters once');
  assert.equal(result.image, true, 'hydrated avatar image is retained');
  assert.equal(result.draft, true, 'typed draft is retained');
  assert.equal(result.removed, true, 'obsolete action is removed');
  assert.equal(result.dock, true, 'call button preserves focus while state updates');
  const animated=await win.webContents.executeJavaScript(`(async()=>{const {picKey,hydratePics}=await import('/home15.js');const {adoptV15}=await import('/owner15.js');const src='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';const host=document.createElement('div'),shadow=host.attachShadow({mode:'open'});adoptV15(shadow,host);shadow.innerHTML='<div class="h15"><button><span data-pic="'+picKey(src)+'"></span></button></div>';document.body.append(host);hydratePics(shadow);for(let i=0;i<50&&!shadow.querySelector('canvas.avatar-still');i++)await new Promise(r=>setTimeout(r,20));const image=shadow.querySelector('img'),frozen=Boolean(shadow.querySelector('canvas.avatar-still'));hydratePics(shadow);const retained=shadow.querySelector('img')===image;host.remove();return {frozen,retained};})()`,true);
  assert.ok(animated.frozen,'animated avatar freezes inside a newly mounted shadow root');
  assert.ok(animated.retained,'hydration preserves image after adding the still canvas');
  await win.webContents.executeJavaScript('document.querySelectorAll(".modal-bg").forEach(m=>m.remove())');
  await wait(400);
  fs.writeFileSync(path.join(process.env.VOXORA_QA_OUT || os.tmpdir(), 'stable-home-current.png'), (await win.webContents.capturePage()).toPNG());
  console.log('PASS: live home updates preserve focus, room buttons, avatars and drafts; sorting and actions still work');
  code = 0;
} catch (error) { console.error('FAIL', error); }
finally { app.emit('before-quit'); app.exit(code); } })();
