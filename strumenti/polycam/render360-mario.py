# Progetto Mario: panorami 360 equirettangolari del modello con Cycles (GPU OptiX se c'è).
# con --viste viste.json al posto delle stanze fa inquadrature normali: [{id,e:[x,y,z],t:[x,y,z],fov,w,h}] (base per i render)
# uso: blender -b --factory-startup --python render360-mario.py -- modello.glb stanze.json uscita_dir larghezza campioni [id1,id2|tutti] [--clay]
#   modello.glb = finito.glb (finiture-mario.mjs, senza compressione meshopt: Blender non la legge)
#   stanze.json = [{"id":..,"n":..,"x":..,"z":..}, ...] in metri del modello (x, z come nella pianta); il punto di vista
#   si sposta da solo nel punto libero più vicino (niente mobili sotto, almeno 45 cm dalle pareti), lo sguardo iniziale
#   va verso la vista più lunga. Scrive punti.json, visibili.json e un JPEG per stanza.
#   con --gruppi ogni stanza esce in più immagini, una per gruppo di luci (giorno, led, faretti, profili, fuoco, lampada),
#   (la città fuori, gruppo «fuori», si calcola a parte e in fretta con --gruppi --fuori: così si può cambiare da sola)
#   in luce lineare senza filtro colore (EXR): luci-mario.py ne ricava i file del tour con luci e sera.
import sys,math,json,time,os,bpy
from mathutils import Vector
A=sys.argv[sys.argv.index('--')+1:]
glb,STZ,OUT,LARG,CAMP=A[0],A[1],A[2],int(A[3]),int(A[4]);IDS=A[5].split(',') if len(A)>5 and not A[5].startswith('--') else ['tutti']
CLAY='--clay' in A;GRUPPI='--gruppi' in A;FUORI='--fuori' in A;VISTE=json.load(open(A[A.index('--viste')+1])) if '--viste' in A else None;OUT=os.path.abspath(OUT);os.makedirs(OUT,exist_ok=True)
log=lambda *a:print(*a,flush=True)
PAV=0.37;OC=1.55          # pavimento del modello (y) e altezza degli occhi
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
sc=bpy.context.scene
B=lambda x,y,z:Vector((x,-z,y))      # modello (x, y su, z) -> Blender (x, -z, y)
# luci V-Ray di SketchUp: rettangoli e forni finti, nel render sarebbero lastre grigie
via=[o for o in sc.objects if 'v-ray' in o.name.lower() or 'definitivo' in o.name.lower()]
for o in via:bpy.data.objects.remove(o,do_unlink=True)
log('oggetti tolti (luci V-Ray, scritte)',len(via))
for o in sc.objects:
    if o.type=='MESH' and not o.name.startswith('det '):   # i dettagli di dettagli-mario.py tengono le curve morbide
        for p_ in o.data.polygons:p_.use_smooth=False
# --- materiali ---
nb=0;nv=0
for mat in list(bpy.data.materials):
    nt=mat.node_tree
    if not nt:continue
    b=nt.nodes.get('Principled BSDF');out=next((n for n in nt.nodes if n.type=='OUTPUT_MATERIAL'),None)
    if not b or not out:continue
    al=b.inputs['Alpha'];r=b.inputs['Roughness'];met=b.inputs['Metallic']
    # niente specchi perfetti dove non servono
    if not r.is_linked and r.default_value<0.2:r.default_value=0.2
    if not met.is_linked:met.default_value=min(met.default_value,0.3)
    if mat.name.startswith('specchio'):   # specchi a parete
        r.default_value=0.01;met.default_value=1;b.inputs['Base Color'].default_value=(0.9,0.92,0.92,1)
    # vetri (trasparenza forte): lastra sottile, trasparente colorata più un riflesso, niente rifrazione
    if not al.is_linked and al.default_value<0.6:   # anche le finestre «Janela» (grigio al 50 %)
        c=b.inputs['Base Color'].default_value
        for l_ in list(out.inputs['Surface'].links):nt.links.remove(l_)
        tr=nt.nodes.new('ShaderNodeBsdfTransparent');tr.inputs['Color'].default_value=(0.55+0.45*c[0],0.55+0.45*c[1],0.55+0.45*c[2],1)
        gl=nt.nodes.new('ShaderNodeBsdfGlossy');gl.inputs['Roughness'].default_value=0.03
        # riflesso di Schlick sull'angolo: il nodo Fresnel visto dal retro dava riflessione totale (un cerchio nero sui vetri)
        lw=nt.nodes.new('ShaderNodeLayerWeight');pw=nt.nodes.new('ShaderNodeMath');pw.operation='POWER';pw.inputs[1].default_value=5;ad=nt.nodes.new('ShaderNodeMath');ad.operation='MULTIPLY_ADD';ad.inputs[1].default_value=.6;ad.inputs[2].default_value=.05
        nt.links.new(lw.outputs['Facing'],pw.inputs[0]);nt.links.new(pw.outputs[0],ad.inputs[0])
        mx=nt.nodes.new('ShaderNodeMixShader');nt.links.new(ad.outputs[0],mx.inputs[0]);nt.links.new(tr.outputs[0],mx.inputs[1]);nt.links.new(gl.outputs[0],mx.inputs[2])
        nt.links.new(mx.outputs[0],out.inputs['Surface']);nv+=1
    # facce gemelle di SketchUp (fronte e retro nello stesso piano, versi opposti): finiture-mario.mjs le ha messe in
    # materiali a faccia singola. In Cycles il retro si rende trasparente: ogni lato mostra solo il suo materiale e le
    # due facce non si fanno ombra a vicenda
    if mat.use_backface_culling:
        s=out.inputs['Surface'].links[0].from_socket
        for l_ in list(out.inputs['Surface'].links):nt.links.remove(l_)
        g=nt.nodes.new('ShaderNodeNewGeometry');t=nt.nodes.new('ShaderNodeBsdfTransparent');m=nt.nodes.new('ShaderNodeMixShader')
        nt.links.new(g.outputs['Backfacing'],m.inputs[0]);nt.links.new(s,m.inputs[1]);nt.links.new(t.outputs[0],m.inputs[2]);nt.links.new(m.outputs[0],out.inputs['Surface'])
        nb+=1
log('materiali: vetri',nv,'a faccia singola',nb)
# le facce gemelle stanno nello stesso punto: Cycles ne colpisce una sola e, se è quella girata, passa oltre (pavimenti
# spariti). Ognuna si sposta di mezzo millimetro verso il proprio lato
import numpy as np
bpy.context.view_layer.update();fatte=set()   # senza aggiornare, le scale degli oggetti importati non sono ancora giuste
for o in [o for o in sc.objects if o.type=='MESH']:
    me=o.data
    if me.name in fatte:continue
    fatte.add(me.name);cul=np.array([bool(m and m.use_backface_culling) for m in me.materials] or [False])
    if not cul.any():continue
    np_=len(me.polygons);mi=np.zeros(np_,np.int32);me.polygons.foreach_get('material_index',mi);no=np.zeros(np_*3,np.float32);me.polygons.foreach_get('normal',no);no=no.reshape(-1,3)
    lt=np.zeros(np_,np.int32);me.polygons.foreach_get('loop_total',lt);vi=np.zeros(len(me.loops),np.int32);me.loops.foreach_get('vertex_index',vi)
    pl=np.repeat(np.arange(np_),lt);ok=cul[np.clip(mi,0,len(cul)-1)][pl];co=np.zeros(len(me.vertices)*3,np.float32);me.vertices.foreach_get('co',co);co=co.reshape(-1,3)
    k=max(1e-6,sum(abs(c) for c in o.matrix_world.to_scale())/3);off=np.zeros_like(co);off[vi[ok]]=no[pl[ok]];me.vertices.foreach_set('co',(co+off*0.0005/k).ravel());me.update()
# --- ingombri e terreno ---
ms=[o for o in sc.objects if o.type=='MESH'];mn=Vector((1e9,)*3);mx=-mn
for o in ms:
    for c in o.bound_box:w=o.matrix_world@Vector(c);mn=Vector(map(min,mn,w));mx=Vector(map(max,mx,w))
log('ingombro',tuple(round(v,2) for v in mn),tuple(round(v,2) for v in mx))
# suolo della città, 17 m sotto: rimanda la luce in casa ma non si vede (fuori dalle finestre c'è lo sfondo, più avanti)
bpy.ops.mesh.primitive_plane_add(size=1,location=((mn.x+mx.x)/2,(mn.y+mx.y)/2,-17));p=bpy.context.object;p.scale=(800,800,1);p.visible_camera=p.visible_glossy=p.visible_transmission=False
mt=bpy.data.materials.new('terreno');mt.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(0.30,0.29,0.26,1);mt.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=1;p.data.materials.append(mt)
CS=[o for o in sc.objects if o.name.startswith('controsoffitto')]   # non contano nel cercare dove manca il tetto
for o in CS:o.hide_viewport=True
bpy.context.view_layer.update()
dg=bpy.context.evaluated_depsgraph_get()
def ray(o,d,L=50):
    h,loc,nor,*_=sc.ray_cast(dg,o,d,distance=L);return (h,loc,nor)
# soffitto dove manca: nel modello alcune stanze sono aperte in alto. Celle di 10 cm alla quota del soffitto (3,07 m,
# la più frequente) dove si è dentro casa (a 1,9 m i muri chiudono in tutte e otto le direzioni entro 12 m) e sopra
# non c'è niente. I terrazzi restano all'aperto: da lì almeno una direzione esce
QS=float(os.environ.get('QSOFF',3.07))+0.005   # 5 mm sopra: niente sovrapposizioni con i soffitti veri
P8=[Vector((math.cos(a),math.sin(a),0)) for a in [i*math.pi/4+0.1 for i in range(8)]]
vs=[];fs=[];G=0.1
NX,NY=int((mx.x-mn.x)/G)+1,int((mx.y-mn.y)/G)+1;den=set()
for i in range(NX):
    for j in range(NY):
        o=Vector((mn.x+(i+.5)*G,mn.y+(j+.5)*G,1.9+PAV))
        if ray(o,Vector((0,0,1)),5)[0]:continue
        if all(ray(o,d,12)[0] for d in P8):den.add((i,j))
# allargato di 30 cm: copre anche le teste dei muri più basse del soffitto (altrimenti lungo i muri si vede il cielo)
R=3;tet={(i+a,j+b) for i,j in den for a in range(-R,R+1) for b in range(-R,R+1)}
for i,j in tet:
    x,y=mn.x+i*G,mn.y+j*G;k=len(vs);vs+=[(x,y,QS),(x+G,y,QS),(x+G,y+G,QS),(x,y+G,QS)];fs.append((k,k+3,k+2,k+1))
if fs:
    me=bpy.data.meshes.new('soffitto');me.from_pydata(vs,[],fs);me.validate()
    import bmesh;bm=bmesh.new();bm.from_mesh(me);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=0.001);bm.to_mesh(me);bm.free()
    ob=bpy.data.objects.new('soffitto',me);sc.collection.objects.link(ob)
    ms_=bpy.data.materials.new('soffitto');b_=ms_.node_tree.nodes['Principled BSDF'];b_.inputs['Base Color'].default_value=(0.87,0.83,0.77,1);b_.inputs['Roughness'].default_value=0.9;me.materials.append(ms_)
    bpy.context.view_layer.update();dg=bpy.context.evaluated_depsgraph_get()
for o in CS:o.hide_viewport=False
bpy.context.view_layer.update();dg=bpy.context.evaluated_depsgraph_get()
log('soffitto aggiunto, m²',round(len(fs)*G*G,1))
# --- punti di vista ---
DIR=[Vector((math.cos(a),math.sin(a),0)) for a in [i*math.pi/12 for i in range(24)]]
def libero(x,z):
    # True se dall'altezza degli occhi si vede il pavimento sotto e nulla è più vicino di 45 cm fino a 1,9 m
    e=B(x,PAV+OC,z);h,loc,nor=ray(e,Vector((0,0,-1)),3)
    if not h or abs(nor.z)<0.9 or abs(loc.z-PAV)>0.06:return None
    for hh in (0.35,0.9,1.5,1.9):
        o=B(x,PAV+hh,z)
        for d in DIR:
            if ray(o,d,0.45)[0]:return None
    return loc.z
def sposta(x,z):
    best=None
    for i in range(-16,17):
        for j in range(-16,17):
            dx,dz=i*0.1,j*0.1;dd=math.hypot(dx,dz)
            if dd>1.6 or (best and dd>=best[0]):continue
            if libero(x+dx,z+dz) is not None:best=(dd,x+dx,z+dz)
    return best
PUNTI=[]
for s in json.load(open(STZ)):
    b=sposta(s['x'],s['z'])
    if not b:log('nessun punto libero per',s['n']);continue
    x,z=round(b[1],2),round(b[2],2);e=B(x,PAV+OC,z)
    # sguardo iniziale: la direzione con la vista più lunga
    lun=[(ray(e,d)[1]-e).length if ray(e,d)[0] else 50 for d in DIR];k=max(range(len(DIR)),key=lambda i:lun[i]);d=DIR[k]
    hs,ls,_=ray(e,Vector((0,0,1)),6);soff=round(ls.z,2) if hs else None
    PUNTI.append(dict(id=s['id'],n=s['n'],p='casa',x=x,z=z,y=PAV,tx=round(x+d.x*3,2),tz=round(z-d.y*3,2),soffitto=soff,spost=round(b[0],2),esterno=bool(s.get('esterno')),espo=s.get('espo',0)))
    log('punto',PUNTI[-1])
if not VISTE:json.dump(PUNTI,open(f'{OUT}/punti.json','w'),indent=1,ensure_ascii=False)
vis={}
for q in PUNTI:
    vis[q['id']]=[]
    for r in PUNTI:
        if r is q:continue
        a_=B(q['x'],PAV+OC,q['z']);b_=B(r['x'],PAV+1.0,r['z']);d_=b_-a_
        if not ray(a_,d_.normalized(),d_.length-0.05)[0]:vis[q['id']].append(r['id'])
if not VISTE:json.dump(vis,open(f'{OUT}/visibili.json','w'));log('visibili',vis)
# --- luce: cielo, sole, luce calda dal soffitto nelle stanze ---
w=bpy.data.worlds.new('mondo');sc.world=w;nt=w.node_tree;bg=nt.nodes['Background']
sky=nt.nodes.new('ShaderNodeTexSky')
try:sky.sky_type='MULTIPLE_SCATTERING'
except Exception:
    try:sky.sky_type='NISHITA'
    except Exception:pass
EL,AZ=math.radians(float(os.environ.get('SOLE_EL',22))),math.radians(float(os.environ.get('SOLE_AZ',150)))
try:sky.sun_elevation=EL;sky.sun_rotation=AZ;sky.sun_disc=False;sky.altitude=60
except Exception:pass
nt.links.new(sky.outputs[0],bg.inputs['Color']);bg.inputs['Strength'].default_value=float(os.environ.get('CIELO',0.35))
# sfondo: la casa è all'ultimo piano di un palazzo in città (Latina). Il panorama indicativo di unisci-sfondo.py si vede
# dalle finestre e nei riflessi; a fare luce resta il cielo
SFO=os.environ.get('SFONDO') or os.path.join(os.path.dirname(os.path.abspath(__file__)),'sfondo-latina.jpg')
if GRUPPI:   # lo sfondo sta su una sfera sua: il cielo del mondo fa solo luce
    N=nt.nodes.new;L=nt.links.new;lp=N('ShaderNodeLightPath');ma=N('ShaderNodeMath');ma.operation='MAXIMUM';L(lp.outputs['Is Camera Ray'],ma.inputs[0]);L(lp.outputs['Is Glossy Ray'],ma.inputs[1]);b2=N('ShaderNodeBackground');b2.inputs['Color'].default_value=(0,0,0,1);mw=N('ShaderNodeMixShader');L(ma.outputs[0],mw.inputs[0]);L(bg.outputs[0],mw.inputs[1]);L(b2.outputs[0],mw.inputs[2]);L(mw.outputs[0],next(x for x in nt.nodes if x.type=='OUTPUT_WORLD').inputs['Surface'])
elif os.path.exists(SFO):
    N=nt.nodes.new;L=nt.links.new;te=N('ShaderNodeTexEnvironment');te.image=bpy.data.images.load(os.path.abspath(SFO));tc=N('ShaderNodeTexCoord');mp=N('ShaderNodeMapping');mp.inputs['Rotation'].default_value[2]=math.radians(float(os.environ.get('SFONDO_GIRO',-90)))
    L(tc.outputs['Generated'],mp.inputs[0]);L(mp.outputs[0],te.inputs[0]);b2=N('ShaderNodeBackground');ga=N('ShaderNodeGamma');ga.inputs[1].default_value=float(os.environ.get('SFONDO_GAMMA',1.0));L(te.outputs[0],ga.inputs[0]);L(ga.outputs[0],b2.inputs['Color']);b2.inputs['Strength'].default_value=float(os.environ.get('SFONDO_LUCE',1.0))
    lp=N('ShaderNodeLightPath');ma=N('ShaderNodeMath');ma.operation='MAXIMUM';L(lp.outputs['Is Camera Ray'],ma.inputs[0]);L(lp.outputs['Is Glossy Ray'],ma.inputs[1]);mw=N('ShaderNodeMixShader');L(ma.outputs[0],mw.inputs[0]);L(bg.outputs[0],mw.inputs[1]);L(b2.outputs[0],mw.inputs[2]);L(mw.outputs[0],next(x for x in nt.nodes if x.type=='OUTPUT_WORLD').inputs['Surface'])
else:log('manca lo sfondo',SFO)
# di sera (solo per il tour, gruppo «notte»): finestre accese dei palazzi, su una sfera lontana che si somma allo sfondo
SNO=os.path.join(os.path.dirname(os.path.abspath(__file__)),'sfondo-latina-notte.jpg')
def sfera(nome,SNO,raggio,forza,gamma):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96,ring_count=48,radius=raggio);sn=bpy.context.object;sn.name=nome;sn.visible_diffuse=sn.visible_shadow=False;m_=bpy.data.materials.new(nome);sn.data.materials.append(m_);t_=m_.node_tree;N_=t_.nodes.new;K=t_.links.new
    ge=N_('ShaderNodeNewGeometry');no_=N_('ShaderNodeVectorMath');no_.operation='NORMALIZE';mp_=N_('ShaderNodeMapping');mp_.inputs['Rotation'].default_value[2]=math.radians(float(os.environ.get('SFONDO_GIRO',-90)));ti=N_('ShaderNodeTexEnvironment');ti.image=bpy.data.images.load(os.path.abspath(SNO))
    em=N_('ShaderNodeEmission');tr_=N_('ShaderNodeBsdfTransparent');ad_=N_('ShaderNodeAddShader');K(ge.outputs['Position'],no_.inputs[0]);K(no_.outputs[0],mp_.inputs[0]);K(mp_.outputs[0],ti.inputs[0]);gm=N_('ShaderNodeGamma');gm.inputs[1].default_value=gamma;K(ti.outputs[0],gm.inputs[0]);K(gm.outputs[0],em.inputs['Color']);em.inputs['Strength'].default_value=forza;K(em.outputs[0],ad_.inputs[0]);K(tr_.outputs[0],ad_.inputs[1]);K(ad_.outputs[0],next(x for x in t_.nodes if x.type=='OUTPUT_MATERIAL').inputs['Surface'])
    m_.cycles.emission_sampling='NONE'
if GRUPPI and os.path.exists(SNO) and not FUORI:sfera('notte',SNO,3000,1,1)
if GRUPPI and FUORI:sfera('fuori',SFO,3000,float(os.environ.get('SFONDO_LUCE',1.0)),float(os.environ.get('SFONDO_GAMMA',1.0)))
sole=bpy.data.lights.new('sole','SUN');sole.energy=float(os.environ.get('SOLE',4.0));sole.angle=math.radians(1.5);sole.color=(1,0.8,0.6)
so=bpy.data.objects.new('sole',sole);sc.collection.objects.link(so)
sd=Vector((math.cos(EL)*math.sin(AZ),-math.cos(EL)*math.cos(AZ),math.sin(EL)))   # verso il sole (z su)
so.rotation_euler=sd.to_track_quat('Z','Y').to_euler()
# --- luci della casa: LED nello stacco dei controsoffitti, faretti a incasso, profili LED fra le travi ---
LED=float(os.environ.get('LED',48));FAR=float(os.environ.get('FARETTI',30));PROF=float(os.environ.get('PROFILI',9));CALDO=(1.0,0.79,0.58)
def emette(n,f):
    m=bpy.data.materials.new(n);nt_=m.node_tree;o_=next(x for x in nt_.nodes if x.type=='OUTPUT_MATERIAL');e_=nt_.nodes.new('ShaderNodeEmission')
    e_.inputs['Color'].default_value=(*CALDO,1);e_.inputs['Strength'].default_value=f;nt_.links.new(e_.outputs[0],o_.inputs['Surface']);return m
def lamine(n,quads,m):
    vs=[];fs=[]
    for q in quads:k=len(vs);vs+=[tuple(p) for p in q];fs.append(tuple(range(k,k+len(q))))
    me=bpy.data.meshes.new(n);me.from_pydata(vs,[],fs);o=bpy.data.objects.new(n,me);sc.collection.objects.link(o);me.materials.append(m);return o
SF=json.load(open(os.environ.get('SOFFITTI') or os.path.join(os.path.dirname(os.path.abspath(__file__)),'soffitti-mario.json')))
YC=SF['y'];cove=[];dischi=[];nf=0
def dentro(x,z,P):
    c=False
    for i in range(len(P)):
        (x1,z1),(x2,z2)=P[i],P[i-1]
        if (z1>z)!=(z2>z) and x<(x2-x1)*(z-z1)/(z2-z1)+x1:c=not c
    return c
def bordo(x,z,P):
    d=9
    for i in range(len(P)):
        (x1,z1),(x2,z2)=P[i],P[i-1];L=(x2-x1)**2+(z2-z1)**2;t=max(0,min(1,((x-x1)*(x2-x1)+(z-z1)*(z2-z1))/L));d=min(d,math.hypot(x-x1-t*(x2-x1),z-z1-t*(z2-z1)))
    return d
for n,P in SF['stanze'].items():
    for i in range(len(P)):   # striscia LED sul pannello, 2 cm dentro il bordo, rivolta in alto: da sotto non si vede
        (x1,z1),(x2,z2)=P[i],P[(i+1)%len(P)];L=math.hypot(x2-x1,z2-z1);ux,uz=(x2-x1)/L,(z2-z1)/L;nx,nz=-uz,ux
        if not dentro((x1+x2)/2+nx*0.03,(z1+z2)/2+nz*0.03,P):nx,nz=-nx,-nz
        y=YC+SF['sp']+0.012;q=[(x1+ux*.03+nx*a,z1+uz*.03+nz*a) for a in (.02,.035)]+[(x2-ux*.03+nx*a,z2-uz*.03+nz*a) for a in (.035,.02)]
        cove.append([B(x,y,z) for x,z in q])
    # faretti: griglia regolare, almeno 40 cm dal bordo
    xs=[p[0] for p in P];zs=[p[1] for p in P];lx,lz=max(xs)-min(xs),max(zs)-min(zs);kx,kz=max(1,round(lx/1.3)),max(1,round(lz/1.3))
    for i in range(kx):
        for j in range(kz):
            x,z=min(xs)+lx*(i+.5)/kx,min(zs)+lz*(j+.5)/kz
            if not dentro(x,z,P) or bordo(x,z,P)<0.22:continue
            dischi.append([B(x+.035*math.cos(a),YC-.002,z+.035*math.sin(a)) for a in [k*math.pi/8 for k in range(16)]]);nf+=1
            l=bpy.data.lights.new('far','SPOT');l.energy=FAR;l.color=(1.0,0.85,0.68);l.spot_size=math.radians(95);l.spot_blend=.7;l.shadow_soft_size=.03
            o=bpy.data.objects.new('far',l);sc.collection.objects.link(o);o.location=B(x,YC-.02,z);o.visible_camera=False;o.visible_glossy=False
lamine('led',cove,emette('led',LED));lamine('dischi',dischi,emette('faretto',12))
# zona giorno e veranda: profili sottili a filo del soffitto, a metà fra una trave e l'altra (le travi si trovano coi raggi)
def sotto(x,z):
    h,l_,_=ray(B(x,2.3,z),Vector((0,0,1)),1.2);return l_.z if h else None
prof=[];np_=0
for z0,z1 in ((-11.98,-9.36),(-14.3,-13.52)):   # solo il soffitto fra le travi: niente ribassamento, veletta e travi di bordo
    zc=(z0+z1)/2;xs=[5.5+i*.02 for i in range(496)];hh=[sotto(x,zc) for x in xs];alte=[];ini=None
    val=sorted(v for v in hh if v);tetto=val[int(len(val)*.7)] if val else 0
    for x,v in zip(xs+[99],hh+[None]):
        su=v is not None and v>tetto-.05
        if su and ini is None:ini=x
        if not su and ini is not None:
            if x-ini>.35:alte.append((ini+min(x,15.4))/2)
            ini=None
    for x in alte:
        pz=[z0+i*.05 for i in range(int((z1-z0)/.05)+1)];seg=[]
        for z in pz:
            a=sotto(x,z);ok=a is not None and a>2.5 and all(sotto(x+d,z) is not None and abs(sotto(x+d,z)-a)<.03 for d in (-.05,.05))
            seg.append((z,a-.008) if ok else None)
        # un solo profilo diritto per campata: il tratto continuo più lungo, senza salti di quota
        corse=[[]]
        for p in seg:
            if p and corse[-1] and abs(p[1]-corse[-1][-1][1])<.03:corse[-1].append(p)
            elif p:corse.append([p])
            elif corse[-1]:corse.append([])
        seg=max(corse,key=len)
        for p,q in zip(seg,seg[1:]):
            prof.append([B(x-.0125,p[1],p[0]),B(x+.0125,p[1],p[0]),B(x+.0125,q[1],q[0]),B(x-.0125,q[1],q[0])])
        np_+=1
if prof:lamine('profili',prof,emette('profilo',PROF))
# LED continuo nascosto nella gola della veletta in cartongesso fra la sala e il ribassamento: il bordo sta a z -12,03 fino a
# 2,61 m, dietro c'è un ripiano fino a z -12,21. La striscia guarda in su e illumina soffitto e travi
lamine('veletta',[[B(x,2.625,-12.13),B(x,2.625,-12.15),B(x+.49,2.625,-12.15),B(x+.49,2.625,-12.13)] for x in [5.55+i*.5 for i in range(20)]],emette('veletta',float(os.environ.get('VELETTA',75))))
log('luci: faretti',nf,'strisce',len(cove),'profili fra le travi',np_)
# --- fuoco acceso nei camini: le fiamme (oggetti fire#1 e «fuoco camera») fanno luce ---
for o in [o for o in sc.objects if o.type=='MESH' and (o.name.startswith('fire#1') or o.name.startswith('fuoco camera'))]:
    for m in o.data.materials:
        b_=m and m.node_tree.nodes.get('Principled BSDF')
        if b_ and b_.inputs['Base Color'].is_linked and not b_.inputs['Emission Color'].is_linked:lk=b_.inputs['Base Color'].links[0];g_=m.node_tree.nodes.new('ShaderNodeGamma');g_.inputs[1].default_value=2.1;m.node_tree.links.new(lk.from_socket,g_.inputs[0]);m.node_tree.links.new(g_.outputs[0],b_.inputs['Emission Color']);m.node_tree.links.remove(lk);b_.inputs['Base Color'].default_value=(0,0,0,1);b_.inputs['Emission Strength'].default_value=1.5
    v=[o.matrix_world@Vector(c) for c in o.bound_box];c_=sum(v,Vector())/8
    if c_.x<5:continue
    for dx in (-.1,.1):
        l=bpy.data.lights.new('fuoco','POINT');l.energy=float(os.environ.get('FUOCO',2.5));l.color=(1,.5,.2);l.shadow_soft_size=.05;q=bpy.data.objects.new('fuoco',l);sc.collection.objects.link(q);q.location=c_+Vector((dx,0,.02));q.visible_camera=False;q.visible_glossy=False
# lampada da terra accanto alle poltrone: una lampadina calda nel paralume
L_=bpy.data.lights.new('lampada','POINT');L_.energy=float(os.environ.get('LAMPADA',14));L_.color=(1,.72,.45);L_.shadow_soft_size=.05;lq=bpy.data.objects.new('lampada',L_);sc.collection.objects.link(lq);lq.location=B(5.83,PAV+1.5,-13.1);lq.visible_camera=False;lq.visible_glossy=False
for o in sc.objects:
    if o.type=='MESH' and 'paralume' in o.name:   # il tessuto lascia passare la luce
        for m in o.data.materials:
            n_=m.node_tree;o_=next(x for x in n_.nodes if x.type=='OUTPUT_MATERIAL');t_=n_.nodes.new('ShaderNodeBsdfTranslucent');t_.inputs['Color'].default_value=(.9,.8,.66,1);x_=n_.nodes.new('ShaderNodeMixShader');x_.inputs[0].default_value=.55
            n_.links.new(n_.nodes['Principled BSDF'].outputs[0],x_.inputs[1]);n_.links.new(t_.outputs[0],x_.inputs[2]);n_.links.new(x_.outputs[0],o_.inputs['Surface'])
NG=['fuori'] if FUORI else ['giorno','notte','led','faretti','profili','fuoco','lampada']
if GRUPPI:
    vl=sc.view_layers[0]
    for n in NG:vl.lightgroups.add(name=n)
    if not FUORI:w.lightgroup='giorno';so.lightgroup='giorno'
    for o in sc.objects:
        n=o.name
        g={'fuori':'fuori','notte':'notte','led':'led','veletta':'led','dischi':'faretti','far':'faretti','profili':'profili','fuoco':'fuoco','lampada':'lampada'}.get(n.split('.')[0])
        if o.type=='MESH' and (n.startswith('fire#1') or n.startswith('fuoco camera')):g='fuoco'
        if g in NG:o.lightgroup=g
# --- camera e Cycles ---
cd=bpy.data.cameras.new('pano');cd.type='PANO'
try:cd.panorama_type='EQUIRECTANGULAR'
except Exception:cd.cycles.panorama_type='EQUIRECTANGULAR'
cd.clip_start=0.05;cd.clip_end=12000
cam=bpy.data.objects.new('pano',cd);sc.collection.objects.link(cam);sc.camera=cam
sc.render.engine='CYCLES';cy=sc.cycles
pr=bpy.context.preferences.addons['cycles'].preferences
try:
    pr.compute_device_type='OPTIX';pr.refresh_devices()
    for d in pr.devices:d.use=(d.type=='OPTIX')
    cy.device='GPU';log('GPU',[d.name for d in pr.devices if d.use])
except Exception as ex:log('niente GPU',ex);cy.device='CPU'
cy.samples=CAMP;cy.use_adaptive_sampling=True;cy.adaptive_threshold=0.01;cy.use_denoising=True
try:cy.denoiser='OPTIX' if cy.device=='GPU' else 'OPENIMAGEDENOISE'
except Exception:pass
cy.max_bounces=12;cy.diffuse_bounces=5;cy.glossy_bounces=4;cy.transmission_bounces=8;cy.transparent_max_bounces=64
cy.sample_clamp_indirect=8
sc.render.resolution_x=LARG;sc.render.resolution_y=LARG//2;sc.render.resolution_percentage=100
sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast' if 'AgX - Medium High Contrast' in [i.identifier for i in sc.view_settings.bl_rna.properties['look'].enum_items] else 'None'
ESP=float(os.environ.get('ESPO',0.1));sc.view_settings.exposure=ESP
if CLAY:sc.view_layers[0].material_override=bpy.data.materials.new('clay')
sc.render.image_settings.file_format='JPEG';sc.render.image_settings.quality=90
if VISTE:
    PUNTI=[];cd.type='PERSP';sc.render.image_settings.quality=94
    for v in VISTE:
        if IDS!=['tutti'] and v['id'] not in IDS:continue
        cd.type='PERSP';cd.angle=math.radians(v.get('fov',75));cam.location=B(*v['e']);d=B(*v['t'])-B(*v['e']);cam.rotation_euler=(math.radians(90),0,math.atan2(-d.x,d.y));cd.shift_y=d.z/math.hypot(d.x,d.y)/(2*math.tan(cd.angle/2));sc.view_settings.exposure=ESP+v.get('espo',0)   # macchina in bolla: verticali dritte
        k=LARG/1600;sc.render.resolution_x=int(v.get('w',1600)*k);sc.render.resolution_y=int(v.get('h',1067)*k)
        sc.render.filepath=f"{OUT}/{v['id']}.jpg";t0=time.time();bpy.ops.render.render(write_still=True);log('FATTO',v['id'],round(time.time()-t0),'s')
if GRUPPI:   # ogni gruppo ripulito dal rumore nel compositore e scritto in EXR
    vl.cycles.denoising_store_passes=True;cy.use_denoising=False
    ng=bpy.data.node_groups.new('luci','CompositorNodeTree');sc.compositing_node_group=ng;rl=ng.nodes.new('CompositorNodeRLayers')
    sc.render.compositor_device='GPU'
    fo=ng.nodes.new('CompositorNodeOutputFile');fo.directory=OUT;fo.format.media_type='IMAGE';fo.format.file_format='OPEN_EXR';fo.format.color_depth='16';fo.format.exr_codec='ZIP'
    for n in NG:
        fo.file_output_items.new('RGBA',n);dn=ng.nodes.new('CompositorNodeDenoise');ng.links.new(rl.outputs['Combined_'+n],dn.inputs['Image'])
        for a_ in ('Albedo','Normal'):ng.links.new(rl.outputs['Denoising '+a_],dn.inputs[a_])
        ng.links.new(dn.outputs[0],fo.inputs[n])
for q in PUNTI:
    if IDS!=['tutti'] and q['id'] not in IDS:continue
    if GRUPPI:fo.file_name=q['id']+'__'
    cd.shift_y=0;sc.view_settings.exposure=ESP+q.get('espo',0)   # le stanze chiuse hanno un'esposizione loro, come farebbe un fotografo
    cam.location=B(q['x'],PAV+OC,q['z'])
    d=B(q['tx'],0,q['tz'])-B(q['x'],0,q['z']);th=math.atan2(-d.x,d.y)
    cam.rotation_euler=(math.radians(90),0,th)
    sc.render.filepath=f"{OUT}/{q['id']}.jpg";t0=time.time();bpy.ops.render.render(write_still=True);log('FATTO',q['id'],round(time.time()-t0),'s')
