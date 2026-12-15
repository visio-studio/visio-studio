/* ---------------------------------------------------------------------------
   Sezione «Fotovoltaico» della home (#fotovoltaico): le tre richieste verso
   servizi pubblici gratuiti passano da qui e non dal browser, per due motivi:
   PVGIS non accetta chiamate dirette dalle pagine web, e cosi' i servizi esterni
   non ricevono l'indirizzo IP del visitatore (niente consenso da chiedere).

     POST /api/fotovoltaico/cerca  {q}                          indirizzo -> luoghi (Photon, riserva Nominatim)
     POST /api/fotovoltaico/mappa  {x,y}                        tessera vettoriale z14 (OpenFreeMap, dati OpenStreetMap)
     POST /api/fotovoltaico/resa   {lat,lon,inclinazione,aspetto}  kWh per 1 kWp (PVGIS 5.3, Commissione Europea)

   Sono POST perche' indirizzo e coordinate restino fuori dagli indirizzi delle
   pagine e quindi dai registri. Non si salva nulla di chi cerca: in memoria
   temporanea (cache) vanno solo tessere e rese, legate a un luogo arrotondato
   a circa 100 metri e mai a una persona. Nessuna chiave, nessun costo.
--------------------------------------------------------------------------- */
const ORIGINI = /^https:\/\/([a-z0-9-]+\.)?visiorender\.it$/;
const AGENTE = 'studio-fotovoltaico/1.0';
const ZOOM = 14;
const GIORNO = 86400;

const json = (dati, stato = 200) => new Response(JSON.stringify(dati), {
  status: stato, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
});
const chiedi = (url, ms) => fetch(url, { headers: { 'User-Agent': AGENTE, Accept: '*/*' }, signal: AbortSignal.timeout(ms) });
const inItalia = (lat, lon) => lat > 35.2 && lat < 47.3 && lon > 6.4 && lon < 18.8;
const memoria = () => (typeof caches !== 'undefined' && caches.default) || null;

// freno per istanza del Worker: basta a fermare uno script che martella, non conserva nulla
const giri = new Map();
function troppe(ip) {
  const ora = Math.floor(Date.now() / 60000);
  if (giri.size > 5000) giri.clear();
  const g = giri.get(ip);
  if (!g || g.ora !== ora) { giri.set(ip, { ora, n: 1 }); return false; }
  return ++g.n > 90;
}

export async function gestisciFotovoltaico(request, ctx) {
  if (request.method !== 'POST') return json({ ok: false, errore: 'usa POST' }, 405);
  if (!ORIGINI.test(request.headers.get('Origin') || '')) return json({ ok: false, errore: 'provenienza non ammessa' }, 403);
  if (troppe(request.headers.get('CF-Connecting-IP') || '-')) return json({ ok: false, errore: 'troppe richieste, riprova fra un minuto' }, 429);
  let d;
  try {
    const t = await request.text();
    if (t.length > 600) return json({ ok: false, errore: 'richiesta troppo lunga' }, 413);
    d = JSON.parse(t);
  } catch { return json({ ok: false, errore: 'richiesta non leggibile' }, 400); }
  if (!d || typeof d !== 'object') return json({ ok: false, errore: 'richiesta non leggibile' }, 400);

  try {
    switch (new URL(request.url).pathname.split('/').pop()) {
      case 'cerca': return await cerca(d);
      case 'mappa': return await mappa(d, ctx);
      case 'resa': return await resa(d, ctx);
      default: return json({ ok: false, errore: 'non trovato' }, 404);
    }
  } catch { return json({ ok: false, errore: 'servizio esterno non raggiungibile' }, 502); }
}

/* ---------- indirizzo ---------- */
// il civico e' un numero fino a 4 cifre (5 cifre = CAP), con eventuale lettera
function civicoDi(q) {
  const m = q.match(/(?:^|[\s,])(\d{1,4})\s*\/?\s*([a-z])?(?=$|[\s,])/i);
  return m ? (m[1] + (m[2] || '')).toLowerCase() : '';
}
const piatto = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const pulito = s => String(s || '').toLowerCase().replace(/[\s/]/g, '');
const nomeDi = (via, civico, comune, zona0, zona = zona0 === 'Roma Capitale' ? 'Roma' : zona0) => [[via, civico].filter(Boolean).join(' '), comune, zona && zona !== comune ? zona : ''].filter(Boolean).join(', ');

async function conPhoton(q) {
  const r = await chiedi('https://photon.komoot.io/api/?limit=10&bbox=6.4,35.2,18.8,47.3&q=' + encodeURIComponent(q), 7000);
  if (!r.ok) throw new Error('photon ' + r.status);
  const j = await r.json();
  return (j.features || []).filter(f => f.properties && f.properties.countrycode === 'IT' && f.geometry).map(f => {
    const p = f.properties, [lon, lat] = f.geometry.coordinates;
    const casa = p.type === 'house' && !!p.housenumber && !!p.street;
    const via = p.type === 'street' ? p.name : casa ? p.street : p.name || p.street;
    const comune = p.city || (p.type === 'city' ? p.name : p.locality) || '';
    return { lat, lon, comune, civico: casa ? p.housenumber : '', tipo: casa ? 'civico' : p.type === 'street' ? 'via' : p.type === 'house' ? 'punto' : 'luogo',
      nome: nomeDi(via, casa ? p.housenumber : '', p.city || (p.type === 'city' ? '' : p.locality), p.county) };
  });
}
async function conNominatim(q) {
  const r = await chiedi('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=it&addressdetails=1&accept-language=it&q=' + encodeURIComponent(q), 7000);
  if (!r.ok) throw new Error('nominatim ' + r.status);
  return (await r.json()).map(v => {
    const a = v.address || {}, com = a.city || a.town || a.village || a.municipality || '';
    const via = a.road || v.name;
    return { lat: +v.lat, lon: +v.lon, comune: com, civico: a.house_number || '', tipo: a.house_number ? 'civico' : a.road ? 'via' : 'luogo', nome: nomeDi(via, a.house_number, com, a.county) };
  });
}
async function cerca(d) {
  const q = String(d.q || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
  if (q.length < 4) return json({ ok: false, errore: 'scrivi via e comune' }, 400);
  let l = [];
  try { l = await conPhoton(q); } catch { /* si prova l'altro */ }
  if (!l.length) l = await conNominatim(q);
  l = l.filter(v => inItalia(v.lat, v.lon) && v.nome);
  // se chi cerca ha scritto il comune, gli omonimi degli altri comuni (stessa provincia) non servono
  const qq = ' ' + piatto(q) + ' ', suoi = l.filter(v => v.comune && qq.includes(' ' + piatto(v.comune) + ' '));
  if (suoi.length) l = suoi;
  const n = civicoDi(q);
  const esatti = n ? l.filter(v => v.tipo === 'civico' && pulito(v.civico) === n) : [];
  // senza il civico giusto: prima le vie, poi i luoghi; i negozi di altri civici solo se non c'e' altro
  let scelti = esatti.length ? esatti : l.filter(v => v.tipo === 'via');
  if (!scelti.length) scelti = l.filter(v => v.tipo === 'luogo');
  if (!scelti.length) scelti = l;
  const visti = new Set();
  scelti = scelti.filter(v => !visti.has(v.nome) && visti.add(v.nome)).slice(0, 5);
  return json({ ok: true, luoghi: scelti.map(v => ({ nome: v.nome, lat: +v.lat.toFixed(6), lon: +v.lon.toFixed(6), esatto: esatti.includes(v) })) });
}

/* ---------- cache del bordo Cloudflare (assente in prova) ---------- */
async function conMemoria(chiave, secondi, ctx, crea) {
  const c = memoria(), k = new Request('https://visiorender.it/__fv/' + chiave);
  if (c) { const r = await c.match(k); if (r) return r; }
  const r = await crea();
  if (c && r.ok) {
    const copia = new Response(r.clone().body, r);
    copia.headers.set('Cache-Control', 'public, max-age=' + secondi);
    const p = c.put(k, copia);
    if (ctx && ctx.waitUntil) ctx.waitUntil(p); else await p;
  }
  return r;
}
// al browser le risposte arrivano sempre "no-store": la memoria e' solo quella del server
function alBrowser(r) { const n = new Response(r.body, r); n.headers.set('Cache-Control', 'no-store'); return n; }

/* ---------- mappa ---------- */
let modello = { url: '', fino: 0 };
async function indirizzoTessere() {
  if (modello.fino > Date.now()) return modello.url;
  const r = await chiedi('https://tiles.openfreemap.org/planet', 8000);
  if (!r.ok) throw new Error('openfreemap ' + r.status);
  const url = (await r.json()).tiles[0];
  if (!/^https:\/\/tiles\.openfreemap\.org\//.test(url)) throw new Error('indirizzo tessere inatteso');
  modello = { url, fino: Date.now() + 6 * 3600 * 1000 };
  return url;
}
async function mappa(d, ctx) {
  const x = d.x, y = d.y;
  // riquadro delle tessere z14 che coprono l'Italia
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 8480 || x > 9060 || y < 5700 || y > 6480) return json({ ok: false, errore: 'zona non coperta' }, 400);
  return alBrowser(await conMemoria(`mappa/${x}/${y}`, 7 * GIORNO, ctx, async () => {
    const url = (await indirizzoTessere()).replace('{z}', ZOOM).replace('{x}', x).replace('{y}', y);
    const r = await chiedi(url, 12000);
    if (!r.ok) throw new Error('tessera ' + r.status);
    return new Response(r.body, { status: 200, headers: { 'Content-Type': 'application/vnd.mapbox-vector-tile' } });
  }));
}

/* ---------- resa ---------- */
async function resa(d, ctx) {
  const lat = +d.lat, lon = +d.lon, inc = Math.round(+d.inclinazione), asp = Math.round(+d.aspetto), libero = d.libero === true;
  if (![lat, lon, inc, asp].every(Number.isFinite) || !inItalia(lat, lon) || inc < 0 || inc > 60 || asp < -180 || asp > 180) return json({ ok: false, errore: 'dati non validi' }, 400);
  const la = lat.toFixed(3), lo = lon.toFixed(3);
  return alBrowser(await conMemoria(`resa/${la}/${lo}/${inc}/${asp}/${libero ? 'l' : 't'}`, 30 * GIORNO, ctx, async () => {
    // 1 kWp in silicio cristallino, perdite 14% (valore consigliato da PVGIS), orizzonte delle montagne compreso.
    // "building" = moduli a filo del tetto, poco ventilati: e' l'ipotesi prudente. "free" = su cavalletti (tetto piano).
    const r = await chiedi(`https://re.jrc.ec.europa.eu/api/v5_3/PVcalc?lat=${la}&lon=${lo}&peakpower=1&loss=14&angle=${inc}&aspect=${asp}&mountingplace=${libero ? 'free' : 'building'}&usehorizon=1&outputformat=json`, 15000);
    if (!r.ok) throw new Error('pvgis ' + r.status);
    const o = (await r.json()).outputs;
    const mesi = o.monthly.fixed.map(m => m.E_m), anno = o.totals.fixed.E_y;
    if (mesi.length !== 12 || !(anno > 0)) throw new Error('pvgis: risposta inattesa');
    return json({ ok: true, anno, mesi });
  }));
}
