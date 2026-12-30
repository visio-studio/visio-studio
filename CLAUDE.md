# VISIO Studio — Sito web

Sito vetrina one-page di **VISIO Studio**, studio di rendering architettonico a Roma.

- Repository GitHub: https://github.com/visio-studio/visio-studio
- **Sito live (GitHub Pages): https://visio-studio.github.io/visio-studio/** — ogni push su `main` aggiorna il sito pubblico dopo 1-2 minuti.
- **Hosting principale: Cloudflare Workers (con asset statici) — https://visiorender.it** (da novembre 2026; prima Netlify, abbandonato perché il piano Free esauriva i crediti di build). Il Worker si chiama `visio-studio` ed è collegato al repo GitHub con Workers Builds: a ogni push su `main` Cloudflare esegue `npx wrangler deploy` secondo `wrangler.jsonc`. Tutto il repo è pubblicato come asset statici, tranne i file elencati in `.assetsignore`. Intestazioni e cache stanno in `_headers`. **Non creare una cartella `functions/`**: è il formato di Cloudflare Pages e su Workers fa fallire la build (successo il 17/11/2026). Il codice lato server va in `worker/`. `netlify.toml` resta solo come storico.
- **Moduli (contatti `#ct-form` in home e `#pv-form` in `preventivo.html`)**: POST multipart su `/api/modulo`, cioè il Worker (`worker/index.js` → `worker/modulo.js`), che inoltra via **Resend** a `info@visiorender.it` con «Rispondi a» sull'email del visitatore (honeypot `bot-field`, allegato max 8 MB, solo da origine visiorender.it). Serve il segreto `RESEND_API_KEY` nel Worker `visio-studio` (Cloudflare → Workers & Pages → visio-studio → Settings → Variables and secrets; facoltativi `MAIL_TO` e `MAIL_FROM`) e il dominio verificato in Resend. Senza chiave la funzione risponde 503 e la pagina mostra l'errore con WhatsApp ed email. I moduli NON funzionano su GitHub Pages né in locale. GitHub Pages è deprecato.

## Prima di iniziare

**Leggi `NOTE-DI-LAVORO.md`**: contiene lo stato del progetto, le cose ancora da
fare, le decisioni già prese e i tranelli tecnici di questo ambiente. Sta nel
repository apposta, così è disponibile da qualsiasi computer dopo un `git pull`.
Aggiornalo quando cambia qualcosa di strutturale.

## Struttura del progetto

- **`index.html`** — l'UNICO file su cui lavorare. Contiene tutto: HTML, CSS (nel `<style>`) e JavaScript inline. Nessun build step, nessuna dipendenza: si apre direttamente nel browser.
- `index-backup.html` — copia di sicurezza, NON modificarla (la vera cronologia è su git).
- `img/journey-2/frame-0001.jpg … frame-0145.jpg` — sequenza di frame (12fps) per la sezione journey con scrub allo scroll (ha sostituito il vecchio video mp4).
- `img/esterni-2/frame-0001.jpg … frame-0060.jpg` — sequenza dell'area esterna (ha sostituito `img/esterni`, che aveva la filigrana di Gemini). Se si rigenera, creare `esterni-3`: la cache `immutable` di `netlify.toml` servirebbe i vecchi file a chi c'è già stato.
- `img/room-360-tour.jpg` — panorama equirettangolare per la stanza 360° della sezione VR.
- `img/` — altre immagini (render, lidar, luci).
- I file `visio-journey*.mp4` eventualmente presenti in locale sono residui non più usati dal sito.
- `faq.html` — pagina Domande frequenti, con schema JSON-LD `FAQPage`.
- `privacy.html` e `cookie.html` — informativa privacy e pagina cookie. **Il sito non ha cookie di profilazione né statistiche, quindi non ha banner**: se si aggiunge Analytics o un pixel, il banner diventa obbligatorio (vedi `NOTE-DI-LAVORO.md` §7).
- `font/` — i font (Cormorant Garamond e Inter) sono ospitati sul dominio, non presi da Google: serve a non trasmettere l'IP dei visitatori a terzi. Il foglio è `font/visio.css`, i nomi dei file non vanno cambiati (cache `immutable`).
- `sole/` — **studio del sole 3D** (visiorender.it/sole/): pagina generata, non modificarla a mano. Il sorgente è in `strumenti/sole-src/` (Vite + three.js, edifici e mappe da OpenStreetMap); si rigenera con `cd strumenti/sole-src && npm install && npm run build:sito`, che riscrive la cartella `sole/`. Le richieste a OpenStreetMap partono solo dopo il consenso del visitatore (vedi privacy, voce `#sole`). I modelli di progetto si importano in SKP (letti nel browser con la libreria OpenSKP, in un worker), GLB, DAE, KMZ (con posizione geografica, se c'è), OBJ, FBX, STL, e si spostano trascinandoli sulla mappa; i file non lasciano il computer del visitatore.
- `fotovoltaico/app.js` + `worker/fotovoltaico.js` — sezione `#fotovoltaico` della home: il primo è il 3D (WebGL2 a mano, niente librerie) con i conti, scaricato solo all'uso (con `tetto.js`, che riconosce le falde, e `modello.js`, che legge i modelli 3D caricati); il secondo inoltra le richieste a Photon/Nominatim, ANNCSU (civici ufficiali, con i codici di `worker/comuni.js`), OpenFreeMap, foto aeree (Regione Lazio, Geoportale Nazionale), rilievo laser dei tetti (Geoportale Nazionale) e PVGIS. Prezzi, detrazioni e ipotesi stanno nel blocco `IPOTESI` in cima ad `app.js`. Se `app.js` cambia, alzare `?v=` nell'`import` di `index.html`; per `tetto.js` e `modello.js` nei loro `import`.
- `preventivo.html` — configuratore di preventivo con fasce di prezzo (vedi `NOTE-DI-LAVORO.md`). I prezzi stanno tutti nel blocco `LISTINO` in cima al file.
- `esempio/index.html` — sito cliente di esempio (Villa Ferrara), in `noindex`.
- `presentazione/` — presentazione dei servizi (visiorender.it/presentazione/, `noindex`, non collegata al sito) e il PDF da inviare `VISIO-Studio-servizi.pdf`. È generata dalla presentazione Slides su claude.ai: non modificarla a mano, rigenerarla da lì.
- `strumenti/genera-accesso.py` — genera i codici cifrati dell'area riservata.
- `modelli/madia.glb` + `madia-3d.json` — la madia è un modello 3D vero, disegnato in WebGL scritto a mano (niente three.js). Il JSON si rigenera dal GLB con `strumenti/glb-a-json.py`; `strumenti/verifica-montaggio.py` controlla che i pezzi non si compenetrino durante il montaggio.
- `_test-madia.html` — banco di prova isolato della madia 3D (in `noindex`).
- `backup/esploso-madia-svg.html` — vecchia versione vettoriale dell'esploso madia, sostituita prima dai fotogrammi e ora dal modello 3D.
- `.nojekyll` — necessario per il deploy su GitHub Pages, non rimuoverlo.
- `favicon.svg`, `favicon.ico`, `apple-touch-icon.png` — icona del sito (la V dorata su tessera scura), collegata nel `<head>` di tutte le pagine. Se si rigenera, tenere gli stessi nomi: Google e i browser si aspettano indirizzi stabili.
- `_headers` — intestazioni degli asset Cloudflare: sicurezza, cache lunga e `immutable` su sequenze di fotogrammi e font, tipi USDZ/GLB. Se si aggiunge o rigenera una sequenza, aggiornare la regola qui.
- `wrangler.jsonc`, `.assetsignore`, `worker/index.js`, `worker/modulo.js` — configurazione del Worker, file esclusi dalla pubblicazione, instradamento di `/api/*` e invio dei moduli per email (vedi sopra).
- `netlify.toml` — vecchia configurazione Netlify, non più usata.
- `pizza/` + `worker/pizza.js` — demo di ordini dal tavolo per un cliente pizzeria (Il Presidente; `visiorender.it/pizza/`, `noindex`, non collegata al sito). Menu e prezzi in `pizza/listino.json`, letto anche dal Worker; ordini in un Durable Object (`PIZZERIA` in `wrangler.jsonc`); presentazione animata con voce per venderla in `pizza/presentazione/`, generica, senza il nome del cliente (voce ElevenLabs via Higgsfield, divisa per schermata con `strumenti/pizza-voce-dividi.py`); dettagli in `NOTE-DI-LAVORO.md`, ultima sezione.
- `robots.txt`, `sitemap.xml`, `llms.txt` — file per l'indicizzazione da parte di motori di ricerca e crawler AI (GPTBot, ClaudeBot, PerplexityBot, Google-Extended, ecc.). Se cambia l'URL del sito o l'elenco dei servizi, aggiornali insieme a `index.html`.

## SEO / ottimizzazione per motori AI (GEO)

- Il `<head>` contiene meta description, Open Graph, Twitter Card, canonical e uno schema JSON-LD `ProfessionalService` con nome, email, telefono, area servita e lista servizi (`makesOffer`). I contatti reali (email `info@visiorender.it`, telefono/WhatsApp `+39 342 668 4232`) sono allineati fra pagina, JSON-LD e `llms.txt`: se cambiano, aggiornali in tutti e tre. I dati societari — **Michelessi Corporation Srl, Via Nettunense 117, 04011 Aprilia (LT), P.IVA 03294220599** — stanno nel piede di ogni pagina, nell'informativa e nel JSON-LD (`legalName`, `vatID`, `address`): stessa regola, si cambiano in tutti e tre. Non ci sono profili social (i segnaposto Instagram/LinkedIn sono stati rimossi): quando ci saranno account reali, aggiungerli in pagina e come array `sameAs` nel JSON-LD.
- C'è un `<h1>` e un blocco di riepilogo dei servizi, entrambi nascosti visivamente con la classe `.sr-only` (stessa tecnica standard di accessibilità: il contenuto esiste nel DOM per crawler/screen reader, ma non altera il design).
- I testi della sezione journey (`#stag`, `#stxt`) partono ora precompilati con il testo della prima fase (invece che vuoti), perché molti crawler AI non eseguono JavaScript e altrimenti non vedrebbero mai quel testo. La funzione di scrub in JS è stata adattata (controlla anche l'assenza della classe `.v`, non solo il testo) per gestire correttamente il caso in cui il testo sia già quello atteso.

## Contenuto della pagina (sezioni in ordine)

L'ordine segue una logica narrativa voluta: aggancio → panoramica servizi → prova (render) → metodo (LiDAR) → esperienza (VR/AR) → garanzia di completezza (documenti) → servizi di dettaglio (arredo, esterni, sole, luce) → bonus finale (sito dedicato) → fiducia (stats, chi siamo) → chiusura (statement, contatti). Se si aggiungono nuove sezioni, inserirle nel punto della sequenza che rispetta questa logica, non in fondo per comodità.

1. **Loader** con logo SVG VISIO animato "a disegno" (`.logo-draw`, stroke-dashoffset) + cursore custom dorato (`#cur-d`, `#cur-r`). Si alza quando il primo fotogramma della journey è pronto (min 1,5 s, max 9 s), non a tempo fisso, e blocca lo scroll finché è su — vedi `NOTE-DI-LAVORO.md` §3 "Apertura del sito"
2. **Navbar** (`#nav`) — solo logo (cliccabile, torna in cima) e hamburger, a ogni larghezza. Voci e CTA vivono nel menu a schermo intero `#mmenu`
3. **Journey** (`#journey`) — canvas sticky (`#sv`) che disegna la sequenza di frame `img/journey-2/` legata allo scroll, testi che cambiano (`#stag`, `#stxt`), barra progresso (`#spb`)
4. **Intro servizi** (`#intro-servizi`) — griglia di 9 card cliccabili (3×3) (`.sv-card`, attributo `data-go="#id-sezione"`) che scrollano alla sezione corrispondente. **L'ordine delle card deve rispecchiare l'ordine reale delle sezioni in pagina** (e i valori `--i:0..8` lo stile del loro effetto di comparsa in cascata) — se si sposta una sezione, riordinare anche la card qui.
5. **Render gallery** (`#render-gallery`) — strip orizzontale sticky con contatore e aggancio morbido allo scroll
   - **Casa dimostrativa** (`#casa-demo`, dopo la gallery) — anteprima di `/area-mat26/` e del suo modello 3D: filmato a cinque capitoli (`img/casa-demo/anteprima-1-o|v.mp4`, scaricato solo avvicinandosi) con le etichette che lo seguono, lente sui tubi nel muro, telefono con gli avvisi dell'app. Tempi dei capitoli e settimane del cantiere sono nello script «CASA DIMOSTRATIVA»; se si rifà il filmato alzare il numero nel nome (cache `immutable`). Non ha una card in `#intro-servizi`.
6. **Sezione LiDAR** (`#lidar-section` + `#lidar-after`) — nuvola di punti 3D animata (canvas `#lidar-cv`) e il render finale
7. **VR scroll** (`#vr-scroll`) — zoom nel visore fino a entrare nella stanza 360° navigabile: rendering WebGL con proiezione prospettica, panorama `img/room-360-tour.jpg`
8. **VR/AR** (`#vrar`) — demo interattiva telefono-mirino sulla stanza (vuota/arredata)
   - **QR di cantiere** (`#qr-cantiere`, dopo `#vrar`) — il cartello QR in cantiere apre il modello AR agganciato allo spazio: illustrazione SVG animata (cantiere fuori dal telefono, progetto dentro), 4 passi, un QR per mestiere. Non ha una card in `#intro-servizi` (la griglia resta 3×3).
9. **Documenti** (`#documenti`) — documentazione tecnica completa: planimetrie quotate, modello 3D, schemi impianti, computo metrico, render alta risoluzione, video
10. **Arredo** (`#arredo`) — montaggio della madia in 3D (canvas WebGL `#madia-cv` in `#esploso-wrap`, modello `madia-3d.json`) legato allo scroll, con le quattro finiture + i tre modi di servizio (fornitori, scheda tecnico-esecutiva, chiavi in mano) e il confronto prima/dopo render-realtà
11. **Esterni** (`#esterni`) — progettazione area esterna, timelapse allo scroll (`img/esterni-2`, caricato in differita poco prima di servire)
12. **Esposizione solare** (`#solare`) — orientamento della casa, pannelli solari e ombre sul contesto. Canvas 2D scritto a mano (`#so-cv`): casa in assonometria con il sole vero su Roma (ora solare) per solstizi ed equinozio, ombra, percorso del sole e quota di sole sulla falda sud; si ruota trascinando. Il pulsante porta allo strumento completo `/sole/`
   - **Fotovoltaico** (`#fotovoltaico`, chiara, dopo `#solare`) — calcolo dal vero: indirizzo → casa e falde del tetto riconosciute da sole (o modello 3D caricato se la casa non c'è) → pannelli → produzione PVGIS, schema elettrico di massima, conti e rientro. Non ha una card in `#intro-servizi` (la griglia resta 3×3): ci si arriva dalla fascia `.fv-richiamo` sotto la griglia e dal menu. Programma in `fotovoltaico/app.js`, dati da `/api/fotovoltaico/*`; dettagli in `NOTE-DI-LAVORO.md`
13. **Illuminazione** (`#illumino`) — confronto luci interattivo
14. **Sito dedicato** (`#sito-dedicato`) — presentato come servizio "bonus" verso fine pagina, non tra i servizi tecnici. L'accesso all'area riservata sta nel menu (vedi `NOTE-DI-LAVORO.md` §4)
15. **Stats + processo** (`#stats`) — otto numeri in tessere di vetro, con conteggio animato e comparsa a cascata (`.stat-i`, variabile `--i`)
16. **Recensioni** (`#recensioni`) — fascia di sei recensioni di clienti veri, che scorre da sola su desktop (in pausa al passaggio del mouse) e si scorre col dito su mobile. **Qui dentro non si scrivono testi inventati**: sarebbero recensioni false, vietate dal Codice del consumo
17. **Chi siamo** (`#chi`)
18. **Statement** (`#statement`) + **Contatti** (`#contatti`)

## Stile e convenzioni

- Palette: oro `#C9A96E` su dark `#0A0A0A`, varianti light `#FAFAF8` (variabili CSS in `:root`)
- Font: Cormorant Garamond (titoli, classe `.serif`) + Inter (testo)
- CSS compatto su una riga per regola, ID/classi molto corti (es. `#stw`, `.nl`, `.ncta`) — mantieni questo stile
- Lingua del sito: italiano
- Testare sempre anche su mobile/Safari iOS (fix specifici WebKit e overscroll orizzontale bloccato)

## Workflow

- L'utente a volte lavora da un altro PC: **all'inizio della sessione fai sempre `git pull`** per essere sicuri di partire dall'ultima versione, e verifica con `git status` che non ci siano sorprese.
- Lavora direttamente su `index.html`
- Committa spesso con messaggi brevi in italiano (come lo storico esistente)
- Push su `origin main` quando l'utente lo chiede (il push pubblica sul sito live)
- **Un push = una build Netlify contata**: accumulare le modifiche della sessione e pubblicare una volta sola, committando in locale quanto si vuole
