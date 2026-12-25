/* Worker del sito visiorender.it (Cloudflare Workers con asset statici, vedi wrangler.jsonc).
   Tutte le pagine e i file sono serviti direttamente come asset; il Worker gira solo per /api/*
   (run_worker_first): l'invio dei moduli, la demo per pizzerie (/api/pizza/*, vedi pizza.js) e i dati
   della sezione Fotovoltaico della home (/api/fotovoltaico/*, vedi fotovoltaico.js). Fanno eccezione i video
   delle pagine cliente (/area-*/video/*), che passano da video.js per poter essere letti a pezzi. */
import { inviaModulo } from './modulo.js';
import { gestisciPizza, riepilogoSerale, Pizzeria } from './pizza.js';
import { gestisciFotovoltaico } from './fotovoltaico.js';
import { video } from './video.js';

export { Pizzeria };

const json = (dati, stato) => new Response(JSON.stringify(dati), {
  status: stato, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
});

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/modulo') {
      if (request.method !== 'POST') return json({ ok: false, errore: 'usa POST' }, 405);
      return inviaModulo(request, env);
    }
    if (pathname.startsWith('/api/pizza/')) return gestisciPizza(request, env);
    if (pathname.startsWith('/api/fotovoltaico/')) return gestisciFotovoltaico(request, ctx);
    if (pathname.startsWith('/api/')) return json({ ok: false, errore: 'non trovato' }, 404);
    if (pathname.endsWith('.mp4')) return video(request, env);
    return env.ASSETS.fetch(request);
  },
  // cron di wrangler.jsonc: riepilogo serale della demo pizzeria via email (se l'indirizzo e' impostato)
  async scheduled(event, env, ctx) {
    ctx.waitUntil(riepilogoSerale(env));
  }
};
