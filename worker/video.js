/* Video a pezzi: gli asset statici rispondono sempre con il file intero, mentre i browser per saltare a un punto
   (e Safari su iPhone anche solo per partire) chiedono un intervallo di byte. Qui si risponde 206 con quel pezzo. */
export function intervallo(testo, totale) {
  const m = /^bytes=(\d*)-(\d*)$/.exec((testo || '').trim());
  if (!m || (!m[1] && !m[2])) return null;
  const da = m[1] ? +m[1] : Math.max(0, totale - +m[2]);
  const a = m[1] && m[2] ? Math.min(+m[2], totale - 1) : totale - 1;
  return da < totale && da <= a ? [da, a] : 'fuori';
}

export async function video(request, env) {
  const chiede = request.headers.get('Range');
  const h = new Headers(request.headers);
  h.delete('Range');
  const r = await env.ASSETS.fetch(new Request(request.url, { method: request.method, headers: h }));
  if (r.status !== 200) return r;
  const testa = new Headers(r.headers), totale = +r.headers.get('Content-Length');
  testa.set('Accept-Ranges', 'bytes');
  const k = chiede && totale ? intervallo(chiede, totale) : null;
  if (!k) return new Response(r.body, { status: 200, headers: testa });
  if (k === 'fuori') {
    await r.body?.cancel();
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${totale}` } });
  }
  const [da, a] = k;
  testa.set('Content-Range', `bytes ${da}-${a}/${totale}`);
  testa.set('Content-Length', String(a - da + 1));
  if (!r.body) return new Response(null, { status: 206, headers: testa });
  const lettore = r.body.getReader();
  let qui = 0;
  const pezzo = new ReadableStream({
    async pull(c) {
      for (;;) {
        const { done, value } = await lettore.read();
        if (done) return c.close();
        const i = Math.max(0, da - qui), f = Math.min(value.length, a + 1 - qui);
        qui += value.length;
        if (f > i) c.enqueue(value.subarray(i, f));
        if (qui > a) { c.close(); await lettore.cancel(); return; }
        if (f > i) return;
      }
    },
    cancel() { return lettore.cancel(); }
  });
  // su Cloudflare la lunghezza dichiarata resta nella risposta solo con un flusso a lunghezza fissa
  const corpo = typeof FixedLengthStream === 'function' ? pezzo.pipeThrough(new FixedLengthStream(a - da + 1)) : pezzo;
  return new Response(corpo, { status: 206, headers: testa });
}
