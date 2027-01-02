// Progetto Mario: sposta un arredo già nel GLB. Prende tutto ciò che sta nel riquadro (in pianta) e lo trasla: i nodi interi con la
// loro matrice, i pezzi fusi con altri vertice per vertice. Va bene sia su finito3.glb (render) sia su h3.glb (sito, prima di meshopt).
// Uso: node sposta-arredo.mjs entra.glb esce.glb x0 x1 y0 y1 z0 z1 dx dz
// Vaso dello studio, dal passaggio all'angolo della finestra (2/1/2027): 16.13 16.49 0.355 1.48 -5.55 -5.19 0.71 1.97
import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
const [,,inp,out,...v]=process.argv;const [x0,x1,y0,y1,z0,z1,dx,dz]=v.map(Number);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);const d=await io.read(inp);const fatti=new Set();
const mondo=(M,p)=>[0,1,2].map(k=>M[k]*p[0]+M[4+k]*p[1]+M[8+k]*p[2]+M[12+k]),dentro=w=>w[0]>x0&&w[0]<x1&&w[1]>y0&&w[1]<y1&&w[2]>z0&&w[2]<z1;
const inv=(M,t)=>{const a=M[0],b=M[4],c=M[8],e=M[1],f=M[5],g=M[9],h=M[2],i=M[6],j=M[10],D=a*(f*j-g*i)-b*(e*j-g*h)+c*(e*i-f*h);   // traslazione nel sistema del nodo
 return[((f*j-g*i)*t[0]+(c*i-b*j)*t[1]+(b*g-c*f)*t[2])/D,((g*h-e*j)*t[0]+(a*j-c*h)*t[1]+(c*e-a*g)*t[2])/D,((e*i-f*h)*t[0]+(b*h-a*i)*t[1]+(a*f-b*e)*t[2])/D];};
for(const n of d.getRoot().listNodes()){const m=n.getMesh();if(!m)continue;const M=n.getWorldMatrix();let tot=0,si=0;const q=[];
 for(const p of m.listPrimitives()){const a=p.getAttribute('POSITION'),e=[],l=[];for(let i=0;i<a.getCount();i++){a.getElement(i,e);tot++;if(dentro(mondo(M,e))){si++;l.push(i);}}q.push([p,a,l]);}
 if(!si)continue;
 if(si===tot){const t=n.getParentNode()?inv(n.getParentNode().getWorldMatrix(),[dx,0,dz]):[dx,0,dz],T=n.getTranslation();n.setTranslation(T.map((c,i)=>c+t[i]));console.log('nodo',n.getName(),tot);continue;}
 for(const [p,a,l] of q){if(!l.length)continue;if(fatti.has(a))continue;fatti.add(a);
  const s=new Set(l),I=p.getIndices();let misti=0;for(let i=0;i<I.getCount();i+=3){const k=[0,1,2].filter(j=>s.has(I.getScalar(i+j))).length;if(k&&k<3)misti++;}
  const t=inv(M,[dx,0,dz]),e=[];for(const i of l){a.getElement(i,e);a.setElement(i,e.map((c,j)=>c+t[j]));}console.log('vertici',n.getName(),p.getMaterial()?.getName(),l.length,'triangoli a cavallo',misti);}}
await io.write(out,d);
