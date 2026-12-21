// GL-6 Thumper (revolving grenade launcher) and RL-8 Hammer (rocket launcher).
import { PlaneGeometry as PlaneG } from 'three';
import { GunBuilder, decalMaterial, box, sbox, cylZ, cylX, latheZ, profile, section, fillet, xf, torusZ, sphere, hose, rod, hexX, merge } from './kit.js';
import { pistolGrip, triggerGuard, topRail, reflexSight, frontPost, slots, pins, screws, toGrip, hazardBand } from './parts.js';
import { keyedReload, add, Z3 } from './reloads.js';
import { setNode, cycleK, glowLevel } from './common.js';

const D2R = Math.PI / 180;

// ===================================================================== GL-6 Thumper
export function buildThumper() {
  const b = new GunBuilder('gl_thumper');
  const Y = 0.1, YD = 0.058, RC = 0.042;
  // receiver behind the drum
  b.add('body', 'olive', profile(fillet([[-0.085, 0.036], [-0.09, 0.13], [0.09, 0.138], [0.09, -0.004], [0.07, -0.008], [0.06, 0.03], [0.03, 0.036]], [0.006, 0.008, 0.004, 0.004, 0.01, 0.006, 0.004]), 0.05, 0.006));
  b.add('body', 'olive', profile(fillet([[0.21, -0.004], [0.21, 0.138], [0.236, 0.138], [0.236, -0.004]], 0.006), 0.05, 0.005));
  b.add('body', 'steel', xf(box(0.034, 0.014, 0.16, 0.004), [0, 0.136, 0.15]));
  b.add('body', 'steel', xf(cylZ(0.006, 0.006, 0.15, 10), [0.03, 0.0, 0.15]));
  b.add('body', 'decal', xf(new PlaneG(0.046, 0.046), [0.0257, 0.066, 0.045], [0, 90, 0]));
  // subwoofer each side: the cone kicks with every thump; six level lights count the drum
  for (const s of [-1, 1]) { const n = s > 0 ? 'wfL' : 'wfR', T = (g) => g.rotateY(s * Math.PI / 2); b.add('body', 'black', xf(T(latheZ([[0.0001, -0.001], [0.036, -0.001], [0.036, 0.002], [0.0345, 0.004], [0.031, 0.004], [0.0305, 0.0005]], 36)), [s * 0.0252, 0.084, -0.04])); b.add('body', 'chrome', xf(T(torusZ(0.0335, 0.0014, 40, 6)), [s * 0.0292, 0.084, -0.04])); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; b.add('body', 'steelLight', xf(cylX(0.0016, 0.002, 8), [s * 0.0298, 0.084 + Math.sin(a) * 0.0335, -0.04 + Math.cos(a) * 0.0335])); }
    b.node(n, 'body', [s * 0.0262, 0.084, -0.04]); b.add(n, 'rubber', T(torusZ(0.0265, 0.0034, 36, 7))); b.add(n, 'polySmooth', T(latheZ([[0.025, 0.002], [0.0095, -0.0035], [0.0095, -0.005], [0.025, 0.0005]], 34))); b.add(n, 'yellow', xf(T(sphere(0.0098, 20, 12)), null, null, [0.55, 1, 1])); for (const q of [0.0145, 0.0195]) b.add(n, 'dark', xf(T(torusZ(q, 0.0005, 30, 4)), [s * (q < 0.016 ? -0.0012 : 0.0006), 0, 0])); }
  b.add('body', 'black', xf(box(0.003, 0.0085, 0.05, 0.001), [0.0258, 0.1235, 0.052])); for (let i = 0; i < 6; i++) { b.node(`lv${i}`, 'body', [0.0276, 0.1235, 0.0325 + i * 0.0078]); b.add(`lv${i}`, i < 2 ? 'g_amber' : 'g_green', box(0.001, 0.0052, 0.0052, 0.0003)); }
  pins(b, 'body', 0.025, [[0.11, -0.06], [0.11, 0.06], [0.0, 0.08]]);
  // crane (swings out) -> drum (spins)
  b.node('crane', 'body', [0.03, 0.0, 0.15]);
  b.node('drum', 'crane', [-0.03, YD, 0]);
  const dz = 0.15;
  b.addG('drum', 'steel', xf(latheZ([[0.012, -0.062], [0.058, -0.062], [0.063, -0.056], [0.063, 0.056], [0.058, 0.062], [0.012, 0.062]], 30), [0, YD, dz]));
  b.addG('drum', 'hazard', xf(latheZ([[0.0638, -0.012], [0.0638, 0.012]], 30), [0, YD, dz]));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 2;
    const cx = Math.cos(a) * RC, cy = YD + Math.sin(a) * RC;
    b.addG('drum', 'dark', xf(cylZ(0.019, 0.019, 0.002, 16), [cx, cy, dz + 0.0625]));
    b.addG('drum', 'brass', xf(cylZ(0.0185, 0.0185, 0.002, 16), [cx, cy, dz - 0.0625]));
    b.addG('drum', 'steelLight', xf(cylZ(0.005, 0.005, 0.003, 8), [cx, cy, dz - 0.064]));
    const fa = a + Math.PI / 6;
    b.addG('drum', 'dark', xf(box(0.004, 0.012, 0.09, 0.001), [Math.cos(fa) * 0.0625, YD + Math.sin(fa) * 0.0625, dz], [0, 0, fa / D2R + 90]));
  }
  b.addG('drum', 'steelLight', xf(cylZ(0.012, 0.012, 0.13, 12), [0, YD, dz]));
  // barrel + heat shield + front sight
  b.add('body', 'olive', xf(latheZ([[0.027, 0], [0.029, 0.01], [0.029, 0.2], [0.032, 0.21], [0.032, 0.225], [0.024, 0.228]], 24), [0, Y, 0.236]));
  b.add('body', 'dark', xf(cylZ(0.021, 0.021, 0.004, 20), [0, Y, 0.462]));
  for (let i = 0; i < 5; i++) b.add('body', 'black', xf(torusZ(0.0295, 0.0025, 24, 5), [0, Y, 0.27 + i * 0.035]));
  b.add('body', 'black', xf(box(0.03, 0.008, 0.15, 0.003), [0, Y + 0.033, 0.34]));
  frontPost(b, 'body', 0.44, Y + 0.03, 'black', null, true);
  b.marker('muzzle', [0, Y, 0.47]);
  // ladder sight (folded) + reflex on top strap
  b.add('body', 'black', xf(box(0.02, 0.006, 0.04, 0.002), [0, Y + 0.04, 0.27]));
  const ret = reflexSight(b, 'body', 0.12, 0.143, { w: 0.034, h: 0.032, len: 0.05 });
  b.marker('sight', ret);
  // front vertical grip
  b.add('body', 'black', xf(box(0.028, 0.012, 0.05, 0.004), [0, Y - 0.032, 0.34]));
  b.add('body', 'polymer', profile(fillet([[0.322, Y - 0.036], [0.358, Y - 0.036], [0.354, Y - 0.14], [0.326, Y - 0.14]], [0, 0, 0.012, 0.012]), 0.032, 0.009));
  // grip + guard + folding tube stock
  pistolGrip(b, 'body', 'polymer', { top: 0.04, bot: -0.074, rake: 14, w: 0.032, depth: 0.044 });
  triggerGuard(b, 'body', 'steel', { z0: 0.022, z1: 0.075, yTop: 0.04, yBot: 0.004, w: 0.014, trigZ: 0.042, trigY: 0.022 });
  b.add('body', 'black', xf(cylZ(0.012, 0.012, 0.2, 12), [0, 0.1, -0.18]));
  b.add('body', 'black', xf(cylZ(0.01, 0.01, 0.2, 12), [0, 0.05, -0.18]));
  b.add('body', 'olive', profile(fillet([[-0.27, 0.125], [-0.3, 0.125], [-0.3, 0.02], [-0.27, 0.02]], 0.008), 0.044, 0.008));
  b.add('body', 'rubber', xf(box(0.046, 0.11, 0.01, 0.004), [0, 0.072, -0.305]));
  // held grenade (viewmodel only, attached to the support hand)
  b.node('vm_nade', 'body', [0, 0, 0]);
  b.add('vm_nade', 'olive', latheZ([[0.0001, -0.05], [0.017, -0.05], [0.0185, -0.04], [0.0185, 0.01], [0.016, 0.03], [0.008, 0.05], [0.0001, 0.054]], 16));
  b.add('vm_nade', 'brass', xf(cylZ(0.0188, 0.0188, 0.016, 16), [0, 0, -0.042]));
  b.add('vm_nade', 'yellow', xf(cylZ(0.0187, 0.0187, 0.006, 16), [0, 0, 0.0]));
  b.markerG('rh', [0, 0, 0], 'body', [14, 0, 0]);
  const lhRest = [0, Y - 0.06, 0.34], lhRestR = [-8, 0, 0];
  b.markerG('lh', lhRest, 'body', lhRestR);
  const gun = b.build(decalMaterial('gl_thumper', ['GL-6 THUMPER', '40MM HE x6', 'SN 06-2290-T'], '#e8b818'));

  // reload: crane swings out, two visible inserts, close, wind-up spin
  const chamberOut = [0.123, 0.047, 0.21];
  const front = (dz) => add(chamberOut, [0, 0, 0.055 + dz]);
  const pouch = [0.16, -0.25, 0.2];
  const R = [90, 0, 0];
  const reload = keyedReload({
    gunR: [[0, Z3], [0.12, [8, 12, -20]], [0.74, [8, 12, -20]], [0.8, [4, 8, -12]], [0.9, [0, 4, -6]], [1, Z3]],
    gunP: [[0, Z3], [0.12, [-0.06, 0.06, 0.0]], [0.8, [-0.06, 0.06, 0.0]], [1, Z3]],
    craneR: [[0, Z3], [0.08, Z3], [0.18, [0, 0, -80]], [0.72, [0, 0, -80]], [0.8, [0, 0, -4]], [0.82, Z3]],
    lhP: [[0, lhRest], [0.12, [0.1, Y - 0.1, 0.3]], [0.2, pouch], [0.3, front(0.05)], [0.36, front(0)], [0.4, front(-0.045)], [0.48, pouch], [0.58, front(0.05)], [0.62, front(0)], [0.66, front(-0.045)], [0.72, [0.12, 0.03, 0.2]], [0.78, [0.04, 0.04, 0.2]], [0.84, [0.02, 0.0, 0.17]], [0.92, [0.02, -0.03, 0.17]], [1, lhRest]],
    lhR: [[0, lhRestR], [0.2, R], [0.7, R], [0.78, [0, 0, -80]], [0.92, [0, 0, -80]], [1, lhRestR]],
    lhW: [[0, 0], [0.1, 1], [0.94, 1], [1, 0]],
    vm_nadeV: [[0, 0], [0.22, 1], [0.39, 0], [0.5, 1], [0.65, 0]],
  }, {
    custom(rig, t) {
      // wind-up spin as the drum closes (finger sweeps across the drum face)
      const spin = t < 0.82 ? 0 : t > 0.94 ? 1 : (t - 0.82) / 0.12;
      rig.drumSpin = spin * 360;
    },
    end(rig) { rig.drumSpin = 0; },
  });
  return {
    template: gun,
    spec: {
      length: 0.8,
      hands: {
        R: { marker: 'rh', opts: { a: 0.0165, b: 0.022, top: 0.026, trigger: toGrip([0, 0.022, 0.042], 14), thumb: 'side' } },
        L: { marker: 'lh', opts: { a: 0.0165, b: 0.017, top: 0.026, thumb: 'wrap', curl: 0.1 } },
      },
      hip: [0.23, -0.26, -0.48], hipRot: [5, 13, -4], adsDist: 0.22, shoulderR: [0.3, -0.5, -0.15], shoulderL: [-0.2, -0.6, -0.4],
      recoil: { kick: 0.08, rise: 0.11, roll: 0.03, side: 0.02 }, recoilK: 170,
      flash: { color: 0xffa040, scale: 1.4 }, casing: null,
      reload,
      onInit(rig) {
        const n = rig.nodes.vm_nade;
        if (n && rig.handL) { rig.handL.hand.add(n); n.position.set(0, 0, 0); n.rotation.set(-Math.PI / 2, 0, 0); n.userData.rest = { p: [0, 0, 0], r: [-Math.PI / 2, 0, 0] }; n.visible = false; }
        rig.drumIdx = 0; rig.drumSpin = 0;
      },
      onFire(rig) { rig.drumIdx = (rig.drumIdx + 1) % 6; },
      onUpdate(rig, dt, s) {
        { const f = rig.shots ? Math.exp(-rig.fireT * 9) * Math.cos(rig.fireT * 70) : 0; for (const [n, x] of [['wfL', 1], ['wfR', -1]]) setNode(rig.nodes[n], [x * (0.0075 * f + Math.sin(rig.t * 6) * 0.0003), 0, 0]); for (let i = 0; i < 6; i++) if (rig.nodes[`lv${i}`]) rig.nodes[`lv${i}`].visible = i < (s.ammo ?? 6); }
        const k = rig.shots ? Math.min(1, rig.fireT / 0.18) : 1;
        const ang = ((rig.drumIdx - 1 + k * k * (3 - 2 * k)) * 60 + (rig.drumSpin || 0)) * D2R;
        const d = rig.nodes.drum;
        if (d) d.rotation.z = ang;
        if (!rig.reload.active && rig.nodes.vm_nade) rig.nodes.vm_nade.visible = false;
      },
    },
  };
}

// ===================================================================== RL-8 Hammer
export function buildHammer() {
  const b = new GunBuilder('rl_hammer');
  const Y = 0.115, R = 0.046;
  // main tube with ribs, hazard bands, rear venturi, front ring
  // a sledgehammer you can shoulder: hickory handle for a tube, forged collar and wedge, nail claw at the back
  b.add('body', 'wood', xf(latheZ([[R, -0.42], [R + 0.0025, -0.36], [R - 0.001, -0.24], [R - 0.0005, 0.1], [R + 0.001, 0.34], [R, 0.52]], 34), [0, Y, 0]));
  for (let i = 0; i < 9; i++) b.add('body', i % 4 === 3 ? 'red' : 'black', xf(latheZ([[R - 0.002, -0.0085], [R + 0.0012, -0.0075], [R + 0.0016, 0], [R + 0.0012, 0.0075], [R - 0.002, 0.0085]], 40), [0, Y, 0.085 + i * 0.0158], [0, 5, 0]));
  for (const s of [-1, 1]) { b.add('body', 'steelLight', profile(fillet([[-0.36, Y + 0.052], [-0.43, Y + 0.06], [-0.5, Y + 0.085], [-0.546, Y + 0.128], [-0.52, Y + 0.082], [-0.45, Y + 0.044], [-0.37, Y + 0.036]], [0.004, 0.03, 0.03, 0.001, 0.03, 0.03, 0.004]), 0.02, 0.005), [s * 0.0165, 0, 0]); b.add('body', 'brass', xf(cylX(0.006, 0.004, 14), [s * (R + 0.006), Y, 0.527])); }
  b.add('body', 'steel', xf(latheZ([[R + 0.004, -0.42], [R + 0.006, -0.4], [R + 0.006, -0.36], [R + 0.004, -0.35]], 28), [0, Y, 0]));
  b.add('body', 'steel', xf(latheZ([[R * 0.6, -0.43], [R * 0.85, -0.49], [R * 1.2, -0.55], [R * 1.28, -0.55], [R * 1.25, -0.54], [R * 0.9, -0.48], [R * 0.74, -0.415]], 32), [0, Y, 0]));
  b.add('body', 'black', xf(latheZ([[0.0001, -0.4205], [R + 0.0042, -0.4205]], 32), [0, Y, 0]));
  b.add('body', 'dark', xf(cylZ(R * 0.62, R * 0.62, 0.002, 20), [0, Y, -0.43]));
  b.add('body', 'steel', xf(latheZ([[R + 0.002, 0.5], [R + 0.008, 0.51], [R + 0.008, 0.545], [R - 0.004, 0.55]], 28), [0, Y, 0]));
  for (const z of [-0.3, -0.18, 0.12, 0.3]) b.add('body', 'black', xf(torusZ(R + 0.002, 0.004, 28, 5), [0, Y, z]));
  b.add('body', 'red', xf(latheZ([[R + 0.002, 0], [R + 0.009, 0.004], [R + 0.009, 0.05], [R + 0.004, 0.06]], 34), [0, Y, 0.44]));
  b.add('body', 'hazard', xf(cylZ(R + 0.0015, R + 0.0015, 0.04, 28, true), [0, Y, -0.39]));
  b.add('body', 'decal', xf(new PlaneG(0.07, 0.07), [R + 0.001, Y - 0.012, -0.12], [0, 90, 0]));
  // shoulder pad + cheek rest
  b.add('body', 'rubber', profile(fillet([[-0.32, Y - R + 0.004], [-0.14, Y - R + 0.004], [-0.16, Y - R - 0.02], [-0.3, Y - R - 0.02]], 0.008), 0.06, 0.008));
  b.add('body', 'polymer', xf(box(0.02, 0.03, 0.14, 0.008, 2), [-0.04, Y + 0.02, -0.22]));
  // underside frame, grips
  b.add('body', 'steel', profile(fillet([[-0.06, Y - R + 0.006], [0.3, Y - R + 0.006], [0.28, Y - R - 0.024], [0.04, Y - R - 0.024], [0.03, 0.04], [-0.04, 0.04]], 0.006), 0.04, 0.005));
  pistolGrip(b, 'body', 'polymer', { top: 0.04, bot: -0.074, rake: 12, w: 0.032, depth: 0.044 });
  triggerGuard(b, 'body', 'steel', { z0: 0.022, z1: 0.075, yTop: 0.04, yBot: 0.004, w: 0.014, trigZ: 0.042, trigY: 0.022 });
  b.add('body', 'polymer', profile(fillet([[0.232, Y - R - 0.02], [0.268, Y - R - 0.02], [0.264, Y - R - 0.12], [0.236, Y - R - 0.12]], [0, 0, 0.012, 0.012]), 0.032, 0.009));
  // battery pack + cable (right side)
  b.add('body', 'black', xf(box(0.022, 0.05, 0.1, 0.005, 2), [-R - 0.012, Y - 0.01, -0.04]));
  b.add('body', 'g_amber', xf(box(0.002, 0.004, 0.02, 0.001), [-R - 0.0235, Y + 0.008, -0.07]));
  b.add('body', 'rubber', hose([[-R - 0.01, Y - 0.03, 0.01], [-R - 0.006, Y - 0.05, 0.06], [-0.02, Y - R - 0.02, 0.1]], 0.003, 14, 5));
  // side optic (left)
  const ox = R + 0.036, oy = Y + 0.046;
  b.add('body', 'black', xf(box(0.044, 0.014, 0.05, 0.003), [R + 0.012, Y + 0.022, 0.05], [0, 0, 24]));
  const fr = (w, h, c) => fillet([[-w, -h], [w, -h], [w, h], [-w, h]], c), win = () => [fr(0.0158, 0.0175, 0.005).reverse()];
  b.add('body', 'steel', xf(section(fr(0.021, 0.0235, 0.007), 0.11, 0.0015, win()), [ox, oy, 0.005])); b.add('body', 'black', xf(section(fr(0.0225, 0.025, 0.007), 0.014, 0.0015, win()), [ox, oy, 0.108]));
  b.add('body', 'glass', xf(sbox(0.031, 0.034, 0.0008), [ox, oy, 0.114]));
  b.add('body', 'rubber', xf(latheZ([[0.0185, 0], [0.0215, 0.02], [0.0235, 0.035]], 22).rotateZ(0), [ox, oy, -0.03], [0, 0, 0]));
  b.add('body', 'g_amber', xf(sphere(0.0012, 6, 4), [ox, oy, 0.06]));
  b.add('body', 'g_amber', xf(box(0.0008, 0.006, 0.0006, 0.0002), [ox, oy - 0.007, 0.06]));
  for (const sx of [-1, 1]) b.add('body', 'g_amber', xf(box(0.006, 0.0008, 0.0006, 0.0002), [ox + sx * 0.007, oy, 0.06]));
  b.add('body', 'g_amber', xf(torusZ(0.0125, 0.0005, 24, 4), [ox, oy, 0.06]));
  b.add('body', 'rubber', xf(torusZ(0.0205, 0.003, 24, 7), [ox, oy, -0.03]));
  b.add('body', 'g_green', xf(box(0.002, 0.004, 0.012, 0.001), [ox + 0.0205, oy + 0.012, 0.03]));
  b.marker('sight', [ox, oy, 0.06]);
  b.marker('muzzle', [0, Y, 0.56]);
  // rocket (warhead protruding from the muzzle)
  const RZ = 0.6;
  b.node('rocket', 'body', [0, Y, RZ]);
  b.addG('rocket', 'olive', xf(latheZ([[0.0001, -0.2], [0.03, -0.2], [0.03, -0.06], [0.034, -0.05], [0.0001, -0.049]], 24), [0, Y, RZ]));
  // warhead = hammer head: octagonal neck, square block, polished striking face
  const sqr = (w, c) => fillet([[-w, -w], [w, -w], [w, w], [-w, w]], c); b.addG('rocket', 'red', xf(section(sqr(0.042, 0.016), 0.102, 0.008), [0, Y, RZ - 0.052])); b.addG('rocket', 'steel', xf(section(sqr(0.036, 0.014), 0.03, 0.005), [0, Y, RZ + 0.044])); b.addG('rocket', 'steelLight', xf(section(sqr(0.047, 0.016), 0.05, 0.008), [0, Y, RZ + 0.068])); b.addG('rocket', 'chrome', xf(section(sqr(0.04, 0.014), 0.006, 0.0025), [0, Y, RZ + 0.115]));
  b.addG('rocket', 'yellow', xf(section(sqr(0.0428, 0.0165), 0.01, 0.001), [0, Y, RZ + 0.012]));
  b.addG('rocket', 'black', xf(torusZ(0.043, 0.0025, 24, 4), [0, Y, RZ - 0.03]));
  b.markerG('rh', [0, 0, 0], 'body', [12, 0, 0]);
  const lhRest = [0, Y - R - 0.07, 0.25], lhRestR = [-8, 0, 0];
  b.markerG('lh', lhRest, 'body', lhRestR);
  const gun = b.build(decalMaterial('rl_hammer', ['RL-8 HAMMER', 'HEAT 84MM', 'SN 8-30006-H', '', '! BACKBLAST', '  DANGER'], '#ff8030'));

  // reload: tilt up/left, support hand brings a new rocket and seats it from the muzzle
  const pouch = [0.15, -0.3, 0.3];
  const hold = [0, 0, -0.05];
  const RPout = [0.12, -0.4, -0.2];
  const pre = [0, 0, 0.22];
  const reload = keyedReload({
    gunR: [[0, Z3], [0.18, [14, 26, -8]], [0.78, [14, 26, -8]], [0.84, [8, 14, -4]], [1, Z3]],
    gunP: [[0, Z3], [0.18, [0.06, -0.1, -0.12]], [0.8, [0.06, -0.1, -0.12]], [1, Z3]],
    rocketP: [[0, RPout], [0.4, RPout], [0.58, add(pre, [0, 0.02, 0.04])], [0.68, pre], [0.8, Z3]],
    rocketR: [[0, [40, 0, 0]], [0.4, [40, 0, 0]], [0.58, [-6, 0, 0]], [0.68, Z3]],
    rocketV: [[0, 0], [0.4, 1]],
    lhP: [[0, lhRest], [0.16, [0.08, -0.1, 0.3]], [0.4, pouch], [0.58, add([0, Y, RZ], add(add(pre, [0, 0.02, 0.04]), hold))], [0.68, add([0, Y, RZ], add(pre, hold))], [0.8, add([0, Y, RZ], hold)], [0.84, add([0, Y, RZ], add(hold, [0, -0.01, -0.02]))], [1, lhRest]],
    lhR: [[0, lhRestR], [0.4, [90, 0, 0]], [0.84, [90, 0, 0]], [1, lhRestR]],
    lhW: [[0, 0], [0.12, 1], [0.92, 1], [1, 0]],
  }, {});
  return {
    template: gun,
    spec: {
      length: 1.1,
      hands: {
        R: { marker: 'rh', opts: { a: 0.0165, b: 0.022, top: 0.026, trigger: toGrip([0, 0.022, 0.042], 12), thumb: 'side' } },
        L: { marker: 'lh', opts: { a: 0.0165, b: 0.017, top: 0.026, thumb: 'wrap', curl: 0.1 } },
      },
      hip: [0.22, -0.2, -0.36], hipRot: [3, 10, -2], adsDist: 0.18, shoulderR: [0.3, -0.5, -0.1], shoulderL: [-0.2, -0.6, -0.3],
      recoil: { kick: 0.1, rise: 0.08, roll: 0.03, side: 0.02 }, recoilK: 140,
      flash: { color: 0xff8030, scale: 2.2, time: 0.09 }, casing: null,
      reload,
      onUpdate(rig, dt, s) {
        if (!rig.reload.active && rig.nodes.rocket) rig.nodes.rocket.visible = (s.ammo ?? 1) > 0;
      },
    },
  };
}
