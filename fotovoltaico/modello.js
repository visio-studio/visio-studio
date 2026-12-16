/* ---------------------------------------------------------------------------
   Fotovoltaico: il modello 3D della casa, quando sulle mappe la casa non c'e'.
   Si scarica solo se qualcuno carica un file. Il file non lascia il dispositivo:
   si legge qui, nel browser, e sparisce chiudendo la pagina. Niente librerie.
   Legge GLB, glTF, OBJ (con MTL), STL e gli ZIP che li contengono (Polycam).

     leggi(files)            triangoli e colori, come sono nel file
     casa(mod, su)           casa in metri, in piedi, centrata, con le falde trovate
--------------------------------------------------------------------------- */
import { daGriglia } from './tetto.js?v=1';

const MASSIMO = matchMedia('(pointer:coarse)').matches ? 900000 : 2500000;      // triangoli
const guaio = t => Object.assign(new Error(t), { detto: true });
const nomeDi = s => String(s).split(/[\\/]/).pop().toLowerCase(), fine = s => (nomeDi(s).match(/\.([a-z0-9]+)$/) || [])[1] || '';
const respira = () => new Promise(r => setTimeout(r, 0));

/* ======================= file ======================= */
export async function leggi(files) {
  let l = []; for (const f of files) l.push({ n: f.name, b: f });
  for (const f of l.slice()) if (fine(f.n) === 'zip' || fine(f.n) === 'kmz') l = [...l.filter(q => q !== f), ...await apriZip(f.b)];
  const capo = ['glb', 'gltf', 'obj', 'stl'].map(e => l.filter(f => fine(f.n) === e).sort((a, b) => b.b.size - a.b.size)[0]).find(Boolean);
  if (!capo) {
    const e = fine((l[0] || { n: '' }).n);
    throw guaio(e === 'skp' ? 'Il file di SketchUp va esportato: File, Esporta, Modello 3D, e scegli GLB oppure OBJ.' : /^usd/.test(e) ? 'Il formato USDZ non si legge qui: esporta la casa in GLB oppure OBJ.' : 'Questo file non si legge qui: serve un modello GLB, glTF, OBJ oppure STL.');
  }
  if (capo.b.size > 220e6) throw guaio('Il file è troppo grande: esporta il modello più leggero, sotto i 200 MB.');
  const file = n => { const q = l.find(f => nomeDi(f.n) === nomeDi(decodeURIComponent(n))); return q ? q.b : null; }, e = fine(capo.n);
  const m = e === 'obj' ? await obj(capo.b, file) : e === 'stl' ? stl(await capo.b.arrayBuffer()) : await gltf(capo.b, e === 'glb', file);
  if (!m.pos.length) throw guaio('Nel file non trovo superfici: esporta il modello con le facce, non solo le linee.');
  for (let i = 0; i < m.pos.length; i += 3001) if (!Number.isFinite(m.pos[i])) throw guaio('Il file sembra rovinato: prova a esportarlo di nuovo.');
  m.nome = nomeDi(capo.n); if (!m.su) m.su = inPiedi(m.pos, e === 'stl' ? 'z' : 'y'); return m;
}
async function apriZip(b) {              // solo quello che serve: indice in fondo al file, voci non compresse o "deflate"
  const v = new DataView(await b.arrayBuffer()), td = new TextDecoder(); let p = v.byteLength - 22; while (p >= 0 && v.getUint32(p, true) !== 0x06054b50) p--; if (p < 0) throw guaio('Lo ZIP non si apre: prova a estrarlo e a caricare il modello.');
  const n = v.getUint16(p + 10, true), o = []; let q = v.getUint32(p + 16, true);
  for (let i = 0; i < n && v.getUint32(q, true) === 0x02014b50; i++) {
    const come = v.getUint16(q + 10, true), lung = v.getUint32(q + 20, true), ln = v.getUint16(q + 28, true), da = v.getUint32(q + 42, true), nome = td.decode(new Uint8Array(v.buffer, q + 46, ln)); q += 46 + ln + v.getUint16(q + 30, true) + v.getUint16(q + 32, true);
    if (/(^|\/)(__macosx|\.)/i.test(nome) || !/\.(glb|gltf|bin|obj|mtl|stl|jpe?g|png|webp|skp|usd[acz]?)$/i.test(nome)) continue;
    const i0 = da + 30 + v.getUint16(da + 26, true) + v.getUint16(da + 28, true), dati = new Blob([new Uint8Array(v.buffer, i0, lung)]);
    if (come !== 0 && come !== 8) continue; o.push({ n: nome, b: come ? await new Response(dati.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob() : dati });
  }
  return o;
}

/* ======================= colori ======================= */
const srgb = v => Math.round(255 * Math.min(1, Math.max(0, v)) ** (1 / 2.2));
async function immagine(b) {             // la texture ridotta: serve solo a dare il colore ai triangoli
  try { const i = await createImageBitmap(b), k = Math.min(1, 1024 / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.max(1, i.width * k | 0); c.height = Math.max(1, i.height * k | 0); const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0, c.width, c.height); i.close(); return { w: c.width, h: c.height, d: g.getImageData(0, 0, c.width, c.height).data }; } catch { return null; }
}
const giro1 = v => v - Math.floor(v);
function pixel(t, u, v) { const i = (Math.min(t.h - 1, giro1(v) * t.h | 0) * t.w + Math.min(t.w - 1, giro1(u) * t.w | 0)) * 4; return [t.d[i], t.d[i + 1], t.d[i + 2]]; }
// colore dei tre vertici: nelle scansioni dettaglio punto per punto, nelle facce grandi la media della texture
function dipingi(col, o, t, f, uv, grande) {
  if (!t) { for (let k = 0; k < 9; k++) col[o + k] = f[k % 3]; return; }
  const [a, b, c] = uv, me = (x, y, z) => [a[0] * x + b[0] * y + c[0] * z, a[1] * x + b[1] * y + c[1] * z];
  if (grande) { const s = [0, 0, 0]; let n = 0; for (let i = 0; i < 6; i++) for (let j = 0; j < 6 - i; j++) { const x = (i + .33) / 6, y = (j + .33) / 6, q = pixel(t, ...me(x, y, 1 - x - y)); s[0] += q[0]; s[1] += q[1]; s[2] += q[2]; n++; } for (let k = 0; k < 9; k++) col[o + k] = s[k % 3] / n * f[k % 3] / 255; return; }
  [me(.9, .05, .05), me(.05, .9, .05), me(.05, .05, .9)].forEach((p, i) => { const q = pixel(t, ...p); for (let k = 0; k < 3; k++) col[o + i * 3 + k] = q[k] * f[k] / 255; });
}

/* ======================= glTF e GLB ======================= */
const TIPI = { 5120: [Int8Array, 1, 127], 5121: [Uint8Array, 1, 255], 5122: [Int16Array, 2, 32767], 5123: [Uint16Array, 2, 65535], 5125: [Uint32Array, 4, 1], 5126: [Float32Array, 4, 1] }, NUMERI = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
async function gltf(b, binario, file) {
  let j, bin = null;
  if (binario) {
    const a = await b.arrayBuffer(), v = new DataView(a); if (v.getUint32(0, true) !== 0x46546C67) throw guaio('Il file GLB non è valido: prova a esportarlo di nuovo.'); if (v.getUint32(4, true) !== 2) throw guaio('Questo GLB è di una versione vecchia: esportalo di nuovo.');
    for (let p = 12; p + 8 <= a.byteLength;) { const n = v.getUint32(p, true), t = v.getUint32(p + 4, true); if (t === 0x4E4F534A) j = JSON.parse(new TextDecoder().decode(new Uint8Array(a, p + 8, n))); else if (t === 0x004E4942 && !bin) bin = a.slice(p + 8, p + 8 + n); p += 8 + n; }
  } else j = JSON.parse(await b.text());
  if (!j) throw guaio('Il file GLB non è valido: prova a esportarlo di nuovo.');
  if ((j.extensionsRequired || []).some(e => /draco|meshopt/i.test(e))) throw guaio('Il modello è compresso (Draco o Meshopt): esportalo senza compressione, oppure in OBJ.');
  const daUri = async u => { if (/^data:/.test(u)) return (await fetch(u)).blob(); const f = file(u); if (!f) throw guaio(`Manca il file ${nomeDi(u)}: selezionalo insieme al modello, oppure esporta in GLB, che è un file solo.`); return f; };
  const buf = await Promise.all((j.buffers || []).map(async q => q.uri ? (await daUri(q.uri)).arrayBuffer() : bin));
  const leggiA = i => {                  // un "accessor" in numeri semplici
    const a = j.accessors[i], n = NUMERI[a.type], [T, by, mx] = TIPI[a.componentType], k = a.normalized && mx > 1 ? mx : 0, o = a.componentType === 5125 || (!k && a.type === 'SCALAR') ? new Uint32Array(a.count * n) : new Float32Array(a.count * n);
    const riempi = (bv, off, q, metti) => { const w = j.bufferViews[bv], p0 = (w.byteOffset || 0) + (off || 0), passo = w.byteStride || q.n * q.by, d = new DataView(buf[w.buffer]), g = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[q.t]; for (let e = 0; e < q.c; e++) for (let c = 0; c < q.n; c++) metti(e, c, d[g](p0 + e * passo + c * q.by, true)); };
    if (a.bufferView === undefined && !a.sparse) throw guaio('Il modello è compresso (Draco o Meshopt): esportalo senza compressione, oppure in OBJ.');
    if (a.bufferView !== undefined) {
      const w = j.bufferViews[a.bufferView], p0 = (w.byteOffset || 0) + (a.byteOffset || 0);
      if (!k && a.componentType >= 5125 && (!w.byteStride || w.byteStride === n * by) && p0 % by === 0) o.set(new T(buf[w.buffer], p0, a.count * n));
      else riempi(a.bufferView, a.byteOffset, { n, by, t: a.componentType, c: a.count }, (e, c, v) => { o[e * n + c] = k ? Math.max(-1, v / k) : v; });
    }
    if (a.sparse) { const s = a.sparse, ii = []; riempi(s.indices.bufferView, s.indices.byteOffset, { n: 1, by: TIPI[s.indices.componentType][1], t: s.indices.componentType, c: s.count }, (e, c, v) => { ii[e] = v; }); riempi(s.values.bufferView, s.values.byteOffset, { n, by, t: a.componentType, c: s.count }, (e, c, v) => { o[ii[e] * n + c] = k ? Math.max(-1, v / k) : v; }); }
    return o;
  };
  // materiali
  const tinte = await Promise.all((j.materials || []).map(async m => {
    const p = m.pbrMetallicRoughness || {}, g = (m.extensions || {}).KHR_materials_pbrSpecularGlossiness, f = (g && g.diffuseFactor) || p.baseColorFactor || [1, 1, 1, 1], ti = (g && g.diffuseTexture) || p.baseColorTexture; let t = null;
    if (ti) { const x = j.textures[ti.index], s = x && (x.source ?? ((x.extensions || {}).EXT_texture_webp || {}).source), im = s === undefined ? null : j.images[s]; if (im) { try { t = await immagine(im.uri ? await daUri(im.uri) : new Blob([new Uint8Array(buf[j.bufferViews[im.bufferView].buffer], j.bufferViews[im.bufferView].byteOffset || 0, j.bufferViews[im.bufferView].byteLength)], { type: im.mimeType || 'image/jpeg' })); } catch { t = null; } } }
    const vetro = m.alphaMode === 'BLEND' && f[3] < .6; return { f: vetro ? [110, 128, 142] : f.slice(0, 3).map(srgb), t: vetro ? null : t, uv: ti ? ti.texCoord || 0 : 0 };
  }));
  // albero dei nodi
  const per = (a, b) => { const o = new Array(16); for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) o[i * 4 + k] = a[k] * b[i * 4] + a[4 + k] * b[i * 4 + 1] + a[8 + k] * b[i * 4 + 2] + a[12 + k] * b[i * 4 + 3]; return o; };
  const posa = n => { if (n.matrix) return n.matrix; const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [a, b, c] = n.scale || [1, 1, 1], t = n.translation || [0, 0, 0]; return [(1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * w) * a, 2 * (x * z - y * w) * a, 0, 2 * (x * y - z * w) * b, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z + x * w) * b, 0, 2 * (x * z + y * w) * c, 2 * (y * z - x * w) * c, (1 - 2 * (x * x + y * y)) * c, 0, t[0], t[1], t[2], 1]; };
  const pezzi = [], gira = (i, m, prof) => { const n = j.nodes[i]; if (!n || prof > 60) return; const q = per(m, posa(n)); if (n.mesh !== undefined) for (const p of j.meshes[n.mesh].primitives) if (p.mode === undefined || p.mode >= 4) pezzi.push({ p, m: q }); for (const c of n.children || []) gira(c, q, prof + 1); };
  const scena = (j.scenes || [])[j.scene || 0], radici = scena ? scena.nodes || [] : (j.nodes || []).map((n, i) => i).filter(i => !j.nodes.some(q => (q.children || []).includes(i))); for (const r of radici) gira(r, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], 0);
  let tot = 0; for (const { p } of pezzi) { const n = j.accessors[p.indices ?? p.attributes.POSITION].count; tot += (p.mode ?? 4) === 4 ? n / 3 | 0 : Math.max(0, n - 2); } troppi(tot);
  const pos = new Float32Array(tot * 9), col = new Uint8Array(tot * 9), letti = new Map(), prendi = i => { if (!letti.has(i)) letti.set(i, leggiA(i)); return letti.get(i); }; let o = 0, g = 0;
  for (const { p, m } of pezzi) {
    const P = prendi(p.attributes.POSITION), I = p.indices === undefined ? null : prendi(p.indices), t = tinte[p.material] || { f: [225, 220, 210], t: null, uv: 0 }, U = t.t && p.attributes['TEXCOORD_' + t.uv] !== undefined ? prendi(p.attributes['TEXCOORD_' + t.uv]) : null, C = p.attributes.COLOR_0 === undefined ? null : prendi(p.attributes.COLOR_0), nc = C ? NUMERI[j.accessors[p.attributes.COLOR_0].type] : 0;
    const n = I ? I.length : P.length / 3, modo = p.mode ?? 4, T = modo === 4 ? n / 3 | 0 : n - 2;
    for (let k = 0; k < T; k++) {
      let a = modo === 4 ? 3 * k : modo === 5 ? k : 0, b = modo === 4 ? 3 * k + 1 : k + 1, c = modo === 4 ? 3 * k + 2 : k + 2; if (modo === 5 && k % 2) [b, c] = [c, b]; if (I) { a = I[a]; b = I[b]; c = I[c]; }
      const v = [a, b, c]; for (let q = 0; q < 3; q++) { const x = P[v[q] * 3], y = P[v[q] * 3 + 1], z = P[v[q] * 3 + 2]; pos[o + q * 3] = m[0] * x + m[4] * y + m[8] * z + m[12]; pos[o + q * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; pos[o + q * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]; }
      const uv = U ? v.map(q => [U[q * 2], U[q * 2 + 1]]) : null; dipingi(col, o, uv ? t.t : null, t.f, uv, uv && T < 60000 && largo(uv, t.t)); if (C) for (let q = 0; q < 3; q++) for (let w = 0; w < 3; w++) col[o + q * 3 + w] = col[o + q * 3 + w] * srgb(C[v[q] * nc + w]) / 255;
      o += 9; if (++g % 400000 === 0) await respira();
    }
  }
  return { pos, col, su: 'y' };
}
// un triangolo che abbraccia molti pixel della texture prende il colore medio
const largo = (uv, t) => { const w = Math.max(uv[0][0], uv[1][0], uv[2][0]) - Math.min(uv[0][0], uv[1][0], uv[2][0]), h = Math.max(uv[0][1], uv[1][1], uv[2][1]) - Math.min(uv[0][1], uv[1][1], uv[2][1]); return w * t.w > 24 || h * t.h > 24; };
function troppi(n) { if (n > MASSIMO) throw guaio(`Il modello ha ${Math.round(n / 1e5) / 10} milioni di triangoli: qui ne reggo ${MASSIMO / 1e6}. Esportalo più leggero.`.replace(/(\d)\.(\d)/g, '$1,$2')); }

/* ======================= OBJ ======================= */
async function obj(b, file) {
  const testo = await b.text(), V = [], K = [], U = [], mat = new Map(); let t = { f: [225, 220, 210], t: null }; const F = [], M = []; const righe = testo.split('\n');
  const mtl = async nome => {
    const f = file(nome); if (!f) return; let q = null;
    for (const r of (await f.text()).split('\n')) { const p = r.trim().split(/\s+/); if (p[0] === 'newmtl') { q = { f: [200, 195, 188], t: null }; mat.set(p.slice(1).join(' '), q); } else if (q && p[0] === 'Kd') q.f = p.slice(1, 4).map(v => Math.round(255 * Math.min(1, +v))); else if (q && p[0] === 'map_Kd') { const im = file(p[p.length - 1]); if (im) { q.t = await immagine(im); if (q.t) q.f = [255, 255, 255]; } } }
  };
  for (const r of righe) if (r.startsWith('mtllib')) await mtl(r.slice(7).trim());
  for (let i = 0; i < righe.length; i++) {
    const r = righe[i], a = r.charCodeAt(0);
    if (a === 118) { const p = r.trim().split(/\s+/); if (p[0] === 'v') { V.push(+p[1], +p[2], +p[3]); if (p.length >= 7) { K.length = V.length - 3; K.push(+p[4], +p[5], +p[6]); } } else if (p[0] === 'vt') U.push(+p[1], 1 - +p[2]); }
    else if (a === 102) { const p = r.trim().split(/\s+/).slice(1).map(q => { const s = q.split('/'), v = +s[0], u = s[1] ? +s[1] : 0; return [v < 0 ? V.length / 3 + v : v - 1, u < 0 ? U.length / 2 + u : u - 1]; }); for (let k = 2; k < p.length; k++) { F.push(p[0][0], p[k - 1][0], p[k][0], p[0][1], p[k - 1][1], p[k][1]); M.push(t); } if (M.length > MASSIMO) troppi(M.length); }
    else if (a === 117 && r.startsWith('usemtl')) t = mat.get(r.slice(7).trim()) || { f: [225, 220, 210], t: null };
    if (i % 600000 === 599999) await respira();
  }
  const n = M.length, pos = new Float32Array(n * 9), col = new Uint8Array(n * 9);
  for (let k = 0; k < n; k++) {
    const o = k * 9, q = k * 6, m = M[k]; for (let i = 0; i < 3; i++) for (let c = 0; c < 3; c++) pos[o + i * 3 + c] = V[F[q + i] * 3 + c];
    const uv = m.t && F[q + 3] >= 0 ? [0, 1, 2].map(i => [U[F[q + 3 + i] * 2], U[F[q + 3 + i] * 2 + 1]]) : null; dipingi(col, o, uv ? m.t : null, m.f, uv, uv && n < 60000 && largo(uv, m.t));
    if (K.length && !m.t) for (let i = 0; i < 3; i++) if (K[F[q + i] * 3] !== undefined) for (let c = 0; c < 3; c++) { const v = K[F[q + i] * 3 + c]; col[o + i * 3 + c] = v > 1 ? v : v * 255; }
  }
  return { pos, col };
}

/* ======================= STL ======================= */
function stl(a) {
  const d = new DataView(a), n = a.byteLength > 84 ? d.getUint32(80, true) : 0; let pos;
  if (n && a.byteLength === 84 + n * 50) { troppi(n); pos = new Float32Array(n * 9); for (let k = 0; k < n; k++) for (let i = 0; i < 9; i++) pos[k * 9 + i] = d.getFloat32(84 + k * 50 + 12 + i * 4, true); }
  else { const l = [], r = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g, s = new TextDecoder().decode(a); let m; while ((m = r.exec(s))) l.push(+m[1], +m[2], +m[3]); pos = new Float32Array(l.slice(0, l.length - l.length % 9)); }
  return { pos, col: new Uint8Array(pos.length).fill(222) };
}

/* ======================= in piedi e in metri ======================= */
const ASSI = { y: (x, y, z) => [x, y, z], z: (x, y, z) => [x, z, -y], '-y': (x, y, z) => [x, -y, -z], '-z': (x, y, z) => [x, -z, y], x: (x, y, z) => [-y, x, z], '-x': (x, y, z) => [y, -x, z] };
export const GIRI = Object.keys(ASSI);
function misure(pos) { const a = [1e30, 1e30, 1e30], b = [-1e30, -1e30, -1e30]; for (let i = 0; i < pos.length; i += 3) for (let c = 0; c < 3; c++) { const v = pos[i + c]; if (v < a[c]) a[c] = v; if (v > b[c]) b[c] = v; } return b.map((v, c) => v - a[c]); }
/* Qual e' l'alto? Se l'asse e' quello giusto i muri sono verticali e ad angolo retto fra loro, e i tetti non sono ripidissimi.
   Si contano i metri quadri che non tornano con Y in alto e con Z in alto: decide solo una differenza netta, altrimenti vale l'abitudine del formato. */
function inPiedi(pos, abituale) {
  const strani = { y: 0, z: 0 }, muri = { y: new Float64Array(90), z: new Float64Array(90) }, l = [], passo = 9 * Math.max(1, Math.floor(pos.length / 9 / 60000)); let tot = 0;
  for (let i = 0; i + 8 < pos.length; i += passo) {
    const a = pos[i + 3] - pos[i], b = pos[i + 4] - pos[i + 1], d = pos[i + 5] - pos[i + 2], e = pos[i + 6] - pos[i], g = pos[i + 7] - pos[i + 1], h = pos[i + 8] - pos[i + 2], x = b * h - d * g, y = d * e - a * h, z = a * g - b * e, A = Math.hypot(x, y, z); if (!A) continue; tot += A;
    for (const [c, su, p, q] of [['y', y, x, z], ['z', z, x, y]]) { const s = Math.abs(su) / A; if (s < .07) { const k = Math.floor(((Math.atan2(q, p) * 180 / Math.PI) % 90 + 90) % 90); muri[c][k] += A; } else if (s < .64) strani[c] += A; }
  }
  for (const c of ['y', 'z']) { const m = muri[c]; let k = 0, best = -1; for (let i = 0; i < 90; i++) { const s = m[i] + m[(i + 1) % 90] + m[(i + 89) % 90]; if (s > best) { best = s; k = i; } } for (let i = 0; i < 90; i++) { const d = Math.abs(i - k), v = Math.min(d, 90 - d); if (v > 6) strani[c] += m[i]; } }
  const altro = abituale === 'y' ? 'z' : 'y'; if (strani[abituale] > tot * .04 && strani[altro] < strani[abituale] * .5) return altro;
  const [x, y, z] = misure(pos), alt = { y, z }; return strani[altro] <= strani[abituale] && alt[abituale] > 1.15 * Math.max(x, alt[altro]) && alt[altro] < .8 * alt[abituale] ? altro : abituale;      // una casa e' piu' larga che alta
}
// l'unita' del file: quella con cui la casa ha misure da casa, prima strette e poi larghe
const UNITA = [1, .001, .01, .0254, .3048];
function unita(pos, su) {
  const m = misure(pos), p = ASSI[su](...m).map(Math.abs), l = Math.max(p[0], p[2]), h = p[1];
  for (const [a, b, c, d] of [[7.5, 45, 3, 20], [5, 70, 2.2, 40]]) for (const k of UNITA) if (l * k >= a && l * k <= b && h * k >= c && h * k <= d) return k;
  return l > 70 && l < 400 && h < 60 ? 1 : 14 / l;      // terreno compreso, oppure misure impossibili: si parte da una casa di 14 m e si regola
}
/* ======================= la casa pronta ======================= */
/* Coordinate della casa: x, y (alto), z, in metri; terreno a y = 0, centro della parte alta a x = z = 0.
   Torna { v, n, c: attributi per WebGL, nv, r: sagoma, alto, falde, di, nx, nz, passo, x0, z0 } */
function prepara(mod, su, scala) {
  const N = mod.pos.length, v = new Float32Array(N), f = ASSI[su], P = mod.pos; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9;
  for (let i = 0; i < N; i += 3) { const q = f(P[i], P[i + 1], P[i + 2]); const x = v[i] = q[0] * scala, y = v[i + 1] = q[1] * scala, z = v[i + 2] = q[2] * scala; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; if (y < y0) y0 = y; }
  const passo = Math.min(1, Math.max(.12, Math.max(x1 - x0, z1 - z0) / 260)), nx = Math.ceil((x1 - x0) / passo) + 2, nz = Math.ceil((z1 - z0) / passo) + 2; x0 -= passo; z0 -= passo;
  // la superficie vista dall'alto
  const H = new Float32Array(nx * nz).fill(NaN);
  for (let i = 0; i < N; i += 9) {
    const ax = (v[i] - x0) / passo, az = (v[i + 2] - z0) / passo, bx = (v[i + 3] - x0) / passo, bz = (v[i + 5] - z0) / passo, cx = (v[i + 6] - x0) / passo, cz = (v[i + 8] - z0) / passo, d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-9) continue;
    const ia = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), ib = Math.min(nx - 1, Math.floor(Math.max(ax, bx, cx))), ja = Math.max(0, Math.ceil(Math.min(az, bz, cz))), jb = Math.min(nz - 1, Math.floor(Math.max(az, bz, cz)));
    for (let j = ja; j <= jb; j++) for (let k = ia; k <= ib; k++) { const a = ((bz - cz) * (k - cx) + (cx - bx) * (j - cz)) / d, b = ((cz - az) * (k - cx) + (ax - cx) * (j - cz)) / d, c = 1 - a - b; if (a < -1e-4 || b < -1e-4 || c < -1e-4) continue; const y = a * v[i + 1] + b * v[i + 4] + c * v[i + 7], o = j * nx + k; if (!(H[o] >= y)) H[o] = y; }
  }
  for (let o = nx; o < H.length - nx; o++) if (H[o] !== H[o]) { let s = 0, n = 0; for (const w of [o - 1, o + 1, o - nx, o + nx]) if (H[w] === H[w]) { s += H[w]; n++; } if (n >= 3) H[o] = s / n; }
  // il terreno: se nel modello c'e' il giardino vale quello, non la cantina
  let alto = -1e9; const l = []; for (const h of H) if (h === h) { l.push(h); if (h > alto) alto = h; } l.sort((a, b) => a - b); if (l.length < 40) return null;
  const basse = l.filter(h => h < y0 + (alto - y0) * .35); const terra = basse.length > l.length * .2 ? basse[basse.length >> 1] : y0; alto -= terra;
  for (let o = 0; o < H.length; o++) H[o] -= terra; const casa = Math.max(Math.min(2, alto * .5), alto * .3);
  // sagoma: guscio convesso della parte alta
  const pt = []; let mx = 0, mz = 0; for (let j = 0; j < nz; j++) { let a = -1, b = -1; for (let k = 0; k < nx; k++) if (H[j * nx + k] > casa) { if (a < 0) a = k; b = k; } if (a >= 0) pt.push([x0 + a * passo, z0 + j * passo], [x0 + b * passo, z0 + j * passo]); }
  if (pt.length < 6) return null; pt.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), meta = l => { const o = []; for (const p of l) { while (o.length > 1 && cr(o[o.length - 2], o[o.length - 1], p) <= 0) o.pop(); o.push(p); } o.pop(); return o; }, r = [...meta(pt), ...meta(pt.slice().reverse())];
  for (const p of r) { mx = Math.max(mx, p[0]); mz = Math.max(mz, p[1]); } const cx = (mx + Math.min(...r.map(p => p[0]))) / 2, cz = (mz + Math.min(...r.map(p => p[1]))) / 2;
  const { falde, di } = daGriglia(H, nx, nz, passo, casa);
  // attributi per WebGL: posizioni, normali di faccia, colori
  const n = new Int8Array(N / 3 * 4), c = new Uint8Array(N / 3 * 4);
  for (let i = 0; i < N; i += 9) {
    for (let k = 0; k < 9; k += 3) { v[i + k] -= cx; v[i + k + 1] -= terra; v[i + k + 2] -= cz; }
    const a = v[i + 3] - v[i], b = v[i + 4] - v[i + 1], d = v[i + 5] - v[i + 2], e = v[i + 6] - v[i], g = v[i + 7] - v[i + 1], h = v[i + 8] - v[i + 2], x = b * h - d * g, y = d * e - a * h, z = a * g - b * e, w = 127 / (Math.hypot(x, y, z) || 1);
    for (let k = 0; k < 3; k++) { const o = (i / 3 + k) * 4; n[o] = x * w; n[o + 1] = y * w; n[o + 2] = z * w; c[o] = mod.col[i + k * 3]; c[o + 1] = mod.col[i + k * 3 + 1]; c[o + 2] = mod.col[i + k * 3 + 2]; c[o + 3] = 255; }
  }
  return { v, n, c, nv: N / 3, r: r.map(p => [p[0] - cx, p[1] - cz]), alto, falde, di, nx, nz, passo, x0: x0 - cx, z0: z0 - cz, su, scala, lungo: Math.max(x1 - x0, z1 - z0) };
}
// l'unita' si sceglie su tutto il file; se pero' c'e' anche il giardino, conta la misura della casa sola
export function casa(mod, su) {
  const k = unita(mod.pos, su), p = prepara(mod, su, k); if (!p) return null;
  const lato = i => Math.max(...p.r.map(q => q[i])) - Math.min(...p.r.map(q => q[i])), l = Math.max(lato(0), lato(1)), ok = f => l * f >= 7 && l * f <= 45 && p.alto * f >= 3 && p.alto * f <= 20;
  const u = ok(1) ? null : UNITA.find(u => ok(u / k)); return u ? prepara(mod, su, u) || p : p;
}
