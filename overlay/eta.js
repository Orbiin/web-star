'use strict';
// Tiempo de llegada de un salto cuántico a partir de la distancia que muestra el HUD bajo el marcador del destino.
// La distancia baja de forma continua durante el salto, así que se mide el ritmo de bajada y se calcula el tiempo que falta.

const UNIT_KM = { gm: 1e6, mm: 1e3, km: 1, m: 1e-3 };

// Convierte un texto leído por OCR ("27.9Gm", "18.0 km", "6m"…) a kilómetros. Devuelve null si no parece una distancia.
function parseDistance(text) {
  if (!text) return null;
  const t = String(text).replace(/,/g, '.').replace(/[Oo]/g, m => '0');           // confusiones típicas del OCR
  const re = /(\d{1,3}(?:\.\d{1,3})?)\s*(G|M|K|k|g|m)(m)\b/g;                      // número + (G|M|k)m  ó  número + m
  let best = null, m;
  while ((m = re.exec(t))) {
    const u = (m[2] + m[3]).toLowerCase();
    const unit = u === 'gm' ? 'gm' : u === 'mm' ? 'mm' : u === 'km' ? 'km' : null;
    if (!unit) continue;
    const km = parseFloat(m[1]) * UNIT_KM[unit];
    if (isFinite(km) && km > 0) best = km;                                           // si hay varias, la última (la línea de abajo)
  }
  if (best != null) return best;
  const mm = /(\d{1,5}(?:\.\d{1,2})?)\s*m\b/.exec(t);                                // metros sueltos (muy cerca)
  return mm ? parseFloat(mm[1]) * UNIT_KM.m : null;
}

function fmtDistance(km) {
  if (km >= 1e6) return (km / 1e6).toFixed(2).replace('.', ',') + ' Gm';
  if (km >= 1e3) return (km / 1e3).toFixed(1).replace('.', ',') + ' Mm';
  return Math.round(km).toLocaleString('es-ES') + ' km';
}
function fmtTime(s) {
  s = Math.max(0, Math.round(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? h + ':' + String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0') : m + ':' + String(r).padStart(2, '0');
}

// Perfil de un salto cuántico (medido en un salto real): acelera, va a velocidad de crucero y frena con una deceleración casi constante
// (v ≈ √(2·a·d), con a ≈ 7,6 Mm/s²). Mientras frena, el tiempo que falta es 2·d/v; en crucero, d/v + v/(2·a).
const DECEL = 7600;                                       // km/s²

class EtaTracker {
  constructor(opts) {
    this.o = Object.assign({ minSpeedKmS: 1000, staleMs: 7000, arriveKm: 120, maxPoints: 14, decel: DECEL }, opts || {});
    this.reset();
  }
  reset() { this.pts = []; this.bad = 0; this.lastAt = 0; this.res = null; }
  // Añade una lectura (tMs = reloj en ms, km = distancia). Devuelve true si se ha aceptado.
  add(tMs, km) {
    if (!(km > 0)) return false;
    const last = this.pts[this.pts.length - 1];
    if (last) {
      const dt = (tMs - last.t) / 1000, sp = this.res && this.res.v ? this.res.v : 0;
      const expected = sp > 0 ? last.d - sp * dt : last.d;
      const up = km > last.d * 1.02 + 150;                                            // la distancia no puede subir durante el salto
      const off = sp > 0 && Math.abs(km - expected) > Math.max(0.35 * last.d, 4000);  // lectura incoherente con el ritmo
      if (up || off) {
        this.bad += 1;
        if (this.bad < 3) return false;                                              // un fallo suelto: se ignora
        this.pts = []; this.res = null;                                              // tres seguidas: es otro salto, se empieza de cero
      }
    }
    this.bad = 0;
    this.pts.push({ t: tMs, d: km });
    this.pts = this.pts.filter(p => tMs - p.t <= 16000).slice(-this.o.maxPoints);
    this.lastAt = tMs;
    this._fit(tMs);
    return true;
  }
  _speed(pts) {                                           // pendiente de la distancia (km/s, positiva si te acercas) por mínimos cuadrados
    const n = pts.length; if (n < 2) return null;
    const t0 = pts[0].t; let sx = 0, sy = 0, sxx = 0, sxy = 0;
    pts.forEach(q => { const x = (q.t - t0) / 1000; sx += x; sy += q.d; sxx += x * x; sxy += x * q.d; });
    const den = n * sxx - sx * sx; if (!den) return null;
    return -(n * sxy - sx * sy) / den;
  }
  _fit(tMs) {
    const p = this.pts, lastD = p[p.length - 1].d;
    // ventana según la escala: en Gm la lectura tiene pocos decimales y hace falta mirar más atrás
    const win = lastD >= 1e6 ? 12000 : lastD >= 2e4 ? 6500 : 4500;
    const recent = p.filter(q => tMs - q.t <= win);
    const span = recent.length ? recent[recent.length - 1].t - recent[0].t : 0;
    if (recent.length < 3 || span < 2000) { this.res = recent.length >= 2 && span >= 1500 && this.res ? this.res : null; return; }
    const v = this._speed(recent);
    if (!(v >= this.o.minSpeedKmS)) { this.res = null; return; }
    // ¿acelera, va en crucero o frena? se compara con la velocidad de la ventana anterior
    const older = p.filter(q => tMs - q.t > win * 0.45 && tMs - q.t <= win * 1.6), vOld = older.length >= 3 ? this._speed(older) : null;
    const A = this.o.decel, brakeDist = v * v / (2 * A);
    let phase, eta;
    if (lastD <= 1.4 * brakeDist) { phase = 'frena'; eta = 2 * lastD / v; }
    else if (vOld == null || v > vOld * 1.12) { phase = 'acelera'; eta = null; }
    else { phase = 'crucero'; eta = lastD / v + v / (2 * A); }
    const prev = this.res && this.res.eta != null && eta != null ? this.res.eta - (tMs - this.res.at) / 1000 : null;
    if (eta != null && prev != null && prev > 0) eta = 0.5 * eta + 0.5 * prev;       // suavizado
    this.res = { v, phase, eta, at: tMs };
  }
  // Estado para mostrar en el momento "nowMs".
  state(nowMs) {
    const last = this.pts[this.pts.length - 1], r = this.res;
    if (!last || nowMs - this.lastAt > this.o.staleMs || !r) return { active: false };
    if (last.d <= this.o.arriveKm) return { active: false, arrived: true };
    if (r.eta == null) return { active: true, calculating: true, dist: fmtDistance(last.d) };
    const left = r.eta - (nowMs - r.at) / 1000, dist = Math.max(0, last.d - r.v * (nowMs - last.t) / 1000);
    if (left <= 0.4) return { active: false, arrived: true };
    return { active: true, etaS: left, text: fmtTime(left), dist: fmtDistance(dist), speedMmS: r.v / 1000, phase: r.phase };
  }
}
module.exports = { parseDistance, fmtDistance, fmtTime, EtaTracker };
