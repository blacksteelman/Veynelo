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
// The stylesheet order is generated into index.html by tools/shell.mjs.
// The parser can begin fetching styles before the module graph executes.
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
  // A plain HTTP page on a public IP cannot resume the microphone.
  // Keep that session intact while switching to the secure origin.
  busy:()=>Boolean(document.querySelector('.room-shell')||
    ((window.isSecureContext||window.voxoraDesktop?.desktop)&&readSession()))
});
if(outcome==='switching') {
  const status=document.getElementById('vnBootState');
  if(status)status.textContent='Подключение к veynelo.ru…';
} else {
  if (outcome==='failed' || outcome==='unavailable' || outcome==='deferred')
    document.documentElement.dataset.addressPending=outcome;
  try {
    // The parser encounters the recovery panel before the app sheets.
    // Keep the themed retry path available on a partially copied release.
    // WebView can expose a non-null but unreadable CSSStyleSheet after
    // a network or integrity error. All required sheets are same-origin.
    const required=document.querySelectorAll('link[data-vn-required]');
    if(!required.length||[...required].some(node=>{
      if(node.hasAttribute('data-vn-failed'))return true;
      try{return !node.sheet?.cssRules.length;}catch{return true;}
    }))throw new Error('Incomplete VEYNELO stylesheets');
    await import(versioned('/app.js'));
  } catch(error) {
    window.dispatchEvent(new Event('vn-launch-error'));
    throw error;
  }
}
