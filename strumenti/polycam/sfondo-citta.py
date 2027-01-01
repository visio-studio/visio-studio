# Sfondo di città per i render di Mario (ultimo piano di un palazzo a Latina): città disegnata, vista a 360° dall'altezza degli
# occhi in quattro quadri da 100° (q0..q3, 90° l'uno dall'altro). Ogni quadro diventa una foto con Gemini, poi
# unisci-sfondo.py li ricuce nel panorama che render360-mario.py mette fuori dalle finestre (--sfondo). È indicativo.
# Con NOTTE=1 disegna invece solo le luci della sera, su fondo nero: finestre accese a caso e lampioni (n0..n3).
# uso: blender -b --factory-startup --python sfondo-citta.py -- cartella_uscita
import sys,os,math,bpy
NOTTE=os.environ.get('NOTTE')=='1'
from mathutils import Vector
OUT=os.path.abspath(sys.argv[sys.argv.index('--')+1]);os.makedirs(OUT,exist_ok=True);log=lambda *a:print(*a,flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;mn=Vector((0,0,0));mx=Vector((0,0,0))
# La casa è all'ultimo piano di un palazzo in città (Latina): intorno palazzi bassi, alberi e i monti lontani, indicativi.
# Tutto sfuma verso il colore dell'aria con la distanza. Si aggiunge dopo i raggi che cercano soffitti e pavimenti
def citta():
    import random;R=random.Random(7);SU=-17.0;cx,cy=(mn.x+mx.x)/2,(mn.y+mx.y)/2;ARIA=(.80,.84,.88)
    def mat(n,col,win=False):
        m=bpy.data.materials.new(n);t=m.node_tree;L=t.links.new;N=t.nodes.new;b=t.nodes['Principled BSDF'];o=next(x for x in t.nodes if x.type=='OUTPUT_MATERIAL');b.inputs['Roughness'].default_value=.95;b.inputs['Base Color'].default_value=(*col,1)
        def M(op,x,y=None,z=None):
            k=N('ShaderNodeMath');k.operation=op
            for i,v in enumerate((x,y,z)):
                if v is None:continue
                if isinstance(v,(int,float)):k.inputs[i].default_value=v
                else:L(v,k.inputs[i])
            return k.outputs[0]
        def mix(f,A_,B_):
            k=N('ShaderNodeMix');k.data_type='RGBA';L(f,k.inputs[0])
            for i,v in ((6,A_),(7,B_)):
                if isinstance(v,tuple):k.inputs[i].default_value=(*v,1)
                else:L(v,k.inputs[i])
            return k.outputs[2]
        if win:   # finestre e marcapiani dalle coordinate UV in metri: u lungo la facciata, v dal suolo; tinta nell'attributo
            at=N('ShaderNodeVertexColor');at.layer_name='tinta';uv=N('ShaderNodeUVMap');uv.uv_map='UVMap';sp=N('ShaderNodeSeparateXYZ');L(uv.outputs[0],sp.inputs[0]);fu=M('FRACT',M('DIVIDE',sp.outputs[0],3.3));fv=M('FRACT',M('DIVIDE',sp.outputs[1],3.1))
            f=M('MULTIPLY',M('MULTIPLY',M('GREATER_THAN',fu,.33),M('LESS_THAN',fu,.67)),M('MULTIPLY',M('GREATER_THAN',fv,.28),M('LESS_THAN',fv,.74)))
            c=mix(M('LESS_THAN',fv,.07),at.outputs[0],(.46,.44,.41));L(mix(f,c,(.10,.12,.13)),b.inputs['Base Color'])
        if NOTTE:   # nero, con una finestra su tre accesa
            e=N('ShaderNodeEmission');e.inputs['Color'].default_value=(0,0,0,1)
            if win:
                gg=N('ShaderNodeNewGeometry');cb=N('ShaderNodeCombineXYZ');L(M('FLOOR',M('DIVIDE',sp.outputs[0],3.3)),cb.inputs[0]);L(M('FLOOR',M('DIVIDE',sp.outputs[1],3.1)),cb.inputs[1]);L(M('FLOOR',M('MULTIPLY',at.outputs[0],97)),cb.inputs[2])
                no=N('ShaderNodeVectorMath');no.operation='SNAP';L(gg.outputs['Position'],no.inputs[0]);no.inputs[1].default_value=(23,23,1e5);ad=N('ShaderNodeVectorMath');ad.operation='ADD';L(cb.outputs[0],ad.inputs[0]);L(no.outputs[0],ad.inputs[1]);wn=N('ShaderNodeTexWhiteNoise');L(ad.outputs[0],wn.inputs[0])
                L(M('MULTIPLY',M('MULTIPLY',f,M('LESS_THAN',wn.outputs['Value'],.34)),M('MULTIPLY',wn.outputs['Value'],3)),e.inputs['Strength']);L(mix(M('FRACT',M('MULTIPLY',wn.outputs['Value'],41)),(1,.62,.28),(1,.86,.62)),e.inputs['Color'])
            L(e.outputs[0],o.inputs['Surface']);return m
        g=N('ShaderNodeNewGeometry');d=N('ShaderNodeVectorMath');d.operation='LENGTH';L(g.outputs['Position'],d.inputs[0]);h=M('SUBTRACT',1,M('EXPONENT',M('DIVIDE',d.outputs['Value'],-FOSCHIA)))
        e=N('ShaderNodeEmission');e.inputs['Color'].default_value=(*ARIA,1);e.inputs['Strength'].default_value=ARIA_F;x=N('ShaderNodeMixShader');L(h,x.inputs[0]);L(b.outputs[0],x.inputs[1]);L(e.outputs[0],x.inputs[2]);L(x.outputs[0],o.inputs['Surface']);return m
    FOSCHIA=float(os.environ.get('FOSCHIA',900));ARIA_F=float(os.environ.get('ARIA',.55))
    def oggetto(n,V,F,m,uv=None,tinta=None):
        me=bpy.data.meshes.new(n);me.from_pydata(V,[],F)
        if uv:
            u=me.uv_layers.new(name='UVMap');u.data.foreach_set('uv',[c for q in uv for c in q]);ca=me.color_attributes.new('tinta','FLOAT_COLOR','CORNER');ca.data.foreach_set('color',[c for q in tinta for c in q])
        me.materials.append(m);o=bpy.data.objects.new(n,me);sc.collection.objects.link(o);return o
    oggetto('terreno',[(cx-6000,cy-6000,SU),(cx+6000,cy-6000,SU),(cx+6000,cy+6000,SU),(cx-6000,cy+6000,SU)],[(0,1,2,3)],mat('terreno',(.17,.17,.16)))
    TIN=[(.74,.64,.48),(.80,.74,.62),(.60,.34,.22),(.84,.81,.74),(.64,.38,.26),(.78,.62,.42),(.70,.66,.60)];V=[];F=[];UV=[];TI=[];TV=[];TF=[];TUV=[];TT=[];AL=[]
    def scatola(x,y,a,lx,ly,z0,z1,tin,tetto):
        c_,s_=math.cos(a),math.sin(a);P=[(x+u*c_-v*s_,y+u*s_+v*c_) for u,v in ((-lx,-ly),(lx,-ly),(lx,ly),(-lx,ly))];k=len(V)
        V.extend([(*p,z0) for p in P]+[(*p,z1) for p in P])
        for i in range(4):
            j=(i+1)%4;w=2*(lx if i%2==0 else ly);F.append((k+i,k+j,k+4+j,k+4+i));UV.extend([(0,0),(w,0),(w,z1-z0),(0,z1-z0)]);TI.extend([(*(c*.62 for c in tin),1)]*4)
        F.append((k+4,k+5,k+6,k+7));UV.extend([(0,0)]*4);TI.extend([(*(c*.6 for c in tetto),1)]*4)
    AN=math.radians(24);PASSO=34
    for i in range(-22,23):
        for j in range(-22,23):
            u,v=i*PASSO+R.uniform(-4,4),j*PASSO+R.uniform(-4,4);x=cx+u*math.cos(AN)-v*math.sin(AN);y=cy+u*math.sin(AN)+v*math.cos(AN);d=math.hypot(x-cx,y-cy)
            if d<34 or i%5==0 or j%6==0:
                if d>24 and R.random()<.75:AL.append((x+R.uniform(-6,6),y+R.uniform(-6,6)))
                continue
            pz=R.choices((2,3,4,5,6,9),(2,3,5,5,3,.5))[0]
            if d<80:pz=min(pz,4)
            h=pz*3.1+.5;lx,ly=R.uniform(7,13),R.uniform(6,10);a=AN+R.choice((0,math.pi/2));t=R.choice(TIN);tt=R.choice(((.50,.46,.42),(.55,.53,.50),(.46,.27,.19)))
            scatola(x,y,a,lx,ly,SU,SU+h,t,tt)
            for p_ in range(1,pz):
                for sg in (-1,1):
                    w_=lx*R.choice((.9,.55));ox,oy=-math.sin(a)*sg*(ly+.6),math.cos(a)*sg*(ly+.6);scatola(x+ox,y+oy,a,w_,.6,SU+p_*3.1-.15,SU+p_*3.1+.95,tuple(c*.92 for c in t),(.6,.58,.54))
            if R.random()<.8:q=R.uniform(-.5,.5)*lx;scatola(x+q*math.cos(a),y+q*math.sin(a),a,2.2,2.6,SU+h,SU+h+2.5,t,tt)   # torrino della scala
            for _ in range(R.choice((1,2,2,3))):AL.append((x+R.choice((-15,15))+R.uniform(-3,3),y+R.uniform(-15,15)))
    oggetto('palazzi',V,F,mat('palazzi',(.7,.6,.5),True),UV,TI)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3,radius=1,location=(0,0,-500));ic=bpy.context.object;mv=mat('chiome',(.075,.11,.045));ic.data.materials.append(mv);ic.data.shade_smooth();rr=random.Random(3)
    for vv in ic.data.vertices:vv.co*=rr.uniform(.82,1.12)
    for x,y in AL:
        al=R.uniform(9,16);o=bpy.data.objects.new('albero',ic.data);sc.collection.objects.link(o);o.location=(x,y,SU+al*.72);o.scale=(R.uniform(3.6,6),R.uniform(3.6,6),al*R.uniform(.14,.3));o.rotation_euler=(0,0,R.uniform(0,6))
    if NOTTE:   # lampioni a 7 m da terra, accanto agli alberi
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12,ring_count=8,radius=.35);la=bpy.context.object;ml=bpy.data.materials.new('lampioni');b_=ml.node_tree.nodes['Principled BSDF'];b_.inputs['Emission Color'].default_value=(1,.72,.4,1);b_.inputs['Emission Strength'].default_value=3;la.data.materials.append(ml)
        for x,y in AL[::2]:o=bpy.data.objects.new('lampione',la.data);sc.collection.objects.link(o);o.location=(x+3,y+3,SU+7)
        bpy.data.objects.remove(la,do_unlink=True)
    bpy.data.objects.remove(ic,do_unlink=True)
    # monti Lepini, lontani: un crinale largo un terzo d'orizzonte
    VM=[];FM=[];n=160
    for i in range(n+1):
        a=math.radians(20)+math.radians(130)*i/n;t=i/n;h=230*math.sin(math.pi*t)**.7*(.72+.16*math.sin(9*t+1)+.09*math.sin(23*t)+.04*math.sin(61*t));VM+=[(cx+4200*math.cos(a),cy+4200*math.sin(a),SU),(cx+4200*math.cos(a),cy+4200*math.sin(a),SU+h)]
        if i:k=2*i;FM.append((k-2,k,k+1,k-1))
    if NOTTE:return
    mm=bpy.data.materials.new('monti');t=mm.node_tree;e=t.nodes.new('ShaderNodeEmission');e.inputs['Color'].default_value=(.56,.64,.74,1);e.inputs['Strength'].default_value=ARIA_F*.92;t.links.new(e.outputs[0],next(x for x in t.nodes if x.type=='OUTPUT_MATERIAL').inputs['Surface']);oggetto('monti',VM,FM,mm)
    log('città: facce',len(F),'alberi',len(AL))
citta()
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
sole=bpy.data.lights.new('sole','SUN');sole.energy=float(os.environ.get('SOLE',4.0));sole.angle=math.radians(1.5);sole.color=(1,0.8,0.6)
so=bpy.data.objects.new('sole',sole);sc.collection.objects.link(so)
sd=Vector((math.cos(EL)*math.sin(AZ),-math.cos(EL)*math.cos(AZ),math.sin(EL)))   # verso il sole (z su)
so.rotation_euler=sd.to_track_quat('Z','Y').to_euler()
if NOTTE:bg.inputs['Strength'].default_value=0;nt.links.remove(bg.inputs['Color'].links[0]);sole.energy=0
sc.render.engine='CYCLES';cy=sc.cycles
pr=bpy.context.preferences.addons['cycles'].preferences;pr.compute_device_type='OPTIX';pr.refresh_devices()
for d in pr.devices:d.use=(d.type=='OPTIX')
cy.device='GPU';cy.samples=128;cy.use_denoising=True;cy.transparent_max_bounces=32
sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast';sc.view_settings.exposure=-.25
if NOTTE:sc.view_settings.view_transform='Standard';sc.view_settings.look='None';sc.view_settings.exposure=0
cd=bpy.data.cameras.new('c');cd.clip_end=12000;cd.angle=math.radians(100);cam=bpy.data.objects.new('c',cd);sc.collection.objects.link(cam);sc.camera=cam;cam.location=(0,0,1.92)
sc.render.resolution_x=1536;sc.render.resolution_y=1024;sc.render.image_settings.file_format='JPEG';sc.render.image_settings.quality=94
for i in range(4):
    cam.rotation_euler=(math.radians(90),0,math.radians(90*i));sc.render.filepath=f'{OUT}/{'n' if NOTTE else 'q'}{i}.jpg';bpy.ops.render.render(write_still=True);log('FATTO',i)
