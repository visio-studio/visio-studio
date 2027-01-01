// Progetto Mario: esporta in GLB la variante definitiva da «curigliano daniel.skp» (file con tutte le varianti), nelle
// stesse coordinate del mario.skp del 24/11/2026, così rilievo, punti del tour e piante restano allineati.
// Tiene gli oggetti di primo livello con x < -150 (tranne la scritta «definitivo») e la geometria libera in quella zona.
// Uso: node --max-old-space-size=24000 esporta-mario.mjs file.skp uscita.glb [tx ty tz]
import {readFileSync,writeFileSync} from 'fs';import {buildInstancedScene,toInstancedGLB} from 'openskp';
const [,,inp,out,tx='181.89',ty='0.36',tz='18.5']=process.argv;const s=buildInstancedScene(new Uint8Array(readFileSync(inp)));
const H=s.sceneHierarchy;const R=new Map(s.meshResources.map(r=>[r.id,r]));
const mul=(a,b)=>{const r=new Array(16).fill(0);for(let i=0;i<4;i++)for(let j=0;j<4;j++)for(let k=0;k<4;k++)r[j*4+i]+=a[k*4+i]*b[j*4+k];return r;};
const I=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
function xmax(n,M){const W=mul(M,n.matrix);let m=-1e9;const r=R.get(n.meshResourceId);if(r&&!n.hidden)for(const p of r.primitives)for(let i=0;i<p.positions.length;i+=3)m=Math.max(m,W[0]*p.positions[i]+W[4]*p.positions[i+1]+W[8]*p.positions[i+2]+W[12]);for(const c of n.children)m=Math.max(m,xmax(c,W));return m;}
H.children=H.children.filter(c=>{const m=xmax(c,I);return m>-1e8&&m<-150&&c.definitionName!=='definitivo';});
const r=R.get(H.meshResourceId);let t0=0,t1=0;
if(r){const k0=Object.keys(r.primitives[0]);console.log('campi primitiva libera',k0.map(k=>k+':'+(r.primitives[0][k]?.length??r.primitives[0][k])).join(' '));
 for(const p of r.primitives){const n=p.positions.length/3;const idx=p.indices?[...p.indices]:[...Array(n).keys()];t0+=idx.length/3;const ok=[];
  for(let i=0;i<idx.length;i+=3){if([0,1,2].every(j=>p.positions[idx[i+j]*3]<-150&&p.positions[idx[i+j]*3+2]<-15.5))ok.push(idx[i],idx[i+1],idx[i+2]);}
  t1+=ok.length/3;const P=p.positions,N=p.normals,U=p.uvs;const g=(A,d)=>{const B=new A.constructor(ok.length*d);ok.forEach((v,i)=>{for(let j=0;j<d;j++)B[i*d+j]=A[v*d+j];});return B;};
  if(p.indices)p.indices=new p.indices.constructor(ok);else{for(const k of Object.keys(p)){const A=p[k];if(A&&A.length&&typeof A!=='string'&&A.length%n===0&&A.length>=n)p[k]=g(A,A.length/n);}}}
 r.primitives=r.primitives.filter(p=>(p.indices?p.indices.length:p.positions.length)>0);if(!r.primitives.length)delete H.meshResourceId;}
console.log('geometria libera: triangoli',t0,'tenuti',t1,'| oggetti',H.children.length);
const usati=new Set();(function w(n){if(n.meshResourceId)usati.add(n.meshResourceId);n.children.forEach(w);})(H);s.meshResources=s.meshResources.filter(q=>usati.has(q.id));
H.matrix=[1,0,0,0,0,1,0,0,0,0,1,0,+tx,+ty,+tz,1];
const g=toInstancedGLB(s,{textures:true});writeFileSync(out,g);console.log('glb MB',(g.length/1e6).toFixed(1));
