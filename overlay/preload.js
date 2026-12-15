'use strict';
// Barra superior del overlay (arrastrar, volver, inicio, recargar, zoom, opacidad, clic a través, ocultar)
// y avisos breves. Se inyecta en la web; no cambia nada de lo que hay en el servidor.
const { ipcRenderer } = require('electron');
const send = a => ipcRenderer.send('ov', a);

function build() {
  if (document.getElementById('sc-ov-bar')) return;
  const st = document.createElement('style');
  st.textContent =
    '#sc-ov-bar{position:fixed;top:0;left:0;right:0;height:34px;z-index:2147483647;display:flex;align-items:center;gap:4px;padding:0 8px;' +
    'background:rgba(6,11,17,.97);border-bottom:1px solid #3fd6e8;-webkit-app-region:drag;font:600 12px system-ui,sans-serif;color:#3fd6e8;user-select:none}' +
    '#sc-ov-bar .t{letter-spacing:.14em;margin-right:6px}#sc-ov-bar .sp{flex:1}' +
    '#sc-ov-bar button{-webkit-app-region:no-drag;height:24px;min-width:28px;padding:0 6px;background:transparent;border:1px solid #1d5b69;border-radius:5px;color:#9fe9f3;font:600 12px system-ui,sans-serif;cursor:pointer}' +
    '#sc-ov-bar button:hover{background:rgba(63,214,232,.18);color:#fff}' +
    'body{padding-top:34px!important}' +
    '#sc-ov-toast{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483647;max-width:90%;padding:10px 14px;background:#0b141c;border:1px solid #3fd6e8;border-radius:8px;color:#d6e4ee;font:13px system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.6)}';
  const bar = document.createElement('div');
  bar.id = 'sc-ov-bar';
  bar.innerHTML =
    '<span class="t">SC HUB</span>' +
    '<button data-a="back" title="Atrás">←</button><button data-a="home" title="Inicio">⌂</button><button data-a="reload" title="Recargar">⟳</button>' +
    '<span class="sp"></span>' +
    '<button data-a="zm" title="Texto más pequeño">A−</button><button data-a="zp" title="Texto más grande">A+</button>' +
    '<button data-a="om" title="Más transparente">◐−</button><button data-a="op" title="Menos transparente">◐+</button>' +
    '<button data-a="ct" title="Clic a través: el ratón atraviesa la ventana (se desactiva con el atajo de teclado)">⇄</button>' +
    '<button data-a="hide" title="Ocultar (también con el atajo de teclado)">✕</button>';
  bar.addEventListener('click', ev => { const b = ev.target.closest('button[data-a]'); if (b) send(b.dataset.a); });
  document.head.appendChild(st);
  document.body.appendChild(bar);
}

let toastTimer = null;
function toast(msg) {
  let el = document.getElementById('sc-ov-toast');
  if (!el) { el = document.createElement('div'); el.id = 'sc-ov-toast'; document.body.appendChild(el); }
  el.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), 3500);
}

window.addEventListener('DOMContentLoaded', build);
ipcRenderer.on('toast', (_e, msg) => toast(String(msg)));
