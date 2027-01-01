// Progetto Mario: pezzi che stanno solo nel mario.skp del 24/11/2026 e mancano in «curigliano daniel.skp»:
// soffitti di zona giorno e verande (geometria libera sopra 2,5 m, z < -9) e porta in fondo al disimpegno (x > 16).
// Uso: node --max-old-space-size=12000 aggiunte-mario.mjs mario.skp uscita.glb
import {readFileSync,writeFileSync} from 'fs';import {buildInstancedScene,toInstancedGLB} from 'openskp';
const s=buildInstancedScene(new Uint8Array(readFileSync(process.argv[2])));const H=s.sceneHierarchy;
H.children=H.children.filter(c=>(c.definitionName.startsWith('porta')&&c.matrix[12]>17)||(c.definitionName==='Component#85'&&c.matrix[12]>16));
const r=s.meshResources.find(q=>q.id===H.meshResourceId);let n=0;
for(const p of r.primitives){const P=p.positions,ok=[];for(let t=0;t<p.indices.length;t+=3)if([0,1,2].every(j=>P[p.indices[t+j]*3+1]>2.5&&P[p.indices[t+j]*3+2]<-9.05))ok.push(p.indices[t],p.indices[t+1],p.indices[t+2]);p.indices=new p.indices.constructor(ok);n+=ok.length/3;}
r.primitives=r.primitives.filter(p=>p.indices.length);console.log('soffitti: triangoli',n,'| oggetti',H.children.length);
const u=new Set();(function w(x){if(x.meshResourceId)u.add(x.meshResourceId);x.children.forEach(w);})(H);s.meshResources=s.meshResources.filter(q=>u.has(q.id));
writeFileSync(process.argv[3],toInstancedGLB(s,{textures:true}));
