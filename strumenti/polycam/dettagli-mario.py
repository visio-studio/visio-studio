# Progetto Mario: dettagli che in SketchUp mancano, per dare realismo a visore, tour e render. Posizioni mie, indicative:
# battiscopa, interruttori, prese, termostato, videocitofono, tende, libri nella libreria, complementi d'arredo.
# Ogni pezzo si appoggia coi raggi alla parete o al piano vero. Scrive un GLB con i soli dettagli (oggetti «det …»).
# uso: blender -b --factory-startup --python dettagli-mario.py -- modello.glb dettagli.glb
import bpy,sys,math,random,bmesh
from mathutils import Vector,Matrix
GL,OUT=sys.argv[-2:];PAV=.37;R=random.Random(11);log=lambda *a:print('D',*a,flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=GL);sc=bpy.context.scene
for o in [o for o in sc.objects if 'v-ray' in o.name.lower() or 'definitivo' in o.name.lower()]:bpy.data.objects.remove(o,do_unlink=True)
bpy.context.view_layer.update();dg=bpy.context.evaluated_depsgraph_get();orig=list(sc.objects)
B=lambda x,y,z:Vector((x,-z,y))
def ray(e,d,L=5):
    h,l,n,i,ob,_=sc.ray_cast(dg,e,d.normalized(),distance=L)
    if not h:return None
    o=ob.original;m=o.data.materials[o.data.polygons[i].material_index] if i<len(o.data.polygons) and o.data.materials else None
    return l,n,o,m,(l-e).length
MT={}
def mat(n,c,r=.6,me=0,em=0,al=1):
    if n in MT:return MT[n]
    m=bpy.data.materials.new('det '+n);b=m.node_tree.nodes['Principled BSDF'];lin=[(v/255/12.92 if v/255<=.04045 else ((v/255+.055)/1.055)**2.4) for v in c];b.inputs['Base Color'].default_value=(*lin,1);b.inputs['Roughness'].default_value=r;b.inputs['Metallic'].default_value=me
    if em:b.inputs['Emission Color'].default_value=(*lin,1);b.inputs['Emission Strength'].default_value=em
    MT[n]=m;return m
BIANCO=mat('bianco opaco',(240,238,233),.45);TASTO=mat('tasto',(246,245,241),.35);SCURO=mat('foro',(22,22,22),.7);GRAF=mat('grafite',(48,48,50),.5);LEDb=mat('spia',(190,215,255),.5,0,1.5);OTT=mat('ottone',(176,141,87),.3,.9);NERO=mat('nero opaco',(28,28,28),.5)
def ogg(n,V,F,m,M=None,liscio=False):
    me=bpy.data.meshes.new('det '+n);me.from_pydata([tuple(v) for v in V],[],F);me.materials.append(m);me.validate();o=bpy.data.objects.new('det '+n,me);sc.collection.objects.link(o)
    if M:o.matrix_world=M
    if liscio:me.shade_smooth()
    return o
def scat(n,a,b,m,M=None,r=0,seg=2):   # scatola con gli spigoli smussati
    bm=bmesh.new();bmesh.ops.create_cube(bm,size=1);S=[b[i]-a[i] for i in range(3)];C=[(b[i]+a[i])/2 for i in range(3)]
    for v in bm.verts:v.co=Vector([v.co[i]*S[i]+C[i] for i in range(3)])
    if r:bmesh.ops.bevel(bm,geom=bm.edges[:],offset=r,segments=seg,profile=.5,affect='EDGES')
    me=bpy.data.meshes.new('det '+n);bm.to_mesh(me);bm.free();me.materials.append(m);o=bpy.data.objects.new('det '+n,me);sc.collection.objects.link(o)
    if M:o.matrix_world=M
    return o
def tornio(n,prof,m,M=None,k=40,onda=0):   # solido di rotazione: [(raggio,altezza)]
    V=[];F=[]
    for r,z in prof:
        for i in range(k):a=2*math.pi*i/k;q=r*(1+onda*math.sin(a*9));V.append((q*math.cos(a),q*math.sin(a),z))
    for j in range(len(prof)-1):
        for i in range(k):F.append((j*k+i,j*k+(i+1)%k,(j+1)*k+(i+1)%k,(j+1)*k+i))
    F.append(tuple(reversed(range(k))));return ogg(n,V,F,m,M,True)
def disco(n,x,y,r,z,m,M,k=28):return ogg(n,[(x+r*math.cos(2*math.pi*i/k),y+r*math.sin(2*math.pi*i/k),z) for i in range(k)],[tuple(range(k))],m,M)
# --- battiscopa: 7 cm x 1,2 cm sulle facce verticali dei muri che arrivano a terra, dove il piede del muro è libero ---
NO=[(4.1,4.95,-9,-3),(5.85,6.5,-7.35,-3.05),(10.9,13.4,-7.0,-6.28),(8.7,10.65,-6.5,-5.8),(15.05,15.48,-6.45,-3.1),(14.5,15.1,-6.06,-3.4),(15.3,15.75,-12.3,-9.2),(8.2,10.5,-10.1,-9.1),(9.45,11.3,-9,-6.5),(8.3,9.6,-9,-8.3),(11.1,12.5,-7.75,-7.15),(7.0,7.8,-13.1,-11.5),(7.77,11.0,-8.95,-6.6),(11.0,13.5,-9.1,-7.1)]   # mobili fissi, camini, giardino, bagni piastrellati
segm={};faccie=0
for o in orig:
    if o.type!='MESH':continue
    me=o.data;W=o.matrix_world;N3=W.to_3x3().inverted_safe().transposed()
    if len(me.polygons)>60000:continue
    for p in me.polygons:
        m=me.materials[p.material_index] if me.materials else None
        if not m or 'specchio' in m.name or 'D07' in m.name or any(n.type=='TEX_IMAGE' for n in m.node_tree.nodes):continue
        n=(N3@p.normal).normalized()
        if abs(n.z)>.05:continue
        vs=[W@me.vertices[i].co for i in p.vertices];z0=min(v.z for v in vs);z1=max(v.z for v in vs)
        if z0>PAV+.03 or z1<PAV+1.9:continue
        t=Vector((-n.y,n.x,0));s=[v.dot(t) for v in vs];a=round(math.atan2(n.y,n.x)%math.pi,2);d=round(vs[0].dot(Vector((math.cos(a),math.sin(a),0))),2)
        q=segm.setdefault((a,d),[]);T=Vector((-math.sin(a),math.cos(a),0));s=[v.dot(T) for v in vs];q.append((min(s),max(s)));faccie+=1
V=[];F=[];tot=0
def libero(pt,nn):
    # pt sul filo del muro: da 6 cm verso il muro si tocca il muro giusto lì, sotto c'è il pavimento e sopra il soffitto
    e=pt+nn*.06;h=ray(e,-nn,.12)
    if not h or abs(h[4]-.06)>.012 or any(k in (h[3].name if h[3] else '') for k in ('specchio','D07')) or abs(h[1].dot(nn))<.95:return False
    g=ray(pt+nn*.05+Vector((0,0,.12)),Vector((0,0,-1)),.4)
    if not g or abs(g[0].z-PAV)>.03:return False
    x,z=e.x,-e.y
    if any(a<=x<=b and c<=z<=d for a,b,c,d in NO):return False
    if not(5.6<x<17.3 and -13.3<z<-3.05) and not(4.2<x<7.7 and -9.1<z<-3.05):return False
    hh=ray(pt+nn*.06+Vector((0,0,1.0)),-nn,.12)   # anche a un metro c'è il muro: non è un mobile basso né una porta a vetri
    return bool(hh and abs(hh[4]-.06)<.02 and not any(k in (hh[3].name if hh[3] else '') for k in ('specchio','D07')))
for (a,d),q in segm.items():
    nv=Vector((math.cos(a),math.sin(a),0));T=Vector((-math.sin(a),math.cos(a),0));q.sort();un=[]
    for s,e in q:
        if un and s<=un[-1][1]+.02:un[-1][1]=max(un[-1][1],e)
        else:un.append([s,e])
    for s,e in un:
        if e-s<.06:continue
        for sg in (1,-1):
            nn=nv*sg;k=max(1,round((e-s)/.04));st=(e-s)/k;ok=[libero(nv*d+T*(s+(i+.5)*st)+Vector((0,0,PAV+.04)),nn) for i in range(k)];i=0
            while i<k:
                if not ok[i]:i+=1;continue
                j=i
                while j<k and ok[j]:j+=1
                u0,u1=s+i*st,s+j*st;i=j
                if u1-u0<.07:continue
                tot+=u1-u0;P=lambda u,f,h:nv*d+T*u+nn*f+Vector((0,0,PAV+h));pr=[(0,0),(.012,0),(.012,.062),(.007,.07),(0,.07)];b=len(V)
                for u in (u0,u1):V+=[P(u,f,h) for f,h in pr]
                F+=[(b+i_,b+(i_+1)%5,b+5+(i_+1)%5,b+5+i_) for i_ in range(5)]+[(b+4,b+3,b+2,b+1,b),(b+5,b+6,b+7,b+8,b+9)]
bs=ogg('battiscopa',V,F,mat('battiscopa',(238,236,230),.5));bm=bmesh.new();bm.from_mesh(bs.data);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(bs.data);bm.free();log('battiscopa m',round(tot,1),'facce di muro',faccie)
# --- placche ---
def muro(x,z,dx,dz,h,n):
    e=B(x,PAV+h,z);d=Vector((dx,-dz,0)).normalized();r=ray(e,d,1.6)
    if not r:log('!!',n,'niente muro');return None
    l,no,o,m,L=r;no=no if no.dot(d)<0 else -no;no=Vector((no.x,no.y,0)).normalized();u=Vector((-no.y,no.x,0))
    piano=all((q:=ray(e+u*a+Vector((0,0,b)),d,1.6)) and abs((q[0]-l).dot(no))<.006 for a in (-.07,.07) for b in (-.05,.05))
    log(n,'muro a',round(L,2),[round(v,2) for v in (l.x,-l.y,l.z-PAV)],m.name if m else '','' if piano else '!! NON PIANO')
    M=Matrix((u,Vector((0,0,1)),no)).transposed().to_4x4();M.translation=l+no*.0005;return M if piano else None
def placca(M,w=.122,h=.082):scat('placca',(-w/2,-h/2,0),(w/2,h/2,.007),BIANCO,M,.0028)
def interr(x,z,dx,dz,tasti=3,h=1.05,n='interruttore'):
    M=muro(x,z,dx,dz,h,n)
    if not M:return
    placca(M);L=.100/tasti
    for i in range(tasti):
        a=-.05+i*L;scat('tasto',(a+.0005,-.0335,.006),(a+L-.0005,.0335,.0092),TASTO,M,.0012);scat('spia',(a+L/2-.004,-.0265,.0091),(a+L/2+.004,-.0259,.0094),LEDb,M)
def presa(x,z,dx,dz,h=.30,n='presa'):
    M=muro(x,z,dx,dz,h,n)
    if not M:return
    placca(M);scat('tasto',(-.05,-.0335,.006),(.05,.0335,.0085),TASTO,M,.001)
    disco('foro',-.026,0,.0205,.0088,mat('incavo',(214,212,206),.5),M);disco('foro',-.026,0,.0192,.0090,mat('incavo2',(226,224,219),.5),M)   # schuko bivalente
    for a,b,r in ((-.0355,0,.0026),(-.0165,0,.0026),(-.026,0,.0024)):disco('foro',a,b,r,.0093,SCURO,M,14)
    for s in (-1,1):scat('molla',(-.029,s*.0178-.0015,.0088),(-.023,s*.0178+.0015,.0095),mat('metallo',(170,170,170),.35,.9),M)
    for b in (-.013,0,.013):disco('foro',.025,b,.0027,.0088,SCURO,M,14)   # bipasso
INT=[('ingresso',7.56,-8.4,0,-1,3),('bagno 1',8.1,-7.75,-1,0,2),('cameretta fuori',6.5,-8.1,0,1,1),('cameretta',7.3,-7.35,1,0,2),('bagno 2',13.36,-7.75,0,1,2),('camera',14.1,-5.9,.62,-.79,3),('camera letto sx',11.5,-5.95,-1,0,2,.62),('camera letto dx',11.5,-3.74,-1,0,2,.62),('studio',15.6,-7.0,0,-1,2),('disimpegno',14.7,-7.58,1,0,2),('portoncino',16.9,-8.0,0,1,3),('sala',7.1,-9.75,1,0,3)]
for n,x,z,dx,dz,t,*h in INT:interr(x,z,dx,dz,t,h[0] if h else 1.05,n)
PRE=[('sala finestra',14.0,-12.0,0,-1),('sala ingresso',7.1,-9.75,1,0),('pranzo camino',8.05,-12.9,-1,0),('pranzo pilastro',10.77,-11.95,0,-1),('cameretta',7.68,-3.6,0,1),('camera',14.25,-3.5,0,1),('studio 1',17.0,-3.45,1,0),('studio 2',17.0,-6.1,1,0),('disimpegno',16.1,-8.0,0,1),('cucina 1',4.7,-6.95,-1,0,1.12),('cucina 2',4.7,-4.05,-1,0,1.12),('bagno 1',8.1,-7.55,-1,0,1.05),('bagno 2',13.2,-7.75,0,1,1.05),('ingresso',7.5,-8.4,0,-1),('camera letto sx',11.5,-6.1,-1,0,.62)]
for n,x,z,dx,dz,*h in PRE:presa(x,z,dx,dz,h[0] if h else .30,'presa '+n)
M=muro(7.1,-9.75,1,0,1.5,'termostato')
if M:scat('termostato',(-.045,-.045,0),(.045,.045,.014),BIANCO,M,.005);scat('schermo',(-.037,-.037,.0135),(.037,.037,.0146),NERO,M,.0006);scat('cifre',(-.014,-.008,.0147),(.014,.008,.0149),mat('cifre',(225,235,245),.5,0,1.2),M)
M=muro(16.55,-8.0,0,1,1.45,'videocitofono')
if M:scat('citofono',(-.08,-.055,0),(.08,.055,.018),BIANCO,M,.006);scat('schermo',(-.07,-.045,.0175),(.07,.045,.0187),NERO,M,.0008)
# --- tende di lino ai lati delle finestre delle camere, binario a soffitto ---
LINO=mat('lino',(226,218,204),.95)
def tenda(x0,x1,z,onde):
    sf=ray(B((x0+x1)/2,PAV+1.5,z),Vector((0,0,1)),3);y1=(sf[0].z if sf else 2.9)-.012;y0=PAV+.012;n=onde*10;V=[];F=[];H=12
    for j in range(H+1):
        t=j/H;y=y0+(y1-y0)*t
        for i in range(n+1):
            u=i/n;am=.034*(1+.25*math.sin(i*.37+x0))*(1-.25*t);V.append((x0+(x1-x0)*u+.006*math.sin(j*.9+i*.2),-(z+am*math.sin(u*onde*2*math.pi+.25*math.sin(j*.5))),y))
    for j in range(H):
        for i in range(n):a=j*(n+1)+i;F.append((a,a+1,a+n+2,a+n+1))
    ogg('tenda',V,F,LINO,None,True);log('tenda',x0,x1,'alta',round(y1-y0,2))
tenda(11.74,12.1,-3.27,6);tenda(13.84,14.16,-3.27,5);tenda(16.38,16.66,-3.27,5);tenda(7.32,7.6,-3.27,5)
# --- complementi: si appoggiano al piano trovato dal raggio ---
CER=mat('ceramica sabbia',(205,194,178),.75);CERs=mat('ceramica scura',(74,68,62),.7);TRA=mat('travertino',(214,202,184),.6);VERDE=mat('foglie ulivo',(104,118,84),.7);VERDE2=mat('foglie',(62,92,52),.55);LEGNO=mat('legno scuro',(92,66,46),.55);RAMO=mat('rami',(112,92,72),.9);PAG=mat('pagine',(232,226,214),.9)
COP=[mat(f'copertina {i}',c,.7) for i,c in enumerate(((222,214,200),(168,96,64),(58,66,74),(120,126,104),(196,178,150),(238,234,226),(92,62,52),(150,160,166)))]
def piano(x,z,da,n):
    r=ray(B(x,PAV+da,z),Vector((0,0,-1)),3)
    if not r:log('!!',n,'niente piano');return None
    log(n,'poggia a',round(r[0].z-PAV,3),r[2].name[:24],r[3].name if r[3] else '');return Matrix.Translation(r[0]+Vector((0,0,.0008)))
def rot(M,g):return M@Matrix.Rotation(math.radians(g),4,'Z')
VASO=[(.045,0),(.075,.02),(.095,.08),(.088,.15),(.055,.21),(.034,.24),(.038,.265),(.032,.262),(.028,.24),(.03,.2)];BOMB=[(.05,0),(.085,.03),(.1,.08),(.085,.13),(.05,.155),(.052,.17),(.045,.168),(.043,.15)];CIO=[(.05,0),(.055,.012),(.11,.04),(.15,.075),(.146,.077),(.105,.047),(.05,.022),(.001,.02)]
def foglia(V,F,p,d,l,w):
    d=d.normalized();s=d.cross(Vector((0,0,1)));s=s.normalized() if s.length>.05 else Vector((1,0,0));u=s.cross(d);b=len(V)
    V+=[p,p+d*l*.35+s*w-u*w*.3,p+d*l*.4+u*w*.15,p+d*l*.35-s*w-u*w*.3,p+d*l-Vector((0,0,l*.18))];F+=[(b,b+1,b+2),(b,b+2,b+3),(b+1,b+4,b+2),(b+2,b+4,b+3)]
def rami(M,base,n,lung,fl,fw,mf,ap=.5,passo=.045):
    V=[];F=[];VR=[];FR=[]
    for i in range(n):
        a=i*2.4+R.uniform(-.3,.3);d=Vector((math.cos(a)*ap*R.uniform(.4,1),math.sin(a)*ap*R.uniform(.4,1),1)).normalized();p=Vector((0,0,base));L=lung*R.uniform(.75,1.05);k=int(L/passo);b=len(VR)
        for j in range(k+1):
            r=.0032*(1-.7*j/k)
            for q in range(4):VR.append(p+Vector((r*math.cos(q*math.pi/2),r*math.sin(q*math.pi/2),0)))
            if j:FR+=[(b+(j-1)*4+q,b+(j-1)*4+(q+1)%4,b+j*4+(q+1)%4,b+j*4+q) for q in range(4)]
            if j>k*.25:
                for s in (0,math.pi):t=a+s+j*1.9;foglia(V,F,p.copy(),d*.7+Vector((math.cos(t),math.sin(t),.1)),fl*R.uniform(.8,1.15),fw)
            d=(d+Vector((R.uniform(-.09,.09),R.uniform(-.09,.09),-.02))).normalized();p=p+d*passo
    ogg('rami',VR,FR,RAMO,M);ogg('foglie',V,F,mf,M)
def libri(M,n,g=0):
    z=0
    for i in range(n):
        w,l,h=R.uniform(.20,.25),R.uniform(.26,.31),R.uniform(.018,.032);Q=rot(M@Matrix.Translation((0,0,z)),g+R.uniform(-9,9));c=R.choice(COP[1:5]+COP[6:]);scat('pagine',(-w/2+.004,-l/2+.004,.003),(w/2-.004,l/2-.004,h-.003),PAG,Q);scat('copertina',(-w/2,-l/2,0),(w/2,l/2,.003),c,Q);scat('copertina',(-w/2,-l/2,h-.003),(w/2,l/2,h),c,Q);scat('dorso',(-w/2-.001,-l/2,0),(-w/2+.003,l/2,h),c,Q);z+=h+.0004
    return z
def vaso(x,z,da,n,prof,m,ulivo=None,s=1):
    M=piano(x,z,da,n)
    if M:
        M=M@Matrix.Scale(s,4);tornio('vaso',prof,m,M)
        if ulivo:rami(M,prof[-1][1]-.03,*ulivo)
    return M
vaso(9.03,-12.15,1.5,'vaso tavolo pranzo',VASO,CER,(7,.5,.055,.008,VERDE))
M=piano(9.03,-11.55,1.5,'ciotola tavolo pranzo')
if M:tornio('ciotola',CIO,TRA,M)
M=piano(13.0,-11.35,1.0,'libri tavolino')
if M:
    h=libri(M,2,20);tornio('vasetto',[(.03,0),(.045,.02),(.045,.06),(.03,.08),(.026,.08),(.026,.04)],CERs,M@Matrix.Translation((0,0,h)))
vaso(12.75,-11.05,1.0,'vaso tavolino',BOMB,CER,(5,.22,.04,.007,VERDE),.8)
M=piano(6.42,-12.02,1.0,'libri camino')
if M:libri(M,2,-5)
vaso(15.52,-9.75,1.2,'vaso mobile TV',VASO,CERs,(5,.38,.05,.008,VERDE),.9)
M=piano(15.5,-10.1,1.2,'libri mobile TV')
if M:libri(M,3,90)
vaso(7.4,-12.6,1.9,'vaso sul camino',BOMB,CERs)
M=piano(6.1,-4.1,1.5,'ciotola penisola')
if M:
    tornio('ciotola',CIO,CERs,M);LIM=mat('limoni',(226,190,62),.5)
    for a,r,h in ((0,.05,.055),(2.1,.055,.058),(4.2,.05,.055),(1,.012,.1)):tornio('limone',[(.001,-.04),(.012,-.036),(.026,-.02),(.031,0),(.026,.02),(.012,.036),(.001,.04)],LIM,M@Matrix.Translation((r*math.cos(a),r*math.sin(a),h))@Matrix.Rotation(1.3,4,'X')@Matrix.Rotation(a,4,'Z'),20)
M=piano(4.35,-7.2,1.3,'utensili cucina')
if M:
    tornio('portautensili',[(.05,0),(.056,.01),(.056,.15),(.05,.15),(.05,.02)],CER,M)
    for i in range(5):Q=M@Matrix.Rotation(i*1.25,4,'Z')@Matrix.Rotation(.16,4,'Y')@Matrix.Translation((.006,0,.03));scat('manico',(-.005,-.004,0),(.005,.004,.25),LEGNO,Q,.002);scat('mestolo',(-.024,-.004,.24),(.024,.004,.31),LEGNO,Q,.0035)
M=piano(4.45,-4.05,1.3,'tagliere cucina')
if M:scat('tagliere',(-.12,-.17,0),(.12,.17,.02),mat('legno chiaro',(178,136,92),.6),M,.006)
for x,z,n in ((8.55,-8.65,'bagno 1'),(11.45,-7.45,'bagno 2')):
    M=piano(x,z,1.25,'sapone '+n)
    if M:
        tornio('dosatore',[(.032,0),(.035,.006),(.035,.12),(.028,.135),(.012,.14),(.012,.155),(.001,.156)],CERs,M);scat('erogatore',(-.005,-.006,.155),(.045,.006,.165),OTT,M,.002)
        M2=piano(x+(.95 if n=='bagno 1' else .0),z+(-.02 if n=='bagno 1' else .17),1.25,'salviette '+n)
        if M2 and n=='bagno 2':
            for i in range(3):scat('salvietta',(-.13,-.08,i*.03),(.13,.08,i*.03+.028),mat('spugna',(222,212,196),.98),M2,.011,3)
# lampada da terra accanto alle poltrone e piante in vaso
M=piano(5.83,-13.1,.6,'lampada da terra')
if M:
    tornio('base',[(.14,0),(.14,.018),(.012,.022)],NERO,M);tornio('asta',[(.008,.02),(.008,1.45)],NERO,M,12);tornio('paralume',[(.19,1.36),(.15,1.66),(.147,1.66),(.187,1.36)],mat('paralume',(236,224,200),.9,0,1.1),M,48)
def pianta(x,z,n,h,s):
    M=piano(x,z,.6,n)
    if M:tornio('vaso',[(.13*s,0),(.17*s,.03*s),(.19*s,.34*s),(.175*s,.34*s),(.17*s,.28*s)],CERs,M);disco('terra',0,0,.17*s,.3*s,mat('terra',(58,44,34),1),M);rami(M,.28*s,9,h,.15*s,.032*s,VERDE2,.55,.085)
pianta(10.38,-12.98,'pianta pranzo',1.15,1)
# --- libreria dello studio: libri e oggetti nei vani aperti (si trovano coi raggi) ---
ST=.03;NZ=int(3.3/ST);NY=int(2.5/ST);ap=set();fr=15.44
for i in range(NZ):
    for j in range(NY):
        r=ray(B(16.0,PAV+.06+j*ST,-6.45+i*ST),Vector((-1,0,0)),1.2)
        if r and r[4]>16.0-fr+.14:ap.add((i,j))
vani=[];rim=set(ap)
while rim:
    i0,j0=min(rim,key=lambda c:(c[1],c[0]));i1=i0
    while (i1+1,j0) in rim:i1+=1
    j1=j0
    while all((i,j1+1) in rim for i in range(i0,i1+1)):j1+=1
    rim-={(i,j) for i in range(i0,i1+1) for j in range(j0,j1+1)}
    if (i1-i0)*ST>.2 and (j1-j0)*ST>.17:vani.append((-6.45+i0*ST,-6.45+i1*ST,(j1-j0)*ST,PAV+.06+j0*ST))
log('vani libreria',len(vani),[[round(v,2) for v in q] for q in vani])
for k,(z0,z1,hv,y) in enumerate(vani):
    f=ray(B(15.33,y+.06,(z0+z1)/2),Vector((0,0,-1)),.4)
    if not f:continue
    yb=f[0].z+.0005;sx=15.32;z=z0+.03;fine=z0+(z1-z0)*(.62 if k%3 else .4)
    if k%4!=3:
        while z<fine:
            w=R.uniform(.016,.04);h=min(hv-.03,R.uniform(.19,.27));p=R.uniform(.14,.18);Q=Matrix.Translation(B(sx,yb,z));c=R.choice(COP);scat('libro',(-p/2,-w,0),(p/2,0,h),c,Q,.0015,1);z+=w+.0008
    zz=(z+z1)/2+.02 if k%4!=3 else (z0+z1)/2
    if z1-zz>.09 and hv>.2:tornio('vaso',BOMB if k%2 else VASO,R.choice((CER,CERs,TRA)),Matrix.Translation(B(sx,yb,zz))@Matrix.Scale(min(.9,(hv-.04)/.27,(z1-zz)/.11),4),32)
# --- uscita: un oggetto per materiale ---
nuovi=[o for o in sc.objects if o.name.startswith('det ')];gr={}
for o in nuovi:gr.setdefault(o.data.materials[0].name,[]).append(o)
bpy.ops.object.select_all(action='DESELECT');fin=[]
for n,L in gr.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in L:o.select_set(True)
    bpy.context.view_layer.objects.active=L[0]
    if len(L)>1:bpy.ops.object.join()
    L[0].name=n;L[0].data.name=n;fin.append(L[0])
bpy.ops.object.select_all(action='DESELECT')
for o in fin:o.select_set(True)
log('oggetti',len(fin),'facce',sum(len(o.data.polygons) for o in fin))
bpy.ops.export_scene.gltf(filepath=OUT,use_selection=True,export_format='GLB',export_apply=False,export_yup=True)
