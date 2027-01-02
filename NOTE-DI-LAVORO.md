# Note di lavoro — VISIO Studio

Stato del progetto, decisioni prese e cose ancora da fare.
**Questo file sta nel repository**, quindi si sincronizza con `git pull` ed è
disponibile su qualsiasi computer. Aggiornalo quando cambia qualcosa di
strutturale: è la memoria condivisa del progetto.

Ultimo aggiornamento: 4 novembre 2026 (studio del sole).

---

## 1. Cose da fare, in ordine di urgenza

### Legale — resta solo roba di pannello, non di codice
Fatto il 1 settembre: `privacy.html`, `cookie.html`, dati societari e P.IVA nel
piede di tutte le pagine, riga sull'informativa sotto i due moduli, font portati
in casa. Dettagli e ragionamento nel §7. Restano tre cose fuori dal repository:

- **La notifica dei moduli su Netlify** punta ancora al vecchio indirizzo:
  pannello → Forms → notifications → `info@visiorender.it`.
- **Roma o Aprilia?** La sede legale è ad Aprilia (LT), ma tutto il sito è
  costruito su "Roma": titolo, descrizione, `areaServed`, testi. Nello schema ho
  messo l'indirizzo vero come `address` e Roma+Lazio come `areaServed`, che è la
  lettura onesta (si opera a Roma, la società ha sede ad Aprilia). Se un domani
  si apre una scheda Google Business, l'indirizzo lì dev'essere quello vero,
  altrimenti la verifica salta.
- **I periodi di conservazione** nell'informativa (24 mesi per le richieste che
  non diventano incarico, 10 anni per i documenti contabili) sono una proposta
  ragionevole, non un dato che mi ha dato Matteo: se il commercialista dice
  altro, si cambia quella riga.

### Recensioni — fatte, ma se ne aggiungono altre si fa così
La fascia `#recensioni` (fra i numeri e "chi siamo") contiene **sei recensioni di
clienti veri**, date da Matteo il 31 agosto 2026. Nome puntato (`Marco R.`) per
non esporre il cognome; la seconda riga è il servizio di cui parla la recensione
stessa, ricavato dal testo — non inventarlo.

Le carte sono scritte **due volte** nell'HTML: la copia con `aria-hidden` serve a
far richiudere lo scorrimento senza salti. Se se ne aggiunge una, va aggiunta in
entrambi i gruppi. Su desktop la fascia scorre da sola e si ferma al passaggio
del mouse; dove non c'è il mouse l'animazione è spenta e si scorre col dito
(`@media (hover:none)`), altrimenti il testo scapperebbe mentre lo si legge.

**Non si scrivono recensioni inventate**, nemmeno "di esempio" e nemmeno con nomi
di fantasia credibili: chi legge le prende per vere ed è una pratica commerciale
ingannevole (Codice del consumo, art. 21-23). Servono clienti veri.

Non è stato messo il markup `AggregateRating` nel JSON-LD: Google non ammette i
"self-serving reviews" (recensioni sul proprio conto raccolte da sé) per i rich
snippet delle attività locali, e marcarle porterebbe una penalizzazione invece
che una stellina.

### La journey sfocata — mezzo passo fatto, manca il sorgente grande
**Il problema:** i fotogrammi sono **1152x864** e il canvas li disegna a tutto
schermo fino a 2x (su un portatile retina ~2880x1800). Vengono ingranditi due
volte e mezzo, ed e per questo che scorrendo si vedono molli. Nessuna riga di
codice puo inventare i pixel che mancano.

**Cosa e stato fatto il 31 agosto:** `img/journey-2` sostituisce `img/journey`.
Stessa misura e stessi 145 fotogrammi, ma con una **maschera di contrasto**
(PIL, `UnsharpMask(radius=1.1, percent=95, threshold=2)`, qualita 64,
`optimize`, `progressive`) applicata prima della compressione: il browser
ingrandisce un'immagine gia incisa e il risultato e visibilmente meno molle, a
parita di peso (8,2 MB contro 7,6). E un cerotto, non la cura.

    python3 -c "
    from PIL import Image, ImageFilter; import glob, os
    os.makedirs('img/journey-3', exist_ok=True)
    for f in sorted(glob.glob('img/journey-2/frame-*.jpg')):
        Image.open(f).convert('RGB').filter(ImageFilter.UnsharpMask(1.1,95,2)).save(
            'img/journey-3/'+os.path.basename(f),'JPEG',quality=64,optimize=True,progressive=True)"

**La cura vera:** rifare i fotogrammi da un sorgente piu grande.

- **Prima di generare un video nuovo, cercare l'mp4 originale** (`visio-journey*.mp4`
  sul Mac): se e a 1080p o piu, i fotogrammi attuali sono stati estratti
  rimpicciolendo, e basta ri-estrarli. Costa zero.
- Video nuovo, se serve: **almeno 1920 di larghezza**, meglio 2560, in **16:9**
  (il canvas ritaglia in "cover": un 4:3 viene tagliato e ingrandito ancora di
  piu), movimento di camera lento e continuo.
- **Controllare l'angolo in basso a destra**: i video generati con Gemini
  portano li il rombo della filigrana (e gia successo con `img/esterni`).
- Si estrae a 12 fps in una cartella **nuova** (`img/journey-3`) e si aggiorna la
  regola in `netlify.toml` piu i due riferimenti in `index.html`.
- Meglio **meno fotogrammi ma piu grandi**: 96 a 1920 pesano quanto 145 a 1152.

**Da questa sessione non si possono generare immagini ne video:** l'MCP
`nano-banana` sta sul Mac di Matteo e comunque fa solo immagini. Il video lo
produce lui.

### Dominio visiorender.it — collegato il 25 agosto 2026
Comprato su Aruba l'8 agosto insieme alla casella email. Dominio **attivo**
(`Status: ok`, scadenza 2027-08-08), posta configurata (`MX: mx.visiorender.it`).

**Record impostati** nel pannello Aruba (Dominio → Gestione DNS e Name Server,
che apre `dns-panel.aruba.it`):

| Tipo  | Nome | Valore                    |
|-------|------|---------------------------|
| A     | `@`  | `75.2.60.5` (era 62.149.128.40, parcheggio Aruba) |
| CNAME | `www`| `visiorender.netlify.app` (era visiorender.it)    |

Su Netlify il dominio era già stato aggiunto l'8 agosto (`visiorender.it`
principale, `www` che reindirizza).

**I record MX non sono stati toccati.** Nel pannello Aruba i record `mail` e
`mx` sono protetti (*Nessuna operazione*) e gli MX stanno in una scheda
separata: la posta non rischia nulla modificando A e CNAME.

**Correzione a una nota precedente: Aruba supporta i record ALIAS.** Netlify li
preferisce all'A record (`ALIAS @ → apex-loadbalancer.netlify.com`) perché
seguono automaticamente eventuali cambi di IP. Abbiamo usato l'A record, che è
il ripiego documentato da Netlify e funziona; **se un domani il sito smettesse
di rispondere sul dominio senza motivo apparente, la prima cosa da verificare è
se Netlify ha cambiato quell'IP** — e in quel caso conviene passare ad ALIAS.

**Propagazione completata il 25 agosto 2026.** I nameserver autoritativi Aruba
(`dns.technorail.com`) e i resolver pubblici (8.8.8.8, 1.1.1.1) rispondono
`75.2.60.5`, `www` punta a `visiorender.netlify.app`, gli MX sono intatti. Il
sito risponde in HTTP.

**Il certificato HTTPS: stato bloccato, sbloccato il 26 agosto 2026.**
Per settimane Netlify ha risposto *"We could not provision a Let's Encrypt
certificate"* e il pulsante *Verify DNS configuration* non produceva alcun
effetto, nemmeno con il DNS ormai corretto. Non era un problema di DNS:
verificati e tutti a posto apex, www, assenza di CAA, assenza di DNSSEC,
nameserver, e nessun redirect nostro che intercettasse
`/.well-known/acme-challenge/` (`netlify.toml` non ha regole di redirect).

Era lo **stato interno di Netlify rimasto incastrato** dai tentativi falliti di
quando il dominio puntava ancora ad Aruba. La cura: *Options → Remove domain*
sul dominio primario e poi ri-aggiungerlo con *Add a domain → Add a domain you
already own*. Subito dopo *Verify DNS configuration* ha finalmente risposto
**"DNS verification was successful"**. Il sito non ha mai smesso di rispondere
durante l'operazione, e `www` si ricrea da solo come redirect.

L'emissione vera e propria puo restare indietro ancora un po': Let's Encrypt
limita i tentativi falliti (5 per host all'ora) e ne erano stati accumulati
molti. Se serve rifarlo: premere *Provision certificate* una volta sola e
aspettare, senza insistere, perche ogni tentativo fallito allunga l'attesa.

**Attenzione all'interfaccia di Netlify:** i dialoghi di conferma hanno una
dissolvenza in entrata, e un clic dato troppo presto viene assorbito senza fare
nulla — sembra che il pulsante non funzioni. Aspettare un paio di secondi e
cliccare il pulsante per riferimento, non a coordinate.

Attenzione a una trappola nel diagnosticare: **il resolver di macOS tiene in
cache il vecchio IP Aruba** (`62.149.128.40`, server Microsoft-IIS) molto più a
lungo dei resolver pubblici. Se `curl` mostra ancora la pagina Aruba mentre
`dig` dice `75.2.60.5`, non è un problema di DNS: è la cache locale. Confrontare
sempre `dscacheutil -q host -a name visiorender.it` con `dig @8.8.8.8`, e
provare il sito con `curl --resolve visiorender.it:443:75.2.60.5`.

**Posta: attiva.** Il servizio è provvisionato e l'account amministratore
`postmaster@visiorender.it` esiste con password impostata (pannello Aruba →
Servizi di posta → Caselle di posta). Da lì, con il pulsante *Gestisci caselle*,
si creano e configurano gli indirizzi del dominio: quel passaggio richiede le
credenziali del postmaster, quindi lo fa Matteo.

Parametri per il client: `imaps.aruba.it` 993 SSL in arrivo, `smtps.aruba.it`
465 SSL in uscita, nome utente = **indirizzo email completo** (l'errore più
comune è metterci solo la parte prima della chiocciola). Se il client dà errore
di autenticazione con parametri giusti, verificare che **IMAP sia attivo**: su
Aruba è un servizio aggiuntivo, e senza si ha solo POP3 — inadatto a chi lavora
da più computer, perché i messaggi scaricati spariscono dagli altri dispositivi.


### Listino interno collegato al form preventivi
Richiesta esplicita di Matteo, da sviluppare insieme: un listino **non
pubblico** che permetta di stimare rapidamente un preventivo a partire da ciò
che il cliente indica nel form. Implica probabilmente di arricchire il form
contatti con i campi che alimentano la stima (tipo progetto, numero ambienti,
servizi richiesti). Al pubblico si continua a comunicare "preventivo su misura,
si va a progetto e non a singola vista".

### Madia — da migliorare
Il montaggio fotorealistico funziona (vedi §3) ma è incompleto:

- **Configuratore rimosso**: finiture, maniglia e base pilotavano i tracciati
  SVG e senza quelli lanciavano errori. Per riaverli servono immagini dedicate
  del mobile finito in noce, salvia e antracite (3 generazioni, ~18 crediti),
  da mostrare al click sul canvas. Le regole CSS (`.esp-sw`, `.esp-opt`,
  `.esp-swatches`, `.esp-optrow`) sono rimaste nel foglio di stile, pronte.
- Il **backup della versione vettoriale** con tutte le sue funzioni sta in
  `backup/esploso-madia-svg.html`.

### Pagine cliente vere
La struttura è pronta ma esiste solo l'esempio. Per ogni cliente: creare la
cartella con la sua pagina e generare il codice (vedi §4).

### Titoli disallineati nella gallery render
Le slide 02, 03 e 06 hanno titoli che non corrispondono alle foto: un soggiorno
intitolato "Vialetto d'Ingresso", la villa notturna "Bagno Padronale", la
terrazza "Cabina Armadio". Da sistemare quando si decidono i titoli giusti.

---

## 2. Come si lavora su questo progetto

### Non pubblicare a ogni modifica

**Ogni push su `main` fa partire una ricostruzione su Netlify, e le build del
piano gratuito sono contate.** Accumulare tutte le modifiche di una sessione,
verificarle in locale, e fare **un solo push alla fine**. Committare in locale
quanto si vuole: e il push che costa, non il commit.


- **`git pull` all'inizio di ogni sessione.** Matteo lavora da due computer.
- Si lavora su `index.html` (tutto inline: HTML, CSS, JS). Le pagine separate
  sono `faq.html` e `esempio/index.html`.
- Commit brevi in italiano, push su `origin main`.
- Quando cambia l'elenco dei servizi o l'URL, aggiornare **anche**
  `sitemap.xml`, `llms.txt` e il JSON-LD nel `<head>`.

### Il pannello di anteprima integrato non basta
Questo è il tranello che fa perdere più tempo. Nel Browser pane di Claude Code:

- `requestAnimationFrame` **non gira** e lo scroll con gesture va in timeout;
- gli screenshot vengono renderizzati a scroll ≈ 0 e diventano neri se la
  pagina è scrollata altrove.

Quindi **journey, LiDAR, VR 360, realtà aumentata, timelapse esterni e
montaggio madia lì non si animano.** Non è un bug del sito. Per verificarli
davvero serve un browser vero:

```bash
cd ~/Desktop/visio-studio && python3 -m http.server 4601
open -a "Google Chrome" http://localhost:4601/index.html
```

Il server configurato in `.claude/launch.json` **non funziona su questo Mac**
(permessi macOS sulla cartella Scrivania): il file è stato svuotato apposta.

Per verificare una singola sezione senza browser, il metodo che funziona è
estrarla in una pagina di prova temporanea, simulare il progresso
sovrascrivendo `wrap.getBoundingClientRect` e poi fare lo screenshot.

---

## 3. Sezioni animate allo scroll

Tutte seguono lo stesso schema: un contenitore alto più schermate, un figlio
`position:sticky`, e il progresso calcolato come
`-wrap.getBoundingClientRect().top / (wrap.offsetHeight - innerHeight)`.

| Sezione | Contenitore | Contenuto |
|---|---|---|
| Journey | `#journey` | 145 fotogrammi in `img/journey-2/` |
| LiDAR | `#lidar-section` | nuvola di punti su canvas |
| VR 360 | `#vr-scroll` (450vh) | panorama WebGL |
| Esterni | `#ex-wrap` (430vh) | 60 fotogrammi in `img/esterni-2/` |
| Sito dedicato | `#sd-wrap` | dispositivi + mini-sito |
| Madia | `#esploso-wrap` (620vh) | modello 3D WebGL (`madia-3d.json`) |

**Usare sempre il ciclo `requestAnimationFrame`, non l'evento `scroll`**: è lo
schema della journey, l'unico collaudato su tutti i browser qui.

### Da video a fotogrammi
`ffmpeg` non è installato: si usa quello incluso in Python.

```bash
FF=$(python3 -c "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())")
"$FF" -i ~/Desktop/video.mp4 -vf "fps=12" -q:v 3 img/CARTELLA/frame-%04d.jpg
```

12 fps è la densità giusta: 8 secondi danno 96 fotogrammi, circa 4 MB.
**Controllare le bande nere**: i video generati da AI escono spesso 4:3 dentro
un fotogramma 16:9. Se ci sono, verificare che il soggetto stia dentro l'area
utile anche nell'ultimo fotogramma e poi ritagliare **in modo uniforme** tutti i
fotogrammi. Riempire le bande estendendo lo sfondo produce striature: scartato.

### Il tour 360
I panorami generati da AI **non chiudono mai la sfera**: i due bordi non
combaciano. La cucitura si misura confrontando prima e ultima colonna con una
colonna a caso — in un 360 vero il rapporto è ~20×, in uno generato ~1×.

La dissolvenza circolare **non** è la soluzione: crea una banda a doppia
esposizione che si nota subito. Ha funzionato il **raccordo speculare**:
sostituire la coda con una copia specchiata della testa (~27°), ammorbidendo
solo l'innesto. Giuntura misurata: 0,0.

Di conseguenza la rotazione è limitata alla porzione pulita: **da -93° a +115°**
(`sweep = π·1.1556`, offset `+0.192`), che apre sulla vetrata con piscina e
chiude sul camino. FOV 75°, mappatura verticale piena.

**Attenzione al segno dello yaw**: lo shader usa `d.z = -1` e
`lon = atan(d.x, -d.z)`. Una riproiezione scritta a mano in Python con `dz=+f`
dà la **rotazione invertita** e porta a diagnosticare il lato sbagliato.

---

### La madia in 3D (in linea dal 26 agosto 2026, ha sostituito il video)

Il mobile e un modello vero: `modelli/madia.glb` (32 KB, esportato da SimLab,
2,04 x 0,77 x 0,54 m, 15 pezzi, gia con l'asse verticale giusto).
`strumenti/glb-a-json.py` ne estrae la geometria in `madia-3d.json` (21 KB)
applicando le trasformazioni dei nodi e ricentrando il mobile con la base a
Y = 0. Se il modello viene riesportato, rigenerare con:

    python3 strumenti/glb-a-json.py modelli/madia.glb madia-3d.json

Il renderer e **WebGL scritto a mano**, come il tour 360: niente three.js,
niente dipendenze. Vive in `index.html` dentro `#esploso-wrap`; `_test-madia.html`
resta come banco di prova isolato (in `noindex`).

Il montaggio occupa il primo 60% dello scroll della sezione, poi le quattro
finiture si succedono da sole. Barra e tasti **non sono comandi paralleli**:
trascinare la barra o cliccare una finitura sposta lo scroll, cosi posizione
nella pagina, barra e tasto acceso non possono mai discordare.

I 96 fotogrammi in `img/madia/` (4,4 MB) non sono piu usati da nessuna pagina:
si possono togliere dal deploy quando si vuole, restano comunque nella storia
di git. In tutto pesa 45 KB
contro i 4,4 MB dei 96 fotogrammi che sostituisce.

Tre inciampi gia pagati, da non ripetere:

- **`smoothstep(a,b,x)` con `a > b` e comportamento indefinito in GLSL** e su
  questa GPU produce NaN, che si vede come nero pieno. Per invertire una
  rampa scrivere `1.0 - smoothstep(b,a,x)`, mai scambiare i bordi.
- Un uniform impostato a **NaN** annerisce tutto il pezzo senza alcun errore in
  console: gli shader compilano, il programma linka, e sembra un bug di
  rendering. Se una superficie e nera, controllare prima i valori passati con
  `gl.uniform*`.
- Il piano dell'ombra a terra va disegnato con il **culling disattivato**,
  altrimenti sparisce a seconda di come e avvolto il quad.

Il modello **non ha maniglie**: l'opzione gola/pomello del vecchio
configuratore non e ricreabile finche non vengono aggiunti i gruppi
`maniglia-gola` e `maniglia-pomello`. Le tre ante si chiamano tutte
`anta 1` e vengono distinte dalla posizione lungo X.

Le essenze sono texture vere (`img/essenza-rovere.jpg`, `img/essenza-noce.jpg`,
512x512 perche la ripetizione specchiata in WebGL 1 richiede potenze di due).
Il modello non ha coordinate UV: si ricavano nello shader proiettando la
posizione sui tre assi, scegliendo per ogni faccia il verso in cui deve correre
la venatura. Salvia e antracite restano tinte piene: sono laccati, ed e giusto
cosi.

### La sequenza esterni e stata rifatta (26 agosto 2026)

I fotogrammi dei video generati con Gemini portano il **rombo del filigrana in
basso a destra**, a circa il 90% della larghezza e l'83% dell'altezza, sempre
nella stessa posizione. Nella vecchia `img/esterni` c'era in tutti e 120.
Controllate anche `img/journey` e le vecchie `img/madia`: quelle erano pulite.

`img/esterni-2` sostituisce `img/esterni`: **60 fotogrammi invece di 120**,
ritagliati a `1125x720` (il taglio del bordo destro porta via il rombo senza
inventare pixel) e ricompressi a qualita 72. Da **13,8 MB a 5,1 MB, -63%**,
senza perdere nulla di visibile: la sezione e a tutto schermo con ritaglio
"cover", quindi i bordi vengono comunque tagliati dal browser.

**La cartella e nuova apposta.** `netlify.toml` mette cache `immutable` su
queste sequenze: riscrivendo file con lo stesso nome, chi era gia stato sul
sito avrebbe continuato a vedere i vecchi. Se un giorno si rigenera di nuovo,
usare `esterni-3` e aggiornare la regola in `netlify.toml`.

`img/madia` (4,4 MB) e stata rimossa: non serviva piu dal passaggio al 3D.
Entrambe restano nella storia di git se dovessero servire.

**Se arriva un nuovo video generato con l'AI:** controllare sempre l'angolo in
basso a destra prima di spezzarlo in fotogrammi.

### Apertura del sito: cosa NON rifare

Il primo caricamento chiedeva **250 file per 20,5 MB**, perche journey (145
fotogrammi) ed esterni (120) partivano tutti insieme al primo istante. Il
fotogramma iniziale della journey — l'unico che serve subito — finiva in coda
dietro altri 264, e l'apertura restava nera. Peggio: il velo di caricamento
spariva dopo **2,2 secondi fissi** senza aspettare nulla, e nel frattempo la
pagina scorreva sotto, quindi l'utente si ritrovava gia a meta sito.

Ora:

- **Le sequenze lontane si caricano quando servono.** `img/esterni` parte da un
  IntersectionObserver con `rootMargin:'150% 0px'`, circa una schermata e mezza
  prima. Da sola vale 14 MB tolti all'apertura. Se si aggiunge una nuova
  sequenza pesante, differirla allo stesso modo — non lasciarla partire al
  caricamento.
- **La journey carica per priorita:** prima il fotogramma 0, poi uno ogni 12
  (cosi lo scrub e subito scorrevole), poi tutti gli altri, sei alla volta.
  Lo stato e in `window.VISIO_CARICA` (`primo`, `radi`, `radiTot`).
- **Il velo si alza quando `VISIO_CARICA.primo` e vero**, con un minimo di 1,5 s
  (il logo deve finire di disegnarsi) e un tetto di 9 s perche nessuno resti
  intrappolato. In piu c'e un salvagente in CSS (`@keyframes ldSalvagente`) che
  lo toglie a 12 s anche se il JavaScript non parte affatto.
- **Lo scorrimento e bloccato mentre il velo e su** (`overflow:hidden` su html e
  body) e alla chiusura si fa `scrollTo(0,0)`: si riparte sempre dall'inizio.
  Il gesto di scroll non muove la pagina, **spinge le due scritte** che scorrono
  in versi opposti sopra e sotto il logo. Sono solo testo: zero file da
  scaricare.

Misurato: da **20,5 MB a 10,8 MB** al primo caricamento, primo fotogramma a
117 ms invece che in coda.

**Come rimisurare** (in console, dopo un caricamento pulito):

    performance.getEntriesByType('resource').length
    performance.getEntriesByType('resource').reduce((s,e)=>s+(e.transferSize||0),0)/1048576

**Per ispezionare il velo** senza rete lenta: alzare temporaneamente `MIN` *e*
`MAX` nel blocco LOADER — alzare solo `MIN` non basta, chiude comunque `MAX`.

### La pagina preventivo (`preventivo.html`)

Configuratore: il cliente sceglie i servizi e ottiene una **forbice di prezzo**,
mai una cifra secca. Si arriva a `/preventivo` da tre punti:

1. **voce 04 del menu** a panino;
2. il **richiamo in vetro nella sezione contatti** della home, accanto al modulo,
   cosi chi e gia deciso sceglie fra scrivere e configurare;
3. **due link nella FAQ**, dentro le risposte "Quanto costa un render?" e
   "Come faccio ad avere un preventivo?" — che sono i momenti di massimo
   interesse su tutto il sito.

**Le risposte della FAQ sono state riscritte** perche contraddicevano il
listino: dicevano *"non lavoriamo a singola vista ma a progetto"* mentre il
configuratore prezza proprio a vista. Se un domani cambiano i prezzi, ricordarsi
che le cifre compaiono **anche nella FAQ**, sia nel testo visibile sia nello
schema JSON-LD per i motori — sono due copie, vanno cambiate tutte e due.

**Il meccanismo da capire prima di toccarla.** La forbice parte larga e **si
stringe a ogni risposta**: le fasce "non risposto" in `IGNOTO` contengono tutte
le risposte possibili, quindi rispondere puo solo restringere, mai allargare.
Se si aggiunge una nuova domanda, la sua fascia in `IGNOTO` deve contenere tutte
le opzioni, altrimenti il cliente vede il prezzo salire mentre risponde — che e
esattamente l'effetto opposto a quello voluto.

I moltiplicatori sono volutamente contenuti (±10-20%). Si moltiplicano fra loro:
allargandoli si ottengono massimi che nessun cliente riconosce come credibili.
La parte grossa del prezzo la decidono i servizi scelti e il numero di viste.

**I prezzi stanno tutti nel blocco `LISTINO` in cima al file**, insieme a
`SCONTO`, `MINIMO` e `IVA_ESCLUSA`. I prezzi dei servizi sono quelli dati da
Matteo il 26 agosto 2026 (`PREZZI_VERIFICATI = true`). L'IVA esclusa e confermata. Sconto (10%), minimo di progetto (300 €) e IVA esclusa sono stati
confermati il 26 agosto: `APERTI_CONFERMATI = true` e l'avviso giallo è sparito.
Se un domani si rimettono in discussione, rimetterlo a `false` e ricompare. Lo sconto in particolare finisce nero su bianco in pagina: e una promessa
al cliente, non un dettaglio.

**I pacchetti non sono la somma delle voci.** Ognuno porta in dote degli `extra`
compresi (alta risoluzione, formati social, PDF impaginato, giri di revisione,
archivio a fine lavori) che a listino non si comprano: e quello che li rende
convenienti rispetto al configurare a mano, altrimenti sceglierli non darebbe
alcun vantaggio al cliente. Gli extra crescono da Smart (3) a Chiavi in mano (7).

Quando si parte da un pacchetto, `stato.pacchetto` se lo ricorda: gli extra
compaiono nel riepilogo come "compreso" senza prezzo, e finiscono **nella bozza
che ci arriva per email**, marcati *da onorare nel preventivo*. Se si aggiungono
extra nuovi, ricordarsi che sono promesse contrattuali, non decorazione.

Attenzione al **minimo di progetto**: deve restare sotto al pacchetto Smart
(5 viste x 65 = 325), altrimenti la card mostra una cifra e il riepilogo un'altra.
Il minimo viene applicato sia al totale sia alle card dei pacchetti.

Il render di interni ha un **minimo di 5 viste** (`min:5`): scendere sotto quella
soglia con il "meno" toglie del tutto il servizio, invece di bloccarsi.

Altro che c'e dentro: quattro **pacchetti pronti** (Smart per una stanza sola,
Essenziale, Completo, Chiavi in mano) che riempiono il configuratore in un clic; l'elenco **"cosa ci serve da te"** che cambia in base alle scelte; i
**tempi indicativi**; la bozza **salvata in `localStorage`** (si ritrova
tornando); invio via **Netlify Forms** (`name="preventivo"`) con la bozza
completa in un campo nascosto.

### Le URL pubbliche puntano al dominio

Dal 26 agosto 2026 `canonical`, Open Graph, JSON-LD, `sitemap.xml`, `robots.txt`
e `llms.txt` usano `https://visiorender.it` e non piu `visiorender.netlify.app`:
altrimenti Google indicizza il sottodominio Netlify e il dominio vero resta un
doppione. Se si aggiunge una pagina, usarlo anche li.

### Indicizzazione: stato al 26 agosto 2026

**Google non ha ancora nessuna pagina del sito.** Verificato con `site:visiorender.it`
e `site:visiorender.netlify.app`: zero risultati su entrambi. Non e un problema
tecnico — robots.txt e aperto, la sitemap risponde, nessun `noindex`, i canonical
puntano al dominio giusto. Semplicemente **il dominio ha due giorni e nessun sito
al mondo lo linka**, quindi Googlebot non ha mai avuto motivo di passare.

**Il nome e molto conteso, e va saputo:**

- cercando *"visio render"* Google **corregge da solo in "visoid render"** e mostra
  Visoid (piattaforma AI di rendering). Secondo risultato: **visiorealis.it**, uno
  studio italiano di rendering 3D con un nome quasi identico.
- cercando *"visiorender"* attaccato esce **visiorender.com**, un costruttore di
  siti no-code che ha il .com del nostro nome.
- in piu Microsoft Visio occupa tutto il campo semantico di "visio".

Quindi puntare su "visio render" e una battaglia persa in partenza. Le query
realistiche sono **"visio render roma"**, **"rendering architettonico roma"** e
soprattutto **"quanto costa un render"**, dove la pagina preventivo ha argomenti
veri da spendere.

**Cosa manca (richiede l'account Google di Matteo):** proprieta su Search Console
+ invio della sitemap + "richiedi indicizzazione" sulle pagine principali. E il
**profilo Google Business**, che per un'attivita locale a Roma pesa piu del sito.

**IndexNow e attivo:** chiave in `1fa6e4742bf23695b0a06ba0da8115b2.txt` alla radice. Notifica Bing, Yandex e di
riflesso la ricerca di ChatGPT (che usa Bing). Google non lo usa. Per rilanciarlo
dopo aver pubblicato pagine nuove:

    curl "https://api.indexnow.org/indexnow?url=https://visiorender.it/&key=1fa6e4742bf23695b0a06ba0da8115b2"

## 4. Area riservata clienti

Nel menu, sotto le voci numerate, c'è un blocco separato "Accedi al tuo sito":
il cliente digita il codice e viene portato alla sua pagina.

**I codici non sono in chiaro nel sorgente.** Si salva l'impronta SHA-256 del
codice e l'indirizzo cifrato con il codice stesso, così chi legge il sorgente
non ricava l'elenco dei clienti. Per aggiungerne uno:

```bash
python3 strumenti/genera-accesso.py CODICE /cartella-cliente
```

Stampa la riga da incollare nell'elenco `ACCESSI` dentro `index.html`.

**È una porta di cortesia, non una serratura**: chi ha il codice può girarlo, e
chi arriva sull'indirizzo lo apre comunque. Le pagine cliente hanno `noindex`
per non finire su Google. Per una protezione vera serve una password lato
server, quindi il piano Netlify a pagamento.

**Casa Traversa** (novembre 2026) → `/area-ct26`, codice **`traversa26`**. Pagina con
rilievo Polycam navigabile (tre scansioni separate: piano terra, scala, piano camere,
non allineate fra loro), render, piante, preventivo Michelessi da sfogliare e
calcolatore «Componi l'offerta» (B e C si tolgono, F si aggiunge, A-D-E fissi;
le voci stanno nell'array `G` in fondo alla pagina). In `_headers` c'è
`X-Robots-Tag: noindex` su tutta la cartella, perché il PDF ha nomi e prezzi.
I DAE di Polycam si convertono con `strumenti/polycam/converti.py`.
Il modello SketchUp «TRAVERSA DEFINITIVO» (83 MB, sorgenti sul ramo orfano
`traversa-sorgenti`, che non va pubblicato) è in pagina come `area-ct26/3d/progetto.glb`
(18 MB, versione di novembre): convertito con OpenSKP, a cui va corretta in locale la classe `EdgeFlagStore`
(array denso → Map, altrimenti chiede 32 GB), poi tolte normali e uv dei materiali senza
texture e passato in `gltf-transform optimize --compress meshopt --texture-compress webp
--texture-size 1024 --simplify-ratio 0.3`. Cloudflare non accetta file oltre 25 MB.
Rilievo allineato al modello: `area-ct26/3d/allineamento.json` (una matrice per
scansione), calcolato con `strumenti/polycam/allinea.py` sui muri in pianta (rotazione
per correlazione, poi ICP 2D; 66-77 % dei muri entro 15 cm). Nel modello il pavimento del
piano terra è a 0,588 m (sotto c'è il terreno) e quello del piano camere a 3,588 m: 3,00 m
fra i pavimenti contro i circa 3,20 m del rilievo. Il rilievo è messo sui pavimenti del modello. Tour 360: `area-ct26/3d/tour.html`, punti di vista
nell'array `PUNTI` (coordinate del modello; il modello è ruotato di 180° rispetto alle
piante del preventivo). Nel modello ci sono scritte 3D di SketchUp («cappotti», «LAV ASC»)
che si vedono nel tour: vanno tolte in SketchUp e il GLB rigenerato.
Piante ante e post operam (6 tavole A3 1:50, `scarica/Casa_Traversa_piante_ante_post.pdf`,
anteprime in `area-ct26/tavole/`): ante dalla sezione del rilievo a 1,20 m, post dalla sezione
del modello (muri riconosciuti come coppie di linee a 5-46 cm che proseguono a 2 m, perché
nel modello i tag sono tutti vuoti), confronto col rilievo riscalato. Strumenti in
`strumenti/polycam/` (orto.html, sezione.mjs, piante.py, tavole.py, fogli.py, pdf.js).
Il modello è circa il 4-5 % più grande del rilievo: segnalato al cliente sulla pagina.
**Aggiornamento del 15 dicembre 2026.** Render nuovi (`area-ct26/render/dic-*.jpg`, 15 immagini), piante quotate
(`img/pianta-terra-dic.jpg`, `img/pianta-camere-dic.jpg`) e fascicolo di progetto A3 di 38 pagine
(`scarica/Casa_Traversa_fascicolo.pdf`, versione web da 14 MB; anteprime `tavole/fNN.jpg`, dove NN è la pagina).
Il lettore `pdf/` accetta `&p=N` per aprirsi a una pagina. Le versioni precedenti dei render sono in due `<details>`.
`3d/progetto.glb` (17 MB) ora viene dal file «TRAVERSA con veranda»: esportato in GLB da SketchUp 2025 e alleggerito nel
browser con gltf-transform (`script/glb_per_sito.html` nella cartella del progetto sul PC). L'origine è spostata di
(-18,21; 0; -14,62) m, così `allineamento.json` vale ancora; si semplificano solo gli oggetti densi, perché
semplificando tutto si bucano i pavimenti. Tagli del visore: 2,2 m piano terra, 5,4 m piano camere.
Solo prospetti interni, senza esterni e senza scritte nei disegni; scala nella pietra del pavimento del piano terra.
Non aggiornati: il tour 360 (panorami di novembre, detto in pagina) e le tavole P01-P06. Da decidere col cliente: il bagno della camera nei render è in travertino, nel preventivo in gres grigio.
**Preventivo del 15 dicembre 2026** (sostituisce quello del 31 ottobre): 175.340 + IVA con il gres semplice, 180.910 con il gres
scelto dai clienti. Cucina B.1 a 42.000, divano B.3 tolto (il codice resta vuoto), nuove B.7 veranda ed E.12 luci, varianti F.10-F.16.
Le voci stanno in `preventivo/voci.js` nella cartella del progetto sul PC: da lì escono il PDF (`preventivo.html` + `crea_pdf.ps1`) e
l'array `G` della pagina. Nel calcolatore F.15 e F.16 sono in alternativa e la F.14 accende la F.13.

**Alleggerimento del 15 dicembre 2026 (sera).** La pagina si apre con meno di 100 KB di immagini e nulla di pesante parte da solo:
- **Foto:** la pagina usa `area-ct26/web/<cartella>-<nome>-<larghezza>.webp` in due misure (800 px e intera) con `srcset`. Gli originali
  restano in `render/`, `img/`, `tavole/`. Per una foto nuova: convertirla, darle un nome nuovo (la cache dura 7 giorni) e aggiornare `index.html`.
- **Modello 3D:** si carica solo con «Apri il modello 3D». `3d/progetto.glb` è sceso da 16 a 3,4 MB (355 mila triangoli invece di 1,08 milioni);
  si chiama con `?v=2`: se cambia, aumentare il numero nei due punti di `3d/index.html`. L'ingombro è fisso nel visore, così i tagli e il rilievo allineato non si spostano.
- **Documenti:** il lettore `pdf/` mostra le pagine come immagini (`area-ct26/pagine/<documento>/NN.webp` e `NN-p.webp`, proporzioni in `pagine.json`).
  Il PDF intero si scarica solo ingrandendo. **Se cambia un PDF vanno rifatte anche le sue pagine** e cambiato `v` in `pagine.json`.
- Le regole di cache sono in `_headers`. Gli strumenti sono nella cartella del progetto sul PC, `script/sito leggero/`.
- Nel PDF del preventivo: render di dicembre anche per la camera C e, accanto alla pietra grigia, per il bagno della camera.

**Progetto Mario** (23 novembre 2026) → `/area-mr26`, codice **`Mario26`** (i codici
sono senza maiuscole: va bene anche `mario26`). Pagina: copertina sul soggiorno, modello 3D in pagina,
anteprime dall'alto, render «stanza per stanza» (zona giorno, camere e studio, bagni,
casa dall'alto: 18 immagini in `area-mr26/render/`, con il confronto a cursore ante scure/chiare della cucina, colonne che rispettano il formato),
confronto oggi/domani; niente preventivo per ora. In due render dall'alto (studio,
camera) il simbolo di Gemini nell'angolo è stato tolto ritagliando il bordo in basso.
Sorgente: `curigliano daniel.skp` (380 MB, sul Desktop, non nel repo) con più varianti
vecchie, una planimetria 2D importata (il DWG «Rilievo stato attuale») e la variante
definitiva, riconoscibile dalla scritta 3D «definitivo» (un componente con quel nome)
appoggiata accanto. Per trovarla: `strumenti/polycam/skp-radici.mjs` elenca gli oggetti
di primo livello con l'ingombro; la definitiva è il blocco a x −181…−160, z −34…−13.
Esportata con `skp-esporta.mjs file.skp radici.json out.glb -181 -160 -34 -13 definitivo`
(toglie anche la geometria libera del livello principale, che è delle altre varianti),
poi `strip-uv.mjs` **senza togliere le normali** (con le normali da ricalcolare il browser
si bloccava per minuti su un blocco da 300 mila triangoli) e `gltf-transform optimize`
come per Casa Traversa → `area-mr26/3d/progetto.glb`, 18 MB.
**Aggiornato il 24/11/2026 con il nuovo `Documents/mario.skp` (148 MB)**: contiene solo
la variante definitiva (niente copie vecchie né DWG), esportato intero con OpenSKP compresa
la geometria libera del livello principale, che qui sono i **controsoffitti** (circa 120 m²
fra 2,5 e 2,6 m dal pavimento, più una parte a 3 m). La pergola sul terrazzo non c'è più.
Il visore apre il modello tagliato a 2,40 m («Senza soffitto», sotto i controsoffitti);
«Tutto» li mostra.
Rilievo (dal 25/11): una sola scansione, `sr`, cioè la scena Polycam «mario 2» che accorpa le due catture
(le vecchie `sa` e `sb` sono state tolte; i link `?s=sa` e `?s=sb` aprono `sr`). Convertita con
`strumenti/polycam/scena-a-blocchi.mjs` (GLB della scena → formato del visore, già allineata al modello con la matrice
di `allinea-mario.py` e spostata come il progetto nel visore, così passando dall'uno all'altra la casa resta ferma)
+ `riduci-texture.py` (texture 4096 → 2048). Per l'ingombro del progetto va dato `finito.glb`: con il GLB compresso
`getBounds` legge male le posizioni quantizzate. Anteprime in `area-mr26/img/`, catturate dal visore con `?nui`
(che abilita `preserveDrawingBuffer` per leggere il canvas).
**Finiture e lampi (24/11/2026)**: OpenSKP esporta ogni faccia SketchUp con fronte e retro come due triangoli
nello stesso punto (124 mila coppie su 950 mila): a doppia faccia il visore li disegnava insieme e ruotando lampeggiavano.
`strumenti/polycam/finiture-mario.mjs` (sul GLB grezzo, prima di strip-uv e optimize) mette le coppie in primitive a
faccia singola e il visore ora rispetta doubleSided del GLB invece di forzare DoubleSide; nello stesso passo il pavimento
(texture laminato m227, m229) diventa parquet a spina di pesce in rovere a 45° (`spina.py`, piastrella 1,08 m, doghe
9 x 54 cm), pareti e soffitti bianco caldo, il lato di sopra dei controsoffitti (grigio) chiaro, la vetrata azzurra vetro.
Gli indici dei materiali valgono per il mario.skp del 24/11: se il file cambia, rifare l'inventario.
**Pianta arredata PDF**: `orto-mario.html` (vista dall'alto a 200 px/m, taglio 1,20 m) + `sezione-glb.mjs` (sezione
vera del GLB grezzo) + `pianta-mario.py` (muri del gruppo «Gruppo#20» campiti: zone più strette di 65 cm fra le linee;
stanze misurate riempiendole da un punto, con porte e finestre come barriera) + `impagina-mario.py` (reportlab, A2 1:50,
cartiglio, scala grafica) → `area-mr26/scarica/Progetto_Mario_pianta_arredata.pdf`. Su questo PC Smart App Control blocca
le DLL non firmate: niente SciPy né bpy da pip (si usa PIL per la morfologia).
**Tour 360** (24/11): `area-mr26/3d/tour.html` + `3d/tour/` (11 panorami 4096 px, `punti.json`, `visibili.json`), fatti
con `strumenti/polycam/render360-mario.py` in Blender 5.3 portatile (`C:\Users\PC\Tools\blender-5.3.0-windows-x64`,
GPU RTX 5080 con OptiX: circa 2 minuti a panorama a 384 campioni). Parte da `finito.glb` (le finiture senza meshopt, che
Blender non legge). Le facce gemelle a faccia singola diventano trasparenti dal retro (nodo Backfacing); i vetri e le
finestre «Janela» (grigio al 50 %) sono lastre sottili trasparenti. Alcune stanze nel modello non hanno soffitto: lo script
mette un tetto a 3,075 m dove si è dentro casa (muri in tutte le direzioni a 1,90 m) e sopra non c'è niente, allargato di
30 cm; i terrazzi restano aperti. I punti si spostano da soli nel punto libero più vicino; l'ingresso (corridoio stretto)
è escluso. Le porte del modello sono chiuse: i collegamenti fra stanze sono nell'array `PORTE` di `tour.html`.
Luce: sole basso e caldo (22°, azimut 150°), cielo, un disco caldo a soffitto per stanza; `ESPO=-0.6 LUCE=45`.
**Rilievo sovrapposto e piante ante/post** (24/11): scena Polycam unica «mario 2» (le due catture insieme, scaricata in GLB
dal pulsante Download della scena). `triangoli-glb.mjs` → `allinea-mario.py` (solo numpy: muri = linee a 1,20 e 1,90 m,
rotazione per correlazione FFT, poi ICP; risultato rotazione 20,5°, 60 % dei muri entro 15 cm) → vista dall'alto della
scansione con `orto-mario.html?foto&mat4=…&riquadro=…` (stesso riquadro della pianta arredata) → `ante-post-mario.py`
(muri di oggi = strisce non rilevate più strette di 50 cm fra zone rilevate; confronto esistenti/nuovi/da demolire) →
`impagina-ante-post.py` → `area-mr26/scarica/Progetto_Mario_piante_ante_post.pdf` (3 tavole A2 1:50) e anteprime
`img/ante.jpg`, `post.jpg`, `confronto.jpg`. Oggi il pranzo è un terrazzo e cucina + cameretta sono un unico locale. Le
campiture gialle (da demolire) sono indicative: possono essere armadi rilevati come ingombri.
**Aggiornamento del 1° gennaio 2027**: il file buono è di nuovo `Desktop/curigliano daniel.skp` (380 MB, tutte le varianti), con
il bagno rifatto e una parete al posto del vetro fra le due verande. Giro completo: `esporta-mario.mjs` (variante definitiva, x < −150,
riportata nelle coordinate del mario.skp di novembre: rilievo, punti e piante restano allineati) + `aggiunte-mario.mjs` (da `mario.skp`:
soffitti della zona giorno e delle verande e porta in fondo al disimpegno, che nell'altro file mancano) + `finiture-mario.mjs` (ora
riconosce i materiali per nome; travi in legno sbiancato come in SketchUp; aggiunge i controsoffitti di `soffitti-mario.json`).
OpenSKP 1.11 non va più corretto a mano, ma dà i materiali a faccia singola: lo script li rimette doppi. Se `gltf-transform optimize` si
ferma su «Invalid JPG», ricodificare quell'immagine in PNG con sharp.
Luci del tour in `render360-mario.py`: LED nello stacco dei controsoffitti, faretti, profili fra le travi, esposizione per stanza
(`stanze-mario.json`). Con `--viste viste-mario.json` lo stesso script fa le inquadrature normali: sono le `render/vista-*.jpg` della
pagina e la base per i render Gemini. Corretti i vetri con il cerchio nero e le facce gemelle che Cycles saltava.
Render Gemini (1/1/2027): 14 viste `render/vista-*.jpg`, fatte una per una dalle viste Cycles dello stesso nome (chat «Realismo Interni
Architettonici» dell'utente); tolti dalla pagina tutti i render di novembre e il confronto fra le ante della cucina. Il mare fuori dalle
finestre era provvisorio e sbagliato: vedi sotto. Da fare: piante quotate.
**Pagina, 3D, tour e render rifatti (1/1/2027, secondo giro)**, sul modello di Raggi26:
- La casa è **all'ultimo piano di un palazzo a Latina**: fuori si vede la città, indicativa. `sfondo-citta.py` la disegna (con `NOTTE=1`
  solo finestre accese e lampioni), Gemini ne fa quattro foto, `unisci-sfondo.py` le ricuce in `sfondo-latina.jpg` / `-notte.jpg`.
- Catena del modello: finito.glb → `camera-mario.mjs` (pouf a terra, camino in mattoncini refrattari bianchi, fuoco) → `dettagli-mario.py`
  (battiscopa, prese, interruttori, tende, piante, accessori: **indicativi, non un progetto elettrico**, scritto anche in pagina) → `unisci-glb.mjs`
  → strip-uv, prune, ricodifica → `gltf-transform weld` e `simplify` (0.3, errore 0.0002) → `separa-piani.mjs` due volte → `optimize` senza
  simplify né compressione → `meshopt --quantize-position 16`. Il file deve stare sotto i 25 MB di Cloudflare.
- **Flash ruotando il modello**: erano 164 m² di facce di materiali diversi nello stesso piano, più il piano vicino della camera fisso a 5 cm.
  `separa-piani.mjs` stacca gli strati di 1,5 mm e il visore lega il piano vicino alla distanza: da circa 1.700 punti instabili per immagine a 8.
- Tour: `render360-mario.py --gruppi` scrive una passata EXR per gruppo di luci, `luci-mario.py` ne fa `tour/stati/*.webp` e `stati.json`; il
  browser le somma in luce lineare e applica lo stesso filtro AgX dei render (`tour/agx.png`, da `lut-agx.py`). Da qui luci una per una e sera
  senza panorami in più. Se si rifanno i panorami alzare `V` e i `?v=` in `tour.html`; per il modello `progetto.glb?v=` in `3d/index.html`.
- LED: tolti i trattini verticali e quelli sul ribassamento; un LED continuo nella veletta della sala.
- **Vaso dello studio** (2/1/2027): in SketchUp è in mezzo al passaggio, qui sta nell'angolo della finestra dietro la scrivania.
  `sposta-arredo.mjs` lo sposta nei GLB (la riga da usare è in cima al file): se si riparte da un nuovo SKP va ripetuto.

**Progetto Gruppo Raggi** (4 dicembre 2026) → `/area-gr26`, codice **`raggi26`** (in `ACCESSI` c'è anche
`raggi 26` con lo spazio: il controllo toglie gli spazi solo ai lati, così funzionano tutti e due). Due tipologie di appartamento, destra e
sinistra. Pagina: copertina sul soggiorno destra, modello 3D in pagina con il passaggio destra/sinistra nel pannello
(`3d/?c=destra|sinistra`, `&top` dall'alto), planimetrie in `scarica/`: PDF A3 1:50 arredate e senza arredi e DWG
in millimetri con layer separati; accanto, le schede delle due case (`Gruppo_Raggi_scheda_tipologia_<casa>.pdf`, A4
orizzontale, 15 e 16 pagine), fatte con `script\schede_pdf.js` di Tour360_Raggi e stampate con Chrome (passaggi nel suo
`LEGGIMI.md`; il 23/12/2026 i link sono stati aggiunti a mano in `index.html`: `corpo_gr26.html`, da cui
`crea_area.js` monta la pagina, è fermo al 5/12 e rimontarla cancellerebbe le modifiche successive). Il tour 360 (`3d/tour.html`) ha 19 panorami 4096 px (prefisso `d-` destra, `s-`
sinistra; `?p=d-sog&yaw=…`) e una mappa della casa con la posizione e la direzione dello sguardo (`mappe.json`,
`mappa-<casa>.jpg`). In `render/` ci sono 20 render: 9 destra, 11 sinistra.
Il materiale di partenza non è nel repo: sta in `C:\Users\PC\Tour360_Raggi` (modelli SketchUp, OBJ, scene Blender,
script). Lì `sito/area-gr26/` è la copia di lavoro e si ricopia qui. Dopo una modifica del modello si rigenera tutto con
`script\aggiorna.ps1 -casa <destra|sinistra>`, che ha anche le opzioni `-senzaPanorami`, `-soloPanorami` e `-soloPiante`.
Gli script, descritti nel `LEGGIMI.md` di quella cartella:
- `glb_sito.py`: i GLB, con Blender 5.2, meshopt + WebP, 12,5 e 11,4 MB;
- `immagini_sito.ps1` e `crea_area.js`;
- `tavole_pdf.js`, `piante_sito.rb`, `dwg.rb`;
- `sito_tour.js` e `tour_blender.py`.

Il 5/12/2026 render, panorami, 3D, piante e DWG sono stati rifatti sui modelli nuovi, più colorati: blu, grigi, legno.
I render Gemini sono fedeli ai colori dei modelli, in stile minimal e moderno con luci LED; gli originali 1264×848 sono
in `Tour360_Raggi\render\<casa>`, quelli del modello precedente in `render\<casa>\modello_precedente`. I panorami
usano i colori veri del modello: conversione sRGB → lineare e colori dei gruppi portati sulle facce. Tessili e oggetti
sono indicativi.
Secondo giro del 5/12, dopo le modifiche del cliente ai modelli (bagni, parete TV e tavolini dei due soggiorni):
- 3D, panorami, piante e DWG rifatti per le due case con `aggiorna.ps1`.
- Le fasce e i pannelli `Glacier_Glow` dietro i lavabi sono specchi: specchi veri nei panorami, grigio argento nel 3D.
- Render Gemini nuovi: i due soggiorni, il bagno padronale destra con lo specchio, il lavabo del padronale sinistra;
  in più ingresso e terrazzo destra, pranzo verso soggiorno e terrazzo sinistra (tavolo, sedie e listelli in
  noce scuro, come nel modello: Gemini tende a schiarirli). I superati sono in
  `render\<casa>\modello_4dic`.
- Nella sinistra il bagno padronale è `Bagno_2`, accanto alla camera matrimoniale; prima tour e didascalie lo
  chiamavano «secondo bagno».
- Tour diviso per casa. Nella pagina ci sono due blocchi, ognuno con anteprima e link alle stanze. In `tour.html`
  l'elenco mostra solo le stanze della casa in cui sei, il selettore Destra/Sinistra porta all'altra e l'indirizzo
  segue la stanza; `?casa=sinistra` entra dal soggiorno di quella casa.
- 3D: i materiali che sfarfallavano ruotando venivano dalla quantizzazione meshopt a 12 bit con esponente comune.
  A 9 m dall'origine le coordinate finivano su una griglia di 4 mm e lo stacco di 2 mm fra le superfici a filo
  spariva. Ora le posizioni sono a 16 bit con un esponente per asse (a 14 bit, oltre gli 8 m dall'origine, la sinistra
  sfarfallava ancora in due muri); i GLB sono più pesanti. Nel tour è sparita anche una riga chiara verticale dietro le
  spalle: le versioni web dei panorami sfumavano la prima colonna.
- Visore nella pagina (`3d/?emb`): la rotella fa scorrere la pagina. Lo zoom è con Ctrl + rotella, col pizzico o coi
  tasti + e −. Il visore di `area-mr26` probabilmente ha lo stesso problema della rotella.

Terzo giro del 5/12, sulle osservazioni del cliente a tour e render:
- Tour, specchi: i `Glacier_Glow` si spianano isola per isola. Prima due specchi su muri diversi finivano su un unico
  piano medio, inclinato di 10-30 cm.
- Tour, superfici a filo: anche qui si staccano di 2 mm con `sovrapposte.stacca`, come nel GLB.
- Tour, normali: dopo l'unione si ricalcolano, smussate fino a 35°. Quelle importate da SketchUp facevano onde sul
  pannello in gres dietro lo specchio del secondo bagno destra e una macchia chiara sul soffitto del soggiorno sinistra.
  Esposizione −1,1 (era −0,85).
- Tour, porte a filo rivestite (un pannello `Riv_*` davanti all'anta): hanno le fughe scure di 4 mm.
- Modello destra, bagno padronale (`Bagno_1`), con `script\bagno1_destra.rb` e `.ps1`:
  - mobile lavabo nuovo, sospeso, in noce 114×48 cm con due cassetti e gola nera;
  - top in pietra grigia di 3 cm e lavabo d'appoggio tondo, copia di quello del secondo bagno;
  - miscelatore a parete alzato di 14 cm;
  - specchio 110×80 da 1,15 a 1,95 m; prima partiva da terra;
  - la ceramica rosa (`Materiale17`) diventa `Ceramica_Rosso_Bordeaux` su tutte le pareti del bagno; il materiale rosa
    resta sul rubinetto del secondo bagno.
- `modelli\tour_destra.skp` era aperto nello SketchUp del cliente e bloccato:
  - la versione modificata è `modelli\tour_destra_bagno1_5dic.skp`;
  - la pipeline la usa con `aggiorna.ps1 -casa destra -modello <file>` (stessa opzione in `viste_extra.ps1`);
  - l'originale è in `modelli\copia_5dic_prima_bagno1`;
  - prima di modificare ancora la destra bisogna aprire il file modificato, o ricopiarlo su `tour_destra.skp`.
  - Superato dal quarto giro: oggi `tour_destra_bagno1_5dic.skp` è più vecchio di `tour_destra.skp` e non va usato.
- Render nuovi:
  - cucina sinistra (pranzo verso soggiorno), con la cornice in ceramica chiara come il top: fascia sopra i pensili e
    fianchi accanto al forno;
  - padronale sinistra da una vista nuova verso la finestra, con le fasce a specchio a sinistra. Una seconda finestra
    inventata da Gemini dietro il vetro della doccia è stata coperta a mano;
  - secondo bagno destra con soffione, miscelatore con doccetta, accessori sul lavabo e cassetti visibili;
  - padronale destra rifatto sul modello modificato.
- `viste_extra.rb`: senza `eye` usa la camera della scena.

Quarto giro, 5/12 sera (pubblicato con 42ff414; dettagli nel `LEGGIMI.md` di `Tour360_Raggi`):
- Bagno padronale destra: la ceramica bordeaux diventa Florim Neutra 6.0 «13 Corallo», su richiesta del cliente.
- Il cliente ha corretto da sé i due modelli SketchUp. Da qui in poi quelli sono i modelli di riferimento:
  `modelli\tour_destra.skp` e `tour_sinistra.skp` sono copie identiche dei suoi file. I nostri modelli di prima sono in
  `modelli\copia_5dic_prima_modelli_cliente`. 3D, piante, DWG e panorami dei bagni rifatti con
  `script\aggiorna_modelli_cliente.ps1`.
- Render del bagno padronale sinistra (`Bagno_2`): tolta la finestra finta, aggiunto il pilastro a tutta altezza tra
  doccia e sanitari.

Tour, pannello «Atmosfera» (22/12, prova sui due soggiorni `d-sog` e `s-sog`, pubblicata il 22/12): il visitatore
accende e spegne le luci circuito per circuito, passa dal giorno alla sera, abbassa le tapparelle e apre le porte
interne, sempre dallo stesso punto.
- Il pannello in `tour.html` è del commit 98948f5 e compare solo per i punti elencati in `tour/stati.json`. Gli altri
  punti restano come prima.
- Per ogni punto ci sono quattro basi senza luci artificiali (`giorno`, `giorno-tapp`, `sera`, `sera-tapp`), più
  `porte` dove si vede una porta interna, e una passata per circuito (solo quella luce, fondo nero) in `tour/stati/`.
- Lo shader somma in lineare la base e le passate accese, con il dimmer. Le passate si scaricano solo quando si accende
  quella luce.
- Lo stato sta nell'indirizzo: `&ora=sera&luci=led,sospensione&tapp=1&porte=1`. Le luci con `"def":true` si accendono
  da sole passando alla sera. `"ico"` dà a un circuito l'icona di un altro (il sottopensile usa quella dei LED).
- Render con `Tour360_Raggi\script\tour_stati.py`, tutti in vista Standard con la stessa esposizione e senza clamp.
  La somma delle cinque passate differisce dal render unico con tutte le luci dell'1,78 % nel soggiorno destra e
  dell'1,57 % nel sinistro (limite 3 %).
- Le tapparelle (antracite RAL 7016) non sono nei modelli: le aggiunge `script\tapparelle.py` in Blender al momento del
  render.
- Porte: nel soggiorno sinistra la porta della zona notte, a filo e rivestita come la parete blu-grigia, si apre verso
  il corridoio delle camere, con la cerniera dalla parte opposta alla maniglia (`porta_apribile()` nello script). Nel
  soggiorno destra, nello stesso passaggio, c'è solo un vano con un vetro sottile e senza anta, e il portoncino
  darebbe sul pianerottolo non modellato: lì niente base `porte`.
- `_headers`: `tour/stati/*` ha cache immutable. Per rifare un punto pubblicato, i file cambiano nome (`REV` nello
  script).
- Corretto un difetto del pannello: su telefono il pulsante di chiusura non compariva, perché la regola base
  `#atmo .chiudi{display:none}` veniva dopo quella per schermi piccoli. Il pannello, una volta aperto, non si chiudeva.
- Blender: Smart App Control blocca lo zip 5.2 (una DLL non firmata). Si usa Blender 5.3.1 dal Microsoft Store tramite
  `script\blender.ps1` (`Blender-Esegui`).
- Dopo la prova sul telefono (22/12 sera): con il pannello aperto non si vedeva cosa si accendeva. Ora:
  - interruttori nella scena: un pulsante su ogni luce (sotto il punto luminoso, con un trattino) e sulla porta;
  - la vista si gira verso la luce o la porta comandata dal pannello;
  - la porta della zona notte si apre animata, con 10 fotogrammi ritagliati sulla porta (`s-sog__porta-00…90.jpg`,
    90 KB in tutto). Si apre e si chiude anche toccandola nel panorama;
  - sul telefono il pannello è una striscia bassa con i comandi in fila, al posto della tendina alta.
  `stati.json` ha i punti degli interruttori (`p`, mm del modello) e i dati dell'animazione (`anim`).
- Pagina area-gr26 (22/12 sera): sezioni Tour 360 e Render ridisegnate con lo stesso blocco per casa, destra e
  sinistra affiancate su schermo largo e una sotto l'altra sul telefono. Anteprime e pulsanti arrotondati come nel tour,
  stanze come pillole, punto oro sulle stanze con «Atmosfera». I render: il primo grande e gli altri due per riga; sul
  telefono si scorrono di lato (la sezione passa da 5600 a 1000 px di altezza). Corretto anche lo sbordo laterale delle
  colonne dei render sul telefono.
- Le altre stanze (23/12): «Atmosfera» c'è ora in dieci punti, cioè soggiorno, pranzo e cucina, camera matrimoniale,
  bagno padronale e terrazzo di ciascuna casa (`d-pra`, `d-cam`, `d-b1`, `d-ter`, `s-pra`, `s-cam`, `s-b2`, `s-ter`).
  - Pranzi come i soggiorni (cinque circuiti); camere con gole LED e lampade dei comodini, la sinistra anche con LED
    della testata e applique; bagni con faretti e LED sotto il mobile, il destro anche con la plafoniera; terrazzi
    solo giorno e sera, senza tapparelle, con le gole del soggiorno che si vedono dalla vetrata.
  - Porte animate nuove: camera e bagno di ciascuna casa, più la porta della zona notte vista dal pranzo sinistra.
    La camera destra e i due bagni si aprono verso il corridoio: verso l'interno l'anta passerebbe sull'occhio del
    panorama o a pochi centimetri, e coprirebbe metà della vista.
  - La porta del bagno destra sta dietro le spalle, a cavallo della cucitura del panorama: il ritaglio dei fotogrammi
    può ora attraversare il bordo (`cuci()` nello script, e in `tour.html` shader e tocco con il rettangolo che
    «gira»).
  - Lampade e applique in coppia: l'interruttore nella scena va su una delle due (`lato`), non nel vuoto in mezzo.
  - Somma delle passate contro il render unico: tra 0,88 % e 1,70 % (limite 3 %). Esposizione −1,1 dappertutto
    tranne la camera sinistra (−0,8), più buia di giorno.
  - Pagina: punto oro sulle dieci stanze, «Con luci, giorno e sera» sui terrazzi; nella descrizione del tour si dice
    che luci e porte si comandano anche toccandole nella scena.
  - I file nuovi in `tour/stati/` sono 106, 16 MB (il più grande 450 KB).
- Prossimi passi: render fissi del soggiorno-cucina destra con luci comandabili e tre pacchetti di finiture, da
  concordare prima di renderizzare; PDF di presentazione delle due case.

### `area-rc26` — Reception dell'atrio (12 dicembre 2026)

Codice **`reception26`** → `/area-rc26`, con `noindex` in `_headers`. È un progetto per un falegname: bancone
curvo cannettato, ante del sottoscala, listelli oscuranti sul parapetto della scala.
- I sorgenti non sono nel repo: modello, tavole (`tavole.html` → PDF A3 da Chrome headless), DXF e render
  sono stati fatti nella sessione di Claude del 9-12/12. Nel sito c'è solo il risultato: pagina, `3d/` col GLB,
  `img/`, `render/`, `scarica/` (PDF 10 tavole, PDF viste 3D, DXF 1:1 in mm, SKP).
- `.gitattributes` ha `*.dxf binary`, così git non tocca i fine riga del DXF.
- Rev. 02 (12/12): ante laccate bianco opaco e 14 listelli in rovere 4 × 8 cm sulla faccia esterna del
  parapetto, ogni 16 cm, testa al soffitto e base inclinata sfalsata (tav. 06).
- Rev. 03 (18/12): 36 listelli. Il fondo segue una linea parallela alla rampa, 9,2 cm sopra l'intradosso
  (circa 10 cm sopra le ante: più in basso ne bloccherebbero l'apertura). 1–14 sul parapetto, 15–18 sul muro
  del vano scala, 19–27 da 20 cm sul bordo del pianerottolo fino al pilastro, C1–C9 all'angolo (muretto curvo
  e sopra il lato corto del bancone, sul piano di cortesia). Tavole 06 e 07; il listello 20 sta 8 mm sopra la
  testa dell'anta A4 (da verificare in opera). PDF «viste 3D» a parte, 17 pagine. SKP = file v4.
- Render: Gemini sui fotoinserimenti del modello nelle foto del rilievo, sempre con una seconda immagine:
  il modello visto dalla stessa camera. La nota sotto i render dice che scala e fondo dei listelli sono
  indicativi. Nella vista dal lato vetrata sbagliava la parte nascosta
  dal cartellone: prima un mobile basso nel passaggio, poi ante a partire dal pilastro della bacheca, che
  chiudevano anche il passaggio del personale. Si risolve dandogli come seconda immagine il modello 3D visto
  dalla stessa camera della foto, come riferimento della geometria.
- Nelle foto del rilievo c'è una persona: nei render è stata tolta, le foto originali non vanno pubblicate.
- Gli apostrofi nei testi che finiscono dentro stringhe JS a apice singolo (per esempio il `title` dell'iframe
  del visore) vanno scritti tipografici (’), altrimenti lo script della pagina si rompe.

### `area-mat26` — Casa su due piani, progetto dimostrativo (25 dicembre 2026)

Codice **`mat26`** → `/area-mat26`, con `noindex` in `_headers`. Pagina che presenta i servizi come se fosse di un cliente.
- I sorgenti non sono nel repo: modello, script e scene stanno sul PC in `casa-3d`. Nel sito c'è solo il risultato.
- `3d/`: modello interattivo, prodotto da `casa-viva/sito.mjs`: **non modificarlo a mano**. È la versione senza allarme,
  telecamere, indirizzo e dati di consumo; prima di sostituirla controllare che lo sia ancora.
- `tour/`: visita a 360° in WebGL scritto a mano, dodici punti nella lista `P` dentro `index.html`; immagini
  `<punto>-giorno.webp` e `-sera.webp` (4096×2048) e `-2k.webp` per i telefoni con poca memoria.
- `render/` (`-2000` e `-1000.webp`), `tavole/` (`-2400` e `-900.webp`), `video/`: `casa` (funzioni, con i capitoli in `capitoli.json`)
  e `cantiere` (time-lapse della costruzione, sezione `#cantiere`), ognuno in AV1 e in H.264. Limite di Cloudflare: 25 MB per file.
  Gli asset statici non rispondono agli intervalli di byte: senza, niente salti ai capitoli e iPhone può non far partire il video.
  Per questo `/area-mat26/video/*` passa dal Worker (`worker/video.js`, `run_worker_first` in `wrangler.jsonc`).
- Sezione «Collegato alla casa vera» (`#domotica`): spiega il collegamento del modello alla domotica e ha un pannello di prova
  (luci, cancello, telecamere, allarme, clima, pannelli solari). È **tutto simulato**, con valori di esempio e senza collegamenti a
  impianti veri: non metterci mai immagini di telecamere o dati reali.
- La pagina è scritta da `casa-3d/strumenti/mat26/pagina.mjs`: istruzioni nel LEGGIMI di quella cartella.
- `scarica/`: progetto esecutivo dimostrativo in PDF, DXF, IFC e CSV, preso solo da `casa-3d/progetto-da-mostrare`
  (mai da `progetto-esecutivo`, che contiene una tavola riservata).
- Le immagini hanno la cache lunga: se si rifanno, cambiare nome.

Codice pubblico di esempio: **`visio`** → `/esempio` (Villa Ferrara), suggerito
in chiaro nel menu stesso.

---

## 5. Generazione immagini

MCP `nano-banana` su **imgeditor.co**, chiave nel Portachiavi
(`imgeditor-api-key`). **Chiedere sempre a Matteo quale modello usare e
riportare i crediti residui prima di generare**, anche per i lotti.

- **`nano-banana-pro`**, ~6 crediti a 2K: l'unico da usare. Rispetta i
  riferimenti, regge bene il testo dentro le immagini.
- `nano-banana` senza suffisso **ignora le immagini di riferimento**.
- Non esiste uno strumento per generare video: quelli li produce Matteo.

Interfaccia ridisegnata il 22/12/2026, uguale nel visore 3D (`3d/index.html`) e nel tour (`3d/tour.html`): pannelli in vetro scuro arrotondati, oro in sfumatura, icone SVG. Nel visore il selettore Destra/Sinistra è sempre visibile, le viste (3D, Pianta, Soffitti, Taglio) stanno in una barra in basso, lo zoom ha anche «centra» e il caricamento mostra la percentuale. Nel tour, su telefono, il selettore delle case sta in una riga sopra le stanze. In pagina il velo touch è «Esplora in 3D»; «Fine» sta a sinistra, a metà altezza.

**Il metodo che funziona**: passare come riferimento i frame della villa
(`img/journey-2/frame-0075.jpg` per i materiali interni, `frame-0145.jpg` per
esterni e luce), e per gli elaborati successivi passare **il precedente** —
è così che schema impianti e planimetria sono risultati coerenti fra loro.

**Il testo è il punto debole**: la planimetria è uscita in inglese e con una
camera duplicata, ed è servito un secondo giro. Un oggetto isolato su fondo
neutro riesce invece molto bene al primo colpo.

Le immagini vanno **sempre ricompresse** prima di pubblicarle: i render
originali del sito pesavano 1,5-2,4 MB l'uno a fronte di 200 KB necessari.
Qualità 85-88, `optimize`, `progressive`.

---

## 8. Accessibilità

Misurata con **axe-core** in Chromium, non a occhio. Prima: 6 tipi di problema in
home (2 critici, 2 gravi), 5 nel configuratore. Adesso: **nessun problema critico
o grave su nessuna pagina**; resta solo `region` (buona pratica, non un requisito
WCAG) sul salta-contenuto e sul tasto WhatsApp, che stanno fuori dai landmark
perché sono elementi flottanti.

Per rimisurare:

    cd <cartella scratch> && npm i axe-core playwright
    # servire il sito su 127.0.0.1:4601 e lanciare axe su ogni pagina
    # ATTENZIONE: forzare `.in` sugli elementi `.rev` e spegnere transizioni e
    # animazioni prima di misurare, altrimenti axe legge i colori a metà
    # dissolvenza e restituisce 170 falsi positivi.

### Cosa è stato sistemato
- **Contrasti**: l'oro `#C9A96E` e i grigi `#888/#999/#AAA` sul chiaro stavano fra
  2,0 e 3,4:1. Ora ci sono due token — `--gold-t #7a5f30` per l'oro come testo su
  fondo chiaro e `--muted-s #7e7e7e` per i grigi su fondo scuro — e `--muted` è
  passato da `#888` a `#6a6a6a`. **Sul fondo scuro l'oro resta quello di sempre**
  (8,85:1): il problema era solo sulle sezioni chiare.
- **Etichette dei moduli**: erano `<label>` sciolte, senza `for`. Chi usa uno
  screen reader sentiva "casella di testo" e basta. Ora tutte collegate.
- **Menu chiuso**: era invisibile ma raggiungibile col tabulatore. Ora ha `inert`
  quando è chiuso, il fuoco entra sulla prima voce quando si apre e torna sul
  tasto quando si chiude. Esc lo chiude.
- **Fuoco da tastiera visibile**: col cursore custom (`cursor:none`) non si vedeva
  proprio dove si era. Ora c'è un contorno dorato su `:focus-visible`.
- **Salta al contenuto** come prima voce di tabulazione, e `<main>` su tutte le
  pagine (le FAQ ne avevano già uno: attenzione a non annidarne due).
- **Livelli dei titoli** nel configuratore: c'erano `h4` dopo `h2`.
- **Cursore finto spento dove non c'è il mouse** (`hover:none`): sul telefono
  restava fermo in un angolo e toglieva la manina ai comandi. Ora non viene
  nemmeno creato, e il suo ciclo `requestAnimationFrame` non parte.

### Cosa resta — le cose che axe non sa misurare
Sono tutte legate al fatto che il sito è molto interattivo, e vanno provate a
mano, con la sola tastiera e con VoiceOver:

1. **Le sezioni si comandano solo con mouse o dito.** Madia (trascinamento), tour
   360°, mirino della realtà aumentata, cursore prima/dopo, comandi delle luci,
   gallery orizzontale: da tastiera non si fa nulla. Servono almeno le frecce per
   ruotare e `Tab`+`Invio` per i comandi.
2. **I `<canvas>` non hanno alternativa testuale.** Chi non vede non sa cosa c'è
   dentro: serve un testo che descriva la scena (`aria-label` o testo dentro il
   canvas).
3. **Il velo di apertura blocca lo scroll fino a 9 secondi** e non è annunciato.
4. **Ordine del fuoco quando si apre il bottom-sheet** dei tre modi di lavorare.
5. **`prefers-reduced-motion`**: rispettato da recensioni, madia e prima/dopo, non
   ancora dalle sezioni legate allo scroll.
6. **Dimensione dei bersagli** sotto i 44x44 px su alcuni comandi piccoli.
7. **Ingrandimento del testo al 200%** da verificare sulle sezioni sticky.

---

## 7. Legale, privacy e font

### Perché non c'è il banner dei cookie
Perché non serve. Il consenso si chiede per i cookie di profilazione e per gli
strumenti di statistica: **questo sito non ne ha nessuno**. Niente Analytics,
niente pixel, niente mappe o video incorporati. L'unico `localStorage` è la
bozza del preventivo, che resta sul dispositivo di chi la compila.

Mettere un banner "per sicurezza" costerebbe conversioni in cambio di niente.
**Se un domani si aggiunge Analytics o un pixel, il banner diventa obbligatorio**
e va aggiunto prima di pubblicare lo strumento, non dopo.

Quello che invece serve, e adesso c'è: informativa privacy (art. 13 GDPR, perché
i moduli raccolgono dati personali), pagina cookie, dati societari e partita IVA
in ogni piede di pagina — per una società con partita IVA è un obbligo di legge,
non un vezzo.

### I font stanno sul nostro dominio
Prima le pagine chiamavano `fonts.googleapis.com`: significa che l'indirizzo IP
di ogni visitatore finiva a Google prima ancora che decidesse di restare. È il
punto su cui in Europa sono arrivate le contestazioni. Ora i file stanno in
`font/` e il foglio di stile è `font/visio.css` — nessuna richiesta a terzi.

Sono solo i sottoinsiemi `latin` e `latin-ext` (cirillico, greco e vietnamita non
servono) e solo i pesi usati davvero: Cormorant Garamond 300/400 e corsivo
300/400, Inter 300/400/500. Se servisse un peso nuovo va aggiunto qui, altrimenti
il browser lo sintetizza e si vede.

Per rigenerarli (serve rete verso Google, una volta sola):

    curl -A "Mozilla/5.0" "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;1,300;1,400&family=Inter:wght@300;400;500&display=swap" -o /tmp/gf.css

poi si tengono i blocchi `/* latin */` e `/* latin-ext */`, si scaricano i
`.woff2` in `font/` e si riscrivono le `@font-face` con `url(/font/nome.woff2)`.
`netlify.toml` mette su `/font/*` la cache `immutable`: i nomi non devono
cambiare, o chi è già stato sul sito continuerà a vedere i vecchi.

### Le due pagine
`privacy.html` e `cookie.html` girano sullo stesso guscio scuro delle FAQ, sono
indicizzabili e stanno in `sitemap.xml`. I dati del titolare compaiono in tre
posti — piede delle pagine, informativa, JSON-LD (`legalName`, `vatID`,
`address`): se cambiano, vanno cambiati in tutti e tre.

---

## 6. Decisioni prese, per non rimetterle in discussione

- **Menu a hamburger su tutte le larghezze**, anche desktop. Navbar ridotta a
  logo e hamburger; le voci e la CTA vivono nel menu a schermo intero.
- **Niente voce "Contatti"** nel menu: era ridondante con "Richiedi info".
- **Il modello 3D sorgente non è compreso** nella consegna: il servizio è di
  visualizzazione. Dichiarato nelle FAQ, e coerente con la scheda "Modello 3D
  completo" nella sezione documenti — che prima prometteva erroneamente i file
  OBJ/FBX/nativo ed è stata corretta l'8 agosto. **Se si tocca quella scheda,
  non reintrodurre la promessa dei file sorgente.**
- **Il 360 mantiene FOV 75° e mappatura piena.** Una correzione della curvatura
  a 115° era stata provata e scartata: raddrizzava le linee ma zoomava,
  restringendo il campo visivo.
- **Immagini reali al posto delle illustrazioni** dove possibile: fatto per
  documentazione, realtà aumentata, esterni e madia.

---

## Studio del sole — sezione `#solare` e pagina `/sole/` (4 novembre 2026)

- **In home** la sezione `#solare` (fra esterni e illuminazione) spiega lo studio
  dell'esposizione: orientamento della casa, pannelli solari, ombre sul contesto.
  La demo è un canvas 2D scritto a mano come la madia, niente librerie. I calcoli
  del sole sono quelli astronomici veri per Roma (41,9° N) ma in **ora solare**:
  per questo la riga sotto lo dice esplicitamente. La percentuale "sole sulla falda
  sud" è l'incidenza rispetto al sole perpendicolare, non una resa in kWh: non
  presentarla come produzione dell'impianto.
- **Lo strumento completo** sta in `/sole/` ed è generato da `strumenti/sole-src/`
  (`npm run build:sito`). Parte con un quartiere di esempio e **non contatta
  nessuno finché il visitatore non sceglie "Usa le mappe reali"**: OpenStreetMap
  (mappe, ricerca indirizzi) e Overpass (edifici) ricevono l'IP, quindi è la
  stessa logica dei font ospitati in casa. La scelta resta in `localStorage`
  (`visio-sole-osm`), documentata in privacy (`#sole`) e nella pagina cookie.
- I servizi pubblici di OSM hanno limiti d'uso pensati per traffico leggero. Se lo
  strumento comincia a girare molto, passare a un fornitore (MapTiler, Stadia,
  Geoapify) cambiando gli URL in `src/ground.js`, `src/geo.js`, `src/buildings.js`.

---

## Fotovoltaico — sezione `#fotovoltaico` della home (15 dicembre 2026)

Chiesta da Matteo dopo un reel in cui Claude progetta l'impianto di casa partendo
dall'indirizzo. Qui lo fa il sito, per chiunque, senza intelligenza artificiale e
senza costi: solo servizi pubblici gratuiti e conti scritti a mano.

- **Come funziona**: indirizzo (o posizione, o coordinate incollate) → quartiere in 3D
  dalle sagome di OpenStreetMap → la casa si sceglie da sola → il tetto (due falde,
  padiglione, una falda o piano, con pendenza e altezza) si legge da solo → pannelli da
  450 W disposti da soli dalla falda meglio esposta → kWh mese per mese da **PVGIS 5.3**, quota usata in casa, schema elettrico
  di massima, spesa, detrazione, anni di rientro.
- **File**: `fotovoltaico/app.js` (WebGL2 a mano, circa 90 KB, caricato con `import()` solo
  all'uso), `fotovoltaico/tetto.js` (riconosce le falde: solo conti), `fotovoltaico/modello.js`
  (legge i modelli 3D, si scarica solo se se ne carica uno), `worker/fotovoltaico.js` (cinque
  rotte POST sotto `/api/fotovoltaico/`: `cerca`, `mappa`, `foto`, `tetto`, `resa`), `worker/comuni.js` (codici catastali dei comuni, da
  ISTAT SITUAS al 15/12/2026: servono per interrogare ANNCSU),
  `img/fotovoltaico-scuola.webp` (immagine d'apertura: si rifà con `scatto()` di `app.js`).
  L'esempio è una scuola pubblica di Nettuno (`ESEMPIO` in `app.js`); se le mappe non
  rispondono si apre una casa inventata.
- **Perché passa dal Worker**: PVGIS non ha CORS, e così Photon, Nominatim, OpenFreeMap,
  ANNCSU, i servizi delle foto aeree e PVGIS non vedono l'IP dei visitatori: niente consenso da chiedere, a differenza di
  `/sole/`. Sono POST perché l'indirizzo cercato non finisca nei registri. Le coordinate
  verso PVGIS sono arrotondate a tre decimali (circa 100 m). Descritto in privacy,
  voce `#fotovoltaico`: **se cambia un servizio, cambiare anche lì**.
- **Valori da tenere aggiornati** (blocco `IPOTESI` in `app.js`, più i `value` dei campi e le
  voci della detrazione in `index.html`, e la nota in fondo alla sezione): energia
  comprata 0,30 €/kWh (prudente: ARERA dà 43,43 cent tutto compreso ai vulnerabili nel
  IV trimestre 2026), venduta 0,05 (minimo garantito GSE 2026 47,5 €/MWh), impianto
  2.500 € + 1.250 €/kWp, batteria 700 €/kWh. **Detrazione: 50% prima casa e 36% altri
  immobili valgono per le spese 2026; dal 1° gennaio 2027, senza la nuova legge di
  bilancio, scendono a 36% e 30%. Da ricontrollare a gennaio.**
- **Limiti detti in pagina**: i tetti con più corpi sono semplificati a una forma sola; dove manca
  il laser la pendenza è una media (18°); niente camini, abbaini e ombre vicine (tranne che nei
  modelli caricati); non è un progetto (D.M. 37/2008).
- **Casa e tetto automatici** (16/12/2026, su richiesta: «non mi deve far scegliere la casa, il tetto»):
  - *Casa*: l'edificio che contiene il civico o il più vicino entro 20 m (i civici ANNCSU cadono a 1–6 m);
    oltre, la casa manca e si chiede il modello 3D. In campagna, con una casa sola attorno, fino a 70 m.
    Nei centri la mappa disegna l'isolato intero: sopra i 700 m² `parte()` tiene 18 × 14 m davanti al
    civico, con «Considera tutto l'edificio».
  - *Laser*: rilievo del Ministero dell'Ambiente, WMS `LIDAR_<REGIONE>.map`, strato `DSM_LAST` a 1 m,
    **CC BY 4.0**, voli 2008–2014. Dà quote vere solo un punto alla volta (GetFeatureInfo): fino a 30 sul
    tetto e 10 attorno, circa 5 secondi, in memoria 180 giorni. Il terreno si ricava dai punti attorno:
    **il DTM non va usato, spesso contiene ancora gli edifici**. Manca in Umbria, in Trentino e a macchie
    altrove (Nettuno no; Aprilia, Latina, Roma, Milano sì). I punti viaggiano a gruppi di 16
    (`altezze` in `app.js`): il servizio rimanda da https a http, quindi ogni punto vale due richieste e il
    Worker si ferma a 50. **Su alcuni server del Ministero i nomi degli strati sono spostati di un posto** (si
    chiedono i tetti e arriva il terreno): succede da Cloudflare e non in locale, quindi le quote vanno sempre
    controllate sul sito vero. Fa fede il numero dello strato nella risposta, nella tabella `LASER`.
  - *Foto*: se il laser non c'è o tarda oltre 9 secondi, la forma si ricava da colori e luci della foto
    (`daFoto`) e si aggiorna quando il laser arriva. Se il laser è incerto, `insieme()` li combina. Confronto
    del 16/12/2026 su 45 case di Aprilia: quasi sempre d'accordo; i tetti a più corpi restano semplificati.
  - *Correggi*: forma, verso e pendenza restano modificabili, ma nascosti.
- **Modello 3D caricato** (16/12/2026): GLB, glTF, OBJ con MTL, STL e ZIP che li contengono. Il file resta
  nel browser. Alto e unità di misura si indovinano (`inPiedi`, `casa`), con «Raddrizza» e «Lato lungo»
  per correggere. Le falde si cercano sulla superficie vista dall'alto (`daGriglia`), quindi camini e
  lucernari restano liberi. Non si leggono SKP, USDZ e i GLB compressi con Draco o Meshopt: la pagina
  dice che cosa esportare. Limiti: 200 MB, 2,5 milioni di triangoli (0,9 sul telefono).
- **Vista realistica** (aggiunta il 15/12/2026 su richiesta): la foto aerea è stesa dall'alto
  su terreno e tetti delle sagome 3D; i muri restano di un intonaco indicativo, perché dall'alto
  non si vedono. Pulsante «Togli la foto». Fonti, sempre citate accanto alla vista:
  - **Lazio**: ortofoto AGEA 2023 a 20 cm, WMS `geoportale.regione.lazio.it/geoserver/ows`,
    strato `geonode:2023_AGEA_25833_COG`. La scheda dice «Creative Commons» (senza precisare la
    variante), nessun vincolo d'accesso. **Non mandare più di quattro richieste insieme**: con quattro
    risponde in 3 secondi, con otto in 30. Non usare `bgcolor` (colora le foto di rosa); fuori
    regione torna bianco puro, e lì `app.js` richiede la foto nazionale (`naz:true`).
  - **Altre regioni**: ortofoto AGEA 2012 a 50 cm, WMS del Geoportale Nazionale
    (`wms.pcn.minambiente.it`). Scheda del Ministero: accesso pubblico senza limitazioni, «citare
    sempre la fonte»; alcuni documenti regionali sulle stesse foto parlano di uso non commerciale
    (qui il calcolo è gratuito e non vende nulla). Il 15/12/2026 il servizio è andato giù durante le
    prove («Unable to access file»): in quel caso resta la mappa disegnata, con «Riprova la foto».
  - Foto e sagome di OpenStreetMap non combaciano al metro: `combacia()` sposta la foto fino a
    4,5 m cercando i bordi dei tetti.
- **Google**: le Photorealistic 3D Tiles e le tessere satellitari non sono disponibili per chi ha
  l'account nello Spazio economico europeo. Si potrebbe usare «3D Maps» di Maps JavaScript API
  (`Map3DElement`): serve una chiave intestata allo studio; 5.000 aperture gratuite al mese, poi
  7 $ ogni mille (listino di dicembre 2026). Edifici 3D veri solo in alcune aree. Non attivato.
- **Case più nuove della foto** (aggiunto il 15/12/2026 su richiesta): si carica il modello 3D, oppure
  «Non ce l'ho: usa una casa tipo» mette sul terreno una casa con misure, piani e rotazione da regolare
  (`caricaModello`, `aggiungi`, `modella`, `sposta` in `app.js`). Nasce parallela alla strada più vicina; gli edifici vecchi che copre spariscono (`via`) e
  tornano con «Togli». Il suo tetto è disegnato, perché nella foto lì sotto c'è ancora il prato. Resta
  solo nella pagina: ricaricando si perde.
- **Foto più recenti, controllate il 15/12/2026 su via Cagliari ad Aprilia**: l'ultima pubblica del Lazio è
  AGEA 2023; il portale nazionale AGEA (CC BY 4.0, anni 2022-2024) fa solo scaricare file via email,
  niente WMS; Esri World Imagery è di giugno 2024 e vuole un account; Google è la più recente.
  Esiste una «Maps Demo Key» gratuita e senza carta: 100 richieste al giorno per servizio, solo con un
  Gmail personale, «per prove e prototipi, non per la produzione»; copre anche le mappe 3D con satellite.
- **iPhone**: un elemento di griglia con `aspect-ratio`, senza larghezza e con i figli `absolute`, in Safari
  si chiude a zero (successo il 16/12/2026 a `.fv-frame`; in Chrome non si vede). Dare sempre
  `width:100%`; per provarlo in Chrome basta aggiungere `justify-self:start`.
- **Civici mancanti**: OpenStreetMap in Italia ne ha pochi, quindi il Worker chiede anche
  all'archivio ufficiale **ANNCSU** (Agenzia delle Entrate e ISTAT, dati aperti). Se il numero non
  c'è nemmeno lì (via Cagliari 90 ad Aprilia: ci sono 1–63 e 352) la posizione si stima dai numeri
  vicini, la pagina lo dice, scrive sulla mappa gli altri civici e chiede il modello 3D o un tocco sulla casa.

---
## Demo per pizzerie — `/pizza/` (20 novembre 2026, menu vero dal 23 novembre)

Prova reale per un cliente pizzeria (**Il Presidente, Via Milazzo**), **non è un
servizio di VISIO** e non è collegata al sito: niente link, `noindex` (meta e
`X-Robots-Tag` in `_headers`), fuori da sitemap e `llms.txt`.

- **Cosa fa**: il QR sul tavolo apre `visiorender.it/pizza/#tavolo-N`; il cliente
  sceglie una delle 43 pizze del menu (rosse, bianche, speciali), la vede comporsi,
  aggiunge o toglie ingredienti, aggiunge ripieni, fritti, dolci e bevande e invia;
  poi ne segue lo stato. `#cucina` mostra le comande e gli «esauriti», `#gestione`
  la sala, le analisi (pizze mai ordinate, aggiunte più richieste…) e i cartellini
  QR in PDF. `/pizza/` senza hash è l'indice.
- **Una comanda per tavolo**: ogni telefono manda il suo ordine (resta separato
  per il conto e le analisi), ma in cucina gli ordini dello stesso tavolo e nello
  stesso stato diventano una sola scheda con le quantità sommate e tutte le note;
  «Inforna», «Pronto» e «Servito» spostano insieme tutto il tavolo
  (`staff/stato` con `ids`). Un ordine arrivato quando il resto del tavolo è già
  in forno resta una scheda a parte, segnata «Aggiunta».
- **App camerieri** (`#cameriere`, stesso PIN di cucina e gestione): «Da fare» con
  chiamate dei tavoli e comande pronte (suono e vibrazione dopo «Attiva avvisi»,
  solo a pagina aperta: niente notifiche a telefono bloccato), tavoli, coperti,
  conto diviso alla romana o per telefono (ogni telefono ha un id in
  `localStorage`, campo `dev` dell'ordine), «Prendi l'ordine» per il tavolo
  (stessa pagina del cliente, ordine segnato `cameriere`), schermo sempre acceso.
- **Coperti**: impostazione in gestione (`cliente` = chiesti al primo ordine,
  `cameriere`, `no`); stanno nella chiave `tav:N` del Durable Object fino alla
  chiusura del conto. Il prezzo del coperto si cambia nella scheda Menu.
- **Menu modificabile dal titolare** (gestione → Menu): prezzi, pizze nascoste,
  pizze nuove, pizza del giorno, supplementi, coperto. Le modifiche stanno nella
  chiave `menu` del Durable Object sopra `listino.json` (`menuUnito` in
  `worker/pizza.js`); le pagine le leggono da `/api/pizza/menu`.
- **Stima dell'attesa** per il cliente: mediana degli ultimi ordini arrivati a
  «pronto» (12 minuti se non ce ne sono) + 45 secondi per ogni pizza arrivata
  prima e non ancora in forno. È dichiarata come stima.
- **Filtro allergeni** sul telefono («Evita: …»): nasconde pizze e voci che li
  contengono secondo il menu, con l'invito ad avvisare sempre il personale.
- **Riepilogo serale via email**: cron `0 0 * * *` in `wrangler.jsonc` →
  `scheduled` in `worker/index.js` → email via Resend (stessa `RESEND_API_KEY`
  dei moduli; mittente `PIZZA_MAIL_FROM` o `MAIL_FROM`) all'indirizzo scelto in
  gestione → Impostazioni. Ultime 20 ore; niente email se non ci sono ordini.
- **Listino**: tutto in `pizza/listino.json` (preso dal PDF del menu dell'11/11/2026):
  pizze con prezzo e ingredienti, ingredienti per categoria con allergeni, resto del
  menu. Lo leggono **sia la pagina sia il Worker** (`import` in `worker/pizza.js`):
  i prezzi si cambiano solo lì. Regola del prezzo: pizza del menu + supplemento
  delle aggiunte, togliere è gratis; se gli ingredienti coincidono con un'altra
  pizza del menu vale quella. **I supplementi (`supp`) non sono nel menu: sono
  provvisori, da far confermare alla pizzeria.**
- **Da chiarire con la pizzeria** (riportati come stampati): il coperto compare a
  2,50 € e a 2,00 € (in pagina si usa 2,50); allergeni dubbi su Mr. Duplo (5 =
  pesce, mancano le nocciole), Tiramisù (mancano le uova), Dubai chocolate
  (pistacchio). Corretti refusi evidenti (Delizia, lemon curd, Spinelli).
- **Dati**: un Durable Object con SQLite (`worker/pizza.js`, classe `Pizzeria`,
  binding `PIZZERIA` e migrazione `pizza-v1` in `wrangler.jsonc`). Le pagine
  leggono `/api/pizza/stato` ogni 2,5 secondi.
- **PIN del personale**: se nel Worker c'è il segreto `PIZZA_PIN` (Cloudflare →
  visio-studio → Settings → Variables and secrets), cucina e gestione lo chiedono.
  Senza segreto sono aperte a chi conosce l'indirizzo: va bene per la prova, non
  per l'uso vero.
- **Immagini**: basi, creme e 50 ingredienti sono rese procedurali
  (`strumenti/pizza-render.py pizza/img`, circa 6 minuti), non foto. In
  `pizza/index.html` la tabella `VIS` dice quale immagine, quanto grande e su
  quale strato disegnare ogni ingrediente del listino. Font, libreria QR e jsPDF
  stanno in `pizza/` (nessuna richiesta a terzi).
- **Presentazione animata** (`/pizza/presentazione/`, collegata dall'indice della
  demo): 16 schermate che spiegano l'app a una pizzeria, circa 4 minuti, avanzano da
  sole (frecce, tocco, spazio per la pausa, `#N` per aprire la schermata N). È un
  solo file HTML con le schermate vere dell'app in `pizza/presentazione/img/` e la
  pizza disegnata con gli stessi sprite di `pizza/img/`. Si adatta: 1920×1080 in
  orizzontale, 1080×1920 in verticale. Con `?rec` gira su un orologio virtuale
  (`window.__rec.step(ms)`), così si registra un video fotogramma per fotogramma
  con Playwright + ffmpeg senza scatti. Se cambia l'app, rifare le schermate.
  **È generica, senza il nome del cliente** (scelta del 27/11/2026, per poterla
  mostrare ad altre pizzerie): le schermate sono state rifatte con il Worker in
  locale e un `listino.json` modificato solo per l'occasione («La tua pizzeria»,
  senza via; le pizze «Il Presidente» e «La Presidentessa» rinominate «Della casa»
  e «Gorgonzola e noci»; pizza del giorno la Tarantella) e con il fuso del browser
  spostato perché gli orari fossero di sera. La demo vera (`/pizza/`) resta quella
  de Il Presidente, e il QR dell'ultima schermata porta lì.
- **Voce della presentazione**: un mp3 per schermata in `pizza/presentazione/voce/`,
  testi e durate in `voce.json`. Dal 27/11/2026 è una voce da spot fatta con
  **ElevenLabs (Eleven v4 Turbo) tramite Higgsfield**, voce preimpostata «Elena»
  (`ca83ca7f-c186-493d-bd69-0d765fa861b2`), stabilità 0,35: tutte le 16 frasi in una
  sola richiesta, così tono e volume restano uguali (circa 9 crediti Higgsfield per
  2.900 caratteri). L'audio intero si divide in 16 file con
  `strumenti/pizza-voce-dividi.py` (trascrive con faster-whisper e taglia nei
  silenzi; `14=file.mp3` sostituisce una frase rifatta a parte, come è successo per
  «ogni allergene», pronunciato male e rifatto al plurale). Prima c'era Piper con la
  voce «Paola» (`strumenti/pizza-voce.py`, gratis ma piatta): resta come ripiego,
  ma sbaglia «gli»/«glie», «gn», «codice» e «app», e i testi attuali li contengono.
  All'apertura la pagina chiede «Guarda con la voce» o «Senza audio» (i browser non
  fanno partire suoni senza un tocco); con la voce ogni schermata dura almeno quanto
  la sua frase più un secondo. **Sincronia**: le animazioni sono scritte sui tempi
  della prima voce; ogni `<section>` ha un `data-warp="vecchio:nuovo,…"` (ms dalla
  partenza della schermata) che il motore usa per spostare cue e disegni sui tempi
  della voce attuale (calcolato confrontando le parole delle due voci). I pochi
  ritardi solo CSS (binario della schermata 2, schede della 7, tessere della 14,
  elenco della 15) sono stati spostati a mano con la stessa corrispondenza. Se si
  rifà la voce, rifare le ancore allo stesso modo. Dopo aver cambiato un testo
  conviene trascrivere l'audio (faster-whisper) per controllarlo.
- **Per toglierla**: cancellare `pizza/`, `worker/pizza.js`, le righe in
  `worker/index.js` e, in `wrangler.jsonc`, il binding; la migrazione resta e se ne
  aggiunge una con `deleted_classes: ["Pizzeria"]`.
