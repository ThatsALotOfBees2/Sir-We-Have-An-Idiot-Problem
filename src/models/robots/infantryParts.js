// Reusable detail parts for the infantry robots (pistons, cables, bolts, optics, vents, claws, plates).
// All functions record into a bakeParts `add(bone, geo, opts)` callback.
import * as THREE from 'three';
import { G, F, TAU } from './infantryKit.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _up = new THREE.Vector3(0, 1, 0);

/** Transform a Y-aligned, origin-centred geometry so it spans A→B. */
export function between(geo, A, B) {
  _a.set(...A); _b.set(...B);
  const d = _b.clone().sub(_a); const len = d.length();
  _q.setFromUnitVectors(_up, d.normalize());
  _m.compose(_a.clone().add(_b).multiplyScalar(0.5), _q, new THREE.Vector3(1, 1, 1));
  geo.applyMatrix4(_m);
  return { geo, len };
}
const dist = (A, B) => Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);

/** Hydraulic piston: dark sleeve over first 55%, chrome rod for the rest, end eyes. */
export function piston(add, bone, A, B, r = 0.02, sleeve = F.dark()) {
  const L = dist(A, B);
  const M = [A[0] + (B[0] - A[0]) * 0.55, A[1] + (B[1] - A[1]) * 0.55, A[2] + (B[2] - A[2]) * 0.55];
  add(bone, between(G.cyl(r * 1.35, r * 1.35, L * 0.55, 10), A, M).geo, sleeve);
  add(bone, between(G.cyl(r * 0.7, r * 0.7, L * 0.5, 8), M, B).geo, F.chrome());
  add(bone, between(G.cyl(r * 1.6, r * 1.6, r * 0.6, 10), A, [A[0] + (B[0] - A[0]) * 0.02, A[1] + (B[1] - A[1]) * 0.02, A[2] + (B[2] - A[2]) * 0.02]).geo, F.metal(0x707478));
}
/** Rubber cable / hose along points. */
export function cable(add, bone, pts, r = 0.012, fin = F.rubber(), seg = 18) { add(bone, G.tube(pts, r, seg, 6), fin); }
/** Ribbed hose: tube + rings. */
export function hose(add, bone, pts, r = 0.02, fin = F.rubber(0x1d1f22), rings = 8) {
  add(bone, G.tube(pts, r, 24, 8), fin);
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  for (let i = 1; i < rings; i++) {
    const p = curve.getPoint(i / rings), t = curve.getTangent(i / rings);
    const g = G.cyl(r * 1.35, r * 1.35, r * 0.6, 10);
    g.applyMatrix4(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(_up, t), new THREE.Vector3(1, 1, 1)));
    add(bone, g, F.metal(0x55595e, 0.5));
  }
}
/** Bolt heads (hex) at points, facing axis ('x'|'y'|'z' or '-x' etc). */
export function bolts(add, bone, pts, r = 0.008, axis = 'z', fin = F.metal(0x8a8e94, 0.4)) {
  const rot = { x: [0, 0, Math.PI / 2], '-x': [0, 0, -Math.PI / 2], y: [0, 0, 0], '-y': [Math.PI, 0, 0], z: [Math.PI / 2, 0, 0], '-z': [-Math.PI / 2, 0, 0] }[axis];
  for (const p of pts) add(bone, G.cyl(r, r, r * 0.8, 6), { ...fin, p, rot });
}
/** Optic: housing ring + glowing lens, facing +Z (rotated by rot). */
export function optic(add, bone, p, r, hex, intensity = 5, rot = [0, 0, 0], ch = 0, housing = F.dark(0x1a1c1f)) {
  const g1 = G.cyl(r * 1.35, r * 1.5, r * 0.9, 16); g1.rotateX(Math.PI / 2); g1.translate(0, 0, -r * 0.2);
  add(bone, g1, { ...housing, p, rot });
  const g2 = G.sphere(r, 14, 8, 0, TAU, 0, Math.PI / 2); g2.rotateX(Math.PI / 2); g2.scale(1, 1, 0.45); g2.translate(0, 0, r * 0.2);
  add(bone, g2, { ...F.lens(hex, intensity, ch), p, rot });
}
/** Vent grille: frame + slats with glowing back plate, facing +Z (rotate via rot). */
export function vent(add, bone, p, w, h, hex, intensity = 2.5, rot = [0, 0, 0], n = 5, ch = 0, frame = F.dark(0x202226)) {
  const grp = [];
  const back = G.box(w * 0.92, h * 0.92, 0.01, 0.002); back.translate(0, 0, -0.004); grp.push([back, F.glow(hex, intensity, ch)]);
  const fr = G.box(w, h, 0.02, 0.004); grp.push([fr, frame]);
  for (let i = 0; i < n; i++) { const s = G.box(w * 0.9, h / n * 0.35, 0.018, 0.002); s.rotateX(-0.5); s.translate(0, -h / 2 + (i + 0.5) * h / n, 0.012); grp.push([s, F.dark(0x2a2c30)]); }
  // carve the frame: replace solid frame by 4 bars so the glow shows through
  grp.splice(1, 1);
  const t = Math.min(w, h) * 0.1;
  for (const [gw, gh, x, y] of [[w, t, 0, h / 2 - t / 2], [w, t, 0, -h / 2 + t / 2], [t, h, w / 2 - t / 2, 0], [t, h, -w / 2 + t / 2, 0]]) { const b = G.box(gw, gh, 0.024, 0.003); b.translate(x, y, 0.004); grp.push([b, frame]); }
  for (const [g, fin] of grp) add(bone, g, { ...fin, p, rot });
}
/** Hooked claw blade in the YZ plane pointing -Y, curving toward +Z. */
export function clawGeo(len = 0.18, w = 0.035, thick = 0.016) {
  const pts = [[0, 0], [w, 0], [w * 1.05, -len * 0.45], [w * 0.75, -len * 0.8], [w * 0.15, -len * 1.02], [-w * 0.35, -len * 0.92], [w * 0.05, -len * 0.7], [0, -len * 0.4]];
  const g = G.extrude(pts.map(([z, y]) => [z, y]), thick, 0.004, 4);
  g.rotateY(-Math.PI / 2);
  return g;
}
/** Plate with chamfered corners, in XY, thickness along Z. */
export function plateGeo(w, h, t, ch = 0.04, bevel = 0.008) {
  const x = w / 2, y = h / 2;
  return G.extrude([[-x + ch, -y], [x - ch, -y], [x, -y + ch], [x, y - ch], [x - ch, y], [-x + ch, y], [-x, y - ch], [-x, -y + ch]], t, bevel);
}
/** Trapezoid plate (wider top), in XY. */
export function trapGeo(wTop, wBot, h, t, bevel = 0.008) {
  return G.extrude([[-wBot / 2, -h / 2], [wBot / 2, -h / 2], [wTop / 2, h / 2], [-wTop / 2, h / 2]], t, bevel);
}
/** Decal quad facing +Z (slightly offset to avoid z-fighting). */
export function decal(add, bone, rect, w, h, p, rot = [0, 0, 0], mode = 'stretch', rep = 1) {
  add(bone, G.plane(w, h), { c: 0x808080, m: 0.3, r: 0.5, p, rot, decal: { rect, mode, rep, overlay: true } });
}
