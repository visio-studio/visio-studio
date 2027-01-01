// Aggiunge al primo GLB i nodi del secondo, nella stessa scena. Uso: node unisci-glb.mjs base.glb aggiunta.glb uscita.glb
import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';import {mergeDocuments} from '@gltf-transform/functions';
const [,,a,b,o]=process.argv;const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);const d=await io.read(a);const R=d.getRoot();mergeDocuments(d,await io.read(b));
const [s0,...sx]=R.listScenes();for(const s of sx){for(const n of s.listChildren())s0.addChild(n);s.dispose();}
const [b0,...bx]=R.listBuffers();R.listAccessors().forEach(x=>x.setBuffer(b0));bx.forEach(x=>x.dispose());await io.write(o,d);console.log('unito',o);
