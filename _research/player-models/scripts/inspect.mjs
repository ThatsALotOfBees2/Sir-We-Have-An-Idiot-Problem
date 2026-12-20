import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(process.argv[2]);
const root = doc.getRoot();
let tris=0;
const meshInfo=[];
for (const m of root.listMeshes()) { let t=0; for (const p of m.listPrimitives()) { const idx=p.getIndices(); const pos=p.getAttribute('POSITION'); t += idx? idx.getCount()/3 : pos.getCount()/3; } tris+=t; meshInfo.push(`${m.getName()}:${Math.round(t)}`); }
console.log('meshes', meshInfo.join(' | '));
console.log('triangles', Math.round(tris));
for (const s of root.listSkins()) { const j=s.listJoints().map(j=>j.getName()); console.log('skin joints', j.length); console.log(j.join(', ')); }
console.log('anims', root.listAnimations().map(a=>a.getName()+'('+a.listChannels().length+')').join(', '));
console.log('materials', root.listMaterials().map(m=>m.getName()).join(', '));
console.log('textures', root.listTextures().map(t=>t.getURI()||t.getName()).join(', '));
