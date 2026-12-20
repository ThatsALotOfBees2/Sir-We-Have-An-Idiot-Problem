"""Recolour the Rocketbox military textures into the game's own uniform.

Usage: python3 recolor.py <in_color.webp> <out_color.webp> <kind> [<in_normal> <out_normal>]
kind: body | equipment | helmet

* Every camouflage pixel (low-saturation grey-green) is replaced by an original
  three-tone "dust/olive/umber" blot pattern generated here, keeping the cloth
  shading: each pixel is classified into one of the source tones (k-means) and
  divided by that tone's mean, which cancels the source pattern and leaves folds.
* Insignia (flag, rank, unit and name tapes) are painted over with plain cloth
  (body texture; both military layouts share the same UVs) and flattened in the
  normal map.
* Gloves are re-dyed charcoal-brown.
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

src, dst, kind = sys.argv[1], sys.argv[2], sys.argv[3]
im = Image.open(src).convert('RGB')
W, H = im.size
S = W / 2048.0
a = np.asarray(im).astype(np.float32) / 255.0

# ---------------------------------------------------------------- masks
mx, mn = a.max(2), a.min(2)
lum = a @ np.array([0.299, 0.587, 0.114], np.float32)
sat = (mx - mn) / np.maximum(mx, 1e-3)
r, g, b = a[..., 0], a[..., 1], a[..., 2]
# ACU-ish: unsaturated, not near-black, not warm tan (boots), not blue/red
camo = (sat < 0.22) & (lum > 0.12) & (lum < 0.92) & ~((r > g * 1.04) & (r > b * 1.12)) & (b < g * 1.08)

def poly_mask(polys):
    m = Image.new('L', (W, H), 0)
    d = ImageDraw.Draw(m)
    for p in polys: d.polygon([(x * S, y * S) for x, y in p], fill=255)
    return np.asarray(m) > 127

INSIGNIA = [
    [(292, 1077), (420, 1087), (398, 1282), (262, 1270)],      # left sleeve: flag, rank, name tape
    [(1630, 1072), (1763, 1062), (1783, 1293), (1642, 1303)],  # right sleeve: rank + unit patch
    [(955, 732), (1102, 732), (1102, 768), (955, 768)],         # vest name tape
    [(1134, 1884), (1200, 1884), (1200, 1966), (1134, 1966)],   # small rank patch
]
GLOVES = [[(0, 1762), (465, 1762), (465, 2048), (0, 2048)], [(1583, 1762), (2048, 1762), (2048, 2048), (1583, 2048)]]
ins = poly_mask(INSIGNIA) if kind == 'body' else np.zeros((H, W), bool)
glo = poly_mask(GLOVES) if kind == 'body' else np.zeros((H, W), bool)
camo = (camo | ins) & ~glo

# ---------------------------------------------------------------- shading without the source pattern
rng = np.random.default_rng(7)
idx = np.flatnonzero(camo.ravel())
sample = lum.ravel()[rng.choice(idx, min(200000, idx.size), replace=False)]
cent = np.percentile(sample, [15, 50, 85]).astype(np.float32)
for _ in range(20):
    lab = np.abs(sample[:, None] - cent[None]).argmin(1)
    cent = np.array([sample[lab == k].mean() if (lab == k).any() else cent[k] for k in range(3)], np.float32)
cls = np.abs(lum[..., None] - cent[None, None]).argmin(2)
shade = lum / cent[cls]
shade = np.clip(shade, 0.55, 1.45)
# blend the shading toward a blurred version so class-boundary pixels do not ring
sh_img = Image.fromarray(np.clip(shade * 127.5, 0, 255).astype(np.uint8))
sh_blur = np.asarray(sh_img.filter(ImageFilter.GaussianBlur(2.2 * S))).astype(np.float32) / 127.5
shade = shade * 0.45 + sh_blur * 0.55
# insignia areas: no usable shading -> use a heavily blurred local shade
big = np.asarray(Image.fromarray(np.clip(lum * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(24 * S))).astype(np.float32) / 255.0
shade = np.where(ins, np.clip(big / cent[1], 0.7, 1.2), shade)

# ---------------------------------------------------------------- original blot pattern (UV space)
def fbm(h, w, scale, seed, octaves=4, aniso=(1.0, 1.0)):
    rr = np.random.default_rng(seed)
    out = np.zeros((h, w), np.float32); amp = 1.0; tot = 0.0
    for o in range(octaves):
        gh, gw = max(2, int(h / scale * aniso[1]) + 2), max(2, int(w / scale * aniso[0]) + 2)
        grid = rr.random((gh, gw)).astype(np.float32)
        layer = np.asarray(Image.fromarray((grid * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)).astype(np.float32) / 255.0
        out += layer * amp; tot += amp; amp *= 0.5; scale /= 2.0
    return out / tot

n1 = fbm(H, W, 150 * S, 11, 4, (1.0, 1.35))
n2 = fbm(H, W, 95 * S, 23, 4, (1.25, 1.0))
n3 = fbm(H, W, 40 * S, 37, 3)
PAL = np.array([
    [0.560, 0.520, 0.430],   # dust (base)
    [0.365, 0.370, 0.270],   # olive
    [0.245, 0.215, 0.170],   # umber
    [0.400, 0.405, 0.375],   # grey fleck
], np.float32)
def soft(x, t, w=0.02): return np.clip((x - t + w) / (2 * w), 0, 1)
col = np.broadcast_to(PAL[0], (H, W, 3)).copy()
k1 = soft(n1, 0.52)[..., None]; col = col * (1 - k1) + PAL[1] * k1
k2 = (soft(n2, 0.585) * soft(n1, 0.44))[..., None]; col = col * (1 - k2) + PAL[2] * k2
k3 = (soft(n3, 0.66, 0.015) * (1 - soft(n2, 0.56)))[..., None]; col = col * (1 - k3 * 0.8) + PAL[3] * (k3 * 0.8)
# fabric speckle
col *= (0.96 + 0.08 * fbm(H, W, 6 * S, 51, 2))[..., None]
new = col * shade[..., None]
# load-bearing gear (plate carrier on the body sheet, pouches on the equipment sheet): plain coyote
GEAR = np.array([0.415, 0.355, 0.265], np.float32)
gear = poly_mask([[(600, 220), (1440, 220), (1440, 1470), (600, 1470)]]) if kind == 'body' else np.full((H, W), kind == 'equipment')
new = np.where(gear[..., None], GEAR * np.clip(shade * 0.6 + (lum / cent[1]) * 0.4, 0.4, 1.6)[..., None], new)

out = a.copy()
m = camo[..., None]
# feather the mask edge a little
mf = np.asarray(Image.fromarray((camo * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8 * S))).astype(np.float32)[..., None] / 255.0
out = out * (1 - mf) + new * mf
if glo.any():
    gl = glo[..., None]
    dye = np.array([0.20, 0.175, 0.15], np.float32) * (lum / 0.42)[..., None]
    out = np.where(gl & ~((r > g * 1.04) & (r > b * 1.12))[..., None], np.clip(dye, 0, 1), out)
Image.fromarray(np.clip(out * 255 + 0.5, 0, 255).astype(np.uint8)).save(dst, 'WEBP', quality=88, method=6)

if len(sys.argv) > 5:
    nrm = np.asarray(Image.open(sys.argv[4]).convert('RGB')).astype(np.float32)
    if ins.any():
        f = np.asarray(Image.fromarray((ins * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(4 * S))).astype(np.float32)[..., None] / 255.0
        nrm = nrm * (1 - f * 0.85) + np.array([128, 128, 255], np.float32) * (f * 0.85)
    Image.fromarray(np.clip(nrm + 0.5, 0, 255).astype(np.uint8)).save(sys.argv[5], 'WEBP', quality=90, method=6)
print('ok', dst, 'camo%', round(camo.mean() * 100, 1), 'tones', cent)
