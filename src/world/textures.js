// Procedural world textures (DataTextures, generated once per theme and cached).
// Albedo textures pack roughness in alpha (rgb = sRGB albedo, a = roughness 0..1).
// Normal maps are derived from the same height field.
import * as THREE from 'three';
import { tfbm, tworley, tnoise2, clamp, smooth, lerp, rng } from './noise.js';

const cache = new Map();

function rgbOf(hex) { return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255]; }
function mixc(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

function dataTex(data, size, srgb) {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  t.userData.shared = true;
  return t;
}

/**
 * Generate an albedo(+rough) texture and a normal map from a per-pixel function.
 * fn(u, v, o) must set o.h (height 0..1), o.c ([r,g,b] 0..255 sRGB), o.r (roughness 0..1).
 */
function genSet(key, size, fn, normalStrength = 2) {
  if (cache.has(key)) return cache.get(key);
  const n = size * size;
  const H = new Float32Array(n);
  const col = new Uint8Array(n * 4);
  const o = { h: 0, c: [0, 0, 0], r: 1 };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    fn(x / size, y / size, o);
    H[i] = o.h;
    col[i * 4] = clamp(o.c[0], 0, 255); col[i * 4 + 1] = clamp(o.c[1], 0, 255); col[i * 4 + 2] = clamp(o.c[2], 0, 255);
    col[i * 4 + 3] = clamp(o.r * 255, 0, 255);
  }
  const nor = new Uint8Array(n * 4);
  const s = normalStrength * size / 256;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const xl = (x - 1 + size) % size, xr = (x + 1) % size, yu = (y - 1 + size) % size, yd = (y + 1) % size;
    const dx = (H[y * size + xr] - H[y * size + xl]) * s;
    const dy = (H[yd * size + x] - H[yu * size + x]) * s;
    const l = Math.hypot(dx, dy, 1);
    const i = (y * size + x) * 4;
    nor[i] = ((-dx / l) * 0.5 + 0.5) * 255; nor[i + 1] = ((dy / l) * 0.5 + 0.5) * 255; nor[i + 2] = ((1 / l) * 0.5 + 0.5) * 255; nor[i + 3] = 255;
  }
  const set = { map: dataTex(col, size, true), normal: dataTex(nor, size, false) };
  cache.set(key, set);
  return set;
}

// ------------------------------------------------------------------ floors (A = path, B = edge)
export function floorTextures(kind) {
  switch (kind) {
    case 'snow': return {
      a: genSet('snowA', 512, (u, v, o) => {
        const n = tfbm(u, v, 8, 5, 3), tr = tfbm(u, v, 32, 2, 9);
        const [f1] = tworley(u, v, 22, 5);
        o.h = n * 0.6 + tr * 0.25 + smooth(0.0, 0.3, f1) * 0.15;
        const dirt = smooth(0.55, 0.75, tfbm(u, v, 4, 4, 11));
        o.c = mixc(mixc([214, 224, 236], [180, 192, 206], n), [140, 136, 132], dirt * 0.55);
        o.r = 0.55 + n * 0.25 - dirt * 0.1;
      }, 3),
      b: genSet('snowB', 512, (u, v, o) => {
        const n = tfbm(u, v, 4, 5, 21), sp = tnoise2(u * 256, v * 256, 256, 4);
        o.h = n;
        o.c = mixc([236, 242, 250], [206, 220, 236], 1 - n);
        o.r = sp > 0.93 ? 0.15 : 0.7 + n * 0.2;
      }, 2),
    };
    case 'asphalt': return {
      a: genSet('asphA', 512, (u, v, o) => {
        const n = tfbm(u, v, 6, 5, 1), ag = tnoise2(u * 220, v * 220, 220, 2);
        const pud = smooth(0.56, 0.6, tfbm(u, v, 3, 4, 77));
        const [f1, f2] = tworley(u, v, 5, 8);
        const crack = 1 - smooth(0.0, 0.025, f2 - f1);
        o.h = (ag * 0.35 + n * 0.4) * (1 - pud) - crack * 0.3;
        const g = 34 + ag * 26 + n * 16 - crack * 14;
        o.c = mixc([g, g, g + 4], [18, 18, 24], pud * 0.85);
        o.r = lerp(0.62 + ag * 0.25, 0.1, pud);
      }, 2.5),
      b: genSet('asphB', 512, (u, v, o) => {
        const n = tfbm(u, v, 8, 4, 31);
        const gx = (u * 4) % 1, gy = (v * 4) % 1;
        const seam = Math.max(1 - smooth(0, 0.03, gx), 1 - smooth(0, 0.03, gy));
        const tile = tnoise2(Math.floor(u * 4) + 0.5, Math.floor(v * 4) + 0.5, 4, 5);
        const pud = smooth(0.6, 0.64, tfbm(u, v, 4, 3, 55));
        o.h = (1 - seam) * 0.6 + n * 0.3;
        const g = 70 + tile * 22 + n * 20 - seam * 40;
        o.c = mixc([g, g, g + 6], [30, 30, 38], pud * 0.7);
        o.r = lerp(0.7 + n * 0.2, 0.08, Math.max(pud, seam * 0.3));
      }, 2),
    };
    case 'metal': return {
      a: genSet('metalA', 512, (u, v, o) => {
        // big deck plates (2x2 per tile) with diamond tread + bolts + rust
        const pu = (u * 2) % 1, pv = (v * 2) % 1;
        const seam = Math.max(1 - smooth(0, 0.012, Math.min(pu, 1 - pu)), 1 - smooth(0, 0.012, Math.min(pv, 1 - pv)));
        const du = u * 48, dv = v * 48;
        const cu = Math.floor(du), cv = Math.floor(dv), fu = du - cu - 0.5, fv = dv - cv - 0.5;
        const sg = (cu + cv) % 2 === 0 ? 1 : -1;
        const ra = (fu + sg * fv) * 0.7071, rb = (fu - sg * fv) * 0.7071;
        const dia = 1 - smooth(0.7, 1.0, Math.hypot(ra / 0.36, rb / 0.09));
        const tread = 0;
        const bx = Math.min(pu, 1 - pu), by = Math.min(pv, 1 - pv);
        const bolt = (bx < 0.05 && by < 0.05) ? 1 - smooth(0.006, 0.012, Math.hypot(bx - 0.025, by - 0.025)) : 0;
        const rust = smooth(0.5, 0.72, tfbm(u, v, 4, 5, 9));
        const n = tfbm(u, v, 16, 3, 2);
        o.h = dia * 0.5 + bolt * 0.7 - seam * 0.6 + tread;
        const g = 62 + n * 26 + dia * 22 - seam * 30;
        o.c = mixc([g, g * 0.98, g * 0.96], [92, 50, 30], rust * 0.8);
        o.r = lerp(0.42 - dia * 0.12, 0.85, rust);
      }, 3),
      b: genSet('metalB', 512, (u, v, o) => {
        // open grating with dark void below
        const gu = (u * 48) % 1, gv = (v * 24) % 1;
        const bar = Math.max(1 - smooth(0.12, 0.2, Math.min(gu, 1 - gu)), 1 - smooth(0.08, 0.14, Math.min(gv, 1 - gv)));
        const rust = smooth(0.45, 0.7, tfbm(u, v, 4, 5, 19));
        const soot = tfbm(u, v, 8, 4, 3);
        o.h = bar;
        const g = 20 + bar * (60 + soot * 24);
        o.c = mixc([g, g * 0.97, g * 0.94], [80 * bar + 10, 42 * bar + 8, 26 * bar + 6], rust * 0.7);
        o.r = bar > 0.5 ? lerp(0.45, 0.85, rust) : 0.95;
      }, 4),
    };
    case 'grass': return {
      a: genSet('dirtA', 512, (u, v, o) => {
        const n = tfbm(u, v, 6, 5, 5);
        const [f1, , id] = tworley(u, v, 36, 3);
        const peb = smooth(0.34, 0.1, f1) * (id > 0.8 ? 1 : 0);
        const wet = smooth(0.55, 0.7, tfbm(u, v, 3, 4, 41));
        const rut = tfbm(u, v, 20, 2, 8);
        o.h = n * 0.5 + peb * 0.3 + rut * 0.2;
        o.c = mixc(mixc([112, 84, 58], [78, 58, 40], n), [120, 110, 96], peb * 0.5);
        o.c = mixc(o.c, [52, 40, 30], wet * 0.6);
        o.r = lerp(0.9, 0.35, wet) - peb * 0.1;
      }, 2.2),
      b: genSet('grassB', 512, (u, v, o) => {
        const n = tfbm(u, v, 5, 5, 8);
        const bl = tnoise2(u * 160, v * 40, 160, 3) * 0.6 + tnoise2(u * 90, v * 200, 90, 6) * 0.4;
        const clump = smooth(0.4, 0.7, tfbm(u, v, 10, 3, 14));
        const dry = smooth(0.6, 0.78, tfbm(u, v, 3, 3, 23));
        const dark = smooth(0.35, 0.6, tfbm(u, v, 2, 3, 31));
        o.h = bl * 0.6 + clump * 0.4;
        let c = mixc([34, 58, 22], [78, 112, 40], bl * 0.6 + clump * 0.4);
        c = mixc(c, [22, 38, 16], (1 - dark) * 0.5);
        o.c = mixc(c, [104, 100, 56], dry * 0.3);
        o.r = 0.8 + bl * 0.15;
      }, 2.5),
    };
    case 'sand': default: return {
      a: genSet('sandA', 512, (u, v, o) => {
        const n = tfbm(u, v, 6, 5, 2);
        const [f1, , id] = tworley(u, v, 40, 6);
        const peb = smooth(0.32, 0.12, f1) * (id > 0.86 ? 1 : 0);
        const track = tfbm(u, v, 24, 2, 7);
        const rip = Math.sin((v * 24 + tfbm(u, v, 3, 3, 4) * 5) * Math.PI * 2) * 0.5 + 0.5;
        o.h = n * 0.45 + peb * 0.25 + track * 0.1 + rip * 0.2;
        o.c = mixc(mixc([200, 154, 104], [168, 118, 76], n), [140, 104, 76], peb * 0.5);
        o.r = 0.9 - peb * 0.1;
      }, 2.2),
      b: genSet('sandB', 512, (u, v, o) => {
        const warp = tfbm(u, v, 3, 3, 4);
        const rip = Math.sin((v * 40 + warp * 6 + tnoise2(u * 8, v * 8, 8, 2) * 1.2) * Math.PI * 2) * 0.5 + 0.5;
        const n = tfbm(u, v, 8, 4, 12);
        o.h = Math.pow(rip, 1.6) * 0.7 + n * 0.3;
        o.c = mixc([214, 168, 112], [182, 128, 80], (1 - rip) * 0.5 + n * 0.4);
        o.r = 0.95;
      }, 2.2),
    };
  }
}

// ------------------------------------------------------------------ cliffs / walls (triplanar side + top)
export function terrainTextures(kind) {
  switch (kind) {
    case 'ice': return {
      side: genSet('iceSide', 512, (u, v, o) => {
        const [f1, f2, id] = tworley(u, v * 0.5 + 0.13, 6, 4);
        const crack = 1 - smooth(0, 0.04, f2 - f1);
        const n = tfbm(u, v, 6, 5, 3);
        const band = smooth(0.35, 0.65, tnoise2(u * 2, v * 10, 2, 5));
        o.h = n;
        o.c = mixc(mixc([120, 158, 196], [196, 224, 244], id * 0.6 + n * 0.4), [70, 96, 130], band * 0.35);
        o.c = mixc(o.c, [236, 246, 255], crack * 0.6);
        o.r = 0.18 + n * 0.25 + crack * 0.3;
      }),
      top: floorTextures('snow').b,
    };
    case 'concrete': return {
      side: genSet('concSide', 512, (u, v, o) => {
        const pu = (u * 4) % 1, pv = (v * 4) % 1;
        const seam = Math.max(1 - smooth(0, 0.012, Math.min(pu, 1 - pu)), 1 - smooth(0, 0.012, Math.min(pv, 1 - pv)));
        const tie = (Math.abs(pu - 0.5) < 0.25 && Math.abs(pv - 0.5) < 0.25) ? 1 - smooth(0.008, 0.016, Math.hypot(((pu * 2) % 0.5) - 0.25, ((pv * 2) % 0.5) - 0.25)) : 0;
        const n = tfbm(u, v, 8, 5, 6);
        const streak = smooth(0.5, 0.85, tnoise2(u * 64, v * 3, 64, 3)) * smooth(0.3, 0.9, tfbm(u, v, 4, 3, 8));
        const moss = smooth(0.58, 0.74, tfbm(u, v, 5, 5, 44));
        o.h = n * 0.4 - seam * 0.5 - tie * 0.3;
        const g = 150 + n * 40 - seam * 50 - tie * 40 - streak * 55;
        o.c = mixc([g, g * 0.99, g * 0.94], [62, 88, 44], moss * 0.75);
        o.r = 0.88 - streak * 0.1;
      }),
      top: floorTextures('grass').b,
    };
    case 'industrial': return {
      side: genSet('corrugated', 512, (u, v, o) => {
        const rib = Math.sin(u * 64 * Math.PI * 2) * 0.5 + 0.5;
        const pv = (v * 2) % 1;
        const seam = 1 - smooth(0, 0.01, Math.min(pv, 1 - pv));
        const rust = smooth(0.5, 0.75, tfbm(u, v, 4, 5, 13) + (1 - v) * 0.0);
        const soot = smooth(0.3, 0.9, tfbm(u * 1, v, 3, 4, 2));
        const g = 70 + rib * 40 - seam * 40 - soot * 30;
        o.h = rib;
        o.c = mixc([g * 0.92, g * 0.96, g], [110, 56, 30], rust * 0.75);
        o.r = lerp(0.45, 0.9, rust);
      }),
      top: floorTextures('metal').b,
    };
    case 'canyon': default: return {
      side: genSet('strata', 512, (u, v, o) => {
        // horizontal strata bands (v = height), eroded by noise
        const w = tfbm(u, v, 4, 4, 2) * 0.12;
        const vv = v + w;
        const layer = tnoise2(0.5, vv * 14, 14, 9);
        const layer2 = tnoise2(0.5, vv * 41, 41, 3);
        const pal = [[150, 70, 38], [196, 112, 62], [222, 170, 112], [120, 60, 36], [178, 96, 52], [232, 196, 146]];
        const li = Math.floor(layer * pal.length) % pal.length;
        let c = mixc(pal[li], pal[(li + 1) % pal.length], smooth(0.3, 0.7, layer2) * 0.35);
        const fine = 1 - smooth(0, 0.08, Math.abs(((vv * 41) % 1) - 0.5) * 2 - 0.9);
        const n = tfbm(u, v, 10, 4, 5);
        const streak = smooth(0.6, 0.95, tnoise2(u * 32, v * 3, 32, 6)) * smooth(0.4, 0.8, tfbm(u, v, 4, 3, 21));
        c = mixc(c, [70, 36, 24], fine * 0.25 + streak * 0.14);
        o.h = n * 0.6 + layer2 * 0.4;
        o.c = mixc(c, [255, 230, 200], (n - 0.5) * 0.25);
        o.r = 0.86 + n * 0.1;
      }),
      top: floorTextures('sand').b,
    };
  }
}

// ------------------------------------------------------------------ building facades (city)
/** Facade albedo + emissive window map. Tile = 6 windows x 6 floors. */
export function facadeTextures(variant) {
  const key = `facade${variant}`;
  if (cache.has(key)) return cache.get(key);
  const size = 512, n = size * size;
  const col = new Uint8Array(n * 4), emi = new Uint8Array(n * 4);
  const R = rng(`facade${variant}`);
  const cols = 6, rows = 6;
  const lit = [], tint = [];
  const warm = [[255, 190, 120], [240, 214, 176], [170, 205, 240], [230, 150, 200], [140, 230, 210]];
  for (let i = 0; i < cols * rows; i++) { lit.push(R() < 0.34 ? R() * 0.55 + 0.25 : 0); tint.push(R() < 0.85 ? warm[R() < 0.6 ? 0 : (R() < 0.6 ? 1 : 2)] : warm[3 + Math.floor(R() * 2)]); }
  const base = [[46, 44, 58], [60, 54, 50], [34, 40, 52], [70, 66, 72]][variant % 4];
  const frameW = [0.18, 0.12, 0.26, 0.1][variant % 4];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    const cx = Math.floor(u * cols), cy = Math.floor(v * rows);
    const fu = u * cols - cx, fv = v * rows - cy;
    const inWin = fu > frameW && fu < 1 - frameW && fv > 0.22 && fv < 0.85;
    const nse = tfbm(u, v, 8, 3, variant);
    const i = (y * size + x) * 4;
    let c = [base[0] + nse * 20, base[1] + nse * 20, base[2] + nse * 20];
    if (!inWin && (fv < 0.12)) c = [c[0] * 0.7, c[1] * 0.7, c[2] * 0.7];
    if (variant === 1 && !inWin && Math.abs(fu - 0.5) > 0.47) c = [c[0] * 1.3, c[1] * 1.25, c[2] * 1.2];
    let e = [0, 0, 0], r = 0.75;
    if (inWin) {
      const L = lit[cy * cols + cx];
      const blind = ((fv * 18) % 1) < 0.25 && L > 0 && ((cx + cy) % 3 === 0);
      c = [20, 24, 32];
      r = 0.08;
      if (L > 0) {
        const t = tint[cy * cols + cx];
        const wy = (fv - 0.22) / 0.63, wx = (fu - frameW) / (1 - 2 * frameW);
        const grad = (0.55 + 0.45 * wy) * (0.75 + 0.25 * Math.sin(wx * Math.PI));
        const furn = wy < 0.35 && tnoise2(cx * 7 + wx * 6, cy * 5, 64, variant + 3) > 0.55 ? 0.35 : 1;
        const k = L * grad * furn * (blind ? 0.4 : 1);
        e = [t[0] * k, t[1] * k, t[2] * k];
        c = [t[0] * 0.3, t[1] * 0.3, t[2] * 0.3];
      }
    }
    col[i] = c[0]; col[i + 1] = c[1]; col[i + 2] = c[2]; col[i + 3] = r * 255;
    emi[i] = e[0]; emi[i + 1] = e[1]; emi[i + 2] = e[2]; emi[i + 3] = 255;
  }
  const set = { map: dataTex(col, size, true), emissive: dataTex(emi, size, true) };
  cache.set(key, set);
  return set;
}

// ------------------------------------------------------------------ canvas helpers (signs, decals)
const canvasCache = new Map();
export function canvasTex(key, w, h, draw, srgb = true) {
  if (canvasCache.has(key)) return canvasCache.get(key);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  t.userData.shared = true;
  canvasCache.set(key, t);
  return t;
}

/** Neon sign atlas: 4 x 4 cells of original made-up signage, white glyphs on black (tinted by material). */
export const NEON_WORDS = ['VOLTA', 'NOODL', 'OPEN', 'HOTEL', 'ZEN', 'BAR', '24H', 'KIRO', 'LUX', 'SYNTH', 'RAMEN', 'DOJO', 'ARC', 'PAWN', 'TECH', 'OK'];
export function neonAtlas() {
  return canvasTex('neonAtlas', 1024, 1024, (g, w) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, w);
    const cs = w / 4;
    NEON_WORDS.forEach((word, i) => {
      const x = (i % 4) * cs, y = Math.floor(i / 4) * cs;
      g.save();
      g.translate(x + cs / 2, y + cs / 2);
      g.strokeStyle = '#fff'; g.fillStyle = '#fff';
      g.lineWidth = 7; g.lineJoin = 'round';
      // tube border
      g.strokeRect(-cs * 0.44, -cs * 0.3, cs * 0.88, cs * 0.6);
      g.font = `bold ${Math.floor(cs * (word.length > 4 ? 0.2 : 0.3))}px sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 5;
      g.strokeText(word, 0, 0);
      g.globalAlpha = 0.35; g.fillText(word, 0, 0); g.globalAlpha = 1;
      g.restore();
    });
  });
}

/** Simple hazard stripe canvas texture (black/yellow). */
export function hazardTex() {
  return canvasTex('worldHazard', 128, 128, (g, s) => {
    g.fillStyle = '#d8a414'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#16161a';
    for (let i = -s; i < s * 2; i += s / 2) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + s / 4, 0); g.lineTo(i + s / 4 - s, s); g.lineTo(i - s, s); g.closePath(); g.fill(); }
  });
}

/** Soft round sprite (for smoke / glow billboards). */
export function softSprite() {
  return canvasTex('softSprite', 128, 128, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  });
}
