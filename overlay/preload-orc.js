'use strict';
// Puente de la ventana oculta que reconoce texto (ocr.html) con el programa principal.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('ocrBridge', {
  onFrame: cb => ipcRenderer.on('ocr:frame', (_e, f) => cb(f)),
  result: r => ipcRenderer.send('ocr:result', r),
  ready: () => ipcRenderer.send('ocr:ready'),
  fail: msg => ipcRenderer.send('ocr:fail', String(msg))
});
