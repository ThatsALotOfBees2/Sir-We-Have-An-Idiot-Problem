// Gun towers: minigun (rotary, spin-up). Reference implementation for the tower kit.
import { towerRig, TAU, rbox, box, cyl, sphere, torus, lathe, plate, tube, prism } from './towerKit.js';

export function tower_minigun() {
  return towerRig('minigun', (T) => {
    // yoke
    T.parts(T.yaw, (P) => {
      P.add('gunmetal', cyl(0.3, 0.34, 0.1, 20), { p: [0, 0.05, 0] });
      for (const sx of [-1, 1]) P.add('olive', prism([[-0.16, 0], [0.16, 0], [0.1, 0.36], [-0.08, 0.38]], 0.06, 0.012), { p: [sx * 0.27, 0.08, 0], r: [0, Math.PI / 2, 0] });
      P.add('steel', cyl(0.04, 0.04, 0.62, 10), { p: [0, 0.32, 0], r: [0, 0, Math.PI / 2] });
      P.add('dark', rbox(0.2, 0.18, 0.24, 0.02), { p: [0, 0.16, -0.22] });
    });
    T.pitch.position.y = 0.32;
    // receiver + ammo drum
    T.parts(T.pitch, (P) => {
      P.add('olive', rbox(0.34, 0.3, 0.5, 0.04), { p: [0, 0, -0.05] });
      P.add('dark', rbox(0.3, 0.06, 0.36, 0.02), { p: [0, 0.17, -0.08] });
      P.add('gunmetal', cyl(0.17, 0.17, 0.26, 18), { p: [-0.32, -0.02, -0.08], r: [0, 0, Math.PI / 2] });
      P.add('hazard', cyl(0.172, 0.172, 0.05, 18), { p: [-0.32, -0.02, -0.08], r: [0, 0, Math.PI / 2], uv: 0.2 });
      P.add('gunmetal', tube([[-0.24, 0.06, 0.0], [-0.15, 0.14, 0.05], [-0.06, 0.1, 0.1]], 0.035, 8, 6));
      P.add('tan', plate(0.5, 0.38, 0.03, 0.08), { p: [0, 0.05, 0.22], r: [-0.12, 0, 0] });
    });
    // Mk II: shoulder armour + side sensor
    T.parts(T.pitch, (P) => {
      for (const sx of [-1, 1]) P.add('plate', plate(0.16, 0.36, 0.04, 0.05), { p: [sx * 0.21, 0.04, 0.0], r: [0, sx * 0.25, 0] });
      P.add('plate', rbox(0.38, 0.05, 0.4, 0.02), { p: [0, 0.21, -0.06] });
      P.add('accentPaint', box(0.3, 0.02, 0.06), { p: [0, 0.24, 0.08] });
    }, { minTier: 2 });
    // Mk IV+: second drum on the other side
    T.parts(T.pitch, (P) => {
      P.add('plate', cyl(0.17, 0.17, 0.26, 18), { p: [0.32, -0.02, -0.08], r: [0, 0, Math.PI / 2] });
      P.add('accentPaint', cyl(0.175, 0.175, 0.04, 18), { p: [0.32, -0.02, -0.08], r: [0, 0, Math.PI / 2] });
    }, { minTier: 4 });
    T.glowMesh(T.pitch, cyl(0.03, 0.03, 0.02, 12), 'accent', { p: [0.1, 0.12, 0.26], r: [Math.PI / 2, 0, 0], name: 'eye' });
    // rotary barrel cluster (spins); 6 barrels, Mk III+ 8 barrels with a cooling shroud
    const rot = T.group(T.kick, 'rotor', { p: [0, 0, 0.28] });
    T.parts(rot, (P) => {
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; P.add('gunmetal', cyl(0.024, 0.024, 0.9, 8), { p: [Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0.45], r: [Math.PI / 2, 0, 0] }); }
      for (const z of [0.12, 0.5, 0.86]) P.add('steel', cyl(0.11, 0.11, 0.03, 16), { p: [0, 0, z], r: [Math.PI / 2, 0, 0] });
      P.add('dark', cyl(0.045, 0.045, 0.95, 10), { p: [0, 0, 0.47], r: [Math.PI / 2, 0, 0] });
    }, { maxTier: 2 });
    T.parts(rot, (P) => {
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; P.add('gunmetal', cyl(0.024, 0.024, 1.05, 8), { p: [Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0.52], r: [Math.PI / 2, 0, 0] }); }
      P.add('plate', cyl(0.14, 0.14, 0.42, 16, true), { p: [0, 0, 0.3], r: [Math.PI / 2, 0, 0] });
      for (const z of [0.6, 0.95]) P.add('steel', cyl(0.125, 0.125, 0.03, 16), { p: [0, 0, z], r: [Math.PI / 2, 0, 0] });
      P.add('dark', cyl(0.05, 0.05, 1.1, 10), { p: [0, 0, 0.55], r: [Math.PI / 2, 0, 0] });
    }, { minTier: 3 });
    T.glowMesh(rot, torus(0.142, 0.012, 4, 24), 'accent', { p: [0, 0, 0.42], minTier: 3, name: 'shroudGlow' });
    // Mk V: plasma heat sinks glowing on the shroud
    T.parts(rot, (P) => { for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; P.add('core', box(0.02, 0.02, 0.3), { p: [Math.cos(a) * 0.145, Math.sin(a) * 0.145, 0.3] }); } }, { minTier: 5 });
    T.muzzle(T.kick, [0, 0, 1.4]);
    return {
      update(dt, s, R) { R.nodes.rotor.rotation.z += dt * (R.firing ? 26 : 1.5) * (s.spin ?? 1); },
    };
  }, { base: 'plinth', radius: 0.62, recoil: 0.03, pitchY: 0.32 });
}
