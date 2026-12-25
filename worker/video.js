/* Video a pezzi: gli asset statici rispondono sempre con il file intero, mentre i browser per saltare a un punto
   (e Safari su iPhone anche solo per partire) chiedono un intervallo di byte. Il pezzo lo ritaglia la cache di
   Cloudflare (Cache API), che risponde 206 da sola: scorrere il file qui dentro supera il tempo di calcolo del Worker
   e il pezzo arriva vuoto. Se qualcosa non va si manda il file intero, come farebbe l'asset statico.
   La cache vuole sapere la lunghezza, che il binding ASSETS non dichiara: sta in misure.json accanto ai video. */
export function intervallo(testo, totale) {
  const m = /^bytes=(\d*)-(\d*)$/.exec((testo || '').trim());
  if (!m || (!m[1] && !m[2])) return null;
  const da = m[1] ? +m[1] : Math.max(0, totale - +m[2]);
  const a = m[1] && m[2] ? Math.min(+m[2], totale - 1) : totale - 1;
  return da < totale && da <= a ? [da, a] : 'fuori';
}

async function lunghezza(url, env) {
  const i = url.pathname.lastIndexOf('/') + 1;
  const r = await env.ASSETS.fetch(new Request(new URL(url.pathname.slice(0, i) + 'misure.json', url)));
  return r.ok ? +(await r.json())[url.pathname.slice(i)] || 0 : 0;
}

async function daCache(chiave, k, totale, prendi) {
  const cerca = () => caches.default.match(new Request(chiave, { headers: { Range: `bytes=${k[0]}-${k[1]}` } }));
  const gia = await cerca();
  if (gia) return gia;
  const r = await prendi('GET');
  if (r.status !== 200) return null;
  const fisso = new FixedLengthStream(totale);
  const copia = new Response(fisso.readable, { headers: {
    'Content-Type': 'video/mp4', 'Content-Length': String(totale), 'Cache-Control': 'public, max-age=2592000' } });
  await Promise.all([r.body.pipeTo(fisso.writable), caches.default.put(chiave, copia)]);
  return cerca();
}

export async function video(request, env) {
  const url = new URL(request.url), chiede = request.headers.get('Range');
  const h = new Headers(request.headers);
  h.delete('Range');
  h.delete('If-Range');
  const prendi = metodo => env.ASSETS.fetch(new Request(request.url, { method: metodo, headers: h }));
  if (chiede && request.method === 'GET') {
    try {
      const testa = await prendi('HEAD');
      if (testa.status !== 200) return prendi('GET');
      const totale = await lunghezza(url, env), k = totale ? intervallo(chiede, totale) : null;
      if (k === 'fuori') return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${totale}` } });
      if (k) {
        // la versione del file sta nell'indirizzo della copia: a video nuovo, copia nuova
        const chiave = `${url.origin}${url.pathname}?copia=${encodeURIComponent(testa.headers.get('ETag') || '')}-${totale}`;
        const r = await daCache(chiave, k, totale, prendi);
        if (r?.status === 206) {
          const t = new Headers(testa.headers);
          t.set('Accept-Ranges', 'bytes');
          t.set('Content-Range', `bytes ${k[0]}-${k[1]}/${totale}`);
          t.set('Content-Length', String(k[1] - k[0] + 1));
          return new Response(r.body, { status: 206, headers: t });
        }
        await r?.body?.cancel();
      }
    } catch (e) { console.error('video a pezzi', e); }
  }
  const r = await prendi(request.method), t = new Headers(r.headers);
  if (r.status === 200) t.set('Accept-Ranges', 'bytes');
  return new Response(r.body, { status: r.status, headers: t });
}
