/* ---------------------------------------------------------------------------
   Sezione «Fotovoltaico» della home (index.html, #fotovoltaico).
   La home scarica questo file solo quando qualcuno usa la funzione.
   Niente librerie: WebGL2 scritto a mano, come la madia.

   Unita': metri. Assi: x = est, y = alto, z = sud. Origine nel punto cercato.
   Azimut delle falde come in PVGIS ("aspetto"): 0 = sud, -90 = est, 90 = ovest.
   I dati arrivano da /api/fotovoltaico/* (worker/fotovoltaico.js).
   I valori economici di partenza stanno tutti in IPOTESI.
   tetto.js riconosce le falde (laser, foto, modello); modello.js legge i file 3D.
--------------------------------------------------------------------------- */
import { puntiLaser, puntiTerra, daQuote, daFoto, incerto, insieme } from './tetto.js?v=1';

/* ---------- ipotesi: da rivedere quando cambiano prezzi e leggi ---------- */
const IPOTESI = {
  modulo: { kw: 0.45, w: 1.134, h: 1.762 },     // modulo da 450 W, il formato piu' venduto
  consumi: 3500,                                // kWh/anno
  prezzo: 0.30,                                 // EUR/kWh risparmiati in bolletta, quota variabile, prudente
  vendita: 0.05,                                // EUR/kWh ceduti: vicino al minimo garantito GSE 2026 (47,5 EUR/MWh)
  costoFisso: 2500, costoKw: 1250,              // EUR chiavi in mano, IVA compresa: 6 kWp = 10.000 EUR
  costoBatteria: 700,                           // EUR per kWh di accumulo
  detrazione: 50,                               // % in 10 anni: 2026 prima casa 50, altri immobili 36
  manutenzione: 100,                            // EUR/anno
  degrado: 0.005                                // calo di resa l'anno
};

const $ = id => document.getElementById(id);
const PI = Math.PI, R = PI / 180;
const FERMO = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TOCCO = matchMedia('(pointer:coarse)').matches;
const nr = (v, d = 0) => (+v).toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: true });
const eur = v => nr(Math.round(v)) + ' €';
const chiudi = (v, a, b) => Math.min(b, Math.max(a, v));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ======================= rete ======================= */
async function chiama(cosa, dati, binario, ms = 22000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch('/api/fotovoltaico/' + cosa, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dati), signal: c.signal });
    if (binario && r.ok) return await r.arrayBuffer();
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) { const e = new Error(j.errore || 'servizio non raggiungibile'); e.stato = r.status; throw e; }
    return j;
  } finally { clearTimeout(t); }
}

/* ======================= geografia ======================= */
const LATO = 40075016.686, TESS = LATO / 2 ** 14;
const merc = (lat, lon) => [(lon + 180) / 360 * LATO, (1 - Math.asinh(Math.tan(lat * R)) / PI) / 2 * LATO];
function nuovoMondo(lat, lon) {
  const [mx, my] = merc(lat, lon);
  return { lat, lon, mx, my, k: Math.cos(lat * R), edifici: [], strade: [], nomi: [], civici: [], verde: [], tessere: new Map(), finto: false };
}
function latlon(m, p) {
  const x = p[0] / m.k + m.mx, y = p[1] / m.k + m.my;
  return [Math.atan(Math.sinh(PI * (1 - 2 * y / LATO))) / R, x / LATO * 360 - 180];
}

/* ---------- tessera vettoriale (formato MVT, protobuf) ---------- */
function leggiTessera(buf) {
  const b = new Uint8Array(buf), dv = new DataView(buf), td = new TextDecoder();
  let p = 0;
  const vi = () => { let r = 0, m = 1, c; do { c = b[p++]; r += (c & 127) * m; m *= 128; } while (c > 127); return r; };
  const salta = w => { if (w === 0) vi(); else if (w === 1) p += 8; else if (w === 2) { const n = vi(); p += n; } else p += 4; };
  const VUOLE = { building: 1, transportation: 1, transportation_name: 1, housenumber: 1, landcover: 1, water: 1 };
  const fuori = {};
  while (p < b.length) {
    const t = vi(); if (t >> 3 !== 3) { salta(t & 7); continue; }
    const fine = vi() + p;
    let nome = '', ext = 4096; const chiavi = [], valori = [], pezzi = [];
    while (p < fine) {
      const k = vi(), c = k >> 3;
      if (c === 1) { const n = vi(); nome = td.decode(b.subarray(p, p + n)); p += n; }
      else if (c === 2) { const n = vi(); pezzi.push([p, p + n]); p += n; }
      else if (c === 3) { const n = vi(); chiavi.push(td.decode(b.subarray(p, p + n))); p += n; }
      else if (c === 4) {
        const e = vi() + p; let v = null;
        while (p < e) {
          const q = vi(), f = q >> 3;
          if (f === 1) { const n = vi(); v = td.decode(b.subarray(p, p + n)); p += n; }
          else if (f === 2) { v = dv.getFloat32(p, true); p += 4; }
          else if (f === 3) { v = dv.getFloat64(p, true); p += 8; }
          else if (f === 4 || f === 5) v = vi();
          else if (f === 6) { const z = vi(); v = z % 2 ? -(z + 1) / 2 : z / 2; }
          else if (f === 7) v = !!vi();
          else salta(q & 7);
        }
        valori.push(v);
      }
      else if (c === 5) ext = vi();
      else salta(k & 7);
    }
    if (VUOLE[nome]) {
      fuori[nome] = { ext, cose: pezzi.map(([a, z]) => {
        p = a; const tag = {}; let tipo = 0; const geo = [];
        while (p < z) {
          const k = vi(), c = k >> 3;
          if (c === 2) { const e = vi() + p; while (p < e) { const i = vi(), j = vi(); tag[chiavi[i]] = valori[j]; } }
          else if (c === 3) tipo = vi();
          else if (c === 4) {
            const e = vi() + p; let x = 0, y = 0, linea = null;
            while (p < e) {
              const cmd = vi(), op = cmd & 7; let n = cmd >> 3;
              if (op === 7) continue;
              while (n--) {
                const dx = vi(), dy = vi();
                x += dx % 2 ? -(dx + 1) / 2 : dx / 2; y += dy % 2 ? -(dy + 1) / 2 : dy / 2;
                if (op === 1) { linea = []; geo.push(linea); }
                linea.push([x, y]);
              }
            }
          } else salta(k & 7);
        }
        return { tag, tipo, geo };
      }) };
    }
    p = fine;
  }
  return fuori;
}

const area = r => { let s = 0; for (let i = 0, n = r.length, j = n - 1; i < n; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return s / 2; };
function centro(r) { let s = 0, x = 0, z = 0; for (let i = 0, n = r.length, j = n - 1; i < n; j = i++) { const c = r[j][0] * r[i][1] - r[i][0] * r[j][1]; s += c; x += (r[j][0] + r[i][0]) * c; z += (r[j][1] + r[i][1]) * c; } return Math.abs(s) < 1e-6 ? r[0].slice() : [x / (3 * s), z / (3 * s)]; }
function dentro(p, r) { let d = false; for (let i = 0, n = r.length, j = n - 1; i < n; j = i++) { const a = r[i], b = r[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) d = !d; } return d; }
function distanza(p, r) { let m = 1e9; for (let i = 0, n = r.length, j = n - 1; i < n; j = i++) { const a = r[j], dx = r[i][0] - a[0], dz = r[i][1] - a[1], t = chiudi(((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); m = Math.min(m, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz)); } return m; }
function pulisci(r) { const o = []; for (const p of r) { const u = o[o.length - 1]; if (!u || Math.hypot(u[0] - p[0], u[1] - p[1]) > .05) o.push(p); } while (o.length > 1 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) < .05) o.pop(); return o; }

const LARGO = { motorway: 14, trunk: 12, primary: 10, secondary: 9, tertiary: 8, minor: 6, service: 3.4, track: 2.2, path: 1.6, busway: 6, raceway: 6 };
function versa(m, tess, tx, ty) {
  const fx = p => [((tx + p[0] / 4096) * TESS - m.mx) * m.k, ((ty + p[1] / 4096) * TESS - m.my) * m.k];
  const casa = p => p[0] >= 0 && p[0] < 4096 && p[1] >= 0 && p[1] < 4096;
  for (const f of (tess.building || { cose: [] }).cose) {
    if (f.tipo !== 3 || f.tag.hide_3d) continue;
    let ult = null;
    for (const g of f.geo) {
      if (g.length < 3) continue;
      const a = area(g), r = pulisci(g.map(fx)); if (r.length < 3) continue;
      if (a > 0) {
        // al confine fra due tessere l'edificio c'e' in entrambe: lo tiene quella che ne contiene il centro
        if (!casa(centro(g))) { ult = null; continue; }
        if (area(r) < 0) r.reverse();
        ult = { r, buchi: [], h: chiudi(+f.tag.render_height || 5, 2.5, 120), h0: +f.tag.render_min_height || 0, c: centro(r), a: Math.abs(area(r)) };
        m.edifici.push(ult);
      } else if (ult) { if (area(r) > 0) r.reverse(); ult.buchi.push(r); }
    }
  }
  for (const f of (tess.transportation || { cose: [] }).cose) {
    const l = LARGO[f.tag.class]; if (!l || f.tipo !== 2 || f.tag.brunnel === 'tunnel') continue;
    for (const g of f.geo) m.strade.push({ p: g.map(fx), l });
  }
  for (const f of (tess.transportation_name || { cose: [] }).cose) if (f.tipo === 2 && f.tag.name) for (const g of f.geo) m.nomi.push({ p: g.map(fx), t: String(f.tag.name) });
  for (const f of (tess.housenumber || { cose: [] }).cose) if (f.tipo === 1) for (const g of f.geo) if (casa(g[0])) m.civici.push({ p: fx(g[0]), t: String(f.tag.housenumber) });
  for (const [strato, acqua] of [['landcover', 0], ['water', 1]]) for (const f of (tess[strato] || { cose: [] }).cose) {
    if (f.tipo !== 3 || (!acqua && !/wood|grass|farmland/.test(f.tag.class))) continue;
    for (const g of f.geo) if (g.length > 2 && area(g) > 0) m.verde.push({ r: pulisci(g.map(fx)), acqua, k: f.tag.class });
  }
}
async function caricaAttorno(m, x, z, raggio) {
  if (m.finto) return false;
  const u = (x / m.k + m.mx) / TESS, v = (z / m.k + m.my) / TESS, d = raggio / m.k / TESS, nuove = [];
  for (let tx = Math.floor(u - d); tx <= Math.floor(u + d); tx++) for (let ty = Math.floor(v - d); ty <= Math.floor(v + d); ty++) {
    const k = tx + '/' + ty; if (m.tessere.has(k)) { nuove.push(m.tessere.get(k)); continue; }
    const pr = chiama('mappa', { x: tx, y: ty }, true).then(async buf => {
      const t = new Uint8Array(buf);
      if (t[0] === 31 && t[1] === 139) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      versa(m, leggiTessera(buf), tx, ty); return true;
    }).catch(e => { m.tessere.delete(k); throw e; });
    m.tessere.set(k, pr); nuove.push(pr);
  }
  await Promise.all(nuove); return true;
}

/* ======================= triangoli ======================= */
const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
// il cortile si unisce al perimetro con un taglio, cosi' resta un solo giro di punti
function cuci(r, buchi) {
  let o = r;
  for (const b of buchi.slice().sort((p, q) => Math.max(...q.map(v => v[0])) - Math.max(...p.map(v => v[0])))) {
    let m = 1e18, i0 = 0, j0 = 0;
    for (let i = 0; i < o.length; i++) for (let j = 0; j < b.length; j++) { const d = (o[i][0] - b[j][0]) ** 2 + (o[i][1] - b[j][1]) ** 2; if (d < m) { m = d; i0 = i; j0 = j; } }
    o = [...o.slice(0, i0 + 1), ...b.slice(j0), ...b.slice(0, j0 + 1), ...o.slice(i0)];
  }
  return o;
}
function triangola(r) {
  const v = r.slice(), o = []; let giro = 0;
  while (v.length > 3 && giro < 4000) {
    let ok = false;
    for (let i = 0, n = v.length; i < n; i++) {
      giro++;
      const a = v[(i + n - 1) % n], b = v[i], c = v[(i + 1) % n], k = cr(a, b, c);
      if (k < 1e-7) { if (k > -1e-7) { v.splice(i, 1); ok = true; break; } continue; }
      let libero = true;
      for (let j = 0; j < n && libero; j++) { const q = v[j]; if (q === a || q === b || q === c) continue; if (cr(a, b, q) > 1e-9 && cr(b, c, q) > 1e-9 && cr(c, a, q) > 1e-9) libero = false; }
      if (libero) { o.push([a, b, c]); v.splice(i, 1); ok = true; break; }
    }
    if (!ok) { o.push([v[0], v[1], v[2]]); v.splice(1, 1); }
  }
  if (v.length === 3) o.push(v);
  return o;
}
function taglia(poli, f) {            // tiene la parte con f(p) <= 0 (poligono convesso)
  const o = [];
  for (let i = 0, n = poli.length; i < n; i++) {
    const a = poli[i], b = poli[(i + 1) % n], fa = f(a), fb = f(b);
    if (fa <= 0) o.push(a);
    if ((fa < 0 && fb > 0) || (fa > 0 && fb < 0)) { const t = fa / (fa - fb); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return o;
}
function allarga(r, d) {              // perimetro spostato in fuori: lo sporto di gronda
  const n = r.length, o = [];
  for (let i = 0; i < n; i++) {
    const a = r[(i + n - 1) % n], b = r[i], c = r[(i + 1) % n];
    const u = [b[0] - a[0], b[1] - a[1]], w = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u) || 1, lw = Math.hypot(...w) || 1;
    const n1 = [u[1] / lu, -u[0] / lu], n2 = [w[1] / lw, -w[0] / lw], k = 1 + n1[0] * n2[0] + n1[1] * n2[1];
    const s = k < .35 ? 1 / .35 : 1 / k;
    o.push([b[0] + (n1[0] + n2[0]) * d * s, b[1] + (n1[1] + n2[1]) * d * s]);
  }
  return o;
}
function rettangolo(r) {              // rettangolo minimo attorno alla casa: direzione lunga e corta
  let m = null;
  for (let i = 0, n = r.length; i < n; i++) {
    const a = r[i], b = r[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .6) continue;
    const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of r) { const x = p[0] * u[0] + p[1] * u[1], y = -p[0] * u[1] + p[1] * u[0]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const s = (x1 - x0) * (y1 - y0);
    if (!m || s < m.s - .01) m = { s, u, x0, x1, y0, y1 };
  }
  if (!m) return null;
  const { u, x0, x1, y0, y1 } = m, v = [-u[1], u[0]], cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const c = [u[0] * cx + v[0] * cy, u[1] * cx + v[1] * cy], dx = (x1 - x0) / 2, dy = (y1 - y0) / 2;
  return dx >= dy ? { c, u, v, du: dx, dv: dy } : { c, u: v, v: [-u[0], -u[1]], du: dy, dv: dx };
}

/* ======================= tetto e pannelli ======================= */
const aspettoDi = n => { let a = Math.atan2(n[0], -n[1]) / R - 180; if (a <= -180) a += 360; return Math.round(a); };
function faiTetto(ed, t) {
  if (ed.modello) return { piani: [], zeta: () => ed.h, alt: () => ed.h, h: ed.h, c: ed.c, q: ed.q || (ed.q = rettangolo(ed.r)), incl: 0 };
  const q = ed.q || (ed.q = rettangolo(ed.r)), { c, u, v, du, dv } = q, neg = a => [-a[0], -a[1]];
  const s = Math.tan(t.incl * R), h = chiudi(ed.h, 3, 60);
  let piani;
  if (t.tipo === 'piano') piani = [{ n: [0, 0], d: 0, s: 0 }];
  else if (t.tipo === 'padiglione') piani = [{ n: v, d: dv }, { n: neg(v), d: dv }, { n: u, d: du }, { n: neg(u), d: du }];
  else if (t.tipo === 'una') { const giri = [{ n: v, d: dv }, { n: u, d: du }, { n: neg(v), d: dv }, { n: neg(u), d: du }].sort((a, b) => b.n[1] - a.n[1]); piani = [giri[((t.giro % 4) + 4) % 4]]; }
  else piani = t.giro % 2 ? [{ n: u, d: du }, { n: neg(u), d: du }] : [{ n: v, d: dv }, { n: neg(v), d: dv }];
  piani = piani.map(p => ({ ...p, s: p.s === 0 ? 0 : s }));
  const zeta = (i, p) => h + piani[i].s * (piani[i].d - (piani[i].n[0] * (p[0] - c[0]) + piani[i].n[1] * (p[1] - c[1])));
  const alt = p => { let m = 1e9; for (let i = 0; i < piani.length; i++) m = Math.min(m, zeta(i, p)); return m; };
  return { piani, zeta, alt, h, c, q, incl: t.tipo === 'piano' ? 0 : t.incl };
}
function incrocia(p, q, a, b) { const d1 = cr(a, b, p), d2 = cr(a, b, q), d3 = cr(p, q, a), d4 = cr(p, q, b); return d1 * d2 < 0 && d3 * d4 < 0; }
function rettDentro(ed, pp) {
  if (!pp.every(p => dentro(p, ed.r) && !ed.buchi.some(b => dentro(p, b)))) return false;
  for (const g of [ed.r, ...ed.buchi]) for (let i = 0, n = g.length, j = n - 1; i < n; j = i++) {
    for (let k = 0; k < 4; k++) if (incrocia(g[j], g[i], pp[k], pp[(k + 1) % 4])) return false;
    if (dentro(g[i], pp)) return false;
  }
  return true;
}
// le falde utili, ognuna con le caselle dove un modulo ci sta davvero
function faiFalde(ed, te, tipo, giro) {
  if (ed.modello) return faldeModello(ed, te);
  const M = IPOTESI.modulo, piano = tipo === 'piano', falde = [];
  const cand = piano
    ? (() => { const { u, v } = te.q, dir = [v, [-v[0], -v[1]], u, [-u[0], -u[1]]].filter(a => Math.abs(aspettoDi(a)) <= 100).sort((a, b) => b[1] - a[1]); return [{ i: 0, n: dir[giro % dir.length] }]; })()
    : te.piani.map((p, i) => ({ i, n: p.n }));
  for (const { i, n } of cand) {
    const asp = aspettoDi(n); if (Math.abs(asp) > 100) continue;
    const incl = piano ? 12 : te.incl, co = Math.cos(incl * R), e = [n[1], -n[0]];          // e: lungo la gronda
    const w = piano ? M.h : M.w, hh = (piano ? M.w : M.h) * co, pw = w + .02, ph = piano ? hh + .75 : hh + .02, mg = .32;
    const P = (a, b) => [te.c[0] + e[0] * a - n[0] * b, te.c[1] + e[1] * a - n[1] * b];      // b sale verso il colmo
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (const p of ed.r) { const dx = p[0] - te.c[0], dz = p[1] - te.c[1], a = dx * e[0] + dz * e[1], b = -dx * n[0] - dz * n[1]; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    a0 = Math.max(a0, -32); a1 = Math.min(a1, 32); b0 = Math.max(b0, -24); b1 = Math.min(b1, 24);
    if (!piano && te.piani.length > 1) b1 = Math.min(b1, .01);                                // oltre il colmo c'e' un'altra falda
    let meglio = [];
    for (let sa = 0; sa < 4; sa++) for (let sb = 0; sb < 4; sb++) {
      const l = [];
      for (let c = 0; ; c++) {
        const a = a0 + mg + sa * pw / 4 + c * pw; if (a + w > a1 - mg + .001) break;
        for (let r = 0; ; r++) {
          const b = b0 + mg + sb * ph / 4 + r * ph; if (b + hh > b1 - mg + .001) break;
          const pp = [P(a - mg, b - mg), P(a + w + mg, b - mg), P(a + w + mg, b + hh + mg), P(a - mg, b + hh + mg)];
          if (te.piani.length > 1 && !pp.every(p => te.zeta(i, p) <= te.alt(p) + .02)) continue;
          if (rettDentro(ed, pp)) l.push({ r, c, a, b });
        }
      }
      if (l.length > meglio.length) meglio = l;
    }
    if (meglio.length < 3) continue;
    falde.push({ i, dir: n, n: 0, e, asp, incl, w, hh, pw, ph, P, piano, caselle: meglio, max: meglio.length, id: incl + '/' + asp + '/' + piano, y: piano ? () => te.h : p => te.zeta(i, p) + .3 });
  }
  return falde.sort((x, y) => Math.abs(x.asp) - Math.abs(y.asp));
}
/* le falde lette dal modello 3D caricato: una maschera di caselle per ognuna, cosi' camini, lucernari e abbaini restano fuori da soli */
function faldeModello(ed, te) {
  const M = IPOTESI.modulo, m = ed.modello, k = ed.scala, ps = m.passo * k, g = ed.base + ed.giro * R, co = Math.cos(g), se = Math.sin(g), falde = [];
  const qui = p => { const x = p[0] - ed.c[0], z = p[1] - ed.c[1]; return [(co * x + se * z) / k, (-se * x + co * z) / k]; };      // dal quartiere alle misure del file
  m.falde.forEach((f, i) => {
    const s = Math.hypot(f.gx, f.gz), in0 = Math.round(Math.atan(s) / R); if (in0 > 60) return; const piano = in0 < 6;
    const { u, v } = te.q, n = piano ? [v, [-v[0], -v[1]], u, [-u[0], -u[1]]].filter(a => Math.abs(aspettoDi(a)) <= 100).sort((a, b) => b[1] - a[1])[0] : [(-f.gx * co + f.gz * se) / s, (-f.gx * se - f.gz * co) / s];
    const asp = aspettoDi(n); if (Math.abs(asp) > 100) return; const incl = piano ? 12 : in0, c2 = Math.cos(incl * R), e = [n[1], -n[0]], w = piano ? M.h : M.w, hh = (piano ? M.w : M.h) * c2, pw = w + .02, ph = piano ? hh + .75 : hh + .02, mg = piano ? .3 : .22;
    const P = (a, b) => [ed.c[0] + e[0] * a - n[0] * b, ed.c[1] + e[1] * a - n[1] * b], y = p => { const [x, z] = qui(p); return (f.gx * (x - m.x0) + f.gz * (z - m.z0) + f.c) * k; };
    const su = p => { const [x, z] = qui(p), a = Math.round((x - m.x0) / m.passo), b = Math.round((z - m.z0) / m.passo); return a >= 0 && b >= 0 && a < m.nx && b < m.nz && m.di[b * m.nx + a] === i; };
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let o = 0; o < m.di.length; o++) if (m.di[o] === i) { const x = (m.x0 + o % m.nx * m.passo) * k, z = (m.z0 + Math.floor(o / m.nx) * m.passo) * k, X = co * x - se * z, Z = se * x + co * z, a = X * e[0] + Z * e[1], b = -X * n[0] - Z * n[1]; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    a1 = Math.min(a1, a0 + 64); b1 = Math.min(b1, b0 + 48); const na = Math.ceil((w + 2 * mg) / Math.max(.2, ps)), nb = Math.ceil((hh + 2 * mg) / Math.max(.2, ps)), ci = (a, b) => { let no = 0; for (let x = 0; x <= na; x++) for (let z = 0; z <= nb; z++) if (!su(P(a - mg + (w + 2 * mg) * x / na, b - mg + (hh + 2 * mg) * z / nb)) && ++no > (na + 1) * (nb + 1) * .03) return false; return true; };
    let meglio = []; for (let sa = 0; sa < 4; sa++) for (let sb = 0; sb < 4; sb++) { const l = []; for (let c = 0; ; c++) { const a = a0 + sa * pw / 4 + c * pw; if (a + w > a1) break; for (let r = 0; ; r++) { const b = b0 + sb * ph / 4 + r * ph; if (b + hh > b1) break; if (ci(a, b)) l.push({ r, c, a, b }); } } if (l.length > meglio.length) meglio = l; }
    if (meglio.length < 3) return; const q = meglio.reduce((t, c) => t + y(P(c.a, c.b)), 0) / meglio.length;
    falde.push({ i, dir: n, n: 0, e, asp, incl, w, hh, pw, ph, P, piano, caselle: meglio, max: meglio.length, id: incl + '/' + asp + '/' + piano, y: piano ? y : p => y(p) + .12, q });
  });
  // terrazzi e balconi contano solo se non c'e' un tetto a falde
  const vere = falde.filter(f => !f.piano), l = vere.reduce((s, f) => s + f.max, 0) >= 6 ? vere : falde; const peso = f => f.max * (f.q / ed.h) ** 2; return l.sort((a, b) => a.piano && b.piano ? peso(b) - peso(a) : Math.abs(a.asp) - Math.abs(b.asp));      // fra piu' tetti piani: ampio e in alto, non la cornice e non il terrazzo
}
// N moduli in un blocco il piu' possibile compatto e centrato
function disponi(f, N) {
  N = Math.min(N, f.max); if (!N) return [];
  if (f.memo && f.memo.N === N) return f.memo.l;
  const k = new Map(); let R1 = 0, C1 = 0, ma = 0, mb = 0;
  for (const q of f.caselle) { k.set(q.r * 999 + q.c, q); R1 = Math.max(R1, q.r); C1 = Math.max(C1, q.c); ma += q.a; mb += q.b; }
  ma /= f.max; mb /= f.max;
  let meglio = null;
  for (let rr = 1; rr <= Math.min(N, R1 + 1); rr++) {
    const cc = Math.ceil(N / rr); if (cc > C1 + 1) continue;
    for (let r = 0; r + rr <= R1 + 1; r++) for (let c = 0; c + cc <= C1 + 1; c++) {
      const l = [];
      for (let i = rr - 1; i >= 0; i--) for (let j = 0; j < cc; j++) { const q = k.get((r + i) * 999 + c + j); if (q) l.push(q); }
      if (l.length < N) continue;
      const da = l[0].a + (cc * f.pw) / 2 - ma - f.pw / 2, db = l[l.length - 1].b + (rr * f.ph) / 2 - mb - f.ph / 2;
      const costo = (l.length - N) * .4 + (rr * cc - l.length) * 1.5 + Math.abs(cc * f.pw - 2.4 * rr * f.ph) * .18 + Math.abs(da) * .3 + Math.abs(db) * .25;
      if (!meglio || costo < meglio.costo) meglio = { costo, l: l.slice(0, N) };
    }
  }
  const l = meglio ? meglio.l : f.caselle.slice().sort((x, y) => Math.hypot(x.a - ma, x.b - mb) - Math.hypot(y.a - ma, y.b - mb)).slice(0, N);
  f.memo = { N, l }; return l;
}

/* ======================= grafica WebGL ======================= */
const COL = { fondo: [.957, .945, .922], terra: [.925, .905, .868], strada: [.985, .978, .962], verde: [.845, .866, .782], acqua: [.765, .83, .865], vicino: [.955, .942, .918], vicinoT: [.905, .886, .852],
  muro: [.972, .948, .902], coppi: [.735, .405, .262], fascia: [.93, .91, .87], ghiaia: [.80, .785, .755], pannello: [.055, .085, .165], bordo: [.60, .62, .65], oro: [.788, .663, .431] };
const VS = `#version 300 es
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec3 aC;layout(location=3) in vec3 aM;
uniform mat4 uVP,uLP;uniform vec4 uPosa;uniform vec2 uAlza;out vec3 vP,vN,vC,vM;out vec4 vL;                          // uPosa: giro per scala, poi spostamento
void main(){vec3 p=vec3(uPosa.x*aP.x-uPosa.y*aP.z+uPosa.z,aP.y*uAlza.x+uAlza.y,uPosa.y*aP.x+uPosa.x*aP.z+uPosa.w);vec3 n=vec3(uPosa.x*aN.x-uPosa.y*aN.z,uAlza.x*aN.y,uPosa.y*aN.x+uPosa.x*aN.z);
 vP=p;vN=n;vC=aC;vM=aM;vL=uLP*vec4(p+normalize(n+vec3(0.,1e-5,0.))*.06,1.);gl_Position=uVP*vec4(p,1.);}`;
const FS = `#version 300 es
precision highp float;precision highp sampler2DShadow;
in vec3 vP,vN,vC,vM;in vec4 vL;out vec4 o;
uniform vec3 uSole,uOcchio,uFondo,uMira;uniform vec2 uNebbia;uniform float uTx,uFoto,uFine,uVela;uniform sampler2DShadow uOmbra;
uniform vec4 uBuco;uniform vec2 uBucoL;uniform vec2 uSposta;uniform vec3 uTetto;uniform sampler2D uLargaT,uFineT;uniform vec3 uLargaR,uFineR;                     // foto aerea: x0, z0, 1/lato
vec3 foto(vec2 p){p+=uSposta;vec2 a=(p-uLargaR.xy)*uLargaR.z,b=(p-uFineR.xy)*uFineR.z;vec3 l=texture(uLargaT,a).rgb,f=texture(uFineT,b).rgb;
 vec2 d=min(b,1.-b);l=mix(l,f,uFine*smoothstep(0.,.04,min(d.x,d.y)));l=mix(vec3(dot(l,vec3(.3,.59,.11))),l,1.22);return clamp((l-.46)*1.1+.455,0.,1.);}   // un filo di colore e contrasto in piu'
float ombra(){vec3 p=vL.xyz*.5+.5;if(p.x<.002||p.y<.002||p.x>.998||p.y>.998||p.z>1.)return 1.;
 float s=0.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)s+=texture(uOmbra,vec3(p.xy+vec2(i,j)*uTx,p.z-.0012));return s/9.;}
float caso(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
 vec3 N=normalize(vN),V=normalize(uOcchio-vP),c=pow(vC,vec3(2.2));int m=int(vM.x+.5);if(m==10&&dot(N,V)<0.)N=-N;
 if(uBucoL.x>0.&&(m==5||m==7)){vec2 q=vP.xz-uBuco.xy;if(abs(dot(q,uBuco.zw))<uBucoL.x&&abs(dot(q,vec2(-uBuco.w,uBuco.z)))<uBucoL.y)discard;}   // l'isolato si apre dove c'e' la parte scelta
 vec2 uv=vM.yz;float lucido=0.;
 if(m==2||m==9){vec2 g=vec2(.235,.37);float f=max(fwidth(uv.x)/g.x,fwidth(uv.y)/g.y),k=1.-smoothstep(.22,.75,f);
  vec2 q=uv/g;q.y+=.5*mod(floor(q.x),2.);vec2 id=floor(q),w=fract(q);
  float onda=sin(w.x*3.14159);c*=mix(1.,.70+.46*onda,k);c*=1.-.30*k*smoothstep(.84,1.,w.y);c*=1.+(caso(id)-.5)*.30*k+(caso(floor(q/vec2(7.,4.)))-.5)*.08;}
 if(m==3){vec2 d=min(uv,1.-uv);float f=fwidth(uv.x)*1.2;
  vec2 q=uv*vec2(6.,18.),w=min(fract(q),1.-fract(q));float fl=fwidth(q.x),r=1.-smoothstep(.0,.05+fl,w.x),r2=1.-smoothstep(.0,.09+fwidth(q.y),w.y);
  c+=vec3(.05,.075,.12)*(max(r,r2)*.55)*(1.-smoothstep(.25,.9,fl));
  float bordo=1.-smoothstep(.022,.022+f,min(d.x,d.y*1.55));c=mix(c,vec3(.33,.36,.40),bordo);lucido=1.-bordo*.7;}
 vec2 pf=vP.xz;if(m==2||m==6)pf=uTetto.xy+(pf-uTetto.xy)*uTetto.z;                  // lo sporto di gronda prende il colore del tetto, non del prato
 vec3 F=foto(pf),Fm=textureLod(uLargaT,(vP.xz-N.xz*4.+uSposta-uLargaR.xy)*uLargaR.z,3.5).rgb;   // Fm: tinta media del posto, per le facciate
 if(m==7||m==8)c=mix(c,pow(mix(vec3(.88,.85,.80),Fm,.26),vec3(2.2))*mix(.74,1.,smoothstep(0.,2.2,vP.y)),uFoto);
 float nl=max(dot(N,uSole),0.),sh=nl>0.?ombra():0.,s=nl*sh;
 vec3 cielo=mix(vec3(.30,.285,.27),vec3(.43,.45,.49),N.y*.5+.5);
 vec3 l=c*(cielo+vec3(.80,.735,.63)*s);
 if(lucido>0.){vec3 H=normalize(uSole+V);float fr=pow(1.-max(dot(N,V),0.),4.);l+=lucido*(vec3(.62,.72,.85)*(.05+.42*fr)+vec3(1.,.9,.7)*pow(max(dot(N,H),0.),70.)*s*.9);}
 if(m==2||m==4||m==5||m==6){vec3 q=pow(F,vec3(2.2));l=mix(l,q*(m==4?mix(.74,1.,sh):.60+.58*nl*mix(.55,1.,sh)),uFoto);}
 if(m==4||m==5||m==7)l=mix(l,vec3(dot(l,vec3(.3,.6,.1)))*.85+.13,uVela*uFoto);      // attorno alla casa scelta la foto si attenua
 l=pow(min(l,vec3(1.)),vec3(1./2.2));
 float r=length(vP.xz-uMira.xz);o=vec4(mix(l,uFondo,smoothstep(uNebbia.x,uNebbia.y,r)),1.);}`;
const VO = `#version 300 es
layout(location=0) in vec3 aP;uniform mat4 uLP;uniform vec4 uPosa;uniform vec2 uAlza;void main(){gl_Position=uLP*vec4(uPosa.x*aP.x-uPosa.y*aP.z+uPosa.z,aP.y*uAlza.x+uAlza.y,uPosa.y*aP.x+uPosa.x*aP.z+uPosa.w,1.);}`;
const FO = `#version 300 es
precision mediump float;void main(){}`;

const M4 = {
  per(a, b) { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; },
  prosp(f, asp, n, l) { const t = 1 / Math.tan(f / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (l + n) / (n - l), -1, 0, 0, 2 * l * n / (n - l), 0]); },
  orto(r, n, l) { return new Float32Array([1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, 2 / (n - l), 0, 0, 0, (l + n) / (n - l), 1]); },
  guarda(e, c) { const f = nrm([c[0] - e[0], c[1] - e[1], c[2] - e[2]]), s = nrm(vet(f, [0, 1, 0])), u = vet(s, f); return new Float32Array([s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -sc(s, e), -sc(u, e), sc(f, e), 1]); }
};
const sc = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vet = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

const tela = $('fv-gl'), carta = $('fv-et'), cornice = $('fv-frame');
const G = { gl: null, W: 1, H: 1, dpr: 1, citta: null, casa: null, sporco: false };
function apri3d() {
  if (G.gl) return true;
  const gl = tela.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' }); if (!gl) return false;
  const prog = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i).name; u[a] = gl.getUniformLocation(p, a); } return { p, u }; };
  G.gl = gl; G.disegno = prog(VS, FS); G.ombra = prog(VO, FO); G.SM = TOCCO ? 1536 : 2048;
  G.tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, G.tx);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, G.SM, G.SM, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  for (const k of ['larga', 'fine']) {
    const x = G[k] = { tex: gl.createTexture(), r: [0, 0, 1] }; gl.bindTexture(gl.TEXTURE_2D, x.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([236, 231, 221, 255]));
    for (const [q, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, q, v);
    gl.generateMipmap(gl.TEXTURE_2D); const a = gl.getExtension('EXT_texture_filter_anisotropic'); if (a) gl.texParameterf(gl.TEXTURE_2D, a.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(a.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  }
  G.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, G.fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, G.tx, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.enable(gl.DEPTH_TEST);
  tela.addEventListener('webglcontextlost', e => { e.preventDefault(); G.gl = null; G.citta = G.casa = G.modello = null; });
  tela.addEventListener('webglcontextrestored', () => { if (apri3d()) { faiCitta(); if (S.ed) faiCasa(); F.chiave = ''; F.mondo = null; stendiFoto(); } });
  new ResizeObserver(misura).observe(cornice); misura(); return true;
}
function misura() { const r = cornice.getBoundingClientRect(); G.dpr = Math.min(devicePixelRatio || 1, 2); G.W = r.width || 1; G.H = r.height || 1; for (const c of [tela, carta]) { c.width = Math.round(G.W * G.dpr); c.height = Math.round(G.H * G.dpr); } ridisegna(); }
function malla(vecchia, dati) {
  const gl = G.gl; if (!gl) return null;
  const m = vecchia || { vao: gl.createVertexArray(), buf: gl.createBuffer() };
  gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, m.buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(dati), gl.STATIC_DRAW);
  for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 48, i * 12); }
  gl.bindVertexArray(null); m.n = dati.length / 12; return m;
}
// il modello caricato: posizioni, normali a 8 bit e colori a 8 bit; la posa la mette lo shader, cosi' girarlo non costa nulla
function mallaModello(d) {
  const gl = G.gl; if (!gl) return; const v = G.modello || (G.modello = { vao: gl.createVertexArray(), b: [0, 1, 2].map(() => gl.createBuffer()) }); if (v.di === d) return;
  gl.bindVertexArray(v.vao); [[d.v, 3, gl.FLOAT, false, 12], [d.n, 3, gl.BYTE, true, 4], [d.c, 3, gl.UNSIGNED_BYTE, true, 4]].forEach(([a, n, t, k, s], i) => { gl.bindBuffer(gl.ARRAY_BUFFER, v.b[i]); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, k, s, 0); });
  gl.bindVertexArray(null); v.n = d.nv; v.di = d;
}
const tri = (o, a, b, c, n, k, m = 0, ua = [0, 0], ub = [0, 0], uc = [0, 0]) => { o.push(...a, ...n, ...k, m, ...ua, ...b, ...n, ...k, m, ...ub, ...c, ...n, ...k, m, ...uc); };
const quad = (o, a, b, c, d, n, k, m, ua, ub, uc, ud) => { tri(o, a, b, c, n, k, m, ua, ub, uc); tri(o, a, c, d, n, k, m, ua, uc, ud); };

/* ---------- foto aerea stesa su terreno e tetti ---------- */
// due teli di 2x2 tessere attorno al punto guardato: largo (z15 a 512 px, circa 1,8 m a pixel) e fine (z17 a 1024 px, circa 0,2).
// Prima il largo, poi il fine, mai piu' di quattro richieste insieme: il servizio del Lazio con quattro risponde in 3 secondi, con otto in 30.
const FONTI = { lazio: 'Foto Regione Lazio, AGEA 2023', italia: 'Foto Geoportale Nazionale MASE, AGEA 2012' };
const F = { voluta: true, vista: 0, fine: 0, chiave: '', giro: 0, memo: new Map(), fonte: '', anim: 0, sposta: [0, 0], lum: null, lumR: null, rgb: null, mondo: null, largo: '', tela: null, telaX: 0, telaY: 0, su: false, fineSu: false, guasta: false };
const coda = { attive: 0, attesa: [] };
async function aTurno(vivo, fai) {
  if (coda.attive >= 4) await new Promise(r => coda.attesa.push(r)); coda.attive++;
  try { if (!vivo()) throw new Error('superata'); return await fai(); } finally { coda.attive--; const p = coda.attesa.shift(); if (p) p(); }
}
async function tesseraFoto(z, x, y, vivo) {
  const k = z + '/' + x + '/' + y; if (F.memo.has(k)) return F.memo.get(k);
  const scarica = naz => aTurno(vivo, async () => {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 45000);
    try {
      const r = await fetch('/api/fotovoltaico/foto', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ z, x, y, naz }), signal: c.signal }); if (!r.ok) throw new Error('foto ' + r.status);
      return { fonte: r.headers.get('X-Fonte') || 'italia', im: await createImageBitmap(await r.blob()) };
    } finally { clearTimeout(t); }
  });
  const p = (async () => {
    const t = await scarica(false); if (t.fonte !== 'lazio') return t;
    // oltre il confine regionale la foto del Lazio e' bianca: li' si usa quella nazionale
    const q = document.createElement('canvas'); q.width = q.height = 16; const g = q.getContext('2d', { willReadFrequently: true }); g.drawImage(t.im, 0, 0, 16, 16); const d = g.getImageData(0, 0, 16, 16).data;
    let b = 0; for (let i = 0; i < 1024; i += 4) if (Math.min(d[i], d[i + 1], d[i + 2]) > 252) b++;
    return b > 2 ? scarica(true) : t;
  })();
  F.memo.set(k, p); p.catch(() => F.memo.delete(k));
  if (F.memo.size > 40) { const [v, w] = F.memo.entries().next().value; F.memo.delete(v); w.then(t => t.im.close()).catch(() => {}); }
  return p;
}
function inMemoriaVideo(nome, c, z, x, y) {
  const gl = G.gl, m = S.mondo, l = LATO / 2 ** z; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G[nome].tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.activeTexture(gl.TEXTURE0);
  G[nome].r = [(x * l - m.mx) * m.k, (y * l - m.my) * m.k, 1 / (2 * l * m.k)];
}
async function telo(nome, z, x, y, vivo) {
  const t0 = performance.now(), c = document.createElement('canvas'); const p = nome === 'fine' ? 1024 : 512; c.width = c.height = 2 * p; const g = c.getContext('2d', { willReadFrequently: nome === 'fine' }); g.fillStyle = '#ece7dd'; g.fillRect(0, 0, 2 * p, 2 * p);
  if (nome === 'fine' && F.tela) g.drawImage(F.tela, (x / 4 - F.telaX) * 512, (y / 4 - F.telaY) * 512, 256, 256, 0, 0, 2048, 2048);     // sotto, la vista larga: se manca una tessera non resta un buco
  const es = await Promise.allSettled([0, 1, 2, 3].map(async i => { const t = await tesseraFoto(z, x + i % 2, y + (i >> 1), vivo); g.drawImage(t.im, i % 2 * p, (i >> 1) * p, p, p);
    if (nome === 'fine' && performance.now() - t0 > 300 && vivo() && G.gl) { inMemoriaVideo(nome, c, z, x, y); F.fineSu = true; animaFoto(); }        // il dettaglio si vede man mano che arriva
    return t.fonte;
  }));
  if (!vivo() || !G.gl) return ''; const ok = es.filter(e => e.status === 'fulfilled'); if (ok.length < 2) return ''; if (nome === 'larga') Object.assign(F, { tela: c, telaX: x, telaY: y });
  inMemoriaVideo(nome, c, z, x, y);
  if (nome === 'fine') { F.lumR = G.fine.r; const d = F.rgb = g.getImageData(0, 0, 2048, 2048).data, q = F.lum = new Uint8Array(2048 * 2048); for (let i = 0, j = 0; j < q.length; i += 4, j++) q[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; }
  return ok[0].value;
}
async function stendiFoto() {
  const m = S.mondo; $('fv-foto').hidden = !m || m.finto; if (!m || m.finto || !F.voluta || !G.gl) { animaFoto(); return; }
  const p = S.ed ? S.ed.c : [C.t[0], C.t[2]], at = z => { const l = LATO / 2 ** z; return [Math.round((p[0] / m.k + m.mx) / l) - 1, Math.round((p[1] / m.k + m.my) / l) - 1]; };
  const [a, b] = at(15), [c, d] = at(17), chiave = [m.lat, m.lon, a, b, c, d].join(); if (chiave === F.chiave) { combacia(); animaFoto(); return; }
  const nuova = F.largo !== [m.lat, m.lon, a, b].join(), g = ++F.giro, vivo = () => g === F.giro && S.mondo === m; F.chiave = chiave; F.guasta = false;
  if (F.mondo !== m) { F.mondo = m; F.su = F.fineSu = false; F.largo = ''; F.lum = null; F.sposta = [0, 0]; animaFoto(true); }       // spostandosi nella stessa zona la foto di prima resta finche' non arriva la nuova
  cornice.classList.add('foto');
  const riprovata = $('fv-msg').textContent.startsWith('La foto aerea');
  const l = nuova ? await telo('larga', 15, a, b, vivo) : F.fonte; if (nuova && l) { F.largo = [m.lat, m.lon, a, b].join(); F.su = true; F.fonte = l; animaFoto(); if (riprovata && S.modo === 'scegli') invita(); }
  const f = l && vivo() ? await telo('fine', 17, c, d, vivo) : ''; if (f) { F.fineSu = true; F.fonte = f; combacia(); animaFoto(); }
  if (!vivo()) return; cornice.classList.remove('foto'); if (!l || !f) F.chiave = '';               // alla prossima mossa si riprova
  if (!F.su) { F.guasta = true; animaFoto(); if (S.modo === 'scegli') invita(); }
}
/* La sagoma di OpenStreetMap e la foto non combaciano mai al metro. Si prova a spostare la foto fino a 4,5 m in ogni
   direzione e si tiene lo spostamento in cui i bordi dei tetti cadono sui salti di luce: per la casa scelta contano
   soprattutto i suoi bordi, per il quartiere la media degli edifici vicini. */
const PASSO = .3, NP = 15, LP = 2 * NP + 1;
function voti(ed) {
  if (ed.voti && ed.voti.di === F.lum) return ed.voti;
  const R0 = F.lumR, s = R0[2] * 2048, v = new Float32Array(LP * LP), pt = [];
  const per = ed.r.reduce((a, p, i) => a + Math.hypot(p[0] - ed.r[(i + 1) % ed.r.length][0], p[1] - ed.r[(i + 1) % ed.r.length][1]), 0), passo = Math.max(.7, per / 130);
  for (let i = 0, n = ed.r.length; i < n; i++) { const a = ed.r[i], b = ed.r[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1.5) continue; const nx = (b[1] - a[1]) / l * .6, nz = -(b[0] - a[0]) / l * .6; for (let q = .5; q < l - .4; q += passo) pt.push([a[0] + (b[0] - a[0]) * q / l, a[1] + (b[1] - a[1]) * q / l, nx, nz]); }
  const L = (x, z) => { const i = Math.round((x - R0[0]) * s), j = Math.round((z - R0[1]) * s); return i < 0 || j < 0 || i > 2047 || j > 2047 ? -1 : F.lum[j * 2048 + i]; };
  let mx = 1e-6;
  for (let j = 0; j < LP; j++) for (let i = 0; i < LP; i++) {
    const dx = (i - NP) * PASSO, dz = (j - NP) * PASSO; let t = 0, n = 0;
    for (const p of pt) { const a = L(p[0] + dx + p[2], p[1] + dz + p[3]), b = L(p[0] + dx - p[2], p[1] + dz - p[3]); if (a < 0 || b < 0) continue; t += Math.min(55, Math.abs(a - b)); n++; }
    v[j * LP + i] = n > pt.length * .8 ? t / n : 0; mx = Math.max(mx, v[j * LP + i]);
  }
  for (let i = 0; i < v.length; i++) v[i] /= mx; v.di = F.lum; return (ed.voti = v);
}
function combacia() {
  if (!F.lum || !F.fineSu) return; const p = S.ed ? S.ed.c : [C.t[0], C.t[2]], somma = new Float32Array(LP * LP);
  const vicini = S.mondo.edifici.filter(e => e !== S.ed && !e.nuova && !e.via && e.a > 45 && e.a < 900 && Math.hypot(e.c[0] - p[0], e.c[1] - p[1]) < 90).sort((a, b) => Math.hypot(a.c[0] - p[0], a.c[1] - p[1]) - Math.hypot(b.c[0] - p[0], b.c[1] - p[1])).slice(0, TOCCO ? 10 : 18);
  for (const e of vicini) { const v = voti(e); for (let i = 0; i < v.length; i++) somma[i] += v[i] / vicini.length * (S.ed ? .5 : 1); }
  if (S.ed && !S.ed.nuova) { const v = voti(S.ed); for (let i = 0; i < v.length; i++) somma[i] += v[i]; }
  let m = -1, x = 0, z = 0; for (let j = 0; j < LP; j++) for (let i = 0; i < LP; i++) { const a = (i - NP) * PASSO, b = (j - NP) * PASSO, q = somma[j * LP + i] - Math.hypot(a, b) * .025; if (q > m) { m = q; x = a; z = b; } }
  F.sposta = [x, z];
}
// la foto entra e se ne va in dissolvenza; "subito" la toglie di colpo quando cambia la zona
function animaFoto(subito) {
  const m = S.mondo, su = F.voluta && F.su && m && !m.finto ? 1 : 0, fi = F.fineSu ? 1 : 0; $('fv-fonte-foto').textContent = su ? ' · ' + FONTI[F.fonte] : ''; $('fv-foto').textContent = !F.voluta ? 'Metti la foto' : F.guasta ? 'Riprova la foto' : 'Togli la foto';
  if (FERMO || document.hidden || subito) { F.vista = Math.min(su, subito ? F.vista : 1); if (!subito) F.vista = su; F.fine = fi; ridisegna(); return; }
  cancelAnimationFrame(F.anim); let t0 = 0; const passo = t => { const d = t0 ? Math.min(.3, (t - t0) / 1000) * 2.2 : 0; t0 = t; const va = (x, y) => x < y ? Math.min(y, x + d) : Math.max(y, x - d); F.vista = va(F.vista, su); F.fine = va(F.fine, fi); ridisegna(); if (F.vista !== su || F.fine !== fi) F.anim = requestAnimationFrame(passo); }; F.anim = requestAnimationFrame(passo);
}

/* ---------- il quartiere: plastico chiaro, oppure con la foto ---------- */
// materiali: 0 tinta unita, 2 coppi, 3 pannello, 4 terreno, 5 tetti attorno, 6 tetto piano della casa, 7 muri attorno, 8 muri della casa, 9 coppi di una casa nuova (nella foto li' c'e' ancora il prato)
const RAGGIO = 380;
function faiCitta() {
  const m = S.mondo, o = [], su = [0, 1, 0], [cx, cz] = S.zona = [C.t[0], C.t[2]], L = 900;
  quad(o, [cx - L, 0, cz - L], [cx + L, 0, cz - L], [cx + L, 0, cz + L], [cx - L, 0, cz + L], su, COL.terra, 4);
  const vicino = (p, d) => Math.hypot(p[0] - cx, p[1] - cz) < d;
  for (const v of m.verde) { if (v.r.length > 400 || !(v.r.some(p => vicino(p, RAGGIO)) || dentro([cx, cz], v.r))) continue; if (area(v.r) < 0) v.r.reverse(); for (const t of v.t || (v.t = triangola(v.r))) tri(o, ...t.map(p => [p[0], v.acqua ? .03 : .015, p[1]]), su, v.acqua ? COL.acqua : COL.verde, 4); }
  for (const s of m.strade) for (let i = 1; i < s.p.length; i++) {
    const a = s.p[i - 1], b = s.p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .05 || !(vicino(a, RAGGIO + 60) || vicino(b, RAGGIO + 60) || (l > 200 && distanza([cx, cz], [a, b]) < RAGGIO))) continue;
    const w = s.l / 2, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, y = .05 + s.l * .002, px = -dz * w, pz = dx * w;
    quad(o, [a[0] + px, y, a[1] + pz], [b[0] + px, y, b[1] + pz], [b[0] - px, y, b[1] - pz], [a[0] - px, y, a[1] - pz], su, COL.strada, 4);
    if (s.l > 3) for (let k = 0; k < 6; k++) { const q = k / 6 * 2 * PI, z = (k + 1) / 6 * 2 * PI; tri(o, [b[0], y, b[1]], [b[0] + Math.cos(q) * w, y, b[1] + Math.sin(q) * w], [b[0] + Math.cos(z) * w, y, b[1] + Math.sin(z) * w], su, COL.strada, 4); }
  }
  for (const e of m.edifici) {
    if (e === S.ed || e.via || !vicino(e.c, RAGGIO + Math.min(120, Math.sqrt(e.a)))) continue; const h = S.ed && S.ed.di === e ? S.ed.h : e.h;
    for (const t of e.t || (e.t = triangola(cuci(e.r, e.buchi)))) tri(o, ...t.map(p => [p[0], h, p[1]]), su, e.nuova ? COL.coppi : COL.vicinoT, e.nuova ? 0 : 5);
    for (const g of [e.r, ...e.buchi]) for (let i = 0, n = g.length, j = n - 1; i < n; j = i++) { const a = g[j], b = g[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; quad(o, [a[0], e.h0, a[1]], [b[0], e.h0, b[1]], [b[0], h, b[1]], [a[0], h, a[1]], [(b[1] - a[1]) / l, 0, -(b[0] - a[0]) / l], COL.vicino, 7); }
  }
  G.citta = malla(G.citta, o); ridisegna();
}

/* ---------- la casa scelta ---------- */
function spezza(te, a, b) {           // il lato si divide dove cambia la falda
  const T = [0, 1], P = te.piani;
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const f = te.zeta(i, a) - te.zeta(j, a), g = te.zeta(i, b) - te.zeta(j, b); if (f * g < 0) T.push(f / (f - g)); }
  return T.sort((x, y) => x - y).map(t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
}
function faiCasa() {
  const ed = S.ed, te = S.te, o = [], piano = S.tetto.tipo === 'piano', SP = .2; if (ed.modello) mallaModello(ed.modello);
  if (!ed.modello) for (const g of [ed.r, ...ed.buchi]) for (let i = 0, n = g.length, j = n - 1; i < n; j = i++) {
    const a = g[j], b = g[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .02) continue;
    const nn = [(b[1] - a[1]) / l, 0, -(b[0] - a[0]) / l], pt = spezza(te, a, b), su = piano ? .55 : 0;
    for (let k = 1; k < pt.length; k++) { const p = pt[k - 1], q = pt[k]; quad(o, [p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], te.alt(q) + su, q[1]], [p[0], te.alt(p) + su, p[1]], nn, COL.muro, 8); }
    if (piano) {                      // parapetto
      const d = .25, m1 = [a[0] - nn[0] * d, a[1] - nn[2] * d], m2 = [b[0] - nn[0] * d, b[1] - nn[2] * d], y = te.h + su;
      quad(o, [a[0], y, a[1]], [b[0], y, b[1]], [m2[0], y, m2[1]], [m1[0], y, m1[1]], [0, 1, 0], COL.fascia);
      quad(o, [m1[0], te.h, m1[1]], [m2[0], te.h, m2[1]], [m2[0], y, m2[1]], [m1[0], y, m1[1]], [-nn[0], 0, -nn[2]], COL.muro);
    }
  }
  const fuori = piano ? ed.r : allarga(ed.r, .5), tt = ed.modello ? [] : triangola(cuci(fuori, ed.buchi));
  te.piani.forEach((p, i) => {
    const nn = nrm([p.s * p.n[0], 1, p.s * p.n[1]]), e = [p.n[1], -p.n[0]], co = Math.cos(Math.atan(p.s));
    for (const t of tt) {
      let q = t; for (let j = 0; j < te.piani.length && q.length > 2; j++) if (j !== i) q = taglia(q, z => te.zeta(i, z) - te.zeta(j, z));
      for (let k = 2; k < q.length; k++) {
        const v = [q[0], q[k - 1], q[k]], uv = v.map(z => [z[0] * e[0] + z[1] * e[1], (z[0] * p.n[0] + z[1] * p.n[1]) / co]);
        tri(o, ...v.map(z => [z[0], te.zeta(i, z) + (piano ? .02 : SP), z[1]]), nn, piano ? COL.ghiaia : COL.coppi, ed.nuova ? (piano ? 0 : 9) : piano ? 6 : 2, ...uv);
        if (!piano) tri(o, ...v.map(z => [z[0], te.zeta(i, z), z[1]]), [0, -1, 0], COL.fascia);
      }
    }
  });
  if (!piano && !ed.modello) for (let i = 0, n = fuori.length, j = n - 1; i < n; j = i++) {
    const a = fuori[j], b = fuori[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nn = [(b[1] - a[1]) / l, 0, -(b[0] - a[0]) / l], pt = spezza(te, a, b);
    for (let k = 1; k < pt.length; k++) { const p = pt[k - 1], q = pt[k]; quad(o, [p[0], te.alt(p) - .02, p[1]], [q[0], te.alt(q) - .02, q[1]], [q[0], te.alt(q) + SP, q[1]], [p[0], te.alt(p) + SP, p[1]], nn, COL.fascia); }
  }
  if (ed.nuova) for (const t of triangola(allarga(ed.r, 1.2))) tri(o, ...t.map(p => [p[0], .1, p[1]]), [0, 1, 0], COL.ghiaia);      // il marciapiede attorno
  if (!S.leggo) for (const f of S.falde) for (const c of disponi(f, f.n || 0)) {
    const piano = f.piano, ang = f.incl * R, s = Math.tan(ang), nn = nrm([s * f.dir[0], 1, s * f.dir[1]]);
    const A = [f.P(c.a, c.b), f.P(c.a + f.w, c.b), f.P(c.a + f.w, c.b + f.hh), f.P(c.a, c.b + f.hh)];
    const suolo = piano ? Math.max(...A.map(f.y)) : 0, q = (p, k, d) => [p[0] + nn[0] * d, (piano ? suolo + .22 + (k > 1 ? Math.sin(ang) * IPOTESI.modulo.w : 0) : f.y(p)) + nn[1] * d, p[1] + nn[2] * d];
    const su = A.map((p, k) => q(p, k, .045)), gi = A.map((p, k) => q(p, k, 0)), U = piano ? [[0, 0], [0, 1], [1, 1], [1, 0]] : [[0, 0], [1, 0], [1, 1], [0, 1]];
    quad(o, ...su, nn, COL.pannello, 3, ...U);
    for (let k = 0; k < 4; k++) { const z = (k + 1) % 4, d = [A[z][0] - A[k][0], A[z][1] - A[k][1]], l = Math.hypot(...d) || 1; quad(o, gi[k], gi[z], su[z], su[k], [d[1] / l, 0, -d[0] / l], COL.bordo); }
    if (piano) quad(o, [A[3][0], suolo, A[3][1]], [A[2][0], suolo, A[2][1]], gi[2], gi[3], [-f.dir[0], 0, -f.dir[1]], COL.bordo);
  }
  G.casa = malla(G.casa, o); ridisegna();
}

/* ---------- vista ---------- */
const C = { t: [0, 0, 0], yaw: 0, pit: 1.05, dist: 230, fov: 32 * R, volo: null };
function ridisegna() { if (!G.sporco) { G.sporco = true; requestAnimationFrame(disegna); } }
function occhio() { const c = Math.cos(C.pit); return [C.t[0] + C.dist * Math.sin(C.yaw) * c, C.t[1] + C.dist * Math.sin(C.pit), C.t[2] + C.dist * Math.cos(C.yaw) * c]; }
function vola(a, ms = 1100) {
  let dy = (a.yaw ?? C.yaw) - C.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  const z = { t: a.t || C.t, yaw: C.yaw + dy, pit: a.pit ?? C.pit, dist: a.dist ?? C.dist };
  if (FERMO || document.hidden) { Object.assign(C, z, { volo: null }); ridisegna(); return; }
  C.volo = { da: { t: C.t.slice(), yaw: C.yaw, pit: C.pit, dist: C.dist }, a: z, t0: performance.now(), ms }; ridisegna();
}
const SOLE = (() => { const az = 212 * R, h = 44 * R; return [Math.sin(az) * Math.cos(h), Math.sin(h), -Math.cos(az) * Math.cos(h)]; })();
function disegna(ora) {
  G.sporco = false; const gl = G.gl; if (!gl || !S.mondo) return;
  if (C.volo) {
    const v = C.volo, k = chiudi(((ora || performance.now()) - v.t0) / v.ms, 0, 1), e = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2, m = (a, b) => a + (b - a) * e;
    C.t = v.da.t.map((x, i) => m(x, v.a.t[i])); C.yaw = m(v.da.yaw, v.a.yaw); C.pit = m(v.da.pit, v.a.pit); C.dist = m(v.da.dist, v.a.dist);
    if (k >= 1) C.volo = null; else ridisegna();
  }
  const raggio = chiudi(C.dist * 1.15, 45, 420), el = [C.t[0] + SOLE[0] * raggio * 2, C.t[1] + SOLE[1] * raggio * 2, C.t[2] + SOLE[2] * raggio * 2];
  const LP = M4.per(M4.orto(raggio, 1, raggio * 4), M4.guarda(el, C.t)), e = occhio();
  const VP = G.VP = M4.per(M4.prosp(C.fov, G.W / G.H, Math.max(.8, C.dist * .06), C.dist + 1400), M4.guarda(e, C.t));
  const malle = [G.citta, S.ed ? G.casa : null, S.ed && S.ed.modello ? G.modello : null].filter(m => m && m.n), posa = (u, m) => { const e = m === G.modello ? S.ed : null, g = e ? e.base + e.giro * R : 0, k = e ? e.scala : 1; gl.uniform4f(u.uPosa, Math.cos(g) * k, Math.sin(g) * k, e ? e.c[0] : 0, e ? e.c[1] : 0); gl.uniform2f(u.uAlza, k, e ? .03 : 0); gl.vertexAttrib3f(3, 10, 0, 0); };
  gl.bindFramebuffer(gl.FRAMEBUFFER, G.fb); gl.viewport(0, 0, G.SM, G.SM); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(G.ombra.p); gl.uniformMatrix4fv(G.ombra.u.uLP, false, LP);
  for (const m of malle) { posa(G.ombra.u, m); gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, 0, m.n); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, tela.width, tela.height); const cielo = COL.fondo.map((v, i) => v + ([.83, .875, .905][i] - v) * F.vista); gl.clearColor(...cielo, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  const u = G.disegno.u; gl.useProgram(G.disegno.p); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uLP, false, LP);
  gl.uniform3fv(u.uSole, SOLE); gl.uniform3fv(u.uOcchio, e); gl.uniform3fv(u.uFondo, cielo); gl.uniform3fv(u.uMira, C.t); gl.uniform1f(u.uTx, 1.1 / G.SM);
  const nb = S.modo === 'casa' ? [C.dist * .75, C.dist * 2.3] : [Math.max(170, C.dist * .8), RAGGIO]; const lon = (a, b) => a + (b - a) * F.vista; gl.uniform2f(u.uNebbia, lon(Math.min(nb[0], RAGGIO - 60), 330), lon(Math.min(nb[1], RAGGIO), 620));
  const bu = S.ed && S.ed.finestra; gl.uniform4f(u.uBuco, ...(bu ? [...bu.c, ...bu.u] : [0, 0, 1, 0])); gl.uniform2f(u.uBucoL, ...(bu ? [bu.a, bu.b] : [0, 0]));
  gl.uniform1f(u.uFoto, F.vista); gl.uniform1f(u.uFine, F.fine); gl.uniform2fv(u.uSposta, F.sposta); const qt = S.te && S.ed ? S.te.q : null; gl.uniform3f(u.uTetto, qt ? qt.c[0] : 0, qt ? qt.c[1] : 0, qt ? 1 - chiudi((S.tetto.tipo === 'piano' ? .8 : 1.8) / (qt.du + qt.dv) * 2, .02, .16) : 1); gl.uniform1f(u.uVela, S.modo === 'casa' ? .14 : 0); gl.uniform3fv(u.uLargaR, G.larga.r); gl.uniform3fv(u.uFineR, G.fine.r);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G.larga.tex); gl.uniform1i(u.uLargaT, 1); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, G.fine.tex); gl.uniform1i(u.uFineT, 2);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, G.tx); gl.uniform1i(u.uOmbra, 0);
  for (const m of malle) { posa(u, m); gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, 0, m.n); }
  gl.bindVertexArray(null); etichette();
}
function proietta(p) { const m = G.VP, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; if (w <= 0) return null; return [((m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w * .5 + .5) * G.W, (.5 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w * .5) * G.H]; }
function raggioDa(x, y) {
  const e = occhio(), f = nrm([C.t[0] - e[0], C.t[1] - e[1], C.t[2] - e[2]]), s = nrm(vet(f, [0, 1, 0])), u = vet(s, f), t = Math.tan(C.fov / 2), a = (x / G.W * 2 - 1) * t * G.W / G.H, b = (1 - y / G.H * 2) * t;
  return { e, d: nrm([f[0] + s[0] * a + u[0] * b, f[1] + s[1] * a + u[1] * b, f[2] + s[2] * a + u[2] * b]) };
}
function terra(x, y) { const { e, d } = raggioDa(x, y); if (d[1] >= -.02) return null; const t = -e[1] / d[1]; return [e[0] + d[0] * t, e[2] + d[2] * t]; }
const puntoSu = (b, x, y) => { const { e, d } = raggioDa(x, y), t = d[1] < -.02 ? (b.h - e[1]) / d[1] : 0; return t > 0 ? [e[0] + d[0] * t, e[2] + d[2] * t] : null; };
function tocca(x, y, preciso) {
  const { e, d } = raggioDa(x, y); let m = 1e9, chi = null;
  for (const b of S.mondo.edifici) {
    if (b.via || Math.hypot(b.c[0] - C.t[0], b.c[1] - C.t[2]) > RAGGIO) continue;
    if (d[1] < 0) { const t = (b.h - e[1]) / d[1]; if (t > 0 && t < m) { const p = [e[0] + d[0] * t, e[2] + d[2] * t]; if (dentro(p, b.r) && !b.buchi.some(q => dentro(p, q))) { m = t; chi = b; } } }
    for (let i = 0, g = b.r, n = g.length, j = n - 1; i < n; j = i++) { const A = g[j], B = g[i], nx = B[1] - A[1], nz = -(B[0] - A[0]), q = d[0] * nx + d[2] * nz; if (q >= 0) continue; const t = ((A[0] - e[0]) * nx + (A[1] - e[2]) * nz) / q; if (t <= 0 || t >= m) continue; const yy = e[1] + d[1] * t, l2 = nx * nx + nz * nz, s = ((e[0] + d[0] * t - A[0]) * (B[0] - A[0]) + (e[2] + d[2] * t - A[1]) * (B[1] - A[1])) / l2; if (yy > b.h0 && yy < b.h && s >= 0 && s <= 1) { m = t; chi = b; } }
  }
  if (chi || preciso) return chi;
  // dito impreciso: l'edificio piu' vicino al punto toccato, entro 6 metri
  if (d[1] >= 0) return null; const t = -e[1] / d[1], p = [e[0] + d[0] * t, e[2] + d[2] * t]; let q = 6;
  for (const b of S.mondo.edifici) if (!b.via && Math.hypot(b.c[0] - p[0], b.c[1] - p[1]) < 80) { const k = distanza(p, b.r); if (k < q) { q = k; chi = b; } }
  return chi;
}

/* ---------- scritte sopra il 3D ---------- */
function etichette() {
  const x = carta.getContext('2d'), D = G.dpr; x.setTransform(D, 0, 0, D, 0, 0); x.clearRect(0, 0, G.W, G.H); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  const presi = [[0, 0, G.W - 70, 58], [0, 58, 150, 108], [G.W - 70, 0, G.W, 120], [G.W - 62, G.H - (G.W < 520 ? 124 : 72), G.W, G.H], [G.W / 2 - 180, G.H - (S.modo === 'scegli' && sez.classList.contains('manca') ? 270 : G.W < 520 ? 104 : 90), G.W / 2 + 180, G.H]]; const libero = (a, b, w, h) => { const r = [a - w / 2, b - h / 2, a + w / 2, b + h / 2]; if (r[0] < 4 || r[1] < 4 || r[2] > G.W - 4 || r[3] > G.H - 4 || presi.some(q => q[0] < r[2] && q[2] > r[0] && q[1] < r[3] && q[3] > r[1])) return false; presi.push(r); return true; };
  if (S.modo === 'scegli') {
    if (S.segno) { const a = proietta([0, 9, 0]), b = proietta([0, 0, 0]); if (a && b) { x.strokeStyle = '#8a6a30'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(...b); x.lineTo(...a); x.stroke(); x.beginPath(); x.arc(a[0], a[1], 7, 0, 7); x.fillStyle = '#C9A96E'; x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 2; x.stroke(); presi.push([a[0] - 12, a[1] - 12, a[0] + 12, b[1] + 4]); } }
    const pq = S.punto && proietta([S.punto[0], 0, S.punto[1]]); if (pq) { for (const [c, l] of [['rgba(20,16,8,.45)', 5], ['#fff', 2.5]]) { x.strokeStyle = c; x.lineWidth = l; x.beginPath(); x.arc(pq[0], pq[1], 11, 0, 7); x.moveTo(pq[0] - 5, pq[1]); x.lineTo(pq[0] + 5, pq[1]); x.moveTo(pq[0], pq[1] - 5); x.lineTo(pq[0], pq[1] + 5); x.stroke(); } presi.push([pq[0] - 14, pq[1] - 14, pq[0] + 14, pq[1] + 14]); }
    x.font = '500 11px Inter,sans-serif'; x.fillStyle = '#5b5245'; x.strokeStyle = 'rgba(252,250,246,.92)'; x.lineWidth = 3.5; const visti = {};
    for (const n of S.mondo.nomi) {
      let lung = 0, m = null; for (let i = 1; i < n.p.length; i++) { const a = n.p[i - 1], b = n.p[i], c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], l = Math.hypot(b[0] - a[0], b[1] - a[1]), v = l - Math.hypot(c[0] - C.t[0], c[1] - C.t[2]) * .35; if (!m || v > lung) { lung = v; m = [a, b, c]; } }
      if (!m || Math.hypot(m[2][0] - C.t[0], m[2][1] - C.t[2]) > 300) continue;
      const p = proietta([m[2][0], 0, m[2][1]]), a = proietta([m[0][0], 0, m[0][1]]), b = proietta([m[1][0], 0, m[1][1]]); if (!p || !a || !b) continue;
      const w = x.measureText(n.t).width; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < w * .5) continue;
      if ((visti[n.t] || []).some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 190)) continue;
      let g = Math.atan2(b[1] - a[1], b[0] - a[0]); if (g > PI / 2) g -= PI; if (g < -PI / 2) g += PI;
      if (!libero(p[0], p[1], Math.abs(Math.cos(g)) * w + 14, Math.abs(Math.sin(g)) * w + 14)) continue; (visti[n.t] = visti[n.t] || []).push(p);
      x.save(); x.translate(...p); x.rotate(g); x.strokeText(n.t, 0, 0); x.fillText(n.t, 0, 0); x.restore();
    }
    if (C.dist < 300) { x.font = '600 11px Inter,sans-serif'; x.fillStyle = '#6b4f1e'; x.lineWidth = 3.5; for (const n of S.mondo.civici) { if (Math.hypot(n.p[0] - C.t[0], n.p[1] - C.t[2]) > 180) continue; const p = proietta([n.p[0], 6, n.p[1]]); if (p && libero(p[0], p[1], x.measureText(n.t).width + 8, 13)) { x.strokeText(n.t, ...p); x.fillText(n.t, ...p); } } }
  } else if (S.ed && S.te && !C.volo) {       // misure della casa, sui due lati verso chi guarda
    const { c, u, v, du, dv } = S.te.q, e = occhio(), lato = (a, b, da, db) => {
      const s = (a[0] * (e[0] - c[0]) + a[1] * (e[2] - c[1])) > 0 ? 1 : -1, k = s * (da + 1.5), o = [c[0] + a[0] * k, c[1] + a[1] * k], P = proietta([o[0] - b[0] * db, .05, o[1] - b[1] * db]), Q = proietta([o[0] + b[0] * db, .05, o[1] + b[1] * db]); if (!P || !Q) return;
      const L = Math.hypot(P[0] - Q[0], P[1] - Q[1]); if (L < 60) return; const nx = (Q[1] - P[1]) / L * 5, ny = -(Q[0] - P[0]) / L * 5;
      x.beginPath(); x.moveTo(...P); x.lineTo(...Q); for (const z of [P, Q]) { x.moveTo(z[0] - nx, z[1] - ny); x.lineTo(z[0] + nx, z[1] + ny); } if (F.vista > .5) { x.strokeStyle = 'rgba(20,16,8,.45)'; x.lineWidth = 3.5; x.stroke(); x.strokeStyle = '#fff'; x.lineWidth = 1.5; } else { x.strokeStyle = 'rgba(90,70,35,.75)'; x.lineWidth = 1; } x.stroke();
      const t = 'circa ' + nr(Math.round(db * 4) / 2, 1) + ' m', m = [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2]; x.font = '500 11px Inter,sans-serif'; const w = x.measureText(t).width + 18;
      m[0] = chiudi(m[0], w / 2 + 6, G.W - w / 2 - (m[1] > G.H - (G.W < 520 ? 150 : 72) ? 62 : 6)); x.fillStyle = 'rgba(255,255,255,.94)'; x.beginPath(); x.roundRect(m[0] - w / 2, m[1] - 11, w, 22, 11); x.fill(); x.fillStyle = '#3c3424'; x.fillText(t, m[0], m[1] + .5); };
    lato(v, u, dv, du); lato(u, v, du, dv);
  }
  // nord
  const q = [G.W - 34, G.H - 40 - (G.W < 520 ? 74 : 0)], a = -C.yaw; x.save(); x.translate(...q); x.beginPath(); x.arc(0, 0, 16, 0, 7); x.fillStyle = 'rgba(255,255,255,.88)'; x.fill(); x.rotate(PI + C.yaw); x.rotate(PI);
  x.beginPath(); x.moveTo(0, -11); x.lineTo(4, 1); x.lineTo(-4, 1); x.closePath(); x.fillStyle = '#8a6a30'; x.fill(); x.font = '600 8px Inter,sans-serif'; x.fillText('N', 0, 7); x.restore();
}

/* ---------- mani: trascina, pizzica, tocca ---------- */
const dita = new Map(); let gesto = null;
function collega() {
  const pos = e => { const r = cornice.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cornice.addEventListener('pointerdown', e => {
    if (e.target.closest('button,a,.fv-manca') || !S.mondo) return; C.volo = null; dita.set(e.pointerId, pos(e)); try { cornice.setPointerCapture(e.pointerId); } catch { /* puntatore gia' finito */ }
    const l = [...dita.values()]; gesto = { mosso: dita.size > 1 ? 99 : 0, d: l.length > 1 ? Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]) : 0, z: C.dist }; G.attivo = true;
  });
  cornice.addEventListener('pointermove', e => {
    const a = dita.get(e.pointerId); if (!a || !gesto) return; const b = pos(e), dx = b[0] - a[0], dy = b[1] - a[1]; dita.set(e.pointerId, b); gesto.mosso += Math.abs(dx) + Math.abs(dy);
    if (dita.size > 1) { const l = [...dita.values()], d = Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]); if (gesto.d) zoom(gesto.z * gesto.d / Math.max(20, d)); return; }
    if (gesto.mosso < 5) return;
    if (S.modo === 'scegli') { const k = C.dist * 2 * Math.tan(C.fov / 2) / G.H, s = Math.sin(C.yaw), c = Math.cos(C.yaw), f = dy * k / Math.sin(C.pit); C.t = [C.t[0] - dx * k * c - f * s, C.t[1], C.t[2] + dx * k * s - f * c]; }
    else { C.yaw -= dx * .008; if (e.pointerType === 'mouse') C.pit = chiudi(C.pit + dy * .006, .16, 1.45); }
    ridisegna();
  });
  const fine = e => {
    if (!dita.delete(e.pointerId)) return; const g = gesto; if (dita.size) return; gesto = null;
    if (e.type === 'pointerup' && g && g.mosso < 6 && S.modo === 'scegli') { const b = tocca(...pos(e)); if (b) seleziona(b, false, puntoSu(b, ...pos(e))); else segnaPunto(terra(...pos(e))); return; }
    if (e.type === 'pointerup' && g && g.mosso < 6 && S.modo === 'casa' && S.ed.nuova && tocca(...pos(e), true) !== S.ed) { sposta(terra(...pos(e))); return; }
    if (S.modo === 'scegli') altraZona();
  };
  cornice.addEventListener('pointerup', fine); cornice.addEventListener('pointercancel', fine);
  cornice.addEventListener('pointerleave', () => { if (!dita.size) G.attivo = false; });
  // la rotella ingrandisce solo dopo un clic sul 3D: chi scorre la pagina non resta intrappolato
  cornice.addEventListener('wheel', e => { if (!G.attivo || !S.mondo) return; e.preventDefault(); zoom(C.dist * Math.exp(chiudi(e.deltaY, -120, 120) * .0022)); }, { passive: false });
  cornice.addEventListener('keydown', e => {
    if (e.target !== cornice || !S.mondo) return; const t = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (t) { e.preventDefault(); if (S.modo === 'scegli') { C.t = [C.t[0] - t[0] * 18, 0, C.t[2] - t[1] * 18]; altraZona(); } else { C.yaw += t[0] * .12; C.pit = chiudi(C.pit + t[1] * .08, .16, 1.45); } ridisegna(); }
    else if (e.key === '+' || e.key === '-') zoom(C.dist * (e.key === '+' ? .85 : 1.18));
    else if (e.key === 'Enter' && S.modo === 'scegli') { const b = tocca(G.W / 2, G.H / 2); if (b) seleziona(b); else segnaPunto([C.t[0], C.t[2]]); }
  });
  $('fv-piu').addEventListener('click', () => vola({ dist: limiti(C.dist * .72) }, 300)); $('fv-meno').addEventListener('click', () => vola({ dist: limiti(C.dist * 1.38) }, 300));
}
const limiti = d => S.modo === 'scegli' ? chiudi(d, 70, 420) : chiudi(d, 22, 260);
function zoom(d) { C.dist = limiti(d); ridisegna(); }
let tz = 0;
function altraZona() {
  clearTimeout(tz); tz = setTimeout(async () => {
    const m = S.mondo; if (!m || m.finto || S.modo !== 'scegli' || (S.zona && Math.hypot(C.t[0] - S.zona[0], C.t[2] - S.zona[1]) < 70)) return;
    try { await caricaAttorno(m, C.t[0], C.t[2], RAGGIO); if (S.mondo === m && S.modo === 'scegli') { faiCitta(); stendiFoto(); } } catch { dici('Non riesco a scaricare questa parte della mappa. Riprova fra poco.'); }
  }, 160);
}

/* ======================= stato e passi ======================= */
const S = { mondo: null, modo: '', ed: null, te: null, falde: [], zona: null, segno: false, nome: '', tetto: { tipo: 'falde', giro: 0, incl: 18, da: '' }, leggo: false, n: 0, voluti: 0, auto: true, max: 0,
  consumi: IPOTESI.consumi, batteria: 0, prezzo: IPOTESI.prezzo, vendita: IPOTESI.vendita, detrazione: IPOTESI.detrazione, costo: null, rese: new Map(), errore: false };
const sez = $('fotovoltaico');
const dici = (t, tipo = '') => { const m = $('fv-msg'); m.textContent = t; m.dataset.tipo = tipo; };
let giroRichiesta = 0;
const ESEMPIO = { nome: 'Esempio · scuola a Nettuno', punto: [41.4618286, 12.6640223] }, prova = m => m.finto || m.esempio;

export async function avvia(cosa, dato) {
  const g = ++giroRichiesta, vecchio = () => g !== giroRichiesta;
  if (!S.collegato) { S.collegato = true; collega(); comandi(); }
  $('fv-esiti').replaceChildren();
  try {
    S.manca = '';
    if (cosa === 'esempio') {           // una scuola pubblica vera; se le mappe non rispondono, la casa inventata
      dici('Apro l’esempio…'); cornice.classList.add('carica'); let m = nuovoMondo(...ESEMPIO.punto); m.esempio = true; S.nome = ESEMPIO.nome;
      try { await caricaAttorno(m, 0, 0, RAGGIO); } catch { m = mondoEsempio(); S.nome = 'Esempio · casa inventata'; }
      if (!vecchio()) await entra(m, true); return;
    }
    if (cosa === 'qui') {
      if (!navigator.geolocation) { dici('Questo browser non dà la posizione: scrivi l’indirizzo.', 'ko'); return; }
      dici('Chiedo la posizione al tuo dispositivo…');
      const p = await new Promise((ok, no) => navigator.geolocation.getCurrentPosition(ok, no, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 })).catch(() => null);
      if (vecchio()) return; if (!p) { dici('Posizione non disponibile: controlla il permesso del browser, oppure scrivi l’indirizzo.', 'ko'); return; }
      await apriLuogo({ nome: 'La tua posizione', lat: p.coords.latitude, lon: p.coords.longitude, esatto: p.coords.accuracy <= 15 }, vecchio); return;
    }
    const q = String(dato || '').trim(), k = q.match(/^(-?\d{1,2}[.,]\d{3,})\s*[,; ]\s*(-?\d{1,3}[.,]\d{3,})$/);
    if (k) { await apriLuogo({ nome: 'Punto scelto', lat: +k[1].replace(',', '.'), lon: +k[2].replace(',', '.'), esatto: true }, vecchio); return; }
    if (q.length < 4) { dici('Scrivi via, civico e comune.', 'ko'); $('fv-q').focus(); return; }
    dici('Cerco l’indirizzo…');
    const { luoghi, manca } = await chiama('cerca', { q }); if (vecchio()) return; S.manca = manca || '';
    if (!luoghi.length) { dici('Non trovo questo indirizzo. Prova con via e comune, senza abbreviazioni.', 'ko'); return; }
    if (luoghi.length === 1) { await apriLuogo(luoghi[0], vecchio); return; }
    dici('Ci sono più luoghi con questo nome. Qual è il tuo?');
    $('fv-esiti').replaceChildren(...luoghi.map(l => { const b = document.createElement('button'); b.type = 'button'; b.className = 'fv-esito'; b.textContent = l.nome; b.addEventListener('click', () => { const h = ++giroRichiesta; $('fv-esiti').replaceChildren(); apriLuogo(l, () => h !== giroRichiesta).catch(guasto); }); return b; }));
  } catch (e) { if (!vecchio()) guasto(e); }
}
function guasto(e) { cornice.classList.remove('carica'); dici(e && e.stato === 429 ? 'Troppe richieste di fila: riprova fra un minuto.' : 'Il servizio delle mappe non risponde in questo momento. Riprova fra poco.', 'ko'); }

async function apriLuogo(l, vecchio) {
  if (!(l.lat > 35.2 && l.lat < 47.3 && l.lon > 6.4 && l.lon < 18.8)) { dici('Per ora la funzione copre solo l’Italia.', 'ko'); return; }
  dici('Costruisco il quartiere in 3D…'); cornice.classList.add('carica');
  if (l.esatto) S.manca = ''; const m = nuovoMondo(l.lat, l.lon); await caricaAttorno(m, 0, 0, RAGGIO); if (vecchio()) return;
  for (const [t, la, lo] of l.numeri || []) { const [x, y] = merc(la, lo), p = [(x - m.mx) * m.k, (y - m.my) * m.k]; if (!m.civici.some(c => c.t === String(t) && Math.hypot(c.p[0] - p[0], c.p[1] - p[1]) < 40)) m.civici.push({ p, t: String(t) }); }   // gli altri civici ufficiali della via
  S.nome = l.nome; S.vicina = !l.esatto && !S.manca; await entra(m, !S.manca, l.esatto ? 20 : 150);
}
async function entra(m, diretto, entro = 25) {
  if (!apri3d()) { cornice.classList.remove('carica'); dici('Questo browser non riesce a mostrare il 3D. Provalo da un altro dispositivo, oppure scrivici.', 'ko'); return; }
  S.mondo = m; S.ed = null; S.punto = null; S.segno = !m.finto; C.t = [0, 0, 0]; C.volo = null;
  sez.classList.add('vivo'); cornice.classList.remove('carica'); cornice.tabIndex = 0;
  let b = null;
  /* La casa dell'indirizzo: i civici ufficiali cadono a 1-6 metri dal loro edificio (Aprilia, 16/12/2026), quindi oltre 20 metri la casa non e'
     in mappa e prendere la piu' vicina vorrebbe dire prendere il vicino. Eccezione la campagna: civico al cancello e una casa sola attorno.
     Box e tettoie contano solo se non c'e' altro. */
  if (diretto) {
    const l = m.edifici.filter(e => e.a >= 18).map(e => ({ e, d: dentro([0, 0], e.r) ? (e.a < 30 ? 6 : -1) : distanza([0, 0], e.r) + (e.a < 45 ? 14 : 0) })).sort((x, y) => x.d - y.d), k = l[0], altra = k && l.find(x => x.e.a >= 45 && Math.hypot(x.e.c[0] - k.e.c[0], x.e.c[1] - k.e.c[1]) > 25);
    if (k && (k.d <= entro + (k.e.a < 45 ? 14 : 0) || k.d < 70 && k.e.a >= 45 && (!altra || altra.d > k.d + 30))) b = k.e;
  }
  S.vuoto = diretto && !b;
  if (b) { Object.assign(C, { yaw: 0, pit: 1.05, dist: 170 }); await seleziona(b, true, [0, 0]); }
  else { scegli(); mancaCasa(); }
  stendiFoto();
  if (innerWidth < 900) cornice.scrollIntoView({ behavior: FERMO ? 'auto' : 'smooth', block: 'center' });
}
function scegli() {
  S.modo = 'scegli'; S.ed = null; S.leggo = false; segnaPunto(null); giroRese++; sez.classList.add('scegli'); sez.classList.remove('calcolo', 'correggi', 'manca'); $('fv-dove').textContent = S.nome;
  cornice.style.touchAction = 'none'; C.yaw = 0; C.t = [C.t[0], 0, C.t[2]]; faiCitta(); stendiFoto(); vola({ yaw: 0, pit: 1.08, dist: 230 }, 700);
  invita();
}
function invita() {
  const senza = F.voluta && F.guasta ? 'La foto aerea di questa zona ora non risponde: resta la mappa disegnata. ' : '';
  if (sez.classList.contains('manca')) dici(senza + (S.manca ? `Il civico ${S.manca} non è ancora sulle mappe pubbliche: il segnaposto è indicativo. Carica il modello 3D della casa, oppure toccala se la riconosci dall’alto.` : S.vuoto || S.punto ? 'Qui sulla mappa non c’è ancora una casa. Carica il suo modello 3D, oppure tocca la casa giusta se la riconosci.' : 'Se la tua casa manca, carica il suo modello 3D. Se invece la riconosci dall’alto, toccala.'), 'ok');
  else dici(senza + 'Tocca la tua casa: al tetto pensiamo noi. Trascina per spostarti.', 'ok');
}
// la casa non c'e' sulle mappe: si chiede il modello 3D
function mancaCasa() {
  if (!S.mondo || S.modo !== 'scegli') return; $('fv-manca-t').textContent = S.punto ? 'La casa sta qui?' : S.manca ? `Il civico ${S.manca} non c’è ancora` : S.vuoto ? 'Qui la casa non c’è ancora' : 'La tua casa non c’è?'; sez.classList.add('manca'); invita(); ridisegna();
}
/* Nei centri la mappa disegna l'isolato intero come un edificio solo: si tiene la parte davanti al civico, 18 x 14 metri
   dal fronte strada verso l'interno. Chi vuole tutto l'edificio ha il pulsante. */
const ISOLATO = 700;
function parte(b, p) {
  if (b.nuova || b.di || b.intero || !p || b.a < ISOLATO || prova(S.mondo)) return b; let k = 1e9, g = null;
  for (let i = 0, r = b.r, n = r.length; i < n; i++) { const A = r[i], B = r[(i + 1) % n], l = Math.hypot(B[0] - A[0], B[1] - A[1]); if (l < 7) continue; const d = distanza(p, [A, B]); if (d < k) { k = d; g = { A, l, u: [(B[0] - A[0]) / l, (B[1] - A[1]) / l] }; } }
  if (!g) return b; const { A, l, u } = g, n = [-u[1], u[0]], s = (p[0] - A[0]) * u[0] + (p[1] - A[1]) * u[1], x = l < 18 ? l / 2 : chiudi(s, 9, l - 9), fondo = k > 12 && dentro(p, b.r) ? k : 7, c = [A[0] + u[0] * x + n[0] * fondo, A[1] + u[1] * x + n[1] * fondo], f = { c, u, a: Math.min(9, l / 2), b: 7 };
  const q = v => [(v[0] - c[0]) * u[0] + (v[1] - c[1]) * u[1], (v[0] - c[0]) * n[0] + (v[1] - c[1]) * n[1]]; let r = b.r; for (const t of [v => q(v)[0] - f.a, v => -q(v)[0] - f.a, v => q(v)[1] - f.b, v => -q(v)[1] - f.b]) r = taglia(r, t);
  r = pulisci(r); if (r.length < 3) return b; if (area(r) < 0) r.reverse(); const a = Math.abs(area(r)); if (a < 60) return b;
  return { r, buchi: b.buchi.filter(h => h.every(v => dentro(v, r))), h: b.h, h0: 0, c: centro(r), a, di: b, finestra: { ...f, a: f.a + .03, b: f.b + .03 } };
}
async function seleziona(b, primo, punto) {
  if (b.a < 18) { dici('È troppo piccolo per un impianto: tocca l’edificio principale.', 'ko'); if (!primo) return; }
  b = parte(b, punto);
  const t = S.tetto = b.letto ? { ...b.letto } : { tipo: b.nuova ? 'falde' : 'piano', giro: 0, incl: 18, da: '' };
  S.ed = b; S.modo = 'casa'; S.auto = true; S.costo = null; $('fv-costo').value = ''; S.leggo = !b.nuova && !b.letto;
  sez.classList.remove('scegli', 'manca', 'correggi'); sez.classList.add('calcolo'); cornice.style.touchAction = 'pan-y'; $('fv-dove').textContent = S.nome;
  ricalcolaTetto(); faiCitta(); inquadra(); stendiFoto();
  if (S.leggo) {
    const vivo = () => S.ed === b && S.tetto === t, usa = l => { if (!vivo()) return; S.leggo = false; if (t.mano) return; Object.assign(t, l); b.letto = { ...l }; if (l.h) { b.h = l.h; b.t = null; if (b.di) faiCitta(); } ricalcolaTetto(); inquadra(); };
    mostra(); dici('Casa trovata. Leggo le falde del tetto…', 'ok'); usa(await leggiTetto(b, vivo, l => { if (!vivo() || t.mano) return; usa(l); racconta(); prendiRese(); })); if (!vivo()) return;
  }
  racconta(); await prendiRese();
}
/* ---------- il tetto si legge da solo: prima il rilievo laser, poi la foto; chi usa la pagina puo' solo correggere ---------- */
const COMUNE = 18, pausa = ms => new Promise(r => setTimeout(r, ms));
// le quote si chiedono a gruppi di 16 punti sparsi su tutta la casa: se un gruppo non torna, gli altri bastano quasi sempre
async function altezze(lat, lon, p) {
  const n = p.length / 2, g = Math.ceil(n / 16), l = Array.from({ length: g }, () => []), tutte = Array(n).fill(null); for (let i = 0; i < n; i++) l[i % g].push(i); let ok = false;
  await Promise.all(l.map(async k => { try { const r = await chiama('tetto', { lat, lon, p: k.flatMap(i => [p[2 * i], p[2 * i + 1]]) }, false, 40000); if (r.q) { ok = true; k.forEach((i, j) => { tutte[i] = r.q[j]; }); } } catch { /* bastano gli altri */ } }));
  return ok ? tutte : null;
}
async function leggiTetto(b, vivo, dopo) {
  const m = S.mondo, q = b.q || (b.q = rettangolo(b.r)), buono = p => dentro(p, b.r) && !b.buchi.some(k => dentro(p, k)) && distanza(p, b.r) > .5, ipotesi = { tipo: b.a > 380 || b.h > 13 ? 'piano' : 'falde', giro: 0, incl: COMUNE, da: '' };
  if (m.finto) return ipotesi; const pt = puntiLaser(q, buono), misura = l => ({ tipo: l.tipo, giro: l.giro, incl: l.incl, h: l.h, da: 'laser' });
  const laser = pt.length < 8 ? Promise.resolve(null) : (async () => {
    const [lat, lon] = latlon(m, b.c), terra = (b.di ? [...puntiTerra(q), ...puntiTerra(b.di.q || (b.di.q = rettangolo(b.di.r)))].filter(p => !dentro(p, b.di.r) && Math.hypot(p[0] - b.c[0], p[1] - b.c[1]) < 110).slice(0, 10) : puntiTerra(q)), p = [...pt, ...terra].flatMap(p => [Math.round((p[0] - b.c[0]) * 10), Math.round((p[1] - b.c[1]) * 10)]);
    const quote = await altezze(+lat.toFixed(5), +lon.toFixed(5), p); return quote ? daQuote(q, pt.map((p, i) => [p[0], p[1], quote[i]]), quote.slice(pt.length)) : null;
  })().catch(() => null);
  let l = await Promise.race([laser, pausa(9000).then(() => 'tardi')]); if (l && l !== 'tardi' && !incerto(l)) return misura(l);
  const f = await fotoPronta(vivo, l && l !== 'tardi' && l.sicuro >= .6 ? 5000 : 16000) ? daFoto(q, buono, coloreFoto) : null;
  if (l === 'tardi') { if (f) { laser.then(l => { if (l) dopo(misura(insieme(l, f))); }); return { tipo: f.tipo, giro: f.giro, incl: COMUNE, da: 'foto' }; } l = await laser; }      // il laser tarda: intanto la foto, poi si corregge
  return l ? misura(insieme(l, f)) : f ? { tipo: f.tipo, giro: f.giro, incl: COMUNE, da: 'foto' } : ipotesi;
}
async function fotoPronta(vivo, ms) { for (const t0 = performance.now(); vivo() && performance.now() - t0 < ms; await pausa(200)) { if (!F.voluta || !G.gl || F.guasta) return false; if (F.lum && F.fineSu && F.mondo === S.mondo && !cornice.classList.contains('foto')) return true; } return false; }
function coloreFoto(p) { const R0 = F.lumR, s = R0[2] * 2048, i = Math.round((p[0] + F.sposta[0] - R0[0]) * s), j = Math.round((p[1] + F.sposta[1] - R0[1]) * s); if (i < 0 || j < 0 || i > 2047 || j > 2047) return null; const o = (j * 2048 + i) * 4; return [F.rgb[o], F.rgb[o + 1], F.rgb[o + 2]]; }
const forma = t => ({ falde: 'due falde', padiglione: 'a padiglione', una: 'una falda', piano: 'piano' })[t.tipo];
function racconta() {                  // che cosa abbiamo trovato, in una riga
  const b = S.ed, t = S.tetto, n = S.falde.length;
  if (b.modello) { dici(n ? `Modello caricato: ${n > 1 ? `ho trovato ${n} falde adatte` : 'ho trovato una falda adatta'}. Ora girala come sta davvero, e per spostarla tocca il terreno.` : 'Modello caricato, ma non trovo falde adatte ai pannelli. Se la casa è coricata premi «Raddrizza»; se guarda a nord, girala.', n ? 'ok' : 'ko'); return; }
  if (b.nuova) { dici('Casa tipo aggiunta. Regola misure, piani e rotazione; per spostarla tocca il terreno.', 'ok'); return; }
  const tetto = t.da === 'laser' ? `Tetto misurato dal laser: ${forma(t)}${t.tipo === 'piano' ? '' : ', pendenza ' + t.incl + '°'}.` : t.da === 'foto' ? `Tetto letto dalla foto aerea: ${forma(t)}.` : `Qui non trovo né il rilievo né la foto: ho ipotizzato un tetto ${forma(t)}.`;
  dici((prova(S.mondo) ? 'Questo è un esempio: poi prova con casa tua. ' : S.vicina ? 'Senza civico ho preso la casa più vicina: scrivi anche il numero per trovare la tua. ' : 'Casa trovata. ') + tetto + (b.di ? ' Qui la mappa unisce tutto l’isolato: ho preso la parte davanti al civico.' : prova(S.mondo) || S.vicina ? '' : ' Non è la tua? Premi «Cambia casa».'), 'ok');
}
/* ---------- la casa che su mappe e foto non c'e' ancora: il modello 3D di chi la possiede, oppure un volume semplice ---------- */
function segnaPunto(p) { S.punto = p; ridisegna(); if (p) mancaCasa(); }
function versoStrada(m, p) {           // direzione della strada piu' vicina, altrimenti della casa piu' vicina
  let k = 70, g = null; for (const s of m.strade) if (s.l > 3) for (let i = 1; i < s.p.length; i++) { const a = s.p[i - 1], b = s.p[i], d = distanza(p, [a, b]); if (d < k && Math.hypot(b[0] - a[0], b[1] - a[1]) > .5) { k = d; g = Math.atan2(b[1] - a[1], b[0] - a[0]); } }
  if (g !== null) return g; let e = null; k = 1e9; for (const b of m.edifici) if (!b.nuova) { const d = Math.hypot(b.c[0] - p[0], b.c[1] - p[1]); if (d < k) { k = d; e = b; } }
  const q = e && (e.q || (e.q = rettangolo(e.r))); return q ? Math.atan2(q.u[1], q.u[0]) : 0;
}
function postoLibero(m, p) {           // il punto libero piu' vicino: fuori dalla strada e dalle altre case
  const ok = c => !m.strade.some(s => s.p.some((b, i) => i && distanza(c, [s.p[i - 1], b]) < s.l / 2 + 8.5)) && !m.edifici.some(b => !b.nuova && Math.hypot(b.c[0] - c[0], b.c[1] - c[1]) < 120 && (dentro(c, b.r) || distanza(c, b.r) < 9));
  for (let r = 0; r <= 70; r += 2.5) for (let k = 0; k < (r ? 20 : 1); k++) { const c = [p[0] + r * Math.cos(k * PI / 10), p[1] + r * Math.sin(k * PI / 10)]; if (ok(c)) return c; } return p;
}
const addosso = (a, b) => a.some(p => dentro(p, b)) || b.some(p => dentro(p, a)) || a.some((p, i) => b.some((q, j) => incrocia(p, a[(i + 1) % a.length], q, b[(j + 1) % b.length])));
function modella(e) {                  // dalle misure alla sagoma; gli edifici vecchi li' sotto spariscono. Dice se il quartiere e' cambiato
  const g = e.base + e.giro * R, c = Math.cos(g), s = Math.sin(g), a = e.largo / 2, b = e.fondo / 2, k = e.scala, m = e.modello; let cambia = false;
  e.r = (m ? m.r.map(p => [p[0] * k, p[1] * k]) : [[-a, -b], [a, -b], [a, b], [-a, b]]).map(([x, z]) => [e.c[0] + c * x - s * z, e.c[1] + s * x + c * z]); if (area(e.r) < 0) e.r.reverse();
  e.a = Math.abs(area(e.r)); e.h = m ? m.alto * k : e.piani * 3.1; e.q = e.t = null; const sotto = allarga(e.r, -.8);
  for (const v of S.mondo.edifici) if (v !== e) { const via = Math.hypot(v.c[0] - e.c[0], v.c[1] - e.c[1]) < 130 && addosso(v.r, sotto); if (via !== !!v.via) { v.via = via; cambia = true; } }
  return cambia;
}
// il modello 3D: si legge sul dispositivo, si mette in piedi e in metri, si appoggia dove sta la casa, parallelo alla strada
let letture = 0;
async function caricaModello(files) {
  const m = S.mondo, g = ++letture; if (!m || !files.length) return; dici('Leggo il modello 3D…'); cornice.classList.add('carica');
  try {
    const M = S.M = await import('./modello.js?v=1'), file = await M.leggi(files); if (g !== letture || S.mondo !== m) return;
    await pausa(30); const pronto = M.casa(file, file.su); if (!pronto) throw Object.assign(new Error('Nel file non riconosco una casa: controlla che il modello abbia il tetto.'), { detto: true });
    const qui = S.ed ? S.ed.c : S.punto || null, vecchia = S.ed && !S.ed.nuova ? S.ed : null; m.edifici = m.edifici.filter(b => !b.nuova); for (const b of m.edifici) b.via = false;
    const e = { nuova: true, buchi: [], h0: 0, modello: pronto, file, scala: 1, giro: 0, c: qui || postoLibero(m, [C.t[0], C.t[2]]) };
    const q = vecchia && (vecchia.q || rettangolo(vecchia.r)), strada = q ? Math.atan2(q.u[1], q.u[0]) : versoStrada(m, e.c), lq = rettangolo(pronto.r), mio = Math.atan2(lq.u[1], lq.u[0]);
    e.base = strada - mio; while (e.base > PI / 4) e.base -= PI / 2; while (e.base < -PI / 4) e.base += PI / 2;       // il giro piu' piccolo che lo allinea
    m.edifici.push(e); S.ed = null; S.modo = 'scegli'; modella(e); await seleziona(e);
  } catch (x) { if (g === letture) dici(x && x.detto ? x.message : 'Non riesco a leggere questo file. Prova a esportare la casa in GLB oppure OBJ.', 'ko'); }
  finally { if (g === letture) cornice.classList.remove('carica'); $('fv-file').value = ''; }
}
function raddrizza() {                 // il modello e' coricato: lo si gira di un quarto finche' sta in piedi
  const e = S.ed; if (!e || !e.modello || !S.M) return; const l = S.M.GIRI, su = l[(l.indexOf(e.modello.su) + 1) % l.length], p = S.M.casa(e.file, su); if (!p) return; e.modello = p; e.scala = 1; rimodella(); inquadra(); racconta();
}
function aggiungi() {
  const m = S.mondo; if (!m || S.modo !== 'scegli') return; const qui = [C.t[0], C.t[2]]; let e = m.edifici.find(b => b.nuova), p = S.punto; if (e && e.modello) { m.edifici = m.edifici.filter(b => b !== e); p = p || e.c; e = null; }
  if (!e) { e = { nuova: true, buchi: [], h0: 0, largo: 12, fondo: 10, piani: 2, giro: 0 }; p = p || postoLibero(m, qui); m.edifici.push(e); }
  else if (!p && Math.hypot(e.c[0] - qui[0], e.c[1] - qui[1]) > 60) p = postoLibero(m, qui);
  if (p) { e.c = p; e.base = versoStrada(m, p); e.giro = 0; } modella(e); seleziona(e);
}
function sposta(p) {
  const e = S.ed; if (!p || Math.hypot(p[0] - e.c[0], p[1] - e.c[1]) > 150) return; e.c = p; if (!e.giro) e.base = versoStrada(S.mondo, p);
  rimodella(); vola({ t: [p[0], C.t[1], p[1]] }, 500); stendiFoto();
}
function rimodella() { if (modella(S.ed)) faiCitta(); ricalcolaTetto(); rimanda(); }
function inquadra() {
  const f = S.falde[0], q = S.te.q, n = f ? f.dir : [0, 1], g = Math.max(q.du, q.dv * 1.2, 5);
  vola({ t: [q.c[0], S.te.h * .55, q.c[1]], yaw: Math.atan2(n[0], n[1]) + .55, pit: .62, dist: chiudi((g * (G.W < G.H * 1.15 ? 5.6 : 4.7) + S.te.h) * (S.mondo.finto || !F.voluta ? 1 : 1.22), 26, 250) });
}
function ricalcolaTetto() {
  S.te = faiTetto(S.ed, S.tetto); S.falde = faiFalde(S.ed, S.te, S.tetto.tipo, S.tetto.giro);
  S.max = Math.min(44, S.falde.reduce((s, f) => s + f.max, 0)); assegna();
}
const resaDi = f => S.rese.get(chiaveResa(f));
const chiaveResa = f => { const [la, lo] = S.dove(); return la.toFixed(3) + '/' + lo.toFixed(3) + '/' + f.id; };
S.dove = () => S.mondo.finto ? [S.mondo.lat, S.mondo.lon] : latlon(S.mondo, S.ed.c);
function assegna() {                  // quanti moduli su ogni falda: prima la meglio esposta
  if (S.auto) { const f = S.falde[0], r = f && resaDi(f), y = r ? r.anno : 1300; S.n = Math.round(S.consumi * 1.5 / y / IPOTESI.modulo.kw); S.voluti = S.n = chiudi(S.n, 6, 40); }
  S.n = chiudi(S.voluti, Math.min(1, S.max), S.max); let resto = S.n;
  for (const f of S.falde) { const k = Math.min(resto, f.max); f.n = k; resto -= k; }
  // un ultimo gruppo di uno o due moduli su un'altra falda non ha senso elettrico: se si puo', si bilancia
  const usate = S.falde.filter(f => f.n); const ult = usate[usate.length - 1]; if (usate.length > 1 && ult.n < 3 && ult.max >= 3) { const d = 3 - ult.n; if (usate[0].n - d >= 3) { usate[0].n -= d; ult.n += d; } }
  if (G.gl && S.ed) faiCasa();
}
let tr = 0, giroRese = 0;
function rimanda() { clearTimeout(tr); tr = setTimeout(prendiRese, 320); mostra(); }
async function prendiRese() {          // un singhiozzo del simulatore si riprova una volta da soli
  const g = ++giroRese; S.errore = false; let usate = S.falde.filter(f => f.n && !resaDi(f)); mostra();
  for (let k = 0; k < 2 && usate.length; k++) {
    try {
      const [lat, lon] = S.dove();
      await Promise.all(usate.map(async f => { const c = chiaveResa(f), q = { lat, lon, inclinazione: f.incl, aspetto: f.asp, libero: f.piano }, r = await chiama('resa', q).catch(async e => { if (e.stato === 429) throw e; await new Promise(k => setTimeout(k, 900)); return chiama('resa', q); }); S.rese.set(c, r); }));
    } catch { if (g === giroRese) { S.errore = true; mostra(); } return; }
    if (g !== giroRese) return; if (S.auto) assegna(); usate = S.falde.filter(f => f.n && !resaDi(f));
  }
  mostra();
}

/* ======================= conti ======================= */
// profilo tipo di una famiglia: quota dei consumi per ogni ora e per ogni mese
const ORE = [.55, .45, .42, .40, .40, .45, .70, .95, 1, .95, .95, 1, 1.15, 1.15, 1, .95, .95, 1.1, 1.35, 1.65, 1.75, 1.6, 1.25, .85], SORE = ORE.reduce((a, b) => a + b);
const MESI = [1.08, 1, .98, .92, .90, .98, 1.15, 1.10, .95, .92, .97, 1.05], SMESI = MESI.reduce((a, b) => a + b), GG = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const NOMI = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];
const TIPI = [[1.45, .4], [.95, .35], [.35, .25]];       // giorni sereni, misti, coperti (media 1)
function bilancio(mesi, lat) {        // quanta energia si usa in casa: ora per ora, giorno tipo di ogni mese
  const usata = [], kb = S.batteria * .9;
  for (let m = 0; m < 12; m++) {
    const n = GG.slice(0, m).reduce((a, b) => a + b, 0) + 15, dec = 23.44 * R * Math.sin(2 * PI * (n - 81) / 365), f = lat * R, rit = m > 2 && m < 10 ? 1.2 : .2, sole = [];
    for (let h = 0; h < 24; h++) sole.push(Math.max(0, Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos((h + .5 - 12 - rit) * 15 * R)) ** 1.15);
    const ss = sole.reduce((a, b) => a + b), gi = mesi[m] / GG[m], cg = S.consumi * MESI[m] / SMESI / GG[m]; let u = 0;
    for (const [k, q] of TIPI) {
      let carica = 0, ug = 0;
      for (let giro = 0; giro < 2; giro++) { ug = 0; for (let h = 0; h < 24; h++) { const p = gi * k * sole[h] / ss, c = cg * ORE[h] / SORE, d = Math.min(p, c) * .8; ug += d; let e = p - d, t = c - d; const in_ = Math.min(e * .95, kb - carica, 3); carica += in_; const out = Math.min(t / .95, carica, 3); carica -= out; ug += out * .95; } }
      u += Math.min(ug, gi * k) * q;
    }
    usata.push(Math.min(u, gi, cg * .95) * GG[m]);          // qualche giorno buio resta sempre
  }
  return usata;
}
const costoStimato = kw => Math.round((IPOTESI.costoFisso + IPOTESI.costoKw * kw + IPOTESI.costoBatteria * S.batteria) / 100) * 100;
function conti() {
  const usate = S.falde.filter(f => f.n), kw = S.n * IPOTESI.modulo.kw; if (S.leggo) return { kw, attesa: true }; if (!usate.length) return { vuoto: true };
  const rr = usate.map(resaDi); if (rr.some(r => !r)) return { kw, attesa: true };
  const mesi = Array.from({ length: 12 }, (_, m) => usate.reduce((s, f, i) => s + rr[i].mesi[m] * f.n * IPOTESI.modulo.kw, 0)), anno = mesi.reduce((a, b) => a + b);
  const usata = bilancio(mesi, S.dove()[0]), uso = usata.reduce((a, b) => a + b), ceduta = anno - uso, costo = S.costo ?? costoStimato(kw);
  const risp = uso * S.prezzo, vend = ceduta * S.vendita, detr = Math.min(costo, 96000) * S.detrazione / 100;
  let cassa = -costo, rientro = null, dopo25 = 0;
  for (let a = 1; a <= 25; a++) { const prima = cassa; cassa += (risp + vend) * (1 - IPOTESI.degrado) ** (a - 1) - IPOTESI.manutenzione + (a <= 10 ? detr / 10 : 0); if (rientro === null && cassa >= 0) rientro = a - 1 + -prima / (cassa - prima); dopo25 = cassa; }
  return { kw, mesi, anno, usata, uso, ceduta, costo, risp, vend, detr, rientro, dopo25, copre: Math.min(1, uso / S.consumi) };
}

/* ======================= pannello e disegni ======================= */
const MISURE = [['fv-largo', 'largo', ' m'], ['fv-fondo', 'fondo', ' m'], ['fv-piani', 'piani', ''], ['fv-ruota', 'giro', '°']], lungo = e => { const q = e.q || (e.q = rettangolo(e.r)); return 2 * q.du; };
const verso = a => ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ovest', 'ovest', 'nord-ovest'][Math.round((a + 180) / 45) % 8];
function mostra() {
  if (!S.ed) return; const c = S.conti = conti(), su = $('fv-side');
  const t = S.tetto; document.querySelectorAll('[data-tetto]').forEach(b => { const on = b.dataset.tetto === t.tipo; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  $('fv-gira').hidden = t.tipo === 'padiglione'; $('fv-r-incl').hidden = t.tipo === 'piano';
  $('fv-n').max = Math.max(1, S.max); $('fv-n').min = Math.min(1, S.max); $('fv-n').value = S.n; $('fv-n-v').textContent = S.n; $('fv-n').disabled = !S.max; $('fv-n-max').textContent = S.max ? 'ce ne stanno fino a ' + S.max : 'nessuna falda adatta';
  const e = S.ed, mo = !!e.modello; $('fv-mis').hidden = !e.nuova; $('fv-mio').hidden = !!e.nuova || prova(S.mondo); $('fv-tutto').hidden = !e.di; $('fv-dritto').hidden = !mo; $('fv-mis-t').textContent = mo ? 'Il tuo modello 3D' : 'Casa tipo'; $('fv-largo-t').textContent = mo ? 'Lato lungo' : 'Larghezza'; $('fv-largo').max = mo ? 60 : 30; for (const i of ['fv-fondo', 'fv-piani']) $(i).parentElement.hidden = mo;
  if (e.nuova) for (const [id, k, u] of MISURE) { const v = mo && k === 'largo' ? Math.round(lungo(e) * 2) / 2 : e[k]; if (v === undefined) continue; $(id).value = v; $(id + '-v').textContent = nr(v, v % 1 ? 1 : 0) + u; }
  $('fv-tetto').hidden = mo; $('fv-fonte-laser').hidden = t.da !== 'laser' || !!e.nuova; $('fv-tetto-t').textContent = S.leggo ? 'Leggo le falde del tetto…' : `Tetto ${forma(t)}${t.tipo === 'piano' ? '' : ', ' + t.incl + '°'} · ${t.mano ? 'corretto da te' : t.da === 'laser' ? 'misurato dal laser' : t.da === 'foto' ? 'letto dalla foto' + (t.tipo === 'piano' ? '' : ', pendenza tipica') : 'ipotizzato'}`; $('fv-correggi').hidden = S.leggo; $('fv-correggi').textContent = sez.classList.contains('correggi') ? 'Fatto' : 'Correggi';
  $('fv-incl').value = t.incl; $('fv-incl-v').textContent = t.incl + '°';
  su.classList.toggle('attesa', !!c.attesa && !S.errore); $('fv-riprova').hidden = !S.errore;
  const val = (id, v) => { $(id).textContent = v; };
  if (S.leggo) { for (const i of ['fv-kwh', 'fv-kwp', 'fv-ris', 'fv-ann']) val(i, '—'); val('fv-esposta', ''); $('fv-dett').hidden = true; return; }
  if (c.vuoto) { for (const i of ['fv-kwh', 'fv-kwp', 'fv-ris', 'fv-ann']) val(i, '—'); val('fv-esposta', e.nuova ? 'Qui i pannelli non ci stanno: il tetto guarda a nord o è troppo piccolo. Prova a ruotare la casa.' : 'Questo tetto guarda a nord oppure è troppo piccolo per i pannelli. Se non è così, premi «Correggi».'); $('fv-dett').hidden = true; return; }
  val('fv-kwp', nr(c.kw, c.kw % 1 ? 2 : 0).replace(/(,\d)0$/, '$1'));
  const ff = S.falde.filter(f => f.n); val('fv-esposta', ff.map(f => (ff.length > 1 ? f.n + ' a ' : 'Pannelli verso ') + verso(f.asp)).join(', ').replace(/, ([^,]*)$/, ' e $1') + (ff.every(f => f.piano) ? ', su cavalletti a 12°' : '') + ' · circa ' + nr(S.n * IPOTESI.modulo.w * IPOTESI.modulo.h) + ' m²');
  if (c.attesa) { if (S.errore) { for (const i of ['fv-kwh', 'fv-ris', 'fv-ann']) val(i, '—'); $('fv-dett').hidden = true; dici('Il simulatore della Commissione Europea non risponde. Premi «Riprova».', 'ko'); } return; }
  val('fv-kwh', nr(Math.round(c.anno / 10) * 10)); val('fv-ris', nr(Math.round((c.risp + c.vend) / 10) * 10)); val('fv-ann', c.rientro === null ? '25+' : nr(c.rientro, c.rientro < 9.95 ? 1 : 0));
  $('fv-dett').hidden = false; $('fv-costo').placeholder = nr(costoStimato(c.kw));
  grafico(c); schema(c); tabella(c);
}
function grafico(c) {
  const W = 400, H = 210, x0 = 34, y1 = 178, y0 = 14, mx = Math.max(...c.mesi), passo = [20, 50, 100, 200, 250, 500, 1000, 2000].find(p => mx / p <= 4) || 5000, top = Math.ceil(mx / passo) * passo, Y = v => y1 - (y1 - y0) * v / top, bw = (W - x0) / 12; let s = '';
  for (let v = 0; v <= top; v += passo) s += `<line x1="${x0}" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" stroke="#E6E1D8" stroke-width="1"/><text x="${x0 - 7}" y="${Y(v) + 3.5}" text-anchor="end">${nr(v)}</text>`;
  c.mesi.forEach((v, m) => {
    const x = x0 + m * bw + bw * .2, w = bw * .6, u = c.usata[m], yu = Y(u), yt = Y(v), r = Math.min(3, (yu - yt) / 2), alto = v - u > top * .015;
    s += `<g class="fv-mese" data-m="${m}" tabindex="0" role="img" aria-label="${NOMI[m]}: ${nr(v)} kWh prodotti, ${nr(u)} usati in casa"><rect x="${x0 + m * bw}" y="${y0}" width="${bw}" height="${y1 - y0}" fill="transparent"/>`
      + `<rect x="${x}" y="${yu}" width="${w}" height="${y1 - yu}" fill="var(--fv-uso)"/>` + (alto ? `<path d="M${x} ${yu - 1.5}V${yt + r}Q${x} ${yt} ${x + r} ${yt}H${x + w - r}Q${x + w} ${yt} ${x + w} ${yt + r}V${yu - 1.5}Z" fill="var(--fv-rete)"/>` : '') + `<text x="${x + w / 2}" y="${y1 + 16}" text-anchor="middle">${NOMI[m][0]}</text></g>`;
  });
  $('fv-graf').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Energia prodotta mese per mese, in kWh">${s}</svg><div class="fv-tip" hidden></div>`;
  const tip = $('fv-graf').querySelector('.fv-tip');
  $('fv-graf').querySelectorAll('.fv-mese').forEach(g => {
    const on = () => { const m = +g.dataset.m; tip.innerHTML = `<b>${NOMI[m]}</b><span>${nr(c.mesi[m])} kWh prodotti</span><span>${nr(c.usata[m])} usati in casa</span><span>${nr(c.mesi[m] - c.usata[m])} alla rete</span>`; tip.hidden = false; tip.style.left = chiudi((x0 + (m + .5) * bw) / W * 100, 16, 84) + '%'; };
    g.addEventListener('pointerenter', on); g.addEventListener('focus', on); g.addEventListener('pointerleave', () => { tip.hidden = true; }); g.addEventListener('blur', () => { tip.hidden = true; });
  });
  $('fv-copre').textContent = `L’impianto copre circa il ${nr(c.copre * 100)}% dei tuoi consumi: ${nr(Math.round(c.uso / 10) * 10)} kWh usati in casa, ${nr(Math.round(c.ceduta / 10) * 10)} ceduti alla rete.`;
}
function stringhe() { const o = []; for (const f of S.falde) if (f.n) { const k = Math.ceil(f.n / 14); for (let i = 0; i < k; i++) o.push({ n: Math.floor(f.n / k) + (i < f.n % k ? 1 : 0), v: verso(f.asp) }); } return o; }
function schema(c) {
  const st = stringhe(), inv = [2, 3, 4, 5, 6, 8, 10, 12, 15, 20].find(k => k >= c.kw * .85) || 20, tri = inv > 6, W = 400; let s = '', y = 8; const L = '#4A4335', O = '#8a6a30';
  const linea = (a, b, d, e) => `<line x1="${a}" y1="${b}" x2="${d}" y2="${e}" stroke="${L}" stroke-width="1.3"/>`, testo = (x, yy, t, k = '') => `<text x="${x}" y="${yy}" ${k}>${t}</text>`;
  const righe = st.slice(0, 4), xb = 226, y00 = y + 13;
  righe.forEach((q, i) => { const n = Math.min(q.n, 7), yy = y + i * 40; for (let k = 0; k < n; k++) { const x = 8 + k * 29; s += `<rect x="${x}" y="${yy}" width="23" height="26" rx="2" fill="#fff" stroke="${L}" stroke-width="1.2"/><path d="M${x} ${yy + 26}L${x + 23} ${yy}" stroke="${L}" stroke-width=".9"/>` + (k < n - 1 ? linea(x + 23, yy + 13, x + 29, yy + 13) : ''); } s += linea(8 + (n - 1) * 29 + 23, yy + 13, xb, yy + 13) + testo(236, yy + 11, `Stringa ${i + 1}: ${q.n} moduli`, 'class="b"') + testo(236, yy + 24, `450 W · verso ${q.v}` + (q.n < 4 ? ' · ottimizzatori' : '')); });
  if (st.length > 4) s += testo(236, y + 4 * 40 + 6, `e altre ${st.length - 4} stringhe`);
  y += righe.length * 40 + (st.length > 4 ? 14 : 0); const cx = 110; s += linea(xb, y00, xb, y + 2) + linea(xb, y + 2, cx, y + 2) + linea(cx, y + 2, cx, y + 16); y += 16;
  const blocco = (t, d, k = '') => { s += `<rect x="20" y="${y}" width="180" height="34" rx="4" fill="${k === 'o' ? '#F3E9D6' : '#fff'}" stroke="${k === 'o' ? O : L}" stroke-width="1.3"${k === 't' ? ' stroke-dasharray="4 3"' : ''}/>` + testo(110, y + 21, t, 'text-anchor="middle" class="b"') + d.map((z, i) => testo(212, y + (d.length > 1 ? 14 + i * 13 : 21), z)).join(''); y += 34; };
  const giu = () => { s += linea(cx, y, cx, y + 12); y += 12; };
  blocco('Quadro lato continua', ['Sezionatore e scaricatori (SPD)', 'uno per ogni stringa'], 't'); giu();
  const note = [tri ? 'Trifase, oltre i 6 kW (CEI 0-21)' : 'Monofase, fino a 6 kW (CEI 0-21)', `${Math.max(1, Math.min(st.length, 4))} ingress${st.length > 1 ? 'i' : 'o'} MPPT` + (S.batteria ? ' · ibrido' : '')];
  if (S.batteria) {                   // la batteria sta di fianco all'inverter ibrido, le note scendono sotto
    blocco(`Inverter ${inv} kW`, [], 'o'); s += linea(200, y - 17, 236, y - 17) + `<rect x="236" y="${y - 34}" width="156" height="34" rx="4" fill="#fff" stroke="${L}" stroke-width="1.3"/>` + testo(314, y - 13, `Batteria ${S.batteria} kWh`, 'text-anchor="middle" class="b"')
      + note.map((z, k) => testo(212, y + 15 + k * 13, z)).join('') + linea(cx, y, cx, y + 38); y += 38;
  } else { blocco(`Inverter ${inv} kW`, note, 'o'); giu(); }
  blocco('Quadro lato alternata', ['Magnetotermico differenziale', 'e scaricatore (SPD)'], 't'); giu();
  blocco('Contatore di produzione', [c.kw > 11.08 ? 'Protezione di interfaccia esterna' : 'Protezione di interfaccia nell’inverter']); giu();
  blocco('Quadro di casa', ['Consumi dell’abitazione']); giu();
  blocco('Contatore di scambio', ['Rete del distributore']); y += 6;
  $('fv-schema').innerHTML = `<svg viewBox="0 0 ${W} ${y}" role="img" aria-label="Schema elettrico di massima: ${st.length} stringhe, inverter da ${inv} kW">${s}</svg>`;
}
function tabella(c) {
  const r = (a, b, k = '') => `<div class="${k}"><dt>${a}</dt><dd>${b}</dd></div>`;
  $('fv-conti').innerHTML = r('Risparmio in bolletta', eur(c.risp) + ' l’anno') + r('Energia venduta', eur(c.vend) + ' l’anno') + r('Manutenzione', '− ' + eur(IPOTESI.manutenzione) + ' l’anno') + r(`Detrazione ${S.detrazione}% in 10 anni`, S.detrazione ? eur(c.detr / 10) + ' l’anno' : 'nessuna')
    + r('Spesa', eur(c.costo)) + r('Guadagno netto in 25 anni', (c.dopo25 < 0 ? '− ' : '') + eur(Math.abs(Math.round(c.dopo25 / 100) * 100)), 'tot');
}

/* ---------- comandi ---------- */
const aMano = () => { S.tetto.mano = true; S.leggo = false; };
function comandi() {
  $('fv-correggi').addEventListener('click', () => { sez.classList.toggle('correggi'); mostra(); });
  const file = () => $('fv-file').click(); $('fv-modello').addEventListener('click', file); $('fv-mio').addEventListener('click', file); $('fv-file').addEventListener('change', e => caricaModello([...e.target.files])); if (!TOCCO) $('fv-file').accept = '.glb,.gltf,.bin,.obj,.mtl,.stl,.zip,.jpg,.jpeg,.png';      // sul telefono niente filtro: iOS renderebbe grigi i file giusti
  cornice.addEventListener('dragover', e => { if (S.mondo) e.preventDefault(); }); cornice.addEventListener('drop', e => { if (!S.mondo) return; e.preventDefault(); caricaModello([...e.dataTransfer.files]); });
  $('fv-tutto').addEventListener('click', () => { const b = S.ed && S.ed.di; if (b) { b.intero = true; seleziona(b); } });
  $('fv-dritto').addEventListener('click', raddrizza); $('fv-manca-x').addEventListener('click', () => { sez.classList.remove('manca'); segnaPunto(null); invita(); }); $('fv-nonce').addEventListener('click', mancaCasa);
  document.querySelectorAll('[data-tetto]').forEach(b => b.addEventListener('click', () => { if (!S.ed) return; aMano(); S.tetto.tipo = b.dataset.tetto; S.tetto.giro = 0; ricalcolaTetto(); prendiRese(); }));
  $('fv-gira').addEventListener('click', () => { if (!S.ed) return; aMano(); S.tetto.giro++; ricalcolaTetto(); prendiRese(); });
  $('fv-foto').addEventListener('click', () => { if (F.voluta && F.guasta) F.chiave = ''; else F.voluta = !F.voluta; stendiFoto(); });
  $('fv-cambia').addEventListener('click', () => { S.manca = ''; if (prova(S.mondo)) { sez.classList.remove('vivo', 'calcolo'); S.mondo = null; S.ed = null; giroRichiesta++; dici(''); $('fv-q').focus(); $('fv-form').scrollIntoView({ behavior: FERMO ? 'auto' : 'smooth', block: 'center' }); return; } scegli(); });
  $('fv-nuova').addEventListener('click', aggiungi);
  for (const [id, k] of MISURE) $(id).addEventListener('input', e => { const b = S.ed; if (!b || !b.nuova) return; if (b.modello && k === 'largo') b.scala *= +e.target.value / lungo(b); else b[k] = +e.target.value; rimodella(); });
  $('fv-togli').addEventListener('click', () => { if (!S.ed || !S.ed.nuova) return; S.mondo.edifici = S.mondo.edifici.filter(b => b !== S.ed); for (const b of S.mondo.edifici) b.via = false; scegli(); mancaCasa(); });
  $('fv-n').addEventListener('input', e => { S.auto = false; S.voluti = +e.target.value; assegna(); rimanda(); });
  $('fv-incl').addEventListener('input', e => { aMano(); S.tetto.incl = +e.target.value; ricalcolaTetto(); rimanda(); });
  const num = (id, k, a, b, d) => $(id).addEventListener('input', e => { const v = parseFloat(String(e.target.value).replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); S[k] = Number.isFinite(v) ? chiudi(v, a, b) : d; if (k === 'consumi' && S.auto) assegna(); rimanda(); });
  num('fv-cons', 'consumi', 300, 60000, IPOTESI.consumi); num('fv-prezzo', 'prezzo', .05, 1.5, IPOTESI.prezzo); num('fv-vend', 'vendita', 0, .6, IPOTESI.vendita); num('fv-costo', 'costo', 500, 200000, null);
  $('fv-batt').addEventListener('change', e => { S.batteria = +e.target.value; mostra(); }); $('fv-detr').addEventListener('change', e => { S.detrazione = +e.target.value; mostra(); });
  $('fv-riprova').addEventListener('click', () => { dici(''); prendiRese(); });
  $('fv-chiedi').addEventListener('click', () => {
    const c = S.conti, t = $('f-messaggio'); if (!t) return;
    if (c && c.anno) t.value = `Vorrei uno studio per il fotovoltaico.\n${prova(S.mondo) ? '' : 'Casa: ' + S.nome + (S.ed.modello ? ' (casa non ancora sulle mappe, stima dal mio modello 3D)' : S.ed.nuova ? ` (casa nuova, non ancora sulle mappe: circa ${nr(S.ed.largo, 1)} × ${nr(S.ed.fondo, 1)} m, ${S.ed.piani} ${S.ed.piani > 1 ? 'piani' : 'piano'})` : '') + '\n'}Stima fatta sul sito: ${S.n} pannelli (${nr(c.kw, 2)} kWp)${S.ed.modello ? '' : ', tetto ' + forma(S.tetto)}, circa ${nr(Math.round(c.anno / 10) * 10)} kWh l’anno, consumi ${nr(S.consumi)} kWh.`;
    document.getElementById('ct-form').scrollIntoView({ behavior: FERMO ? 'auto' : 'smooth', block: 'center' });
  });
}

/* ---------- casa inventata, di riserva per l'esempio quando le mappe non rispondono ---------- */
function mondoEsempio() {
  const m = nuovoMondo(41.9, 12.5); m.finto = true; const g = -14 * R, ro = ([x, z]) => [x * Math.cos(g) - z * Math.sin(g), x * Math.sin(g) + z * Math.cos(g)];
  const casa = (x, z, w, d, h, extra) => { const r = (extra || [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]).map(p => ro([p[0] + x, p[1] + z])); if (area(r) < 0) r.reverse(); m.edifici.push({ r, buchi: [], h, h0: 0, c: centro(r), a: Math.abs(area(r)) }); };
  casa(0, 0, 0, 0, 6, [[-8, -5.5], [8, -5.5], [8, 5.5], [2.5, 5.5], [2.5, 7], [-2.5, 7], [-2.5, 5.5], [-8, 5.5]]);
  for (const a of [[-34, -3, 14, 11, 7], [33, 2, 12, 12, 6], [66, -2, 16, 10, 7], [-70, 1, 18, 11, 8], [-30, 46, 13, 10, 6], [4, 48, 15, 11, 7], [38, 45, 12, 10, 6], [74, 47, 14, 12, 9], [-64, 48, 16, 12, 7], [-18, -44, 15, 11, 7], [18, -46, 12, 10, 6], [52, -45, 17, 12, 9], [-54, -44, 14, 11, 6], [13, -15, 5, 4, 2.8], [-22, 14, 4, 4, 2.8]]) casa(...a);
  const via = (p, l) => m.strade.push({ p: p.map(ro), l }); via([[-320, 26], [320, 26]], 7); via([[-320, -26], [320, -26]], 6); via([[-50, -320], [-50, 320]], 6); via([[92, -320], [92, 320]], 7); via([[0, 26], [0, 10]], 3);
  for (const [x, z, w, d] of [[-2, -12, 34, 16], [20, 12, 14, 18], [-18, 12, 20, 18]]) m.verde.push({ r: [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]].map(ro), acqua: 0 });
  return m;
}
// per le prove e per rifare l'immagine di apertura (img/fotovoltaico-scuola.webp)
export function scatto(tipo = 'image/png', q = .9) { C.volo = null; disegna(); return tela.toDataURL(tipo, q); }
export { S, C, F, rettangolo, dentro, distanza, latlon };
