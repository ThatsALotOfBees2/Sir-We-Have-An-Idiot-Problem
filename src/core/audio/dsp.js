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
const NOISE = new Map(); // sampleRate -> {white, pink, brown, crackle, grit}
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
    f.type = type; f.frequency.value = freq; f.Q.value = Q; f.gain.value = gainDb;
    return f;
  }
  osc(type, freq, t0, t1, detune = 0) {
    const o = this.c.createOscillator();
    o.type = type; o.frequency.setValueAtTime(Math.min(freq, this.c.sampleRate * 0.45), t0); if (detune) o.detune.value = detune;
    o.start(t0); o.stop(t1);
    return o;
  }
  // oscillator whose frequency sweeps exponentially f0 -> f1 over dur
  sweep(type, f0, f1, t0, dur, tEnd = t0 + dur) {
    const o = this.osc(type, f0, t0, tEnd + 0.01);
    o.frequency.exponentialRampToValueAtTime(Math.min(this.c.sampleRate * 0.45, Math.max(1, f1)), t0 + dur);
    return o;
  }
  noise(kind = 'white', t0 = 0, t1 = 1, rate = 1) {
    const b = this.c.createBufferSource();
    b.buffer = this.N[kind]; b.loop = true; b.playbackRate.value = rate;
    b.start(t0, this.rand() * 2.5); b.stop(t1);
    return b;
  }
  shaper(amount = 2, asym = 0) {
    const w = this.c.createWaveShaper(); w.curve = driveCurve(amount, asym); w.oversample = '2x';
    return w;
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
