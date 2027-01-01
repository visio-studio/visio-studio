// Progetto Mario: ritocchi alla camera matrimoniale chiesti il 1/1/2027, su finito.glb (dopo finiture-mario.mjs, prima di strip-uv):
// - pouf «ChenZc-25912» appoggiato a terra (in SketchUp è alto 48 cm da terra)
// - marmo del camino senza la scritta del catalogo stampata nella texture (marmo.png)
// - dentro del camino in mattoncini refrattari bianchi (refrattari.jpg) e fuoco acceso, copiato da quello della sala
// Uso: node camera-mario.mjs finito.glb marmo.png refrattari.jpg uscita.glb
import {NodeIO,getBounds} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';import {readFileSync} from 'fs';
const [,,inp,marmo,matt,out]=process.argv;const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);const doc=await io.read(inp);const R=doc.getRoot(),S=R.listScenes()[0],b=R.listBuffers()[0];
const PAV=0.37,X0=14.578,X1=14.953,Z0=-4.606,Z1=-3.600,Y0=0.735,Y1=1.210;   // bocca del camino
const mul=(a,c)=>{const r=[];for(let j=0;j<4;j++)for(let i=0;i<4;i++)r[j*4+i]=a[i]*c[j*4]+a[4+i]*c[j*4+1]+a[8+i]*c[j*4+2]+a[12+i]*c[j*4+3];return r;};
// stacca un nodo dal genitore tenendolo dov'è, poi applica T nel mondo
const metti=(n,T)=>{const W=n.getWorldMatrix();const p=n.getParentNode();if(p)p.removeChild(n);S.addChild(n);n.setMatrix(mul(T,W));};
const pouf=R.listNodes().filter(n=>/ChenZc-25912/.test(n.getName())||/ChenZc-25912/.test(n.getMesh()?.getName()||''));
for(const n of pouf){const g=getBounds(n);console.log('pouf',g.min,g.max);metti(n,[1,0,0,0,0,1,0,0,0,0,1,0,0,PAV+0.002-g.min[1],0,1]);}
let nm=0;for(const m of R.listMaterials())if(/^2106173_042/.test(m.getName())&&m.getBaseColorTexture()){m.getBaseColorTexture().setImage(new Uint8Array(readFileSync(marmo))).setMimeType('image/png');nm++;}
const tx=doc.createTexture('refrattari').setImage(new Uint8Array(readFileSync(matt))).setMimeType('image/jpeg').setURI('refrattari.jpg');
const mt=doc.createMaterial('mattoncini refrattari').setBaseColorTexture(tx).setBaseColorFactor([1,1,1,1]).setRoughnessFactor(.95).setMetallicFactor(0).setDoubleSided(true);
const P=[],N=[],U=[],I=[];const q=(v,n,uv)=>{const k=P.length/3;v.forEach((p,i)=>{P.push(...p);N.push(...n);U.push(uv[i][0]/.92,uv[i][1]/.48);});const a=v[0],c=v[1],d=v[2],u=[c[0]-a[0],c[1]-a[1],c[2]-a[2]],w=[d[0]-a[0],d[1]-a[1],d[2]-a[2]],g=n[0]*(u[1]*w[2]-u[2]*w[1])+n[1]*(u[2]*w[0]-u[0]*w[2])+n[2]*(u[0]*w[1]-u[1]*w[0]);I.push(...(g>0?[k,k+1,k+2,k,k+2,k+3]:[k,k+2,k+1,k,k+3,k+2]));};
const L=Z1-Z0,D=X1-X0,H=Y1-Y0;
q([[X1,Y0,Z0],[X1,Y0,Z1],[X1,Y1,Z1],[X1,Y1,Z0]],[-1,0,0],[[0,H],[L,H],[L,0],[0,0]]);
q([[X0,Y0,Z0],[X1,Y0,Z0],[X1,Y1,Z0],[X0,Y1,Z0]],[0,0,1],[[0,H],[D,H],[D,0],[0,0]]);
q([[X0,Y0,Z1],[X1,Y0,Z1],[X1,Y1,Z1],[X0,Y1,Z1]],[0,0,-1],[[0,H],[D,H],[D,0],[0,0]]);
q([[X0,Y0,Z0],[X0,Y0,Z1],[X1,Y0,Z1],[X1,Y0,Z0]],[0,1,0],[[0,0],[L,0],[L,D],[0,D]]);
q([[X0,Y1,Z0],[X0,Y1,Z1],[X1,Y1,Z1],[X1,Y1,Z0]],[0,-1,0],[[0,0],[L,0],[L,D],[0,D]]);
const ac=(t,a)=>doc.createAccessor().setType(t).setArray(a).setBuffer(b);
S.addChild(doc.createNode('camino camera refrattari').setMesh(doc.createMesh('camino camera refrattari').addPrimitive(doc.createPrimitive().setAttribute('POSITION',ac('VEC3',new Float32Array(P))).setAttribute('NORMAL',ac('VEC3',new Float32Array(N))).setAttribute('TEXCOORD_0',ac('VEC2',new Float32Array(U))).setIndices(ac('SCALAR',new Uint32Array(I))).setMaterial(mt))));
// tre ciocchi sotto la fiamma
const ml=doc.createMaterial('ciocchi').setBaseColorFactor([.05,.032,.022,1]).setRoughnessFactor(.95).setMetallicFactor(0).setDoubleSided(true);
{const P=[],N=[],I=[],cx=(X0+X1)/2+.02,cz=(Z0+Z1)/2,sub=(a,b)=>a.map((v,i)=>v-b[i]),cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],un=a=>{const l=Math.hypot(...a);return a.map(v=>v/l);};
 for(const [a,c,r] of [[[cx-.06,Y0+.04,cz-.22],[cx-.05,Y0+.04,cz+.2],.036],[[cx+.07,Y0+.036,cz-.19],[cx+.06,Y0+.036,cz+.23],.033],[[cx-.07,Y0+.1,cz-.12],[cx+.08,Y0+.1,cz+.13],.03]]){
  const d=un(sub(c,a)),u=un(cr(d,[0,1,0])),w=cr(u,d),k=P.length/3,n=12;
  for(const q of [a,c])for(let i=0;i<n;i++){const t=i/n*2*Math.PI,m=u.map((v,j)=>v*Math.cos(t)+w[j]*Math.sin(t)),f=r*(1+.1*Math.sin(3*t+k));P.push(...q.map((v,j)=>v+m[j]*f));N.push(...m);}
  for(let i=0;i<n;i++){const j=(i+1)%n;I.push(k+i,k+j,k+n+i,k+j,k+n+j,k+n+i);}
  for(const e of [0,n])for(let i=1;i<n-1;i++)I.push(k+e,k+e+i,k+e+i+1);}
 const ac=(t,a)=>doc.createAccessor().setType(t).setArray(a).setBuffer(b);
 S.addChild(doc.createNode('ciocchi camera').setMesh(doc.createMesh('ciocchi camera').addPrimitive(doc.createPrimitive().setAttribute('POSITION',ac('VEC3',new Float32Array(P))).setAttribute('NORMAL',ac('VEC3',new Float32Array(N))).setIndices(ac('SCALAR',new Uint32Array(I))).setMaterial(ml))));}
// fuoco: copia di quello della sala, in scala nella bocca
const fu=R.listNodes().filter(n=>/^fire#1/.test(n.getName())&&getBounds(n).min[0]>5);console.log('fuoco',fu.map(n=>[n.getName(),getBounds(n).min,getBounds(n).max,n.listChildren().length,n.listChildren().map(c=>c.getName())]));
if(fu.length){const g=getBounds(fu[0]);const s=Math.min(.40/(g.max[1]-g.min[1]),.75/(g.max[2]-g.min[2]),.34/Math.max(.01,g.max[0]-g.min[0]));const c=[(g.min[0]+g.max[0])/2,g.min[1],(g.min[2]+g.max[2])/2],t=[(X0+X1)/2+.02,Y0+.004,(Z0+Z1)/2];
 const T=[s,0,0,0,0,s,0,0,0,0,s,0,t[0]-s*c[0],t[1]-s*c[1],t[2]-s*c[2],1];
 const giro=n=>{if(n.getMesh())S.addChild(doc.createNode('fuoco camera').setMesh(n.getMesh()).setMatrix(mul(T,n.getWorldMatrix())));n.listChildren().forEach(giro);};giro(fu[0]);}
// televisori spenti: la schermata disegnata in SketchUp si leggeva al contrario
for(const m of R.listMaterials())if(/^PJ-BJ336/.test(m.getName()))m.setBaseColorTexture(null).setBaseColorFactor([.006,.006,.007,1]).setRoughnessFactor(.22).setMetallicFactor(0);
await io.write(out,doc);console.log('pouf',pouf.length,'marmo',nm,'fuoco',fu.length);
