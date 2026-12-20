// Robot spawn area (lane start) and the defenders' base (behind the last chokepoint).
import * as THREE from 'three';
import { T, box, cyl, merge, extrude, tor, lathe } from './propLib.js';
import { extSample } from './terrain.js';

const S = () => ({ pos: new THREE.Vector3(), dir: new THREE.Vector3(), right: new THREE.Vector3(), width: 0 });
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _UP = new THREE.Vector3(0, 1, 0);
const ONE = new THREE.Vector3(1, 1, 1);

/** Place a local-space geometry at lane coordinates (d, lat, y) facing yawOff relative to lane dir. */
export function atLane(W, geo, mat, d, lat, y = 0, yawOff = 0, opts) {
  const s = extSample(W.lane, d, S());
  const yaw = Math.atan2(s.dir.x, s.dir.z) + yawOff;
  _q.setFromAxisAngle(_UP, yaw);
  _m.compose(s.pos.clone().addScaledVector(s.right, lat).setY(y), _q, ONE);
  W.B.add(geo, mat, _m, opts);
  return { s, yaw };
}

export function buildSpawnArea(W, { tint = 0xff3020 } = {}) {
  const { M, lane } = W;
  const s0 = extSample(lane, 0, S());
  const hw = s0.width / 2;
  // dark hostile bulkhead across the start cap
  const capD = -W.caps.start + 0.6;
  const frame = [];
  const span = hw * 2 + 2;
  frame.push(T(box(span, 2.4, 1.2, 0.2), 0, 12.5, 0));
  for (const sx of [-1, 1]) {
    frame.push(T(extrude([[-1.4, 0], [1.4, 0], [1.0, 12], [-1.0, 12]], 1.6, 0.12), sx * (hw - 0.2), 0, 0));
    frame.push(T(box(0.6, 10, 0.4, 0.1), sx * (hw - 1.6), 5.5, 0.7));
  }
  for (let i = -3; i <= 3; i++) frame.push(T(box(1.2, 1.2, 0.6, 0.15), i * (span / 7), 11.2, 0.4, 0, 0, Math.PI / 4));
  const back = box(span, 13, 0.5); T(back, 0, 6.5, -0.6);
  atLane(W, merge(frame), M('robotScrap'), capD + 0.8, 0);
  atLane(W, back, M('steelDark'), capD + 0.8, 0);
  // red light strips + "eye" emitters
  const strips = [];
  for (const sx of [-1, 1]) { strips.push(T(box(0.12, 9, 0.1), sx * (hw - 1.6), 5.5, 0.95)); strips.push(T(box(0.12, 9, 0.1), sx * (hw - 2.3), 5.5, 0.9)); }
  strips.push(T(box(span - 2, 0.16, 0.1), 0, 11.6, 1.2));
  for (let i = -3; i <= 3; i++) strips.push(T(cyl(0.22, 0.22, 0.1, 10), i * (span / 7), 11.2, 0.75, Math.PI / 2, 0, 0));
  atLane(W, merge(strips), M('glow:red'), capD + 0.8, 0);
  // hazard floor plate + chevrons
  const plate = box(hw * 2 - 1, 0.04, 6); T(plate, 0, 0.02, 0);
  atLane(W, plate, M('steelDark'), 2, 0);
  const chev = [];
  for (let i = 0; i < 4; i++) for (const sx of [-1, 1]) chev.push(T(box(2.2, 0.03, 0.45), sx * 1.0, 0.045, -2 + i * 1.3, 0, sx * 0.7, 0));
  atLane(W, merge(chev), M('glow:deadeye'), 2, 0);
  // pylons with red beacons (inside the lane against the walls)
  for (const sx of [-1, 1]) {
    const lat = sx * (hw - 1.3);
    const py = merge([T(box(1.2, 4.5, 1.2, 0.15), 0, 2.25, 0), T(box(1.5, 0.4, 1.5, 0.1), 0, 0.2, 0), T(cyl(0.12, 0.12, 2, 6), 0, 5.5, 0)]);
    const { s } = atLane(W, py, M('robotScrap'), 6, lat);
    atLane(W, T(box(1.25, 0.18, 1.25), 0, 3.6, 0), M('glow:red'), 6, lat);
    atLane(W, T(new THREE.SphereGeometry(0.22, 10, 8), 0, 6.6, 0), M('glow:red'), 6, lat);
    const p = s.pos.clone().addScaledVector(s.right, lat);
    W.C.circle(p.x, p.z, 0.95, 4.6); W.P.box(p.x, 2.25, p.z, 1.2, 4.5, 1.2);
    W.anchors.push({ pos: p.clone().setY(4), color: new THREE.Color(tint), intensity: 10, range: 18, pulse: true });
  }
  // the prop spawn gate (owned by PROPS), animated in update
  const f = W.propFactories?.spawn_gate;
  if (f) {
    try {
      const rig = f({ width: Math.min(s0.width - 2, 22) });
      const s = extSample(lane, 0.5, S());
      rig.root.position.copy(s.pos);
      rig.root.rotation.y = Math.atan2(s.dir.x, s.dir.z);
      rig.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      W.group.add(rig.root);
      W.animated.push((dt, t) => rig.update?.(dt, { time: t, active: true }));
      W.spawnRig = rig;
    } catch (e) { console.warn('[world] spawn_gate failed', e); }
  }
}

export function buildBaseArea(W, { accent = 0x4dd17a } = {}) {
  const { M, lane } = W;
  const cpLast = W.chokepoints[W.chokepoints.length - 1];
  const L = lane.length;
  const d0 = cpLast.dist + 18;
  // landing pad
  const padD = Math.min(L - 10, cpLast.dist + 26);
  if (padD > cpLast.dist + 16) {
    const pad = cyl(6, 6.2, 0.06, 40); T(pad, 0, 0.03, 0);
    atLane(W, pad, M('concreteLight'), padD, 0);
    const ring = merge([T(tor(5.2, 0.09, 4, 48), 0, 0.07, 0, Math.PI / 2, 0, 0), T(box(0.4, 0.02, 4), 0, 0.07, 0), T(box(3, 0.02, 0.4), 0, 0.07, -1.8), T(box(3, 0.02, 0.4), 0, 0.07, 1.8)]);
    atLane(W, ring, M('glow:padring'), padD, 0);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; atLane(W, T(cyl(0.12, 0.15, 0.08, 8), Math.cos(a) * 6.1, 0.07, Math.sin(a) * 6.1), M('glow:padblue'), padD, 0); }
  }
  // bunkers against both walls
  for (const sx of [-1, 1]) {
    const d = Math.min(L - 6, d0 + 6 + (sx > 0 ? 4 : 0));
    const s = extSample(lane, d, S());
    const hw = s.width / 2;
    const lat = sx * (hw - 2.6);
    const yawOff = sx > 0 ? Math.PI / 2 : -Math.PI / 2; // door faces the lane centre
    const body = merge([T(box(7, 3.4, 4.6, 0.5), 0, 1.7, 0), T(box(7.6, 0.5, 5.2, 0.15), 0, 3.5, 0), T(box(2, 2.4, 0.6, 0.1), 1.2, 1.2, 2.4)]);
    atLane(W, body, M('baseHull'), d, lat, 0, yawOff);
    const trim = merge([T(box(1.5, 0.12, 0.05), 1.2, 2.55, 2.71), T(box(4.2, 0.18, 0.05), -1.6, 2.4, 2.31), T(box(0.1, 0.1, 4.4), 3.56, 2.9, 0)]);
    atLane(W, trim, M(accent === 0x58c8ff ? 'glow:blue' : 'glow:friendly'), d, lat, 0, yawOff);
    const door = box(1.4, 2.1, 0.06); T(door, 1.2, 1.05, 2.72); atLane(W, door, M('steelDark'), d, lat, 0, yawOff);
    const slit = box(3.6, 0.35, 0.05); T(slit, -1.6, 2.0, 2.31); atLane(W, slit, M('glass'), d, lat, 0, yawOff);
    const mast = merge([T(cyl(0.06, 0.08, 5, 6), -2.6, 6, -1.4), T(cyl(0.5, 0.5, 0.06, 12), -2.6, 4.6, -1.4)]);
    atLane(W, mast, M('steel'), d, lat, 0, yawOff);
    atLane(W, T(new THREE.SphereGeometry(0.12, 8, 6), -2.6, 8.6, -1.4), M('glow:blue'), d, lat, 0, yawOff);
    const sand = [];
    for (let i = 0; i < 6; i++) sand.push(T(box(0.9, 0.42, 0.5, 0.18), -3.2 + i * 0.95, 0.21, 3.4), T(box(0.9, 0.42, 0.5, 0.18), -2.75 + i * 0.95, 0.6, 3.4));
    atLane(W, merge(sand), M('sandbag'), d, lat, 0, yawOff);
    const p = s.pos.clone().addScaledVector(s.right, lat);
    W.C.box(p.x, p.z, 2.4, 3.6, Math.atan2(s.dir.x, s.dir.z), 3.8);
    W.P.box(p.x, 1.8, p.z, 4.8, 3.6, 7.2, Math.atan2(s.dir.x, s.dir.z));
    W.anchors.push({ pos: p.clone().addScaledVector(s.right, -sx * 3.5).setY(3), color: new THREE.Color(accent), intensity: 4, range: 12 });
  }
  // floodlight towers
  for (const sx of [-1, 1]) {
    const d = Math.min(L - 3, d0 + 18);
    const s = extSample(lane, d, S());
    const lat = sx * (s.width / 2 - 1.2);
    const tw = merge([T(cyl(0.12, 0.18, 9, 8), 0, 4.5, 0), T(box(2.2, 0.15, 0.2), 0, 9, 0), T(box(1.2, 0.8, 0.5, 0.1), -0.6, 9.4, 0.2), T(box(1.2, 0.8, 0.5, 0.1), 0.6, 9.4, 0.2)]);
    atLane(W, tw, M('steelDark'), d, lat, 0, Math.PI);
    atLane(W, merge([T(box(1, 0.6, 0.05), -0.6, 9.4, 0.47), T(box(1, 0.6, 0.05), 0.6, 9.4, 0.47)]), M('glow:white'), d, lat, 0, Math.PI);
    const p = s.pos.clone().addScaledVector(s.right, lat);
    W.C.circle(p.x, p.z, 0.3, 9);
    W.anchors.push({ pos: p.clone().addScaledVector(s.dir, -2).setY(8), color: new THREE.Color(0xe8f0ff), intensity: 14, range: 26 });
  }
  // HQ blast door at the end cap
  const endD = L + W.caps.end - 0.7;
  const se = extSample(lane, endD, S());
  const hw = se.width / 2;
  const fr = merge([
    T(box(hw * 2 + 1, 2, 1.4, 0.2), 0, 9.5, 0),
    T(extrude([[-1.2, 0], [1.2, 0], [0.9, 10.5], [-0.9, 10.5]], 1.6, 0.1), -hw + 0.6, 0, 0),
    T(extrude([[-1.2, 0], [1.2, 0], [0.9, 10.5], [-0.9, 10.5]], 1.6, 0.1), hw - 0.6, 0, 0),
  ]);
  atLane(W, fr, M('baseHull'), endD, 0, 0, Math.PI);
  const door = merge([T(box(hw * 2 - 2.6, 8.3, 0.4), 0, 4.15, 0.4)]);
  atLane(W, door, M('steelDark'), endD, 0, 0, Math.PI);
  const seam = merge([T(box(0.08, 8.3, 0.05), 0, 4.15, 0.62), T(box(hw * 2 - 3, 0.12, 0.05), 0, 8.0, 0.63), T(box(hw * 2 - 3, 0.12, 0.05), 0, 0.4, 0.63)]);
  atLane(W, seam, M(accent === 0x58c8ff ? 'glow:blue' : 'glow:friendly'), endD, 0, 0, Math.PI);
  const hz = []; for (let i = 0; i < 8; i++) hz.push(T(box(1.4, 0.6, 0.05), -hw + 2.2 + i * ((hw * 2 - 4.4) / 7), 9.5, 0.72));
  atLane(W, merge(hz), M('hazard'), endD, 0, 0, Math.PI);
  W.anchors.push({ pos: se.pos.clone().addScaledVector(se.dir, -4).setY(6), color: new THREE.Color(accent), intensity: 10, range: 20 });
}

export { lathe };
