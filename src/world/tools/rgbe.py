# Minimal Radiance .hdr (RGBE) reader / RLE writer used by build_assets.py.
import re
import numpy as np


def read_hdr(path):
    """Returns float32 HxWx3 linear radiance."""
    with open(path, 'rb') as f:
        data = f.read()
    i = 0
    while True:
        j = data.index(b'\n', i)
        line = data[i:j]
        i = j + 1
        if line.strip() == b'':
            break
    j = data.index(b'\n', i)
    res = data[i:j].decode()
    i = j + 1
    m = re.match(r'-Y (\d+) \+X (\d+)', res)
    H, W = int(m.group(1)), int(m.group(2))
    buf = np.frombuffer(data, dtype=np.uint8, offset=i)
    out = np.zeros((H, W, 4), np.uint8)
    p = 0
    for y in range(H):
        if int(buf[p]) == 2 and int(buf[p + 1]) == 2 and (int(buf[p + 2]) << 8 | int(buf[p + 3])) == W:
            p += 4
            for c in range(4):
                x = 0
                row = out[y, :, c]
                while x < W:
                    n = int(buf[p])
                    p += 1
                    if n > 128:
                        n -= 128
                        row[x:x + n] = buf[p]
                        p += 1
                    else:
                        row[x:x + n] = buf[p:p + n]
                        p += n
                    x += n
        else:
            out[y] = buf[p:p + W * 4].reshape(W, 4)
            p += W * 4
    e = out[..., 3].astype(np.int32)
    s = np.where(e > 0, np.ldexp(1.0, e - 136), 0.0).astype(np.float32)
    return out[..., :3].astype(np.float32) * s[..., None]


def _rle_channel(ch):
    """New-style RLE of one scanline channel (uint8 array) -> bytes."""
    out = bytearray()
    n = len(ch)
    i = 0
    while i < n:
        # run length at i
        j = i + 1
        while j < n and j - i < 127 and ch[j] == ch[i]:
            j += 1
        if j - i >= 4:
            out.append(128 + (j - i))
            out.append(int(ch[i]))
            i = j
            continue
        # literal block until a run of >= 4 starts
        start = i
        while i < n and i - start < 128:
            k = i + 1
            while k < n and k - i < 4 and ch[k] == ch[i]:
                k += 1
            if k - i >= 4:
                break
            i += 1
        out.append(i - start)
        out += bytes(ch[start:i].tolist())
    return bytes(out)


def write_hdr(path, img):
    H, W, _ = img.shape
    img = np.maximum(img, 0).astype(np.float32)
    m = img.max(axis=2)
    mant, ex = np.frexp(m)
    sc = np.where(m > 1e-32, mant * 256.0 / np.maximum(m, 1e-32), 0)
    rgbe = np.zeros((H, W, 4), np.uint8)
    rgbe[..., :3] = np.clip(img * sc[..., None], 0, 255).astype(np.uint8)
    rgbe[..., 3] = np.where(m > 1e-32, ex + 128, 0).astype(np.uint8)
    with open(path, 'wb') as f:
        f.write(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n')
        f.write(f'-Y {H} +X {W}\n'.encode())
        for y in range(H):
            f.write(bytes([2, 2, (W >> 8) & 255, W & 255]))
            for c in range(4):
                f.write(_rle_channel(rgbe[y, :, c]))
