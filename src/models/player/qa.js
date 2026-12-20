// Dev-only QA page for the realistic player models (not in the build).
//   qa.html?bake=1            retarget + print anims.json (needs /__bake/ sources, see bake.js)
//   qa.html?view=soldier&clip=run&w=ar_warden&t=0.3&yaw=40   third-person soldier
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { modelUrl } from './assets.js';

const P = new URLSearchParams(location.search);
const info = document.getElementById('info');
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);

if (P.get('bake')) {
  const { bake } = await import('./bake.js');
  const data = await bake(loader, modelUrl('soldier_a.glb'));
  window.__BAKE__ = JSON.stringify(data);
  info.textContent = `baked ${data.clips.map((c) => `${c.name}:${c.frames}`).join(' ')} (${(window.__BAKE__.length / 1024).toFixed(0)} KB)`;
} else {
  const { runViewer } = await import('./qaView.js');
  await runViewer(P, info);
}
window.__QA_READY__ = true;
