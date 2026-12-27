'use strict';
// Puente mínimo entre las páginas locales del overlay (barra y ajustes) y el programa principal.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('sch', {
  get: () => ipcRenderer.invoke('sch:get'),
  set: patch => ipcRenderer.invoke('sch:set', patch),
  action: (name, arg) => ipcRenderer.send('sch:action', name, arg),
  etaTest: () => ipcRenderer.invoke('sch:etatest'),
  barSize: (w, h) => ipcRenderer.send('sch:barsize', w, h),
  onSettings: cb => ipcRenderer.on('sch:settings', (_e, s, info) => cb(s, info)),
  onState: cb => ipcRenderer.on('sch:state', (_e, st) => cb(st))
});
