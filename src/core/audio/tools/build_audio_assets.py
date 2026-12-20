#!/usr/bin/env python3
"""Build-time audio asset pipeline (NOT part of the runtime bundle).

Downloads CC0 1.0 (Public Domain) studio-recorded firearm gunshots and mechanical
foley from buddingmonkey/FreeFirearmsSFXLibrary, slices each shot tightly to its
true acoustic onset (zero dead silence), applies gentle tonal shaping/normalization,
and encodes compact 44.1 kHz MP3 files into public/assets/audio/ alongside
manifest.json and CREDITS.md.

Usage:
  python src/core/audio/tools/build_audio_assets.py

Requires: numpy, imageio-ffmpeg (build-time only; not in package.json).
"""
import json
import os
import struct
import subprocess
import sys
import tempfile
import urllib.parse
import urllib.request
import wave

import imageio_ffmpeg
import numpy as np

BASE_URL = "https://raw.githubusercontent.com/buddingmonkey/FreeFirearmsSFXLibrary/main/"
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
OUT_DIR = os.path.join(ROOT, "public", "assets", "audio")
CACHE_DIR = os.path.join(os.environ.get("TEMP", tempfile.gettempdir()), "swhaip-audio-cache")
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()

# Exact CC0 weapon & foley mapping
SPECS = [
    # --- Player & world ballistic weapons (stereo, 160 kbps)
    {"name": "rifle",          "file": "Prepared SFX/AR-15/D_32P.wav",                 "takes": 3, "max_dur": 0.95, "stereo": True,  "mode": "shot",  "credit": "AR-15 / M4 (5.56x45mm) — AR-7 Warden"},
    {"name": "smg",            "file": "Prepared SFX/Carl Gustav M45/G_31P.wav",       "takes": 3, "max_dur": 0.55, "stereo": True,  "mode": "shot",  "credit": "Carl Gustav M45 (9mm SMG) — SMG-40 Hornet"},
    {"name": "shotgun",        "file": "Prepared SFX/Nova/O_21P.wav",                  "takes": 3, "max_dur": 1.25, "stereo": True,  "mode": "shot",  "credit": "Benelli Nova (12ga pump) — SG-12 Breaker"},
    {"name": "dmr",            "file": "Prepared SFX/Tikka/W_29P.wav",                 "takes": 3, "max_dur": 1.20, "stereo": True,  "mode": "shot",  "credit": "Tikka Model T3 (.30-06) — DMR-3 Longbow"},
    {"name": "lmg",            "file": "Prepared SFX/AK-47/C_28P.wav",                 "takes": 3, "max_dur": 0.85, "stereo": True,  "mode": "shot",  "credit": "AK-47 (7.62x39mm) — LMG-90 Bulwark"},
    {"name": "pistol",         "file": "Prepared SFX/Walther PPQ/X_39P.wav",           "takes": 3, "max_dur": 0.65, "stereo": True,  "mode": "shot",  "credit": "Walther PPQ (9mm striker) — P-9 Sidekick"},
    {"name": "revolver",       "file": "Prepared SFX/Smith & Wesson 642/V_27P.wav",    "takes": 3, "max_dur": 1.15, "stereo": True,  "mode": "shot",  "af": "bass=g=4:f=140:w=0.7", "credit": "Smith & Wesson 642 revolver (warm low-shelf for .44 feel) — R-44 Verdict"},
    {"name": "machine_pistol", "file": "Prepared SFX/PPSh/P_30P.wav",                  "takes": 3, "max_dur": 0.48, "stereo": True,  "mode": "shot",  "credit": "PPSh (7.62x25mm) — MP-7 Stinger"},
    {"name": "sawedoff",       "file": "Prepared SFX/Model 12/K_22P.wav",              "takes": 2, "max_dur": 1.30, "stereo": True,  "mode": "shot",  "credit": "Winchester Model 12 (12ga) — SO-2 Hacksaw"},
    {"name": "turret_fire_mg", "file": "Prepared SFX/SKS/U_14P.wav",                   "takes": 2, "max_dur": 0.60, "stereo": True,  "mode": "shot",  "credit": "Norinco SKS (7.62x39mm) — Sentry MG"},
    {"name": "turret_fire_minigun", "file": "Prepared SFX/PPSh/P_30P.wav",             "takes": 2, "max_dur": 0.30, "stereo": True,  "mode": "shot",  "pitch": 1.14, "credit": "PPSh (7.62x25mm, pitched 1.14x) — Buzzsaw Minigun tower"},
    {"name": "turret_fire_cannon",  "file": "Prepared SFX/Marlin 336/I_22P.wav",       "takes": 2, "max_dur": 1.20, "stereo": True,  "mode": "shot",  "pitch": 0.80, "af": "bass=g=4:f=110:w=0.8", "credit": "Marlin 336 (.30-30, pitched 0.80x + low-shelf) — Breacher Cannon tower"},
    {"name": "gunship_cannon",      "file": "Prepared SFX/Arisaka/E_25P.wav",          "takes": 2, "max_dur": 1.45, "stereo": True,  "mode": "shot",  "pitch": 0.68, "af": "bass=g=6:f=85:w=0.8", "credit": "Arisaka (.30-06, pitched 0.68x + low-shelf) — Vulture Gunship Autocannon"},
    {"name": "robot_minigun",  "file": "Prepared SFX/Bersa/F_47P.wav",                 "takes": 2, "max_dur": 0.38, "stereo": True,  "mode": "shot",  "credit": "Bersa (.380) — Robot Minigun"},
    {"name": "robot_cannon",   "file": "Prepared SFX/Mosin Nagant/M_21P.wav",          "takes": 2, "max_dur": 1.50, "stereo": True,  "mode": "shot",  "pitch": 0.74, "af": "bass=g=5:f=95:w=0.8", "credit": "Mosin Nagant (7.62x54R, pitched 0.74x + low-shelf) — Robot Cannon"},
    # --- Mechanical firearm foley (mono, 112 kbps)
    {"name": "dry_fire",       "file": "Master Tracks/AR-15/D_16.wav",                 "takes": 2, "max_dur": 0.25, "stereo": False, "mode": "foley", "credit": "AR-15 dry fire"},
    {"name": "reload_start",   "file": "Master Tracks/AR-15/D_3.wav",                  "takes": 2, "max_dur": 0.50, "stereo": False, "mode": "foley", "credit": "AR-15 detach mag"},
    {"name": "reload_end",     "file": "Master Tracks/AR-15/D_4.wav", "file2": "Master Tracks/AR-15/D_13.wav", "takes": 2, "max_dur": 0.80, "stereo": False, "mode": "splice", "credit": "AR-15 insert loaded mag + drop bolt"},
    {"name": "pump",           "file": "Master Tracks/Nova/O_6.wav",                   "takes": 2, "max_dur": 0.65, "stereo": False, "mode": "foley", "credit": "Benelli Nova full pump cycle"},
    {"name": "shell_insert",   "file": "Master Tracks/Nova/O_3.wav",                   "takes": 2, "max_dur": 0.42, "stereo": False, "mode": "foley", "credit": "Benelli Nova shell load"},
    {"name": "equip",          "file": "Master Tracks/AR-15/D_14.wav",                 "takes": 2, "max_dur": 0.58, "stereo": False, "mode": "foley", "credit": "AR-15 full rack / equip"},
]


def download_cached(rel_path):
    local_path = os.path.join(CACHE_DIR, rel_path.replace("/", os.sep))
    if os.path.exists(local_path) and os.path.getsize(local_path) > 4096:
        return local_path
    os.makedirs(os.path.dirname(local_path), exist_ok=True)
    url = BASE_URL + urllib.parse.quote(rel_path, safe="/")
    print(f"  GET {rel_path}")
    req = urllib.request.Request(url, headers={"User-Agent": "swhaip-audio-builder"})
    with urllib.request.urlopen(req, timeout=120) as resp, open(local_path + ".part", "wb") as f:
        while True:
            chunk = resp.read(1 << 16)
            if not chunk:
                break
            f.write(chunk)
    os.replace(local_path + ".part", local_path)
    return local_path


def decode_pcm(raw, sampwidth, nch, is_float=False):
    if is_float and sampwidth == 4:
        arr = np.frombuffer(raw, dtype="<f4").astype(np.float32)
    elif sampwidth == 1:
        arr = (np.frombuffer(raw, dtype=np.uint8).astype(np.float32) - 128.0) / 128.0
    elif sampwidth == 2:
        arr = np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768.0
    elif sampwidth == 3:
        rem = len(raw) % 3
        if rem:
            raw = raw[:-rem]
        b = np.frombuffer(raw, dtype=np.uint8).reshape(-1, 3)
        val = (
            b[:, 0].astype(np.int32)
            | (b[:, 1].astype(np.int32) << 8)
            | (b[:, 2].astype(np.int32) << 16)
        )
        val = np.where(val >= 0x800000, val - 0x1000000, val)
        arr = val.astype(np.float32) / 8388608.0
    elif sampwidth == 4:
        arr = np.frombuffer(raw, dtype="<i4").astype(np.float32) / 2147483648.0
    else:
        raise ValueError(f"Unsupported sample width: {sampwidth}")
    frames = (len(arr) // nch) * nch
    return arr[:frames].reshape(-1, nch)


def read_wav(path):
    """Read standard or WAVE_FORMAT_EXTENSIBLE PCM/float WAV into (float32[N, C], sr)."""
    try:
        with wave.open(path, "rb") as w:
            sr = w.getframerate()
            nch = w.getnchannels()
            sw = w.getsampwidth()
            raw = w.readframes(w.getnframes())
            return decode_pcm(raw, sw, nch, False), sr
    except wave.Error:
        pass

    # Manual RIFF fallback for WAVE_FORMAT_EXTENSIBLE (0xFFFE) / 24-bit studio WAVs
    with open(path, "rb") as f:
        data = f.read()
    if data[:4] != b"RIFF" or data[8:12] != b"WAVE":
        raise ValueError(f"Not a WAV file: {path}")
    pos = 12
    sr = 44100
    nch = 1
    sw = 2
    is_float = False
    pcm = None
    while pos + 8 <= len(data):
        cid = data[pos:pos + 4]
        csz = struct.unpack_from("<I", data, pos + 4)[0]
        cstart = pos + 8
        if cid == b"fmt ":
            fmt_tag, nch, sr, _br, _ba, bps = struct.unpack_from("<HHIIHH", data, cstart)
            sw = bps // 8
            if fmt_tag == 3:
                is_float = True
            elif fmt_tag == 0xFFFE and csz >= 40:
                sub = data[cstart + 24:cstart + 26]
                is_float = sub == b"\x03\x00"
        elif cid == b"data":
            pcm = data[cstart:cstart + csz]
        pos = cstart + csz + (csz & 1)
    if pcm is None:
        raise ValueError(f"No data chunk in WAV: {path}")
    return decode_pcm(pcm, sw, nch, is_float), sr


def write_wav_16(path, arr, sr):
    arr = np.clip(arr, -1.0, 1.0)
    pcm = (arr * 32767.0).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(arr.shape[1])
        w.setsampwidth(2)
        w.setframerate(int(sr))
        w.writeframes(pcm.tobytes())


def detect_events(audio, sr, min_gap_s=0.45, max_count=3, rel_floor=0.22):
    """Return sorted list of (peak_idx, peak_val) for distinct acoustic transients."""
    mono = np.max(np.abs(audio), axis=1)
    win = max(1, int(sr * 0.002))
    # block peak envelope for speed
    nblocks = len(mono) // win
    if nblocks < 4:
        return [(int(np.argmax(mono)), float(np.max(mono)))]
    blk = mono[:nblocks * win].reshape(nblocks, win).max(axis=1)
    global_peak = float(blk.max())
    if global_peak < 1e-4:
        return []
    thr = global_peak * rel_floor
    min_gap = max(1, int(min_gap_s * sr / win))

    # greedy pick strongest peaks first with suppression zone
    work = blk.copy()
    picks = []
    for _ in range(max_count):
        bi = int(np.argmax(work))
        val = float(work[bi])
        if val < thr:
            break
        picks.append((bi * win, val))
        lo = max(0, bi - min_gap)
        hi = min(len(work), bi + min_gap)
        work[lo:hi] = 0.0
    picks.sort(key=lambda x: x[0])
    return picks


def slice_event(audio, sr, peak_idx, max_dur_s, onset_db=-32.0, preroll_ms=1.5, trail_db=-48.0, trim_trail=False):
    """Slice from exact leading transient onset with tiny fade-in and smooth fade-out."""
    mono = np.max(np.abs(audio), axis=1)
    win = max(1, int(sr * 0.001))
    peak_win_lo = max(0, peak_idx - int(sr * 0.02))
    peak_win_hi = min(len(mono), peak_idx + int(sr * 0.05))
    local_peak = float(mono[peak_win_lo:peak_win_hi].max())
    onset_thr = local_peak * (10.0 ** (onset_db / 20.0))

    # backtrack up to 0.25s from peak to find exact quiet->signal crossing
    search_lo = max(0, peak_idx - int(sr * 0.25))
    onset = peak_idx
    quiet_run = 0
    quiet_need = max(4, int(sr * 0.006))
    for i in range(peak_idx, search_lo, -win):
        seg = mono[max(0, i - win):i]
        if seg.size and float(seg.max()) < onset_thr:
            quiet_run += win
            if quiet_run >= quiet_need:
                onset = i + quiet_run
                break
        else:
            quiet_run = 0
            onset = i

    # step back cleanly to preroll before first crossing
    start = max(0, onset - int(sr * preroll_ms / 1000.0))
    end = min(len(audio), start + int(sr * max_dur_s))

    if trim_trail:
        trail_thr = local_peak * (10.0 ** (trail_db / 20.0))
        sub = mono[start:end]
        above = np.where(sub >= trail_thr)[0]
        if above.size:
            end = min(end, start + int(above[-1]) + int(sr * 0.04))

    seg = audio[start:end].copy()
    if len(seg) < int(sr * 0.03):
        return None

    # DC removal
    seg -= seg.mean(axis=0, keepdims=True)
    # peak normalize to -0.8 dBFS (0.91)
    pk = float(np.max(np.abs(seg)))
    if pk > 1e-6:
        seg *= 0.91 / pk

    # micro fade-in (0.5 ms) to avoid click while keeping instant attack
    fi = min(len(seg), max(4, int(sr * 0.0005)))
    seg[:fi] *= np.linspace(0.0, 1.0, fi, dtype=np.float32)[:, None]

    # smooth cosine fade-out (25-35 ms)
    fo = min(len(seg) // 3, max(16, int(sr * 0.03)))
    if fo > 0:
        t = np.linspace(0.0, np.pi * 0.5, fo, dtype=np.float32)
        seg[-fo:] *= np.cos(t)[:, None]
    return seg


def encode_mp3(seg, sr, out_path, stereo=True, pitch=1.0, extra_af=None):
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        tmp_wav = tf.name
    try:
        if not stereo and seg.shape[1] > 1:
            seg = seg.mean(axis=1, keepdims=True)
        elif stereo and seg.shape[1] == 1:
            seg = np.repeat(seg, 2, axis=1)
        write_wav_16(tmp_wav, seg, sr)

        af_parts = []
        if abs(pitch - 1.0) > 1e-3:
            af_parts.append(f"asetrate={int(round(sr * pitch))}")
            af_parts.append("aresample=44100")
        if extra_af:
            af_parts.append(extra_af)
        # Keep true peak safely under 0 dBFS after any EQ
        af_parts.append("alimiter=limit=0.92:attack=2:release=40")

        cmd = [
            FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
            "-i", tmp_wav,
            "-af", ",".join(af_parts),
            "-codec:a", "libmp3lame",
            "-ar", "44100",
            "-ac", "2" if stereo else "1",
            "-b:a", "160k" if stereo else "112k",
            out_path,
        ]
        subprocess.run(cmd, check=True)
    finally:
        if os.path.exists(tmp_wav):
            os.remove(tmp_wav)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(CACHE_DIR, exist_ok=True)
    manifest = {}
    credits = [
        "# Audio Credits",
        "",
        "All real firearm recordings and mechanical foley in `public/assets/audio/` are sourced from the",
        "**CC0 1.0 Universal (Public Domain)** **Free Firearm Sound Library**",
        "(mirror: https://github.com/buddingmonkey/FreeFirearmsSFXLibrary),",
        "sliced tightly to transient onset, normalized, and encoded to 44.1 kHz MP3 by",
        "`src/core/audio/tools/build_audio_assets.py`.",
        "",
        "CC0 requires no attribution; provenance is kept below.",
        "",
        "| Game Sound | Source File | Mapping / Notes | License |",
        "|---|---|---|---|",
    ]

    for spec in SPECS:
        name = spec["name"]
        mode = spec["mode"]
        takes = spec["takes"]
        print(f"[{name}]")
        out_files = []

        if mode == "splice":
            a1, sr1 = read_wav(download_cached(spec["file"]))
            a2, sr2 = read_wav(download_cached(spec["file2"]))
            if sr1 != sr2:
                # rare mismatch fallback: use sr1 by simple interp
                idx = np.linspace(0, len(a2) - 1, int(len(a2) * sr1 / sr2))
                a2 = np.stack([np.interp(idx, np.arange(len(a2)), a2[:, c]) for c in range(a2.shape[1])], axis=1).astype(np.float32)
            sr = sr1
            # match mono
            m1 = a1.mean(axis=1, keepdims=True)
            m2 = a2.mean(axis=1, keepdims=True)
            ev1 = detect_events(m1, sr, min_gap_s=0.35, max_count=takes, rel_floor=0.25)
            ev2 = detect_events(m2, sr, min_gap_s=0.35, max_count=takes, rel_floor=0.25)
            if not ev1 or not ev2:
                raise RuntimeError(f"No events detected for splice {name}")
            for i in range(takes):
                p1 = ev1[min(i, len(ev1) - 1)][0]
                p2 = ev2[min(i, len(ev2) - 1)][0]
                s1 = slice_event(m1, sr, p1, 0.28, onset_db=-36, preroll_ms=2.5, trim_trail=True)
                s2 = slice_event(m2, sr, p2, 0.36, onset_db=-36, preroll_ms=2.5, trim_trail=True)
                gap = np.zeros((int(sr * 0.14), 1), dtype=np.float32)
                combined = np.concatenate([s1 * 0.9, gap, s2], axis=0)
                combined = combined[:int(sr * spec["max_dur"])]
                pk = float(np.max(np.abs(combined)))
                if pk > 1e-6:
                    combined *= 0.91 / pk
                fname = f"{name}_{i}.mp3"
                encode_mp3(combined, sr, os.path.join(OUT_DIR, fname), stereo=False)
                out_files.append(fname)
            credits.append(f"| `{name}` | `{spec['file']}` + `{spec['file2']}` | {spec['credit']} | CC0 1.0 |")
        else:
            audio, sr = read_wav(download_cached(spec["file"]))
            min_gap = 0.45 if mode == "shot" else 0.35
            evs = detect_events(audio, sr, min_gap_s=min_gap, max_count=takes, rel_floor=0.20 if mode == "shot" else 0.25)
            if not evs:
                raise RuntimeError(f"No events detected in {spec['file']}")
            # If the source has fewer distinct shots than requested, vary trim slightly on reuse
            for i in range(takes):
                p_idx = evs[i % len(evs)][0]
                max_d = spec["max_dur"] * (1.0 if i < len(evs) else (0.94 if i % 2 else 0.97))
                if mode == "shot":
                    seg = slice_event(audio, sr, p_idx, max_d, onset_db=-32, preroll_ms=1.5, trim_trail=False)
                else:
                    seg = slice_event(audio, sr, p_idx, max_d, onset_db=-38, preroll_ms=3.0, trail_db=-46, trim_trail=True)
                if seg is None:
                    continue
                fname = f"{name}_{len(out_files)}.mp3"
                encode_mp3(
                    seg, sr, os.path.join(OUT_DIR, fname),
                    stereo=spec["stereo"],
                    pitch=spec.get("pitch", 1.0),
                    extra_af=spec.get("af"),
                )
                out_files.append(fname)
            credits.append(f"| `{name}` | `{spec['file']}` | {spec['credit']} | CC0 1.0 |")

        manifest[name] = out_files
        print(f"  -> {len(out_files)} files: {', '.join(out_files)}")

    with open(os.path.join(OUT_DIR, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    with open(os.path.join(OUT_DIR, "CREDITS.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(credits) + "\n")

    total_bytes = sum(os.path.getsize(os.path.join(OUT_DIR, fn)) for fn in os.listdir(OUT_DIR) if os.path.isfile(os.path.join(OUT_DIR, fn)))
    print(f"\nDone: {sum(len(v) for v in manifest.values())} MP3 files, {total_bytes / 1024:.1f} KB total in public/assets/audio/")


if __name__ == "__main__":
    main()
