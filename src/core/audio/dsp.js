// Procedural synthesis toolkit shared by the SFX recipes (sfx.js) and the music
// sequencer (music.js). Works on any BaseAudioContext (realtime or offline).
//
//   const s = new Synth(ctx, outNode, seed);
//   s.chain(s.noise('white', 0, 0.2), s.bq('bandpass', 2000, 2), s.env(s.gain(0), 0, [[0.001, 1], [0.08, 0, 'exp']]), s.out);
//
// Everything here is context-independent where possible (noise buffers, IRs and
// shaper curves are cached and reused across contexts with the same sample rate).

export const SR = 44100;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

function makeBuffer(channels, length, sampleRate) {
  if (typeof AudioBuffer === 'function') {
    try { return new AudioBuffer({ numberOfChannels: channels, length, sampleRate }); } catch { /* old Safari */ }
  }
  return null;
}

// ------------------------------------------------------------------ noise
const NOISE = new Map(); // sampleRate -> {white, pink, brown, crackle, grit, blast, debris}
export function noiseBuffers(ctx) {
  const sr = ctx.sampleRate;
  let n = NOISE.get(sr);
  if (n) return n;
  const len = Math.floor(sr * 3);
  const mk = (fill) => {
    const b = makeBuffer(1, len, sr) || ctx.createBuffer(1, len, sr);
    fill(b.getChannelData(0));
    return b;
  };
  const r = mulberry32(1234567);
  n = {
    white: mk((d) => { for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1; }),
    pink: mk((d) => {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < d.length; i++) {
        const w = r() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      }
    }),
    brown: mk((d) => {
      let last = 0;
      for (let i = 0; i < d.length; i++) { last = (last + 0.02 * (r() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    }),
    // sparse random impulses of random polarity/size: electric crackle, fire pops, debris
    crackle: mk((d) => {
      for (let i = 0; i < d.length; i++) {
        const x = r();
        d[i] = x < 0.004 ? (r() * 2 - 1) * (0.4 + r() * 0.6) : 0;
        if (x < 0.0006) { const l = 20 + (r() * 120) | 0; const a = r() * 2 - 1; for (let k = 0; k < l && i + k < d.length; k++) d[i + k] += a * (1 - k / l) * (r() * 2 - 1); }
      }
    }),
    // gritty bursts (gravel / crunch): noise gated by random grains
    grit: mk((d) => {
      let g = 0;
      for (let i = 0; i < d.length; i++) {
        if (r() < 0.002) g = 0.3 + r() * 0.7;
        g *= 0.997;
        d[i] = (r() * 2 - 1) * g;
      }
    }),
    // high-energy asymmetric micro-transient burst noise for gunpowder cracks & shockfronts
    blast: mk((d) => {
      let lp = 0;
      for (let i = 0; i < d.length; i++) {
        let w = r() * 2 - 1;
        // asymmetric pressure bias: positive spikes harder than negative rarefaction
        w = w > 0 ? Math.pow(w, 0.78) * 1.18 : -Math.pow(-w, 1.15) * 0.85;
        // dense impulsive shock spikes layered over broadband turbulence
        const x = r();
        if (x < 0.032) {
          const sp = (r() < 0.62 ? 1 : -0.75) * (0.65 + r() * 0.95);
          w += sp;
        }
        lp += (w - lp) * 0.68;
        const v = w * 0.68 + lp * 0.32;
        d[i] = Math.max(-1, Math.min(1, v * 0.75));
      }
    }),
    // clustered granular gravel/shrapnel bursts for impacts, boots & falling debris
    debris: mk((d) => {
      let env = 0;
      let y1 = 0, y2 = 0;
      let cluster = 0;
      let grainRate = 0.0025;
      for (let i = 0; i < d.length; i++) {
        if (cluster <= 0 && r() < 0.00018) {
          cluster = (sr * (0.04 + r() * 0.14)) | 0;
          grainRate = 0.004 + r() * 0.01;
        }
        const rate = cluster > 0 ? grainRate : 0.0009;
        if (cluster > 0) cluster--;
        if (r() < rate) env = Math.max(env, 0.35 + r() * 0.65);
        env *= r() < 0.15 ? 0.992 : 0.9965;
        const w = r() * 2 - 1;
        // mild band-tilt so grains knock like stone/dirt rather than static
        y1 = y1 * 0.72 + w * 0.28;
        y2 = y2 * 0.9 + y1 * 0.1;
        d[i] = Math.max(-1, Math.min(1, (w * 0.45 + (y1 - y2) * 1.9) * env));
      }
    }),
  };
  NOISE.set(sr, n);
  return n;
}

// ------------------------------------------------------------------ reverb IR
const IRS = new Map();
// Stereo impulse response: early reflections + exponentially decaying noise whose
// brightness falls over time (HF damping). time = length s, decay = how fast (higher = shorter).
export function reverbIR(ctx, time = 1.5, decay = 3, bright = 0.6, seed = 7) {
  const sr = ctx.sampleRate;
  const key = `${sr}|${time}|${decay}|${bright}|${seed}`;
  let b = IRS.get(key);
  if (b) return b;
  const len = Math.max(1, Math.floor(sr * time));
  b = makeBuffer(2, len, sr) || ctx.createBuffer(2, len, sr);
  const r = mulberry32(seed);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let y = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.exp(-t * decay) * (t < 0.004 ? t / 0.004 : 1);
      const k = 0.05 + bright * 0.9 * Math.exp(-t * 3.5); // one-pole coefficient: closes over time
      y += ((r() * 2 - 1) - y) * k;
      d[i] = y * env * (1.2 - k * 0.5);
    }
    // early reflections
    for (let e = 0; e < 7; e++) {
      const at = Math.floor(sr * (0.006 + r() * 0.05));
      if (at < len) d[at] += (r() < 0.5 ? -1 : 1) * (0.5 - e * 0.05);
    }
  }
  // normalise energy so wet level is predictable
  let sum = 0;
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) sum += d[i] * d[i]; }
  const g = 1 / Math.sqrt(sum / 2 + 1e-9) * 0.6;
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) d[i] *= g; }
  IRS.set(key, b);
  return b;
}

// Per-map acoustic environment profiles for live world convolution reverb.
// Each map models distinct early-reflection geometry and HF air/surface absorption.
export const ENV_REVERB_PRESETS = {
  rust_canyon: {
    time: 2.3, decay: 2.1, bright: 0.42, seed: 11, hp: 165, lp: 6500, gain: 0.92,
    taps: [
      [38, 0.55, 0.35], [61, 0.48, -0.45], [89, 0.42, 0.52],
      [124, 0.34, -0.38], [156, 0.28, 0.62], [175, 0.22, -0.58],
    ],
  },
  frost_relay: {
    time: 1.9, decay: 2.6, bright: 0.35, seed: 23, hp: 185, lp: 4600, gain: 0.78,
    earlyLp: 0.28,
    taps: [
      [24, 0.16, 0.22], [110, 0.44, -0.55], [142, 0.36, 0.48], [185, 0.28, -0.42],
    ],
  },
  neon_district: {
    time: 1.85, decay: 2.4, bright: 0.65, seed: 37, hp: 200, lp: 10500, gain: 0.95,
    taps: [
      [14, 0.52, -0.55], [23, 0.46, 0.62], [35, 0.42, -0.48], [49, 0.36, 0.54],
      [66, 0.3, -0.6], [85, 0.24, 0.45],
    ],
  },
  ironworks: {
    time: 2.75, decay: 1.7, bright: 0.68, seed: 53, hp: 145, lp: 12000, gain: 1.05,
    taps: [
      [12, 0.58, 0.65], [19, 0.52, -0.7], [28, 0.46, 0.4], [39, 0.42, -0.52],
      [51, 0.36, 0.58], [63, 0.32, -0.45], [70, 0.28, 0.35],
    ],
  },
  verdant_dam: {
    time: 2.1, decay: 2.3, bright: 0.48, seed: 71, hp: 175, lp: 7200, gain: 0.88,
    taps: [
      [32, 0.56, 0.25], [54, 0.44, -0.35], [79, 0.36, 0.5],
      [108, 0.3, -0.48], [130, 0.24, 0.38],
    ],
  },
};

export function envReverbIR(ctx, mapId = 'rust_canyon') {
  const sr = ctx.sampleRate;
  const id = ENV_REVERB_PRESETS[mapId] ? mapId : 'rust_canyon';
  const key = `env|${sr}|${id}`;
  let b = IRS.get(key);
  if (b) return b;
  const p = ENV_REVERB_PRESETS[id];
  const len = Math.max(1, Math.floor(sr * p.time));
  b = makeBuffer(2, len, sr) || ctx.createBuffer(2, len, sr);
  const r = mulberry32(p.seed * 997 + 31);
  const earlyCoef = p.earlyLp ?? 0.62;
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let y = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.exp(-t * p.decay) * (t < 0.005 ? t / 0.005 : 1);
      const k = 0.04 + p.bright * 0.9 * Math.exp(-t * (p.decay * 1.15));
      y += ((r() * 2 - 1) - y) * k;
      d[i] = y * env * (1.2 - k * 0.45);
    }
    // stereo-decorrelated geometric slapbacks (filtered bursts rather than harsh single impulses)
    for (const [ms, gain, pan] of p.taps) {
      const chGain = ch === 0 ? Math.max(0.25, 0.72 - pan * 0.45) : Math.max(0.25, 0.72 + pan * 0.45);
      const jitterMs = (ch === 0 ? -1 : 1) * (1.5 + r() * 4.2);
      const base = Math.floor(sr * Math.max(0.004, (ms + jitterMs) / 1000));
      const burst = Math.floor(sr * (id === 'ironworks' ? 0.008 : 0.012));
      let ty = 0;
      for (let k = 0; k < burst && base + k < len; k++) {
        const w = r() * 2 - 1;
        ty += (w - ty) * earlyCoef;
        const win = Math.sin((Math.PI * k) / burst);
        d[base + k] += ty * win * gain * chGain * 0.55;
      }
    }
    // ironworks gets subtle metallic diffuse flutter
    if (id === 'ironworks') {
      for (let m = 0; m < 10; m++) {
        const at = Math.floor(sr * (0.018 + r() * 0.14));
        const l = Math.floor(sr * 0.006);
        const sg = r() < 0.5 ? -1 : 1;
        for (let k = 0; k < l && at + k < len; k++) {
          d[at + k] += sg * Math.sin(k * 0.35 + m) * (1 - k / l) * 0.16;
        }
      }
    }
  }
  let sum = 0;
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) sum += d[i] * d[i]; }
  const g = (1 / Math.sqrt(sum / 2 + 1e-9)) * 0.6;
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) d[i] *= g; }
  IRS.set(key, b);
  return b;
}

// ------------------------------------------------------------------ shaper curves
const CURVES = new Map();
export function driveCurve(amount = 2, asym = 0) {
  const key = `${amount}|${asym}`;
  let c = CURVES.get(key);
  if (c) return c;
  c = new Float32Array(2048);
  const norm = Math.tanh(amount);
  for (let i = 0; i < c.length; i++) {
    const x = (i / (c.length - 1)) * 2 - 1;
    c[i] = (Math.tanh(amount * (x + asym)) - Math.tanh(amount * asym)) / norm;
  }
  CURVES.set(key, c);
  return c;
}
// Warm asymmetric saturation curve: blends odd + even harmonics for firearm/blast punch
export function softSatCurve(drive = 2, asym = 0.15) {
  const key = `softsat|${drive}|${asym}`;
  let c = CURVES.get(key);
  if (c) return c;
  c = new Float32Array(2048);
  const posNorm = Math.tanh(drive * (1 + asym)) || 1;
  const negNorm = Math.tanh(drive * (1 - asym * 0.6)) || 1;
  const bias = Math.tanh(drive * asym * 0.18);
  for (let i = 0; i < c.length; i++) {
    const x = (i / (c.length - 1)) * 2 - 1;
    const s = x >= 0
      ? Math.tanh(drive * (x + asym * x * x)) / posNorm
      : Math.tanh(drive * (x + asym * 0.18 * x * x)) / negNorm;
    const y = s * 0.92 + Math.atan(x * drive * 0.65) / (Math.PI * 0.5) * 0.08 - bias * 0.05;
    c[i] = Math.max(-1, Math.min(1, y));
  }
  CURVES.set(key, c);
  return c;
}

// bit-crush-ish stepped curve (robotic grit)
export function crushCurve(steps = 12) {
  const key = `crush|${steps}`;
  let c = CURVES.get(key);
  if (c) return c;
  c = new Float32Array(1024);
  for (let i = 0; i < c.length; i++) { const x = (i / (c.length - 1)) * 2 - 1; c[i] = Math.round(x * steps) / steps; }
  CURVES.set(key, c);
  return c;
}

// Cached Friedlander blast shockwave buffers (N-wave: sub-ms positive overpressure spike
// followed by smooth exponential negative rarefaction trough).
const NWAVES = new Map();
function getNWaveBuffer(ctx, dur = 0.008, peak = 1, negRatio = 0.42) {
  const sr = ctx.sampleRate;
  const qDur = Math.max(0.002, Math.min(0.08, Math.round(dur * 2000) / 2000));
  const qPeak = Math.round(peak * 100) / 100;
  const qNeg = Math.round(negRatio * 100) / 100;
  const key = `${sr}|${qDur}|${qPeak}|${qNeg}`;
  let b = NWAVES.get(key);
  if (b) return b;
  const totalDur = qDur * 2.4;
  const len = Math.max(16, Math.ceil(totalDur * sr));
  b = makeBuffer(1, len, sr) || ctx.createBuffer(1, len, sr);
  const d = b.getChannelData(0);
  const riseEnd = Math.max(2, Math.floor(sr * Math.min(0.0005, qDur * 0.08)));
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    let v;
    if (i < riseEnd) {
      v = (i / riseEnd) * qPeak;
    } else {
      const u = (t - riseEnd / sr) / qDur;
      // Modified Friedlander waveform: (1 - u) * exp(-k*u), slightly weighted by negRatio
      const raw = (1 - u) * Math.exp(-1.55 * u);
      v = raw >= 0 ? raw * qPeak : raw * qPeak * (qNeg / 0.28);
    }
    if (i > len - 12) v *= (len - 1 - i) / 12;
    d[i] = Math.max(-1, Math.min(1, v));
  }
  NWAVES.set(key, b);
  return b;
}

// ------------------------------------------------------------------ Synth
export class Synth {
  constructor(ctx, out, seed = 1) {
    this.c = ctx;
    this.out = out;
    this.rand = mulberry32(seed * 7919 + 13);
    this.N = noiseBuffers(ctx);
  }
  r(a = 0, b = 1) { return a + (b - a) * this.rand(); }
  // ±spread random factor around 1
  j(spread = 0.05) { return 1 + (this.rand() * 2 - 1) * spread; }

  chain(...nodes) {
    for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
    return nodes[nodes.length - 1];
  }
  gain(v = 1) { const g = this.c.createGain(); g.gain.value = v; return g; }
  bq(type, freq, Q = 0.707, gainDb = 0) {
    const f = this.c.createBiquadFilter();
    f.type = type;
    f.frequency.value = Math.min(this.c.sampleRate * 0.42, Math.max(20, freq));
    f.Q.value = Q;
    f.gain.value = gainDb;
    return f;
  }
  osc(type, freq, t0, t1, detune = 0) {
    const o = this.c.createOscillator();
    o.type = type; o.frequency.setValueAtTime(Math.min(this.c.sampleRate * 0.42, Math.max(1, freq)), t0); if (detune) o.detune.value = detune;
    o.start(t0); o.stop(t1);
    return o;
  }
  // oscillator whose frequency sweeps exponentially f0 -> f1 over dur
  sweep(type, f0, f1, t0, dur, tEnd = t0 + dur) {
    const o = this.osc(type, f0, t0, tEnd + 0.01);
    o.frequency.exponentialRampToValueAtTime(Math.min(this.c.sampleRate * 0.42, Math.max(1, f1)), t0 + dur);
    return o;
  }
  noise(kind = 'white', t0 = 0, t1 = 1, rate = 1) {
    const b = this.c.createBufferSource();
    b.buffer = this.N[kind] || this.N.white; b.loop = true; b.playbackRate.value = rate;
    b.start(t0, this.rand() * 2.5); b.stop(t1);
    return b;
  }
  shaper(amount = 2, asym = 0) {
    const w = this.c.createWaveShaper(); w.curve = asym ? softSatCurve(amount, asym) : driveCurve(amount, 0); w.oversample = '2x';
    return w;
  }
  softSat(drive = 2, asym = 0.15, oversample = 'none') {
    const w = this.c.createWaveShaper(); w.curve = softSatCurve(drive, asym); w.oversample = oversample;
    return w;
  }
  // Friedlander blast shockwave (true N-wave overpressure snap + rarefaction trough)
  nwave(dest, t = 0, { dur = 0.008, peak = 1, negRatio = 0.42, drive = 2.2, gain = 1 } = {}) {
    const src = this.c.createBufferSource();
    src.buffer = getNWaveBuffer(this.c, dur, peak, negRatio);
    src.start(t);
    let node = src;
    if (drive > 0.1) {
      const sh = this.softSat(drive, 0.18);
      node.connect(sh);
      node = sh;
    }
    if (gain !== 1) {
      const g = this.gain(gain);
      node.connect(g);
      node = g;
    }
    node.connect(dest);
    return node;
  }
  // Modal physical resonance: broadband impulse exciting parallel high-Q bandpass filters.
  // Models struck steel, bolt carriers, brass casings, armor plates and latches.
  modal(dest, t = 0, { freqs = [1800, 3400, 5600], decays = [], gains = [], excDur = 0.004, excKind = 'white', q = 22, spread = 0.025, gain = 1 } = {}) {
    const maxF = this.c.sampleRate * 0.42;
    const sum = this.gain(gain);
    sum.connect(dest);
    const exc = this.noise(excKind, t, t + excDur + 0.004);
    const eg = this.gain(0);
    eg.gain.setValueAtTime(0, t);
    eg.gain.linearRampToValueAtTime(1, t + Math.min(0.0005, excDur * 0.2));
    eg.gain.setTargetAtTime(0, t + excDur * 0.25, Math.max(0.0004, excDur * 0.35));
    exc.connect(eg);
    for (let i = 0; i < freqs.length; i++) {
      const f = Math.min(maxF, Math.max(60, freqs[i] * this.j(spread)));
      if (f >= maxF) continue;
      const d = decays[i] ?? (0.045 / (1 + i * 0.45));
      const gv = gains[i] ?? (1 / (1 + i * 0.5));
      // Derive resonator Q from desired decay time so filters ring naturally
      const qFromD = Math.PI * f * d * 0.65;
      const effQ = Math.max(4, Math.min(85, q ? Math.min(q * (1.2 + i * 0.15), Math.max(q * 0.6, qFromD)) : qFromD));
      const bp = this.bq('bandpass', f, effQ);
      const mg = this.gain(gv * Math.min(4.5, Math.sqrt(effQ / 3)));
      eg.connect(bp);
      bp.connect(mg);
      mg.connect(sum);
    }
    return sum;
  }
  // 3-tap feed-forward damped comb modeling hollow barrels, bores and launcher tubes.
  // Avoids Web Audio's 128-sample (2.9 ms) feedback cycle floor so sub-2.9 ms calibers
  // resonate at their true physical pitch while keeping full SIMD offline render speed.
  barrelComb(input, dest, { delayMs = 2.2, feedback = 0.48, dampHz = 3600, wet = 0.45 } = {}) {
    const dt = Math.max(0.0004, Math.min(0.025, delayMs / 1000));
    const fbAmt = Math.max(0, Math.min(0.72, feedback));
    const lp = this.bq('lowpass', dampHz, 0.707);
    const out = this.gain(1);
    input.connect(lp);
    for (let i = 0; i < 3; i++) {
      const dl = this.delay(dt * (i + 1), 0.1);
      const g = this.gain(wet * Math.pow(fbAmt, i));
      lp.connect(dl);
      dl.connect(g);
      g.connect(out);
    }
    out.connect(dest);
    return out;
  }
  // Lightweight stereo early-reflection slapback network (taps: [delayMs, gain, lpHz, pan]).
  slapback(input, dest, taps = [[42, 0.24, 3400, -0.5], [78, 0.16, 2200, 0.6], [126, 0.1, 1500, -0.3]]) {
    const out = this.gain(1);
    out.connect(dest);
    for (const [ms, gain, lpHz, panVal] of taps) {
      const dl = this.delay(Math.max(0.002, Math.min(0.45, ms / 1000)), 0.5);
      const lp = this.bq('lowpass', lpHz || 3000, 0.707);
      const g = this.gain(gain);
      const p = this.pan(panVal || 0);
      this.chain(input, dl, lp, g, p, out);
    }
    return out;
  }
  crush(steps = 12) { const w = this.c.createWaveShaper(); w.curve = crushCurve(steps); return w; }
  pan(x = 0) {
    if (!this.c.createStereoPanner) return this.gain(1);
    const p = this.c.createStereoPanner(); p.pan.value = x; return p;
  }
  delay(time, maxT = 2) { const d = this.c.createDelay(maxT); d.delayTime.value = time; return d; }
  conv(time = 1.2, decay = 3, bright = 0.6, seed = 7) {
    const cv = this.c.createConvolver(); cv.normalize = false; cv.buffer = reverbIR(this.c, time, decay, bright, seed);
    return cv;
  }

  // Envelope on an AudioParam (or GainNode -> its gain). pts = [[dt, value, mode]], times
  // relative to t0 and cumulative; mode 'lin' (default) | 'exp' | 'set' | number (setTarget tau).
  env(target, t0, pts, startVal = 0) {
    const p = target.gain || target;
    p.setValueAtTime(startVal, t0);
    let t = t0, v = startVal;
    for (const [dt, val, mode] of pts) {
      const tn = t + dt;
      if (mode === 'exp') p.exponentialRampToValueAtTime(Math.max(1e-4, val), tn);
      else if (mode === 'set') p.setValueAtTime(val, tn);
      else if (typeof mode === 'number') p.setTargetAtTime(val, t, mode);
      else p.linearRampToValueAtTime(val, tn);
      t = tn; v = val;
    }
    void v;
    return target;
  }
  // percussive gain envelope: fast attack, exponential decay (tau = decay/5 => ~-43dB at 'decay')
  perc(t0, attack, peak, decay) {
    const g = this.gain(0);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + attack);
    g.gain.setTargetAtTime(0, t0 + attack, Math.max(1e-4, decay / 5));
    return g;
  }
  // attack / hold / release swell
  ahr(t0, a, h, r, peak = 1) {
    const g = this.gain(0);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + a);
    g.gain.setValueAtTime(peak, t0 + a + h);
    g.gain.linearRampToValueAtTime(0, t0 + a + h + r);
    return g;
  }
  // LFO -> param (adds to its value)
  lfo(param, rate, depth, t0, t1, type = 'sine') {
    const o = this.osc(type, rate, t0, t1);
    const g = this.gain(depth);
    o.connect(g); g.connect(param);
    return o;
  }
  // Sum node with a fan-in convenience
  mix(...nodes) { const g = this.gain(1); for (const n of nodes) n.connect(g); return g; }
  // send `node` to a short baked reverb and to `dest`
  // Offline renders (render.js) set `verbSend`: the send goes to a dedicated channel and a
  // fast algorithmic reverb is applied in post (ConvolverNodes dominate offline render time).
  verb(node, dest, wet = 0.3, time = 1.2, decay = 3, bright = 0.6) {
    if (this.verbSend) {
      if (!this.verbParams) this.verbParams = { time, decay, bright };
      const g = this.gain(wet);
      node.connect(g); g.connect(this.verbSend);
      return g;
    }
    const cv = this.conv(time, decay, bright, (this.rand() * 9) | 0);
    const g = this.gain(wet);
    node.connect(cv); cv.connect(g); g.connect(dest);
    return g;
  }
}

// Algorithmic reverb lives in post.js (shared with the post-processing worker).
export { addReverb } from './post.js';
