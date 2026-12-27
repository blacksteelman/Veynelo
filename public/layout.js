import {upgradeAtStartup} from './next/address.js';
import {readSession} from './room-session.js?v=17.0.41';
window.veyneloClient17 = true;
const version = '17.0.41';
const versioned = path => path + '?v=' + version;
// One entry point even on devices with the old layout preference.
// Keep the previous preference intact for older clients on rollback.
let peopleOpen = false;
try { peopleOpen = localStorage.getItem('voxora-people-open') === '1'; } catch {}
document.documentElement.classList.toggle('vx-presence-collapsed', !peopleOpen);
const sheets = ['base','ui','glass','motion','themes','features','system'];
for (const name of sheets) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = versioned('/' + name + '.css');
  document.head.append(link);
}

const soundStyles = document.createElement('link');
soundStyles.rel = 'stylesheet';
soundStyles.href = versioned('/sound-draft.css');
document.head.append(soundStyles);
const workbench = document.createElement('link');
workbench.rel = 'stylesheet';
workbench.href = versioned('/workspace-ui.css');
document.head.append(workbench);
const supportStyle = document.createElement('link');
supportStyle.rel = 'stylesheet';
supportStyle.href = versioned('/support-report.css');
document.head.append(supportStyle);
const designSystem = document.createElement('link');
designSystem.rel = 'stylesheet';
designSystem.href = versioned('/veynelo-ds.css');
document.head.append(designSystem);

for(const sheet of ['system','home','studio','room','field','people','chat','video','movement','surfaces','preferences','identity','personal']) {
  const link=document.createElement('link');
  link.rel='stylesheet';
  link.href='/next/'+sheet+'.css';
  document.head.append(link);
}

// The native bridge adds server and legacy-profile controls to Settings.
if (window.veyneloNative?.chooseServer) {
  const observer = new MutationObserver(() => {
    const panel = document.querySelector('.settings-modal-v55');
    if (!panel || panel.querySelector('[data-choose-server]')) return;
    const app = panel.querySelector('.app-settings') || panel.querySelector('.settings-tabs');
    if (!app) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.chooseServer = '';
    button.textContent = 'Сменить сервер';
    button.onclick = window.veyneloNative.chooseServer;
    button.className = 'secondary-button';
    app.append(button);
    const desktop = window.voxoraDesktop;
    desktop?.getProfileState?.().then(profile => {
      if (!profile?.available || !panel.isConnected) return;
      const restore = document.createElement('button');
      restore.type = 'button';
      restore.textContent = profile.legacy ? 'Вернуться к профилю версии 17' : 'Восстановить профиль из Electron';
      restore.onclick = () => {
        if (document.querySelector('.room-shell')) return alert('Сначала выйди из комнаты.');
        if (confirm('Перезапустить VEYNELO и переключить профиль?')) {
          desktop.switchProfile().catch(error => alert(error.message));
        }
      };
      restore.className = 'secondary-button';
      app.append(restore);
    }).catch(() => {});
  });
  observer.observe(document.body, {subtree: true, childList: true});
}
// Resolve a saved official address before opening an SSE channel, starting
// the update watch or requesting the microphone. A resumable call goes first.
const outcome=await upgradeAtStartup({
  page:location,desktop:window.voxoraDesktop,
  busy:()=>Boolean(document.querySelector('.room-shell')||readSession())
});
if(outcome==='switching') {
  const splash=document.querySelector('.vx-boot');
  if(splash) {
    const note=document.createElement('p');
    note.textContent='Подключение к veynelo.ru…';
    splash.append(note);
  }
} else {
  if (outcome==='failed' || outcome==='unavailable' || outcome==='deferred')
    document.documentElement.dataset.addressPending=outcome;
  await import(versioned('/app.js'));
}
