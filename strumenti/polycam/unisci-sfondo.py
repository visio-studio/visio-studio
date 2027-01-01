# Ricuce i quattro quadri di sfondo-citta.py (q0..q3, 100° in orizzontale, girati di 90° verso sinistra l'uno dall'altro)
# in un panorama equirettangolare 360x180 per render360-mario.py.
# uso: uv run --with pillow --with numpy python -I unisci-sfondo.py q0.jpg q1.jpg q2.jpg q3.jpg sfondo.jpg [larghezza]
import sys
import numpy as np
from PIL import Image
qs=[np.asarray(Image.open(f).convert('RGB').resize((1536,1024),Image.LANCZOS),np.float32) for f in sys.argv[1:5]];W=int(sys.argv[6]) if len(sys.argv)>6 else 6144;H=W//2
# centro del panorama = direzione di q0; verso destra si gira a destra, quindi q1 sta a -90°
lon=((np.arange(W)+.5)/W-.5)*2*np.pi;lat=(.5-(np.arange(H)+.5)/H)*np.pi;F=768/np.tan(np.radians(50))
def quadro(k):
    d=(lon+k*np.pi/2+np.pi)%(2*np.pi)-np.pi;ok=np.abs(d)<np.radians(49.8);dd=np.where(ok,d,0)
    u=768+F*np.tan(dd)[None,:]*np.ones((H,1));v=512-F*np.tan(np.clip(lat,-1.2,1.2))[:,None]/np.cos(dd)[None,:];v=np.clip(v,0,1022.9);u=np.clip(u,0,1534.9)
    a=u.astype(int);b=v.astype(int);fu=(u-a)[...,None];fv=(v-b)[...,None];q=qs[k]
    c=(q[b,a]*(1-fu)+q[b,a+1]*fu)*(1-fv)+(q[b+1,a]*(1-fu)+q[b+1,a+1]*fu)*fv
    return c,np.clip((np.radians(46.2)-np.abs(d))/np.radians(2.4),0,1)*ok
S=np.zeros((H,W,3),np.float32);T=np.zeros(W,np.float32)
for k in range(4):
    c,p=quadro(k);p=p*p*(3-2*p);S+=c*p[None,:,None];T+=p
S/=T[None,:,None]
# cielo uguale tutto intorno: le quattro foto hanno chiarori diversi. Cielo = dall'alto fino al primo tetto di ogni colonna
from PIL import ImageFilter
g=np.degrees(lat);r0=int(np.argmin(np.abs(g-20)));r1=int(np.argmin(np.abs(g+1)))
Y=S.mean(2);cielo=np.zeros((H,W),bool);vivo=np.ones(W,bool)
for r in range(r0,r1):
    d=np.abs(Y[r]-Y[r-6]);vivo&=((d<9)|(Y[r]>222))&(S[r,:,2]>=S[r,:,0]-32)&(Y[r]>150);cielo[r]=vivo
cielo[:r0]=True
# vicino all'orizzonte il cielo schiarisce, come nella foschia
righe=np.array([np.median(S[r][cielo[r]],0) if cielo[r].sum()>W*.06 else [0,0,0] for r in range(H)],np.float32)
buone=np.flatnonzero(righe.sum(1)>0);righe[buone[-1]+1:]=righe[buone[-1]]
t=np.clip((9-g)/10,0,1)[:,None]**1.3;righe=righe*(1-t)+np.maximum(righe,[236,234,230])*t
k=9;righe=np.stack([np.convolve(np.pad(righe[:,c],(k*4,k*4),'edge'),np.ones(k*8+1)/(k*8+1),'valid') for c in range(3)],1)
m=np.asarray(Image.fromarray((cielo*255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.6)),np.float32)[...,None]/255
S=S*(1-m)+righe[:,None]*m
# sopra i 20° e sotto i -24° i quadri finiscono: si sfuma nel colore medio di quella fascia
g=np.degrees(lat)
for lim,verso in ((20,1),(-27,-1)):
    r=int(np.argmin(np.abs(g-lim)));m=S[r].mean(0);t=np.clip((g*verso-abs(lim)+6)/10,0,1)[:,None,None];S=S*(1-t)+m*t
Image.fromarray(np.clip(S,0,255).astype(np.uint8)).save(sys.argv[5],quality=93)
