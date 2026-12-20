// SFX recipe library: procedural WebAudio synthesis + fallback for core/audio.js.
//
// Hybrid audio pipeline (owner: @aduracak):
//   1. Real CC0 1.0 studio recordings in public/assets/audio/*.mp3 (built by
//      src/core/audio/tools/build_audio_assets.py, listed in manifest.json) are
//      eagerly loaded by src/core/audio/samples.js and ALWAYS take priority over
//      recipes here when present.
//   2. Recipes in this file cover everything else (sci-fi weapons, explosions,
//      robots, UI, seamless loops) plus fast offline fallbacks if a sample fails.
//
// Note for Claude / contributors:
//   Audio design, music, and CC0 sample curation are owned by @aduracak.
//   When adding a new gameplay feature that needs new sound IDs:
//     - Add a minimal working placeholder recipe here using firearm(), blast(),
//       bus(), nz(), thump(), metal(), tone(), servo(), or hiss().
//     - Keep all frequencies strictly < sampleRate * 0.42 (avoid Nyquist warnings).
//     - Tag placeholder recipes with `// TODO(@aduracak): audio pass` and mention
//       them in your commit message.
//     - Run src/core/audio/selftest.js to verify zero NaN/clipping/DC/warnings.
//
// Recipe fields:
//   build(s, out, T)  synthesis graph in a Synth `s` (dsp.js) starting at t=0; T = render length
//   dur        render length in seconds (loops: loop length)
//   level      peak the rendered buffer is normalised to (relative loudness between sounds)
//   variants   number of differently-seeded renders (random choice on play)
//   loop       true -> seamless loop buffer (crossfaded)
//   cat        category -> defaults below (gap, max voices, ref distance, priority, reverb send)

export const CATS = {
  weapon: { level: 0.96, variants: 2, gap: 0.016, max: 8, ref: 7.5, pri: 3, verb: 0.18, jitter: 0.024 },
  gunmech: { level: 0.46, variants: 1, gap: 0.024, max: 4, ref: 3, pri: 2, verb: 0.06, jitter: 0.04 },
  impact: { level: 0.64, variants: 3, gap: 0.022, max: 6, ref: 4.5, pri: 2, verb: 0.14, jitter: 0.055 },
  boom: { level: 1.0, variants: 2, gap: 0.045, max: 5, ref: 15, pri: 4, verb: 0.36, jitter: 0.05, duck: 1 },
  robot: { level: 0.72, variants: 2, gap: 0.032, max: 6, ref: 6.5, pri: 2, verb: 0.18, jitter: 0.055 },
  step: { level: 0.42, variants: 4, gap: 0.042, max: 5, ref: 3.5, pri: 1, verb: 0.07, jitter: 0.07 },
  player: { level: 0.62, variants: 2, gap: 0.048, max: 3, ref: 3, pri: 3, verb: 0.06, jitter: 0.04 },
  strat: { level: 0.62, variants: 2, gap: 0.04, max: 4, ref: 9, pri: 3, verb: 0.22, jitter: 0.025 },
  ui: { level: 0.42, variants: 1, gap: 0.025, max: 3, ref: 2, pri: 5, verb: 0.0, jitter: 0 },
  stinger: { level: 0.78, variants: 1, gap: 0.3, max: 2, ref: 10, pri: 5, verb: 0.16, jitter: 0, duck: 0.5 },
  loop: { level: 0.5, variants: 1, gap: 0, max: 8, ref: 6, pri: 3, verb: 0.15, jitter: 0 },
};

// ================================================================== building blocks
function clampF(s, f) {
  return Math.min(s.c.sampleRate * 0.42, Math.max(20, f));
}

// filtered noise burst with attack / hold / exponential decay
function nz(s, dest, t, o) {
  const { kind = 'white', type = 'bandpass', f = 1000, f1 = 0, q = 0.8, a = 0.001, hold = 0, d = 0.1, v = 1, rate = 1, sweep = 0, gainDb = 0 } = o;
  const end = t + a + hold + d * 1.65 + 0.02;
  const src = s.noise(kind, t, end, rate);
  const flt = s.bq(type, f, q, gainDb);
  if (f1) {
    flt.frequency.setValueAtTime(clampF(s, f), t);
    flt.frequency.exponentialRampToValueAtTime(clampF(s, f1), t + (sweep || a + hold + d));
  }
  const g = s.gain(0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v, t + a);
  if (hold) g.gain.setValueAtTime(v, t + a + hold);
  g.gain.setTargetAtTime(0, t + a + hold, Math.max(1e-4, d / 4.5));
  s.chain(src, flt, g, dest);
  return g;
}

// pitched tone with optional pitch envelope
function tone(s, dest, t, o) {
  const { type = 'sine', f = 440, f1 = 0, pd = 0.1, a = 0.002, hold = 0, d = 0.2, v = 1, detune = 0 } = o;
  const end = t + a + hold + d * 1.65 + 0.02;
  const osc = s.osc(type, f, t, end, detune);
  if (f1) osc.frequency.exponentialRampToValueAtTime(clampF(s, f1), t + pd);
  const g = s.gain(0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v, t + a);
  if (hold) g.gain.setValueAtTime(v, t + a + hold);
  g.gain.setTargetAtTime(0, t + a + hold, Math.max(1e-4, d / 4.5));
  s.chain(osc, g, dest);
  return { osc, g };
}

const thump = (s, dest, t, f0, f1, d, v, pd = 0.06) => tone(s, dest, t, { f: f0, f1, pd, a: 0.0012, d, v });

// modal metal impact / click (replaces sine bells with damped resonant steel)
function metal(s, dest, t, f, d = 0.06, v = 0.5, ratios = [1, 1.72, 2.68, 4.12], spread = 0.03, q = 24) {
  const freqs = ratios.map((r) => f * r);
  const decays = ratios.map((_, i) => Math.max(0.012, d / (1 + i * 0.58)));
  const gains = ratios.map((_, i) => v / (1 + i * 0.65));
  return s.modal(dest, t, { freqs, decays, gains, excDur: 0.003, excKind: 'white', q, spread });
}

// metallic ring helper (for tuned chime/UI cues only, still softened and modal-leaning)
const METAL = [1, 2.76, 5.4, 8.93];
function ring(s, dest, t, f, d, v, ratios = METAL, spread = 0.02) {
  ratios.forEach((r, i) => {
    const ff = f * r * s.j(spread);
    if (ff > s.c.sampleRate * 0.42) return;
    tone(s, dest, t, { type: 'sine', f: ff, a: 0.0008, d: d / (1 + i * 0.65), v: v / (1 + i * 0.75) });
  });
}

function crackle(s, dest, t, o) { return nz(s, dest, t, { kind: 'crackle', type: 'bandpass', q: 0.6, ...o }); }

function ringmod(s, input, freq, t0, t1, type = 'sine') {
  const g = s.gain(0);
  s.osc(type, freq, t0, t1).connect(g.gain);
  input.connect(g);
  return g;
}

// output bus with optional warm asymmetric saturation and baked reverb tail
function bus(s, out, drive = 0, wet = 0, time = 1.2, decay = 3, bright = 0.55, asym = 0.14) {
  const b = s.gain(1);
  let last = b;
  if (drive) {
    const sh = asym ? s.softSat(drive, asym, '2x') : s.shaper(drive);
    b.connect(sh);
    last = sh;
  }
  last.connect(out);
  if (wet) s.verb(last, out, wet, time, decay, bright);
  return b;
}

// stereo widen: subtle Haas delay with gentle HF rolloff on the delayed side
function wide(s, src, out, ms = 11, amt = 0.6) {
  if (!s.c.createChannelMerger) { src.connect(out); return; }
  const m = s.c.createChannelMerger(2);
  const dl = s.delay(ms / 1000, 0.05);
  const lp = s.bq('lowpass', 7200, 0.707);
  const gL = s.gain(1), gR = s.gain(amt);
  const gD = s.gain(1 - amt * 0.45);
  src.connect(gL); gL.connect(m, 0, 0);
  src.connect(gD); gD.connect(m, 0, 1);
  src.connect(dl); dl.connect(lp); lp.connect(gR); gR.connect(m, 0, 1);
  m.connect(out);
}

function beep(s, dest, t, f, d, v = 1, type = 'sine', a = 0.003) { return tone(s, dest, t, { type, f, a, d, v }); }

function servo(s, dest, t, f0, f1, dur, v = 0.5) {
  const o1 = s.sweep('sawtooth', f0, f1, t, dur);
  const o2 = s.sweep('square', f0 * 1.5, f1 * 1.5, t, dur);
  const bp = s.bq('bandpass', clampF(s, f0 * 2.8), 2.8);
  bp.frequency.setValueAtTime(clampF(s, f0 * 2.8), t);
  bp.frequency.exponentialRampToValueAtTime(clampF(s, f1 * 2.8), t + dur);
  const g = s.ahr(t, dur * 0.12, dur * 0.62, dur * 0.26, v);
  const m = s.mix(o1, s.chain(o2, s.gain(0.32)));
  // subtle brush/gear friction
  nz(s, dest, t, { kind: 'pink', type: 'bandpass', f: f0 * 3.5, f1: f1 * 3.5, q: 2.2, a: dur * 0.15, hold: dur * 0.5, d: dur * 0.3, v: v * 0.18 });
  s.chain(m, bp, g, dest);
}

const hiss = (s, dest, t, d, v = 0.4, f = 4800) => nz(s, dest, t, { type: 'highpass', f, q: 0.55, a: 0.008, hold: d * 0.28, d, v });

// ================================================================== physical firearm model
// 5-layer acoustic synthesis:
//   1. Friedlander N-wave shockfront + supersonic gunpowder crack (asymmetric blast noise)
//   2. Caliber-specific barrel/chamber resonance (damped comb loop + sweeping formant)
//   3. Chest pressure wave (driven low-end thump + sub decay)
//   4. Multi-stage modal mechanical action (pin/unlock/carrier slam/return)
//   5. Discrete stereo early slapback reflections + dark rolling outdoor tail
function firearm(s, out, P) {
  const b = bus(s, out, P.drive ?? 2.3, P.verb ?? 0.36, P.verbT ?? 1.5, P.verbD ?? 2.9, P.verbBright ?? 0.45, P.asym ?? 0.18);
  const core = s.gain(1);
  wide(s, core, b, P.widthMs ?? 7, P.width ?? 0.42);

  // 1. Friedlander shockfront + supersonic muzzle crack
  s.nwave(core, 0, {
    dur: P.nwDur ?? 0.0065,
    peak: P.nwPeak ?? 1.0,
    negRatio: P.nwNeg ?? 0.42,
    drive: P.nwDrive ?? 2.4,
    gain: P.nw ?? 0.95,
  });
  nz(s, core, 0, {
    kind: 'blast', type: 'highpass', f: P.crackF ?? 2600, q: 0.65,
    a: 0.00025, d: P.crackD ?? 0.015, v: P.crack ?? 1.05,
  });
  // upper-air crisp transient bite
  nz(s, core, 0.0004, {
    kind: 'white', type: 'bandpass', f: P.snapF ?? 5600, q: 0.75,
    a: 0.0002, d: (P.crackD ?? 0.015) * 0.7, v: (P.crack ?? 1.0) * 0.42,
  });

  // 2. Chamber & barrel body through damped comb resonator
  const chamber = s.gain(1);
  nz(s, chamber, 0, {
    kind: 'blast', type: 'bandpass', f: P.bodyF ?? 1100, f1: (P.bodyF ?? 1100) * 0.38,
    q: P.bodyQ ?? 0.9, a: 0.0007, d: P.bodyD ?? 0.085, v: P.body ?? 0.95,
  });
  nz(s, chamber, 0.002, {
    kind: 'pink', type: 'lowpass', f: P.gasF ?? 2600, f1: (P.gasF ?? 2600) * 0.22,
    q: 0.65, a: 0.002, d: (P.bodyD ?? 0.085) * 1.45, v: (P.body ?? 0.95) * 0.52,
  });
  chamber.connect(core);

  // 3. Chest pressure wave (sub + tight punch)
  const punchBus = s.gain(1);
  punchBus.connect(s.softSat(P.punchDrive ?? 1.8, 0.16)).connect(core);
  thump(s, punchBus, 0, P.thumpF0 ?? 165, P.thumpF1 ?? 48, P.thumpD ?? 0.12, P.thump ?? 0.95, P.thumpPD ?? 0.055);
  if (P.sub) {
    thump(s, punchBus, 0.001, (P.thumpF0 ?? 165) * 0.55, P.subF1 ?? 32, (P.thumpD ?? 0.12) * 1.5, P.sub, (P.thumpPD ?? 0.055) * 1.4);
  }

  // 4. Multi-stage mechanical action (modal steel, zero sine chimes)
  if (P.mech) {
    // firing pin / hammer snap
    metal(s, core, 0.001, P.pinF ?? 3800, 0.016, P.mech * 0.42, [1, 1.85, 2.9], 0.04, 18);
    // bolt unlock / slide rear stroke
    if (P.boltBackT) {
      metal(s, core, P.boltBackT * s.j(0.06), P.mechF ?? 2400, 0.032, P.mech * 0.85, [1, 1.62, 2.48, 3.8], 0.035, 24);
      nz(s, core, Math.max(0.002, P.boltBackT - 0.006), { kind: 'grit', type: 'bandpass', f: (P.mechF ?? 2400) * 1.15, q: 1.8, a: 0.003, d: 0.022, v: P.mech * 0.55 });
    }
    // carrier / slide forward slam
    if (P.boltFwdT) {
      metal(s, core, P.boltFwdT * s.j(0.05), (P.mechF ?? 2400) * 1.18, 0.036, P.mech * 1.0, [1, 1.74, 2.86, 4.3], 0.03, 26);
      thump(s, core, P.boltFwdT * s.j(0.05), 340, 140, 0.024, P.mech * 0.45, 0.018);
    }
  }

  // 5. Discrete stereo early slapbacks + rolling outdoor tail
  const tl = s.gain(1);
  wide(s, tl, b, P.tailWidthMs ?? 19, 0.88);
  nz(s, tl, 0.005, {
    kind: 'pink', type: 'lowpass', f: P.tailF ?? 1700, f1: Math.max(120, (P.tailF ?? 1700) * 0.2),
    q: 0.6, a: 0.01, d: P.tailD ?? 0.5, v: P.tail ?? 0.36,
  });
  nz(s, tl, 0.015, {
    kind: 'brown', type: 'lowpass', f: 460, f1: 120,
    q: 0.7, a: 0.02, d: (P.tailD ?? 0.5) * 1.15, v: (P.tail ?? 0.36) * 0.48,
  });
  if (P.taps !== false) {
    s.slapback(chamber, b, P.taps || [
      [38 + s.r(-4, 5), 0.22, 3200, -0.52],
      [74 + s.r(-6, 7), 0.15, 2200, 0.58],
      [122 + s.r(-8, 9), 0.09, 1450, -0.34],
    ]);
  }
  return core;
}
// backward-compatible alias so older/merged recipes never throw ReferenceError
const gun = firearm;

// ================================================================== weapons (14)
const WEAPONS = {
  // SR-8 Wraith — suppressed subsonic rifle: muffled cough + action clack, almost no tail
  // TODO(@aduracak): audio pass
  suppressed: {
    dur: 0.42,
    build(s, o) {
      const b = bus(s, o, 1.2, 0.06, 0.4, 7);
      nz(s, b, 0, { kind: 'pink', type: 'lowpass', f: 1500, f1: 520, q: 0.7, a: 0.0012, d: 0.07, v: 0.95 });
      nz(s, b, 0, { kind: 'white', type: 'bandpass', f: 2600, q: 1.1, a: 0.0006, d: 0.018, v: 0.4 });
      thump(s, b, 0, 150, 60, 0.07, 0.62);
      metal(s, b, 0.012, 2300, 0.03, 0.42, [1, 1.7, 2.8], 0.03, 24);
      metal(s, b, 0.05, 1700, 0.035, 0.3, [1, 1.62, 2.6], 0.03, 22);
    },
  },
  // AR-7 Warden — crisp 5.56mm NATO assault rifle
  rifle: {
    dur: 1.15,
    build: (s, o) => firearm(s, o, {
      nwDur: 0.0055, nw: 1.05, crackF: 2850, snapF: 6200, crackD: 0.014, crack: 1.12,
      bodyF: 1080, bodyD: 0.09, bodyQ: 0.9, gasF: 2900,
      barrelMs: 2.1, barrelFb: 0.5, barrelDamp: 3900, barrelWet: 0.48,
      thumpF0: 175, thumpF1: 52, thumpD: 0.11, thump: 0.95, sub: 0.35,
      mech: 0.22, pinF: 4100, mechF: 2650, boltBackT: 0.024, boltFwdT: 0.056,
      tailF: 1850, tailD: 0.56, tail: 0.36, drive: 2.5, verb: 0.38, verbT: 1.6, taps: false,
    }),
  },
  // SMG-40 Hornet — fast dry 9mm blowback submachine gun
  smg: {
    dur: 0.65,
    build: (s, o) => firearm(s, o, {
      nwDur: 0.004, nw: 0.85, crackF: 3600, snapF: 7200, crackD: 0.009, crack: 0.95,
      bodyF: 1680, bodyD: 0.052, bodyQ: 1.05, gasF: 3400,
      barrelMs: 1.4, barrelFb: 0.44, barrelDamp: 4800, barrelWet: 0.42,
      thumpF0: 215, thumpF1: 86, thumpD: 0.065, thump: 0.68, sub: 0.15,
      mech: 0.26, pinF: 4600, mechF: 3250, boltBackT: 0.015, boltFwdT: 0.032,
      tailF: 2200, tailD: 0.24, tail: 0.24, drive: 2.2, verb: 0.24, verbT: 1.1,
      taps: false,
    }),
  },
  // SG-12 Breaker — heavy 12-gauge pump-action shotgun
  shotgun: {
    dur: 1.75,
    build(s, o) {
      const core = firearm(s, o, {
        nwDur: 0.011, nw: 1.25, nwDrive: 2.8, crackF: 1750, snapF: 4400, crackD: 0.022, crack: 1.2,
        bodyF: 680, bodyD: 0.165, bodyQ: 0.65, gasF: 2100, body: 1.15,
        barrelMs: 3.4, barrelFb: 0.56, barrelDamp: 2900, barrelWet: 0.55,
        thumpF0: 128, thumpF1: 42, thumpD: 0.28, thump: 1.35, thumpPD: 0.09, sub: 0.68, subF1: 28,
        mech: 0.16, pinF: 3200, mechF: 1850, boltBackT: 0.03,
        tailF: 1280, tailD: 0.98, tail: 0.58, drive: 3.1, asym: 0.22, verb: 0.48, verbT: 1.9, verbD: 2.4,
        taps: [[44, 0.28, 2900, -0.55], [88, 0.2, 1900, 0.62], [148, 0.12, 1300, -0.38]],
      });
      // thick wad & pellet air-rip spread over first 18 ms
      for (let i = 0; i < 6; i++) {
        nz(s, core, 0.001 + s.r(0, 0.018), { kind: 'blast', type: 'highpass', f: 2800 + s.r(-400, 900), a: 0.0003, d: 0.009, v: 0.36 });
      }
    },
  },
  // DMR-3 Longbow — violent 7.62 NATO precision rifle
  dmr: {
    dur: 1.65,
    build: (s, o) => firearm(s, o, {
      nwDur: 0.0085, nw: 1.28, nwDrive: 2.9, crackF: 3150, snapF: 7000, crackD: 0.019, crack: 1.35,
      bodyF: 1260, bodyD: 0.118, bodyQ: 0.85, gasF: 3100, body: 1.05,
      barrelMs: 2.8, barrelFb: 0.55, barrelDamp: 4100, barrelWet: 0.52,
      thumpF0: 182, thumpF1: 46, thumpD: 0.18, thump: 1.18, thumpPD: 0.07, sub: 0.52, subF1: 30,
      mech: 0.24, pinF: 3900, mechF: 2350, boltBackT: 0.028, boltFwdT: 0.068,
      tailF: 1950, tailD: 0.92, tail: 0.48, drive: 2.9, asym: 0.2, verb: 0.5, verbT: 2.1, verbD: 2.3,
      taps: [[46, 0.28, 3600, -0.58], [94, 0.21, 2400, 0.64], [162, 0.14, 1500, -0.42]],
    }),
  },
  // LMG-90 Bulwark — deep throaty 7.62 belt-fed machine gun with audible link rattle
  lmg: {
    dur: 1.1,
    build(s, o) {
      const core = firearm(s, o, {
        nwDur: 0.007, nw: 1.12, crackF: 2550, snapF: 5400, crackD: 0.014, crack: 1.1,
        bodyF: 880, bodyD: 0.092, bodyQ: 0.82, gasF: 2400, body: 1.05,
        barrelMs: 2.4, barrelFb: 0.52, barrelDamp: 3500, barrelWet: 0.48,
        thumpF0: 148, thumpF1: 44, thumpD: 0.14, thump: 1.18, sub: 0.46, subF1: 30,
        mech: 0.3, pinF: 3500, mechF: 1850, boltBackT: 0.022, boltFwdT: 0.052,
        tailF: 1600, tailD: 0.52, tail: 0.42, drive: 2.9, asym: 0.2, verb: 0.4, verbT: 1.65, taps: false,
      });
      // metallic belt-link & feed-tray rattle
      for (let i = 0; i < 3; i++) {
        metal(s, core, s.r(0.045, 0.085), s.r(3800, 6200), 0.028, s.r(0.11, 0.19), [1, 1.48, 2.32], 0.05, 30);
      }
      nz(s, core, 0.048, { kind: 'grit', type: 'bandpass', f: 3900, q: 2, a: 0.002, d: 0.036, v: 0.14 });
    },
  },
  // P-9 Sidekick — crisp 9mm service pistol with sharp slide cycle
  pistol: {
    dur: 0.72,
    build: (s, o) => firearm(s, o, {
      nwDur: 0.0042, nw: 0.92, crackF: 3150, snapF: 6800, crackD: 0.011, crack: 1.05,
      bodyF: 1520, bodyD: 0.058, bodyQ: 0.95, gasF: 3300,
      barrelMs: 1.35, barrelFb: 0.42, barrelDamp: 4700, barrelWet: 0.38,
      thumpF0: 205, thumpF1: 78, thumpD: 0.075, thump: 0.74, sub: 0.18,
      mech: 0.28, pinF: 4900, mechF: 3500, boltBackT: 0.014, boltFwdT: 0.036,
      tailF: 2000, tailD: 0.32, tail: 0.28, drive: 2.3, verb: 0.3, verbT: 1.25,
      taps: false,
    }),
  },
  // RV-44 Magnum — raw un-baffled cylinder-gap bark + heavy steel frame resonance
  revolver: {
    dur: 1.6,
    build(s, o) {
      const core = firearm(s, o, {
        nwDur: 0.0095, nw: 1.3, nwDrive: 3.3, crackF: 2350, snapF: 5800, crackD: 0.022, crack: 1.4,
        bodyF: 880, bodyD: 0.135, bodyQ: 0.7, gasF: 2600, body: 1.15,
        barrelMs: 2.2, barrelFb: 0.48, barrelDamp: 3400, barrelWet: 0.42,
        thumpF0: 142, thumpF1: 38, thumpD: 0.24, thump: 1.32, thumpPD: 0.085, sub: 0.6, subF1: 28,
        mech: 0.18, pinF: 3600, mechF: 2100, boltBackT: 0.018,
        tailF: 1550, tailD: 0.92, tail: 0.55, drive: 3.5, asym: 0.28, verb: 0.5, verbT: 2.0, verbD: 2.4,
        taps: [[42, 0.28, 3300, -0.58], [86, 0.22, 2200, 0.62], [148, 0.14, 1450, -0.4]],
      });
      // solid steel frame + cylinder gap ring
      metal(s, core, 0.002, 1180, 0.16, 0.22, [1, 1.92, 3.14, 4.7], 0.02, 34);
    },
  },
  // MP-18 Stinger — ultra-tight rapid machine pistol
  machine_pistol: {
    dur: 0.52,
    build: (s, o) => firearm(s, o, {
      nwDur: 0.0034, nw: 0.8, crackF: 4100, snapF: 8000, crackD: 0.008, crack: 0.95,
      bodyF: 2050, bodyD: 0.038, bodyQ: 1.15, gasF: 3800,
      barrelMs: 1.05, barrelFb: 0.38, barrelDamp: 5400, barrelWet: 0.36,
      thumpF0: 255, thumpF1: 112, thumpD: 0.048, thump: 0.52, sub: 0,
      mech: 0.26, pinF: 5200, mechF: 3900, boltBackT: 0.011, boltFwdT: 0.025,
      tailF: 2400, tailD: 0.2, tail: 0.18, drive: 2.1, verb: 0.2, verbT: 0.95,
      taps: false,
    }),
  },
  // SO-2 Hacksaw — brutal unburned-powder sawed-off double barrel
  sawedoff: {
    dur: 1.85,
    build(s, o) {
      const core = firearm(s, o, {
        nwDur: 0.013, nw: 1.38, nwDrive: 3.6, crackF: 1450, snapF: 4000, crackD: 0.026, crack: 1.3,
        bodyF: 520, bodyD: 0.21, bodyQ: 0.52, gasF: 1750, body: 1.25,
        barrelMs: 2.7, barrelFb: 0.46, barrelDamp: 2400, barrelWet: 0.46,
        thumpF0: 106, thumpF1: 32, thumpD: 0.36, thump: 1.45, thumpPD: 0.11, sub: 0.85, subF1: 24,
        mech: 0.14, pinF: 2900, mechF: 1650,
        tailF: 980, tailD: 1.15, tail: 0.66, drive: 4.1, asym: 0.3, verb: 0.52, verbT: 2.1, verbD: 2.1,
        taps: [[48, 0.32, 2600, -0.6], [96, 0.24, 1750, 0.65], [164, 0.15, 1150, -0.42]],
      });
      for (let i = 0; i < 8; i++) {
        nz(s, core, s.r(0, 0.022), { kind: 'blast', type: 'highpass', f: 2200 + s.r(-300, 900), a: 0.0003, d: 0.011, v: 0.42 });
      }
    },
  },
  // GL-6 Thumper — authentic hollow 40mm aluminum tube "THOOMP"
  grenade_launcher: {
    dur: 1.1,
    build(s, o) {
      const b = bus(s, o, 1.9, 0.32, 1.35, 3.2, 0.48, 0.18);
      const core = s.gain(1); wide(s, core, b, 8, 0.48);
      // propellant pop + short shockwave
      s.nwave(core, 0, { dur: 0.009, peak: 0.9, negRatio: 0.38, drive: 1.8, gain: 0.65 });
      const tube = s.gain(1);
      nz(s, tube, 0, { kind: 'blast', type: 'bandpass', f: 410, f1: 165, q: 5.5, a: 0.0018, d: 0.15, v: 1.3 });
      thump(s, tube, 0, 215, 68, 0.14, 1.05, 0.075);
      tone(s, tube, 0.002, { type: 'triangle', f: 295, f1: 132, pd: 0.085, d: 0.11, v: 0.38 });
      tube.connect(core);
      // aluminum 40mm barrel resonance (~4.8 ms comb)
      s.barrelComb(tube, core, { delayMs: 4.8 * s.j(0.03), feedback: 0.62, dampHz: 1850, wet: 0.68 });
      // breech latch click + spinning grenade whoosh leaving tube
      metal(s, core, 0.042, 1780, 0.04, 0.28, [1, 1.84, 3.1], 0.03, 22);
      nz(s, core, 0.014, { kind: 'pink', type: 'bandpass', f: 950, f1: 420, q: 1.4, a: 0.018, d: 0.38, v: 0.32 });
      nz(s, core, 0, { kind: 'blast', type: 'highpass', f: 2400, a: 0.0005, d: 0.012, v: 0.42 });
      s.slapback(tube, b, [[36, 0.2, 2400, -0.45], [76, 0.12, 1500, 0.52]]);
    },
  },
  // RL-8 Hammer — recoilless backblast + violent solid-fuel rocket motor roar
  rocket: {
    dur: 2.1,
    build(s, o) {
      const b = bus(s, o, 2.2, 0.46, 2.1, 2.3, 0.46, 0.22);
      const w = s.gain(1); wide(s, w, b, 14, 0.78);
      // igniter crack + backblast pressure kick
      s.nwave(w, 0, { dur: 0.011, peak: 1.15, negRatio: 0.48, drive: 2.5, gain: 0.9 });
      thump(s, w, 0, 138, 36, 0.28, 1.28, 0.09);
      nz(s, w, 0, { kind: 'blast', type: 'lowpass', f: 3200, f1: 380, a: 0.001, d: 0.2, v: 0.95 });
      // dual-bandpass turbulent solid-fuel jet roar receding with Doppler shift
      const src1 = s.noise('white', 0, 1.95);
      const bp1 = s.bq('bandpass', 580, 1.25);
      bp1.frequency.setValueAtTime(520, 0);
      bp1.frequency.exponentialRampToValueAtTime(2900, 0.22);
      bp1.frequency.exponentialRampToValueAtTime(680, 1.75);
      s.chain(src1, bp1, s.env(s.gain(0), 0, [[0.03, 0.95], [0.24, 0.68], [1.45, 0, 'lin']]), w);
      const src2 = s.noise('brown', 0, 1.95);
      const lp2 = s.bq('lowpass', 380, 0.8);
      lp2.frequency.setValueAtTime(480, 0);
      lp2.frequency.exponentialRampToValueAtTime(140, 1.8);
      s.chain(src2, lp2, s.env(s.gain(0), 0, [[0.04, 1.1], [0.35, 0.72], [1.4, 0, 'lin']]), w);
      // propellant crackle
      crackle(s, w, 0.015, { f: 3400, a: 0.02, hold: 0.35, d: 0.9, v: 1.35 });
      // hollow launcher tube ring
      s.barrelComb(s.chain(s.noise('blast', 0, 0.14), s.perc(0, 0.001, 0.5, 0.08)), w, { delayMs: 5.5, feedback: 0.52, dampHz: 1700, wet: 0.45 });
      s.slapback(w, b, [[52, 0.22, 2200, -0.55], [114, 0.14, 1300, 0.6]]);
    },
  },
  // PX-2 Ember — grounded industrial sci-fi plasma bolt (superheated air implosion + magnetic coil)
  plasma: {
    dur: 1.05,
    build(s, o) {
      const b = bus(s, o, 1.8, 0.38, 1.35, 2.8, 0.58, 0.16);
      const w = s.gain(1); wide(s, w, b, 11, 0.72);
      // superheated air expansion snap
      s.nwave(w, 0, { dur: 0.006, peak: 1.05, negRatio: 0.5, drive: 2.3, gain: 0.85 });
      // magnetic coil punch
      thump(s, w, 0, 190, 48, 0.14, 0.95, 0.055);
      // plasma bolt resonant sweep (tighter, less "laser toy" than before)
      const lp = s.bq('lowpass', 3600, 6.5);
      lp.frequency.setValueAtTime(4600, 0);
      lp.frequency.exponentialRampToValueAtTime(420, 0.19);
      const a = s.sweep('sawtooth', 760, 110, 0, 0.17, 0.36);
      const c = s.sweep('triangle', 1140, 165, 0, 0.17, 0.36);
      s.chain(s.mix(a, s.chain(c, s.gain(0.6))), lp, s.perc(0, 0.0015, 0.85, 0.2), w);
      // short coil discharge FM snap
      const car = s.sweep('sine', 1380, 260, 0, 0.1, 0.26);
      const mod = s.sweep('sine', 2100, 340, 0, 0.1, 0.26);
      const mg = s.gain(760); mod.connect(mg); mg.connect(car.frequency);
      s.chain(car, s.perc(0, 0.001, 0.32, 0.1), w);
      // ionized crackle & thermal hiss
      crackle(s, w, 0.002, { f: 4200, q: 0.9, a: 0.001, hold: 0.05, d: 0.24, v: 1.25 });
      nz(s, w, 0, { kind: 'blast', type: 'highpass', f: 5200, a: 0.0006, d: 0.28, v: 0.38 });
      metal(s, w, 0.012, 2200, 0.04, 0.16, [1, 1.9, 3.1], 0.03, 24);
    },
  },
  // ARC-5 Stormcaller — realistic high-voltage dielectric breakdown lightning whip
  arc: {
    dur: 0.95,
    build(s, o) {
      const b = bus(s, o, 2.8, 0.32, 1.15, 3.3, 0.62, 0.2);
      const w = s.gain(1); wide(s, w, b, 9, 0.88);
      // sharp dielectric whip crack
      s.nwave(w, 0, { dur: 0.004, peak: 1.2, negRatio: 0.45, drive: 3.0, gain: 0.85 });
      nz(s, w, 0, { kind: 'blast', type: 'highpass', f: 2200, a: 0.0002, d: 0.018, v: 0.95 });
      // sustained sputtering plasma arc
      crackle(s, w, 0, { type: 'highpass', f: 1700, a: 0.001, hold: 0.09, d: 0.34, v: 3.2 });
      crackle(s, w, 0.008, { f: 5400, q: 0.85, a: 0.001, hold: 0.07, d: 0.22, v: 2.6, rate: 1.8 });
      // 60/120 Hz transformer buzz with erratic arc dropout gating
      const buzz = s.mix(s.osc('sawtooth', 60 * s.j(0.03), 0, 0.5), s.osc('sawtooth', 120 * s.j(0.03), 0, 0.5), s.osc('square', 180, 0, 0.5));
      const bp = s.bq('bandpass', 780, 1.4);
      const g = s.gain(0);
      let t = 0; g.gain.setValueAtTime(0, 0);
      while (t < 0.34) {
        g.gain.setValueAtTime(s.r(0.12, 0.68) * (1 - t / 0.38), t);
        t += s.r(0.007, 0.028);
      }
      g.gain.setValueAtTime(0, t);
      s.chain(buzz, bp, g, w);
      thump(s, w, 0, 130, 42, 0.14, 0.72, 0.05);
      // ozone sizzle tail
      nz(s, w, 0.02, { type: 'bandpass', f: 6800, q: 1.2, a: 0.01, d: 0.4, v: 0.22 });
    },
  },
  // RL-X Lance — Mach-7 hypersonic railgun shot
  railgun: {
    dur: 2.5,
    build(s, o) {
      const b = bus(s, o, 2.6, 0.54, 2.5, 2.0, 0.68, 0.22);
      const w = s.gain(1); wide(s, w, b, 15, 0.92);
      // Mach-7 shockfront N-wave + ballistic whip
      s.nwave(w, 0, { dur: 0.007, peak: 1.38, negRatio: 0.52, drive: 3.4, gain: 1.2 });
      nz(s, w, 0, { kind: 'blast', type: 'highpass', f: 1850, a: 0.00025, d: 0.028, v: 1.4 });
      // electromagnetic rail snap (ring-mod whip)
      const z = s.sweep('sawtooth', 5400, 150, 0, 0.09, 0.28);
      const rm = ringmod(s, z, 1680, 0, 0.28);
      s.chain(rm, s.bq('highpass', 380), s.perc(0, 0.0005, 0.85, 0.16), w);
      // metallic rail vibration (modal steel)
      metal(s, w, 0.004, 1420, 0.28, 0.45, [1, 1.56, 2.42, 3.68, 5.1], 0.025, 36);
      // vacuum-collapse sub boom
      thump(s, w, 0, 118, 28, 0.52, 1.45, 0.14);
      nz(s, w, 0, { kind: 'blast', type: 'lowpass', f: 2600, f1: 180, a: 0.001, d: 0.34, v: 0.9 });
      // ionized air sizzle + thunderous rolling canyon tail
      nz(s, w, 0.02, { type: 'bandpass', f: 7200, q: 1.4, a: 0.015, hold: 0.06, d: 0.92, v: 0.36 });
      nz(s, w, 0.03, { kind: 'brown', type: 'lowpass', f: 380, a: 0.04, d: 1.9, v: 0.72 });
      s.slapback(w, b, [[56, 0.28, 3200, -0.62], [118, 0.22, 2000, 0.66], [198, 0.14, 1250, -0.45]]);
    },
  },
};

// ================================================================== gun mechanics & foley
const GUNMECH = {
  // bolt-action cycle: lift, pull back (case out), push forward, lock down
  // TODO(@aduracak): audio pass
  bolt_cycle: {
    dur: 0.62,
    build(s, o) {
      const b = bus(s, o, 1.2, 0.08, 0.4, 8);
      metal(s, b, 0, 2400, 0.03, 0.5, [1, 1.7, 2.75], 0.03, 24);
      nz(s, b, 0.05, { kind: 'grit', type: 'bandpass', f: 1700, f1: 2500, q: 1.5, a: 0.01, hold: 0.05, d: 0.03, v: 0.55 });
      metal(s, b, 0.12, 1600, 0.04, 0.55, [1, 1.62, 2.55, 3.85], 0.03, 24);
      nz(s, b, 0.24, { kind: 'grit', type: 'bandpass', f: 2100, f1: 1500, q: 1.5, a: 0.008, hold: 0.045, d: 0.03, v: 0.55 });
      thump(s, b, 0.32, 330, 140, 0.04, 0.5);
      metal(s, b, 0.32, 2050, 0.05, 0.7, [1, 1.74, 2.86, 4.3], 0.028, 28);
      metal(s, b, 0.4, 2700, 0.03, 0.45, [1, 1.66, 2.8], 0.03, 26);
    },
  },
  railgun_charge: {
    dur: 1.4, cat: 'weapon', level: 0.58, variants: 1,
    build(s, o) {
      const b = bus(s, o, 1.4, 0.22, 1.1, 3.2, 0.6);
      const T = 1.1;
      // capacitor bank whine rising
      const a = s.sweep('sawtooth', 110, 1520, 0, T, 1.32);
      const c = s.sweep('sine', 220, 3040, 0, T, 1.32);
      const lp = s.bq('lowpass', 480, 5.5);
      lp.frequency.setValueAtTime(480, 0);
      lp.frequency.exponentialRampToValueAtTime(6400, T);
      const g = s.gain(0.5);
      const tr = s.sweep('sine', 7, 44, 0, T, 1.32);
      const tg = s.gain(0.32); tr.connect(tg); tg.connect(g.gain);
      const env = s.env(s.gain(0), 0, [[0.12, 0.42], [T - 0.12, 1], [0.14, 0, 'lin']]);
      s.chain(s.mix(a, c), lp, g, env, b);
      // heavy relay contactor clunks locking in
      metal(s, b, 0.02, 1450, 0.035, 0.48, [1, 1.72, 2.8], 0.03, 24);
      thump(s, b, 0.02, 240, 110, 0.03, 0.38);
      metal(s, b, 0.56, 1780, 0.03, 0.4, [1, 1.8, 2.9], 0.03, 26);
      // ready lock snap (high-readability mechanical latch + faint cap ping)
      metal(s, b, T, 2600, 0.05, 0.55, [1, 1.64, 2.82], 0.02, 28);
      beep(s, b, T, 2800, 0.09, 0.24, 'triangle');
      crackle(s, b, 0.25, { f: 5500, a: 0.7, d: 0.18, v: 0.45 });
    },
  },
  dry_fire: {
    dur: 0.18,
    build(s, o) {
      const b = bus(s, o, 1.1, 0.04, 0.35, 9);
      // sharp hammer fall + hollow firing pin click
      metal(s, b, 0, 3150, 0.028, 0.78, [1, 1.68, 2.72, 4.1], 0.03, 26);
      nz(s, b, 0, { kind: 'blast', type: 'highpass', f: 3800, a: 0.00025, d: 0.008, v: 0.65 });
      thump(s, b, 0, 380, 150, 0.022, 0.35, 0.015);
      // faint sear reset
      metal(s, b, 0.038, 2350, 0.022, 0.38, [1, 1.9, 3.05], 0.04, 22);
    },
  },
  reload_start: {
    dur: 0.55,
    build(s, o) {
      const b = bus(s, o, 0, 0.08, 0.4, 8);
      // mag catch button press
      metal(s, b, 0, 2950, 0.024, 0.52, [1, 1.72, 2.8], 0.03, 24);
      // polymer/steel mag sliding out of well
      nz(s, b, 0.028, { kind: 'grit', type: 'bandpass', f: 2200, f1: 1400, q: 1.8, a: 0.008, hold: 0.045, d: 0.055, v: 0.52 });
      nz(s, b, 0.03, { kind: 'pink', type: 'bandpass', f: 1100, q: 1.2, a: 0.012, hold: 0.04, d: 0.05, v: 0.3 });
      // mag clearing lip + clatter
      thump(s, b, 0.14, 290, 145, 0.04, 0.34);
      metal(s, b, 0.145, 1380, 0.05, 0.48, [1, 1.62, 2.55, 3.9], 0.035, 22);
    },
  },
  reload_end: {
    dur: 0.68,
    build(s, o) {
      const b = bus(s, o, 1.2, 0.1, 0.42, 8);
      // mag seating thud + steel latch click
      thump(s, b, 0, 390, 155, 0.045, 0.62);
      metal(s, b, 0.004, 1820, 0.04, 0.6, [1, 1.7, 2.65, 3.95], 0.03, 24);
      nz(s, b, 0.006, { kind: 'grit', type: 'bandpass', f: 2400, q: 1.6, a: 0.004, d: 0.03, v: 0.35 });
      // charging handle / bolt pulled back
      nz(s, b, 0.17, { kind: 'grit', type: 'bandpass', f: 1900, f1: 2600, q: 1.5, a: 0.012, hold: 0.045, d: 0.032, v: 0.56 });
      metal(s, b, 0.21, 2150, 0.028, 0.42, [1, 1.8, 3.0], 0.04, 24);
      // bolt slam home (sharp metallic lock + receiver knock)
      nz(s, b, 0.285, { kind: 'blast', type: 'highpass', f: 2600, a: 0.0003, d: 0.012, v: 0.72 });
      thump(s, b, 0.285, 460, 175, 0.048, 0.55);
      metal(s, b, 0.288, 2450, 0.055, 0.74, [1, 1.66, 2.74, 4.2], 0.03, 28);
    },
  },
  shell_insert: {
    dur: 0.32,
    build(s, o) {
      const b = bus(s, o, 0, 0.06, 0.35, 8);
      // rubbery/hull slide into loading port
      nz(s, b, 0, { kind: 'pink', type: 'bandpass', f: 1450, q: 1.6, a: 0.006, hold: 0.028, d: 0.032, v: 0.36 });
      // crisp brass base clicking past shell catch
      thump(s, b, 0.058, 340, 165, 0.035, 0.48);
      metal(s, b, 0.06, 2050, 0.036, 0.52, [1, 1.78, 3.1], 0.035, 25);
    },
  },
  // Two-stroke tactical shotgun pump: CHK-CHK (slide unlock/rack + forward lock)
  pump: {
    dur: 0.52,
    build(s, o) {
      const b = bus(s, o, 1.4, 0.08, 0.4, 8);
      // back stroke (action bars scraping + rear stop)
      nz(s, b, 0, { kind: 'grit', type: 'bandpass', f: 1350, f1: 1800, q: 1.4, a: 0.008, hold: 0.038, d: 0.028, v: 0.62 });
      metal(s, b, 0.056, 1520, 0.042, 0.68, [1, 1.62, 2.55, 3.85], 0.03, 24);
      thump(s, b, 0.056, 260, 118, 0.048, 0.58);
      // forward stroke (shell chamber + locking lug snap)
      nz(s, b, 0.165, { kind: 'grit', type: 'bandpass', f: 1600, f1: 2300, q: 1.4, a: 0.006, hold: 0.032, d: 0.028, v: 0.64 });
      metal(s, b, 0.215, 1980, 0.05, 0.82, [1, 1.74, 2.86, 4.35], 0.028, 28);
      thump(s, b, 0.215, 310, 130, 0.052, 0.68);
      nz(s, b, 0.215, { kind: 'blast', type: 'highpass', f: 3000, a: 0.0003, d: 0.01, v: 0.42 });
    },
  },
  equip: {
    dur: 0.46,
    build(s, o) {
      const b = bus(s, o, 0, 0.06, 0.35, 8);
      // cloth/sling handling rustle
      nz(s, b, 0, { kind: 'pink', type: 'bandpass', f: 1150, f1: 1650, q: 0.75, a: 0.032, hold: 0.055, d: 0.085, v: 0.42 });
      nz(s, b, 0.02, { kind: 'grit', type: 'bandpass', f: 2300, q: 1.2, a: 0.018, hold: 0.03, d: 0.05, v: 0.24 });
      // receiver knock & sling swivel latch
      metal(s, b, 0.125, 2250, 0.045, 0.58, [1, 1.72, 2.95], 0.035, 24);
      thump(s, b, 0.122, 290, 138, 0.04, 0.42);
      metal(s, b, 0.2, 3400, 0.028, 0.32, [1, 1.64, 2.7], 0.04, 26);
    },
  },
  heat_vent: {
    dur: 1.35, level: 0.52,
    build(s, o) {
      const b = bus(s, o, 1.1, 0.16, 0.75, 4.5);
      const w = s.gain(1); wide(s, w, b, 10, 0.8);
      // vent latch pop
      metal(s, w, 0, 2550, 0.038, 0.52, [1, 1.76, 3.0], 0.03, 25);
      thump(s, w, 0, 260, 110, 0.04, 0.38);
      // pressurized steam release
      nz(s, w, 0.006, { type: 'highpass', f: 2800, f1: 6200, q: 0.65, a: 0.018, hold: 0.24, d: 0.62, v: 0.82, sweep: 0.8 });
      nz(s, w, 0.006, { kind: 'pink', type: 'bandpass', f: 1350, f1: 2200, q: 2.2, a: 0.02, hold: 0.18, d: 0.42, v: 0.28, sweep: 0.5 });
      // thermal cooling metal ticks
      metal(s, w, 0.58, 4100, 0.025, 0.18, [1, 1.82], 0.05, 32);
      metal(s, w, 0.84, 3750, 0.022, 0.14, [1, 1.9], 0.05, 32);
    },
  },
  // NEW: empty brass casing bouncing on concrete/gravel (2-3 micro-bounces)
  shell_brass: {
    dur: 0.48, cat: 'gunmech', level: 0.34, variants: 3, gap: 0.06, max: 5, ref: 2.5,
    build(s, o) {
      const b = bus(s, o, 0, 0.08, 0.35, 8);
      const bounces = s.rand() < 0.5 ? 2 : 3;
      const baseF = s.r(5000, 6600);
      let t = 0.0;
      for (let i = 0; i < bounces; i++) {
        const vol = Math.pow(0.58, i) * s.r(0.82, 1.0);
        const f = baseF * s.j(0.06);
        metal(s, b, t, f, 0.042 / (1 + i * 0.25), vol * 0.85, [1, 1.38, 1.76], 0.04, 38);
        nz(s, b, t, { kind: 'debris', type: 'highpass', f: 3800, a: 0.0003, d: 0.012, v: vol * 0.28 });
        t += s.r(0.09, 0.16) * Math.pow(0.76, i);
        if (t > 0.38) break;
      }
    },
  },
  // NEW: hollow plastic shotgun hull + brass base tick
  shell_shotgun: {
    dur: 0.48, cat: 'gunmech', level: 0.36, variants: 2, gap: 0.08, max: 4, ref: 2.8,
    build(s, o) {
      const b = bus(s, o, 0, 0.08, 0.35, 8);
      const hullF = s.r(1250, 1750);
      const baseF = s.r(5400, 7400);
      for (let i = 0; i < 2; i++) {
        const t = i === 0 ? 0 : s.r(0.13, 0.2);
        const vol = i === 0 ? 1.0 : 0.54;
        // hollow plastic hull knock
        metal(s, b, t, hullF * s.j(0.06), 0.036, vol * 0.72, [1, 1.54], 0.05, 14);
        thump(s, b, t, 310, 160, 0.025, vol * 0.32, 0.015);
        // light brass rim tick
        metal(s, b, t + 0.003, baseF * s.j(0.06), 0.028, vol * 0.34, [1, 1.36], 0.05, 34);
      }
    },
  },
  // NEW: subtle dry magazine-spring / hollow-receiver low-ammo click
  low_ammo_click: {
    dur: 0.14, cat: 'gunmech', level: 0.32, variants: 2, gap: 0.04, max: 3, ref: 2,
    build(s, o) {
      const b = bus(s, o, 0, 0.03, 0.25, 10);
      metal(s, b, 0, s.r(2750, 3450), 0.026, 0.72, [1, 1.62, 2.58], 0.04, 24);
      nz(s, b, 0, { kind: 'white', type: 'bandpass', f: 4200, q: 2.2, a: 0.0003, d: 0.01, v: 0.5 });
      metal(s, b, 0.022, s.r(1900, 2350), 0.02, 0.36, [1, 1.85], 0.05, 22);
    },
  },
};

// ================================================================== explosions & impacts
// 3-stage physical explosion:
//   1. Friedlander shockfront + supersonic crack
//   2. Overdriven fireball roar + deep chest sub concussion
//   3. Stereo slapbacks + granular debris/shrapnel rain
function blast(s, o, P) {
  const b = bus(s, o, P.drive ?? 2.3, P.wet ?? 0.5, P.verbT ?? 2.5, P.verbD ?? 1.8, 0.42, 0.22);
  const w = s.gain(1); wide(s, w, b, 17, 0.92);
  // 1. shockfront
  s.nwave(w, 0, { dur: P.nwDur ?? 0.014, peak: 1.3, negRatio: 0.5, drive: 2.8, gain: P.nw ?? 1.15 });
  nz(s, w, 0, { kind: 'blast', type: 'highpass', f: 1600, a: 0.0003, d: 0.024, v: P.crack ?? 1.1 });
  // 2. deep concussion + fireball roar
  thump(s, w, 0, P.f0 ?? 92, P.f1 ?? 26, P.subD ?? 0.65, P.sub ?? 1.48, P.pd ?? 0.25);
  nz(s, w, 0, { kind: 'blast', type: 'lowpass', f: P.blastF ?? 3400, f1: 220, q: 0.72, a: 0.0018, d: P.blastD ?? 0.38, v: P.blast ?? 1.1 });
  nz(s, w, 0.004, { kind: 'brown', type: 'lowpass', f: 520, f1: 85, a: 0.018, d: P.bodyD ?? 0.95, v: P.body ?? 1.25 });
  // 3. physical debris / gravel rain + low tail rumble
  nz(s, w, 0.025, { kind: 'debris', type: 'bandpass', f: 1950, q: 0.65, a: 0.04, hold: P.crH ?? 0.22, d: P.crD ?? 0.85, v: P.cr ?? 1.85 });
  crackle(s, w, 0.03, { f: 2800, q: 0.6, a: 0.04, hold: (P.crH ?? 0.2) * 0.8, d: (P.crD ?? 0.7) * 0.85, v: (P.cr ?? 1.8) * 0.6 });
  nz(s, w, 0.07, { kind: 'brown', type: 'lowpass', f: 165, a: 0.16, hold: P.rumbleH ?? 0.22, d: P.tail ?? 1.6, v: P.rumble ?? 0.85 });
  s.slapback(w, b, P.taps || [
    [68, 0.26, 2000, -0.62],
    [138, 0.18, 1250, 0.66],
    [224, 0.11, 820, -0.4],
  ]);
  return w;
}

const IMPACTS = {
  hit_metal: {
    dur: 0.48,
    build(s, o) {
      const b = bus(s, o, 1.3, 0.14, 0.6, 5.5);
      // violent bullet impact snap
      nz(s, b, 0, { kind: 'blast', type: 'highpass', f: 3400, a: 0.00025, d: 0.01, v: 0.95 });
      metal(s, b, 0, s.r(1550, 2350), 0.16, 1.25, [1, 1.68, 2.74, 4.15], 0.04, 28);
      thump(s, b, 0, 380, 170, 0.032, 0.26);
      // occasional realistic ricochet zing on ~35% of variants
      if (s.rand() < 0.35) {
        const ric = s.sweep('sine', s.r(3200, 4800), s.r(1200, 1800), 0.012, s.r(0.11, 0.18), 0.24);
        s.chain(ric, s.bq('bandpass', 2600, 2.5), s.perc(0.012, 0.003, 0.24, 0.14), b);
      }
    },
  },
  hit_head: {
    dur: 0.52, cat: 'ui', level: 0.52,
    build(s, o) {
      const b = bus(s, o, 1.2, 0.08, 0.45, 6);
      // visceral armored-skull/optic crunch + crisp high-readability snap
      nz(s, b, 0, { kind: 'blast', type: 'highpass', f: 3900, a: 0.00025, d: 0.012, v: 0.78 });
      metal(s, b, 0, 2680, 0.22, 1.05, [1, 1.98, 2.98, 4.6], 0.02, 34);
      thump(s, b, 0, 240, 82, 0.075, 0.48, 0.04);
      nz(s, b, 0.004, { kind: 'debris', type: 'bandpass', f: 2900, q: 1.0, a: 0.002, d: 0.06, v: 0.35 });
    },
  },
  hit_armor: {
    dur: 0.44,
    build(s, o) {
      const b = bus(s, o, 1.7, 0.12, 0.58, 6);
      nz(s, b, 0, { kind: 'blast', type: 'bandpass', f: 1700, q: 1.0, a: 0.0004, d: 0.022, v: 0.76 });
      metal(s, b, 0, s.r(620, 880), 0.12, 0.65, [1, 1.82, 2.95, 4.5], 0.035, 22);
      thump(s, b, 0, 225, 86, 0.075, 0.68);
    },
  },
  hit_ground: {
    dur: 0.42,
    build(s, o) {
      const b = bus(s, o, 1.1, 0.1, 0.5, 6);
      // bullet earth slap + scattering dirt/pebbles
      nz(s, b, 0, { kind: 'blast', type: 'lowpass', f: 780, a: 0.0008, d: 0.055, v: 0.85 });
      thump(s, b, 0, 190, 72, 0.05, 0.42);
      nz(s, b, 0.002, { kind: 'debris', type: 'bandpass', f: 1750, q: 0.7, a: 0.002, d: 0.14, v: 1.45 });
      nz(s, b, 0.032, { kind: 'debris', type: 'highpass', f: 2800, a: 0.01, d: 0.22, v: 0.68 });
    },
  },
  kill_confirm: {
    dur: 0.48, cat: 'ui', level: 0.46,
    build(s, o) {
      const b = bus(s, o, 0, 0.12, 0.5, 5.5);
      // tight tactical mechanical confirm (punch + crisp muted harmonic pip)
      thump(s, b, 0, 185, 58, 0.1, 0.82);
      metal(s, b, 0, 1650, 0.05, 0.38, [1, 1.5], 0.01, 24);
      beep(s, b, 0.0, 1320, 0.09, 0.36, 'triangle');
      beep(s, b, 0.052, 1980, 0.15, 0.34, 'triangle');
      nz(s, b, 0, { type: 'highpass', f: 5200, a: 0.0004, d: 0.018, v: 0.34 });
    },
  },
  explosion_small: {
    dur: 2.0, cat: 'boom', level: 0.88,
    build: (s, o) => blast(s, o, {
      nwDur: 0.01, f0: 122, f1: 38, subD: 0.36, sub: 1.15, blastD: 0.22, bodyD: 0.52, body: 0.92,
      crD: 0.42, cr: 1.45, tail: 0.92, rumble: 0.52, verbT: 1.6, verbD: 2.5,
    }),
  },
  explosion: {
    dur: 3.1, cat: 'boom', level: 0.96,
    build: (s, o) => blast(s, o, {
      nwDur: 0.014, f0: 96, f1: 28, subD: 0.62, sub: 1.45, blastD: 0.36, bodyD: 0.95,
      crD: 0.85, cr: 2.0, tail: 1.65, rumble: 0.85, drive: 2.5,
    }),
  },
  explosion_big: {
    dur: 4.6, cat: 'boom', level: 1.0, variants: 2,
    build(s, o) {
      const w = blast(s, o, {
        nwDur: 0.02, nw: 1.32, f0: 74, f1: 22, pd: 0.42, subD: 1.15, sub: 1.65,
        blastF: 2800, blastD: 0.54, bodyD: 1.55, body: 1.55, crH: 0.5, crD: 1.45, cr: 1.5,
        rumbleH: 0.6, tail: 2.7, rumble: 0.85, drive: 2.9, wet: 0.6, verbT: 3.5, verbD: 1.3,
        crack: 1.55, blast: 1.45,
      });
      // physical shrapnel & falling rock debris (no musical bells)
      nz(s, w, 0.25, { kind: 'debris', type: 'bandpass', f: 1450, q: 0.7, a: 0.2, hold: 0.6, d: 1.4, v: 0.78 });
      for (let i = 0; i < 4; i++) {
        metal(s, w, s.r(0.32, 1.55), s.r(700, 1750), 0.06, 0.14, [1, 1.72, 2.8], 0.05, 22);
      }
      for (let i = 0; i < 3; i++) thump(s, w, s.r(0.18, 0.85), s.r(65, 108), 28, 0.3, 0.44);
    },
  },
  grenade_bounce: {
    dur: 0.34, cat: 'impact', level: 0.48,
    build(s, o) {
      const b = bus(s, o, 1.0, 0.08, 0.45, 6.5);
      // heavy cast-metal casing clink + ground knock
      thump(s, b, 0, 360, 165, 0.036, 0.66);
      metal(s, b, 0, s.r(980, 1380), 0.072, 0.56, [1, 1.78, 2.92, 4.4], 0.03, 24);
      nz(s, b, 0, { kind: 'debris', type: 'bandpass', f: 1950, a: 0.001, d: 0.055, v: 0.58 });
    },
  },
};

// ================================================================== robots
function laser(s, o, f0, f1, d, harsh = 1) {
  const b = bus(s, o, 2.1 * harsh, 0.28, 1.0, 3.4, 0.55, 0.16);
  const w = s.gain(1); wide(s, w, b, 9, 0.72);
  s.nwave(w, 0, { dur: 0.0045, peak: 0.9, negRatio: 0.42, drive: 2.0, gain: 0.6 });
  const a = s.sweep('sawtooth', f0, f1, 0, d, d + 0.18);
  const c = s.sweep('square', f0 * 0.5, f1 * 0.5, 0, d, d + 0.18);
  const rm = ringmod(s, s.mix(a, s.chain(c, s.gain(0.45))), 420 * harsh, 0, d + 0.18, 'square');
  s.chain(rm, s.bq('lowpass', 4600, 1.4), s.perc(0, 0.001, 0.78, d * 1.35), w);
  nz(s, w, 0, { kind: 'blast', type: 'bandpass', f: f0 * 1.3, f1, q: 1.8, a: 0.0008, d: d * 0.85, v: 0.58 });
  thump(s, w, 0, 165, 58, 0.065, 0.48);
  return w;
}

const ROBOTS = {
  robot_step: {
    dur: 0.44, cat: 'step',
    build(s, o) {
      const b = bus(s, o, 1.3, 0.08, 0.4, 7);
      thump(s, b, 0, 148, 56, 0.08, 1.05);
      metal(s, b, 0.002, s.r(520, 820), 0.055, 0.42, [1, 1.78, 2.9], 0.04, 22);
      nz(s, b, 0, { kind: 'debris', type: 'bandpass', f: 1500, a: 0.001, d: 0.068, v: 0.72 });
      servo(s, b, 0.008, 860, 680, 0.072, 0.085);
    },
  },
  robot_step_heavy: {
    dur: 1.05, cat: 'step', level: 0.74,
    build(s, o) {
      const b = bus(s, o, 2.3, 0.22, 1.3, 2.8);
      // massive hydraulic slam + ground shake
      s.nwave(b, 0, { dur: 0.012, peak: 0.85, negRatio: 0.4, drive: 2.0, gain: 0.5 });
      thump(s, b, 0, 92, 26, 0.38, 1.5, 0.11);
      metal(s, b, 0.004, s.r(210, 320), 0.22, 0.52, [1, 1.76, 2.88, 4.4], 0.03, 24);
      nz(s, b, 0, { kind: 'brown', type: 'lowpass', f: 290, a: 0.004, d: 0.34, v: 1.1 });
      nz(s, b, 0.005, { kind: 'debris', type: 'bandpass', f: 920, a: 0.002, d: 0.18, v: 0.78 });
      hiss(s, b, 0.075, 0.22, 0.1, 3600);
    },
  },
  robot_laser: { dur: 0.7, cat: 'robot', level: 0.66, build: (s, o) => laser(s, o, 2100, 250, 0.14) },
  robot_cannon: {
    dur: 2.1, cat: 'boom', level: 0.88,
    build(s, o) {
      const w = firearm(s, o, {
        nwDur: 0.012, nw: 1.22, bodyF: 580, bodyQ: 0.62, bodyD: 0.185, crackF: 1750,
        barrelMs: 4.2, barrelFb: 0.58, barrelDamp: 2400, barrelWet: 0.55,
        thumpF0: 102, thumpF1: 28, thumpD: 0.48, thump: 1.55, thumpPD: 0.13, sub: 0.8, subF1: 24,
        tailF: 920, tailD: 1.35, tail: 0.72, drive: 3.1, asym: 0.24, verb: 0.5, verbT: 2.2, verbD: 2.0,
      });
      metal(s, w, 0.004, 420, 0.34, 0.24, [1, 1.86, 3.05], 0.03, 28);
    },
  },
  robot_minigun: {
    dur: 0.36, cat: 'robot', level: 0.62, gap: 0.025,
    build(s, o) {
      const w = firearm(s, o, {
        nwDur: 0.0042, nw: 0.9, bodyF: 1280, bodyD: 0.042, crackF: 2850, crackD: 0.0085,
        barrelMs: 1.8, barrelFb: 0.45, barrelDamp: 4200, barrelWet: 0.4,
        thumpF0: 182, thumpF1: 86, thumpD: 0.052, thump: 0.58, mech: 0.18, mechF: 2900, boltBackT: 0.014,
        tailD: 0.15, tail: 0.22, drive: 3.4, verb: 0.15, taps: false,
      });
      tone(s, w, 0, { type: 'square', f: 92, d: 0.035, v: 0.18 });
    },
  },
  robot_melee: {
    dur: 0.9, cat: 'robot', level: 0.76,
    build(s, o) {
      const b = bus(s, o, 2.2, 0.2, 0.85, 3.8);
      hiss(s, b, 0, 0.1, 0.34, 2400);
      const src = s.noise('pink', 0, 0.3);
      const bp = s.bq('bandpass', 400, 2);
      bp.frequency.setValueAtTime(380, 0);
      bp.frequency.exponentialRampToValueAtTime(1900, 0.16);
      s.chain(src, bp, s.env(s.gain(0), 0, [[0.12, 0.85], [0.06, 0, 'lin']]), b);
      thump(s, b, 0.168, 134, 42, 0.22, 1.45);
      nz(s, b, 0.168, { kind: 'blast', type: 'bandpass', f: 1500, q: 0.85, a: 0.0004, d: 0.052, v: 1.05 });
      metal(s, b, 0.17, s.r(390, 540), 0.26, 0.62, [1, 1.84, 3.1, 4.7], 0.035, 24);
    },
  },
  robot_death: {
    dur: 1.65, cat: 'robot', level: 0.82,
    build(s, o) {
      const b = bus(s, o, 2.4, 0.3, 1.35, 2.9);
      const pd = s.sweep('sawtooth', 580, 48, 0, 0.62, 0.82);
      s.chain(pd, s.crush(10), s.bq('lowpass', 2400, 2), s.env(s.gain(0), 0, [[0.01, 0.45], [0.6, 0, 'lin']]), b);
      crackle(s, b, 0, { type: 'highpass', f: 1950, a: 0.004, hold: 0.16, d: 0.42, v: 2.4 });
      s.nwave(b, 0.018, { dur: 0.008, peak: 0.9, negRatio: 0.4, drive: 2.0, gain: 0.5 });
      thump(s, b, 0.02, 160, 44, 0.26, 1.05);
      nz(s, b, 0.02, { kind: 'blast', type: 'lowpass', f: 2400, f1: 280, a: 0.002, d: 0.22, v: 0.82 });
      // collapsing scrap clatter
      metal(s, b, 0.34, s.r(680, 1020), 0.09, 0.42, [1, 1.72, 2.85], 0.04, 24);
      metal(s, b, 0.49, s.r(1080, 1520), 0.08, 0.3, [1, 1.66, 2.7], 0.04, 24);
      nz(s, b, 0.36, { kind: 'debris', type: 'bandpass', f: 1800, a: 0.005, d: 0.24, v: 0.45 });
      thump(s, b, 0.42, 195, 76, 0.08, 0.52);
    },
  },
  robot_death_big: {
    dur: 3.1, cat: 'boom', level: 0.96,
    build(s, o) {
      const w = blast(s, o, {
        nwDur: 0.016, f0: 84, f1: 25, subD: 0.85, sub: 1.55, blastD: 0.44, bodyD: 1.15,
        crD: 1.05, cr: 2.3, tail: 1.85, rumble: 0.92, drive: 2.6,
      });
      const pd = s.sweep('sawtooth', 310, 28, 0, 1.05, 1.25);
      s.chain(pd, s.crush(8), s.bq('lowpass', 1450, 3), s.env(s.gain(0), 0, [[0.02, 0.42], [1.0, 0, 'lin']]), w);
      for (let i = 0; i < 4; i++) metal(s, w, s.r(0.38, 1.3), s.r(320, 920), 0.16, 0.22, [1, 1.78, 3.0], 0.04, 24);
      thump(s, w, 0.72, 72, 28, 0.42, 0.78); // chassis hits the deck
    },
  },
  sniper_charge: {
    dur: 1.9, cat: 'robot', level: 0.62, ref: 12,
    build(s, o) {
      const b = bus(s, o, 1.4, 0.3, 1.2, 3);
      const T = 1.6;
      const a = s.sweep('sawtooth', 310, 2450, 0, T, 1.8);
      const c = s.sweep('sine', 620, 4900, 0, T, 1.8);
      const lp = s.bq('bandpass', 950, 4);
      lp.frequency.setValueAtTime(820, 0);
      lp.frequency.exponentialRampToValueAtTime(5100, T);
      const g = s.gain(0.6);
      const tr = s.sweep('square', 5, 32, 0, T, 1.8);
      const tg = s.gain(0.36); tr.connect(tg); tg.connect(g.gain);
      s.chain(s.mix(a, c), lp, g, s.env(s.gain(0), 0, [[0.2, 0.3], [T - 0.2, 1], [0.1, 0, 'lin']]), b);
      // filtered optic rangefinder lock ticks
      const blp = s.bq('lowpass', 4200, 1); blp.connect(b);
      [0, 0.5, 0.9, 1.2, 1.4].forEach((t, i) => beep(s, blp, t, 1820, i > 2 ? 0.055 : 0.075, 0.28 + i * 0.04, 'triangle'));
    },
  },
  robot_alert: {
    dur: 0.75, cat: 'robot', level: 0.62, ref: 8,
    build(s, o) {
      const b = bus(s, o, 1.6, 0.24, 0.8, 4);
      const f = s.osc('square', 680, 0, 0.55);
      f.frequency.setValueAtTime(680, 0.14);
      f.frequency.linearRampToValueAtTime(1380, 0.19);
      f.frequency.setValueAtTime(1380, 0.32);
      f.frequency.linearRampToValueAtTime(880, 0.44);
      const rm = ringmod(s, f, 230, 0, 0.55, 'triangle');
      s.chain(rm, s.bq('bandpass', 1480, 1.3), s.env(s.gain(0), 0, [[0.01, 0.82], [0.42, 0.58], [0.05, 0, 'lin']]), b);
      metal(s, b, 0, 1950, 0.03, 0.22, [1, 1.8], 0.04, 24);
    },
  },
  // TODO(@aduracak): audio pass — boss telegraph warning (a big ground attack is about to land: circle / line / wave on the floor)
  boss_telegraph: {
    dur: 0.9, cat: 'robot', level: 0.6, variants: 1, ref: 18, build(s, o) {
      const b = bus(s, o, 1.2, 0.3, 1.0, 2.4);
      tone(s, b, 0, { type: 'sawtooth', f: 220, f1: 440, pd: 0.6, a: 0.02, hold: 0.45, d: 0.25, v: 0.35 });
      tone(s, b, 0, { type: 'square', f: 110, f1: 220, pd: 0.6, a: 0.02, hold: 0.45, d: 0.25, v: 0.2 });
      nz(s, b, 0, { type: 'bandpass', f: 600, f1: 2400, q: 2, a: 0.3, hold: 0.2, d: 0.3, v: 0.25, sweep: 0.6 });
    },
  },
  // TODO(@aduracak): audio pass — boss phase change stinger (armour breaking off, systems overloading)
  boss_phase: {
    dur: 2.2, cat: 'stinger', level: 0.9, ref: 30, build(s, o) {
      const b = bus(s, o, 2.4, 0.5, 2.4, 2.2, 0.5);
      thump(s, b, 0, 90, 30, 0.9, 1.2, 0.3);
      metal(s, b, 0.02, 420, 0.5, 0.8, [1, 1.72, 2.68, 4.12], 0.05, 18);
      metal(s, b, 0.18, 610, 0.4, 0.5);
      nz(s, b, 0, { kind: 'brown', type: 'lowpass', f: 300, a: 0.01, hold: 0.4, d: 0.9, v: 1.0 });
      tone(s, b, 0.3, { type: 'sawtooth', f: 70, f1: 140, pd: 1.2, a: 0.1, hold: 0.8, d: 0.5, v: 0.35 });
    },
  },
  boss_roar: {
    dur: 3.6, cat: 'stinger', level: 1.0, ref: 30, duck: 1,
    build(s, o) {
      const b = bus(s, o, 3.2, 0.55, 3, 1.4, 0.42, 0.24);
      const w = s.gain(1); wide(s, w, b, 20, 1);
      const T = 2.6;
      const stack = s.gain(1);
      for (const [f, dt] of [[48, 0], [48.6, 7], [72, -5], [96.4, 3], [36, 0]]) {
        const ox = s.osc('sawtooth', f, 0, T + 0.4, dt);
        ox.frequency.setValueAtTime(f, 0);
        ox.frequency.linearRampToValueAtTime(f * 1.24, 0.6);
        ox.frequency.linearRampToValueAtTime(f * 0.78, T);
        ox.connect(stack);
      }
      const growl = ringmod(s, stack, 31, 0, T + 0.4, 'triangle');
      const f1 = s.bq('bandpass', 400, 3);
      f1.frequency.setValueAtTime(300, 0); f1.frequency.linearRampToValueAtTime(820, 0.6); f1.frequency.linearRampToValueAtTime(240, T);
      const f2 = s.bq('bandpass', 1200, 4);
      f2.frequency.setValueAtTime(880, 0); f2.frequency.linearRampToValueAtTime(1750, 0.7); f2.frequency.linearRampToValueAtTime(680, T);
      const env = s.env(s.gain(0), 0, [[0.22, 1], [T - 0.85, 0.8], [0.65, 0, 'lin']]);
      const sum = s.mix(s.chain(growl, f1, s.gain(1.25)), s.chain(stack, f2, s.gain(0.48)), s.chain(stack, s.bq('lowpass', 145), s.gain(0.85)));
      s.chain(sum, env, w);
      const sc = s.osc('sawtooth', 2350, 0.1, T);
      sc.frequency.setValueAtTime(2350, 0.1); sc.frequency.linearRampToValueAtTime(3050, 0.8); sc.frequency.linearRampToValueAtTime(1850, T);
      s.chain(ringmod(s, sc, 670, 0.1, T), s.bq('bandpass', 2900, 6), s.env(s.gain(0), 0.1, [[0.4, 0.12], [T - 1, 0.06], [0.5, 0, 'lin']]), w);
      s.nwave(w, 0, { dur: 0.018, peak: 1.0, negRatio: 0.45, drive: 2.2, gain: 0.55 });
      thump(s, w, 0, 62, 24, 1.25, 1.25, 0.5);
      hiss(s, w, T - 0.3, 0.65, 0.28, 2800);
    },
  },
  mortar_whistle: {
    dur: 1.5, cat: 'robot', level: 0.52, ref: 14,
    build(s, o) {
      const b = bus(s, o, 0, 0.3, 1.3, 3);
      const f = s.osc('sine', 1880, 0, 1.4);
      f.frequency.setValueAtTime(1880, 0);
      f.frequency.exponentialRampToValueAtTime(460, 1.3);
      s.lfo(f.frequency, 9.5, 13, 0, 1.4);
      s.chain(f, s.env(s.gain(0), 0, [[0.15, 0.52], [1.0, 0.95], [0.2, 0, 'lin']]), b);
      // aerodynamic wind shear around falling shell
      const n = s.noise('pink', 0, 1.4);
      const bp = s.bq('bandpass', 2500, 5.5);
      bp.frequency.setValueAtTime(2600, 0);
      bp.frequency.exponentialRampToValueAtTime(660, 1.3);
      s.chain(n, bp, s.env(s.gain(0), 0, [[0.28, 0.36], [0.92, 0.72], [0.2, 0, 'lin']]), b);
    },
  },
  heal_beam: {
    dur: 1.0, cat: 'robot', level: 0.42,
    build(s, o) {
      const b = bus(s, o, 0, 0.38, 1.35, 2.5, 0.78);
      [523, 659, 784, 1046].forEach((f, i) => {
        const x = s.osc('sine', f, 0, 0.9);
        x.frequency.setValueAtTime(f * 0.82, 0);
        x.frequency.exponentialRampToValueAtTime(f, 0.24);
        s.lfo(x.frequency, 6 + i, f * 0.01, 0, 0.9);
        s.chain(x, s.ahr(i * 0.04, 0.12, 0.24, 0.4, 0.24), b);
      });
      nz(s, b, 0, { type: 'bandpass', f: 5800, q: 2, a: 0.1, hold: 0.2, d: 0.3, v: 0.16 });
    },
  },
  cloak: {
    dur: 1.2, cat: 'robot', level: 0.52,
    build(s, o) {
      const b = bus(s, o, 0, 0.38, 1.35, 2.6, 0.78);
      const n = s.noise('pink', 0, 1);
      const bp = s.bq('bandpass', 4000, 5);
      bp.frequency.setValueAtTime(5200, 0);
      bp.frequency.exponentialRampToValueAtTime(280, 0.72);
      s.chain(n, bp, s.env(s.gain(0), 0, [[0.045, 1], [0.72, 0, 'lin']]), b);
      const x = s.sweep('sine', 1750, 190, 0, 0.62, 0.8);
      const rm = ringmod(s, x, 88, 0, 0.8);
      s.chain(rm, s.env(s.gain(0), 0, [[0.02, 0.35], [0.6, 0, 'lin']]), b);
      tone(s, b, 0, { type: 'triangle', f: 2900, f1: 5800, pd: 0.3, d: 0.4, v: 0.1 });
    },
  },
  // ---- ability sounds (retriggered ones have soft attacks / tails so they chain)
  robot_flame: {
    dur: 0.7, cat: 'robot', level: 0.6, variants: 3, gap: 0.08, build(s, o) {
      const b = bus(s, o, 1.6, 0.2, 0.9, 3.5);
      const w = s.gain(1); wide(s, w, b, 14, 0.9);
      const n = s.noise('pink', 0, 0.7); const lp = s.bq('lowpass', 600, 0.9);
      lp.frequency.setValueAtTime(700, 0); lp.frequency.linearRampToValueAtTime(2600 * s.j(0.15), 0.15); lp.frequency.linearRampToValueAtTime(1100, 0.65);
      s.lfo(lp.frequency, s.r(9, 14), 300, 0, 0.7);
      s.chain(n, lp, s.env(s.gain(0), 0, [[0.12, 1], [0.3, 0.8], [0.26, 0, 'lin']]), w); // roar
      nz(s, w, 0, { kind: 'brown', type: 'lowpass', f: 180, a: 0.1, hold: 0.3, d: 0.25, v: 1.2 }); // low pressure
      crackle(s, w, 0.02, { f: 2600, q: 0.5, a: 0.08, hold: 0.35, d: 0.2, v: 3 });
      crackle(s, w, 0.04, { type: 'highpass', f: 5000, a: 0.1, hold: 0.3, d: 0.2, v: 1.6, rate: 0.6 });
      nz(s, w, 0, { type: 'highpass', f: 3500, a: 0.08, hold: 0.3, d: 0.25, v: 0.12 }); // nozzle hiss
    },
  },
  robot_emp_charge: {
    dur: 1.3, cat: 'robot', level: 0.55, variants: 2, ref: 9, build(s, o) {
      const b = bus(s, o, 1.6, 0.3, 1.1, 3);
      const T = 1.15;
      const a = s.sweep('sawtooth', 180, 1900, 0, T, T + 0.1), c = s.sweep('sine', 360, 3800, 0, T, T + 0.1);
      const bp = s.bq('bandpass', 600, 3); bp.frequency.setValueAtTime(500, 0); bp.frequency.exponentialRampToValueAtTime(4200, T);
      s.chain(ringmod(s, s.mix(a, c), 57, 0, T + 0.1, 'triangle'), bp, s.env(s.gain(0), 0, [[T, 0.9, 'exp'], [0.05, 0, 'lin']], 0.03), b);
      s.chain(a, s.bq('lowpass', 900), s.env(s.gain(0), 0, [[T, 0.3, 'exp'], [0.05, 0, 'lin']], 0.02), b);
      crackle(s, b, 0.15, { type: 'highpass', f: 2500, a: 0.9, d: 0.1, v: 2.4, rate: 1.4 });
      for (let i = 0; i < 4; i++) nz(s, b, s.r(0.3, 1.05), { type: 'highpass', f: 4000, a: 0.0005, d: 0.02, v: 0.5 }); // spark snaps
    },
  },
  robot_emp: {
    dur: 1.8, cat: 'boom', level: 0.9, variants: 2, build(s, o) {
      const b = bus(s, o, 2.4, 0.45, 1.8, 2, 0.6);
      const w = s.gain(1); wide(s, w, b, 15, 1);
      thump(s, w, 0, 110, 28, 0.6, 1.6, 0.25);
      nz(s, w, 0, { type: 'highpass', f: 2000, a: 0.0004, d: 0.03, v: 1.2 });
      const z = s.sweep('sawtooth', 4500, 120, 0, 0.35, 0.5); s.chain(ringmod(s, z, 777, 0, 0.5, 'square'), s.bq('lowpass', 7000), s.perc(0, 0.001, 0.8, 0.4), w);
      const wb = s.sweep('square', 900, 70, 0.05, 1.2, 1.4); s.lfo(wb.frequency, 13, 80, 0.05, 1.4);
      s.chain(wb, s.bq('lowpass', 2000, 3), s.env(s.gain(0), 0.05, [[0.05, 0.4], [1.0, 0.15], [0.3, 0, 'lin']]), w); // descending warble
      crackle(s, w, 0, { type: 'highpass', f: 1800, a: 0.003, hold: 0.25, d: 0.7, v: 3 });
    },
  },
  robot_hack: {
    dur: 0.8, cat: 'robot', level: 0.42, variants: 3, gap: 0.08, build(s, o) {
      const b = bus(s, o, 1.2, 0.2, 0.7, 4);
      const x = s.osc('square', 800, 0, 0.78);
      const g = s.gain(0); g.gain.setValueAtTime(0, 0);
      for (let t = 0.01; t < 0.72; t += s.r(0.025, 0.06)) {
        const f = [600, 900, 1200, 1500, 1800, 2400][Math.floor(s.r(0, 6))];
        x.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(s.r() < 0.25 ? 0 : s.r(0.35, 0.7), t);
      }
      g.gain.linearRampToValueAtTime(0, 0.76);
      s.chain(x, s.crush(8), s.bq('bandpass', 1500, 0.9), g, b);
      const wv = s.osc('sine', 1100, 0, 0.78); s.lfo(wv.frequency, 23, 400, 0, 0.78, 'square');
      s.chain(wv, s.ahr(0, 0.08, 0.5, 0.2, 0.2), b); // data warble
      nz(s, b, 0, { type: 'bandpass', f: 7000, q: 3, a: 0.06, hold: 0.5, d: 0.15, v: 0.08 });
    },
  },
  robot_magnet: {
    dur: 1.0, cat: 'robot', level: 0.6, variants: 2, gap: 0.1, build(s, o) {
      const b = bus(s, o, 2, 0.25, 1.0, 3, 0.4);
      const w = s.gain(1); wide(s, w, b, 12, 0.8);
      const stack = s.mix(s.osc('sawtooth', 55, 0, 1), s.chain(s.osc('sawtooth', 55.7, 0, 1), s.gain(0.8)), s.chain(s.osc('square', 110.3, 0, 1), s.gain(0.3)));
      const g = s.gain(0.55); s.lfo(g.gain, 7, 0.45, 0, 1); // throb
      const lp = s.bq('lowpass', 500, 4); s.lfo(lp.frequency, 7, 250, 0, 1);
      s.chain(stack, lp, g, s.env(s.gain(0), 0, [[0.12, 1], [0.6, 0.9], [0.26, 0, 'lin']]), w);
      [420, 1159, 2268].forEach((f, i) => s.chain(s.osc('sine', f * s.j(0.02), 0, 1), s.gain(1), s.env(s.gain(0), 0, [[0.15, 0.07 / (i + 1)], [0.55, 0.05 / (i + 1)], [0.28, 0, 'lin']]), w)); // metallic resonance
      nz(s, w, 0, { type: 'bandpass', f: 120, q: 3, a: 0.12, hold: 0.55, d: 0.25, v: 0.6 });
    },
  },
  robot_burrow: {
    dur: 1.3, cat: 'robot', level: 0.7, variants: 2, build(s, o) {
      const b = bus(s, o, 2.2, 0.2, 1.0, 3, 0.4);
      const w = s.gain(1); wide(s, w, b, 16, 1);
      const n = s.noise('brown', 0, 1.3); const lp = s.bq('lowpass', 260, 1.2); s.lfo(lp.frequency, 11, 90, 0, 1.3, 'square');
      s.chain(n, lp, s.gain(2), s.env(s.gain(0), 0, [[0.15, 1], [0.8, 0.85], [0.3, 0, 'lin']]), w); // rumble
      nz(s, w, 0, { kind: 'grit', type: 'bandpass', f: 900, q: 0.7, a: 0.08, hold: 0.8, d: 0.35, v: 1.6 }); // grinding earth
      nz(s, w, 0.05, { kind: 'grit', type: 'highpass', f: 2500, a: 0.1, hold: 0.7, d: 0.3, v: 0.6 });
      servo(s, w, 0, 140, 110, 1.15, 0.18); // dig motor
      for (let i = 0; i < 5; i++) { const t = s.r(0.1, 1.0); thump(s, w, t, s.r(180, 260), 80, 0.05, 0.3); nz(s, w, t, { kind: 'grit', type: 'bandpass', f: s.r(1200, 2500), a: 0.001, d: 0.05, v: 0.5 }); }
    },
  },
  robot_emerge: {
    dur: 0.9, cat: 'robot', level: 0.75, variants: 2, build(s, o) {
      const b = bus(s, o, 2.2, 0.25, 1.0, 3);
      const w = s.gain(1); wide(s, w, b, 14, 1);
      thump(s, w, 0, 130, 38, 0.3, 1.5, 0.08);
      nz(s, w, 0, { kind: 'grit', type: 'bandpass', f: 1300, q: 0.6, a: 0.002, d: 0.4, v: 2 }); // dirt burst
      nz(s, w, 0, { type: 'lowpass', f: 2000, f1: 250, a: 0.001, d: 0.3, v: 0.9 });
      for (let i = 0; i < 6; i++) { const t = s.r(0.08, 0.6); nz(s, w, t, { kind: 'grit', type: 'bandpass', f: s.r(1500, 3500), a: 0.001, d: 0.04, v: 0.6 }); } // falling rocks
      const sc = s.sweep('sawtooth', 700, 1500, 0.12, 0.35, 0.6);
      s.chain(ringmod(s, sc, 310, 0.12, 0.6, 'triangle'), s.bq('bandpass', 2000, 3), s.env(s.gain(0), 0.12, [[0.05, 0.3], [0.3, 0.2], [0.1, 0, 'lin']]), w); // servo screech
      hiss(s, w, 0.4, 0.2, 0.1, 4000);
    },
  },
  robot_leap: {
    dur: 0.45, cat: 'robot', level: 0.6, variants: 3, build(s, o) {
      const b = bus(s, o, 1.6, 0.15, 0.6, 5);
      thump(s, b, 0, 160, 50, 0.12, 1.2, 0.05);
      hiss(s, b, 0, 0.12, 0.5, 2800); // hydraulic release
      const sp = s.sweep('triangle', 180, 900, 0, 0.18, 0.3); s.lfo(sp.frequency, 40, 60, 0, 0.3);
      s.chain(sp, s.env(s.gain(0), 0, [[0.005, 0.45], [0.25, 0, 'lin']]), b); // spring boing
      ring(s, b, 0.004, s.r(600, 800), 0.1, 0.25, [1, 2.2, 3.5]);
      const n = s.noise('pink', 0.03, 0.4); const bp = s.bq('bandpass', 500, 1.5); bp.frequency.setValueAtTime(500, 0.03); bp.frequency.exponentialRampToValueAtTime(2200, 0.3);
      s.chain(n, bp, s.env(s.gain(0), 0.03, [[0.08, 0.5], [0.25, 0, 'lin']]), b); // whoosh
    },
  },
  robot_blink: {
    dur: 0.5, cat: 'robot', level: 0.55, variants: 2, build(s, o) {
      const b = bus(s, o, 1.2, 0.35, 0.7, 4, 0.8);
      const w = s.gain(1); wide(s, w, b, 9, 1);
      const a = s.sweep('sine', 400, 5000, 0, 0.09, 0.1); s.chain(ringmod(s, a, 180, 0, 0.1, 'square'), s.env(s.gain(0), 0, [[0.08, 0.5], [0.02, 0, 'lin']]), w); // phase out
      nz(s, w, 0.09, { type: 'highpass', f: 3000, a: 0.0004, d: 0.02, v: 1 }); // snap
      thump(s, w, 0.09, 300, 60, 0.07, 0.8);
      const z = s.sweep('sawtooth', 4000, 300, 0.1, 0.2, 0.32); s.chain(ringmod(s, z, 910, 0.1, 0.32, 'square'), s.bq('lowpass', 6000), s.perc(0.1, 0.001, 0.4, 0.22), w); // phase in
      crackle(s, w, 0.09, { type: 'highpass', f: 3000, a: 0.002, d: 0.15, v: 1.8 });
    },
  },
  robot_smoke: {
    dur: 1.2, cat: 'robot', level: 0.55, variants: 2, build(s, o) {
      const b = bus(s, o, 1.2, 0.25, 1.0, 3);
      const w = s.gain(1); wide(s, w, b, 13, 1);
      thump(s, w, 0, 120, 55, 0.1, 0.9); nz(s, w, 0, { type: 'lowpass', f: 900, a: 0.002, d: 0.12, v: 0.9 }); // chuff
      const n = s.noise('white', 0, 1.2); const bp = s.bq('bandpass', 3500, 0.7); bp.frequency.setValueAtTime(2500, 0); bp.frequency.linearRampToValueAtTime(5000, 0.1); bp.frequency.exponentialRampToValueAtTime(1800, 1.1);
      s.chain(n, bp, s.env(s.gain(0), 0, [[0.02, 0.9], [0.4, 0.6], [0.7, 0, 'lin']]), w); // vent hiss
      nz(s, w, 0.02, { kind: 'pink', type: 'lowpass', f: 400, a: 0.05, hold: 0.3, d: 0.5, v: 0.5 });
      nz(s, w, 0.35, { type: 'lowpass', f: 700, a: 0.005, d: 0.1, v: 0.4 }); // second chuff
      ring(s, w, 0.002, s.r(900, 1200), 0.06, 0.15, [1, 2.3, 3.7]);
    },
  },
  robot_railgun: {
    dur: 0.9, cat: 'robot', level: 0.8, variants: 2, ref: 12, build(s, o) {
      const b = bus(s, o, 2.4, 0.35, 1.3, 3, 0.6);
      const w = s.gain(1); wide(s, w, b, 10, 0.9);
      nz(s, w, 0, { type: 'highpass', f: 2500, a: 0.0003, d: 0.02, v: 1.4 }); // supersonic crack
      nz(s, w, 0, { type: 'bandpass', f: 1800, f1: 500, q: 0.8, a: 0.0005, d: 0.08, v: 1 });
      thump(s, w, 0, 180, 45, 0.15, 1.1, 0.05);
      const z = s.sweep('sawtooth', 3200, 200, 0, 0.5, 0.7); s.chain(ringmod(s, z, 1330, 0, 0.7, 'sine'), s.bq('bandpass', 2500, 1.5), s.perc(0, 0.002, 0.45, 0.6), w); // electric ring-down
      tone(s, w, 0.005, { type: 'sine', f: 2700, f1: 2400, pd: 0.6, d: 0.6, v: 0.14 });
      crackle(s, w, 0.01, { type: 'highpass', f: 3000, a: 0.002, d: 0.4, v: 1.4 });
    },
  },
  robot_arc: {
    dur: 0.5, cat: 'robot', level: 0.6, variants: 3, build(s, o) {
      const b = bus(s, o, 2.8, 0.25, 0.7, 4);
      crackle(s, b, 0, { type: 'highpass', f: 2000, a: 0.0005, hold: 0.05, d: 0.2, v: 3.5, rate: 1.6 });
      crackle(s, b, 0, { f: 7000, q: 0.8, a: 0.0005, hold: 0.04, d: 0.15, v: 2.5, rate: 2.2 });
      nz(s, b, 0, { type: 'highpass', f: 4000, a: 0.0003, d: 0.012, v: 1 });
      const z = s.sweep('sawtooth', 6000, 800, 0, 0.08, 0.2); s.chain(ringmod(s, z, 1700 * s.j(0.1), 0, 0.2, 'square'), s.perc(0, 0.0005, 0.5, 0.1), b);
      tone(s, b, 0, { type: 'sawtooth', f: 120, a: 0.001, hold: 0.04, d: 0.08, v: 0.25 });
    },
  },
  robot_charge: {
    dur: 0.9, cat: 'robot', level: 0.7, variants: 2, ref: 9, build(s, o) {
      const b = bus(s, o, 3, 0.2, 0.9, 3.5, 0.45);
      const w = s.gain(1); wide(s, w, b, 15, 0.9);
      const e1 = s.osc('sawtooth', 45, 0, 0.9), e2 = s.osc('square', 67, 0, 0.9, 8);
      for (const [e, f] of [[e1, 45], [e2, 67]]) { e.frequency.setValueAtTime(f, 0); e.frequency.exponentialRampToValueAtTime(f * 2.6, 0.4); e.frequency.linearRampToValueAtTime(f * 2.2, 0.85); }
      const am = s.gain(0.7); s.lfo(am.gain, 32, 0.3, 0, 0.9, 'square'); // cylinder chop
      const lp = s.bq('lowpass', 400, 3); lp.frequency.setValueAtTime(300, 0); lp.frequency.exponentialRampToValueAtTime(2200, 0.4); lp.frequency.linearRampToValueAtTime(1200, 0.85);
      s.chain(s.mix(e1, e2), lp, am, s.env(s.gain(0), 0, [[0.04, 0.8], [0.35, 1], [0.4, 0.4], [0.1, 0, 'lin']]), w); // engine rev
      const n = s.noise('pink', 0.1, 0.9); const bp = s.bq('bandpass', 400, 1); bp.frequency.setValueAtTime(400, 0.1); bp.frequency.exponentialRampToValueAtTime(1800, 0.6);
      s.chain(n, bp, s.env(s.gain(0), 0.1, [[0.3, 0.7], [0.45, 0, 'lin']]), w); // roar
      hiss(s, w, 0, 0.08, 0.25, 3500);
      thump(s, w, 0.02, 100, 40, 0.15, 0.8);
    },
  },
  robot_drill: {
    dur: 0.5, cat: 'robot', level: 0.55, variants: 3, gap: 0.06, build(s, o) {
      const b = bus(s, o, 3, 0.15, 0.6, 4);
      const x = s.osc('sawtooth', 140 * s.j(0.05), 0, 0.5); s.lfo(x.frequency, 18, 12, 0, 0.5);
      const am = s.gain(0.6); s.lfo(am.gain, 45, 0.4, 0, 0.5, 'square');
      s.chain(x, s.bq('bandpass', 900, 1.5), am, s.env(s.gain(0), 0, [[0.03, 1], [0.35, 0.9], [0.1, 0, 'lin']]), b); // motor grind
      nz(s, b, 0, { kind: 'grit', type: 'bandpass', f: 3200, q: 0.8, a: 0.03, hold: 0.33, d: 0.12, v: 1.8 }); // bit on metal
      [1830, 2950, 4410].forEach((f, i) => s.chain(s.osc('sine', f * s.j(0.03), 0, 0.5), s.env(s.gain(0), 0, [[0.03, 0.06 / (i + 1)], [0.35, 0.05 / (i + 1)], [0.1, 0, 'lin']]), b)); // screech partials
      crackle(s, b, 0, { type: 'highpass', f: 5000, a: 0.03, hold: 0.3, d: 0.1, v: 1.2 });
    },
  },
  robot_split: {
    dur: 0.6, cat: 'robot', level: 0.7, variants: 2, build(s, o) {
      const b = bus(s, o, 2, 0.2, 0.8, 4);
      const w = s.gain(1); wide(s, w, b, 12, 1);
      for (let i = 0; i < 4; i++) { const t = i * s.r(0.025, 0.045); nz(s, w, t, { type: 'highpass', f: 2500, a: 0.0003, d: 0.015, v: 0.9 - i * 0.12 }); ring(s, w, t, s.r(500, 1100), 0.12, 0.25, [1, 2.4, 3.9, 6.3]); } // cracking casing
      const sq = s.sweep('sawtooth', 380, 160, 0.05, 0.25, 0.35); s.chain(ringmod(s, sq, 73, 0.05, 0.35, 'square'), s.bq('bandpass', 1200, 2), s.env(s.gain(0), 0.05, [[0.02, 0.35], [0.25, 0, 'lin']]), w); // metal tearing
      thump(s, w, 0.12, 140, 50, 0.15, 1);
      hiss(s, w, 0.12, 0.15, 0.2, 3500);
    },
  },
  robot_holo: {
    dur: 0.8, cat: 'robot', level: 0.42, variants: 2, build(s, o) {
      const b = bus(s, o, 0, 0.45, 1.2, 2.8, 0.85);
      const w = s.gain(1); wide(s, w, b, 11, 1);
      [880, 1320, 1760, 2637].forEach((f, i) => { const x = s.osc('triangle', f * 0.5, 0, 0.75); x.frequency.setValueAtTime(f * 0.5, 0); x.frequency.exponentialRampToValueAtTime(f, 0.3); s.lfo(x.frequency, 11 + i * 3, f * 0.015, 0, 0.75); s.chain(x, s.ahr(i * 0.04, 0.15, 0.2, 0.3, 0.2), w); });
      const g = s.gain(0.5); s.lfo(g.gain, 27, 0.5, 0, 0.75, 'square'); // flicker
      s.chain(s.noise('white', 0, 0.75), s.bq('bandpass', 6000, 2), g, s.ahr(0, 0.25, 0.15, 0.3, 0.3), w);
      s.chain(s.osc('square', 60, 0, 0.75), s.bq('lowpass', 300), s.ahr(0, 0.2, 0.25, 0.3, 0.12), w); // projector hum
    },
  },
  dome_up: {
    dur: 0.9, cat: 'robot', level: 0.6, variants: 2, ref: 9, build(s, o) {
      const b = bus(s, o, 1.2, 0.45, 1.4, 2.6, 0.8);
      const w = s.gain(1); wide(s, w, b, 13, 1);
      [130, 195, 261, 392].forEach((f, i) => {
        const x = s.osc(i < 2 ? 'sawtooth' : 'sine', f * 0.5, 0, 0.85); x.frequency.setValueAtTime(f * 0.5, 0); x.frequency.exponentialRampToValueAtTime(f, 0.3);
        s.chain(x, s.bq('lowpass', 2000, 2), s.env(s.gain(0), 0, [[0.25, 0.3], [0.2, 0.22], [0.35, 0, 'lin']]), w);
      });
      nz(s, w, 0, { type: 'bandpass', f: 1200, f1: 8000, q: 3, a: 0.28, d: 0.25, v: 0.3, sweep: 0.3 });
      thump(s, w, 0.28, 110, 45, 0.2, 0.8);
      beep(s, w, 0.3, 2093, 0.35, 0.1); beep(s, w, 0.3, 3136, 0.3, 0.06);
    },
  },
  dome_hit: {
    dur: 0.35, cat: 'robot', level: 0.45, variants: 4, gap: 0.03, max: 6, build(s, o) {
      const b = bus(s, o, 0, 0.25, 0.6, 5, 0.8);
      const x = s.sweep('sine', s.r(800, 1000), 260, 0, 0.15, 0.3); s.lfo(x.frequency, 40, 70, 0, 0.3); s.chain(x, s.perc(0, 0.001, 0.7, 0.22), b);
      beep(s, b, 0, s.r(2200, 2800), 0.12, 0.25); nz(s, b, 0, { type: 'bandpass', f: 5000, q: 2, a: 0.0008, d: 0.06, v: 0.35 });
      crackle(s, b, 0, { type: 'highpass', f: 3500, a: 0.001, d: 0.08, v: 1 });
    },
  },
  dome_break: {
    dur: 1.0, cat: 'boom', level: 0.85, variants: 2, ref: 12, build(s, o) {
      const b = bus(s, o, 1.6, 0.5, 1.6, 2.2, 0.8);
      const w = s.gain(1); wide(s, w, b, 17, 1);
      const x = s.sweep('sawtooth', 900, 60, 0, 0.6, 0.8); s.chain(ringmod(s, x, 211, 0, 0.8, 'square'), s.bq('lowpass', 4000, 2), s.perc(0, 0.002, 0.6, 0.6), w); // power collapse
      thump(s, w, 0, 120, 35, 0.35, 1.2, 0.1);
      for (let i = 0; i < 9; i++) { const t = s.r(0, 0.35); ring(s, w, t, s.r(1800, 4200), 0.15, 0.12, [1, 2.7, 4.9]); } // shards
      nz(s, w, 0, { type: 'highpass', f: 3000, a: 0.0005, hold: 0.05, d: 0.4, v: 0.7 });
      crackle(s, w, 0, { type: 'highpass', f: 2000, a: 0.002, hold: 0.1, d: 0.5, v: 2.5 });
    },
  },
  jam_static: {
    dur: 0.8, cat: 'robot', level: 0.45, variants: 3, gap: 0.08, build(s, o) {
      const b = bus(s, o, 2.2, 0.1, 0.5, 5);
      const g = s.gain(0); g.gain.setValueAtTime(0, 0);
      for (let t = 0.01; t < 0.7; t += s.r(0.02, 0.07)) g.gain.linearRampToValueAtTime(s.r(0.2, 1), t);
      g.gain.linearRampToValueAtTime(0, 0.78);
      s.chain(s.noise('white', 0, 0.8), s.bq('bandpass', 2200, 0.6), s.crush(10), g, b); // static
      const x = s.osc('sawtooth', 600, 0, 0.8); s.lfo(x.frequency, s.r(5, 9), 250, 0, 0.8, 'triangle');
      s.chain(ringmod(s, x, 87, 0, 0.8, 'square'), s.bq('bandpass', 1100, 2), s.ahr(0, 0.05, 0.55, 0.15, 0.25), b); // garbled tone
      crackle(s, b, 0, { type: 'highpass', f: 1500, a: 0.02, hold: 0.55, d: 0.15, v: 1.5 });
    },
  },
};

// ================================================================== player foley
const PLAYER = {
  player_hurt: {
    dur: 0.56, cat: 'player',
    build(s, o) {
      const b = bus(s, o, 2.2, 0.05, 0.4, 8, 0.4, 0.2);
      // visceral kevlar/plate punch + muted body shock
      s.nwave(b, 0, { dur: 0.008, peak: 0.9, negRatio: 0.38, drive: 2.0, gain: 0.55 });
      thump(s, b, 0, 118, 42, 0.19, 1.35, 0.065);
      nz(s, b, 0, { kind: 'blast', type: 'lowpass', f: 1150, f1: 260, a: 0.0015, d: 0.12, v: 0.92 });
      nz(s, b, 0, { kind: 'debris', type: 'bandpass', f: 2450, q: 1.2, a: 0.001, d: 0.048, v: 0.56 });
      metal(s, b, 0.002, 920, 0.06, 0.24, [1, 1.76, 2.9], 0.04, 22);
    },
  },
  player_death: {
    dur: 3.5, cat: 'stinger', level: 0.85,
    build(s, o) {
      const b = bus(s, o, 1.8, 0.48, 2.8, 1.5);
      s.nwave(b, 0, { dur: 0.015, peak: 1.0, negRatio: 0.45, drive: 2.0, gain: 0.5 });
      thump(s, b, 0, 92, 26, 0.82, 1.5, 0.3);
      nz(s, b, 0, { kind: 'brown', type: 'lowpass', f: 380, f1: 78, a: 0.005, d: 1.2, v: 1.05 });
      tone(s, b, 0.06, { type: 'sine', f: 4050, a: 0.22, hold: 0.5, d: 2.1, v: 0.07 });
      const dr = s.osc('sawtooth', 55, 0, 3.4);
      dr.frequency.setValueAtTime(55, 0); dr.frequency.exponentialRampToValueAtTime(29, 3);
      s.chain(dr, s.bq('lowpass', 210, 2), s.env(s.gain(0), 0, [[0.4, 0.48], [2.6, 0, 'lin']]), b);
      thump(s, b, 0.9, 68, 38, 0.15, 0.6); thump(s, b, 1.1, 58, 34, 0.15, 0.35);
      thump(s, b, 2.1, 58, 34, 0.15, 0.3); thump(s, b, 2.3, 54, 30, 0.15, 0.15);
    },
  },
  // tactical boot heel-toe crunch + subtle gear/cloth shift
  footstep: {
    dur: 0.28, cat: 'step', level: 0.35,
    build(s, o) {
      const b = bus(s, o, 0, 0.04, 0.35, 8);
      // heel impact
      thump(s, b, 0, s.r(98, 128), s.r(50, 68), 0.042, 0.52);
      nz(s, b, 0, { kind: 'debris', type: 'bandpass', f: s.r(1050, 1950), q: 0.7, a: 0.003, d: 0.088, v: 1.55 });
      nz(s, b, 0, { kind: 'pink', type: 'lowpass', f: 420, a: 0.003, d: 0.048, v: 0.62 });
      // light toe scrape + subtle cloth/rig movement
      nz(s, b, 0.042, { kind: 'grit', type: 'bandpass', f: s.r(1800, 2800), q: 1.0, a: 0.006, d: 0.055, v: 0.52 });
      nz(s, b, 0.015, { kind: 'pink', type: 'bandpass', f: 900, q: 1.2, a: 0.015, d: 0.06, v: 0.16 });
    },
  },
  jump: {
    dur: 0.34, cat: 'step', level: 0.34,
    build(s, o) {
      const b = bus(s, o, 0, 0.04, 0.35, 8);
      nz(s, b, 0, { kind: 'pink', type: 'bandpass', f: 1400, q: 0.85, a: 0.018, hold: 0.032, d: 0.1, v: 0.75 });
      nz(s, b, 0, { kind: 'debris', type: 'bandpass', f: 1850, a: 0.002, d: 0.062, v: 0.72 });
      // tactical sling/gear buckle tick
      metal(s, b, 0.022, 2350, 0.025, 0.2, [1, 1.8], 0.05, 24);
    },
  },
  land: {
    dur: 0.48, cat: 'step', level: 0.54,
    build(s, o) {
      const b = bus(s, o, 1.3, 0.06, 0.4, 7);
      thump(s, b, 0, 122, 42, 0.16, 1.28);
      nz(s, b, 0, { kind: 'debris', type: 'bandpass', f: 1350, a: 0.002, d: 0.15, v: 1.55 });
      nz(s, b, 0.008, { kind: 'pink', type: 'bandpass', f: 850, q: 0.9, a: 0.01, d: 0.12, v: 0.5 });
      // kit/plate carrier settle clack
      metal(s, b, 0.012, 1550, 0.032, 0.24, [1, 1.72], 0.04, 22);
      metal(s, b, 0.055, 2450, 0.024, 0.16, [1, 1.85], 0.04, 24);
    },
  },
  heartbeat: {
    dur: 0.8, cat: 'player', level: 0.62, variants: 1,
    build(s, o) {
      const b = bus(s, o, 1.4);
      const lp = s.bq('lowpass', 165, 1.1); lp.connect(b);
      thump(s, lp, 0, 72, 36, 0.16, 1.05, 0.08);
      thump(s, lp, 0.2, 62, 32, 0.18, 0.72, 0.08);
    },
  },
  // tactical knee-drop + gritty gravel/concrete slide + cloth/gear rush
  slide: {
    dur: 0.72, cat: 'step', level: 0.48,
    build(s, o) {
      const b = bus(s, o, 1.1, 0.06, 0.4, 7);
      // initial knee/boot drop impact
      thump(s, b, 0, 128, 48, 0.11, 1.05, 0.045);
      // sustained gravel/concrete friction sweep
      nz(s, b, 0.01, { kind: 'debris', type: 'bandpass', f: 2100, f1: 980, q: 0.75, a: 0.025, hold: 0.28, d: 0.24, v: 1.5, sweep: 0.56 });
      nz(s, b, 0.015, { kind: 'grit', type: 'bandpass', f: 2800, f1: 1200, q: 0.9, a: 0.03, hold: 0.26, d: 0.22, v: 0.9, sweep: 0.54 });
      // cloth/rig wind rush
      nz(s, b, 0.0, { kind: 'pink', type: 'bandpass', f: 780, f1: 420, q: 0.8, a: 0.04, hold: 0.3, d: 0.22, v: 0.55, sweep: 0.55 });
      metal(s, b, 0.02, 2100, 0.032, 0.18, [1, 1.72], 0.04, 22);
    },
  },
};

// ================================================================== stratagems
const STRATS = {
  // ---- expansion call-ins (data/callins.js) — minimal placeholders
  // TODO(@aduracak): audio pass
  nuke_siren: {
    dur: 3.2, cat: 'stinger', level: 0.7, ref: 40,
    build(s, o) {
      const b = bus(s, o, 0.6, 0.4, 2.2, 2.5);
      for (let i = 0; i < 3; i++) tone(s, b, i * 1.0, { type: 'sawtooth', f: 420, f1: 880, pd: 0.85, a: 0.05, hold: 0.7, d: 0.2, v: 0.4 });
      nz(s, b, 0, { kind: 'pink', type: 'bandpass', f: 900, q: 1.2, a: 0.2, hold: 2.6, d: 0.3, v: 0.08 });
    },
  },
  // TODO(@aduracak): audio pass
  nuke_blast: {
    dur: 4.5, cat: 'boom', level: 1.0, ref: 60,
    build(s, o) {
      const b = bus(s, o, 2.6, 0.6, 3.2, 1.6, 0.4);
      thump(s, b, 0, 70, 18, 2.2, 1.6, 0.6);
      nz(s, b, 0, { kind: 'brown', type: 'lowpass', f: 1800, f1: 120, a: 0.004, hold: 0.6, d: 3.2, v: 1.4, sweep: 2.5 });
      nz(s, b, 0.02, { type: 'highpass', f: 2400, a: 0.001, d: 0.5, v: 0.5 });
      tone(s, b, 0.1, { type: 'sine', f: 42, a: 0.05, hold: 1.2, d: 2.4, v: 0.7 });
    },
  },
  // TODO(@aduracak): audio pass
  laser_sweep: {
    dur: 2.6, cat: 'strat', level: 0.62, ref: 22,
    build(s, o) {
      const b = bus(s, o, 1.2, 0.35, 1.8, 2.2);
      tone(s, b, 0, { type: 'sawtooth', f: 1400, f1: 160, pd: 0.5, a: 0.005, hold: 0.1, d: 0.5, v: 0.4 });
      tone(s, b, 0.35, { type: 'square', f: 96, a: 0.08, hold: 1.6, d: 0.5, v: 0.32 });
      nz(s, b, 0.35, { type: 'bandpass', f: 3200, q: 2.5, a: 0.08, hold: 1.6, d: 0.4, v: 0.22 });
    },
  },
  strat_open: {
    dur: 0.42, cat: 'ui', level: 0.4,
    build(s, o) {
      const b = bus(s, o, 0, 0.16, 0.45, 6);
      // wrist-pad wake + comms chirp
      metal(s, b, 0, 2900, 0.022, 0.28, [1, 1.8], 0.02, 24);
      beep(s, b, 0, 660, 0.075, 0.52, 'triangle');
      beep(s, b, 0.055, 990, 0.11, 0.52, 'triangle');
      servo(s, b, 0, 320, 640, 0.11, 0.08);
    },
  },
  strat_key: {
    dur: 0.16, cat: 'ui', level: 0.38, gap: 0.01,
    build(s, o) {
      const b = bus(s, o);
      // crisp tactical key-switch click + short comms tone
      nz(s, b, 0, { kind: 'white', type: 'highpass', f: 5200, a: 0.0003, d: 0.007, v: 0.52 });
      metal(s, b, 0, 3600, 0.018, 0.36, [1, 1.6], 0.02, 20);
      beep(s, b, 0, 1240, 0.036, 0.4, 'triangle');
      beep(s, b, 0, 2480, 0.03, 0.25, 'sine');
    },
  },
  strat_error: {
    dur: 0.42, cat: 'ui', level: 0.34,
    build(s, o) {
      const b = bus(s, o, 1.5);
      for (const t of [0, 0.145]) {
        const lp = s.bq('lowpass', 1350, 1); lp.connect(b);
        tone(s, lp, t, { type: 'sawtooth', f: 155, a: 0.003, hold: 0.075, d: 0.04, v: 0.58 });
        tone(s, lp, t, { type: 'square', f: 163, a: 0.003, hold: 0.075, d: 0.04, v: 0.35 });
      }
    },
  },
  strat_ready: {
    dur: 0.78, cat: 'ui', level: 0.42,
    build(s, o) {
      const b = bus(s, o, 0, 0.25, 0.8, 4.5);
      [880, 1108, 1318, 1760].forEach((f, i) => {
        beep(s, b, i * 0.052, f, 0.22 - i * 0.02, 0.48, 'triangle');
        beep(s, b, i * 0.052, f * 2, 0.07, 0.11);
      });
    },
  },
  beacon_throw: {
    dur: 0.48, cat: 'strat', level: 0.42,
    build(s, o) {
      const b = bus(s, o);
      const n = s.noise('pink', 0, 0.34);
      const bp = s.bq('bandpass', 580, 1.5);
      bp.frequency.setValueAtTime(480, 0);
      bp.frequency.exponentialRampToValueAtTime(2100, 0.14);
      bp.frequency.exponentialRampToValueAtTime(860, 0.3);
      s.chain(n, bp, s.env(s.gain(0), 0, [[0.07, 0.82], [0.22, 0, 'lin']]), b);
      metal(s, b, 0, 2900, 0.03, 0.32, [1, 1.78], 0.03, 24);
      beep(s, b, 0.02, 1760, 0.045, 0.14, 'triangle');
    },
  },
  beacon_land: {
    dur: 0.78, cat: 'strat', level: 0.56,
    build(s, o) {
      const b = bus(s, o, 1.1, 0.24, 0.75, 4);
      thump(s, b, 0, 240, 86, 0.08, 0.85);
      metal(s, b, 0, 1250, 0.08, 0.52, [1, 1.74, 2.9], 0.03, 24);
      nz(s, b, 0, { kind: 'debris', type: 'bandpass', f: 1550, a: 0.001, d: 0.085, v: 0.68 });
      const lp = s.bq('lowpass', 4200, 1); lp.connect(b);
      beep(s, lp, 0.12, 1760, 0.09, 0.45, 'square');
      beep(s, lp, 0.26, 2350, 0.16, 0.4, 'square');
      servo(s, b, 0.1, 420, 1220, 0.24, 0.12);
    },
  },
  pod_incoming: {
    dur: 2.25, cat: 'strat', level: 0.68, ref: 22,
    build(s, o) {
      const b = bus(s, o, 1.8, 0.36, 1.65, 2.4);
      const w = s.gain(1); wide(s, w, b, 15, 0.95);
      const n = s.noise('pink', 0, 2.15);
      const bp = s.bq('bandpass', 400, 1.15);
      bp.frequency.setValueAtTime(280, 0);
      bp.frequency.exponentialRampToValueAtTime(3600, 1.92);
      s.chain(n, bp, s.env(s.gain(0), 0, [[1.82, 1.05, 'exp'], [0.22, 0, 'lin']], 0.02), w);
      const t1 = s.osc('sawtooth', 880, 0, 2.12);
      t1.frequency.setValueAtTime(880, 0);
      t1.frequency.exponentialRampToValueAtTime(240, 2.02);
      s.chain(t1, s.bq('lowpass', 1450, 3), s.env(s.gain(0), 0, [[1.8, 0.28, 'exp'], [0.22, 0, 'lin']], 0.005), w);
      crackle(s, w, 0.55, { type: 'highpass', f: 2400, a: 1.25, d: 0.3, v: 1.6 });
      nz(s, w, 0.8, { kind: 'brown', type: 'lowpass', f: 220, a: 1.15, d: 0.25, v: 0.9 });
    },
  },
  pod_land: {
    dur: 2.7, cat: 'boom', level: 0.96,
    build(s, o) {
      const w = blast(s, o, {
        nwDur: 0.016, f0: 78, f1: 24, subD: 0.72, sub: 1.62, blastD: 0.26, bodyD: 0.85,
        cr: 1.2, crD: 0.45, tail: 1.25, rumble: 0.75, drive: 2.5,
      });
      metal(s, w, 0.003, 215, 0.45, 0.52, [1, 1.82, 2.95, 4.4], 0.03, 24);
      hiss(s, w, 0.54, 0.62, 0.36, 3300); // pressurized doors venting
      thump(s, w, 0.58, 290, 118, 0.06, 0.42);
      metal(s, w, 0.58, 1520, 0.07, 0.36, [1, 1.72, 2.8], 0.03, 24);
    },
  },
  orbital_incoming: {
    dur: 2.65, cat: 'strat', level: 0.72, ref: 30,
    build(s, o) {
      const b = bus(s, o, 1.6, 0.5, 2.5, 1.8, 0.6);
      const w = s.gain(1); wide(s, w, b, 18, 1);
      const sh = s.osc('sawtooth', 3300, 0, 2.5);
      sh.frequency.setValueAtTime(3400, 0);
      sh.frequency.exponentialRampToValueAtTime(360, 2.35);
      s.chain(ringmod(s, sh, 57, 0, 2.5), s.bq('bandpass', 1950, 2), s.env(s.gain(0), 0, [[2.22, 0.48, 'exp'], [0.16, 0, 'lin']], 0.01), w);
      const n = s.noise('pink', 0, 2.55);
      const bp = s.bq('bandpass', 5200, 1.9);
      bp.frequency.setValueAtTime(6000, 0);
      bp.frequency.exponentialRampToValueAtTime(760, 2.35);
      s.chain(n, bp, s.env(s.gain(0), 0, [[2.22, 0.85, 'exp'], [0.16, 0, 'lin']], 0.01), w);
      nz(s, w, 0.48, { kind: 'brown', type: 'lowpass', f: 205, a: 1.72, d: 0.32, v: 1.38 });
    },
  },
  jet_flyby: {
    dur: 3.6, cat: 'strat', level: 0.82, ref: 32, variants: 2,
    build(s, o) {
      const b = bus(s, o, 1.8, 0.45, 2.5, 1.6, 0.42, 0.18);
      const p = s.pan(-0.92);
      p.pan.setValueAtTime(-0.92, 0);
      p.pan.linearRampToValueAtTime(0.92, 2.65);
      p.connect(b);
      const env = (g) => s.env(g, 0, [[1.3, 1.0, 'exp'], [0.16, 0.92], [1.9, 0, 'exp']], 0.02);
      // heavy afterburner roar with Doppler lowpass sweep
      const n = s.noise('pink', 0, 3.5);
      const lp = s.bq('lowpass', 760, 1);
      lp.frequency.setValueAtTime(680, 0);
      lp.frequency.exponentialRampToValueAtTime(6200, 1.4);
      lp.frequency.exponentialRampToValueAtTime(460, 3.3);
      s.chain(n, lp, env(s.gain(0)), p);
      // airframe flanged jet wash
      const n2 = s.noise('white', 0, 3.5);
      const dl = s.delay(0.004, 0.05);
      dl.delayTime.setValueAtTime(0.0008, 0);
      dl.delayTime.linearRampToValueAtTime(0.0062, 3.3);
      const fl = s.mix(n2, s.chain(n2, dl));
      s.chain(fl, s.bq('bandpass', 2900, 0.85), env(s.gain(0)), s.gain(0.42), p);
      // compressor turbine whine Doppler drop
      const wh = s.osc('sawtooth', 2350, 0, 3.5);
      wh.frequency.setValueAtTime(2420, 0);
      wh.frequency.linearRampToValueAtTime(2200, 1.3);
      wh.frequency.exponentialRampToValueAtTime(1260, 1.72);
      wh.frequency.linearRampToValueAtTime(1160, 3.4);
      s.chain(wh, s.bq('bandpass', 2000, 4.2), env(s.gain(0)), s.gain(0.08), p);
      nz(s, p, 1.24, { kind: 'brown', type: 'lowpass', f: 185, a: 0.2, hold: 0.24, d: 1.55, v: 1.45 });
    },
  },
  turret_deploy: {
    dur: 1.4, cat: 'strat', level: 0.62,
    build(s, o) {
      const b = bus(s, o, 1.3, 0.2, 0.8, 4);
      thump(s, b, 0, 200, 68, 0.12, 0.92);
      metal(s, b, 0, 620, 0.14, 0.48, [1, 1.76, 2.9], 0.03, 24);
      servo(s, b, 0.15, 220, 520, 0.45, 0.36);
      servo(s, b, 0.62, 520, 380, 0.2, 0.26);
      thump(s, b, 0.85, 300, 138, 0.05, 0.62);
      metal(s, b, 0.85, 1650, 0.06, 0.52, [1, 1.7, 2.8], 0.03, 26);
      beep(s, b, 1.0, 1318, 0.075, 0.34, 'triangle');
      beep(s, b, 1.09, 1760, 0.14, 0.34, 'triangle');
    },
  },
  turret_fire_mg: {
    dur: 0.65, cat: 'weapon', level: 0.84,
    build: (s, o) => firearm(s, o, {
      nwDur: 0.005, nw: 0.98, bodyF: 1280, bodyD: 0.058, crackF: 3100, crackD: 0.011,
      barrelMs: 1.9, barrelFb: 0.46, barrelDamp: 4100, barrelWet: 0.42,
      thumpF0: 192, thumpF1: 68, thumpD: 0.078, thump: 0.78, sub: 0.2,
      mech: 0.2, mechF: 2850, boltBackT: 0.018, boltFwdT: 0.04,
      tailD: 0.3, tail: 0.28, drive: 2.9, verb: 0.26, verbT: 1.3, taps: false,
    }),
  },
  turret_fire_mortar: {
    dur: 1.35, cat: 'weapon', level: 0.88,
    build(s, o) {
      const b = bus(s, o, 2.0, 0.42, 1.7, 2.5, 0.46, 0.2);
      s.nwave(b, 0, { dur: 0.011, peak: 1.05, negRatio: 0.44, drive: 2.3, gain: 0.85 });
      const tube = s.gain(1);
      nz(s, tube, 0, { kind: 'blast', type: 'bandpass', f: 300, f1: 135, q: 5, a: 0.002, d: 0.2, v: 1.28 });
      thump(s, tube, 0, 148, 38, 0.26, 1.25, 0.1);
      nz(s, tube, 0, { kind: 'blast', type: 'lowpass', f: 2000, f1: 290, a: 0.001, d: 0.16, v: 0.65 });
      tube.connect(b);
      s.barrelComb(tube, b, { delayMs: 6.2 * s.j(0.03), feedback: 0.6, dampHz: 1550, wet: 0.62 });
      nz(s, b, 0.02, { kind: 'pink', type: 'bandpass', f: 1150, f1: 2900, q: 1.5, a: 0.045, d: 0.42, v: 0.28, sweep: 0.42 });
      metal(s, b, 0.03, 780, 0.14, 0.18, [1, 1.85, 3.0], 0.03, 24);
      s.slapback(tube, b, [[48, 0.24, 2100, -0.52], [104, 0.15, 1300, 0.56]]);
    },
  },
  turret_fire_tesla: {
    dur: 0.92, cat: 'weapon', level: 0.78,
    build(s, o) {
      const b = bus(s, o, 2.9, 0.34, 1.05, 3.3);
      s.nwave(b, 0, { dur: 0.0045, peak: 1.15, negRatio: 0.45, drive: 2.8, gain: 0.8 });
      crackle(s, b, 0, { type: 'highpass', f: 1500, a: 0.001, hold: 0.1, d: 0.3, v: 3.3 });
      crackle(s, b, 0, { f: 6000, q: 0.8, a: 0.001, hold: 0.05, d: 0.25, v: 2.6, rate: 2 });
      const z = s.sweep('sawtooth', 4000, 300, 0, 0.12, 0.3);
      s.chain(ringmod(s, z, 1210, 0, 0.3, 'square'), s.perc(0, 0.001, 0.6, 0.15), b);
      thump(s, b, 0, 122, 42, 0.16, 0.95);
      tone(s, b, 0, { type: 'sawtooth', f: 60, a: 0.002, hold: 0.1, d: 0.15, v: 0.34 });
    },
  },
  mine_arm: {
    dur: 0.48, cat: 'strat', level: 0.46,
    build(s, o) {
      const b = bus(s, o, 0, 0.14, 0.45, 6);
      metal(s, b, 0, 2650, 0.036, 0.56, [1, 1.72, 2.9], 0.03, 24);
      thump(s, b, 0, 300, 150, 0.04, 0.42);
      const lp = s.bq('lowpass', 4500, 1); lp.connect(b);
      beep(s, lp, 0.1, 1568, 0.055, 0.45, 'square');
      beep(s, lp, 0.2, 2093, 0.11, 0.45, 'square');
    },
  },
  mine_beep: {
    dur: 0.24, cat: 'strat', level: 0.4, variants: 1,
    build(s, o) {
      const b = bus(s, o, 0, 0.12, 0.45, 6);
      const lp = s.bq('lowpass', 4800); lp.connect(b);
      beep(s, lp, 0, 2093, 0.065, 0.56, 'square');
      beep(s, b, 0, 4186, 0.045, 0.18);
    },
  },
  shield_up: {
    dur: 2.0, cat: 'strat', level: 0.66,
    build(s, o) {
      const b = bus(s, o, 1.3, 0.44, 1.8, 2.2, 0.78);
      const w = s.gain(1); wide(s, w, b, 13, 1);
      [110, 165, 220, 330.5].forEach((f, i) => {
        const x = s.osc(i < 2 ? 'sawtooth' : 'sine', f * 0.5, 0, 1.9);
        x.frequency.setValueAtTime(f * 0.5, 0);
        x.frequency.exponentialRampToValueAtTime(f, 0.6);
        s.chain(x, s.bq('lowpass', 1800, 2), s.env(s.gain(0), 0, [[0.5, 0.35], [0.5, 0.25], [0.8, 0, 'lin']]), w);
      });
      nz(s, w, 0, { type: 'bandpass', f: 1500, f1: 7000, q: 3, a: 0.5, d: 0.6, v: 0.25, sweep: 0.6 });
      thump(s, w, 0.55, 92, 38, 0.32, 0.85);
      beep(s, w, 0.6, 1760, 0.45, 0.12);
      beep(s, w, 0.6, 2637, 0.45, 0.08);
    },
  },
  shield_hit: {
    dur: 0.66, cat: 'impact', level: 0.52,
    build(s, o) {
      const b = bus(s, o, 1.1, 0.28, 0.85, 4, 0.75);
      const x = s.sweep('sine', 700, 210, 0, 0.24, 0.48);
      s.lfo(x.frequency, 32, 58, 0, 0.48);
      s.chain(x, s.perc(0, 0.002, 0.72, 0.34), b);
      nz(s, b, 0, { kind: 'blast', type: 'bandpass', f: 4800, q: 2, a: 0.0008, d: 0.09, v: 0.38 });
      beep(s, b, 0, 2380 * s.j(0.05), 0.18, 0.22);
    },
  },
  ems_blast: {
    dur: 2.45, cat: 'boom', level: 0.96,
    build(s, o) {
      const b = bus(s, o, 2.4, 0.5, 2.2, 1.8, 0.6, 0.2);
      const w = s.gain(1); wide(s, w, b, 17, 1);
      s.nwave(w, 0, { dur: 0.015, peak: 1.25, negRatio: 0.52, drive: 2.8, gain: 1.05 });
      const z = s.sweep('sawtooth', 3200, 38, 0, 0.72, 1.0);
      s.chain(ringmod(s, z, 333, 0, 1.0, 'square'), s.bq('lowpass', 5800), s.perc(0, 0.002, 0.88, 0.9), w);
      thump(s, w, 0, 82, 22, 0.95, 1.6, 0.4);
      crackle(s, w, 0, { type: 'highpass', f: 1500, a: 0.004, hold: 0.5, d: 0.9, v: 3.1 });
      nz(s, w, 0, { kind: 'blast', type: 'lowpass', f: 3000, f1: 200, a: 0.001, d: 0.3, v: 0.65 });
      tone(s, w, 0.05, { type: 'sine', f: 60, a: 0.05, hold: 0.4, d: 0.9, v: 0.48 });
    },
  },
  napalm: {
    dur: 3.25, cat: 'boom', level: 0.92, variants: 2,
    build(s, o) {
      const b = bus(s, o, 2.0, 0.42, 2.1, 2.0);
      const w = s.gain(1); wide(s, w, b, 19, 1);
      s.nwave(w, 0, { dur: 0.014, peak: 1.05, negRatio: 0.44, drive: 2.2, gain: 0.75 });
      thump(s, w, 0, 108, 32, 0.42, 1.08);
      const n = s.noise('pink', 0, 3.15);
      const lp = s.bq('lowpass', 300, 0.8);
      lp.frequency.setValueAtTime(420, 0);
      lp.frequency.exponentialRampToValueAtTime(2600, 0.14);
      lp.frequency.exponentialRampToValueAtTime(660, 2.85);
      s.chain(n, lp, s.env(s.gain(0), 0, [[0.1, 1.25], [1.0, 0.74], [1.95, 0, 'lin']]), w);
      crackle(s, w, 0.05, { f: 2000, q: 0.5, a: 0.2, hold: 1.4, d: 1.0, v: 3.1 });
      crackle(s, w, 0.1, { type: 'highpass', f: 4000, a: 0.2, hold: 1.2, d: 0.8, v: 1.85, rate: 0.7 });
      nz(s, w, 0.05, { kind: 'brown', type: 'lowpass', f: 150, a: 0.3, hold: 1.2, d: 1.2, v: 1.05 });
    },
  },
  railcannon_charge: {
    dur: 1.8, cat: 'strat', level: 0.72, ref: 20,
    build(s, o) {
      const b = bus(s, o, 1.9, 0.45, 2, 2, 0.6);
      const T = 1.5;
      const a = s.sweep('sawtooth', 50, 400, 0, T, 1.7);
      const c = s.sweep('sawtooth', 75.5, 600, 0, T, 1.7);
      const e = s.sweep('sine', 200, 3200, 0, T, 1.7);
      const lp = s.bq('lowpass', 300, 8);
      lp.frequency.setValueAtTime(200, 0);
      lp.frequency.exponentialRampToValueAtTime(5000, T);
      s.chain(s.mix(a, c), lp, s.env(s.gain(0), 0, [[T, 1, 'exp'], [0.08, 0, 'lin']], 0.02), b);
      s.chain(e, s.env(s.gain(0), 0, [[T, 0.25, 'exp'], [0.05, 0, 'lin']], 0.005), b);
      nz(s, b, 0.4, { type: 'highpass', f: 5000, a: 1.1, d: 0.1, v: 0.3 });
      nz(s, b, T - 0.02, { kind: 'blast', type: 'highpass', f: 2000, a: 0.0004, d: 0.032, v: 1.05 });
    },
  },
};

// ================================================================== game / UI
const GAME = {
  gate_hit: {
    dur: 0.82, cat: 'impact', level: 0.64,
    build(s, o) {
      const b = bus(s, o, 2.0, 0.26, 1.05, 3.4);
      thump(s, b, 0, 118, 42, 0.22, 1.28);
      metal(s, b, 0.002, s.r(160, 240), 0.36, 0.68, [1, 1.84, 2.9, 4.3], 0.03, 24);
      nz(s, b, 0, { kind: 'blast', type: 'bandpass', f: 1200, a: 0.0004, d: 0.042, v: 0.68 });
    },
  },
  gate_alarm: {
    dur: 1.8, cat: 'stinger', level: 0.56,
    build(s, o) {
      const b = bus(s, o, 1.8, 0.35, 1.5, 2.5);
      for (let i = 0; i < 3; i++) {
        const t = i * 0.5;
        const x = s.osc('sawtooth', 620, t, t + 0.48);
        x.frequency.setValueAtTime(620, t); x.frequency.linearRampToValueAtTime(880, t + 0.22); x.frequency.linearRampToValueAtTime(620, t + 0.44);
        const y = s.osc('square', 311, t, t + 0.48);
        y.frequency.setValueAtTime(311, t); y.frequency.linearRampToValueAtTime(440, t + 0.22); y.frequency.linearRampToValueAtTime(311, t + 0.44);
        s.chain(s.mix(x, s.chain(y, s.gain(0.4))), s.bq('bandpass', 1100, 1.35), s.ahr(t, 0.02, 0.38, 0.06, 0.8), b);
      }
    },
  },
  gate_destroyed: {
    dur: 4.6, cat: 'stinger', level: 1.0, duck: 1,
    build(s, o) {
      const w = blast(s, o, {
        nwDur: 0.022, f0: 68, f1: 21, pd: 0.42, subD: 1.25, sub: 1.65,
        blastD: 0.48, bodyD: 1.45, crD: 1.45, cr: 2.2, rumbleH: 0.8, tail: 2.5, rumble: 1.25,
        drive: 2.9, wet: 0.6, verbT: 3.5, verbD: 1.3,
      });
      // twisting steel girders & collapsing debris
      for (let i = 0; i < 6; i++) metal(s, w, s.r(0.12, 2.0), s.r(130, 520), 0.42, 0.26, [1, 1.88, 2.8, 4.3], 0.04, 24);
      for (let i = 0; i < 4; i++) thump(s, w, s.r(0.4, 2.2), s.r(60, 110), 28, 0.32, 0.54);
      const sc = s.osc('sawtooth', 300, 0.3, 2.5);
      sc.frequency.setValueAtTime(300, 0.3); sc.frequency.linearRampToValueAtTime(175, 2.3);
      s.chain(ringmod(s, sc, 37, 0.3, 2.5), s.bq('bandpass', 700, 5), s.env(s.gain(0), 0.3, [[0.4, 0.26], [1.6, 0, 'lin']]), w);
    },
  },
  gate_rebuilt: {
    dur: 1.6, cat: 'stinger', level: 0.62,
    build(s, o) {
      const b = bus(s, o, 1.1, 0.28, 1.2, 3);
      for (let i = 0; i < 4; i++) {
        metal(s, b, i * 0.09, 1900 + i * 110, 0.032, 0.42, [1, 1.72, 2.8], 0.03, 26);
        thump(s, b, i * 0.09, 300, 150, 0.03, 0.32);
      }
      servo(s, b, 0.3, 200, 600, 0.4, 0.32);
      thump(s, b, 0.72, 140, 58, 0.16, 1.05);
      metal(s, b, 0.72, 410, 0.26, 0.45, [1, 1.9, 3.1], 0.03, 26);
      [523, 784, 1046].forEach((f, i) => beep(s, b, 0.85 + i * 0.07, f, 0.48, 0.34, 'triangle'));
    },
  },
  round_start: {
    dur: 2.6, cat: 'stinger', level: 0.82,
    build(s, o) {
      const b = bus(s, o, 1.9, 0.5, 2.4, 1.8);
      const w = s.gain(1); wide(s, w, b, 17, 1);
      for (const [f, dt] of [[73.4, 0], [110, 4], [146.8, -4], [220, 6], [293.6, -3]]) {
        const x = s.osc('sawtooth', f, 0, 2.4, dt);
        const lp = s.bq('lowpass', 300, 2);
        lp.frequency.setValueAtTime(250, 0);
        lp.frequency.exponentialRampToValueAtTime(2400, 0.4);
        lp.frequency.exponentialRampToValueAtTime(580, 2.2);
        s.chain(x, lp, s.env(s.gain(0), 0, [[0.12, 0.3], [0.6, 0.22], [1.5, 0, 'lin']]), w);
      }
      thump(s, w, 0, 82, 28, 0.72, 1.45, 0.2);
      nz(s, w, 0, { kind: 'blast', type: 'lowpass', f: 4800, f1: 580, a: 0.001, d: 0.6, v: 0.5 });
      nz(s, w, 0, { type: 'highpass', f: 6000, a: 0.001, d: 1.2, v: 0.24 });
    },
  },
  round_end: {
    dur: 2.2, cat: 'stinger', level: 0.6,
    build(s, o) {
      const b = bus(s, o, 0, 0.48, 2, 2.2, 0.7);
      [[293.7, 0], [440, 0.05], [587.3, 0.1], [740, 0.15]].forEach(([f, t]) => {
        const x = s.osc('triangle', f, t, 2.1);
        s.chain(x, s.ahr(t, 0.02, 0.5, 1.4, 0.3), b);
        beep(s, b, t, f * 2, 0.48, 0.06);
      });
      thump(s, b, 0, 110, 48, 0.3, 0.62);
    },
  },
  intermission: {
    dur: 2.6, cat: 'stinger', level: 0.5,
    build(s, o) {
      const b = bus(s, o, 0, 0.58, 2.4, 1.8, 0.78);
      [523.3, 659.3, 784, 987.8, 1174.7].forEach((f, i) => {
        ring(s, b, i * 0.12, f, 1.35, 0.34, [1, 2.0, 3.01, 4.2], 0.002);
      });
    },
  },
  boss_warning: {
    dur: 3.2, cat: 'stinger', level: 0.96, duck: 1,
    build(s, o) {
      const b = bus(s, o, 2.6, 0.5, 2.5, 1.6);
      const w = s.gain(1); wide(s, w, b, 19, 1);
      for (const t of [0, 1.3]) {
        for (const [f, dt] of [[55, 0], [55.4, 6], [82.4, -5], [110, 3]]) {
          const x = s.osc('sawtooth', f, t, t + 1.3, dt);
          const lp = s.bq('lowpass', 200, 3);
          lp.frequency.setValueAtTime(200, t);
          lp.frequency.exponentialRampToValueAtTime(1500, t + 0.25);
          lp.frequency.exponentialRampToValueAtTime(380, t + 1.1);
          s.chain(x, lp, s.env(s.gain(0), t, [[0.05, 0.4], [0.9, 0.3], [0.25, 0, 'lin']]), w);
        }
        thump(s, w, t, 60, 24, 0.92, 1.45, 0.3);
      }
    },
  },
  purchase: {
    dur: 0.65, cat: 'ui', level: 0.42,
    build(s, o) {
      const b = bus(s, o, 0, 0.22, 0.65, 4);
      ring(s, b, 0, 2093, 0.22, 0.46, [1, 2.0, 3.0], 0.001);
      ring(s, b, 0.08, 3136, 0.32, 0.46, [1, 2.0, 3.0], 0.001);
      metal(s, b, 0, 3200, 0.025, 0.24, [1, 1.7], 0.02, 24);
      thump(s, b, 0, 280, 140, 0.036, 0.32);
    },
  },
  ui_click: {
    dur: 0.11, cat: 'ui', level: 0.32,
    build(s, o) {
      const b = bus(s, o);
      metal(s, b, 0, 2800, 0.022, 0.42, [1, 1.7], 0.02, 20);
      tone(s, b, 0, { type: 'triangle', f: 1650, f1: 1100, pd: 0.018, d: 0.028, v: 0.5 });
      nz(s, b, 0, { type: 'highpass', f: 4800, a: 0.0003, d: 0.005, v: 0.48 });
    },
  },
  ui_hover: {
    dur: 0.09, cat: 'ui', level: 0.14, gap: 0.04,
    build(s, o) {
      const b = bus(s, o);
      beep(s, b, 0, 2500, 0.032, 0.5, 'sine', 0.003);
    },
  },
  ui_back: {
    dur: 0.18, cat: 'ui', level: 0.32,
    build(s, o) {
      const b = bus(s, o);
      tone(s, b, 0, { type: 'triangle', f: 1280, f1: 680, pd: 0.055, d: 0.058, v: 0.58 });
      nz(s, b, 0, { type: 'highpass', f: 4000, a: 0.0004, d: 0.005, v: 0.38 });
    },
  },
  ui_error: {
    dur: 0.34, cat: 'ui', level: 0.28,
    build(s, o) {
      const b = bus(s, o, 1.4);
      const lp = s.bq('lowpass', 1550); lp.connect(b);
      tone(s, lp, 0, { type: 'square', f: 196, a: 0.003, hold: 0.068, d: 0.04, v: 0.5 });
      tone(s, lp, 0.11, { type: 'square', f: 147, a: 0.003, hold: 0.095, d: 0.055, v: 0.5 });
    },
  },
  terminal_open: {
    dur: 0.68, cat: 'ui', level: 0.4,
    build(s, o) {
      const b = bus(s, o, 0, 0.18, 0.55, 5);
      for (let i = 0; i < 6; i++) beep(s, b, i * 0.034, 900 + ((i * 7) % 5) * 300 + s.r(0, 90), 0.028, 0.32, 'triangle');
      beep(s, b, 0.22, 1568, 0.24, 0.48, 'triangle');
      servo(s, b, 0, 220, 820, 0.2, 0.1);
      nz(s, b, 0, { type: 'bandpass', f: 3000, f1: 7800, q: 1, a: 0.045, d: 0.1, v: 0.14, sweep: 0.15 });
    },
  },
  credits: {
    dur: 0.28, cat: 'ui', level: 0.25, gap: 0.04,
    build(s, o) {
      const b = bus(s, o);
      ring(s, b, 0, 3520, 0.11, 0.56, [1, 2.0, 2.99], 0.001);
      beep(s, b, 0.03, 5274, 0.075, 0.28);
    },
  },
  xp_gain: {
    dur: 0.42, cat: 'ui', level: 0.22, gap: 0.04,
    build(s, o) {
      const b = bus(s, o, 0, 0.28, 0.55, 5);
      [1318, 1760, 2637].forEach((f, i) => beep(s, b, i * 0.04, f, 0.11, 0.48));
      nz(s, b, 0, { type: 'bandpass', f: 7800, q: 2, a: 0.02, d: 0.11, v: 0.14 });
    },
  },
  victory: {
    dur: 3.8, cat: 'stinger', level: 0.76,
    build(s, o) {
      const b = bus(s, o, 1.5, 0.5, 2.6, 1.6);
      const w = s.gain(1); wide(s, w, b, 15, 1);
      const chords = [[0, [261.6, 329.6, 392]], [0.35, [349.2, 440, 523.3]], [0.7, [392, 493.9, 587.3]], [1.05, [523.3, 659.3, 784, 1046.5]]];
      chords.forEach(([t, ns], ci) => ns.forEach((f) => {
        for (const dt of [-6, 6]) {
          const x = s.osc('sawtooth', f, t, 3.6, dt);
          const lp = s.bq('lowpass', 600, 1.5);
          lp.frequency.setValueAtTime(600, t);
          lp.frequency.exponentialRampToValueAtTime(3500, t + 0.08);
          lp.frequency.exponentialRampToValueAtTime(1200, t + 0.5);
          s.chain(x, lp, ci === 3 ? s.ahr(t, 0.03, 1.2, 1.3, 0.12) : s.ahr(t, 0.02, 0.25, 0.1, 0.12), w);
        }
      }));
      thump(s, w, 1.05, 80, 30, 0.8, 1.4, 0.2);
      nz(s, w, 1.05, { type: 'highpass', f: 5000, a: 0.002, d: 1.6, v: 0.28 });
      for (const t of [0, 0.35, 0.7]) thump(s, w, t, 120, 50, 0.15, 0.6);
    },
  },
  defeat: {
    dur: 4.0, cat: 'stinger', level: 0.72,
    build(s, o) {
      const b = bus(s, o, 1.3, 0.55, 3, 1.3);
      const chords = [[0, [220, 261.6, 329.6]], [0.9, [207.7, 246.9, 311.1]], [1.8, [174.6, 220, 261.6, 110]]];
      chords.forEach(([t, ns], ci) => ns.forEach((f) => {
        const x = s.osc('sawtooth', f, t, 3.9, 5);
        const y = s.osc('sawtooth', f, t, 3.9, -5);
        s.chain(s.mix(x, y), s.bq('lowpass', 900, 1), ci === 2 ? s.ahr(t, 0.2, 0.8, 1.6, 0.12) : s.ahr(t, 0.15, 0.6, 0.25, 0.12), b);
      }));
      thump(s, b, 0, 60, 26, 1, 1.4, 0.4);
      thump(s, b, 1.8, 55, 24, 1.2, 1.4, 0.4);
    },
  },
  countdown_tick: {
    dur: 0.22, cat: 'ui', level: 0.38,
    build(s, o) {
      const b = bus(s, o, 0, 0.12, 0.38, 6);
      beep(s, b, 0, 1760, 0.055, 0.56, 'triangle');
      metal(s, b, 0, 3520, 0.024, 0.26, [1, 1.7], 0.01, 24);
    },
  },
};

// ================================================================== loops (seamless)
// All periodic components use exact integer multiples of 1/dur so loop seams stay phase-coherent.
const LOOPS = {
  // MG-120 Reaper barrel spin (pitch/volume driven by spin speed)
  // TODO(@aduracak): audio pass
  minigun_spin: {
    dur: 2, loop: true, level: 0.5, ref: 6,
    build(s, o, T) {
      const b = bus(s, o, 1.4);
      const whine = s.mix(s.osc('sawtooth', 240, 0, T), s.osc('square', 360, 0, T));
      const am = s.gain(0.5);
      s.chain(s.osc('sine', 40, 0, T), s.gain(0.3), am.gain);
      s.chain(whine, s.bq('bandpass', 1200, 1.8), am, s.gain(0.4), b);
      s.chain(s.osc('sine', 1920, 0, T), s.gain(0.05), b);
      s.chain(s.noise('pink', 0, T), s.bq('bandpass', 2600, 1.1), s.gain(0.22), b);
    },
  },
  drone_buzz: {
    dur: 2, loop: true, level: 0.46, ref: 6,
    build(s, o, T) {
      const b = bus(s, o, 1.7);
      // blade fundamental & harmonics (integer multiples of 0.5 Hz)
      const rot = s.mix(s.osc('sawtooth', 118, 0, T), s.osc('sawtooth', 177, 0, T));
      const am = s.gain(0.55);
      s.chain(s.osc('sine', 32, 0, T), s.gain(0.45), am.gain);
      s.chain(rot, s.bq('bandpass', 880, 1.6), am, b);
      // brushless motor whine
      const wh = s.osc('sine', 1416, 0, T);
      s.lfo(wh.frequency, 0.5, 16, 0, T);
      s.chain(wh, s.gain(0.075), b);
      // turbulent rotor air wash
      const n = s.noise('pink', 0, T);
      const am2 = s.gain(0.32);
      s.chain(s.osc('sine', 32, 0, T), s.gain(0.25), am2.gain);
      s.chain(n, s.bq('bandpass', 2200, 1.2), am2, b);
    },
  },
  tank_engine: {
    dur: 2, loop: true, level: 0.62, ref: 10,
    build(s, o, T) {
      const b = bus(s, o, 2.7, 0, 1.2, 3, 0.45, 0.2);
      // heavy diesel-electric rumble (integer multiples of 0.5 Hz)
      const eng = s.mix(s.osc('sawtooth', 36, 0, T), s.osc('square', 54, 0, T), s.osc('triangle', 72, 0, T));
      const am = s.gain(0.62);
      s.chain(s.osc('sine', 6, 0, T), s.gain(0.34), am.gain);
      s.chain(eng, s.bq('lowpass', 300, 2.0), am, b);
      s.chain(s.noise('brown', 0, T), s.bq('lowpass', 210), s.gain(0.95), b);
      s.chain(s.osc('sine', 880, 0, T), s.gain(0.022), b);
      // rhythmic steel track-link clatter (exact 0.25s grid -> 8 per 2s)
      for (let i = 0; i < 8; i++) {
        const t = i * 0.25 + 0.01;
        metal(s, b, t, 420 * s.j(0.06), 0.07, 0.2, [1, 1.85, 3.0], 0.04, 20);
        nz(s, b, t, { kind: 'debris', type: 'bandpass', f: 1150, a: 0.002, d: 0.06, v: 0.28 });
      }
    },
  },
  low_health: {
    dur: 1.6, loop: true, level: 0.56, cat: 'loop',
    build(s, o, T) {
      const b = bus(s, o, 1.3);
      const lp = s.bq('lowpass', 185, 1.1); lp.connect(b);
      for (let i = 0; i < 2; i++) {
        const t = i * 0.8 + 0.01;
        thump(s, lp, t, 72, 36, 0.16, 1.0, 0.08);
        thump(s, lp, t + 0.2, 62, 32, 0.18, 0.7, 0.08);
      }
      s.chain(s.noise('brown', 0, T), s.bq('lowpass', 120), s.gain(0.12), b);
      s.chain(s.osc('sine', 3750, 0, T), s.gain(0.01), b);
    },
  },
  beacon_loop: {
    dur: 1, loop: true, level: 0.4, ref: 6,
    build(s, o, T) {
      const b = bus(s, o, 0, 0.14, 0.55, 5);
      const lp = s.bq('lowpass', 3800); lp.connect(b);
      beep(s, lp, 0.01, 1760, 0.055, 0.58, 'square');
      beep(s, b, 0.09, 2637, 0.048, 0.24, 'sine');
      const hum = s.mix(s.osc('sine', 220, 0, T), s.chain(s.osc('triangle', 440, 0, T), s.gain(0.28)));
      const tr = s.gain(0.15);
      s.chain(s.osc('sine', 4, 0, T), s.gain(0.08), tr.gain);
      s.chain(hum, tr, b);
      s.chain(s.noise('white', 0, T), s.bq('bandpass', 3000, 3), s.gain(0.025), b);
    },
  },
  drone_weld: {
    dur: 1.5, loop: true, level: 0.46, ref: 5,
    build(s, o, T) {
      const b = bus(s, o, 2.0);
      const n = s.noise('crackle', 0, T, 1.3);
      const g = s.gain(0); g.gain.setValueAtTime(0.5, 0);
      for (let t = 0; t < T; t += s.r(0.025, 0.065)) g.gain.linearRampToValueAtTime(s.r(0.22, 1.35), t);
      s.chain(n, s.bq('highpass', 1800, 0.6), s.gain(2), g, b);
      const sz = s.noise('white', 0, T);
      const g2 = s.gain(0); g2.gain.setValueAtTime(0.1, 0);
      for (let t = 0; t < T; t += s.r(0.035, 0.09)) g2.gain.linearRampToValueAtTime(s.r(0.04, 0.18), t);
      s.chain(sz, s.bq('highpass', 5800, 0.7), g2, b);
      // 100 Hz integer-multiple (150 cycles / 1.5s) welding arc hum
      s.chain(s.osc('square', 100, 0, T), s.bq('lowpass', 380), s.gain(0.024), b);
    },
  },
};


// ================================================================== towers (field-upgradeable deployables)
const TOWER_SFX = {
  turret_fire_minigun: {
    dur: 0.32, cat: 'weapon', level: 0.62, gap: 0.03,
    build(s, o) {
      const w = firearm(s, o, {
        nwDur: 0.004, nw: 0.88, bodyF: 1480, bodyD: 0.036, crackF: 3500, crackD: 0.007,
        thumpF0: 210, thumpF1: 96, thumpD: 0.042, thump: 0.48,
        tailD: 0.14, tail: 0.18, drive: 3.1, verb: 0.12, taps: false,
      });
      tone(s, w, 0, { type: 'square', f: 138, d: 0.03, v: 0.14 });
    },
  },
  turret_fire_cannon: {
    dur: 1.45, cat: 'weapon', level: 0.95,
    build: (s, o) => firearm(s, o, {
      nwDur: 0.011, nw: 1.2, bodyF: 640, bodyD: 0.16, crackF: 2200,
      thumpF0: 112, thumpF1: 32, thumpD: 0.32, thump: 1.5, sub: 0.65,
      tailD: 0.92, tail: 0.6, tailF: 1200, drive: 2.7,
      mech: 0.24, mechF: 1500, boltBackT: 0.03, verb: 0.4, verbT: 1.8,
    }),
  },
  turret_fire_howitzer: {
    dur: 2.4, cat: 'boom', level: 0.92,
    build(s, o) {
      const b = bus(s, o, 2.5, 0.5, 2.2, 2, 0.42, 0.22);
      const w = s.gain(1); wide(s, w, b, 15, 1);
      s.nwave(w, 0, { dur: 0.018, peak: 1.28, negRatio: 0.5, drive: 2.8, gain: 1.1 });
      thump(s, w, 0, 86, 24, 0.62, 1.8, 0.2);
      nz(s, w, 0, { kind: 'blast', type: 'lowpass', f: 2600, f1: 220, a: 0.001, d: 0.36, v: 1.15 });
      nz(s, w, 0.01, { kind: 'brown', type: 'lowpass', f: 300, a: 0.03, hold: 0.2, d: 1.25, v: 1.1 });
      metal(s, w, 0.05, 420, 0.28, 0.26, [1, 1.86, 3.05], 0.03, 28);
    },
  },
  turret_fire_acid: {
    dur: 0.8, cat: 'weapon', level: 0.6, build(s, o) {
      const b = bus(s, o, 1.2, 0.25, 0.8, 4);
      thump(s, b, 0, 260, 90, 0.08, 0.8); nz(s, b, 0, { type: 'bandpass', f: 900, f1: 400, q: 2, a: 0.002, d: 0.12, v: 0.8 });
      tone(s, b, 0.01, { type: 'sine', f: 500, f1: 1400, pd: 0.12, d: 0.12, v: 0.25 });
      nz(s, b, 0.04, { type: 'bandpass', f: 2500, f1: 6000, q: 3, a: 0.02, d: 0.2, v: 0.2, sweep: 0.2 });
    },
  },
  acid_sizzle: { dur: 1.2, cat: 'impact', level: 0.45, build(s, o) { const b = bus(s, o, 0, 0.15, 0.6, 5); crackle(s, b, 0, { type: 'highpass', f: 3500, a: 0.05, hold: 0.4, d: 0.5, v: 2, rate: 1.5 }); nz(s, b, 0, { type: 'bandpass', f: 5000, q: 1.5, a: 0.05, hold: 0.3, d: 0.5, v: 0.35 }); tone(s, b, 0, { type: 'sine', f: 180, f1: 90, pd: 0.4, d: 0.3, v: 0.25 }); } },
  laser_hum: {
    dur: 0.8, cat: 'weapon', level: 0.4, gap: 0.2, build(s, o) {
      const b = bus(s, o, 1.4, 0.2, 0.7, 4, 0.8);
      const x = s.osc('sawtooth', 220, 0, 0.75), y = s.osc('sawtooth', 331, 0, 0.75);
      s.lfo(x.frequency, 18, 7, 0, 0.75);
      s.chain(s.mix(x, s.chain(y, s.gain(0.6))), s.bq('bandpass', 1800, 2), s.env(s.gain(0), 0, [[0.05, 0.5], [0.45, 0.45], [0.2, 0, 'lin']]), b);
      tone(s, b, 0, { type: 'sine', f: 3300, a: 0.04, hold: 0.4, d: 0.2, v: 0.08 });
    },
  },
  cryo_freeze: {
    dur: 1.2, cat: 'impact', level: 0.5, build(s, o) {
      const b = bus(s, o, 0, 0.4, 1.2, 3, 0.9);
      [2637, 3520, 4186, 5274].forEach((f, i) => ring(s, b, i * 0.03, f * s.j(0.02), 0.4, 0.25, [1, 2.4, 3.1]));
      nz(s, b, 0, { type: 'highpass', f: 6000, a: 0.002, d: 0.25, v: 0.5 });
      crackle(s, b, 0.05, { f: 7000, q: 1, a: 0.01, hold: 0.1, d: 0.3, v: 1.2, rate: 2 });
    },
  },
  cryo_hiss: { dur: 0.9, cat: 'weapon', level: 0.4, gap: 0.2, build(s, o) { const b = bus(s, o, 0, 0.15, 0.6, 5, 0.9); nz(s, b, 0, { type: 'highpass', f: 4500, a: 0.05, hold: 0.45, d: 0.25, v: 0.8 }); nz(s, b, 0, { kind: 'pink', type: 'bandpass', f: 2200, q: 0.8, a: 0.06, hold: 0.4, d: 0.25, v: 0.3 }); } },
  flame_roar: {
    dur: 0.8, cat: 'weapon', level: 0.55, gap: 0.15, build(s, o) {
      const b = bus(s, o, 1.6, 0.2, 0.8, 3);
      const w = s.gain(1); wide(s, w, b, 13, 0.8);
      nz(s, w, 0, { kind: 'pink', type: 'lowpass', f: 900, a: 0.05, hold: 0.4, d: 0.3, v: 1.3 });
      nz(s, w, 0, { kind: 'brown', type: 'lowpass', f: 220, a: 0.05, hold: 0.4, d: 0.3, v: 1 });
      crackle(s, w, 0.02, { f: 2500, a: 0.05, hold: 0.35, d: 0.3, v: 1.6 });
    },
  },
  missile_launch: {
    dur: 1.3, cat: 'weapon', level: 0.65, build(s, o) {
      const b = bus(s, o, 1.6, 0.35, 1.2, 3);
      const w = s.gain(1); wide(s, w, b, 11, 0.9);
      thump(s, w, 0, 180, 60, 0.1, 0.8);
      nz(s, w, 0, { type: 'bandpass', f: 800, f1: 3500, q: 1.2, a: 0.01, hold: 0.15, d: 0.6, v: 1.1, sweep: 0.5 });
      nz(s, w, 0.02, { kind: 'pink', type: 'lowpass', f: 1500, a: 0.02, hold: 0.2, d: 0.6, v: 0.6 });
    },
  },
  stasis_hum: { dur: 1.0, cat: 'strat', level: 0.3, gap: 0.3, build(s, o) { const b = bus(s, o, 0, 0.4, 1.2, 3, 0.8); const x = s.osc('sine', 330, 0, 0.95), y = s.osc('sine', 333.5, 0, 0.95); s.chain(s.mix(x, y), s.env(s.gain(0), 0, [[0.2, 0.5], [0.4, 0.4], [0.3, 0, 'lin']]), b); beep(s, b, 0.05, 1320, 0.5, 0.08); } },
  gravity_hum: {
    dur: 1.4, cat: 'strat', level: 0.45, gap: 0.4, build(s, o) {
      const b = bus(s, o, 1.8, 0.35, 1.4, 2.5);
      const x = s.sweep('sawtooth', 70, 45, 0, 1.3, 1.35); s.lfo(x.frequency, 6, 4, 0, 1.35);
      s.chain(x, s.bq('lowpass', 400, 3), s.env(s.gain(0), 0, [[0.2, 0.9], [0.7, 0.7], [0.4, 0, 'lin']]), b);
      nz(s, b, 0, { type: 'bandpass', f: 500, f1: 150, q: 4, a: 0.2, hold: 0.4, d: 0.5, v: 0.4, sweep: 1 });
    },
  },
  grinder_whirr: { dur: 0.7, cat: 'weapon', level: 0.45, gap: 0.12, build(s, o) { const b = bus(s, o, 2.5, 0.15, 0.6, 4); servo(s, b, 0, 380, 460, 0.6, 0.6); nz(s, b, 0, { kind: 'grit', type: 'bandpass', f: 2600, q: 1, a: 0.01, hold: 0.3, d: 0.25, v: 1.2 }); ring(s, b, 0.05, 1900 * s.j(0.1), 0.08, 0.3); ring(s, b, 0.27, 2300 * s.j(0.1), 0.08, 0.25); } },
  repair_zap: { dur: 0.6, cat: 'strat', level: 0.35, gap: 0.08, build(s, o) { const b = bus(s, o, 0, 0.25, 0.6, 5, 0.8); tone(s, b, 0, { type: 'triangle', f: 880, f1: 1760, pd: 0.15, d: 0.2, v: 0.5 }); crackle(s, b, 0, { f: 5000, a: 0.005, hold: 0.08, d: 0.12, v: 0.8 }); beep(s, b, 0.12, 2637, 0.15, 0.2); } },
  radar_ping: { dur: 1.4, cat: 'strat', level: 0.35, build(s, o) { const b = bus(s, o, 0, 0.55, 1.6, 2.5, 0.8); beep(s, b, 0, 1568, 0.6, 0.6); beep(s, b, 0, 3136, 0.25, 0.12); beep(s, b, 0.35, 1568, 0.3, 0.15); } },
  decoy_taunt: {
    dur: 1.0, cat: 'strat', level: 0.45, build(s, o) {
      const b = bus(s, o, 1.6, 0.25, 0.8, 4);
      [0, 0.18, 0.36].forEach((t) => { const x = s.sweep('square', 600, 1200, t, 0.14, 0.16); s.chain(x, s.bq('bandpass', 1500, 1.5), s.perc(t, 0.002, 0.15, 0.4), b); });
      tone(s, b, 0.5, { type: 'sawtooth', f: 300, f1: 180, pd: 0.3, d: 0.25, v: 0.3 });
    },
  },
  coin_tick: { dur: 0.35, cat: 'ui', level: 0.22, gap: 0.05, build(s, o) { const b = bus(s, o, 0, 0.15, 0.4, 6); ring(s, b, 0, 2637, 0.12, 0.5, [1, 2.0, 2.99], 0.001); ring(s, b, 0.05, 3951, 0.15, 0.4, [1, 2.0, 2.99], 0.001); } },
  mine_launch: { dur: 0.5, cat: 'strat', level: 0.45, build(s, o) { const b = bus(s, o, 1.2, 0.15, 0.5, 5); thump(s, b, 0, 240, 100, 0.06, 0.8); nz(s, b, 0, { type: 'bandpass', f: 1200, f1: 400, q: 1.5, a: 0.002, d: 0.08, v: 0.6 }); nz(s, b, 0.02, { type: 'bandpass', f: 2000, f1: 900, q: 3, a: 0.02, d: 0.2, v: 0.2, sweep: 0.25 }); } },
  drone_zap: { dur: 0.35, cat: 'weapon', level: 0.35, gap: 0.04, build(s, o) { const b = bus(s, o, 1.8, 0.1, 0.4, 5); const x = s.sweep('sawtooth', 2600, 700, 0, 0.07, 0.1); s.chain(ringmod(s, x, 890, 0, 0.1, 'square'), s.perc(0, 0.001, 0.7, 0.07), b); nz(s, b, 0, { type: 'highpass', f: 5000, a: 0.0005, d: 0.02, v: 0.4 }); } },
  gunship_cannon: {
    dur: 1.85, cat: 'boom', level: 0.86,
    build: (s, o) => firearm(s, o, {
      nwDur: 0.014, nw: 1.26, bodyF: 490, bodyD: 0.18, crackF: 1800,
      thumpF0: 92, thumpF1: 26, thumpD: 0.36, thump: 1.6, sub: 0.78,
      tailD: 1.2, tail: 0.7, tailF: 900, drive: 2.9, asym: 0.24, verb: 0.55, verbT: 2.2, verbD: 2,
    }),
  },
  vehicle_ram: {
    dur: 0.8, cat: 'impact', level: 0.72,
    build(s, o) {
      const b = bus(s, o, 2.3, 0.2, 0.72, 4);
      s.nwave(b, 0, { dur: 0.012, peak: 1.0, negRatio: 0.42, drive: 2.2, gain: 0.65 });
      thump(s, b, 0, 140, 42, 0.2, 1.35);
      metal(s, b, 0, s.r(280, 420), 0.28, 0.72, [1, 1.84, 2.8, 4.3], 0.035, 24);
      nz(s, b, 0, { kind: 'debris', type: 'bandpass', f: 1600, a: 0.001, d: 0.2, v: 1.45 });
    },
  },
  vehicle_engine: {
    dur: 1.2, cat: 'strat', level: 0.45, gap: 0.3, build(s, o) {
      const b = bus(s, o, 3, 0.1, 0.6, 4);
      const x = s.osc('sawtooth', 52, 0, 1.15), y = s.osc('square', 78, 0, 1.15); s.lfo(x.frequency, 22, 5, 0, 1.15);
      s.chain(s.mix(x, s.chain(y, s.gain(0.5))), s.bq('lowpass', 520, 2), s.env(s.gain(0), 0, [[0.1, 0.9], [0.75, 0.85], [0.25, 0, 'lin']]), b);
      nz(s, b, 0, { kind: 'brown', type: 'lowpass', f: 250, a: 0.1, hold: 0.7, d: 0.3, v: 0.5 });
    },
  },
  tower_upgrade: {
    dur: 1.8, cat: 'stinger', level: 0.6, build(s, o) {
      const b = bus(s, o, 1, 0.45, 1.4, 2.6, 0.8);
      servo(s, b, 0, 240, 720, 0.5, 0.35); thump(s, b, 0.45, 220, 80, 0.12, 0.9); ring(s, b, 0.45, 1400, 0.12, 0.35);
      [784, 1047, 1319, 1568, 2093].forEach((f, i) => { beep(s, b, 0.55 + i * 0.06, f, 0.35 - i * 0.03, 0.4, 'triangle'); beep(s, b, 0.55 + i * 0.06, f * 2, 0.1, 0.1); });
      nz(s, b, 0.5, { type: 'bandpass', f: 2000, f1: 9000, q: 2, a: 0.3, d: 0.4, v: 0.2, sweep: 0.5 });
    },
  },
  tower_sell: { dur: 1.0, cat: 'ui', level: 0.45, build(s, o) { const b = bus(s, o, 1, 0.25, 0.8, 4); servo(s, b, 0, 600, 200, 0.4, 0.3); thump(s, b, 0.35, 160, 60, 0.12, 0.8); ring(s, b, 0.45, 2093, 0.25, 0.4, [1, 2.0, 3.0], 0.001); ring(s, b, 0.53, 2637, 0.3, 0.4, [1, 2.0, 3.0], 0.001); } },
};

// ================================================================== assemble
function assemble(group, cat) {
  const out = {};
  for (const [name, r] of Object.entries(group)) {
    const c = CATS[r.cat || (r.loop ? 'loop' : cat)];
    out[name] = { ...c, ...r, name, cat: r.cat || (r.loop ? 'loop' : cat) };
  }
  return out;
}

export const SOUNDS = {
  ...assemble(WEAPONS, 'weapon'), ...assemble(GUNMECH, 'gunmech'), ...assemble(IMPACTS, 'impact'),
  ...assemble(ROBOTS, 'robot'), ...assemble(PLAYER, 'player'), ...assemble(STRATS, 'strat'),
  ...assemble(GAME, 'ui'), ...assemble(LOOPS, 'loop'), ...assemble(TOWER_SFX, 'strat'),
};

// Render priority (UI + weapons first so the first click / shot is ready)
const ORDER = ['ui', 'weapon', 'gunmech', 'impact', 'step', 'robot', 'player', 'boom', 'strat', 'loop', 'stinger'];
export const RENDER_ORDER = Object.keys(SOUNDS).sort((a, b) => ORDER.indexOf(SOUNDS[a].cat) - ORDER.indexOf(SOUNDS[b].cat));
