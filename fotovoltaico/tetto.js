/* ---------------------------------------------------------------------------
   Fotovoltaico: riconoscere il tetto senza chiederlo a chi usa la pagina.
   Solo conti, niente pagina e niente rete. Tre strade, dalla migliore:
     daQuote()   altezze misurate dal rilievo laser (worker, rotta /tetto)
     daFoto()    luci e ombre delle falde nella foto aerea
     daGriglia() la superficie di un modello 3D caricato da chi usa la pagina
   Il rettangolo della casa q = {c,u,v,du,dv} e' quello di app.js: u lato lungo,
   v lato corto, du e dv mezze misure. "tipo" e "giro" sono quelli di faiTetto().
--------------------------------------------------------------------------- */
const R = Math.PI / 180;
const locale = (q, p) => { const x = p[0] - q.c[0], z = p[1] - q.c[1]; return [x * q.u[0] + z * q.u[1], x * q.v[0] + z * q.v[1]]; };
const mediana = l => { const o = l.slice().sort((a, b) => a - b); return o.length ? o[o.length >> 1] : 0; };

/* ======================= 1. rilievo laser ======================= */
// punti da chiedere: una griglia allineata alla casa, lontana dal bordo, al massimo "max"; poi otto attorno, per il terreno
export function puntiLaser(q, buono, max = 30) {
  for (let passo = 1.2; passo < 12; passo += .1) {
    const l = [], na = Math.floor((q.du - .5) / passo), nb = Math.floor((q.dv - .5) / passo);
    for (let i = -na; i <= na; i++) for (let j = -nb; j <= nb; j++) { const a = i * passo, b = j * passo, p = [q.c[0] + q.u[0] * a + q.v[0] * b, q.c[1] + q.u[1] * a + q.v[1] * b]; if (buono(p)) l.push(p); }
    if (l.length <= max) return l;
  }
  return [];
}
export const puntiTerra = q => [[1, .5], [1, -.5], [-1, .5], [-1, -.5], [.4, 1], [-.4, 1], [.4, -1], [-.4, -1]].map(([a, b], i) => { const x = a * (q.du + (Math.abs(a) === 1 ? 3.5 + i % 2 * 2 : 0)), y = b * (q.dv + (Math.abs(b) === 1 ? 3.5 + i % 2 * 2 : 0)); return [q.c[0] + q.u[0] * x + q.v[0] * y, q.c[1] + q.u[1] * x + q.v[1] * y]; });
/* minimi quadrati pesati z = h + s * f, con i punti fuori posto (camini, portici, alberi) che contano sempre meno. Si parte da piu'
   pendenze e si tiene la retta che sbaglia meno: da una sola, un portico basso in gronda bastava a trascinare tutto il tetto. */
const TAGLIO = .55;                      // oltre mezzo metro un punto e' sbagliato e basta
const errore = (z, g) => z.reduce((t, v, i) => t + Math.min((v - g(i)) ** 2, TAGLIO * TAGLIO), 0) / z.length;
function retta(f, z) {
  const n = z.length; let meglio = null;
  for (const s0 of [0, .15, .3, .45, .7]) {
    let s = s0, h = mediana(z.map((v, i) => v - s * f[i]));
    for (const c of s0 ? [1.2, .8, .6, .4, .35, .35] : [2.5, 1.5, 1, .6, .4, .35, .35]) {
      let w0 = 0, wf = 0, wz = 0, ff = 0, fz = 0;
      for (let i = 0; i < n; i++) { const r = (z[i] - h - s * f[i]) / c, w = 1 / (1 + r * r) ** 2; w0 += w; wf += w * f[i]; wz += w * z[i]; ff += w * f[i] * f[i]; fz += w * f[i] * z[i]; }
      const d = w0 * ff - wf * wf; if (d < 1e-6 * w0 * w0) { h = wz / (w0 || 1); s = 0; } else { s = (w0 * fz - wf * wz) / d; h = (wz - s * wf) / w0; }
    }
    const e = errore(z, i => h + s * f[i]); if (!meglio || e < meglio.e - 1e-6) meglio = { h, s, e };
  }
  return { h: meglio.h, s: meglio.s };
}
/* punti = [x, z, quota], attorno = quote del terreno vicino. Torna null se li' il laser non ha trovato una casa (costruita dopo il volo),
   altrimenti { tipo, giro, incl, h: altezza di gronda, sicuro: 0..1, piano: altezza del livello piu' esteso }.
   Sotto 0,6 di "sicuro" il tetto ha piu' livelli o corpi: meglio farsi dire la forma dalla foto. */
export function daQuote(q, punti, attorno) {
  const giu = attorno.filter(v => v !== null).sort((a, b) => a - b); if (giu.length < 3) return null; const terra = giu[Math.floor(giu.length * .3)];      // fra siepi, auto e case attaccate il terreno e' fra i piu' bassi
  const buoni = punti.filter(p => p[2] !== null).map(p => [p[0], p[1], p[2] - terra]); if (buoni.length < 8) return null;
  const alti = buoni.filter(p => p[2] > 2); if (alti.length < buoni.length * .5 || alti.length < 8) return null;
  const { du, dv } = q, L = alti.map(p => locale(q, p)), z = alti.map(p => p[2]), prove = [];
  const prova = (tipo, giro, f, costo, extra) => { const F = L.map(f), r = retta(F, z); if (!(r.s > .03) || r.s > 1.3) return; prove.push({ tipo, giro, ...r, ...extra, e: errore(z, i => r.h + r.s * F[i]) + costo }); };
  // il tetto piano: l'altezza piu' frequente
  let h0 = 0, m = 0; for (const a of z) { const n = z.filter(b => Math.abs(a - b) < .3).length; if (n > m) { m = n; h0 = a; } } h0 = mediana(z.filter(b => Math.abs(h0 - b) < .4)); prove.push({ tipo: 'piano', giro: 0, h: h0, s: 0, e: errore(z, () => h0) });
  // il colmo puo' essere un po' fuori centro: la sagoma della mappa e il rilievo non combaciano al metro
  for (let k = -3; k <= 3; k++) {
    const b0 = k / 10 * dv, a0 = k / 10 * du, c = .004 + Math.abs(k) * .002;
    prova('falde', 0, ([, b]) => dv - Math.abs(b - b0), c, { colmo: b0 }); prova('falde', 1, ([a]) => du - Math.abs(a - a0), c, { colmo: a0 });
  }
  for (const a0 of [-1, 0, 1]) for (const b0 of [-1, 0, 1]) prova('padiglione', 0, ([a, b]) => Math.min(dv - Math.abs(b - b0), du - Math.abs(a - a0)), .007 + (Math.abs(a0) + Math.abs(b0)) * .002);
  const giri = [{ n: q.v, f: ([, b]) => dv - b }, { n: q.u, f: ([a]) => du - a }, { n: [-q.v[0], -q.v[1]], f: ([, b]) => dv + b }, { n: [-q.u[0], -q.u[1]], f: ([a]) => du + a }].sort((a, b) => b.n[1] - a.n[1]);
  giri.forEach((g, i) => prova('una', i, g.f, .004));
  prove.sort((a, b) => a.e - b.e); let b = prove[0]; const piano = prove.find(p => p.tipo === 'piano'); if (b.s < Math.tan(5 * R)) b = piano;
  const f = { piano: () => 0, falde: ([a, c]) => b.giro ? du - Math.abs(a - b.colmo) : dv - Math.abs(c - b.colmo), padiglione: ([a, c]) => Math.min(dv - Math.abs(c), du - Math.abs(a)), una: l => giri[b.giro].f(l) }[b.tipo];
  const vicini = L.filter((l, i) => Math.abs(z[i] - b.h - b.s * f(l)) < .5).length;
  const misura = p => ({ tipo: p.tipo, giro: p.giro, incl: p.tipo === 'piano' ? 18 : Math.min(45, Math.max(5, Math.round(Math.atan(p.s) / R))), h: +Math.max(2.4, p.h).toFixed(1) }), altre = [];      // le altre forme a falde, dalla piu' vicina ai punti
  for (const p of prove) if (p.s > Math.tan(6 * R) && !altre.some(q => q.tipo === p.tipo && q.giro === p.giro)) altre.push({ ...misura(p), e: +Math.sqrt(p.e).toFixed(3) });
  return { ...misura(b), altre, sicuro: +(vicini / alti.length).toFixed(2), piano: +Math.max(2.4, h0).toFixed(1), e: +Math.sqrt(b.e).toFixed(2), alti: +(alti.length / buoni.length).toFixed(2) };
}

/* Laser e foto insieme. Il laser misura ma vede pochi punti, la foto vede tutte le falde ma non le misura:
   - coppi e tegole non stanno su un tetto piano: se il laser dice "piano" senza esserne sicuro, vale la sua forma a falde migliore;
   - fra due forme che al laser vanno bene quasi uguali decide la foto;
   - dove i livelli sono tanti (sicuro < 0,6) la forma e' quella della foto, con le altezze del laser. */
export const incerto = l => l.tipo === 'piano' ? l.e > .25 : l.sicuro < .8;
export function insieme(l, f) {
  if (!f || !incerto(l)) return l; const uguale = f.tipo === 'piano' ? null : l.altre.find(p => p.tipo === f.tipo && p.giro === f.giro), prima = l.altre[0];
  if (l.tipo === 'piano') { if (f.rosso < .7 || !prima) return l; const p = uguale && uguale.e < prima.e * 1.15 ? uguale : prima; return p.e < l.e * 1.5 ? p : l; }
  if (uguale && f.sicuro >= .3 && uguale.e < l.e * 1.2) return uguale;
  if (l.sicuro >= .6) return l;
  if (f.tipo === 'piano') return { tipo: 'piano', giro: 0, incl: 18, h: l.piano };
  return uguale && uguale.incl >= 8 && uguale.incl <= 35 ? uguale : { tipo: f.tipo, giro: f.giro, incl: l.incl > 8 && l.incl < 35 ? l.incl : 18, h: Math.max(2.4, l.piano - 1) };
}
/* ======================= 2. foto aerea ======================= */
/* Il sole illumina le falde in modo diverso: si prova ogni forma di tetto e si tiene quella che divide meglio la
   casa in zone di tinta uniforme. Prima il colore: i coppi, anche scoloriti, sono caldi su almeno due terzi del tetto,
   un tetto piano su meno di quattro decimi (35 case di Aprilia, confrontate col laser il 16/12/2026). "colore(p)" da' [r,g,b] nel punto, oppure null. La pendenza dalla foto non si vede. */
export function daFoto(q, buono, colore) {
  const { du, dv } = q, l = []; let rossi = 0, chiari = 0;
  const passo = Math.max(.35, Math.sqrt(du * dv * 4 / 2600));
  for (let a = -du + .7; a < du - .6; a += passo) for (let b = -dv + .7; b < dv - .6; b += passo) {
    const p = [q.c[0] + q.u[0] * a + q.v[0] * b, q.c[1] + q.u[1] * a + q.v[1] * b]; if (!buono(p)) continue; const k = colore(p); if (!k) continue;
    l.push([a, b, .3 * k[0] + .59 * k[1] + .11 * k[2], k[0] - k[2]]); if (k[0] >= 45) { chiari++; if (k[0] - k[2] > 16 && k[0] > k[2] * 1.1) rossi++; }
  }
  if (l.length < 60 || chiari < 30) return null; const rosso = rossi / chiari;
  if (rosso < .52) return { tipo: 'piano', giro: 0, sicuro: rosso < .3 ? .8 : .5, rosso: +rosso.toFixed(2) };
  // scarto dalla mediana dentro ogni zona, sulla luce e (meno) sul colore
  const scarto = g => { let t = 0; for (const k of g) { if (!k.length) continue; const m = mediana(k.map(v => v[2])), n = mediana(k.map(v => v[3])); for (const v of k) t += Math.min(60, Math.abs(v[2] - m)) + .4 * Math.min(40, Math.abs(v[3] - n)); } return t / l.length; };
  const dividi = f => { const g = [[], [], [], []]; for (const v of l) g[f(v)].push(v); return scarto(g); }, tutto = dividi(() => 0);
  const s0 = dividi(([, b]) => b > 0 ? 1 : 0) / tutto, s1 = dividi(([a]) => a > 0 ? 1 : 0) / tutto;
  const p = dividi(([a, b]) => dv - Math.abs(b) < du - Math.abs(a) ? (b > 0 ? 1 : 0) : (a > 0 ? 2 : 3)) / tutto, due = Math.min(s0, s1);
  let tipo = 'falde', giro = s1 < s0 ? 1 : 0;
  if (p < due - .025) { tipo = 'padiglione'; giro = 0; } else if (due > .97) { tipo = du / dv < 1.35 ? 'padiglione' : 'falde'; giro = 0; }
  return { tipo, giro, sicuro: +(1 - Math.min(p, due)).toFixed(2), rosso: +rosso.toFixed(2), prove: [s0, s1, p].map(v => +v.toFixed(3)) };
}

/* ======================= 3. superficie di un modello 3D ======================= */
/* H = altezze viste dall'alto (NaN dove non c'e' niente), nx per nz caselle di lato "passo". Le falde si cercano da
   sole: si parte dalle zone piu' lisce e si allargano finche' restano sullo stesso piano. Torna le falde
   { gx, gz, c: y = gx*i + gz*j + c in caselle, n: caselle } e la mappa che dice a quale falda appartiene ogni casella. */
export function daGriglia(H, nx, nz, passo, minima) {
  const N = nx * nz, di = new Int16Array(N).fill(-1), gx = new Float32Array(N), gz = new Float32Array(N), ru = new Float32Array(N).fill(9), K = Math.max(1, Math.round(.35 / passo));
  for (let j = K; j < nz - K; j++) for (let i = K; i < nx - K; i++) {       // pendenza e ruvidita' attorno a ogni casella
    const o = j * nx + i, h = H[o]; if (!(h > minima)) continue; let sx = 0, sz = 0, s0 = 0, q = 0, ok = true;
    for (let b = -K; b <= K && ok; b++) for (let a = -K; a <= K; a++) { const v = H[o + b * nx + a] - h; if (!(Math.abs(v) < 1.2)) { ok = false; break; } sx += a * v; sz += b * v; s0 += v; q += a * a; }
    if (!ok) continue; const n = (2 * K + 1) ** 2; gx[o] = sx / q; gz[o] = sz / q; let r = 0; for (let b = -K; b <= K; b++) for (let a = -K; a <= K; a++) r += (H[o + b * nx + a] - h - s0 / n - gx[o] * a - gz[o] * b) ** 2; ru[o] = Math.sqrt(r / n);
  }
  const semi = []; for (let o = 0; o < N; o++) if (ru[o] < .12) semi.push(o); semi.sort((a, b) => ru[a] - ru[b]);
  const falde = [], coda = new Int32Array(N), visto = new Int32Array(N); let giro = 0; const minimo = Math.max(12, Math.round(5 / passo / passo));
  for (const s of semi) {
    if (di[s] !== -1 || falde.length > 60) continue;
    let a = gx[s], b = gz[s], c = H[s] - a * (s % nx) - b * Math.floor(s / nx), n = 0;
    for (const tol of [.14, .13, .13]) {                                     // si allarga, si ricalcola il piano, si riparte
      giro++; let t = 0; n = 0; coda[n++] = s; visto[s] = giro; let S = [0, 0, 0, 0, 0, 0, 0, 0, 0];
      while (t < n) {
        const o = coda[t++], i = o % nx, j = (o - i) / nx, h = H[o]; S[0]++; S[1] += i; S[2] += j; S[3] += h; S[4] += i * i; S[5] += i * j; S[6] += j * j; S[7] += i * h; S[8] += j * h;
        for (const [x, y] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) { if (x < 0 || y < 0 || x >= nx || y >= nz) continue; const w = y * nx + x; if (visto[w] === giro || di[w] !== -1 || !(H[w] > minima) || Math.abs(H[w] - a * x - b * y - c) > tol) continue; if (ru[w] < 9 && Math.hypot(gx[w] - a, gz[w] - b) > .3 * passo + .12 * Math.hypot(a, b) && ru[w] < .05) continue; visto[w] = giro; coda[n++] = w; }
      }
      if (n < 8) break; const m = S[0], mx = S[1] / m, mz = S[2] / m, mh = S[3] / m, xx = S[4] / m - mx * mx, xz = S[5] / m - mx * mz, zz = S[6] / m - mz * mz, xh = S[7] / m - mx * mh, zh = S[8] / m - mz * mh, d = xx * zz - xz * xz; if (d < 1e-6) break;
      a = (xh * zz - zh * xz) / d; b = (zh * xx - xh * xz) / d; c = mh - a * mx - b * mz;
    }
    const k = n >= minimo ? falde.length : -2; for (let i = 0; i < n; i++) di[coda[i]] = k;
    if (k >= 0) falde.push({ gx: a / passo, gz: b / passo, c, n });
  }
  return { falde, di };
}
