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

class EtaTracker {
  constructor(opts) {
    this.o = Object.assign({ windowMs: 14000, minPoints: 3, minSpanMs: 2500, minSpeedKmS: 1000, staleMs: 7000, arriveKm: 120, maxPoints: 10 }, opts || {});
    this.reset();
  }
  reset() { this.pts = []; this.bad = 0; this.eta = null; this.lastAt = 0; this.speed = 0; this.calc = false; }
  // Añade una lectura (tMs = reloj en ms, km = distancia). Devuelve true si se ha aceptado.
  add(tMs, km) {
    if (!(km > 0)) return false;
    const last = this.pts[this.pts.length - 1];
    if (last) {
      const dt = (tMs - last.t) / 1000;
      const expected = this.speed > 0 ? last.d - this.speed * dt : last.d;
      const up = km > last.d * 1.02;                                                  // la distancia no puede subir durante el salto
      const off = this.speed > 0 && Math.abs(km - expected) > Math.max(0.2 * last.d, 3000);   // lectura incoherente con el ritmo
      if (up || off) {
        this.bad += 1;
        if (this.bad < 3) return false;                                              // un fallo suelto: se ignora
        this.pts = [];                                                               // tres seguidas: es otro salto, se empieza de cero
        this.speed = 0; this.eta = null;
      }
    }
    this.bad = 0;
    this.pts.push({ t: tMs, d: km });
    this.pts = this.pts.filter(p => tMs - p.t <= this.o.windowMs).slice(-this.o.maxPoints);
    this.lastAt = tMs;
    this._fit(tMs);
    return true;
  }
  _fit(tMs) {
    const p = this.pts;
    if (p.length < this.o.minPoints || p[p.length - 1].t - p[0].t < this.o.minSpanMs) return;
    const n = p.length, t0 = p[0].t;
    let sx = 0, sy = 0, sxx = 0, sxy = 0;
    p.forEach(q => { const x = (q.t - t0) / 1000; sx += x; sy += q.d; sxx += x * x; sxy += x * q.d; });
    const den = n * sxx - sx * sx;
    if (!den) return;
    const slope = (n * sxy - sx * sy) / den;                                          // km por segundo (negativa si se acerca)
    const speed = -slope;
    if (speed < this.o.minSpeedKmS) { this.speed = 0; this.eta = null; this.calc = false; return; }
    this.speed = speed;
    // ¿velocidad estable? mientras el motor acelera, el tiempo calculado sería muy optimista: se muestra "calculando…"
    const h = Math.floor(n / 2), rate = a => (a[a.length - 1].d - a[0].d) / ((a[a.length - 1].t - a[0].t) / 1000);
    const older = p.slice(0, h + 1), newer = p.slice(n - h - 1);
    const s1 = -rate(older), s2 = -rate(newer);
    if (n < 4 || !(s1 > 0) || s2 > s1 * 1.08) { this.calc = true; this.eta = null; return; }
    this.calc = false;
    const raw = p[p.length - 1].d / speed;
    this.eta = this.eta == null ? raw : 0.5 * this.eta + 0.5 * raw;                  // suavizado
    this.etaAt = tMs;
  }
  // Estado para mostrar en el momento "nowMs".
  state(nowMs) {
    const last = this.pts[this.pts.length - 1];
    if (!last || nowMs - this.lastAt > this.o.staleMs) return { active: false };
    if (this.calc && this.speed) return { active: true, calculating: true, dist: fmtDistance(last.d) };
    if (this.eta == null || !this.speed) return { active: false };
    const since = (nowMs - this.etaAt) / 1000;
    const left = this.eta - since;
    const dist = Math.max(0, last.d - this.speed * (nowMs - last.t) / 1000);
    if (dist <= this.o.arriveKm || left <= 0) return { active: false, arrived: true };
    return { active: true, etaS: left, text: fmtTime(left), dist: fmtDistance(dist), speedMmS: this.speed / 1000 };
  }
}
module.exports = { parseDistance, fmtDistance, fmtTime, EtaTracker };
