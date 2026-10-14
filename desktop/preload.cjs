const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('voxoraDesktop', Object.freeze({
  smoke: process.argv.includes('--voxora-smoke'),   // tests: no start sound
  platform: process.platform,
  desktop: true,
  setScreenFullscreen: enabled => ipcRenderer.invoke('voxora:screen-fullscreen',enabled===true),
  onScreenFullscreen: callback => {
    const listener=(_event,value)=>callback(value===true);
    ipcRenderer.on('voxora:screen-fullscreen-state',listener);
    return ()=>ipcRenderer.removeListener('voxora:screen-fullscreen-state',listener);
  },
  getConnection: () => ipcRenderer.invoke('voxora:get-connection'),
  usage: () => ipcRenderer.invoke('voxora:usage'),
  reopenAfterCrash: () => ipcRenderer.invoke('voxora:crash-reopen'),
  setZoom: value => ipcRenderer.invoke('voxora:set-zoom', Number(value) || 1),
  setOverlay: value => ipcRenderer.invoke('voxora:overlay', value || {}),
  setFrame: value => ipcRenderer.invoke('voxora:frame', value || {}),
  ownFrame: process.platform === 'win32',
  getUpdateState: () => ipcRenderer.invoke('voxora:update-state'),
  checkUpdate: () => ipcRenderer.invoke('voxora:update-check'),
  installUpdate: () => ipcRenderer.invoke('voxora:update-install'),
  getUpdateGate: () => ipcRenderer.invoke('voxora:update-gate'),
  getUpdateNote: () => ipcRenderer.invoke('voxora:update-note'),
  onUpdateGate: callback => { if (typeof callback !== 'function') return () => {}; const listener = (_event, view) => callback(view); ipcRenderer.on('voxora:update-gate', listener); return () => ipcRenderer.removeListener('voxora:update-gate', listener); },
  onUpdateState: callback => {
    if(typeof callback!=='function')return ()=>{};
    const listener=(_event,state)=>callback(state);
    ipcRenderer.on('voxora:update-state',listener);
    return ()=>ipcRenderer.removeListener('voxora:update-state',listener);
  },
  getSettings: () => ipcRenderer.invoke('voxora:get-desktop-settings'),
  getScreenSources: () => ipcRenderer.invoke('voxora:screen-sources'),
  getMediaCapabilities: () => ipcRenderer.invoke('voxora:media-capabilities'),
  getAutomaticActivity: () => ipcRenderer.invoke('voxora:automatic-activity'),
  checkActivity: () => ipcRenderer.invoke('voxora:check-activity'),
  addGameRule: title => ipcRenderer.invoke('voxora:add-game-rule',String(title||'')),
  removeGameRule: exe => ipcRenderer.invoke('voxora:remove-game-rule',String(exe||'')),
  updateGameOverride: (key,value) => ipcRenderer.invoke('voxora:update-game-override',String(key||''),value),
  setAutomaticActivity: enabled => ipcRenderer.invoke('voxora:automatic-activity',enabled===true),
  startApplicationAudio: () => ipcRenderer.invoke('voxora:start-application-audio'),
  stopApplicationAudio: id => ipcRenderer.invoke('voxora:stop-application-audio',String(id)),
  ackApplicationAudio: id => ipcRenderer.send('voxora:ack-application-audio',String(id)),
  onApplicationAudio: callback => {
    if(typeof callback!=='function')return ()=>{};
    const listener=(_event,packet)=>callback(packet);
    ipcRenderer.on('voxora:application-audio',listener);
    return ()=>ipcRenderer.removeListener('voxora:application-audio',listener);
  },
  selectScreenSource: (id, audio=false) => ipcRenderer.invoke('voxora:select-screen-source', String(id || ''), audio===true),
  setSettings: patch => ipcRenderer.invoke('voxora:set-desktop-settings', {
    closeToTray: patch?.closeToTray !== false,
    notifications: patch?.notifications !== false,
    startAtLogin: patch?.startAtLogin === true
  }),
  setRoomState: value => ipcRenderer.invoke('voxora:set-room-state', value || {}),
  setUnreadCount: value => ipcRenderer.invoke('voxora:set-unread', Number(value) || 0),
  notify: value => ipcRenderer.invoke('voxora:notify', value || {}),
  setUnread: value => ipcRenderer.invoke('voxora:unread', value || {}),
  connectToServer: value => ipcRenderer.invoke('voxora:connect-server', String(value || '')),
  useLocalServer: () => ipcRenderer.invoke('voxora:use-local-server'),
  retryServer: () => ipcRenderer.invoke('voxora:retry-server'),
  getServers: () => ipcRenderer.invoke('voxora:servers'),
  renameServer: (url, name) => ipcRenderer.invoke('voxora:server-rename', { url, name }),
  removeServer: url => ipcRenderer.invoke('voxora:server-remove', { url }),
  idleSeconds: () => ipcRenderer.invoke('voxora:idle-seconds'),
  onTrayAction: callback => {
    if (typeof callback !== 'function') return;
    ipcRenderer.on('voxora:tray-action', (_event, action) => callback(String(action || '')));
  }
}));
