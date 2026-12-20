// Automatic limb hitbox completion.
// The hand-placed hitboxes of each rig cover head / torso / weak spots, but long limbs, weapons and
// armour plates often stuck out of every sphere, so shots that visibly hit a leg went straight through.
// fitLimbHitboxes() measures the rig in its rest pose and adds 'limb' spheres (attached to the mesh
// they cover, so they follow the animation) wherever visible geometry is not inside a hitbox.
// The result is cached per robot type and replayed on later instances (cheap: no vertex loops).
import * as THREE from 'three';

const CACHE = new Map();
const _w = new THREE.Vector3();
const SPECIAL = new Set(['head', 'core', 'rear']);

function collectMeshes(root, skip) {
  const out = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    out.push(o);
  });
  return out.filter((m) => {
    if (m.isPoints || m.isLine || m.isSprite) return false;
    let ok = true;
    m.traverseAncestors((a) => { if (!a.visible || skip.has(a)) ok = false; });
    if (!m.visible || skip.has(m)) return false;
    const mat = Array.isArray(m.material) ? m.material[0] : m.material;
    if (!mat || mat.visible === false) return false;
    if (mat.blending === THREE.AdditiveBlending) return false;
    if (mat.transparent && mat.opacity < 0.35) return false;
    return ok && !!m.geometry?.attributes?.position;
  });
}

function compute(rig) {
  const root = rig.root;
  root.updateMatrixWorld(true);
  const scale = Math.max(0.6, rig.height || 2, (rig.radius || 0) * 2);
  const rMin = Math.max(0.05, 0.035 * scale);
  const rMax = Math.max(0.18, 0.2 * scale);
  // existing spheres in rig-local (root) space
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const spheres = rig.hitboxes.map((h) => ({ c: h.node.localToWorld(h.offset.clone()).applyMatrix4(inv), r: h.radius, part: h.part }));
  const skip = new Set();
  for (const h of rig.hitboxes) if (h.part === 'shield') h.node.traverse((o) => skip.add(o));
  const meshes = collectMeshes(root, skip);
  const nodes = []; root.traverse((o) => nodes.push(o));
  // group meshes by the bone they hang from: one limb segment = one group
  const groups = new Map();
  for (const m of meshes) {
    const bone = m.parent || m;
    if (!groups.has(bone)) groups.set(bone, []);
    groups.get(bone).push(m);
  }
  const list = [];
  for (const [bone, ms] of groups) {
    const boneToRoot = new THREE.Matrix4().multiplyMatrices(inv, bone.matrixWorld);
    const rootToBone = boneToRoot.clone().invert();
    const sc = new THREE.Vector3().setFromMatrixScale(boneToRoot);
    const bs = (Math.abs(sc.x) + Math.abs(sc.y) + Math.abs(sc.z)) / 3 || 1;
    const pts = []; let total = 0;
    for (const mesh of ms) {
      const toRoot = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
      let src = mesh.geometry.attributes.position;
      if (mesh.isInstancedMesh) {
        // tracks, links, bolts: sample each instance's bounding-box corners
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        const bb = mesh.geometry.boundingBox, im = new THREE.Matrix4(), arr = [];
        for (let k = 0; k < mesh.count; k++) {
          mesh.getMatrixAt(k, im);
          for (let c = 0; c < 8; c++) arr.push(new THREE.Vector3(c & 1 ? bb.max.x : bb.min.x, c & 2 ? bb.max.y : bb.min.y, c & 4 ? bb.max.z : bb.min.z).applyMatrix4(im));
        }
        src = new THREE.Float32BufferAttribute(arr.flatMap((v) => [v.x, v.y, v.z]), 3);
      }
      const pos = src;
      const stride = Math.max(1, Math.floor(pos.count / 500));
      for (let i = 0; i < pos.count; i += stride) {
        _w.fromBufferAttribute(pos, i).applyMatrix4(toRoot);
        total++;
        let inside = false;
        for (const s of spheres) if (_w.distanceToSquared(s.c) <= s.r * s.r * 1.1) { inside = true; break; }
        if (!inside) pts.push(_w.clone().applyMatrix4(rootToBone));   // bone-local
      }
    }
    if (pts.length < 6 || pts.length < total * 0.12) continue;
    const box = new THREE.Box3().setFromPoints(pts);
    const size = box.getSize(new THREE.Vector3()).multiplyScalar(bs);
    list.push({ bone, pts, box, size, boneToRoot, bs, ext: size.x + size.y + size.z });
  }
  list.sort((a, b) => b.ext - a.ext);
  const added = [];
  const maxAdd = Math.round(16 + scale * 5);
  for (const g of list) {
    if (added.length >= maxAdd) break;
    const { size, box, pts, bs } = g;
    const dims = [size.x, size.y, size.z].sort((a, b) => b - a);
    if (dims[0] < rMin * 2.2) continue;               // tiny greeble
    if (dims[1] < rMin * 0.9) continue;               // antennas, cables, thin wires
    const r = THREE.MathUtils.clamp(dims[1] * 0.6, rMin, rMax);
    const axis = size.x >= size.y && size.x >= size.z ? 'x' : size.y >= size.z ? 'y' : 'z';
    const lo = box.min[axis], hi = box.max[axis];
    const rl = r / bs, len = hi - lo;
    const n = Math.max(1, Math.ceil((len - rl * 0.6) / (rl * 1.5)));
    for (let k = 0; k < n && added.length < maxAdd; k++) {
      const at = n === 1 ? (lo + hi) / 2 : lo + rl * 0.8 + (len - rl * 1.6) * (k / (n - 1));
      const slab = pts.filter((p) => Math.abs(p[axis] - at) <= rl * 0.8);
      if (slab.length < 3) continue;
      const c = new THREE.Box3().setFromPoints(slab).getCenter(new THREE.Vector3());
      c[axis] = at;
      const cRoot = c.clone().applyMatrix4(g.boneToRoot);
      // keep limb spheres from swallowing the head / weak spots (would block headshots)
      let rr = r;
      for (const s of spheres) if (SPECIAL.has(s.part)) rr = Math.min(rr, cRoot.distanceTo(s.c) - s.r * 0.75);
      if (rr < rMin * 0.6) continue;
      // never put a limb sphere at the shield (it would let shots bypass the plate)
      if (spheres.some((sp) => sp.part === 'shield' && cRoot.distanceTo(sp.c) < sp.r + rr * 0.6)) continue;
      added.push({ nodeIndex: nodes.indexOf(g.bone), offset: c, radius: rr });
      spheres.push({ c: cRoot, r: rr, part: 'limb' });
    }
  }
  return { nodeCount: nodes.length, added };
}

export function fitLimbHitboxes(typeId, rig) {
  if (!rig?.root || !Array.isArray(rig.hitboxes)) return rig;
  try {
    let entry = CACHE.get(typeId);
    const all = []; rig.root.traverse((o) => all.push(o));
    if (!entry || entry.nodeCount !== all.length) { entry = compute(rig); CACHE.set(typeId, entry); }
    for (const a of entry.added) {
      const node = all[a.nodeIndex];
      if (node) rig.hitboxes.push({ node, offset: a.offset.clone(), radius: a.radius, part: 'limb' });
    }
  } catch (e) { console.warn('[robots] hitbox fit failed for', typeId, e); }
  return rig;
}
