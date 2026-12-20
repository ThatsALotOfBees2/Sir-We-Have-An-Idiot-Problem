// Alpha-tested foliage cards (replaces the old faceted foliage blobs): procedural leaf / needle
// spray atlases drawn once on a canvas, card-cluster geometry with "spherical" normals (soft,
// volumetric canopy shading the way game foliage is lit) and the shared card materials.
// Everything is cached per page (textures) or per world (materials, via matLib).
import * as THREE from 'three';
import { canvasTex } from './textures.js';
import { rng } from './noise.js';

// ------------------------------------------------------------------ textures
/** 2x2 atlas of broad-leaf sprays (twig + ~40 leaves each), alpha cut-out. */
export function leafAtlas() {
  return canvasTex('foliage-leaf-atlas', 512, 512, (g, W) => {
    g.clearRect(0, 0, W, W);
    const cs = W / 2;
    for (let cell = 0; cell < 4; cell++) {
      const R = rng(`leafcell${cell}`);
      const ox = (cell % 2) * cs, oy = Math.floor(cell / 2) * cs;
      g.save(); g.beginPath(); g.rect(ox, oy, cs, cs); g.clip();
      // twigs from the bottom centre fanning upward
      const twigs = [];
      for (let t = 0; t < 4; t++) {
        const a = -Math.PI / 2 + (t - 1.5) * 0.42 + R.range(-0.12, 0.12);
        const L = cs * R.range(0.55, 0.78);
        twigs.push({ x0: ox + cs / 2, y0: oy + cs * 0.98, a, L });
        g.strokeStyle = '#3a2c1c'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(ox + cs / 2, oy + cs * 0.98);
        g.quadraticCurveTo(ox + cs / 2 + Math.cos(a) * L * 0.5 + R.range(-8, 8), oy + cs * 0.98 + Math.sin(a) * L * 0.5, ox + cs / 2 + Math.cos(a) * L, oy + cs * 0.98 + Math.sin(a) * L);
        g.stroke();
      }
      // leaves along the twigs (back to front: darker first)
      const leaves = [];
      for (const tw of twigs) {
        for (let k = 0; k < 11; k++) {
          const t = 0.25 + (k / 11) * 0.8;
          const x = tw.x0 + Math.cos(tw.a) * tw.L * t, y = tw.y0 + Math.sin(tw.a) * tw.L * t;
          const side = k % 2 ? 1 : -1;
          leaves.push({ x, y, a: tw.a + side * R.range(0.5, 1.1), s: cs * R.range(0.07, 0.11) * (1.15 - t * 0.35), shade: R() });
        }
      }
      leaves.sort((p, q) => p.shade - q.shade);
      for (const lf of leaves) {
        const h = 72 + lf.shade * 22 + R.range(-8, 8), sat = 18 + R() * 20, lig = 14 + lf.shade * 18 + R() * 5;
        g.save(); g.translate(lf.x, lf.y); g.rotate(lf.a + Math.PI / 2);
        const L = lf.s * 2.2, Wd = lf.s * 0.85;
        const gr = g.createLinearGradient(-Wd, 0, Wd, 0);
        gr.addColorStop(0, `hsl(${h}, ${sat}%, ${lig * 0.8}%)`); gr.addColorStop(0.5, `hsl(${h}, ${sat}%, ${lig * 1.1}%)`); gr.addColorStop(1, `hsl(${h}, ${sat}%, ${lig * 0.75}%)`);
        g.fillStyle = gr;
        g.beginPath(); g.moveTo(0, 0);
        g.bezierCurveTo(Wd, -L * 0.25, Wd * 0.8, -L * 0.75, 0, -L);
        g.bezierCurveTo(-Wd * 0.8, -L * 0.75, -Wd, -L * 0.25, 0, 0);
        g.fill();
        g.strokeStyle = `hsla(${h + 10}, ${sat}%, ${lig * 1.5}%, 0.55)`; g.lineWidth = 0.8;
        g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -L * 0.92); g.stroke();
        g.restore();
      }
      g.restore();
    }
  });
}

/** 1x2 atlas of conifer branch sprays, base at u=0, tip at u=1. Row 0 plain, row 1 snow-laden. */
export function needleAtlas() {
  return canvasTex('foliage-needle-atlas', 512, 256, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    const ch = H / 2;
    for (let row = 0; row < 2; row++) {
      const R = rng(`needles${row}`);
      const oy = row * ch, cy = oy + ch / 2;
      g.save(); g.beginPath(); g.rect(0, oy, W, ch); g.clip();
      // main twig + side twigs
      const twigs = [{ x0: 0, y0: cy, x1: W * 0.97, y1: cy + R.range(-4, 4) }];
      for (let i = 0; i < 9; i++) {
        const t = 0.12 + i * 0.09, x0 = W * t, side = i % 2 ? 1 : -1;
        const L = W * (0.2 - t * 0.13);
        twigs.push({ x0, y0: cy, x1: x0 + L * 0.85, y1: cy + side * ch * R.range(0.25, 0.4) * (1 - t * 0.6) });
      }
      for (const tw of twigs) { g.strokeStyle = '#33281c'; g.lineWidth = tw === twigs[0] ? 3 : 1.6; g.beginPath(); g.moveTo(tw.x0, tw.y0); g.lineTo(tw.x1, tw.y1); g.stroke(); }
      // needles
      for (const tw of twigs) {
        const len = Math.hypot(tw.x1 - tw.x0, tw.y1 - tw.y0), n = Math.floor(len / 2.2);
        const ang = Math.atan2(tw.y1 - tw.y0, tw.x1 - tw.x0);
        for (let k = 0; k < n; k++) {
          const t = k / n, x = tw.x0 + (tw.x1 - tw.x0) * t, y = tw.y0 + (tw.y1 - tw.y0) * t;
          for (const side of [-1, 1]) {
            const a = ang + side * R.range(0.55, 0.95), nl = R.range(9, 15) * (1 - t * 0.35);
            const lig = 12 + R() * 14;
            g.strokeStyle = `hsl(${118 + R.range(-14, 10)}, ${24 + R() * 18}%, ${lig}%)`; g.lineWidth = 1.3;
            g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * nl, y + Math.sin(a) * nl); g.stroke();
          }
        }
      }
      if (row === 1) {
        // snow clumps resting on the spray (soft white blobs, slightly blue in the shadowed lower edge)
        for (let i = 0; i < 70; i++) {
          const t = R.range(0.05, 0.92), x = W * t, y = cy + R.range(-ch * 0.3, ch * 0.3) * (1 - t * 0.5);
          const r = R.range(4, 11) * (1 - t * 0.4);
          const gr = g.createRadialGradient(x, y - r * 0.3, r * 0.1, x, y, r);
          gr.addColorStop(0, 'rgba(250,252,255,1)'); gr.addColorStop(0.7, 'rgba(226,234,244,0.95)'); gr.addColorStop(1, 'rgba(200,214,232,0)');
          g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r * 1.4, r, 0, 0, Math.PI * 2); g.fill();
        }
      }
      g.restore();
    }
  });
}

/** Bark: vertical fissured albedo (tiles in u around the trunk, v along it). */
export function barkTexture() {
  const t = canvasTex('foliage-bark', 256, 512, (g, W, H) => {
    const R = rng('bark');
    g.fillStyle = '#5a4a3a'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '30,22,16' : '120,104,88'},${R.range(0.05, 0.2)})`; g.fillRect(R() * W, R() * H, R.range(2, 10), R.range(10, 60)); }
    for (let i = 0; i < 26; i++) {
      let x = R() * W; const w = R.range(2, 5);
      g.strokeStyle = `rgba(20,14,10,${R.range(0.5, 0.85)})`; g.lineWidth = w;
      g.beginPath(); g.moveTo(x, 0);
      for (let y = 0; y <= H; y += 16) { x += R.range(-5, 5); g.lineTo(x, y); }
      g.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ------------------------------------------------------------------ materials
/** Alpha-cut card material (double sided). `onSway` lets matLib add its wind sway. */
export function cardMaterial(map, { color = 0xffffff, rough = 0.72, alphaTest = 0.42 } = {}) {
  const m = new THREE.MeshStandardMaterial({ map, color, roughness: rough, metalness: 0, alphaTest, side: THREE.DoubleSide, envMapIntensity: 0.8 });
  // thin leaves transmit light: back-lit faces keep some of the light instead of going black
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  #ifdef DOUBLE_SIDED
    reflectedLight.indirectDiffuse *= faceDirection < 0.0 ? 1.25 : 1.0;
  #endif`);
  };
  m.customProgramCacheKey = () => 'foliageCard';
  return m;
}

// ------------------------------------------------------------------ geometry
const _p = new THREE.Vector3(), _n = new THREE.Vector3(), _t = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _up = new THREE.Vector3();

function pushQuad(pos, nor, uv, corners, normals, uvq) {
  const idx = [0, 1, 2, 0, 2, 3];
  for (const i of idx) { pos.push(corners[i].x, corners[i].y, corners[i].z); nor.push(normals[i].x, normals[i].y, normals[i].z); uv.push(uvq[i * 2], uvq[i * 2 + 1]); }
}
function toGeo(pos, nor, uv) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/**
 * Leaf-card cluster (broad-leaf canopy chunk): n cards of ~size metres scattered in an ellipsoid
 * (radius r, y squashed) around (cx, cy, cz). Normals blend the card normal with the radial
 * direction so the cluster shades like a soft volume. Uses a 2x2 atlas cell per card.
 */
export function leafCluster(r, n, size, seed, cx = 0, cy = 0, cz = 0, { squash = 0.72 } = {}) {
  const R = rng(seed);
  const pos = [], nor = [], uv = [];
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const normals = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < n; i++) {
    // point in the ellipsoid, biased to the shell (cards inside are never seen)
    _n.set(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1);
    if (_n.lengthSq() < 1e-4) _n.set(0, 1, 0);
    _n.normalize();
    const d = r * (0.45 + 0.55 * Math.cbrt(R()));
    _p.set(cx + _n.x * d, cy + _n.y * d * squash, cz + _n.z * d);
    // card faces outward-ish, hangs roughly upright
    _c.copy(_n).add(_t.set(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(1.2)).normalize();
    _up.set(R.range(-0.3, 0.3), 1, R.range(-0.3, 0.3)).normalize();
    _t.crossVectors(_up, _c); if (_t.lengthSq() < 1e-4) _t.set(1, 0, 0); _t.normalize();
    _b.crossVectors(_c, _t).normalize();
    const s = size * R.range(0.75, 1.25) * 0.5;
    corners[0].copy(_p).addScaledVector(_t, -s).addScaledVector(_b, -s);
    corners[1].copy(_p).addScaledVector(_t, s).addScaledVector(_b, -s);
    corners[2].copy(_p).addScaledVector(_t, s).addScaledVector(_b, s);
    corners[3].copy(_p).addScaledVector(_t, -s).addScaledVector(_b, s);
    for (let k = 0; k < 4; k++) {
      normals[k].set(corners[k].x - cx, (corners[k].y - cy) / squash, corners[k].z - cz).normalize().multiplyScalar(0.7).addScaledVector(_c, 0.3);
      normals[k].y += 0.25; normals[k].normalize();
    }
    const cell = Math.floor(R() * 4), u0 = (cell % 2) * 0.5, v0 = Math.floor(cell / 2) * 0.5;
    const flip = R() < 0.5;
    // canvas y runs down; texture v runs up -> cell row index maps to v = 1 - row
    const va = 1 - v0 - 0.5, vb = 1 - v0;
    const ua = flip ? u0 + 0.5 : u0, ub = flip ? u0 : u0 + 0.5;
    pushQuad(pos, nor, uv, corners, normals, [ua, va, ub, va, ub, vb, ua, vb]);
  }
  return toGeo(pos, nor, uv);
}

/**
 * Conifer crown: tiers of drooping branch cards around a trunk of height H (branches from
 * y0 = H*0.16 to the top). snow: use the snow-laden atlas row.
 */
export function pineCrown(H, seed, { snow = false, radius = 0.27 } = {}) {
  const R = rng(seed);
  const pos = [], nor = [], uv = [];
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const normals = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const tiers = Math.round(H * 1.1);
  const va = snow ? 0 : 0.5, vb = snow ? 0.5 : 1;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const y = H * (0.16 + t * 0.8);
    const L = Math.max(0.5, (1 - t) * H * radius + 0.35) * R.range(0.85, 1.15);
    const nb = Math.max(4, Math.round(5 + (1 - t) * 6));
    const a0 = R() * Math.PI * 2;
    for (let j = 0; j < nb; j++) {
      const a = a0 + (j / nb) * Math.PI * 2 + R.range(-0.2, 0.2);
      const dx = Math.cos(a), dz = Math.sin(a);
      const droop = R.range(0.25, 0.5) * (0.6 + (1 - t) * 0.6);
      const w = L * R.range(0.45, 0.6);
      _p.set(0, y, 0);
      _c.set(dx * L, y - droop * L, dz * L);           // tip
      _t.set(-dz, 0, dx);                                 // across the branch
      const tilt = R.range(-0.25, 0.25);
      corners[0].copy(_p).addScaledVector(_t, -w * 0.12);
      corners[1].copy(_c).addScaledVector(_t, -w * 0.5).setY(_c.y + tilt * w);
      corners[2].copy(_c).addScaledVector(_t, w * 0.5).setY(_c.y - tilt * w);
      corners[3].copy(_p).addScaledVector(_t, w * 0.12);
      // normals: mostly up + outward (snow-laden boughs catch the sky)
      for (let k = 0; k < 4; k++) normals[k].set(corners[k].x * 0.6, 1.0, corners[k].z * 0.6).normalize();
      // u: 0 at the trunk, 1 at the tip; v across
      pushQuad(pos, nor, uv, corners, normals, [0, va, 1, va, 1, vb, 0, vb]);
    }
  }
  return toGeo(pos, nor, uv);
}
