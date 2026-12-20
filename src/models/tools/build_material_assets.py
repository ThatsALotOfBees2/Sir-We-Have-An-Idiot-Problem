#!/usr/bin/env python3
"""Build-time pipeline for the MODEL material packs (robots, props, weapons, gloves). Not part of the bundle.

Downloads CC0 PBR sets from Poly Haven (dl.polyhaven.org) and packs them into small
channel-packed WebP textures in public/assets/mat/ that src/models/materials.js
(surface layer) samples:

  hard_d_1k.webp  R painted-metal albedo detail (luminance / mean * 0.5)
                  G bare-steel albedo detail     (luminance / mean * 0.5)
                  B rust mask (0..1, from the orange of a rusty steel scan)
  hard_n_1k.webp  RG painted-metal normal xy (OpenGL, z reconstructed), B chip/wear noise (tileable fBm)
  hard_r_1k.webp  R painted-metal roughness, G steel roughness, B combined AO
  poly_d_1k.webp  R grain albedo detail, G roughness, B AO          (polymer / rubber / glove leather)
  poly_n_1k.webp  RG grain normal xy, B wear noise
  fabric_d_1k.webp / fabric_n_1k.webp  same layout, woven fabric (sleeves, soldier cloth, straps)

No alpha channels are used (premultiplied-alpha decoding would corrupt packed data in some browsers).

Usage:  python3 -I src/models/tools/build_material_assets.py [--cache DIR]
Requires numpy + Pillow (WebP). Writes public/assets/mat/{*.webp, CREDITS.md} and appends a
section to public/assets/CREDITS.md (idempotent).
"""
import argparse
import os
import urllib.request

import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(ROOT, 'public', 'assets', 'mat')
PH = 'https://dl.polyhaven.org/file/ph-assets'

SOURCES = {
    'green_metal_rust': 'painted steel (paint layer of the hard pack: albedo detail, normal, roughness, AO)',
    'rusty_metal_02': 'bare steel with rust spots (steel layer + rust mask of the hard pack)',
    'leather_white': 'fine grain (poly pack: polymer, rubber, glove leather)',
    'hessian_230': 'plain weave (fabric pack: sleeves, uniforms, straps)',
}


def fetch(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 1000:
        return path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    print('  GET', url)
    req = urllib.request.Request(url, headers={'User-Agent': 'asset-build-script'})
    with urllib.request.urlopen(req, timeout=180) as r, open(path + '.part', 'wb') as f:
        f.write(r.read())
    os.replace(path + '.part', path)
    return path


def load_set(tid, cache, res='1k'):
    base = f'{PH}/Textures/jpg/{res}/{tid}/{tid}'
    d = os.path.join(cache, tid)
    col = np.asarray(Image.open(fetch(f'{base}_diff_{res}.jpg', os.path.join(d, f'diff_{res}.jpg'))).convert('RGB'), np.float32) / 255
    nor = np.asarray(Image.open(fetch(f'{base}_nor_gl_{res}.jpg', os.path.join(d, f'nor_{res}.jpg'))).convert('RGB'), np.float32) / 255
    try:
        arm = np.asarray(Image.open(fetch(f'{base}_arm_{res}.jpg', os.path.join(d, f'arm_{res}.jpg'))).convert('RGB'), np.float32) / 255
    except Exception:
        rough = np.asarray(Image.open(fetch(f'{base}_rough_{res}.jpg', os.path.join(d, f'rough_{res}.jpg'))).convert('L'), np.float32) / 255
        arm = np.stack([np.ones_like(rough), rough, np.zeros_like(rough)], -1)
    return col, nor, arm


def srgb_to_lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def lum_detail(col):
    """Linear luminance normalised so the mean maps to 0.5 (shader: detail = tex * 2)."""
    lin = srgb_to_lin(col)
    l = lin[..., 0] * 0.2126 + lin[..., 1] * 0.7152 + lin[..., 2] * 0.0722
    l = l / max(1e-4, float(l.mean()))
    return np.clip(l * 0.5, 0, 1)


def tile_noise(n, seed, beta=1.7):
    """Tileable fBm noise via spectral synthesis, 0..1 with a soft contrast."""
    rng = np.random.default_rng(seed)
    fx = np.fft.fftfreq(n)[None, :]
    fy = np.fft.fftfreq(n)[:, None]
    f = np.sqrt(fx * fx + fy * fy)
    f[0, 0] = 1
    amp = f ** (-beta)
    amp[0, 0] = 0
    amp[f > 0.35] *= 0.25
    ph = rng.uniform(0, 2 * np.pi, (n, n))
    z = np.real(np.fft.ifft2(amp * np.exp(1j * ph)))
    z = (z - z.mean()) / (z.std() + 1e-6)
    return np.clip(0.5 + z * 0.2, 0, 1)


def equalize(a):
    """Rank-based histogram equalisation to a uniform 0..1 distribution."""
    flat = a.ravel()
    r = np.empty(flat.size, np.float32)
    r[np.argsort(flat, kind='stable')] = np.linspace(0, 1, flat.size, dtype=np.float32)
    return r.reshape(a.shape)


def resize(a, n):
    if a.shape[0] == n:
        return a
    img = Image.fromarray(np.uint8(np.clip(a, 0, 1) * 255))
    return np.asarray(img.resize((n, n), Image.LANCZOS), np.float32) / 255


def save(rgb, name, q=88):
    os.makedirs(OUT, exist_ok=True)
    Image.fromarray(np.uint8(np.clip(rgb, 0, 1) * 255 + 0.5), 'RGB').save(os.path.join(OUT, name), 'WEBP', quality=q, method=6)
    print('  wrote', name, os.path.getsize(os.path.join(OUT, name)) // 1024, 'KB')


def build(cache):
    N = 1024
    # ---------------------------------------------------------------- hard pack
    pc, pn, pa = load_set('green_metal_rust', cache)
    sc, sn, sa = load_set('rusty_metal_02', cache)
    pc, pn, pa, sc, sn, sa = (resize(x, N) for x in (pc, pn, pa, sc, sn, sa))
    # painted-metal detail: the paint's own colour is dropped (the model palette provides it),
    # only its value variation (streaks, chips, stains) is kept, with a gentle contrast squeeze.
    # soft-clip the scan's few distinctive features (bullet holes) so the tiling never reads as a repeat
    paint = lum_detail(pc)
    paint = 0.5 + np.tanh((paint - 0.5) / 0.12) * 0.12
    pn = pn.copy()
    pn[..., :2] = 0.5 + np.tanh((pn[..., :2] - 0.5) / 0.08) * 0.08
    steel_l = lum_detail(sc)
    # rust mask: how orange a texel is (rust is R >> B), smoothed and remapped 0..1
    s = sc.sum(-1) + 1e-3
    orange = np.clip((sc[..., 0] - sc[..., 2]) / s, 0, 1)
    orange = np.asarray(Image.fromarray(np.uint8(orange / max(1e-4, orange.max()) * 255)).filter(ImageFilter.GaussianBlur(1.5)), np.float32) / 255
    # equalised: a threshold t in the shader covers exactly (1 - t) of the surface
    rust = equalize(orange + tile_noise(N, 3) * 0.08)
    # steel detail without the rust darkening (the shader colours rust itself)
    steel = np.clip(steel_l + rust * 0.12, 0, 1)
    chip = equalize(tile_noise(N, 7) * 0.7 + tile_noise(N, 9, 1.1) * 0.3)
    save(np.stack([paint, steel, rust], -1), 'hard_d_1k.webp', 90)
    save(np.stack([pn[..., 0], pn[..., 1], chip], -1), 'hard_n_1k.webp', 92)
    ao = np.clip(pa[..., 0] * (0.5 + 0.5 * sa[..., 0]), 0, 1)
    save(np.stack([pa[..., 1], sa[..., 1], ao], -1), 'hard_r_1k.webp', 90)
    # ---------------------------------------------------------------- soft packs
    for tid, name, seed in (('leather_white', 'poly', 11), ('hessian_230', 'fabric', 13)):
        c, n, a = (resize(x, N) for x in load_set(tid, cache))
        d = lum_detail(c)
        save(np.stack([d, a[..., 1], a[..., 0]], -1), f'{name}_d_1k.webp', 90)
        save(np.stack([n[..., 0], n[..., 1], equalize(tile_noise(N, seed))], -1), f'{name}_n_1k.webp', 92)


def credits():
    rows = ['| asset | used for | source | license |', '|---|---|---|---|']
    for tid, use in SOURCES.items():
        rows.append(f'| {tid} | {use} | {PH}/Textures/jpg/1k/{tid}/ (https://polyhaven.com/a/{tid}) | CC0 |')
    body = ['# Model material packs (public/assets/mat/)', '',
            'Channel-packed WebP textures derived from **CC0 (public domain)** Poly Haven texture sets',
            '(downloaded from dl.polyhaven.org at build time by `src/models/tools/build_material_assets.py`:',
            'luminance-normalised albedo detail, OpenGL normals xy, roughness / AO, a rust mask, plus procedural',
            'tileable noise). Used by the surface layer in `src/models/materials.js` for robots, props, weapons and gloves.',
            'CC0 requires no attribution; this list is kept for provenance.', ''] + rows
    with open(os.path.join(OUT, 'CREDITS.md'), 'w') as f:
        f.write('\n'.join(body) + '\n')
    main = os.path.join(ROOT, 'public', 'assets', 'CREDITS.md')
    marker = '## Model material packs (mat/)'
    txt = open(main).read() if os.path.exists(main) else '# Asset credits\n'
    if marker in txt:
        txt = txt[:txt.index(marker)].rstrip() + '\n'
    txt += '\n' + marker + '\n\nChannel-packed by `src/models/tools/build_material_assets.py` (details in `mat/CREDITS.md`).\n\n' + '\n'.join(rows) + '\n'
    with open(main, 'w') as f:
        f.write(txt)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--cache', default='/tmp/swhaip-mat-cache')
    a = ap.parse_args()
    build(a.cache)
    credits()
