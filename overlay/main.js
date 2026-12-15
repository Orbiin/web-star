'use strict';
// SC HUB Overlay: una ventana aparte, sin marco y siempre encima, que carga la web.
// NO toca el proceso del juego (no inyecta nada, no lee su memoria): es una ventana normal de Windows.
// Solo se ve sobre el juego si este va en "Borderless windowed" (ventana sin bordes), no en pantalla completa exclusiva.
const { app, BrowserWindow, Tray, Menu, globalShortcut, screen, shell, ipcMain, nativeImage, session } = require('electron');
const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  url: 'https://orbiin.github.io/web-star/',   // cambia esto en settings.json si tu web tiene otra dirección
  width: 520, height: 820, x: null, y: null,
  opacity: 0.95, zoom: 1.0, clickThrough: false, startVisible: true, openAtLogin: false,
  hotkeys: {
    toggle: 'Control+Alt+H', clickThrough: 'Control+Alt+J', opacityUp: 'Control+Alt+Up',
    opacityDown: 'Control+Alt+Down', home: 'Control+Alt+Home', reload: 'Control+Alt+R'
  }
};
const ICON = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAA5klEQVR4nN2XMRKEIAxF1dlDeAXtLaz27FYW9noFb6FVdmIASYCgbDoV+I8fNaSqHo7a9eC77kdKoalvrVrGzdTCPpDLBRafhy6p8LhsVogmhzhdE2s1dwM1IS4AQKQpTiFA03Agd0QD4JcrOwCIx0CUmwK661AXynTAtdsQF8QAPhEpRFkp4O5O4gIbQGotd/xHtCoJXDtUP0O6+Dx0RuGy3eNAiRzgVEsYkywF47IFlWkMcjffm4LYM4Jvfln/gf8FgGNy7OmGE6ABmoYDmhC2tX8AuFnQgHA1Ju9qzTRBXM3p43ECUuFqO1j31L8AAAAASUVORK5CYII=';
const PAGES = [['Inicio', ''], ['Comercio', 'comercio.html'], ['Naves', 'naves.html'], ['Blueprints', 'blueprints.html'],
               ['Misiones', 'misiones.html'], ['Minería', 'mineria.html'], ['Eventos', 'eventos.html']];

let S, win = null, tray = null, saveTimer = null, retryTimer = null, quitting = false;
const clamp = (v, a, b) => Math.min(b, Math.max(a, Number(v) || a));
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');

function loadSettings() {
  let u = {};
  try { u = JSON.parse(fs.readFileSync(settingsFile(), 'utf8')); } catch (e) {}
  const s = Object.assign({}, DEFAULTS, u, { hotkeys: Object.assign({}, DEFAULTS.hotkeys, u.hotkeys || {}) });
  s.opacity = clamp(s.opacity, 0.3, 1); s.zoom = clamp(s.zoom, 0.5, 2);
  if (!/^https:\/\//.test(String(s.url))) s.url = DEFAULTS.url;
  if (!s.url.endsWith('/')) s.url += '/';
  return s;
}
function saveSettings() {
  try { fs.mkdirSync(path.dirname(settingsFile()), { recursive: true }); fs.writeFileSync(settingsFile(), JSON.stringify(S, null, 2)); } catch (e) {}
}
function remember() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (win && !win.isDestroyed() && !win.isMaximized()) { const b = win.getBounds(); S.x = b.x; S.y = b.y; S.width = b.width; S.height = b.height; }
    saveSettings();
  }, 400);
}
const toast = msg => { try { win && win.webContents.send('toast', msg); } catch (e) {} };

function applyOpacity() { if (win) win.setOpacity(S.opacity); }
function applyZoom() { if (win) win.webContents.setZoomFactor(S.zoom); }
function applyClick() { if (win) win.setIgnoreMouseEvents(!!S.clickThrough, { forward: true }); }
function setOpacity(v) { S.opacity = Math.round(clamp(v, 0.3, 1) * 100) / 100; applyOpacity(); remember(); refreshMenu(); toast('Opacidad ' + Math.round(S.opacity * 100) + ' %'); }
function setZoom(v) { S.zoom = Math.round(clamp(v, 0.5, 2) * 100) / 100; applyZoom(); remember(); refreshMenu(); toast('Zoom ' + Math.round(S.zoom * 100) + ' %'); }
function setClick(on) {
  S.clickThrough = !!on; applyClick(); remember(); refreshMenu();
  toast(on ? 'Clic a través ACTIVADO: el ratón atraviesa la ventana (' + S.hotkeys.clickThrough + ' para desactivarlo)' : 'Clic a través desactivado');
}
function showWin() { if (!win) return; win.setAlwaysOnTop(true, 'screen-saver'); win.showInactive(); refreshMenu(); }
function hideWin() { if (win) win.hide(); refreshMenu(); }
function toggleWin() { if (win && win.isVisible()) hideWin(); else showWin(); }
function go(page) { if (win) win.loadURL(new URL(page || '', S.url).toString()); }

function createWindow() {
  const wa = screen.getPrimaryDisplay().workArea;
  const w = Math.min(S.width, wa.width), h = Math.min(S.height, wa.height);
  const x = S.x != null ? S.x : wa.x + wa.width - w - 20, y = S.y != null ? S.y : wa.y + 20;
  win = new BrowserWindow({
    x, y, width: w, height: h, minWidth: 360, minHeight: 300, frame: false, show: false, skipTaskbar: true,
    alwaysOnTop: true, resizable: true, hasShadow: false, backgroundColor: '#060b11',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false }
  });
  const origin = new URL(S.url).origin;
  const web = win.webContents;
  web.on('will-navigate', (e, url) => { if (new URL(url).origin !== origin) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  web.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  web.on('did-finish-load', applyZoom);
  web.on('did-fail-load', (e, code, desc, url, isMain) => {
    if (!isMain || code === -3) return;
    const html = '<body style="background:#060b11;color:#d6e4ee;font:15px system-ui;padding:28px"><h2 style="color:#3fd6e8">SC HUB</h2><p>No se pudo cargar la web (' + desc + ').</p><p>Comprueba tu conexión. Se reintentará sola en unos segundos, o pulsa ' + S.hotkeys.reload + '.</p></body>';
    win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    clearTimeout(retryTimer); retryTimer = setTimeout(() => win && win.loadURL(S.url), 15000);
  });
  win.on('move', remember); win.on('resize', remember);
  win.on('close', e => { if (!quitting) { e.preventDefault(); hideWin(); } });
  applyOpacity(); applyClick();
  win.loadURL(S.url);
  if (S.startVisible) win.once('ready-to-show', showWin);
}

function buildMenu() {
  const vis = !!(win && win.isVisible());
  const opac = [100, 90, 80, 70, 60, 50].map(p => ({ label: p + ' %', type: 'radio', checked: Math.round(S.opacity * 100) === p, click: () => setOpacity(p / 100) }));
  const zoom = [80, 90, 100, 110, 125, 150].map(p => ({ label: p + ' %', type: 'radio', checked: Math.round(S.zoom * 100) === p, click: () => setZoom(p / 100) }));
  return Menu.buildFromTemplate([
    { label: (vis ? 'Ocultar' : 'Mostrar') + '  (' + S.hotkeys.toggle + ')', click: toggleWin },
    { label: 'Clic a través  (' + S.hotkeys.clickThrough + ')', type: 'checkbox', checked: !!S.clickThrough, click: m => setClick(m.checked) },
    { label: 'Opacidad', submenu: opac }, { label: 'Zoom', submenu: zoom },
    { label: 'Ir a', submenu: PAGES.map(([n, p]) => ({ label: n, click: () => { go(p); showWin(); } })) },
    { label: 'Recargar  (' + S.hotkeys.reload + ')', click: () => win && win.webContents.reload() },
    { type: 'separator' },
    { label: 'Iniciar con Windows', type: 'checkbox', checked: !!S.openAtLogin, click: m => { S.openAtLogin = m.checked; app.setLoginItemSettings({ openAtLogin: m.checked }); saveSettings(); } },
    { label: 'Abrir archivo de ajustes', click: () => { saveSettings(); shell.showItemInFolder(settingsFile()); } },
    { type: 'separator' },
    { label: 'Salir', click: () => { quitting = true; app.quit(); } }
  ]);
}
function refreshMenu() { if (tray) tray.setContextMenu(buildMenu()); }
function createTray() {
  tray = new Tray(nativeImage.createFromDataURL(ICON));
  tray.setToolTip('SC HUB Overlay  (' + S.hotkeys.toggle + ')');
  tray.on('click', toggleWin);
  refreshMenu();
}
function registerHotkeys() {
  const h = S.hotkeys, map = [
    [h.toggle, toggleWin], [h.clickThrough, () => setClick(!S.clickThrough)],
    [h.opacityUp, () => setOpacity(S.opacity + 0.05)], [h.opacityDown, () => setOpacity(S.opacity - 0.05)],
    [h.home, () => { go(''); showWin(); }], [h.reload, () => win && win.webContents.reload()]
  ];
  const failed = [];
  map.forEach(([acc, fn]) => { let ok = false; try { ok = globalShortcut.register(acc, fn); } catch (e) {} if (!ok) failed.push(acc); });
  if (failed.length) setTimeout(() => toast('No se pudieron registrar estos atajos (¿los usa otro programa?): ' + failed.join(', ') + '. Cámbialos en settings.json'), 2500);
}

ipcMain.on('ov', (e, a) => {
  if (!win || e.sender !== win.webContents) return;
  ({ hide: hideWin, back: () => win.webContents.canGoBack() && win.webContents.goBack(), home: () => go(''), reload: () => win.webContents.reload(),
     ct: () => setClick(true), om: () => setOpacity(S.opacity - 0.05), op: () => setOpacity(S.opacity + 0.05),
     zm: () => setZoom(S.zoom - 0.1), zp: () => setZoom(S.zoom + 0.1) }[a] || (() => {}))();
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', showWin);
  app.on('window-all-closed', () => {});
  app.on('will-quit', () => globalShortcut.unregisterAll());
  app.whenReady().then(() => {
    S = loadSettings();
    session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(['fileSystem', 'clipboard-sanitized-write'].includes(perm)));
    createWindow(); createTray(); registerHotkeys();
    app.setLoginItemSettings({ openAtLogin: !!S.openAtLogin });
  });
}
