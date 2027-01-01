// Toglie i «flash» del modello ruotandolo: facce di materiali diversi nello stesso piano (o a meno di 1 mm) che la scheda
// grafica alterna a caso. Per ogni piano si ordinano i materiali (bianco predefinito sotto, tinte, texture sopra; a parità
// sta sopra la zona più piccola) e dove si sovrappongono ogni strato esce di 1,5 mm rispetto a quello sotto.
// uso: node separa-piani.mjs entrata.glb uscita.glb [--conta]     (prima della compressione, dopo simplify)
import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {flatten,unpartition,dequantize} from '@gltf-transform/functions';
import * as THREE from 'three';import {MeshBVH} from 'three-mesh-bvh';
const [IN,OUT]=process.argv.slice(2),CONTA=process.argv.includes('--conta');const DELTA=0.0015,GAP=0.0008,CEL=0.01;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);const doc=await io.read(IN);await doc.transform(dequantize(),flatten());
// tutto in coordinate del mondo, un elenco di triangoli per nodo
const buf=doc.getRoot().listBuffers()[0];const PR=[];
for(const n of doc.getRoot().listNodes()){const me=n.getMesh();if(!me)continue;const M=new THREE.Matrix4().fromArray(n.getWorldMatrix()),inv=M.clone().invert(),neg=M.determinant()<0;
 const mie=[];
 for(const p of me.listPrimitives()){if(p.getMode()!==4)continue;const a=p.getAttribute('POSITION'),ix=p.getIndices();const nT=(ix?ix.getCount():a.getCount())/3;const P=new Float64Array(nT*9),v=new THREE.Vector3(),e=[0,0,0];
  for(let i=0;i<nT*3;i++){a.getElement(ix?ix.getScalar(i):i,e);v.fromArray(e).applyMatrix4(M);P[i*3]=v.x;P[i*3+1]=v.y;P[i*3+2]=v.z;}
  const q={p,P,nT,inv,neg,mat:p.getMaterial(),n,me,mie};mie.push(q);PR.push(q);}}
const matId=new Map();const cls=m=>{const c=m.getBaseColorFactor();return m.getBaseColorTexture()?3:(c[0]>.85&&c[1]>.85&&c[2]>.85?0:1.5);};
for(const q of PR)if(!matId.has(q.mat))matId.set(q.mat,matId.size);
// triangoli per piano
const T=[];let tot=0;for(const q of PR)tot+=q.nT;const nx=new Float64Array(tot),ny=new Float64Array(tot),nz=new Float64Array(tot),D=new Float64Array(tot),AR=new Float64Array(tot),pi=new Int32Array(tot),ti=new Int32Array(tot),ver=new Int8Array(tot);
const B=new Map();let k=0;const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),n=new THREE.Vector3();const SN=x=>Math.abs(x)<.002?0:Math.abs(x)>.99999?Math.sign(x):x;
PR.forEach((q,qi)=>{for(let t=0;t<q.nT;t++){a.fromArray(q.P,t*9);b.fromArray(q.P,t*9+3);c.fromArray(q.P,t*9+6);n.subVectors(b,a).cross(c.sub(a));const l=n.length();if(l<2e-6)continue;n.divideScalar(l);if(q.neg)n.negate();
 let s=1;const x=SN(n.x),y=SN(n.y),z=SN(n.z);if(x<0||(x===0&&(y<0||(y===0&&z<0))))s=-1;
 nx[k]=x*s;ny[k]=y*s;nz[k]=z*s;ver[k]=s;D[k]=a.x*nx[k]+a.y*ny[k]+a.z*nz[k];AR[k]=l/2;pi[k]=qi;ti[k]=t;
 const key=nx[k].toFixed(3)+','+ny[k].toFixed(3)+','+nz[k].toFixed(3);let g=B.get(key);if(!g)B.set(key,g=[]);g.push(k);k++;}});
let bvh=null;function libero(p,d){// distanza libera da un punto in una direzione
 if(!bvh){const g=new THREE.BufferGeometry(),F=new Float32Array(tot*9);let o=0;for(const q of PR){F.set(q.P,o);o+=q.P.length;}g.setAttribute('position',new THREE.BufferAttribute(F,3));bvh=new MeshBVH(g,{maxLeafSize:10});}
 const h=bvh.raycastFirst(new THREE.Ray(p.clone().addScaledVector(d,.004),d),THREE.DoubleSide);return h?h.distance:99;}
const OFF=PR.map(q=>null);let conf=0,area=0,piani=0;const nomi=new Map();
function gruppo(L){// L: triangoli di uno stesso piano
 const pz=new Map();for(const i of L){const q=PR[pi[i]],id=matId.get(q.mat),ds=q.mat.getDoubleSided();const key=id+(ds?'d':ver[i]>0?'+':'-');let g=pz.get(key);if(!g)pz.set(key,g={t:[],A:0,mat:q.mat,ds,v:ver[i],c:cls(q.mat)});g.t.push(i);g.A+=AR[i];}
 if(pz.size<2)return;const N=new THREE.Vector3(nx[L[0]],ny[L[0]],nz[L[0]]).normalize();const U=Math.abs(N.y)>.9?new THREE.Vector3(1,0,0):new THREE.Vector3(0,1,0);U.addScaledVector(N,-U.dot(N)).normalize();const V=N.clone().cross(U);
 const uv=i=>{const P=PR[pi[i]].P,o=ti[i]*9,r=[];for(let j=0;j<9;j+=3)r.push(P[o+j]*U.x+P[o+j+1]*U.y+P[o+j+2]*U.z,P[o+j]*V.x+P[o+j+1]*V.y+P[o+j+2]*V.z);return r;};
 let u0=1e9,v0=1e9,u1=-1e9,v1=-1e9;const Q=new Map();for(const i of L){const r=uv(i);Q.set(i,r);for(let j=0;j<6;j+=2){u0=Math.min(u0,r[j]);u1=Math.max(u1,r[j]);v0=Math.min(v0,r[j+1]);v1=Math.max(v1,r[j+1]);}}
 const C=Math.max(.002,Math.min(CEL,Math.max(u1-u0,v1-v0)/200)),W=Math.ceil((u1-u0)/C)+1,H=Math.ceil((v1-v0)/C)+1;if(W*H>3e7)return console.log('piano troppo grande',W,H);
 const gr={p:new Uint8Array(W*H),m:new Uint8Array(W*H)};
 const celle=(i,f)=>{const r=Q.get(i);const y0=Math.max(0,Math.ceil((Math.min(r[1],r[3],r[5])-v0)/C-.5)),y1=Math.min(H-1,Math.floor((Math.max(r[1],r[3],r[5])-v0)/C-.5));
  for(let y=y0;y<=y1;y++){const vv=v0+(y+.5)*C;let lo=1e9,hi=-1e9;for(let e=0;e<3;e++){const A=e*2,Z=((e+1)%3)*2;const ya=r[A+1],yb=r[Z+1];if((ya>vv)===(yb>vv))continue;const x=r[A]+(vv-ya)/(yb-ya)*(r[Z]-r[A]);lo=Math.min(lo,x);hi=Math.max(hi,x);}
   if(lo>hi)continue;const x0=Math.max(0,Math.ceil((lo-u0)/C-.5)),x1=Math.min(W-1,Math.floor((hi-u0)/C-.5));for(let x=x0;x<=x1;x++)f(y*W+x);}};
 const ord=[...pz.values()].sort((x,y)=>x.c-y.c||y.A-x.A);let usato=false;
 for(const g of ord){const gg=g.ds?[gr.p,gr.m]:[g.v>0?gr.p:gr.m];let lv=0,nc=0,pc=-1;for(const i of g.t)celle(i,x=>{let m=0;for(const G of gg)m=Math.max(m,G[x]);if(m){nc++;pc=x;}if(m>lv)lv=m;});
  if(nc<4)lv=0;
  if(lv){conf++;area+=nc*C*C;usato=true;const nm=g.mat.getName();nomi.set(nm,(nomi.get(nm)||0)+nc*C*C);let dir=g.v;
   if(g.ds){const o=new THREE.Vector3().addScaledVector(N,D[g.t[0]]).addScaledVector(U,u0+((pc%W)+.5)*C).addScaledVector(V,v0+(Math.floor(pc/W)+.5)*C);dir=libero(o,N)>=libero(o,N.clone().negate())?1:-1;}
   for(const i of g.t){const o=OFF[pi[i]]||(OFF[pi[i]]=new Map());o.set(ti[i],[N.x*dir*lv*DELTA,N.y*dir*lv*DELTA,N.z*dir*lv*DELTA]);}}
  for(const i of g.t)celle(i,x=>{for(const G of gg)G[x]=Math.max(G[x],lv+1);});}
 if(usato)piani++;}
for(const g of B.values()){if(g.length<2)continue;g.sort((x,y)=>D[x]-D[y]);let s=[g[0]];for(let i=1;i<g.length;i++){if(D[g[i]]-D[g[i-1]]>GAP||D[g[i]]-D[s[0]]>.002){if(s.length>1)gruppo(s);s=[];}s.push(g[i]);}if(s.length>1)gruppo(s);}
console.log('triangoli',tot,'piani con sovrapposizioni',piani,'strati',conf,'area m²',area.toFixed(1));
console.log([...nomi].sort((x,y)=>y[1]-x[1]).slice(0,14).map(([n,a])=>n+' '+a.toFixed(2)).join(' | '));
if(!CONTA){
 // gli spostamenti sono diversi per ogni copia: le mesh da toccare diventano una per nodo, le altre restano condivise
 for(const mie of new Set(PR.map(q=>q.mie))){if(!mie.some(q=>OFF[PR.indexOf(q)]))continue;const m2=doc.createMesh(mie[0].me.getName());for(const q of mie){q.p=q.p.clone();m2.addPrimitive(q.p);}mie[0].n.setMesh(m2);}
 PR.forEach((q,qi)=>{const o=OFF[qi];if(!o)return;// i triangoli spostati hanno vertici loro
  const ix=q.p.getIndices(),sem=q.p.listSemantics(),nV=q.p.getAttribute('POSITION').getCount(),I=new Uint32Array(q.nT*3);const nuovi=[],map=new Map();
  for(let t=0;t<q.nT;t++)for(let j=0;j<3;j++){const v=ix?ix.getScalar(t*3+j):t*3+j,d=o.get(t);if(!d){I[t*3+j]=v;continue;}const key=v+'|'+d.map(x=>x.toFixed(5)).join();let z=map.get(key);if(z===undefined){z=nV+nuovi.length;map.set(key,z);nuovi.push([v,d]);}I[t*3+j]=z;}
  for(const s of sem){const A=q.p.getAttribute(s),sz=A.getElementSize(),arr=new (A.getArray().constructor)((nV+nuovi.length)*sz);arr.set(A.getArray().subarray(0,nV*sz));
   nuovi.forEach(([v,d],i)=>{for(let j=0;j<sz;j++)arr[(nV+i)*sz+j]=A.getArray()[v*sz+j];if(s==='POSITION'){const w=new THREE.Vector3().fromArray(arr,(nV+i)*3).applyMatrix4(q.inv.clone().invert()).add(new THREE.Vector3(...d)).applyMatrix4(q.inv);w.toArray(arr,(nV+i)*3);}});
   q.p.setAttribute(s,A.clone().setArray(arr));}
  q.p.setIndices(doc.createAccessor().setType('SCALAR').setArray(I).setBuffer(buf));});
 await doc.transform(unpartition());
 for(const m of doc.getRoot().listMeshes())if(m.listParents().length<=1)m.dispose();
 for(const x of doc.getRoot().listAccessors())if(x.listParents().length<=1)x.dispose();
 await io.write(OUT,doc);console.log('scritto',OUT);}
