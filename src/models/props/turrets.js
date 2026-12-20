// Deployable sentries: turret_mg / turret_mortar / turret_tesla.
// Rig: { root, yawNode, pitchNode, muzzles:[Object3D], update(dt, {aimYaw, aimPitch, firing, deployT 0..1, hp01, time}), fire(), destroy() }
// Tripod legs unfold from deployT, the head unfolds after; recoil springs; tesla coils crackle.
import * as THREE from 'three';
import {
  TAU, clamp, lerp, smooth, easeOut, easeOutBack, Parts, mat, glow, rbox, box, cyl, sphere, torus, lathe, plate, tube, prism,
  mesh, sharedGeo, group, fromTemplate, nodes, Particles, haloSprite,
} from './kit.js';
import { attachTierKit } from './towers/towerKit.js';

const LEG_LEN = { mg: 0.86, mortar: 0.66, tesla: 0.9 };
const SPLAY = 0.98;
const GREEN = 0x4dff8a;

function buildLeg(P, len) {
  // pointing -Y from the pivot
  P.add('olive', rbox(0.085, len * 0.58, 0.1, 0.02), { p: [0, -len * 0.29, 0] });
  P.add('gunmetal', rbox(0.11, 0.12, 0.12, 0.02), { p: [0, -0.02, 0] });
  P.add('steel', cyl(0.018, 0.018, len * 0.5, 8), { p: [0, -len * 0.42, -0.07] });
  P.add('dark', cyl(0.03, 0.03, len * 0.22, 8), { p: [0, -len * 0.2, -0.07] });
  P.add('gunmetal', rbox(0.065, len * 0.45, 0.075, 0.015), { p: [0, -len * 0.72, 0] });
  P.add('hazard', box(0.088, 0.06, 0.104), { p: [0, -len * 0.5, 0], uv: 0.2 });
}
function buildFoot(P) {
  P.add('gunmetal', cyl(0.1, 0.12, 0.04, 12), { p: [0, -0.02, 0] });
  P.add('rubber', cyl(0.12, 0.12, 0.025, 12), { p: [0, -0.045, 0] });
  P.add('steel', cyl(0.025, 0.004, 0.12, 6), { p: [0, -0.1, 0] });
}

function buildTurret(kind) {
  const root = new THREE.Group();
  const body = group('body', root);
  const len = LEG_LEN[kind];
  // tripod
  for (let i = 0; i < 3; i++) {
    const az = (i / 3) * TAU + Math.PI / 3;
    const piv = group('leg' + i, body); piv.rotation.order = 'YXZ'; piv.rotation.y = az;
    piv.position.set(Math.sin(az) * 0.12, 0, Math.cos(az) * 0.12);
    const LP = new Parts(0.8); buildLeg(LP, len); piv.add(LP.build(mat, { name: 'legM' }));
    const foot = group('foot' + i, piv, [0, -len, 0]);
    const FP = new Parts(0.8); buildFoot(FP); foot.add(FP.build(mat, { name: 'footM' }));
  }
  // hub
  const H = new Parts(0.8);
  H.add('gunmetal', lathe([[0, -0.12], [0.17, -0.12], [0.2, -0.06], [0.2, 0.06], [0.15, 0.1], [0.12, 0.3], [0, 0.3]], 16));
  H.add('olive', rbox(0.2, 0.26, 0.12, 0.02), { p: [0, 0.1, -0.2] });
  H.add('dark', rbox(0.12, 0.05, 0.13, 0.01), { p: [0, 0.25, -0.2] });
  H.add('rubber', tube([[0.05, 0.2, -0.2], [0.12, 0.28, -0.12], [0.08, 0.34, -0.02]], 0.015, 8, 5));
  let topY = 0.3;
  if (kind === 'tesla') {
    // insulated column of ceramic discs with copper bands
    const pts = [[0.1, 0.28]];
    for (let k = 0; k < 7; k++) { const y = 0.36 + k * 0.17; pts.push([0.07, y - 0.06], [0.16, y - 0.03], [0.16, y], [0.07, y + 0.04]); }
    pts.push([0.07, 1.62], [0, 1.62]);
    H.add('ceramic', lathe(pts, 20));
    H.add('copper', cyl(0.11, 0.11, 0.05, 16), { p: [0, 0.33, 0] });
    H.add('copper', cyl(0.11, 0.11, 0.05, 16), { p: [0, 1.6, 0] });
    for (let k = 0; k < 3; k++) {
      const a = k * TAU / 3;
      H.add('rubber', tube([[Math.sin(a) * 0.14, 0.12, Math.cos(a) * 0.14], [Math.sin(a) * 0.22, 0.7, Math.cos(a) * 0.22], [Math.sin(a) * 0.2, 1.35, Math.cos(a) * 0.2], [Math.sin(a) * 0.13, 1.58, Math.cos(a) * 0.13]], 0.014, 16, 5));
    }
    H.add('olive', rbox(0.3, 0.2, 0.2, 0.03), { p: [0, 0.05, 0.22] });
    H.add('hazard', box(0.31, 0.05, 0.21), { p: [0, 0.12, 0.22], uv: 0.25 });
    topY = 1.64;
  } else if (kind === 'mortar') {
    H.add('olive', rbox(0.26, 0.18, 0.2, 0.03), { p: [0, 0.08, 0.2] });
    for (let k = 0; k < 3; k++) { // ammo rack
      H.add('tan', cyl(0.045, 0.045, 0.26, 10), { p: [-0.18 + k * 0.1, 0.02, -0.28], r: [0.2, 0, 0] });
      H.add('olive', cyl(0.045, 0.01, 0.08, 10), { p: [-0.18 + k * 0.1, 0.18, -0.25], r: [0.2, 0, 0] });
    }
    H.add('gunmetal', rbox(0.38, 0.05, 0.14, 0.015), { p: [-0.08, -0.06, -0.28] });
  }
  body.add(H.build(mat, { name: 'hubM' }));
  const status = mesh(sharedGeo(sphere(0.022, 8, 6)), glow('turretGreen', GREEN, 4), { p: [0.09, 0.2, -0.27], shadows: false, name: 'status' });
  body.add(status);

  const yaw = group('yaw', body, [0, topY, 0]);
  const pitch = group('pitch', yaw);
  const muzzle = group('muzzle', pitch);
  const Y = new Parts(0.7), PP = new Parts(0.7), K = new Parts(0.7);
  if (kind === 'mg') {
    Y.add('gunmetal', cyl(0.2, 0.22, 0.08, 20), { p: [0, 0.04, 0] });
    for (const sx of [-1, 1]) Y.add('olive', prism([[-0.12, 0], [0.12, 0], [0.09, 0.3], [-0.06, 0.32]], 0.05, 0.012), { p: [sx * 0.22, 0.06, 0], r: [0, Math.PI / 2, 0] });
    Y.add('steel', cyl(0.035, 0.035, 0.52, 10), { p: [0, 0.3, 0], r: [0, 0, Math.PI / 2] });
    pitch.position.set(0, 0.3, 0);
    // receiver, cover, sensor
    PP.add('olive', rbox(0.3, 0.24, 0.56, 0.035), { p: [0, 0, -0.02] });
    PP.add('dark', rbox(0.26, 0.06, 0.4, 0.02), { p: [0, 0.14, -0.06] });
    PP.add('tan', plate(0.62, 0.46, 0.035, 0.1), { p: [0, 0.04, 0.3], r: [-0.18, 0, 0] });
    PP.add('hazard', box(0.5, 0.05, 0.04), { p: [0, 0.255, 0.27], r: [-0.18, 0, 0], uv: 0.25 });
    for (const sx of [-1, 1]) PP.add('tan', plate(0.16, 0.36, 0.03, 0.05), { p: [sx * 0.34, 0.02, 0.24], r: [-0.18, sx * 0.55, 0] });
    PP.add('gunmetal', rbox(0.14, 0.1, 0.16, 0.02), { p: [0.04, 0.22, -0.02] });
    PP.add('steel', cyl(0.006, 0.006, 0.3, 4), { p: [-0.1, 0.32, -0.18] });
    PP.add('olive', rbox(0.18, 0.22, 0.28, 0.03), { p: [-0.25, -0.04, -0.05] });
    PP.add('gunmetal', tube([[-0.2, 0.06, 0.02], [-0.12, 0.13, 0.06], [-0.05, 0.1, 0.1]], 0.03, 8, 6));
    // barrels (recoil group)
    for (const sx of [-1, 1]) {
      K.add('gunmetal', cyl(0.026, 0.026, 0.78, 10), { p: [sx * 0.065, 0, 0.62], r: [Math.PI / 2, 0, 0] });
      K.add('dark', cyl(0.047, 0.047, 0.36, 12, true), { p: [sx * 0.065, 0, 0.46], r: [Math.PI / 2, 0, 0] });
      for (let k = 0; k < 5; k++) K.add('steel', cyl(0.05, 0.05, 0.018, 12), { p: [sx * 0.065, 0, 0.3 + k * 0.08], r: [Math.PI / 2, 0, 0] });
      K.add('steel', cyl(0.04, 0.036, 0.1, 8), { p: [sx * 0.065, 0, 1.04], r: [Math.PI / 2, 0, 0] });
    }
    muzzle.position.set(0, 0, 1.1);
  } else if (kind === 'mortar') {
    Y.add('gunmetal', cyl(0.17, 0.2, 0.08, 20), { p: [0, 0.04, 0] });
    Y.add('olive', rbox(0.32, 0.12, 0.26, 0.03), { p: [0, 0.12, 0] });
    for (const sx of [-1, 1]) Y.add('olive', prism([[-0.1, 0], [0.1, 0], [0.06, 0.2], [-0.06, 0.2]], 0.04, 0.01), { p: [sx * 0.14, 0.14, 0], r: [0, Math.PI / 2, 0] });
    Y.add('steel', torus(0.2, 0.012, 6, 16, Math.PI * 0.6), { p: [0.17, 0.16, 0], r: [0, Math.PI / 2, 0] });
    Y.add('dark', rbox(0.12, 0.1, 0.14, 0.02), { p: [-0.2, 0.2, -0.04] });
    pitch.position.set(0, 0.28, 0);
    K.add('gunmetal', lathe([[0.0, -0.32], [0.11, -0.3], [0.12, -0.22], [0.1, -0.18], [0.095, 0.7], [0.115, 0.74], [0.115, 0.82], [0.09, 0.84], [0.085, 0.84], [0.085, -0.15]], 20), { r: [Math.PI / 2, 0, 0] });
    for (const z of [-0.05, 0.25, 0.5]) K.add('olive', cyl(0.11, 0.11, 0.045, 18), { p: [0, 0, z], r: [Math.PI / 2, 0, 0] });
    K.add('dark', rbox(0.06, 0.1, 0.14, 0.015), { p: [0.13, 0.04, 0.2] });
    K.add('steel', cyl(0.025, 0.025, 0.36, 8), { p: [0, -0.12, 0.12], r: [Math.PI / 2, 0, 0] });
    muzzle.position.set(0, 0, 0.86);
  } else {
    // tesla: big toroid + electrode, crown of prongs on the yaw node
    Y.add('copper', torus(0.3, 0.075, 12, 32), { p: [0, 0.12, 0], r: [Math.PI / 2, 0, 0] });
    Y.add('steel', cyl(0.12, 0.14, 0.12, 16), { p: [0, 0.06, 0] });
    for (let k = 0; k < 3; k++) {
      const a = k * TAU / 3;
      Y.add('ceramic', cyl(0.03, 0.04, 0.12, 10), { p: [Math.sin(a) * 0.3, 0.2, Math.cos(a) * 0.3] });
      Y.add('steel', cyl(0.008, 0.02, 0.26, 6), { p: [Math.sin(a) * 0.32, 0.36, Math.cos(a) * 0.32], r: [Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35] });
    }
    pitch.position.set(0, 0.34, 0);
    PP.add('steel', cyl(0.035, 0.05, 0.14, 12), { p: [0, -0.05, 0] });
    muzzle.position.set(0, 0.08, 0);
  }
  yaw.add(Y.build(mat, { name: 'yawM' }));
  if (PP.slots.size) pitch.add(PP.build(mat, { name: 'pitchM' }));
  const kick = group('kick', pitch);
  if (K.slots.size) kick.add(K.build(mat, { name: 'kickM' }));
  // optics / lights
  if (kind === 'mg') {
    pitch.add(mesh(sharedGeo(cyl(0.032, 0.032, 0.02, 12)), glow('turretGreen', GREEN, 4), { p: [0.04, 0.22, 0.065], r: [Math.PI / 2, 0, 0], shadows: false, name: 'eye' }));
    pitch.add(mesh(sharedGeo(box(0.1, 0.012, 0.01)), glow('turretGreen', GREEN, 4), { p: [-0.06, 0.02, 0.33], r: [-0.18, 0, 0], shadows: false, name: 'slit' }));
  } else if (kind === 'mortar') {
    yaw.add(mesh(sharedGeo(cyl(0.03, 0.03, 0.02, 12)), glow('turretGreen', GREEN, 4), { p: [-0.2, 0.2, 0.035], r: [Math.PI / 2, 0, 0], shadows: false, name: 'eye' }));
  } else {
    pitch.add(mesh(sharedGeo(sphere(0.12, 20, 14)), glow('teslaCore', 0x9fd8ff, 3.2), { p: [0, 0.08, 0], shadows: false, name: 'eye' }));
    yaw.add(mesh(sharedGeo(torus(0.3, 0.03, 6, 32)), glow('teslaRing', 0x5fb0ff, 2.4), { p: [0, 0.12, 0], r: [Math.PI / 2, 0, 0], s: [1, 1, 1], shadows: false, name: 'ringGlow' }));
  }
  return root;
}

const _hpColor = new THREE.Color();

function turret(kind) {
  const root = fromTemplate('turret_' + kind, () => buildTurret(kind));
  const N = nodes(root);
  const len = LEG_LEN[kind];
  const legs = [0, 1, 2].map((i) => N['leg' + i]);
  const feet = [0, 1, 2].map((i) => N['foot' + i]);
  const yawNode = N.yaw, pitchNode = N.pitch, kickNode = N.kick, body = N.body;
  const muzzles = [N.muzzle];
  const status = N.status, eye = N.eye;
  const greenMat = glow('turretGreen', GREEN, 4), redMat = glow('turretRed', 0xff3a2a, 4), offMat = mat('dark');
  const sparks = new Particles('spark', 24), smoke = new Particles('smoke', 18);
  root.add(sparks.points, smoke.points);

  // tesla crackle arcs
  let arcs = null, arcPos = null, halo = null;
  if (kind === 'tesla') {
    const SEG = 7, NA = 5;
    arcPos = new Float32Array(NA * SEG * 2 * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arcPos, 3).setUsage(THREE.DynamicDrawUsage));
    arcs = new THREE.LineSegments(g, glowLineMat());
    arcs.frustumCulled = false;
    arcs.userData.n = NA; arcs.userData.seg = SEG;
    yawNode.add(arcs);
    halo = haloSprite('teslaHalo', 0x6fb8ff, 0.55, 0.8);
    halo.position.set(0, 0.42, 0);
    yawNode.add(halo);
  }

  let kick = 0, kickV = 0, t = 0, dead = false, deadT = 0, arcT = 0, side = 1, hp = 1, lastDeploy = -1, fireFlash = 0;
  const a0 = 0.06; // folded leg angle

  function crackle(intensity) {
    const n = arcs.userData.n, seg = arcs.userData.seg;
    let o = 0;
    for (let a = 0; a < n; a++) {
      const on = Math.random() < intensity;
      // from electrode (pitch origin ~ y 0.42 in yaw space) to a random point on the toroid / prong tip
      const ang = Math.random() * TAU;
      const toPr = a < 3 && Math.random() < 0.5;
      const ex = toPr ? Math.sin(a * TAU / 3) * 0.37 : Math.cos(ang) * 0.3, ey = toPr ? 0.5 : 0.12, ez = toPr ? Math.cos(a * TAU / 3) * 0.37 : Math.sin(ang) * 0.3;
      let px = 0, py = 0.42, pz = 0;
      for (let s = 1; s <= seg; s++) {
        const k = s / seg;
        const j = s === seg ? 0 : 0.07;
        const nx = lerp(0, ex, k) + (Math.random() - 0.5) * j, ny = lerp(0.42, ey, k) + (Math.random() - 0.5) * j, nz = lerp(0, ez, k) + (Math.random() - 0.5) * j;
        if (on) { arcPos[o++] = px; arcPos[o++] = py; arcPos[o++] = pz; arcPos[o++] = nx; arcPos[o++] = ny; arcPos[o++] = nz; }
        else { for (let q = 0; q < 6; q++) arcPos[o++] = 0; }
        px = nx; py = ny; pz = nz;
      }
    }
    arcs.geometry.attributes.position.needsUpdate = true;
  }

  const rig = {
    root, yawNode, pitchNode, muzzles,
    update(dt, s = {}) {
      t += dt;
      const time = s.time ?? t;
      tiers.update(dt, time);
      hp = clamp(s.hp01 ?? 1, 0, 1);
      const d = clamp(s.deployT ?? 1, 0, 1);
      // --- deploy: drop + legs splay, then head unfolds
      if (!dead) {
        if (d !== lastDeploy) {
          lastDeploy = d;
          const kl = smooth(d / 0.5) + 0.07 * Math.sin(clamp((d - 0.38) / 0.3, 0, 1) * Math.PI);
          const a = lerp(a0, SPLAY, kl);
          for (let i = 0; i < 3; i++) { legs[i].rotation.x = -a; feet[i].rotation.x = a; }
          const drop = d < 0.12 ? (1 - d / 0.12) ** 2 * 0.7 : 0;
          body.position.y = len * Math.cos(Math.min(a, 1.25)) + 0.06 + drop;
          const kh = smooth((d - 0.4) / 0.45);
          body.scale.setScalar(1);
          yawNode.scale.setScalar(lerp(0.75, 1, easeOutBack(kh)));
        }
        const kh = smooth((d - 0.4) / 0.45);
        // aim with a little servo lag
        const targetYaw = s.aimYaw || 0;
        let dy = targetYaw - yawNode.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        yawNode.rotation.y += dy * Math.min(1, dt * 18);
        let p = s.aimPitch || 0;
        if (kind === 'mortar') p = clamp(p, 0.45, 1.3);
        if (kind === 'tesla') p = 0;
        const stowed = kind === 'mortar' ? -0.2 : kind === 'tesla' ? 0 : -0.9;
        pitchNode.rotation.x = -lerp(stowed, p, kh) + kick * (kind === 'mortar' ? -0.05 : 0.06);
        // recoil spring
        kickV += (-kick * 260 - kickV * 22) * dt; kick += kickV * dt;
        if (kind === 'mortar') { kickNode.position.z = -Math.max(0, kick) * 0.18; yawNode.position.y = (kind === 'tesla' ? 1.64 : 0.3) - Math.max(0, kick) * 0.04; }
        else if (kind === 'mg') { kickNode.position.z = -Math.max(0, kick) * 0.07; kickNode.position.x = side * Math.max(0, kick) * 0.004; }
        // lights
        const warn = hp < 0.35;
        status.material = d < 0.85 ? offMat : warn ? (Math.sin(time * 10) > 0 ? redMat : offMat) : (s.firing ? greenMat : (Math.sin(time * 3) > -0.6 ? greenMat : offMat));
        if (eye && kind !== 'tesla') eye.material = d < 0.85 ? offMat : greenMat;
        if (N.slit) N.slit.material = eye.material;
      } else {
        deadT += dt;
        const k = easeOut(deadT / 0.5);
        for (let i = 0; i < 3; i++) { legs[i].rotation.x = -lerp(SPLAY, 1.45 + i * 0.05, k); feet[i].rotation.x = lerp(SPLAY, 1.4, k); }
        body.position.y = lerp(len * Math.cos(SPLAY) + 0.06, 0.12, k);
        body.rotation.set(0.35 * k, 0, -0.25 * k);
        pitchNode.rotation.x = lerp(pitchNode.rotation.x, 0.7, Math.min(1, dt * 6));
        status.material = offMat; if (eye) eye.material = offMat; if (N.slit) N.slit.material = offMat;
      }
      // tesla crackle
      if (arcs) {
        fireFlash = Math.max(0, fireFlash - dt * 5);
        arcT -= dt;
        const charged = !dead && d > 0.85;
        if (arcT <= 0) { arcT = 0.045 + Math.random() * 0.04; crackle(charged ? (s.firing ? 0.75 : 0.28) + fireFlash : (dead ? 0.05 : 0)); }
        arcs.visible = charged || dead;
        halo.visible = charged;
        halo.scale.setScalar(0.7 + fireFlash * 1.4 + Math.random() * 0.12);
        N.ringGlow.visible = charged;
        eye.material = charged ? glow('teslaCore', 0x9fd8ff, 3.2) : offMat;
      }
      // damage fx
      const dmg = dead ? 1 : 1 - hp;
      if (dmg > 0.55 && Math.random() < dt * (dead ? 6 : 3 * dmg)) sparks.burst((Math.random() - 0.5) * 0.3, body.position.y + 0.3, (Math.random() - 0.5) * 0.3, 5, 2.5);
      if (dmg > 0.7 && Math.random() < dt * 8) smoke.emit((Math.random() - 0.5) * 0.2, body.position.y + 0.35, (Math.random() - 0.5) * 0.2, 0, 0.6, 0, 2, 0.4, 0.14, 0.13, 0.12);
      sparks.update(dt); smoke.update(dt);
    },
    fire() {
      kick = 1; kickV = 0; side = -side;
      if (kind === 'tesla') { fireFlash = 1; arcT = 0; }
    },
    destroy() {
      if (dead) return;
      dead = true; deadT = 0;
      tiers.kill();
      sparks.burst(0, body.position.y + 0.4, 0, 14, 4);
    },
    setTier(n, animate = true) { tiers.setTier(n, animate); },
    get tier() { return tiers.tier; },
    dispose() { sparks.dispose(); smoke.dispose(); arcs?.geometry.dispose(); tiers.dispose(); },
  };
  // Mk I..V upgrades: generic tier kit around the tripod + per-sentry extras
  const tiers = attachTierKit(rig, 'turret_' + kind, { radius: 0.62, style: 'tripod', topY: len * Math.cos(SPLAY) + 0.06, extra: TIER_EXTRAS[kind] });
  return rig;
}

// tier-gated parts parented to the sentry's own nodes (at('kick') = recoiling barrel group, etc.)
const TIER_EXTRAS = {
  mg(T, at) {
    // Mk II: armour cheeks on the receiver; Mk III: second barrel pair (quad); Mk V: plasma coils + muzzle rings
    T.parts(at('pitch'), (P) => {
      for (const sx of [-1, 1]) P.add('plate', plate(0.12, 0.3, 0.04, 0.04), { p: [sx * 0.19, 0.02, -0.02], r: [0, sx * 0.12, 0] });
      P.add('plate', rbox(0.3, 0.04, 0.42, 0.015), { p: [0, 0.175, -0.06] });
    }, { minTier: 2 });
    T.parts(at('pitch'), (P) => { P.add('accentPaint', box(0.26, 0.015, 0.05), { p: [0, 0.2, 0.08] }); }, { minTier: 2 });
    T.parts(at('kick'), (P) => {
      for (const sx of [-1, 1]) {
        P.add('gunmetal', cyl(0.024, 0.024, 0.74, 10), { p: [sx * 0.065, 0.11, 0.6], r: [Math.PI / 2, 0, 0] });
        P.add('dark', cyl(0.044, 0.044, 0.3, 12, true), { p: [sx * 0.065, 0.11, 0.44], r: [Math.PI / 2, 0, 0] });
        P.add('steel', cyl(0.038, 0.034, 0.1, 8), { p: [sx * 0.065, 0.11, 1.0], r: [Math.PI / 2, 0, 0] });
      }
      P.add('gunmetal', rbox(0.2, 0.08, 0.12, 0.02), { p: [0, 0.07, 0.3] });
    }, { minTier: 3 });
    T.parts(at('kick'), (P) => {
      for (const sx of [-1, 1]) for (const y of [0, 0.11]) P.add('accent', torus(0.05, 0.01, 4, 14), { p: [sx * 0.065, y, 0.98], r: [0, 0, 0] });
    }, { minTier: 4 });
    T.parts(at('kick'), (P) => {
      P.add('plate', rbox(0.3, 0.24, 0.36, 0.04), { p: [0, 0.055, 0.5] });
      for (const sx of [-1, 1]) P.add('core', box(0.012, 0.16, 0.3), { p: [sx * 0.152, 0.055, 0.5] });
      P.add('core', box(0.2, 0.012, 0.3), { p: [0, 0.177, 0.5] });
    }, { minTier: 5 });
  },
  mortar(T, at) {
    T.parts(at('yaw'), (P) => { for (const sx of [-1, 1]) P.add('plate', plate(0.06, 0.2, 0.22, 0.04), { p: [sx * 0.19, 0.16, 0], r: [0, 0, 0] }); }, { minTier: 2 });
    T.parts(at('kick'), (P) => {
      P.add('gunmetal', lathe([[0.0, -0.28], [0.09, -0.26], [0.085, 0.6], [0.1, 0.64], [0.1, 0.7], [0.075, 0.7], [0.075, -0.12]], 16), { p: [0.21, 0, 0], r: [Math.PI / 2, 0, 0] });
      P.add('olive', cyl(0.095, 0.095, 0.04, 14), { p: [0.21, 0, 0.2], r: [Math.PI / 2, 0, 0] });
      P.add('gunmetal', rbox(0.14, 0.06, 0.14, 0.02), { p: [0.1, 0, 0.0] });
    }, { minTier: 3 });
    T.parts(at('kick'), (P) => { P.add('accent', torus(0.1, 0.012, 4, 16), { p: [0.21, 0, 0.66] }); P.add('accent', torus(0.118, 0.012, 4, 16), { p: [0, 0, 0.8] }); }, { minTier: 4 });
    T.parts(at('kick'), (P) => {
      P.add('gunmetal', lathe([[0.0, -0.28], [0.09, -0.26], [0.085, 0.6], [0.1, 0.64], [0.1, 0.7], [0.075, 0.7], [0.075, -0.12]], 16), { p: [-0.21, 0, 0], r: [Math.PI / 2, 0, 0] });
      for (const x of [-0.21, 0, 0.21]) P.add('core', torus(x ? 0.095 : 0.115, 0.014, 4, 16), { p: [x, 0, 0.35] });
      P.add('plate', rbox(0.62, 0.05, 0.3, 0.02), { p: [0, -0.12, 0.05] });
    }, { minTier: 5 });
  },
  tesla(T, at) {
    T.parts(at('yaw'), (P) => { for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + Math.PI / 3; P.add('plate', plate(0.12, 0.16, 0.03, 0.04), { p: [Math.sin(a) * 0.36, 0.05, Math.cos(a) * 0.36], r: [0, a, 0] }); } }, { minTier: 2 });
    T.parts(at('yaw'), (P) => { P.add('copper', torus(0.22, 0.05, 10, 28), { p: [0, 0.6, 0], r: [Math.PI / 2, 0, 0] }); P.add('steel', cyl(0.05, 0.05, 0.3, 10), { p: [0, 0.48, 0] }); }, { minTier: 3 });
    T.parts(at('yaw'), (P) => { P.add('accent', torus(0.22, 0.016, 4, 28), { p: [0, 0.6, 0], r: [Math.PI / 2, 0, 0] }); }, { minTier: 4 });
    T.parts(at('yaw'), (P) => {
      P.add('core', sphere(0.09, 14, 10), { p: [0, 0.86, 0] });
      for (let k = 0; k < 6; k++) { const a = k * TAU / 6; P.add('steel', cyl(0.006, 0.02, 0.32, 6), { p: [Math.sin(a) * 0.2, 0.74, Math.cos(a) * 0.2], r: [Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5] }); }
      P.add('core', torus(0.3, 0.012, 4, 32), { p: [0, 0.75, 0], r: [Math.PI / 2, 0, 0] });
    }, { minTier: 5 });
  },
};


let LINE_MAT = null;
function glowLineMat() {
  if (LINE_MAT) return LINE_MAT;
  LINE_MAT = new THREE.LineBasicMaterial({ color: new THREE.Color(0.55, 0.8, 1).multiplyScalar(4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  LINE_MAT.userData.shared = true;
  return LINE_MAT;
}

export const turret_mg = () => turret('mg');
export const turret_mortar = () => turret('mortar');
export const turret_tesla = () => turret('tesla');
