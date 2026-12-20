#!/usr/bin/env python3
"""Build-time asset pipeline for the world (NOT part of the bundle).

Downloads CC0 HDRIs and PBR texture sets from Poly Haven (dl.polyhaven.org),
processes them and writes compact runtime files into public/assets/:

  public/assets/hdri/<theme>/env.hdr        1024x512 RGBE (sun removed, ground replaced) -> scene.environment
  public/assets/hdri/<theme>/sky_4k.webp    4096 wide upper-hemisphere LDR sky (decoded with skyScale) -> sky dome
  public/assets/hdri/<theme>/sky_2k.webp    2048 wide version for low/medium quality
  public/assets/hdri/<theme>/sky.json       sun direction/colour/illuminance, horizon/zenith colours, decode scale
  public/assets/tex/<id>/{col,nrm,arm}_1k.webp (+ _2k for a few close-up sets)
  public/assets/manifest.json               index of everything (sizes, sets, themes)
  public/assets/CREDITS.md

Usage:  python3 -I src/world/tools/build_assets.py [--cache /tmp/swhaip-assets-cache] [--only hdri|tex]
Requires numpy + Pillow (with WebP). Re-running is idempotent (downloads are cached).
"""
import argparse
import json
import math
import os
import sys
import urllib.request

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from rgbe import read_hdr, write_hdr  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(ROOT, 'public', 'assets')
PH = 'https://dl.polyhaven.org/file/ph-assets'

# ----------------------------------------------------------------------------- HDRIs per theme (theme.walls id)
# target: horizontal irradiance after normalisation, in units of pi (1.0 = a white lambert floor has radiance ~1)
# sun: 'detect' finds the sun disc in the HDR; otherwise {el, strength} = synthetic light (overcast / night)
HDRIS = {
    'canyon': dict(id='kloofendal_48d_partly_cloudy_puresky', az=120, target=1.0, ground=(0.36, 0.22, 0.13), sun='detect'),
    'ice': dict(id='kloofendal_overcast_puresky', az=30, target=0.85, ground=(0.72, 0.76, 0.82), sun=dict(el=24, strength=0.32, follow=True)),
    'city': dict(id='overcast_soil_puresky', az=60, target=0.05, ground=(0.04, 0.04, 0.05), sun=dict(el=48, strength=0.3), night=True),
    'industrial': dict(id='wasteland_clouds_puresky', az=300, target=0.6, ground=(0.07, 0.06, 0.05), sun='detect', sunMin=1.1),
    'concrete': dict(id='kloofendal_28d_misty_puresky', az=20, target=0.9, ground=(0.09, 0.12, 0.06), sun='detect', sunMin=0.4),
}

# ----------------------------------------------------------------------------- PBR texture sets
# res: which resolutions to ship
TEXTURES = {
    'cliff_side': ['1k', '2k'],          # canyon cliffs (layered sandstone)
    'sandy_gravel_02': ['1k'],           # canyon sand / cliff tops
    'rocky_trail_02': ['1k', '2k'],      # canyon lane path (compacted dirt)
    'snow_02': ['1k', '2k'],             # frost lane (trampled snow)
    'snow_03': ['1k'],                   # snow with rock showing (edges / tops)
    'rock_boulder_dry': ['1k'],          # grey rock: frost cliffs, boulders
    'rock_face': ['1k'],                 # brown rock: canyon boulders
    'asphalt_02': ['1k', '2k'],          # city road
    'concrete_pavement': ['1k'],         # city sidewalk
    'metal_plate': ['1k', '2k'],         # ironworks deck (tread plate)
    'metal_grate_rusty': ['1k'],         # ironworks edge grating
    'corrugated_iron_02': ['1k'],        # industrial walls
    'rust_coarse_01': ['1k'],            # rusty metal props
    'concrete_wall_008': ['1k'],         # dam walls, concrete props
    'forest_ground_04': ['1k', '2k'],    # verdant lane path
    'leafy_grass': ['1k'],               # verdant edges / grass tops
    'mossy_rock': ['1k'],                # verdant boulders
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


def lum(a):
    return a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722


def angles(H, W):
    """per-pixel elevation (rad) and azimuth phi (three.js equirect convention)."""
    v = 1.0 - (np.arange(H) + 0.5) / H
    el = (v - 0.5) * math.pi
    u = (np.arange(W) + 0.5) / W
    phi = (u - 0.5) * 2 * math.pi
    return el, phi


def dirs(el, phi):
    ce = np.cos(el)[:, None]
    return np.stack([ce * np.cos(phi)[None, :], np.repeat(np.sin(el)[:, None], len(phi), 1), ce * np.sin(phi)[None, :]], -1)


def downsample(img, f):
    H, W, C = img.shape
    return img.reshape(H // f, f, W // f, f, C).mean(axis=(1, 3))


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def to_srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(x, 1 / 2.4) - 0.055)


def process_hdri(theme, cfg, cache):
    hid = cfg['id']
    src = fetch(f'{PH}/HDRIs/hdr/4k/{hid}_4k.hdr', os.path.join(cache, 'hdri', f'{hid}_4k.hdr'))
    print(f'[hdri] {theme}: {hid}')
    img = read_hdr(src)
    H, W, _ = img.shape
    el, phi = angles(H, W)
    dOmega = (2 * math.pi / W) * (math.pi / H) * np.cos(el)[:, None]
    L = lum(img)
    up = el > 0
    sky_med = float(np.median(L[up]))

    sun_dir = None
    E_sun = 0.0
    sun_rgb = np.array([1.0, 0.95, 0.9])
    if cfg['sun'] == 'detect':
        T = max(sky_med * 40.0, float(L[up].max()) * 0.02)
        mask = (L > T) & up[:, None]
        if mask.sum() < 4:
            raise SystemExit(f'no sun found in {hid}')
        Ld = L * dOmega
        D = dirs(el, phi)
        w = (Ld * mask)[..., None]
        c = (D * w).sum(axis=(0, 1))
        sun_dir = c / np.linalg.norm(c)
        # energy above the clamp level is the direct sun; clamp the disc to T in the env
        excess = np.where(mask, (L - T) / np.maximum(L, 1e-9), 0.0)
        sun_part = img * excess[..., None]
        E_rgb = (sun_part * dOmega[..., None]).sum(axis=(0, 1))
        img = img - sun_part
        E_sun = float(lum(E_rgb[None, None, :])[0, 0])
        sun_rgb = E_rgb / E_rgb.max()
        sun_el = math.asin(sun_dir[1])
        sun_phi = math.atan2(sun_dir[2], sun_dir[0])
    else:
        sun_el = math.radians(cfg['sun']['el'])
        sun_phi = None
        if cfg['sun'].get('follow'):
            # overcast: put the brightest (blurred) part of the cloud deck where the synthetic light comes from
            Lb = downsample(L[..., None], 16)[..., 0]
            hb = Lb.shape[0] // 2
            y, x = np.unravel_index(np.argmax(Lb[:hb]), Lb[:hb].shape)
            sun_phi = ((x + 0.5) / Lb.shape[1] - 0.5) * 2 * math.pi
            sun_el = min(max((0.5 - (y + 0.5) / Lb.shape[0]) * math.pi, math.radians(15)), math.radians(40))

    # rotate so the sun sits at the theme's azimuth (theme convention: dir = (cos el sin az, sin el, cos el cos az))
    az = math.radians(cfg['az'])
    phi_t = math.atan2(math.cos(az), math.sin(az))
    if sun_phi is not None:
        shift = int(round((phi_t - sun_phi) / (2 * math.pi) * W)) % W
        img = np.roll(img, shift, axis=1)
    sun_dir = np.array([math.cos(sun_el) * math.cos(phi_t), math.sin(sun_el), math.cos(sun_el) * math.sin(phi_t)])

    L = lum(img)
    if cfg.get('night'):
        # overcast night over a city: clouds lit from below by sodium / neon light pollution
        n = L / max(float(np.percentile(L[up], 95)), 1e-6)
        e = np.maximum(el, 0)[:, None]
        hor = np.exp(-e / 0.22)
        orange = np.array([1.0, 0.5, 0.22]); violet = np.array([0.42, 0.26, 0.75])
        tint = orange[None, None, :] * hor[..., None] + violet[None, None, :] * (1 - hor[..., None])
        img = tint * (np.power(np.clip(n, 0, 2), 1.3)[..., None] * (0.35 + 0.65 * hor[..., None]))
        L = lum(img)

    # normalise: horizontal irradiance (sky + sun) = pi * target
    cosz = np.sin(np.maximum(el, 0))[:, None]
    E_sky_h = float((L * cosz * dOmega)[up].sum())
    if cfg['sun'] != 'detect':
        # synthetic light strength as a fraction of the sky's horizontal irradiance
        E_sun = cfg['sun']['strength'] * E_sky_h / max(math.sin(sun_el), 0.1)
    elif cfg.get('sunMin'):
        # captured sun discs are often clipped / weak at low elevations: keep a plausible direct component
        E_sun = max(E_sun, cfg['sunMin'] * E_sky_h)
    E_h = E_sky_h + E_sun * max(0.0, math.sin(sun_el))
    k = math.pi * cfg['target'] / E_h
    img *= k
    E_sun *= k
    E_sky_h *= k
    L = lum(img)

    # replace the lower hemisphere: haze band blending into the lit ground colour
    row_h = int((0.5 - math.radians(1.0) / math.pi) * H)          # el = +1 deg
    horizon = img[max(0, row_h - 6):row_h].mean(axis=(0, 1))
    zenith = img[: H // 12].mean(axis=(0, 1))
    ground = np.array(cfg['ground']) * cfg['target']
    t = smoothstep(0.0, -math.radians(14), el)[:, None, None]
    lower = (el < 0)[:, None, None]
    img = np.where(lower, horizon[None, None, :] * (1 - t) + ground[None, None, :] * t, img)

    out = os.path.join(OUT, 'hdri', theme)
    os.makedirs(out, exist_ok=True)
    env = downsample(img, 4)                         # 1024 x 512
    write_hdr(os.path.join(out, 'env.hdr'), env)

    # visible sky: el in [EL_MIN, 90] as an sRGB-encoded LDR image (scale stored in json)
    EL_MIN = -10.0
    r0 = 0
    r1 = int(round((0.5 - math.radians(EL_MIN) / math.pi) * H))
    sky = img[r0:r1]
    Ls = lum(sky)
    # encoding: texel = srgb(sqrt(L * scale))  ->  L = srgbDecode(texel)^2 / scale  (more range for 8 bits)
    scale = 1.0 / max(float(np.percentile(Ls, 99.9)), 1e-6)
    for name, wpx in (('sky_4k.webp', 4096), ('sky_2k.webp', 2048)):
        f = W // wpx
        s = downsample(sky[: (sky.shape[0] // f) * f], f) if f > 1 else sky
        rgb = (to_srgb(np.sqrt(np.clip(s * scale, 0, 1))) * 255 + 0.5).astype(np.uint8)
        Image.fromarray(rgb).save(os.path.join(out, name), 'WEBP', quality=88, method=6)
    el_rows = sky.shape[0]
    meta = {
        'source': hid, 'license': 'CC0', 'url': f'https://polyhaven.com/a/{hid}',
        'sunDir': [round(float(x), 5) for x in sun_dir],
        'sunColor': [round(float(x), 4) for x in sun_rgb],
        'sunIlluminance': round(E_sun, 4),
        'skyIrradiance': round(E_sky_h, 4),
        'horizon': [round(float(x), 5) for x in horizon],
        'zenith': [round(float(x), 5) for x in zenith],
        'ground': [round(float(x), 5) for x in ground],
        'skyScale': scale,
        'skyEncoding': 'srgb-sqrt',
        'skyElMin': EL_MIN,
        'skyRows': el_rows,
        'night': bool(cfg.get('night')),
        'synthSun': cfg['sun'] != 'detect',
    }
    with open(os.path.join(out, 'sky.json'), 'w') as f:
        json.dump(meta, f, indent=1)
    print('   sun el %.1f E_sun %.2f E_sky %.2f horizon %s' % (math.degrees(sun_el), E_sun, E_sky_h, meta['horizon']))
    return meta


def process_texture(tid, resl, cache):
    print(f'[tex] {tid}')
    out = os.path.join(OUT, 'tex', tid)
    os.makedirs(out, exist_ok=True)
    for res in resl:
        base = f'{PH}/Textures/jpg/{res}/{tid}/{tid}'
        cdir = os.path.join(cache, 'tex', tid)
        diff = fetch(f'{base}_diff_{res}.jpg', os.path.join(cdir, f'diff_{res}.jpg'))
        nor = fetch(f'{base}_nor_gl_{res}.jpg', os.path.join(cdir, f'nor_{res}.jpg'))
        q = 84 if res == '1k' else 80
        Image.open(diff).convert('RGB').save(os.path.join(out, f'col_{res}.webp'), 'WEBP', quality=q, method=6)
        Image.open(nor).convert('RGB').save(os.path.join(out, f'nrm_{res}.webp'), 'WEBP', quality=q + 6, method=6)
        if res != '1k':
            continue  # roughness/AO detail is not worth 2k: the runtime always uses arm_1k
        try:
            arm = Image.open(fetch(f'{base}_arm_{res}.jpg', os.path.join(cdir, f'arm_{res}.jpg'))).convert('RGB')
        except Exception:
            rough = Image.open(fetch(f'{base}_rough_{res}.jpg', os.path.join(cdir, f'rough_{res}.jpg'))).convert('L')
            try:
                ao = Image.open(fetch(f'{base}_ao_{res}.jpg', os.path.join(cdir, f'ao_{res}.jpg'))).convert('L')
            except Exception:
                ao = Image.new('L', rough.size, 255)
            arm = Image.merge('RGB', (ao, rough, Image.new('L', rough.size, 0)))
        arm.save(os.path.join(out, f'arm_{res}.webp'), 'WEBP', quality=86, method=6)


def dir_size(p):
    t = 0
    for r, _, fs in os.walk(p):
        for f in fs:
            t += os.path.getsize(os.path.join(r, f))
    return t


def write_credits():
    lines = ['# Asset credits', '',
             'All files in this folder are derived from **CC0 (public domain)** assets by',
             '[Poly Haven](https://polyhaven.com) (downloaded from dl.polyhaven.org at build time by',
             '`src/world/tools/build_assets.py`, then resized / re-encoded to WebP or 1k RGBE).',
             'CC0 requires no attribution; this list is kept for provenance.', '',
             '## HDRIs (sky + image-based lighting)', '',
             '| theme | asset | source | license | processing |', '|---|---|---|---|---|']
    for th, cfg in HDRIS.items():
        hid = cfg['id']
        proc = 'rotated, sun extracted to a directional light, lower hemisphere replaced by ground colour'
        if cfg.get('night'):
            proc += ', re-lit as an overcast night with city light pollution'
        lines.append(f'| {th} | {hid} | {PH}/HDRIs/hdr/4k/{hid}_4k.hdr (https://polyhaven.com/a/{hid}) | CC0 | {proc} |')
    lines += ['', '## PBR texture sets (albedo `col`, OpenGL normal `nrm`, AO/roughness/metal `arm`; arm only at 1k)', '',
              '| asset | source | license |', '|---|---|---|']
    for tid, resl in TEXTURES.items():
        lines.append(f'| {tid} ({", ".join(resl)}) | {PH}/Textures/jpg/<res>/{tid}/ (https://polyhaven.com/a/{tid}) | CC0 |')
    with open(os.path.join(OUT, 'CREDITS.md'), 'w') as f:
        f.write('\n'.join(lines) + '\n')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--cache', default='/tmp/swhaip-assets-cache')
    ap.add_argument('--only', default='')
    ap.add_argument('--theme', default='')
    a = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    if a.only in ('', 'hdri'):
        for th, cfg in HDRIS.items():
            if a.theme and th != a.theme:
                continue
            process_hdri(th, cfg, a.cache)
    if a.only in ('', 'tex'):
        for tid, resl in TEXTURES.items():
            process_texture(tid, resl, a.cache)
    manifest = {'hdri': {th: cfg['id'] for th, cfg in HDRIS.items()}, 'tex': TEXTURES}
    with open(os.path.join(OUT, 'manifest.json'), 'w') as f:
        json.dump(manifest, f, indent=1)
    write_credits()
    print('total public/assets: %.1f MB' % (dir_size(OUT) / 1e6))


if __name__ == '__main__':
    main()
