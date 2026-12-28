const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('orbit', {
  isDesktop: true,
  platform: process.platform,
  projects: {
    list: () => ipcRenderer.invoke('projects:list'),
    get: (id) => ipcRenderer.invoke('projects:get', id),
    save: (p) => ipcRenderer.invoke('projects:save', p),
    remove: (id) => ipcRenderer.invoke('projects:remove', id),
    last: () => ipcRenderer.invoke('projects:last'),
  },
  exportProject: (p, name) => ipcRenderer.invoke('app:export', p, name),
  importProject: () => ipcRenderer.invoke('app:import'),
  info: () => ipcRenderer.invoke('app:info'),
  db: {
    info: () => ipcRenderer.invoke('db:info'),
    backup: () => ipcRenderer.invoke('db:backup'),
    restore: () => ipcRenderer.invoke('db:restore'),
  },
  onAbout: (cb) => ipcRenderer.on('show-about', cb),
});
