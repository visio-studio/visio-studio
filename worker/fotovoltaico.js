/* ---------------------------------------------------------------------------
   Sezione «Fotovoltaico» della home (#fotovoltaico): le tre richieste verso
   servizi pubblici gratuiti passano da qui e non dal browser, per due motivi:
   PVGIS non accetta chiamate dirette dalle pagine web, e cosi' i servizi esterni
   non ricevono l'indirizzo IP del visitatore (niente consenso da chiedere).

     POST /api/fotovoltaico/cerca  {q}                          indirizzo -> luoghi (Photon, riserva Nominatim; il civico
                                                                che manca si chiede all'archivio ufficiale ANNCSU)
     POST /api/fotovoltaico/mappa  {x,y}                        tessera vettoriale z14 (OpenFreeMap, dati OpenStreetMap)
     POST /api/fotovoltaico/foto   {z,x,y,naz}                  foto aerea, z 15 o 17 (Regione Lazio AGEA 2023, altrove o con
                                                                naz=true Geoportale Nazionale AGEA 2012)
     POST /api/fotovoltaico/tetto  {lat,lon,p:[dx,dz,...]}       quote sul mare nei punti chiesti (decimetri da lat/lon, est e sud):
                                                                rilievo laser del Geoportale Nazionale; q:null dove non c'e'
     POST /api/fotovoltaico/resa   {lat,lon,inclinazione,aspetto}  kWh per 1 kWp (PVGIS 5.3, Commissione Europea)

   Sono POST perche' indirizzo e coordinate restino fuori dagli indirizzi delle
   pagine e quindi dai registri. Non si salva nulla di chi cerca: in memoria
   temporanea (cache) vanno solo tessere, foto e rese, legate a un luogo arrotondato
   a circa 100 metri e mai a una persona. Nessuna chiave, nessun costo.
--------------------------------------------------------------------------- */
import { COMUNI } from './comuni.js';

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
  return ++g.n > 200;
}

export async function gestisciFotovoltaico(request, ctx) {
  if (request.method !== 'POST') return json({ ok: false, errore: 'usa POST' }, 405);
  if (!ORIGINI.test(request.headers.get('Origin') || '')) return json({ ok: false, errore: 'provenienza non ammessa' }, 403);
  if (troppe(request.headers.get('CF-Connecting-IP') || '-')) return json({ ok: false, errore: 'troppe richieste, riprova fra un minuto' }, 429);
  let d;
  try {
    const t = await request.text();
    if (t.length > 1200) return json({ ok: false, errore: 'richiesta troppo lunga' }, 413);
    d = JSON.parse(t);
  } catch { return json({ ok: false, errore: 'richiesta non leggibile' }, 400); }
  if (!d || typeof d !== 'object') return json({ ok: false, errore: 'richiesta non leggibile' }, 400);

  try {
    switch (new URL(request.url).pathname.split('/').pop()) {
      case 'cerca': return await cerca(d, ctx);
      case 'mappa': return await mappa(d, ctx);
      case 'foto': return await foto(d, ctx);
      case 'tetto': return await tetto(d, ctx);
      case 'resa': return await resa(d, ctx);
      case 'diagnosi': return await diagnosi();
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
    return { lat, lon, via, comune, zona: p.county || '', civico: casa ? p.housenumber : '', tipo: casa ? 'civico' : p.type === 'street' ? 'via' : p.type === 'house' ? 'punto' : 'luogo',
      nome: nomeDi(via, casa ? p.housenumber : '', p.city || (p.type === 'city' ? '' : p.locality), p.county) };
  });
}
async function conNominatim(q) {
  const r = await chiedi('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=it&addressdetails=1&accept-language=it&q=' + encodeURIComponent(q), 7000);
  if (!r.ok) throw new Error('nominatim ' + r.status);
  return (await r.json()).map(v => {
    const a = v.address || {}, com = a.city || a.town || a.village || a.municipality || '';
    const via = a.road || v.name;
    return { lat: +v.lat, lon: +v.lon, via, comune: com, zona: a.county || '', civico: a.house_number || '', tipo: a.house_number ? 'civico' : a.road ? 'via' : 'luogo', nome: nomeDi(via, a.house_number, com, a.county) };
  });
}
/* ---------- civici ufficiali: ANNCSU, archivio di Agenzia delle Entrate e ISTAT ---------- */
let codici = null;
function codiceComune(nome, zona) {
  if (!codici) { codici = new Map(); for (const v of COMUNI.split('|')) codici.set(v.slice(4), v.slice(0, 4)); }
  const n = piatto(nome), alias = { 'reggio emilia': 'reggio nell emilia', 'reggio calabria': 'reggio di calabria' }[n];
  return codici.get(n) || codici.get(alias) || codici.get(n + '/' + piatto(zona)) || '';
}
async function anncsu(parametri) {
  const r = await chiedi('https://anncsu.open.agenziaentrate.gov.it/age-inspire/opendata/anncsu/querydata.php?' + new URLSearchParams(parametri), 6000);
  if (r.status === 404) return [];            // cosi' risponde quando non trova nulla
  if (!r.ok) throw new Error('anncsu ' + r.status);
  const j = await r.json(); return (j.result && j.result.records) || [];
}
const gradi = s => parseFloat(String(s).replace(',', '.'));
// tutti i civici di una strada: l'archivio risponde per prefisso, quindi bastano nove domande (poi restano in memoria)
async function civiciDi(id, ctx) {
  const r = await conMemoria('civici/' + id, 30 * GIORNO, ctx, async () => {
    const g = await Promise.all([1, 2, 3, 4, 5, 6, 7, 8, 9].map(p => anncsu({ resource: 'accessi', progressivoodonimo: id, accesso: p })));
    return json(g.flat().map(a => [+a.Civico, gradi(a.CoordY), gradi(a.CoordX)]).filter(a => a[0] > 0 && inItalia(a[1], a[2])));
  });
  return r.json();
}
// il civico non c'e': se ne stima il posto dai numeri piu' vicini della stessa strada (retta numero -> posizione)
function stima(l, n, v) {
  l = l.filter(a => Math.hypot((a[1] - v.lat) * 111, (a[2] - v.lon) * 83) < 12).sort((a, b) => Math.abs(a[0] - n) - Math.abs(b[0] - n)).slice(0, 24);
  if (l.length < 3 || Math.abs(l[0][0] - n) > 40) return null;
  const m = i => l.reduce((s, a) => s + a[i], 0) / l.length, mx = m(0), q = l.reduce((s, a) => s + (a[0] - mx) ** 2, 0); if (q < 4) return { lat: l[0][1], lon: l[0][2] };
  const su = i => m(i) + l.reduce((s, a) => s + (a[0] - mx) * (a[i] - m(i)), 0) / q * (n - mx), lat = su(1), lon = su(2);
  return Math.hypot((lat - l[0][1]) * 111000, (lon - l[0][2]) * 83000) < 400 ? { lat, lon } : { lat: l[0][1], lon: l[0][2] };
}
async function conAnncsu(v, civico, ctx) {
  const cod = codiceComune(v.comune, v.zona); if (!cod || !v.via) return [];
  const parole = piatto(v.via).split(' ').filter(p => p.length > 2), lunga = parole.slice(1).sort((a, b) => b.length - a.length)[0] || parole[0]; if (!lunga) return [];
  const vie = (await anncsu({ resource: 'odonimi', codicecomune: cod, denominazione: lunga.toUpperCase() }))
    .map(o => ({ id: o.Progressivo_nazionale, n: piatto(o.DUG + ' ' + o.DUF) })).filter(o => { const w = o.n.split(' '); return parole.every(p => w.includes(p)); })
    .sort((a, b) => a.n.length - b.n.length).slice(0, 3);
  const [, num, lettera] = civico.match(/^(\d+)(.*)$/);
  const gruppi = await Promise.all(vie.map(o => anncsu({ resource: 'accessi', progressivoodonimo: o.id, accesso: num }).catch(() => [])));
  const buoni = [];
  for (const a of gruppi.flat()) {
    if (String(a.Civico) !== num) continue;
    const lat = gradi(a.CoordY), lon = gradi(a.CoordX), esp = pulito(a.Esponente);
    if (!inItalia(lat, lon) || Math.hypot((lat - v.lat) * 111, (lon - v.lon) * 83) > 12) continue;
    buoni.push({ lat, lon, esp, comune: v.comune, civico, tipo: 'civico', ufficiale: true, nome: nomeDi(v.via, civico, v.comune, v.zona) });
  }
  if (!buoni.length && vie.length) {
    const tutti = await civiciDi(vie[0].id, ctx).catch(() => []); if (!tutti.length) return [];
    const p = stima(tutti, +num, v) || { lat: v.lat, lon: v.lon }, visti = new Set();
    // gli altri numeri della via, da scrivere sulla mappa: aiutano a ritrovare la casa
    const numeri = tutti.filter(a => Math.hypot((a[1] - p.lat) * 111000, (a[2] - p.lon) * 83000) < 450 && !visti.has(a.join()) && visti.add(a.join())).slice(0, 150);
    return [{ ...p, numeri, stimato: true, comune: v.comune, civico: '', tipo: 'via', nome: nomeDi(v.via, '', v.comune, v.zona) }];
  }
  const precisi = buoni.filter(b => b.esp === lettera), l = precisi.length ? precisi : buoni;
  return l.filter((b, i) => l.findIndex(c => Math.hypot((b.lat - c.lat) * 111000, (b.lon - c.lon) * 83000) < 60) === i);   // stesso civico ripetuto
}
const sciolto = s => piatto(s).split(' ').filter(p => !/^(nell|nel|nella|di|del|della|dell|dei|sul|sulla|in)$/.test(p)).join(' ');
const GENERICHE = new Set('via viale vicolo corso piazza piazzale piazzetta largo strada contrada localita borgo lungomare salita vico traversa circonvallazione dei del della delle degli dello dell san santa santo sant'.split(' '));
async function cerca(d, ctx) {
  const q = String(d.q || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
  if (q.length < 4) return json({ ok: false, errore: 'scrivi via e comune' }, 400);
  const n = civicoDi(q), qq = ' ' + sciolto(q) + ' ', parole = qq.trim().split(' ');
  // dove comincia, nel testo scritto, il nome del comune (-1 se non c'e') e quello della via
  const doveComune = v => { const c = sciolto(v.comune), i = c ? qq.lastIndexOf(' ' + c + ' ') : -1; return i < 0 ? -1 : qq.slice(0, i + 1).split(' ').length - 2; };
  const doveVia = v => { const i = piatto(v.via).split(' ').filter(p => p.length > 2 && !GENERICHE.has(p)).map(p => parole.indexOf(p)).filter(i => i >= 0); return i.length ? Math.min(...i) : -1; };
  const trova = async testo => {
    let l = [];
    try { l = await conPhoton(testo); } catch { /* si prova l'altro */ }
    if (!l.length) l = await conNominatim(testo);
    l = l.filter(v => inItalia(v.lat, v.lon) && v.nome);
    // se chi cerca ha scritto il comune, gli omonimi degli altri comuni (stessa provincia) non servono
    // e nemmeno le altre vie dello stesso comune con lo stesso civico: almeno una parola del nome deve tornare,
    // e prima del comune ("Via Roma, Latina" non e' "Via Latina, Roma")
    l = l.filter(v => { if (v.tipo === 'luogo' || !v.via) return true; const a = doveVia(v), b = doveComune(v); return a >= 0 && (b < 0 || a < b); });
    const suoi = l.filter(v => doveComune(v) >= 0); return suoi.length ? suoi : l;
  };
  let l = await trova(q);
  if (n && !l.some(v => v.tipo === 'via' || v.tipo === 'civico')) {          // solo civici di altre vie: si cerca la via da sola
    const senza = q.replace(new RegExp('(^|[\\s,])' + n.replace(/\D/g, '') + '\\s*\\/?\\s*[a-z]?(?=$|[\\s,])', 'i'), '$1 ');
    const m = await trova(senza).catch(() => []); if (m.length) l = m;
  }
  let esatti = n ? l.filter(v => v.tipo === 'civico' && pulito(v.civico) === n) : [];
  if (n && !esatti.length) {
    const vie = [], gia = new Set(); for (const v of l) if (v.tipo === 'via' && !gia.has(v.via + v.comune)) { gia.add(v.via + v.comune); vie.push(v); }
    const uff = (await Promise.all(vie.slice(0, 3).map(v => conAnncsu(v, n, ctx).catch(() => [])))).flat();
    esatti = uff.filter(v => !v.stimato);
    for (const s of uff) if (s.stimato) l = [s, ...l.filter(v => v.nome !== s.nome)];
  }
  // senza il civico giusto: prima le vie, poi i luoghi; i negozi di altri civici solo se non c'e' altro
  let scelti = esatti.length ? esatti : l.filter(v => v.tipo === 'via');
  if (!scelti.length) scelti = l.filter(v => v.tipo === 'luogo');
  if (!scelti.length) scelti = l;
  const visti = new Set();
  scelti = scelti.filter(v => { const k = v.nome + (v.ufficiale ? v.lat.toFixed(3) + v.lon.toFixed(3) : ''); return !visti.has(k) && visti.add(k); }).slice(0, 5);
  return json({ ok: true, manca: n && !esatti.length ? n : '', luoghi: scelti.map(v => ({ nome: v.nome, lat: +v.lat.toFixed(6), lon: +v.lon.toFixed(6), esatto: esatti.includes(v), ufficiale: v.ufficiale, stimato: v.stimato, numeri: v.numeri })) });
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

/* ---------- foto aerea ---------- */
// Regione Lazio: ortofoto AGEA 2023 (licenza Creative Commons, servizio WMS pubblico). Resto d'Italia: ortofoto
// AGEA 2012 del Geoportale Nazionale (Ministero dell'Ambiente: accesso pubblico, "citare sempre la fonte").
// Le fonti vanno citate accanto alla foto: lo fa app.js leggendo X-Fonte.
const FOTO = {
  lazio: (b, p) => `https://geoportale.regione.lazio.it/geoserver/ows?service=WMS&version=1.3.0&request=GetMap&layers=geonode:2023_AGEA_25833_COG&styles=&crs=EPSG:3857&format=image/jpeg&width=${p}&height=${p}&bbox=${b}`,
  italia: (b, p) => `https://wms.pcn.minambiente.it/ogc?map=/ms_ogc/WMS_v1.3/raster/ortofoto_colore_12.map&service=WMS&version=1.3.0&request=GetMap&layers=OI.ORTOIMMAGINI.2012.32,OI.ORTOIMMAGINI.2012.33&styles=,&crs=EPSG:3857&format=image/jpeg&width=${p}&height=${p}&bbox=${b}`
};
async function foto(d, ctx) {
  const { z, x, y } = d, k = 2 ** (z - ZOOM);
  if ((z !== 15 && z !== 17) || !Number.isInteger(x) || !Number.isInteger(y) || x < 8480 * k || x >= 9061 * k || y < 5700 * k || y >= 6481 * k) return json({ ok: false, errore: 'zona non coperta' }, 400);
  const giro = 40075016.686, lato = giro / 2 ** z, x0 = -giro / 2 + x * lato, y1 = giro / 2 - y * lato, bbox = [x0, y1 - lato, x0 + lato, y1].map(v => v.toFixed(2)).join(',');
  const lon = (x + .5) / 2 ** z * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + .5) / 2 ** z))) * 180 / Math.PI;
  const prendi = fonte => conMemoria(`foto/${fonte}/${z}/${x}/${y}`, 180 * GIORNO, ctx, async () => {
    const r = await chiedi(FOTO[fonte](bbox, z === 15 ? 512 : 1024), fonte === 'lazio' ? 25000 : 15000);
    if (!r.ok || !/^image\/jpeg/.test(r.headers.get('Content-Type') || '')) throw new Error('foto ' + fonte + ' ' + r.status);
    return new Response(r.body, { status: 200, headers: { 'Content-Type': 'image/jpeg', 'X-Fonte': fonte } });
  });
  if (d.naz !== true && lat > 40.75 && lat < 42.86 && lon > 11.42 && lon < 14.06) { try { return alBrowser(await prendi('lazio')); } catch { /* si usa quella nazionale */ } }
  return alBrowser(await prendi('italia'));
}

/* ---------- altezze del tetto ---------- */
// Rilievo laser dall'aereo del Ministero dell'Ambiente (Piano Straordinario di Telerilevamento, un punto per metro,
// voli dal 2008; licenza CC BY 4.0). Copre fiumi, coste e molte citta', non tutta l'Italia. Il servizio non da' le quote
// in blocco: si chiedono una per una, poche decine per casa, a gruppi (mai oltre 18 insieme: ognuna vale due richieste e un Worker ne puo' fare 50 in tutto).
// regione (o regione e volo), passo, ovest, est, sud, nord
const LASER = [['ABRUZZO', '1x1', 13.14, 14.8, 41.71, 42.91], ['BASILICATA', '1x1', 15.34, 16.91, 39.9, 41.1], ['BOLZANO', '1x1', 11.1, 11.37, 46.22, 46.7], ['CALABRIA', '1x1', 15.6, 17.3, 37.88, 40.16],
  ['CAMPANIA', '1x1', 13.73, 15.82, 39.97, 41.52], ['EMILIA_ROMAGNA', '1x1', 9.16, 12.82, 43.59, 45.31], ['FRIULI_VENEZIA_GIULIA', '2x2', 13.05, 13.86, 45.56, 45.83], ['LAZIO', '1x1', 11.34, 14.2, 40.73, 43.69],
  ['LIGURIA', '1x1', 7.47, 10.13, 43.76, 44.7], ['LOMBARDIA', '1x1', 8.27, 11.12, 44.55, 46.64], ['MARCHE', '1x1', 12.18, 13.92, 42.73, 43.98], ['MOLISE', '1x1', 13.92, 15.17, 41.35, 42.08],
  ['PIEMONTE', '1x1', 6.48, 9.12, 43.96, 46.06], ['PIEMONTE', '1x1.T1', 6.48, 9.12, 43.96, 46.06], ['PUGLIA', '1x1', 15.11, 19.37, 39.72, 42.79], ['SARDEGNA', '1x1', 8.1, 9.97, 39.01, 41.4], ['SICILIA', '1x1', 11.78, 15.69, 35.44, 38.86],
  ['TOSCANA', '1x1', 9.62, 12.33, 42.15, 44.52], ['TOSCANA', '1x1.T1', 9.62, 12.33, 42.15, 44.52], ['VALLE_DAOSTA', '1x1', 6.75, 7.8, 45.46, 45.95], ['VENETO', '1x1', 10.53, 13.18, 44.71, 46.7], ['VENETO', '1x1.T1', 10.53, 13.18, 44.71, 46.7]];
async function quota([reg, passo], lat, lon) {
  const n = `EL.LIDAR.${reg}.${passo}.DSM_LAST`, d = .00002, b = [lat - d, lon - d, lat + d, lon + d].map(v => v.toFixed(7)).join(',');
  // il servizio rimanda da https a http: ogni quota conta come due richieste. Chiederla subito in http da Cloudflare non funziona (provato il 16/12/2026)
  const r = await chiedi(`https://wms.pcn.minambiente.it/ogc?map=/ms_ogc/WMS_v1.3/servizi-LiDAR/LIDAR_${reg}.map&service=WMS&version=1.3.0&request=GetFeatureInfo&layers=${n}&query_layers=${n}&styles=&crs=EPSG:4326&bbox=${b}&width=3&height=3&i=1&j=1&format=image/png&info_format=text/plain`, 20000);
  if (!r.ok) throw new Error('laser ' + r.status);
  const t = await r.text(); if (/Exception/.test(t)) throw new Error('laser: risposta inattesa');
  const m = t.match(/Pixel Value;\s*-?\d+;(-?\d+(?:\.\d+)?);(?!\s*\d)/); return m ? +m[1] : null;
}
async function tetto(d, ctx) {
  const lat = +(+d.lat).toFixed(5), lon = +(+d.lon).toFixed(5), p = d.p;
  if (!inItalia(lat, lon) || !Array.isArray(p) || p.length < 2 || p.length > 36 || p.length % 2 || !p.every(v => Number.isInteger(v) && Math.abs(v) < 1200)) return json({ ok: false, errore: 'dati non validi' }, 400);
  return alBrowser(await conMemoria(`tetto/${lat}/${lon}/${p.join('.')}`, 180 * GIORNO, ctx, async () => {
    const lontano = z => Math.hypot((lon - (z[2] + z[3]) / 2) / (z[3] - z[2]), (lat - (z[4] + z[5]) / 2) / (z[5] - z[4]));
    const zone = LASER.filter(z => lon > z[2] && lon < z[3] && lat > z[4] && lat < z[5]).sort((a, b) => lontano(a) - lontano(b));
    const kx = 111320 * Math.cos(lat * Math.PI / 180), in_ = (z, i) => quota(z, lat - p[2 * i + 1] / 10 / 111130, lon + p[2 * i] / 10 / kx);
    let zona = null; for (const z of zone) if (await in_(z, 0) !== null) { zona = z; break; }       // il terreno si ricava dai punti attorno alla casa: nel modello del terreno del Ministero spesso restano gli edifici
    if (!zona) return json({ ok: true, q: null });
    const q = await Promise.all(Array.from({ length: p.length / 2 }, (_, i) => in_(zona, i).catch(() => undefined)));
    if (q.filter(v => v === undefined).length > q.length / 4) throw new Error('laser: troppe quote mancanti');
    return json({ ok: true, q: q.map(v => v == null ? null : +v.toFixed(2)) });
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

// temporanea: che cosa risponde il rilievo laser a Cloudflare, su un punto fisso
async function diagnosi() {
  const base = '://wms.pcn.minambiente.it/ogc?map=/ms_ogc/WMS_v1.3/servizi-LiDAR/LIDAR_LAZIO.map&service=WMS&version=1.3.0&request=GetFeatureInfo', q = '&styles=&crs=EPSG:4326&bbox=41.5846820,12.6600032,41.5847220,12.6600432&width=3&height=3&i=1&j=1&format=image/png&info_format=text/plain', o = [];
  for (const [n, u, opz] of [
    ['https last', 'https' + base + '&layers=EL.LIDAR.LAZIO.1x1.DSM_LAST&query_layers=EL.LIDAR.LAZIO.1x1.DSM_LAST' + q, {}],
    ['https dtm', 'https' + base + '&layers=EL.LIDAR.LAZIO.1x1.DTM&query_layers=EL.LIDAR.LAZIO.1x1.DTM' + q, {}],
    ['http last', 'http' + base + '&layers=EL.LIDAR.LAZIO.1x1.DSM_LAST&query_layers=EL.LIDAR.LAZIO.1x1.DSM_LAST' + q, {}],
    ['https manuale', 'https' + base + '&layers=EL.LIDAR.LAZIO.1x1.DSM_LAST&query_layers=EL.LIDAR.LAZIO.1x1.DSM_LAST' + q, { redirect: 'manual' }],
    ['https senza cache', 'https' + base + '&layers=EL.LIDAR.LAZIO.1x1.DSM_LAST&query_layers=EL.LIDAR.LAZIO.1x1.DSM_LAST' + q + '&z=' + Date.now(), { cache: 'no-store' }]]) {
    try { const r = await fetch(u, { headers: { 'User-Agent': AGENTE, Accept: '*/*' }, signal: AbortSignal.timeout(15000), ...opz }); o.push({ n, stato: r.status, url: r.url.slice(0, 60), dove: (r.headers.get('location') || '').slice(0, 60), server: r.headers.get('server'), cf: r.headers.get('cf-cache-status'), eta: r.headers.get('age'), testo: (await r.text()).slice(0, 500) }); } catch (e) { o.push({ n, errore: String(e).slice(0, 200) }); }
  }
  return json(o);
}