const { contextBridge, ipcRenderer } = require('electron');

// Minimal, explicit surface exposed to the renderer.
contextBridge.exposeInMainWorld('faceAssure', {
  createSession: (options) => ipcRenderer.invoke('session:create', options),
});
