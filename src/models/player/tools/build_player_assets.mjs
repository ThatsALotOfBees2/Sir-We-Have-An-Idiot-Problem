// Builds public/models/player/* from the Microsoft Rocketbox GLB release (MIT, see
// public/models/LICENSE-ROCKETBOX.md). Not part of the game build; run by hand:
//   node build_player_assets.mjs <rocketbox-threejs dir with high/ and mid/> <out dir>
// Needs @gltf-transform/{core,extensions,functions} + meshoptimizer resolvable from this
// folder, and python3 with numpy + Pillow (recolor.py).
//  * soldier_a / soldier_b (third person, from the 1024 px "mid" level): knife / sidearm removed,
//    face morph targets dropped, uniform recoloured (recolor.py), insignia removed.
//  * arms (first person, from the 2048 px "high" level): only the triangles skinned to the
//    arms / hands of the body mesh, same recoloured body textures.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, compactPrimitive, meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [, , SRC, OUT] = process.argv;
const HERE = path.dirname(fileURLToPath(import.meta.url));
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rbx-'));
fs.mkdirSync(OUT, { recursive: true });

function recolor(doc, kindOf) {
  for (const mat of doc.getRoot().listMaterials()) {
    const kind = kindOf(mat.getName());
    if (!kind) continue;
    const tex = mat.getBaseColorTexture(), nrm = mat.getNormalTexture();
    const inC = path.join(TMP, 'c.webp'), outC = path.join(TMP, 'co.webp'), inN = path.join(TMP, 'n.webp'), outN = path.join(TMP, 'no.webp');
    fs.writeFileSync(inC, tex.getImage());
    const args = [path.join(HERE, 'recolor.py'), inC, outC, kind];
    if (nrm) { fs.writeFileSync(inN, nrm.getImage()); args.push(inN, outN); }
    console.log(execFileSync('python3', ['-I', ...args]).toString().trim());
    tex.setImage(fs.readFileSync(outC)).setMimeType('image/webp');
    if (nrm) nrm.setImage(fs.readFileSync(outN)).setMimeType('image/webp');
  }
}
const KIND = (n) => (/_body$/.test(n) ? 'body' : /_helmet$/.test(n) ? 'helmet' : /_equipment$/.test(n) ? 'equipment' : null);
const DROP = /knife|pistol/;

function stripMorphs(doc) {
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) for (const t of prim.listTargets()) { prim.removeTarget(t); t.dispose(); }
    mesh.setWeights([]);
  }
  for (const n of doc.getRoot().listNodes()) if (n.getWeights().length) n.setWeights([]);
}
function dropMaterials(doc, re) {
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) if (re.test(prim.getMaterial()?.getName() || '')) { mesh.removePrimitive(prim); prim.dispose(); }
}
async function finish(doc, file) {
  await doc.transform(prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(path.join(OUT, file), doc);
  console.log('wrote', file, (fs.statSync(path.join(OUT, file)).size / 1e6).toFixed(2), 'MB');
}

// ---------------------------------------------------------------- third-person soldiers
for (const [src, out] of [['Military_Male_01', 'soldier_a.glb'], ['Military_Male_04', 'soldier_b.glb']]) {
  const doc = await io.read(path.join(SRC, 'mid', `${src}.mid.glb`));
  dropMaterials(doc, DROP);
  stripMorphs(doc);
  recolor(doc, KIND);
  await finish(doc, out);
}

// ---------------------------------------------------------------- first-person arms
{
  const doc = await io.read(path.join(SRC, 'high', 'Military_Male_01.high.glb'));
  const skin = doc.getRoot().listSkins()[0];
  const jn = skin.listJoints().map((j) => j.getName());
  const armJ = new Set(jn.map((n, i) => (/(UpperArm|Forearm|Hand|Finger)/.test(n) ? i : -1)).filter((i) => i >= 0));
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      if (!/_body$/.test(prim.getMaterial()?.getName() || '')) { mesh.removePrimitive(prim); prim.dispose(); continue; }
      const J = prim.getAttribute('JOINTS_0'), Wt = prim.getAttribute('WEIGHTS_0'), I = prim.getIndices();
      const n = J.getCount(), isArm = new Uint8Array(n), j4 = [], w4 = [];
      for (let v = 0; v < n; v++) {
        J.getElement(v, j4); Wt.getElement(v, w4);
        let s = 0, t = 0; for (let k = 0; k < 4; k++) { t += w4[k]; if (armJ.has(j4[k])) s += w4[k]; }
        isArm[v] = s >= 0.5 * t ? 1 : 0;
      }
      const src = I.getArray(), keep = [];
      for (let k = 0; k < src.length; k += 3) if (isArm[src[k]] && isArm[src[k + 1]] && isArm[src[k + 2]]) keep.push(src[k], src[k + 1], src[k + 2]);
      I.setArray(n > 65535 ? new Uint32Array(keep) : new Uint16Array(keep));
      compactPrimitive(prim);
      console.log('arms triangles', keep.length / 3, 'of', src.length / 3);
    }
  }
  stripMorphs(doc);
  recolor(doc, (n) => (/_body$/.test(n) ? 'body' : null));
  await finish(doc, 'arms.glb');
}
fs.rmSync(TMP, { recursive: true, force: true });
