'use strict';
// SC HUB Overlay v2: una BARRA siempre visible (configurable) + un PANEL con la web que se abre desde ella.
// Todo son ventanas normales de Windows: NO se inyecta nada en el juego ni se lee su memoria.
// Solo se ven sobre el juego si este va en "Borderless windowed" (ventana sin bordes).
const { app, BrowserWindow, Tray, Menu, globalShortcut, screen, shell, ipcMain, nativeImage, session, desktopCapturer } = require('electron');
const fs = require('fs');
const path = require('path');
const { parseDistance, fmtDistance, EtaTracker } = require('./eta.js');

const SECTIONS = {
  inicio: ['Inicio', ''], comercio: ['Comercio', 'comercio.html'], naves: ['Naves', 'naves.html'], blueprints: ['Blueprints', 'blueprints.html'],
  misiones: ['Misiones', 'misiones.html'], mineria: ['Minería', 'mineria.html'], firma: ['Firma', 'mineria.html?tab=firma'], eventos: ['Eventos', 'eventos.html']
};
const ORDER = Object.keys(SECTIONS);
const EDGES = ['top', 'bottom', 'left', 'right', 'free'];
const DEFAULTS = {
  url: 'https://orbiin.github.io/web-star/',
  openAtLogin: false,
  bar: { itemsVersion: 2, visible: true, edge: 'top', align: 'center', orient: 'h', size: 'normal', labels: true, opacity: 0.94, accent: '#3fd6e8', fade: false, x: null, y: null, items: ORDER.slice() },
  eta: { enabled: false, intervalMs: 1500, region: { x: 0.44, y: 0.50, w: 0.12, h: 0.14 } },
  sampler: { intervalMs: 2000, maxFrames: 90, area: 'center' },
  panel: { width: 520, height: 820, dock: 'right', x: null, y: null, opacity: 0.95, zoom: 1, clickThrough: false, focusOnOpen: true },
  hotkeys: {
    bar: 'Control+Alt+H', settings: 'Control+Alt+S', interact: 'Control+Alt+Space', sample: 'Control+Alt+P', eta: 'Control+Alt+E', clickThrough: 'Control+Alt+J', opacityUp: 'Control+Alt+Up', opacityDown: 'Control+Alt+Down', reload: 'Control+Alt+R',
    inicio: 'Control+Alt+1', comercio: 'Control+Alt+2', naves: 'Control+Alt+3', blueprints: 'Control+Alt+4', misiones: 'Control+Alt+5', mineria: 'Control+Alt+6', eventos: 'Control+Alt+7', firma: 'Control+Alt+8'
  }
};
const ICON = 'data:image/png;base64,data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAA5klEQVR4nN2XMRKEIAxF1dlDeAXtLaz27FYW9noFb6FVdmIASYCgbDoV+I8fNaSqHo7a9eC77kdKoalvrVrGzdTCPpDLBRafhy6p8LhsVogmhzhdE2s1dwM1IS4AQKQpTiFA03Agd0QD4JcrOwCIx0CUmwK661AXynTAtdsQF8QAPhEpRFkp4O5O4gIbQGotd/xHtCoJXDtUP0O6+Dx0RuGy3eNAiRzgVEsYkywF47IFlWkMcjffm4LYM4Jvfln/gf8FgGNy7OmGE6ABmoYDmhC2tX8AuFnQgHA1Ju9qzTRBXM3p43ECUuFqO1j31L8AAAAASUVORK5CYII=';

let S, bar = null, panel = null, settingsWin = null, tray = null, saveTimer = null, retryTimer = null;
let quitting = false, current = null, placing = false, lastFailed = [], sampling = null;
let ocr = null, ocrReady = false, ocrError = null, ocrTimer = null, etaLoop = null, etaUi = null, etaBusy = false, frameId = 0, etaState = { active: false };
const pendingOcr = new Map(), tracker = new EtaTracker();

const clamp = (v, a, b, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };
const num = v => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : null);
const isHex = s => /^#[0-9a-fA-F]{6}$/.test(String(s));
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
const alive = w => w && !w.isDestroyed();

function normalize(u) {
  const d = JSON.parse(JSON.stringify(DEFAULTS));
  u = u && typeof u === 'object' ? u : {};
  const B = Object.assign({}, d.bar, u.bar || {}), P = Object.assign({}, d.panel, u.panel || {}), H = Object.assign({}, d.hotkeys, u.hotkeys || {});
  const M = Object.assign({}, d.sampler, u.sampler || {});
  M.intervalMs = clamp(M.intervalMs, 1000, 30000, 2000); M.maxFrames = Math.round(clamp(M.maxFrames, 5, 300, 90)); if (!['center', 'full'].includes(M.area)) M.area = 'center';
  const E = Object.assign({}, d.eta, u.eta || {}); E.region = Object.assign({}, d.eta.region, (u.eta || {}).region || {});
  E.enabled = !!E.enabled; E.intervalMs = clamp(E.intervalMs, 500, 5000, 1500);
  E.region = { x: clamp(E.region.x, 0, 0.9, 0.44), y: clamp(E.region.y, 0, 0.9, 0.5), w: clamp(E.region.w, 0.04, 0.6, 0.12), h: clamp(E.region.h, 0.04, 0.6, 0.14) };
  const s = { url: typeof u.url === 'string' ? u.url : d.url, openAtLogin: !!u.openAtLogin, bar: B, panel: P, hotkeys: H, sampler: M, eta: E };
  if (!/^https:\/\//.test(s.url)) s.url = d.url;
  if (!s.url.endsWith('/')) s.url += '/';
  B.visible = !!B.visible; B.labels = !!B.labels; B.fade = !!B.fade;
  if (!EDGES.includes(B.edge)) B.edge = d.bar.edge;
  if (!['start', 'center', 'end'].includes(B.align)) B.align = 'center';
  if (!['h', 'v'].includes(B.orient)) B.orient = 'h';
  if (!['compact', 'normal', 'large'].includes(B.size)) B.size = 'normal';
  B.opacity = clamp(B.opacity, 0.3, 1, d.bar.opacity);
  if (!isHex(B.accent)) B.accent = d.bar.accent;
  B.items = (Array.isArray(B.items) ? B.items : d.bar.items).filter((x, i, a) => SECTIONS[x] && a.indexOf(x) === i);
  if ((Number((u.bar || {}).itemsVersion) || 1) < 2 && !B.items.includes('firma')) B.items.push('firma');   // botón nuevo: se añade una vez a las barras ya guardadas
  B.itemsVersion = 2;
  B.x = num(B.x); B.y = num(B.y);
  P.width = clamp(P.width, 360, 1400, 520); P.height = clamp(P.height, 300, 1600, 820);
  if (!['right', 'left', 'free'].includes(P.dock)) P.dock = 'right';
  P.opacity = clamp(P.opacity, 0.3, 1, 0.95); P.zoom = clamp(P.zoom, 0.5, 2, 1); P.clickThrough = !!P.clickThrough; P.focusOnOpen = !!P.focusOnOpen;
  P.x = num(P.x); P.y = num(P.y);
  Object.keys(H).forEach(k => { if (!(k in d.hotkeys)) delete H[k]; });
  Object.keys(d.hotkeys).forEach(k => { if (typeof H[k] !== 'string') H[k] = d.hotkeys[k]; });
  return s;
}
function merge(base, patch) {
  const out = JSON.parse(JSON.stringify(base));
  if (!patch || typeof patch !== 'object') return out;
  ['url', 'openAtLogin'].forEach(k => { if (k in patch) out[k] = patch[k]; });
  ['bar', 'panel', 'hotkeys', 'sampler'].forEach(k => { if (patch[k] && typeof patch[k] === 'object') Object.assign(out[k], patch[k]); });
  if (patch.eta && typeof patch.eta === 'object') { const rg = patch.eta.region; Object.assign(out.eta, patch.eta); out.eta.region = Object.assign({}, base.eta.region, rg || {}); }
  return out;
}
function loadSettings() { let u = {}; try { u = JSON.parse(fs.readFileSync(settingsFile(), 'utf8')); } catch (e) {} return normalize(u); }
function saveNow() { try { fs.mkdirSync(path.dirname(settingsFile()), { recursive: true }); fs.writeFileSync(settingsFile(), JSON.stringify(Object.assign({ version: 2 }, S), null, 2)); } catch (e) {} }
function save() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 400); }

const barVertical = () => S.bar.edge === 'left' || S.bar.edge === 'right' || (S.bar.edge === 'free' && S.bar.orient === 'v');
const area = () => screen.getPrimaryDisplay().workArea;
const state = () => ({ current, panel: alive(panel) && panel.isVisible(), vertical: barVertical(), sampling: !!sampling, frames: sampling ? sampling.n : 0, eta: etaState });
function sendSettings() {
  [bar, settingsWin].forEach(w => { if (alive(w)) { try { w.webContents.send('sch:settings', S, { failed: lastFailed }); } catch (e) {} } });
}
function sendState() { if (alive(bar)) { try { bar.webContents.send('sch:state', state()); } catch (e) {} } refreshMenu(); }
const toast = msg => { try { alive(panel) && panel.webContents.send('toast', msg); } catch (e) {} };

// ---------- barra ----------
function placeBar() {
  if (!alive(bar)) return;
  const wa = area(), [w, h] = bar.getSize(), B = S.bar, m = 10;
  const ax = (len, tot) => (B.align === 'start' ? m : B.align === 'end' ? tot - len - m : Math.round((tot - len) / 2));
  let x, y;
  if (B.edge === 'free' && B.x != null && B.y != null) { x = B.x; y = B.y; }
  else if (B.edge === 'top' || B.edge === 'bottom') { x = wa.x + ax(w, wa.width); y = B.edge === 'top' ? wa.y + m : wa.y + wa.height - h - m; }
  else { y = wa.y + ax(h, wa.height); x = B.edge === 'left' ? wa.x + m : wa.x + wa.width - w - m; }
  placing = true; bar.setPosition(Math.round(x), Math.round(y)); setTimeout(() => { placing = false; }, 250);
}
function createBar() {
  bar = new BrowserWindow({
    width: 420, height: 56, show: false, frame: false, transparent: true, resizable: false, skipTaskbar: true, alwaysOnTop: true,
    focusable: false, hasShadow: false, backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload-ui.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  bar.webContents.on('will-navigate', e => e.preventDefault());
  bar.loadFile(path.join(__dirname, 'bar.html'));
  bar.on('moved', () => {
    if (placing || !alive(bar)) return;
    const b = bar.getBounds(); S.bar.edge = 'free'; S.bar.x = b.x; S.bar.y = b.y; save(); sendSettings(); sendState();
  });
  bar.on('closed', () => { bar = null; });
}
function showBar() { if (!alive(bar)) return; placeBar(); bar.setAlwaysOnTop(true, 'screen-saver'); bar.showInactive(); S.bar.visible = true; save(); sendSettings(); refreshMenu(); }
function hideBar() { if (alive(bar)) bar.hide(); if (alive(panel)) panel.hide(); S.bar.visible = false; save(); sendSettings(); sendState(); }
function toggleBar() { if (alive(bar) && bar.isVisible()) hideBar(); else showBar(); }

// ---------- panel con la web ----------
function placePanel() {
  if (!alive(panel)) return;
  const wa = area(), P = S.panel, m = 10;
  let w = Math.min(P.width, wa.width - 2 * m), h = Math.min(P.height, wa.height - 2 * m), x, y;
  if (P.dock === 'free' && P.x != null && P.y != null) { x = P.x; y = P.y; }
  else {
    x = P.dock === 'left' ? wa.x + m : wa.x + wa.width - w - m; y = wa.y + m;
    if (alive(bar) && bar.isVisible()) {
      const bb = bar.getBounds();
      if (bb.x < x + w && bb.x + bb.width > x) {                    // la barra y el panel coinciden en horizontal
        if (S.bar.edge === 'top') { y = Math.max(y, bb.y + bb.height + 8); h = Math.min(h, wa.y + wa.height - m - y); }
        else if (S.bar.edge === 'bottom') h = Math.min(h, bb.y - 8 - y);
      }
    }
  }
  placing = true; panel.setBounds({ x: Math.round(x), y: Math.round(y), width: Math.round(w), height: Math.max(300, Math.round(h)) }); setTimeout(() => { placing = false; }, 250);
}
function applyPanel() {
  if (!alive(panel)) return;
  panel.setOpacity(S.panel.opacity); panel.webContents.setZoomFactor(S.panel.zoom); panel.setIgnoreMouseEvents(!!S.panel.clickThrough, { forward: true });
}
function createPanel() {
  panel = new BrowserWindow({
    width: S.panel.width, height: S.panel.height, minWidth: 360, minHeight: 300, frame: false, show: false, skipTaskbar: true,
    alwaysOnTop: true, resizable: true, hasShadow: false, backgroundColor: '#060b11',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false }
  });
  const web = panel.webContents, origin = new URL(S.url).origin;
  web.on('will-navigate', (e, url) => { if (new URL(url).origin !== origin) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  web.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  web.on('did-finish-load', () => alive(panel) && web.setZoomFactor(S.panel.zoom));
  web.on('did-fail-load', (e, code, desc, url, isMain) => {
    if (!isMain || code === -3) return;
    const html = '<body style="background:#060b11;color:#d6e4ee;font:15px system-ui;padding:28px"><h2 style="color:#3fd6e8">SC HUB</h2><p>No se pudo cargar la web (' + desc + ').</p><p>Comprueba tu conexión; se reintentará sola en unos segundos.</p></body>';
    panel.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    clearTimeout(retryTimer); retryTimer = setTimeout(() => alive(panel) && panel.loadURL(S.url), 15000);
  });
  const moved = () => { if (placing || !alive(panel) || panel.isMaximized()) return; const b = panel.getBounds(); S.panel.dock = 'free'; S.panel.x = b.x; S.panel.y = b.y; S.panel.width = b.width; S.panel.height = b.height; save(); sendSettings(); };
  panel.on('moved', moved); panel.on('resized', moved);
  panel.on('close', e => { if (!quitting) { e.preventDefault(); panel.hide(); sendState(); } });
  applyPanel();
  panel.loadURL(S.url);
}
// Al abrir una sección el panel toma el foco: el juego lo suelta y el ratón queda libre, sin tener que hacer Alt+Tab.
// Al ocultar el panel, Windows devuelve el foco al juego. Con "clic a través" activo no se toma el foco.
function grabFocus() { if (!alive(panel)) return; panel.show(); panel.focus(); if (panel.isFocused && !panel.isFocused() && panel.moveTop) { panel.moveTop(); panel.focus(); } }
function showPanel() {
  if (!alive(panel)) return;
  placePanel(); applyPanel(); panel.setAlwaysOnTop(true, 'screen-saver');
  if (S.panel.focusOnOpen && !S.panel.clickThrough) grabFocus(); else panel.showInactive();
  sendState();
}
// Atajo "interactuar": si el panel no tiene el foco se lo da (el ratón queda libre); si ya lo tiene, lo oculta y el foco vuelve al juego.
function interact() {
  if (!alive(panel)) return;
  if (!panel.isVisible()) { openSection(current || 'inicio'); if (!panel.isFocused || !panel.isFocused()) { S.panel.clickThrough = false; applyPanel(); grabFocus(); } return; }
  if (panel.isFocused && panel.isFocused()) { panel.hide(); sendState(); return; }
  if (S.panel.clickThrough) setClick(false);
  grabFocus();
}
function go(page) { if (alive(panel)) panel.loadURL(new URL(page || '', S.url).toString()); }
function openSection(id) {
  if (!SECTIONS[id] || !alive(panel)) return;
  if (panel.isVisible() && current === id) { panel.hide(); sendState(); return; }
  if (current !== id) go(SECTIONS[id][1]);
  current = id; showPanel();
}
function setPanelOpacity(v) { S.panel.opacity = Math.round(clamp(v, 0.3, 1, 0.95) * 100) / 100; applyPanel(); save(); sendSettings(); toast('Opacidad ' + Math.round(S.panel.opacity * 100) + ' %'); }
function setZoom(v) { S.panel.zoom = Math.round(clamp(v, 0.5, 2, 1) * 100) / 100; applyPanel(); save(); sendSettings(); toast('Zoom ' + Math.round(S.panel.zoom * 100) + ' %'); }
function setClick(on) {
  S.panel.clickThrough = !!on; applyPanel(); save(); sendSettings(); refreshMenu();
  toast(on ? 'Clic a través ACTIVADO: el ratón atraviesa el panel (' + S.hotkeys.clickThrough + ' para desactivarlo)' : 'Clic a través desactivado');
}

// ---------- grabador de muestras del HUD (para calibrar la lectura de pantalla) ----------
// Guarda en una carpeta tuya imágenes de la zona central de la pantalla cada pocos segundos. No sube nada a ningún sitio.
function samplesRoot() { return path.join(app.getPath('documents'), 'SC HUB muestras'); }
async function grabFrame() {
  const d = screen.getPrimaryDisplay();
  const size = { width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor) };
  const srcs = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size });
  const src = srcs.find(s => String(s.display_id) === String(d.id)) || srcs[0];
  return src && src.thumbnail && !src.thumbnail.isEmpty() ? src.thumbnail : null;
}
async function takeSample() {
  if (!sampling || sampling.busy) return;
  sampling.busy = true;
  try {
    const img = await grabFrame();
    if (!img || !sampling) return;
    const { width, height } = img.getSize();
    const r = S.sampler.area === 'full' ? { x: 0, y: 0, w: 1, h: 1 } : { x: 0.25, y: 0.05, w: 0.5, h: 0.65 };   // centro del HUD (pin de firma, etiqueta de distancia del salto, estado), sin el chat de la izquierda
    const crop = { x: Math.round(r.x * width), y: Math.round(r.y * height), width: Math.round(r.w * width), height: Math.round(r.h * height) };
    const png = (r.w === 1 && r.h === 1 ? img : img.crop(crop)).toPNG();
    sampling.n += 1;
    const name = String(sampling.n).padStart(4, '0') + '.png';
    fs.writeFileSync(path.join(sampling.dir, name), png);
    sampling.rows.push(name + ',' + (Date.now() - sampling.t0));
    sampling.screen = { width, height, scaleFactor: screen.getPrimaryDisplay().scaleFactor, crop };
    fs.writeFileSync(path.join(sampling.dir, 'tiempos.csv'), 'archivo,ms_desde_el_inicio\n' + sampling.rows.join('\n') + '\n');
    fs.writeFileSync(path.join(sampling.dir, 'info.json'), JSON.stringify({ intervaloMs: S.sampler.intervalMs, pantalla: sampling.screen, zona: S.sampler.area, fotogramas: sampling.n }, null, 2));
    sendState();
    if (sampling.n >= S.sampler.maxFrames) stopSampling();
  } catch (e) { toast('No se pudo capturar la pantalla: ' + (e && e.message)); stopSampling(); }
  finally { if (sampling) sampling.busy = false; }
}
function startSampling() {
  if (sampling) return;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  const dir = path.join(samplesRoot(), 'muestras-' + stamp);
  try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { toast('No se pudo crear la carpeta de muestras'); return; }
  sampling = { dir, n: 0, rows: [], t0: Date.now(), busy: false, timer: null };
  sampling.timer = setInterval(takeSample, S.sampler.intervalMs);
  takeSample(); sendState();
}
function stopSampling() {
  if (!sampling) return;
  clearInterval(sampling.timer); const dir = sampling.dir, n = sampling.n; sampling = null;
  toast('Muestras guardadas: ' + n + ' imágenes en ' + dir); sendState();
}
function toggleSampling() { if (sampling) stopSampling(); else startSampling(); }
function openSamples() { try { fs.mkdirSync(samplesRoot(), { recursive: true }); } catch (e) {} shell.openPath(samplesRoot()); }

// ---------- tiempo de llegada del salto cuántico (lectura de pantalla) ----------
// Cada pocos segundos recorta la zona donde el HUD escribe la distancia al destino ("27.9Gm"), la lee con un reconocedor de texto
// (ventana oculta ocr.html) y, como esa distancia baja de forma continua durante el salto, calcula el tiempo que falta.
function ensureOcr() {
  if (alive(ocr)) return;
  ocrReady = false; ocrError = null;
  ocr = new BrowserWindow({ show: false, width: 300, height: 200, webPreferences: { preload: path.join(__dirname, 'preload-ocr.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false } });
  ocr.webContents.on('will-navigate', e => e.preventDefault());
  ocr.loadFile(path.join(__dirname, 'ocr.html'));
  ocr.on('closed', () => { ocr = null; ocrReady = false; pendingOcr.forEach(f => f({ error: 'el lector de texto se cerró' })); pendingOcr.clear(); });
}
function closeOcr() { clearTimeout(ocrTimer); if (alive(ocr)) ocr.destroy(); ocr = null; ocrReady = false; }
function scheduleOcrClose() { clearTimeout(ocrTimer); ocrTimer = setTimeout(() => { if (!S.eta.enabled) closeOcr(); }, 30000); }
function waitOcrReady(ms) { return new Promise(res => { const t0 = Date.now(), iv = setInterval(() => { if (ocrReady || ocrError || Date.now() - t0 > ms) { clearInterval(iv); res(ocrReady); } }, 100); }); }
function ocrFrame(f) {
  return new Promise(res => {
    if (!alive(ocr) || !ocrReady) return res({ error: ocrError || 'el lector de texto aún no está listo' });
    const id = ++frameId, to = setTimeout(() => { pendingOcr.delete(id); res({ error: 'tiempo agotado' }); }, 20000);
    pendingOcr.set(id, r => { clearTimeout(to); res(r); });
    ocr.webContents.send('ocr:frame', { id, w: f.w, h: f.h, data: f.data });
  });
}
async function captureEta() {
  const img = await grabFrame(); if (!img) return null;
  const { width, height } = img.getSize(), r = S.eta.region;
  const x = Math.min(width - 20, Math.round(r.x * width)), y = Math.min(height - 20, Math.round(r.y * height));
  const c = img.crop({ x, y, width: Math.max(20, Math.min(width - x, Math.round(r.w * width))), height: Math.max(20, Math.min(height - y, Math.round(r.h * height))) });
  const sz = c.getSize();
  return { w: sz.width, h: sz.height, data: c.toBitmap(), crop: c };
}
function voteKm(texts) {                                   // la lectura más repetida entre las variantes de preproceso
  const c = new Map();
  (texts || []).map(parseDistance).filter(v => v != null).forEach(v => { const k = Number(v.toPrecision(3)); c.set(k, (c.get(k) || 0) + 1); });
  let best = null, n = 0; c.forEach((cnt, k) => { if (cnt > n) { n = cnt; best = k; } });
  return best;
}
function publishEta(force) {
  const st = tracker.state(Date.now());
  const changed = JSON.stringify(st) !== JSON.stringify(etaState);
  etaState = st; if (changed || force) sendState();
}
function etaSchedule(ms) { clearTimeout(etaLoop); if (S.eta.enabled) etaLoop = setTimeout(etaTick, ms); }
async function etaTick() {
  if (!S.eta.enabled) return;
  if (etaBusy) return etaSchedule(500);
  etaBusy = true;
  try {
    if (!ocrReady) { ensureOcr(); await waitOcrReady(3000); }
    if (ocrReady) {
      const f = await captureEta();
      if (f) { const km = voteKm((await ocrFrame(f)).texts); if (km != null) tracker.add(Date.now(), km); }
    }
  } catch (e) { /* un fallo suelto no para la lectura */ }
  etaBusy = false; publishEta(false);
  etaSchedule(etaState.active ? Math.min(1000, S.eta.intervalMs) : S.eta.intervalMs);
}
function etaSync() {
  clearTimeout(etaLoop); clearInterval(etaUi); etaUi = null;
  if (S.eta.enabled) { ensureOcr(); etaSchedule(1000); etaUi = setInterval(() => publishEta(false), 1000); }
  else { tracker.reset(); closeOcr(); if (etaState.active || etaState.calculating) { etaState = { active: false }; sendState(); } }
}
function toggleEta() { S.eta.enabled = !S.eta.enabled; save(); etaSync(); sendSettings(); sendState(); toast(S.eta.enabled ? 'Lectura de saltos ACTIVADA' : 'Lectura de saltos desactivada'); }

// ---------- ajustes ----------
function openSettings() {
  if (alive(settingsWin)) { settingsWin.show(); settingsWin.focus(); return; }
  settingsWin = new BrowserWindow({
    width: 700, height: 800, minWidth: 540, minHeight: 480, title: 'SC HUB Overlay · Ajustes', autoHideMenuBar: true, alwaysOnTop: true, backgroundColor: '#060b11',
    webPreferences: { preload: path.join(__dirname, 'preload-ui.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  settingsWin.setMenu(null);
  settingsWin.webContents.on('will-navigate', e => e.preventDefault());
  settingsWin.loadFile(path.join(__dirname, 'settings.html'));
  settingsWin.on('closed', () => { settingsWin = null; });
}
function hotkeyActions() {
  const m = {
    bar: toggleBar, settings: openSettings, interact, sample: toggleSampling, eta: toggleEta, clickThrough: () => setClick(!S.panel.clickThrough),
    opacityUp: () => setPanelOpacity(S.panel.opacity + 0.05), opacityDown: () => setPanelOpacity(S.panel.opacity - 0.05), reload: () => alive(panel) && panel.webContents.reload()
  };
  ORDER.forEach(id => { m[id] = () => openSection(id); });
  return m;
}
function registerHotkeys() {
  globalShortcut.unregisterAll(); lastFailed = [];
  const acts = hotkeyActions(), used = new Set();
  Object.keys(acts).forEach(k => {
    const acc = S.hotkeys[k];
    if (!acc) return;
    if (used.has(acc)) { lastFailed.push(acc + ' (repetido)'); return; }
    used.add(acc);
    let ok = false; try { ok = globalShortcut.register(acc, acts[k]); } catch (e) {}
    if (!ok) lastFailed.push(acc);
  });
}
function applyAll() {
  registerHotkeys();
  if (alive(bar)) { placeBar(); if (S.bar.visible && !bar.isVisible()) showBar(); else if (!S.bar.visible && bar.isVisible()) hideBar(); }
  if (alive(panel)) { applyPanel(); if (panel.isVisible()) placePanel(); }
  try { app.setLoginItemSettings({ openAtLogin: !!S.openAtLogin }); } catch (e) {}
  etaSync();
  sendSettings(); sendState();
}

// ---------- bandeja ----------
function buildMenu() {
  const vis = alive(bar) && bar.isVisible();
  return Menu.buildFromTemplate([
    { label: (vis ? 'Ocultar barra' : 'Mostrar barra') + '  (' + S.hotkeys.bar + ')', click: toggleBar },
    { label: 'Ajustes…  (' + S.hotkeys.settings + ')', click: openSettings },
    { label: 'Abrir sección', submenu: ORDER.map(id => ({ label: SECTIONS[id][0], click: () => { if (!vis) showBar(); openSection(id); } })) },
    { label: 'Dar el ratón al panel  (' + S.hotkeys.interact + ')', click: interact },
    { label: (sampling ? 'Parar la grabación de muestras' : 'Grabar muestras del HUD') + '  (' + S.hotkeys.sample + ')', click: toggleSampling },
    { label: 'Abrir la carpeta de muestras', click: openSamples },
    { label: 'Leer saltos cuánticos (tiempo de llegada)  (' + S.hotkeys.eta + ')', type: 'checkbox', checked: !!S.eta.enabled, click: toggleEta },
    { label: 'Clic a través  (' + S.hotkeys.clickThrough + ')', type: 'checkbox', checked: !!S.panel.clickThrough, click: m => setClick(m.checked) },
    { label: 'Recargar', click: () => alive(panel) && panel.webContents.reload() },
    { type: 'separator' },
    { label: 'Iniciar con Windows', type: 'checkbox', checked: !!S.openAtLogin, click: m => { S.openAtLogin = m.checked; saveNow(); applyAll(); } },
    { label: 'Abrir carpeta de ajustes', click: () => { saveNow(); shell.showItemInFolder(settingsFile()); } },
    { type: 'separator' },
    { label: 'Salir', click: () => { quitting = true; app.quit(); } }
  ]);
}
function refreshMenu() { if (tray) tray.setContextMenu(buildMenu()); }
function createTray() {
  tray = new Tray(nativeImage.createFromDataURL(ICON));
  tray.setToolTip('SC HUB Overlay  (' + S.hotkeys.bar + ')');
  tray.on('click', toggleBar);
  refreshMenu();
}

// ---------- comunicación con las ventanas ----------
const ours = e => [bar, settingsWin].some(w => alive(w) && w.webContents === e.sender);
ipcMain.handle('sch:get', e => (ours(e) ? S : null));
ipcMain.handle('sch:set', (e, patch) => {
  if (!ours(e)) return null;
  S = normalize(merge(S, patch)); save(); applyAll();
  return { settings: S, failed: lastFailed };
});
ipcMain.on('sch:action', (e, name, arg) => {
  if (!ours(e)) return;
  if (name === 'section') openSection(String(arg));
  else if (name === 'settings') openSettings();
  else if (name === 'hideBar') hideBar();
  else if (name === 'hidePanel') { alive(panel) && panel.hide(); sendState(); }
  else if (name === 'reset') { S = normalize({}); save(); applyAll(); }
  else if (name === 'quit') { quitting = true; app.quit(); }
  else if (name === 'sampleToggle') toggleSampling();
  else if (name === 'sampleOpen') openSamples();
});
ipcMain.handle('sch:etatest', async e => {
  if (!ours(e)) return null;
  const t0 = Date.now();
  try {
    ensureOcr();
    if (!(await waitOcrReady(30000))) return { error: ocrError || 'El lector de texto no ha podido arrancar (la primera vez necesita Internet para descargarlo).' };
    const f = await captureEta();
    if (!f) return { error: 'No se pudo capturar la pantalla (¿el juego va en pantalla completa exclusiva?).' };
    const preview = f.crop.resize({ width: Math.min(640, f.w * 2) }).toDataURL();
    const r = await ocrFrame(f), km = voteKm(r.texts);
    if (!S.eta.enabled) scheduleOcrClose();
    return { preview, texts: r.texts || [], km, distancia: km != null ? fmtDistance(km) : null, ms: Date.now() - t0, error: r.error || null, size: f.w + '×' + f.h };
  } catch (err) { return { error: String((err && err.message) || err) }; }
});
ipcMain.on('ocr:ready', e => { if (alive(ocr) && e.sender === ocr.webContents) ocrReady = true; });
ipcMain.on('ocr:fail', (e, msg) => { if (alive(ocr) && e.sender === ocr.webContents) ocrError = String(msg); });
ipcMain.on('ocr:result', (e, r) => { if (alive(ocr) && e.sender === ocr.webContents && r) { const p = pendingOcr.get(r.id); if (p) { pendingOcr.delete(r.id); p(r); } } });
ipcMain.on('sch:barsize', (e, w, h) => {
  if (!alive(bar) || e.sender !== bar.webContents) return;
  bar.setSize(Math.round(clamp(w, 40, 1400, 420)), Math.round(clamp(h, 30, 1400, 56))); placeBar();
});
// botones de la barrita interior del panel (la que inyecta preload.js en la web)
ipcMain.on('ov', (e, a) => {
  if (!alive(panel) || e.sender !== panel.webContents) return;
  ({ hide: () => { panel.hide(); sendState(); }, back: () => panel.webContents.canGoBack() && panel.webContents.goBack(), home: () => { current = 'inicio'; go(''); sendState(); },
     reload: () => panel.webContents.reload(), ct: () => setClick(true), om: () => setPanelOpacity(S.panel.opacity - 0.05), op: () => setPanelOpacity(S.panel.opacity + 0.05),
     zm: () => setZoom(S.panel.zoom - 0.1), zp: () => setZoom(S.panel.zoom + 0.1) }[a] || (() => {}))();
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => showBar());
  app.on('window-all-closed', () => {});
  app.on('will-quit', () => { globalShortcut.unregisterAll(); if (sampling) clearInterval(sampling.timer); clearTimeout(etaLoop); clearInterval(etaUi); });
  app.whenReady().then(() => {
    S = loadSettings();
    session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(['fileSystem', 'clipboard-sanitized-write'].includes(perm)));
    createPanel(); createBar(); createTray(); registerHotkeys(); etaSync();
    try { app.setLoginItemSettings({ openAtLogin: !!S.openAtLogin }); } catch (e) {}
    if (S.bar.visible) bar.once('ready-to-show', showBar);
    if (lastFailed.length) setTimeout(openSettings, 1500);       // si un atajo está ocupado, abre los ajustes para cambiarlo
  });
}
