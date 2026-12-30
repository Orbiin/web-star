'use strict';
// Lector sin conexión de la distancia que el HUD escribe bajo el marcador del destino ("27.9Gm", "791.8Mm", "47.6km").
// Trabaja con los píxeles de un recorte de pantalla: aísla el texto por color, localiza los caracteres como manchas alineadas
// en una línea y compara cada uno con muestras aprendidas del propio juego (hudfont.json). No necesita Internet ni programas externos.
const CW = 14, CH = 13, N = CW * CH;                      // lienzo de cada carácter
const SHIFTS = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) SHIFTS.push([dx, dy]);

// el texto del HUD tiene el canal rojo muy alto y los fondos (azul, cian, negro) no
function maskFromBGRA(buf, w, h, thr) {
  const m = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) m[i] = buf[i * 4 + 2] > thr ? 1 : 0;
  return m;
}
function components(mask, w, h) {                         // manchas conectadas (8 vecinos)
  const seen = new Uint8Array(w * h), out = [], stack = [];
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || seen[s]) continue;
    let x0 = w, x1 = 0, y0 = h, y1 = 0, n = 0; stack.length = 0; stack.push(s); seen[s] = 1;
    while (stack.length) {
      const p = stack.pop(), x = p % w, y = (p - x) / w; n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx; if (mask[q] && !seen[q]) { seen[q] = 1; stack.push(q); }
      }
    }
    out.push({ x0, x1, y0, y1, n, w: x1 - x0 + 1, h: y1 - y0 + 1 });
  }
  return out;
}
// la línea de la distancia: el grupo más bajo de manchas del tamaño de un carácter que comparten la misma base.
// Los puntos son manchas minúsculas pegadas a la base; un carácter roto por el umbral se une con su vecino.
function findGlyphs(mask, w, h) {
  const comps = components(mask, w, h).filter(c => c.w <= CW && c.h <= 13 && ((c.h >= 2 && c.n >= 2) || (c.h <= 3 && c.w <= 3 && c.n >= 1)));
  const bases = [...new Set(comps.filter(c => c.h >= 9).map(c => c.y1))].sort((a, b) => b - a);
  for (const b of bases) {
    const tall = comps.filter(c => c.h >= 9 && Math.abs(c.y1 - b) <= 1);
    if (tall.length < 3) continue;
    const xmin = Math.min(...tall.map(c => c.x0)) - 14, xmax = Math.max(...tall.map(c => c.x1)) + 14;
    const line = comps.filter(c => Math.abs(c.y1 - b) <= 1 && c.x1 >= xmin && c.x0 <= xmax).sort((p, q) => p.x0 - q.x0), merged = [];
    for (const c of line) {
      const last = merged[merged.length - 1];
      if (last && c.x0 - last.x1 <= 2 && Math.max(last.x1, c.x1) - last.x0 + 1 <= CW) { last.x1 = Math.max(last.x1, c.x1); last.y0 = Math.min(last.y0, c.y0); last.y1 = Math.max(last.y1, c.y1); last.n += c.n; last.w = last.x1 - last.x0 + 1; last.h = last.y1 - last.y0 + 1; }
      else merged.push({ ...c });
    }
    if (merged.length >= 4 && merged.length <= 9) return { glyphs: merged, base: b };
  }
  return null;
}
// carácter -> 182 valores 0..15 (rojo del recorte, recortado a su caja y anclado a la base de la línea)
function grayOf(buf, w, g, base) {
  const a = new Uint8Array(N);
  for (let r = 0; r < CH; r++) for (let c = 0; c < CW; c++) {
    const x = g.x0 + c, y = base - 11 + r;
    if (x <= g.x1 && y >= g.y0 && y <= g.y1 && y >= 0) a[r * CW + c] = Math.round(Math.max(0, Math.min(1, (buf[(y * w + x) * 4 + 2] - 110) / 145)) * 15);
  }
  return a;
}
const enc = a => Array.from(a, v => v.toString(16)).join('');
const dec = s => Uint8Array.from(s, ch => parseInt(ch, 16));
function ssd(a, b, dx, dy) {
  let s = 0;
  for (let r = 0; r < CH; r++) for (let c = 0; c < CW; c++) { const r2 = r + dy, c2 = c + dx, bv = (r2 >= 0 && r2 < CH && c2 >= 0 && c2 < CW) ? b[r2 * CW + c2] : 0, d = a[r * CW + c] - bv; s += d * d; }
  return s / (15 * 15);
}
const CACHE = new WeakMap();
function prepared(font) {
  let p = CACHE.get(font);
  if (!p) { p = []; for (const ch of Object.keys(font)) for (const s of font[ch]) p.push({ ch, a: dec(s) }); CACHE.set(font, p); }
  return p;
}
function classify(a, font) {
  let best = null, bd = 1e9, second = 1e9;
  for (const t of prepared(font)) {
    let d = 1e9; for (const [dx, dy] of SHIFTS) { const v = ssd(a, t.a, dx, dy); if (v < d) d = v; }
    if (d < bd) { if (best !== t.ch) second = bd; bd = d; best = t.ch; } else if (t.ch !== best && d < second) second = d;
  }
  return { ch: best, d: bd, margin: second - bd };
}
function parseText(s) {
  const m = /^(\d{1,3})\.(\d{1,2})(G|M|k)m$/.exec(s);
  return m ? parseFloat(m[1] + '.' + m[2]) * ({ G: 1e6, M: 1e3, k: 1 }[m[3]]) : null;
}
// Devuelve { text, km, worst, minMargin } o null si no hay una distancia legible en el recorte
function readDistance(buf, w, h, font, opts) {
  const o = Object.assign({ thresholds: [190, 150], maxDist: 6 }, opts || {});
  for (const thr of o.thresholds) {
    const mask = maskFromBGRA(buf, w, h, thr), found = findGlyphs(mask, w, h);
    if (!found) continue;
    let text = '', worst = 0, minMargin = 1e9;
    for (const g of found.glyphs) {
      const c = classify(grayOf(buf, w, g, found.base), font);
      if (!c.ch || c.d > o.maxDist) { text = null; break; }
      text += c.ch; worst = Math.max(worst, c.d); minMargin = Math.min(minMargin, c.margin);
    }
    if (text == null) continue;
    const km = parseText(text);
    if (km != null) return { text, km, worst: Math.round(worst * 100) / 100, minMargin: Math.round(minMargin * 100) / 100, thr };
  }
  return null;
}
// Para entrenar: recorte + texto verdadero -> [{ ch, s }] (o null si los caracteres no coinciden con el texto)
function samplesFrom(buf, w, h, truth, thr) {
  const mask = maskFromBGRA(buf, w, h, thr || 190), found = findGlyphs(mask, w, h);
  if (!found || found.glyphs.length !== truth.length) return null;
  return found.glyphs.map((g, i) => ({ ch: truth[i], s: enc(grayOf(buf, w, g, found.base)) }));
}
module.exports = { readDistance, samplesFrom, parseText, classify, findGlyphs, maskFromBGRA, grayOf, enc };
