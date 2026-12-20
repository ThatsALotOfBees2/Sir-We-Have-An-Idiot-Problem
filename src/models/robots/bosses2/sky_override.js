// "Override" (tier-2 boss): floating hacking monolith, ~6.5 m tall. A hexagonal obelisk of black glass split around a
// heart chamber (weak part 'core' = the glowing heart, muzzles[0] — arcs start there), etched with cyan circuitry,
// wrapped in three segmented firewall rings at different tilts (spinning, precessing), with six dangling cable
// tentacles that end in glowing jacks (extra muzzles). Tentacles are two InstancedMeshes (cable segments + tips),
// posed procedurally every frame (no allocations).
// Body spans y -0.95 .. 5.55 around local y = 0 (hoverHeight 6 keeps the lowest tentacle tip ~3 m above the lane).
// Phase 0: rings tight around the heart (faint). setPhase(1): two segments per ring break off and fall, rings open
// wide exposing the heart. setPhase(2): obelisk cracks with bright cyan light. Moves: hack (tentacles extend out and
// pulse), nova (rings contract onto the core, then flash outward), barrage / field (rings spin fast), intro (rings
// assemble + boot), stagger.
import * as THREE from 'three';
import { G, Parts, bone, hb, clamp, lerp, smooth, damp, noise1, rng, TAU } from '../heavyKit.js';
import { makeFlash } from '../expansion/bosses_common.js';
import { SkyRig, moveStage } from './sky_common.js';

const C = { glass: 0x0d1014, frame: 0x1c2026, frameLt: 0x2e343c, ring: 0x1e232a, ringLt: 0x2c333c, bare: 0x6a737d, cable: 0x0e1012, black: 0x08090a };
const HY = 2.15; // heart height
const RINGS = [
  { open: 1.95, tight: 1.0, w: 0.2, h: 0.3, tilt: [0.35, 0, 0.0], spin: 0.55, brk: [2, 7] },
  { open: 2.3, tight: 1.22, w: 0.18, h: 0.22, tilt: [-0.25, 0, 0.95], spin: -0.75, brk: [1, 5] },
  { open: 2.62, tight: 1.45, w: 0.22, h: 0.34, tilt: [1.15, 0, -0.35], spin: 0.95, brk: [3, 8] },
];
const NSEG = 10, NT = 6, NJ = 5, SEGL = 0.5;
const LOW = [[0, -0.95], [0.3, -0.45], [0.6, 0.4], [0.72, 1.2], [0.56, 1.42], [0, 1.42]];
const UPP = [[0, 2.88], [0.56, 2.88], [0.74, 3.1], [0.64, 4.3], [0.3, 5.1], [0, 5.52]];
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _d = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3();

/** Annular sector [a0, a1] (radians) of radius R, radial width w, extruded h, lying in the XZ plane (axis y). */
function sector(R, w, h, a0, a1, bevel = 0.025) {
  const pts = [], n = 8;
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * (i / n); pts.push([Math.cos(a) * (R + w / 2), Math.sin(a) * (R + w / 2)]); }
  for (let i = n; i >= 0; i--) { const a = a0 + (a1 - a0) * (i / n); pts.push([Math.cos(a) * (R - w / 2), Math.sin(a) * (R - w / 2)]); }
  return G.extrude(pts, h, bevel, 1).rotateX(Math.PI / 2);
}
/** Place geometry flat on face `i` of a 6-sided lathe between profile points (r1,y1)-(r2,y2) at fraction t. */
function onFace(g, i, r1, y1, r2, y2, t, u = 0, off = 0.012) {
  const phi = (i + 0.5) * (TAU / 6), k = Math.cos(Math.PI / 6);
  const a1 = r1 * k, a2 = r2 * k;
  const th = Math.atan2(a2 - a1, y2 - y1);
  g.rotateX(th);
  g.translate(u, y1 + (y2 - y1) * t, a1 + (a2 - a1) * t + off);
  return g.rotateY(phi);
}

function buildOverride() {
  const root = new THREE.Group();
  const core = bone('core', root, [0, 0, 0]);
  const R = rng(77);
  {
    const P = new Parts(0.6);
    P.add('glass', G.lathe(LOW, 6), { flat: true });
    P.add('glass', G.lathe(UPP, 6), { flat: true });
    // collars around the heart chamber, cage pillars, cage rings, crown spike
    P.add('metal', G.lathe([[0.5, 1.3], [0.8, 1.34], [0.84, 1.5], [0.6, 1.58], [0.5, 1.58]], 6), { flat: true, c: C.frameLt });
    P.add('metal', G.lathe([[0.5, 2.72], [0.6, 2.72], [0.84, 2.8], [0.8, 2.96], [0.5, 3.0]], 6), { flat: true, c: C.frameLt });
    for (const a of [Math.PI / 3, Math.PI, -Math.PI / 3]) {
      P.add('metal', G.box(0.16, 1.3, 0.26, 0.04), { p: [Math.sin(a) * 0.66, HY, Math.cos(a) * 0.66], r: [0, a, 0], c: C.frame });
      P.add('metal', G.box(0.06, 1.0, 0.06, 0.01), { p: [Math.sin(a) * 0.75, HY, Math.cos(a) * 0.75], r: [0, a, 0], c: C.bare });
    }
    P.add('metal', G.torus(0.6, 0.035, 6, 30), { p: [0, 1.62, 0], r: [Math.PI / 2, 0, 0], c: C.frame });
    P.add('metal', G.torus(0.6, 0.035, 6, 30), { p: [0, 2.68, 0], r: [Math.PI / 2, 0, 0], c: C.frame });
    P.add('metal', G.cyl(0.03, 0.05, 0.6, 6), { p: [0, 5.75, 0], c: C.bare });
    // facet edge frames (thin bars on the spire ridges) + hex bands
    for (let i = 0; i < 6; i++) {
      const phi = i * (TAU / 6);
      for (const [r1, y1, r2, y2] of [[0.6, 0.4, 0.72, 1.2], [0.74, 3.1, 0.64, 4.3]]) {
        const len = Math.hypot(r2 - r1, y2 - y1), th = Math.atan2(r2 - r1, y2 - y1);
        P.add('metal', G.box(0.05, len, 0.05, 0.01).rotateX(th).translate(0, (y1 + y2) / 2, (r1 + r2) / 2 + 0.01).rotateY(phi), { c: C.frame });
      }
    }
    P.add('metal', G.lathe([[0.75, 1.18], [0.78, 1.18], [0.78, 1.26], [0.74, 1.26]], 6), { flat: true, c: C.frame });
    P.add('metal', G.lathe([[0.7, 3.6], [0.73, 3.6], [0.72, 3.7], [0.69, 3.7]], 6), { flat: true, c: C.frame });
    // tentacle sockets
    for (let i = 0; i < NT; i++) { const a = (i + 0.5) * (TAU / NT); P.add('metal', G.cyl(0.13, 0.1, 0.22, 8), { p: [Math.sin(a) * 0.5, 0.05, Math.cos(a) * 0.5], r: [Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5], c: C.frameLt }); }
    P.build(core);
    // ---- cyan circuitry on every facet (g_blue, recoloured cyan per instance)
    const E = new Parts(1);
    for (let i = 0; i < 6; i++) {
      const segs = [[0.6, 0.4, 0.72, 1.2], [0.3, -0.45, 0.6, 0.4], [0.74, 3.1, 0.64, 4.3], [0.64, 4.3, 0.3, 5.1]];
      for (const [r1, y1, r2, y2] of segs) {
        const len = Math.hypot(r2 - r1, y2 - y1), wFace = Math.min(r1, r2) * 0.5;
        const nLines = 2 + Math.floor(R() * 2);
        for (let k = 0; k < nLines; k++) {
          const u = (R() - 0.5) * wFace * 1.4, t0 = R() * 0.3, t1 = 0.6 + R() * 0.4;
          E.add('g_blue', onFace(G.box(0.018, len * (t1 - t0), 0.01, 0.003), i, r1, y1, r2, y2, (t0 + t1) / 2, u), {});
          const tb = t0 + (t1 - t0) * R(), dir = R() < 0.5 ? -1 : 1, bl = 0.06 + R() * 0.12;
          E.add('g_blue', onFace(G.box(bl, 0.018, 0.01, 0.003), i, r1, y1, r2, y2, tb, u + dir * bl / 2), {});
          E.add('g_blue', onFace(G.box(0.045, 0.045, 0.012, 0.005), i, r1, y1, r2, y2, t1, u), {});
        }
      }
    }
    for (let i = 0; i < NT; i++) { const a = (i + 0.5) * (TAU / NT); E.add('g_blue', G.torus(0.1, 0.02, 4, 12), { p: [Math.sin(a) * 0.56, -0.04, Math.cos(a) * 0.56], r: [Math.PI / 2 + Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5] }); }
    E.add('g_blue', G.torus(0.42, 0.03, 4, 6), { p: [0, -0.35, 0], r: [Math.PI / 2, 0, 0] });
    E.add('g_blue', G.torus(0.8, 0.02, 4, 6), { p: [0, 1.42, 0], r: [Math.PI / 2, 0, Math.PI / 6] });
    E.add('g_blue', G.torus(0.8, 0.02, 4, 6), { p: [0, 2.88, 0], r: [Math.PI / 2, 0, Math.PI / 6] });
    // hostile red optics on the crown
    for (const i of [0, 2, 4]) E.add('g_red', onFace(G.box(0.22, 0.035, 0.01, 0.005), i, 0.64, 4.3, 0.3, 5.1, 0.3, 0, 0.02), {});
    E.add('g_red', G.sphere(0.05, 8, 6), { p: [0, 6.05, 0] });
    E.build(core);
  }
  // ---- heart
  const heart = bone('heart', core, [0, HY, 0]);
  { const P = new Parts(1); P.add('g_hot', new THREE.IcosahedronGeometry(0.42, 1), { flat: true }); P.build(heart); }
  // ---- phase-2 cracks (hidden until then)
  const cracks = bone('cracks', core, [0, 0, 0]);
  {
    const P = new Parts(1);
    const Rc = rng(5);
    for (let i = 0; i < 6; i++) for (const [r1, y1, r2, y2] of [[0.6, 0.4, 0.72, 1.2], [0.74, 3.1, 0.64, 4.3], [0.3, -0.45, 0.6, 0.4], [0.64, 4.3, 0.3, 5.1]]) {
      let t = 0.05 + Rc() * 0.2, u = (Rc() - 0.5) * 0.3;
      for (let k = 0; k < 4; k++) {
        const dt = 0.15 + Rc() * 0.15, du = (Rc() - 0.5) * 0.25, len = Math.hypot(du, dt * Math.hypot(r2 - r1, y2 - y1));
        const g = G.box(0.03, len, 0.012, 0.004).rotateZ(-Math.atan2(du, dt * Math.hypot(r2 - r1, y2 - y1)));
        P.add('g_green', onFace(g, i, r1, y1, r2, y2, t + dt / 2, u + du / 2, 0.016), {});
        t += dt; u += du; if (t > 0.95) break;
      }
    }
    P.build(cracks);
  }
  // ---- firewall rings: tilt -> spin -> intact segments (+glow) and two breakable segments each
  RINGS.forEach((rd, ri) => {
    const rt = bone('rt' + ri, core, [0, HY, 0]);
    rt.rotation.set(...rd.tilt);
    const rs = bone('rs' + ri, rt, [0, 0, 0]);
    const intact = bone('ri' + ri, rs, [0, 0, 0]);
    const P = new Parts(0.5), E = new Parts(1);
    const step = TAU / NSEG, gap = 0.1;
    for (let k = 0; k < NSEG; k++) {
      const a0 = k * step + gap / 2, a1 = (k + 1) * step - gap / 2;
      if (rd.brk.includes(k)) continue;
      P.add('paint', sector(rd.open, rd.w, rd.h, a0, a1), { c: k % 2 ? C.ring : C.ringLt });
      P.add('paint', sector(rd.open - rd.w / 2 - 0.03, 0.06, rd.h * 0.6, a0 + 0.04, a1 - 0.04, 0.01), { c: C.black });
      E.add('g_blue', sector(rd.open + rd.w / 2 + 0.008, 0.02, rd.h * 0.3, a0 + 0.05, a1 - 0.05, 0.004), {});
      const am = (a0 + a1) / 2;
      E.add('g_blue', G.box(0.05, rd.h + 0.02, 0.05, 0.01), { p: [Math.cos(a1 - 0.03) * rd.open, 0, -Math.sin(a1 - 0.03) * rd.open] });
      P.add('paint', G.box(0.1, rd.h + 0.06, 0.08, 0.02), { p: [Math.cos(am) * (rd.open + rd.w / 2 + 0.03), 0, -Math.sin(am) * (rd.open + rd.w / 2 + 0.03)], r: [0, am, 0], c: C.frame });
    }
    P.build(intact); E.build(intact);
    rd.brk.forEach((k, bi) => {
      const b = bone('rb' + ri + bi, rs, [0, 0, 0]);
      const Q = new Parts(0.5);
      const a0 = k * step + gap / 2, a1 = (k + 1) * step - gap / 2;
      Q.add('paint', sector(rd.open, rd.w, rd.h, a0, a1), { c: C.ringLt });
      Q.add('paint', sector(rd.open - rd.w / 2 - 0.03, 0.06, rd.h * 0.6, a0 + 0.04, a1 - 0.04, 0.01), { c: C.black });
      Q.build(b);
    });
  });
  // ---- orbiting data blocks around the crown
  const orbit = bone('orbit', core, [0, 4.1, 0]);
  {
    const P = new Parts(1), E = new Parts(1);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU, r = 1.15, y = (k % 2 ? 0.25 : -0.2);
      P.add('glass', G.taper(0.12, 0.2, 0.5, 0.12, 0.2), { p: [Math.cos(a) * r, y, Math.sin(a) * r], r: [0, -a, 0.2], flat: true });
      E.add('g_blue', G.box(0.03, 0.3, 0.21, 0.005), { p: [Math.cos(a) * (r + 0.1), y, Math.sin(a) * (r + 0.1)], r: [0, -a, 0.2] });
    }
    P.build(orbit); E.build(orbit);
  }
  return root;
}

let CABLE_GEO = null, TIP_GEO = null;
function cableGeo() {
  if (CABLE_GEO) return CABLE_GEO;
  const g = G.hose([[0, -0.5, 0], [0, 0, 0], [0, 0.5, 0]], 0.075, 5);
  const col = new THREE.Color(C.cable).convertSRGBToLinear(), n = g.attributes.position.count, ca = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { ca[i * 3] = col.r + 0.02; ca[i * 3 + 1] = col.g + 0.02; ca[i * 3 + 2] = col.b + 0.025; }
  g.setAttribute('color', new THREE.BufferAttribute(ca, 3));
  g.userData.shared = true;
  CABLE_GEO = g;
  TIP_GEO = new THREE.OctahedronGeometry(0.13, 0); TIP_GEO.scale(1, 1.6, 1); TIP_GEO.userData.shared = true;
  return g;
}

export class OverrideRig extends SkyRig {
  constructor() {
    super('override', buildOverride);
    const B = this.B;
    this.recolor('g_blue', 0x30e4ff, 2.6);
    this.recolor('g_hot', 0x70f2ff, 3.0);
    this.recolor('g_green', 0xc8ffff, 4.2);
    this.hitboxes = [
      hb(B.heart, 0, 0, 0, 0.62, 'core'),
      hb(B.core, 0, 0.75, 0, 0.75, 'body'), hb(B.core, 0, -0.25, 0, 0.5, 'body'),
      hb(B.core, 0, 3.4, 0, 0.78, 'body'), hb(B.core, 0, 4.4, 0, 0.6, 'body'), hb(B.core, 0, 5.15, 0, 0.38, 'body'),
    ];
    B.cracks.visible = false;
    // tentacles: instanced cables + glowing jacks (hidden during the constructor so the hitbox fit ignores them)
    cableGeo();
    this.cables = new THREE.InstancedMesh(CABLE_GEO, this.inst.mats.bySlot.paint, NT * NJ);
    this.tips = new THREE.InstancedMesh(TIP_GEO, this.inst.mats.bySlot.g_blue, NT);
    for (const m of [this.cables, this.tips]) { m.frustumCulled = false; m.visible = false; m.castShadow = m === this.cables; B.core.add(m); }
    this.tipMz = [];
    for (let i = 0; i < NT; i++) { const o = new THREE.Object3D(); o.name = 'tip' + i; B.core.add(o); this.tipMz.push(o); }
    this.muzzles = [bone('mz', B.heart, [0, 0, 0.1]), ...this.tipMz];
    this.eyes = B.heart;
    this.flashM = makeFlash(0x80f0ff, 0.6, 4); B.heart.add(this.flashM);
    this.open = 0; this.openT = 0; this.ext = 0; this.spinK = 1; this.spinA = [0, 0, 0]; this.heartK = 0.6; this.stag = 0; this.novaF = 0; this.introK = 1;
    this.sumT = -1;
    this.sparks = this.fx('spark', 80);
    this.deathDuration = 5.5;
    // rest pose for the fit: rings tight
    this.applyRings(0);
  }
  summon() { this.sumT = 0; }
  onAttack() { this.novaF = Math.max(this.novaF, 0.5); }
  applyRings(open) {
    const B = this.B;
    for (let i = 0; i < RINGS.length; i++) { const rd = RINGS[i], k = lerp(rd.tight, rd.open, open) / rd.open; B['rs' + i].scale.set(k, 1, k); }
  }
  onPhase(k) {
    const B = this.B;
    if (k === 1) {
      RINGS.forEach((rd, ri) => rd.brk.forEach((s, bi) => {
        const b = B['rb' + ri + bi];
        const a = (s + 0.5) * (TAU / NSEG);
        this.detach(b, Math.cos(a) * 3, 2 + bi, -Math.sin(a) * 3, 2 + ri, 3, 4 - ri, 0.15);
      }));
      this.emitOn(this.sparks, B.heart, 60, { spread: 5, up: 3, life: 0.8, color: [0.5, 0.9, 1] });
    }
    if (k === 2) { B.cracks.visible = true; this.emitOn(this.sparks, B.core, 60, { spread: 4, up: 4, life: 0.9, color: [0.6, 0.95, 1] }, 0, 3, 0); }
  }
  /** Pose the instanced tentacles; ext 0 = dangling, 1 = reaching out (hack). */
  poseTentacles(t, ext, limp = 0) {
    for (let i = 0; i < NT; i++) {
      const a = (i + 0.5) * (TAU / NT), ox = Math.sin(a), oz = Math.cos(a), tx = oz, tz = -ox;
      _p.set(ox * 0.56, 0.02, oz * 0.56);
      for (let j = 0; j < NJ; j++) {
        const f = (j + 1) / NJ;
        let th = 0.35 + 0.1 * j + noise1(t * 0.6 + i * 3.1 + j * 0.4) * 0.22 * f;
        th += ext * (1.0 + 0.15 * j + 0.25 * Math.sin(t * 6 + i + j));
        th *= 1 - limp;
        const ps = noise1(t * 0.45 + i * 7.3) * 0.5 * f;
        const sth = Math.sin(th);
        _d.set(ox * sth * Math.cos(ps) + tx * sth * Math.sin(ps), -Math.cos(th), oz * sth * Math.cos(ps) + tz * sth * Math.sin(ps)).normalize();
        _v.copy(_p).addScaledVector(_d, SEGL * 0.5);
        _q.setFromUnitVectors(_up, _d);
        const r = 1 - 0.38 * (j / NJ);
        _m.compose(_v, _q, _s.set(r, SEGL * 1.04, r));
        this.cables.setMatrixAt(i * NJ + j, _m);
        _p.addScaledVector(_d, SEGL);
      }
      const pulse = 1 + ext * (0.6 + 0.5 * Math.sin(t * 10 + i * 1.7));
      _q.setFromUnitVectors(_up, _d);
      _m.compose(_v.copy(_p).addScaledVector(_d, 0.08), _q, _s.setScalar(pulse));
      this.tips.setMatrixAt(i, _m);
      this.tipMz[i].position.copy(_v);
    }
    this.cables.instanceMatrix.needsUpdate = true; this.tips.instanceMatrix.needsUpdate = true;
    this.cables.visible = this.tips.visible = true;
  }
  animate(dt, a) {
    const B = this.B, t = this.time;
    this.flight(dt, a, { bankK: 0.1, pitchK: 0.03, maxBank: 0.15, maxPitch: 0.1 });
    const stun = a.stunned || a.state === 'stunned' ? 1 : 0, fl = this.flinchAmt();
    const mt = clamp(a.moveT || 0, 0, 1);
    const hack = moveStage(a, 'hack'), nova = moveStage(a, 'nova'), fast = moveStage(a, 'barrage') || moveStage(a, 'field');
    const intro = a.move === 'intro';
    this.stag = damp(this.stag, a.move === 'stagger' ? 1 - mt : 0, 8, dt);
    // ---- body: slow levitation, slight sway; recoil on flinch / stagger
    const shk = this.stag * 0.1 + stun * 0.05;
    B.core.position.set(noise1(t * 8) * shk, Math.sin(t * 0.9) * 0.18 + (intro ? -0.8 * (1 - smooth(mt)) : 0), noise1(t * 7 + 4) * shk);
    B.core.rotation.set(this.tilt.x * 0.5 + Math.sin(t * 0.5) * 0.03 - fl * 0.05 + noise1(t * 10) * shk, t * 0.12, this.bank.x + Math.sin(t * 0.43) * 0.03 + noise1(t * 9 + 1) * shk);
    // ---- rings: open with phase, contract for nova, wide during intro assembly
    let openT = this.phase >= 1 ? 1 : 0;
    if (nova === 1) openT = -0.35 * smooth(mt * 1.5);
    else if (nova === 2) openT = 1.35;
    if (intro) openT = lerp(2.2, openT, smooth(mt * 1.3));
    this.open = damp(this.open, openT, nova === 2 ? 9 : 3, dt);
    this.applyRings(this.open);
    let spinT = 1 + (fast ? (fast === 1 ? 2 + mt * 4 : 7) : 0) + (nova === 1 ? 3 * mt : 0) + (intro ? 6 * (1 - mt) : 0) - (hack ? 0.6 : 0) + this.phase * 0.35;
    if (stun) spinT *= 0.2;
    this.spinK = damp(this.spinK, spinT, 3, dt);
    for (let i = 0; i < RINGS.length; i++) {
      const rd = RINGS[i];
      this.spinA[i] += dt * rd.spin * this.spinK;
      B['rs' + i].rotation.y = this.spinA[i];
      const rt = B['rt' + i];
      rt.rotation.x = rd.tilt[0] + Math.sin(t * 0.3 + i) * 0.08 + noise1(t * 12 + i * 5) * this.stag * 0.3;
      rt.rotation.z = rd.tilt[2] + Math.cos(t * 0.25 + i * 2) * 0.08;
      rt.rotation.y += dt * 0.15 * (i + 1) * (1 + (fast ? 2 : 0));
    }
    B.orbit.rotation.y -= dt * (0.6 + (fast ? 1.5 : 0) + (hack ? 1.2 : 0));
    // ---- tentacles
    const extT = hack ? (hack === 1 ? smooth(mt * 1.4) : 1) : (this.sumT >= 0 ? 0.4 : 0);
    if (this.sumT >= 0) { this.sumT += dt; if (this.sumT > 1.5) this.sumT = -1; }
    this.ext = damp(this.ext, extT, 3, dt);
    this.poseTentacles(t, this.ext);
    // ---- heart + glows
    const base = this.phase >= 2 ? 2.2 : this.phase >= 1 ? 1.5 : 0.65;
    let hk = base + 0.15 * Math.sin(t * 3.2) + (a.state === 'windup' ? this.windP * 1.2 : 0) + (nova === 1 ? mt * 2.5 + Math.sin(t * 40) * 0.4 * mt : 0) + fl * 0.8;
    if (this.phase >= 2) hk += noise1(t * 11) * 0.4;
    if (intro) hk *= mt < 0.6 ? (Math.random() < 0.5 ? 0.2 : 1) * mt : 1;
    this.novaF = Math.max(0, this.novaF - dt * 2.5);
    if (nova === 2) this.novaF = Math.max(this.novaF, 1 - mt);
    this.heartK = damp(this.heartK, hk + this.novaF * 4, 8, dt);
    this.inst.setGlow(stun ? Math.random() * 2 : this.heartK, 'g_hot');
    B.heart.scale.setScalar(0.9 + 0.08 * Math.sin(t * 3.2) + this.novaF * 0.4 + (nova === 1 ? 0.25 * mt : 0));
    B.heart.rotation.y += dt * 0.8; B.heart.rotation.x += dt * 0.5;
    this.flashM.visible = this.novaF > 0.05;
    if (this.flashM.visible) { this.flashM.scale.setScalar(1 + this.novaF * 6); this.flashM.material.opacity = this.novaF; }
    const circ = (0.75 + 0.2 * Math.sin(t * 2.1) + this.phase * 0.25 + (hack ? 0.8 + 0.6 * Math.sin(t * 14) : 0) + (fast ? 0.5 : 0) + this.novaF * 1.5) * (intro ? smooth(mt) : 1);
    this.inst.setGlow(stun ? Math.random() * 1.5 : circ, 'g_blue');
    this.inst.setGlow(this.phase >= 2 ? 1.1 + 0.5 * Math.sin(t * 7) + noise1(t * 13) * 0.4 : 0, 'g_green');
    this.inst.setGlow(stun ? Math.random() : 1 + 0.3 * Math.sin(t * 4) + (hack ? 0.8 : 0), 'g_red');
    // ---- fx
    if (this.phase >= 1 && Math.random() < dt * (this.phase >= 2 ? 8 : 2)) this.emitOn(this.sparks, B.core, 5, { spread: 1.2, up: 1, life: 0.5, color: [0.5, 0.95, 1] }, (Math.random() - 0.5) * 1.2, Math.random() * 5, (Math.random() - 0.5) * 1.2);
    if (hack === 2 && Math.random() < dt * 12) { const i = Math.floor(Math.random() * NT); this.emitOn(this.sparks, this.tipMz[i], 4, { spread: 1, up: 0.5, life: 0.4, color: [0.4, 0.9, 1] }); }
    if ((this.stag > 0.3 || stun) && Math.random() < dt * 14) this.emitOn(this.sparks, B.heart, 8, { spread: 2.5, up: 1.5, life: 0.5, color: [0.6, 0.95, 1] });
  }
  onDie() {
    const B = this.B;
    this.setupFall(0);
    this.fallV = 0.3; this.landed = false; this.crashH = 0.75;
    this.embers = this.fx('spark', 160);
    this.smokeD = this.fx('smoke', 30);
    // the firewall rings let go and drop to the lane
    RINGS.forEach((rd, i) => {
      this.detach(B['ri' + i], (Math.random() - 0.5) * 4, 1.5 + i, (Math.random() - 0.5) * 4, 1 + i, 0.5, 2 - i, 0.25);
      for (const bi of [0, 1]) if (!this.phaseDone[1]) this.detach(B['rb' + i + bi], (Math.random() - 0.5) * 5, 2, (Math.random() - 0.5) * 5, 3, 2, 1, 0.15);
    });
    this.emitOn(this.embers, B.heart, 80, { spread: 6, up: 4, life: 1, color: [0.5, 0.95, 1] });
    B.cracks.visible = true;
    this.flashM.visible = false;
    this.onStep?.(3, true);
  }
  deathUpdate(dt, t) {
    const B = this.B;
    this.poseTentacles(this.time + t, 0, clamp(t * 0.8, 0, 0.9));
    if (!this.landed) {
      if (Math.random() < dt * 20) this.emitOn(this.embers, B.heart, 6, { spread: 2, up: 1, life: 0.5, color: [0.5, 0.95, 1] });
      if (this.fall(dt, { g: 12, spin: 0.6, tumbleX: 1.45, tumbleZ: 0.1, drift: 1.2 })) {
        this.onStep?.(4, true);
        this.emitOn(this.embers, B.heart, 120, { spread: 8, up: 7, life: 1.3, color: [0.5, 0.95, 1] });
        this.emitOn(this.smokeD, B.core, 10, { spread: 3, up: 1.5, life: 2.5, color: [0.2, 0.22, 0.24], jitter: 2 }, 0, 2.5, 0);
      }
    } else {
      const lt = t - this.landT;
      this.body.rotation.x = damp(this.body.rotation.x, Math.PI / 2 - 0.08, 6, dt);
      if (lt > 0.4 && !this.pop) { this.pop = true; this.onStep?.(3, true); this.emitOn(this.embers, B.heart, 90, { spread: 6, up: 6, life: 1.1, color: [0.7, 1, 1] }); }
      if (Math.random() < dt * 10) this.emitOn(this.embers, B.core, 3, { spread: 1, up: 1.5, life: 0.5, color: [0.5, 0.95, 1] }, 0, Math.random() * 5, 0);
      if (Math.random() < dt * 6) this.emitOn(this.smokeD, B.core, 1, { spread: 0.4, up: 1.6, life: 2.2, color: [0.16, 0.17, 0.18], jitter: 1 }, 0, Math.random() * 4, 0);
      if (lt > 2.2) this.body.position.y -= dt * 0.7;
      if (lt > 3.4) this.deathDone = true;
    }
    const fade = this.landed ? Math.max(0, 1 - (t - this.landT) * 0.35) : 1;
    this.inst.setGlow((2.5 + Math.random() * 2) * fade * (Math.random() < 0.2 ? 0.2 : 1), 'g_hot');
    this.inst.setGlow((2 + Math.random()) * fade, 'g_green');
    this.inst.setGlow(Math.random() < 0.4 ? 0.1 : fade * 1.2, 'g_blue');
    this.inst.setGlow(t < 0.8 ? (Math.random() < 0.5 ? 0.1 : 1.5) : 0, 'g_red');
    if (t > 10) this.deathDone = true;
  }
}
