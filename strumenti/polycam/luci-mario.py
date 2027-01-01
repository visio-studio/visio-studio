# Dai gruppi di luce (render360-mario.py --gruppi) ai file del tour: un'immagine per gruppo, codificata (c/scala)^(1/2.2),
# e stati.json con scale, esposizione e punti degli interruttori. Il tour somma i gruppi accesi e applica il filtro AgX.
# uso: uv run --with OpenEXR --with pillow --with numpy python -I luci-mario.py cartella_exr cartella_tour [id,…]
import sys,json,os,numpy as np,OpenEXR
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
SRC,OUT=sys.argv[1:3];P=json.load(open(f'{SRC}/punti.json',encoding='utf8'));IDS=sys.argv[3].split(',') if len(sys.argv)>3 else [p['id'] for p in P]
NOMI=dict(led=('LED nascosti','led'),faretti=('Faretti','faretti'),profili=('Profili fra le travi','led'),fuoco=('Camino','fuoco'),lampada=('Lampada da terra','lampade'))
# punti degli interruttori nella scena: (x, altezza dal pavimento, z) in metri del modello
PT=dict(sog=dict(led=(10.4,2.3,-12.14),profili=(12.1,2.45,-10.7)),pra=dict(led=(9.2,2.3,-12.14),profili=(10.4,2.45,-10.7),fuoco=(7.42,.95,-11.9),lampada=(5.83,1.5,-13.1)),
 cuc=dict(led=(5.95,2.5,-5.2),faretti=(5.43,2.5,-4.6)),dis=dict(led=(14.2,2.5,-8.75),faretti=(15.6,2.5,-8.0)),cam=dict(led=(12.6,2.5,-3.35),faretti=(12.2,2.5,-4.6),fuoco=(14.7,.9,-5.35)),
 cmt=dict(led=(8.5,2.5,-3.35),faretti=(8.9,2.5,-4.6)),stu=dict(led=(16.4,2.5,-3.35),faretti=(16.4,2.5,-4.6)),b1=dict(led=(9.0,2.5,-8.7),faretti=(8.9,2.5,-7.4)),b2=dict(led=(11.6,2.5,-8.7),faretti=(12.2,2.5,-8.1)))
# verso in cui si guarda entrando dall'elenco (radianti in più rispetto alla vista di partenza)
INI=dict(dis=-.68,cmt=-.68,b1=-.68,b2=1.45,ter=-.68)
os.makedirs(f'{OUT}/stati',exist_ok=True)
def leggi(f):
    with OpenEXR.File(f) as e:
        c=e.channels();k=next(iter(c));a=c[k].pixels;return np.asarray(a,np.float32)[...,:3]
def stanza(p):
    q=p['id'];S=dict(espo=round(.1+p.get('espo',0),2),sera=True,luci=[])
    for g in ['giorno','notte',*NOMI]:
        f=f'{SRC}/{q}__{g}.exr'
        if not os.path.exists(f):continue
        a=np.nan_to_num(np.maximum(leggi(f),0))
        if g=='giorno' and os.path.exists(f'{SRC}/{q}__fuori.exr'):b=np.nan_to_num(np.maximum(leggi(f'{SRC}/{q}__fuori.exr'),0));k=a.shape[0]//b.shape[0];a=a+b.repeat(k,0).repeat(k,1)
        if g not in ('giorno','notte','fuoco'):a=a*np.array([.95,1,1.13],np.float32)   # bilanciamento del bianco delle lampade
        a=a*2**S['espo'];m=float(a.mean())
        if g not in ('giorno','notte') and m<.006 and not (g in PT.get(q,{}) and m>.0004):continue
        sc=float(min(max(np.percentile(a.max(2),99.97),.02),24 if g in ('giorno','notte','fuoco') else 4));n=f'{q}__{g}.webp'
        u=np.clip(a/sc,0,1)**(1/2.2)*255;u=np.clip(u+np.random.default_rng(1).random(u.shape[:2])[...,None]-.5,0,255)   # un filo di grana contro le bande
        Image.fromarray((u+.5).clip(0,255).astype(np.uint8)).save(f'{OUT}/stati/{n}',quality=92 if g=='giorno' else 96,method=5)
        if g in ('giorno','notte'):S['base' if g=='giorno' else 'notte']=dict(f=n,s=round(sc,4))
        else:
            l=dict(id=g,n=NOMI[g][0],ico=NOMI[g][1],f=n,s=round(sc,4),m=round(m,3));t=PT.get(q,{}).get(g)
            if t:l['p']=[round(t[0]*1000),round(-t[2]*1000),round(t[1]*1000)]
            S['luci'].append(l)
    # esposizione del tour, di giorno e di sera, dalla luminosità media (logaritmica) con tutte le luci accese
    def L(d):return (np.asarray(Image.open(f"{OUT}/stati/{d['f']}").convert('RGB').resize((512,256),Image.BOX),np.float32)/255)**2.2*d['s']
    w=np.cos(np.linspace(1,-1,256)*np.pi/2)[:,None]*np.ones((1,512));w[:50]=0
    g=lambda a:float(np.exp((np.log(a@[.2126,.7152,.0722]+.003)*w).sum()/w.sum()))
    b=L(S['base']);l=sum([L(x) for x in S['luci']],np.zeros_like(b))
    S['eg']=round(min(max(.31/g(b+l),.7),2.2),2);S['es']=round(min(max(.19/g(b*.012+l),.7),2.6),2)
    if p.get('esterno'):S['eg']=max(S['eg'],1.45);S['es']=S['es'] if S['luci'] else 5
    if q in INI:S['ini']=INI[q]
    print(q,S['eg'],S['es'],flush=True);return q,S
F=f'{OUT}/stati.json';J=json.load(open(F)) if os.path.exists(F) else {}
with ThreadPoolExecutor(4) as ex:J.update(dict(ex.map(stanza,[p for p in P if p['id'] in IDS])))
json.dump(J,open(F,'w'),ensure_ascii=False,indent=0)
