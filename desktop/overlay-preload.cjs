const { contextBridge, ipcRenderer } = require('electron');
// Only one-way data into the overlay page: who is in the call and who is talking.
contextBridge.exposeInMainWorld('voxoraOverlay', Object.freeze({
  onState: callback => { if (typeof callback === 'function') ipcRenderer.on('overlay-state', (_event, state) => callback(state)); }
}));
