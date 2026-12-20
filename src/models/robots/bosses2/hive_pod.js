// "Brood Pod" (brood_pod): 1.4 m ribbed metal-organic egg laid by the Brood Matriarch. Four armoured shell petals
// on stubby root legs; the green core glows through the seams between the petals and pulses faster and faster
// until it hatches (anim.modeT = hatch progress from bossBrain, else the rig's own clock / 9 s). die(): the petals burst outward, goo + smoke.
import * as THREE from 'three';
import { G, Parts, bone, hb, clamp, lerp, smooth, noise1, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';
import { emitAt } from '../expansion/bosses_common.js';

const C = { shell: 0x6a5466, shellLt: 0x8a7084, bone: 0xbfb08f, steel: 0x4a4e54, dark: 0x222326, bare: 0xa0a4a8 };
const PROF = [[0.06, 0.24], [0.33, 0.3], [0.53, 0.44], [0.62, 0.64], [0.6, 0.88], [0.5, 1.1], [0.33, 1.28], [0.12, 1.38], [0.0, 1.41]];
const GAP = 0.16;

function lathe(pts, phiStart, phiLen, k = 1, seg = 10) {
  return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r * k, y)), seg, phiStart, phiLen);
}
const profAt = (y) => { for (let i = 1; i < PROF.length; i++) if (y <= PROF[i][1]) { const [r0, y0] = PROF[i - 1], [r1, y1] = PROF[i]; return lerp(r0, r1, (y - y0) / (y1 - y0)); } return 0; };

function buildPod() {
  const root = new THREE.Group();
  const base = bone('base', root, [0, 0, 0]);
  {
    const P = new Parts(0.8);
    P.add('metal', G.cyl(0.4, 0.5, 0.2, 16), { p: [0, 0.14, 0], c: C.dark });
    P.add('metal', G.torus(0.45, 0.05, 5, 18), { p: [0, 0.24, 0], r: [Math.PI / 2, 0, 0], c: C.steel });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4, cx = Math.sin(a), cz = Math.cos(a);
      P.add('metal', G.tube([[cx * 0.3, 0.25, cz * 0.3], [cx * 0.62, 0.3, cz * 0.62], [cx * 0.8, 0.08, cz * 0.8]], 0.075, 10, 6), { c: C.shell });
      P.add('metal', G.cone(0.07, 0.18, 6), { p: [cx * 0.82, 0.06, cz * 0.82], r: [Math.PI, 0, 0], c: C.bone });
      P.add('metal', G.cyl(0.09, 0.09, 0.1, 8), { p: [cx * 0.52, 0.32, cz * 0.52], r: [cz * 0.6, 0, -cx * 0.6], c: C.steel });
    }
    P.build(base);
  }
  // glowing core + seam light strips (between the petals)
  const core = bone('core', root, [0, 0, 0]);
  {
    const E = new Parts(1);
    E.add('g_green', G.sphere(1, 16, 12), { p: [0, 0.76, 0], s: [0.44, 0.52, 0.44] });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      E.add('g_green', lathe(PROF.slice(1, 8), a - GAP * 0.45, GAP * 0.9, 0.97, 2));
    }
    E.build(core);
  }
  // shell petals (hinge at the base ring)
  for (let i = 0; i < 4; i++) {
    const a0 = (i / 4) * TAU + GAP / 2, len = TAU / 4 - GAP, mid = a0 + len / 2;
    const pb = bone('pet' + i, root, [Math.sin(mid) * 0.35, 0.28, Math.cos(mid) * 0.35]);
    const P = new Parts(0.7);
    const off = [-Math.sin(mid) * 0.35, -0.28, -Math.cos(mid) * 0.35];
    P.add('paint', lathe(PROF, a0, len, 1, 8), { p: off, c: C.shell });
    P.add('paint', lathe(PROF.slice().reverse(), a0, len, 0.93, 8), { p: off, c: C.dark });
    for (const y of [0.45, 0.68, 0.92, 1.15]) {
      const r = profAt(y) + 0.02;
      P.add('paint', G.torus(r, 0.03, 4, 8, len - 0.06), { p: [off[0], off[1] + y, off[2]], r: [Math.PI / 2, 0, Math.PI / 2 - (a0 + 0.03) - (len - 0.06)], c: C.shellLt });
    }
    // centre spine + rivets
    for (let k = 0; k < 5; k++) {
      const y = 0.4 + k * 0.2, r = profAt(y) + 0.03;
      P.add('paint', G.cyl(0.03, 0.03, 0.04, 6), { p: [off[0] + Math.sin(mid) * r, off[1] + y, off[2] + Math.cos(mid) * r], r: [Math.cos(mid) * Math.PI / 2, 0, -Math.sin(mid) * Math.PI / 2], c: C.bare });
    }
    P.add('paint', G.cone(0.05, 0.2, 5), { p: [off[0] + Math.sin(mid) * 0.62, off[1] + 0.76, off[2] + Math.cos(mid) * 0.62], r: [Math.cos(mid) * 1.3, 0, -Math.sin(mid) * 1.3], c: C.bone });
    P.build(pb);
  }
  return root;
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class BroodPodRig extends HeavyRig {
  constructor() {
    super('brood_pod', buildPod);
    const B = this.B;
    this.hitboxes = [hb(B.base, 0, 0.66, 0, 0.62, 'body'), hb(B.core, 0, 1.12, 0, 0.36, 'core')];
    this.eye = bone('mz', this.root, [0, 1.1, 0]);
    this.muzzles = [this.eye];
    this.eyes = this.eye;
    this.ph = Math.random() * 6;
    this.deathDuration = 1.8;
    this.goo = this.fx('ember', 90);
  }

  animate(dt, a) {
    const B = this.B, t = this.time;
    // hatch progress: bossBrain writes it to anim.modeT (0..1); fall back to the rig's own clock (~9 s)
    const k = clamp(Math.max(a.modeT || 0, t / 9), 0, 1);
    this.ph += dt * lerp(2.2, 16, k * k);
    const p = Math.sin(this.ph);
    const fl = this.flinchAmt();
    this.inst.setGlow(0.7 + k * 0.9 + p * (0.35 + k * 0.45) + fl, 'g_green');
    const breathe = 1 + p * (0.012 + k * 0.025);
    const shake = k > 0.7 ? (k - 0.7) * 0.15 : 0;
    for (let i = 0; i < 4; i++) {
      const pb = B['pet' + i], mid = (i / 4) * TAU + TAU / 8;
      const open = Math.max(0, p) * 0.02 * k + shake * Math.max(0, noise1(t * 14 + i * 3));
      pb.rotation.set(Math.cos(mid) * open, 0, -Math.sin(mid) * open);
      pb.scale.setScalar(breathe);
    }
    B.core.scale.setScalar(1 + p * 0.03);
    this.body.rotation.z = shake * noise1(t * 20) * 0.3 + fl * 0.04;
    if (k > 0.55 && Math.random() < dt * (2 + k * 10)) emitAt(this, this.goo, B.core, 1, { spread: 0.25, up: 0.4, life: 0.8, color: [0.4, 1, 0.3], jitter: 0.8 }, 0, 0.8, 0);
  }

  onDie() {
    this.smoke = this.fx('smoke', 16);
    const B = this.B;
    for (let i = 0; i < 4; i++) {
      const mid = (i / 4) * TAU + TAU / 8;
      this.wreck.add(B['pet' + i], _v.set(Math.sin(mid) * (3 + Math.random()), 3 + Math.random() * 2, Math.cos(mid) * (3 + Math.random())), _w.set(Math.cos(mid) * 8, Math.random() * 2, -Math.sin(mid) * 8), 0.25, { bounce: 0.35 });
    }
    emitAt(this, this.goo, B.core, 50, { spread: 3, up: 3.5, life: 0.9, color: [0.45, 1, 0.3], jitter: 0.5 }, 0, 0.8, 0);
    emitAt(this, this.smoke, B.core, 6, { spread: 1, up: 0.8, life: 1.4, color: [0.32, 0.4, 0.3], jitter: 0.5 }, 0, 0.7, 0);
    this.onStep?.(3, false);
  }

  deathUpdate(dt, t) {
    const B = this.B;
    const f = smooth(t / 0.25);
    B.core.scale.setScalar(1 + f * 0.5);
    B.core.visible = t < 0.25;
    this.inst.setGlow(t < 0.25 ? 3 : Math.max(0, 1 - t), 'g_green');
    if (t > 1.2) for (const it of this.wreck.items) it.obj.position.y -= dt * 0.6;
    if (t > this.deathDuration) this.deathDone = true;
  }
}
