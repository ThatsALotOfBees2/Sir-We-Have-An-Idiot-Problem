// SFX recipe library: one dedicated synthesis recipe per sound name in ARCHITECTURE.md.
// Every recipe is rendered offline (render.js) into a few AudioBuffer variants which the
// engine (core/audio.js) plays back with pitch jitter, 3D panning and voice limiting.
//
// Recipe fields:
//   build(s, out, T)  synthesis graph in a Synth `s` (dsp.js) starting at t=0; T = render length
//   dur        render length in seconds (loops: loop length)
//   level      peak the rendered buffer is normalised to (relative loudness between sounds)
//   variants   number of differently-seeded renders (random choice on play)
//   loop       true -> seamless loop buffer (crossfaded)
//   cat        category -> defaults below (gap, max voices, ref distance, priority, reverb send)


export const CATS = {
  weapon: { level: 0.95, variants: 3, gap: 0.018, max: 8, ref: 7, pri: 3, verb: 0.16, jitter: 0.035 },
  gunmech: { level: 0.45, variants: 2, gap: 0.03, max: 3, ref: 3, pri: 2, verb: 0.05, jitter: 0.04 },
  impact: { level: 0.6, variants: 4, gap: 0.025, max: 6, ref: 4, pri: 2, verb: 0.12, jitter: 0.06 },
  boom: { level: 1.0, variants: 3, gap: 0.05, max: 5, ref: 14, pri: 4, verb: 0.35, jitter: 0.06, duck: 1 },
  robot: { level: 0.7, variants: 3, gap: 0.035, max: 6, ref: 6, pri: 2, verb: 0.18, jitter: 0.06 },
  step: { level: 0.4, variants: 4, gap: 0.045, max: 5, ref: 3.5, pri: 1, verb: 0.06, jitter: 0.08 },
  player: { level: 0.6, variants: 3, gap: 0.05, max: 3, ref: 3, pri: 3, verb: 0.05, jitter: 0.04 },
  strat: { level: 0.6, variants: 2, gap: 0.04, max: 4, ref: 8, pri: 3, verb: 0.2, jitter: 0.02 },
  ui: { level: 0.42, variants: 1, gap: 0.025, max: 3, ref: 2, pri: 5, verb: 0.0, jitter: 0 },
  stinger: { level: 0.75, variants: 1, gap: 0.3, max: 2, ref: 10, pri: 5, verb: 0.15, jitter: 0, duck: 0.5 },
  loop: { level: 0.5, variants: 1, gap: 0, max: 8, ref: 6, pri: 3, verb: 0.15, jitter: 0 },
};

// ================================================================== building blocks
// filtered noise burst with attack / hold / exponential-ish decay
function nz(s, dest, t, o) {
  const { kind = 'white', type = 'bandpass', f = 1000, f1 = 0, q = 0.8, a = 0.001, hold = 0, d = 0.1, v = 1, rate = 1, sweep = 0 } = o;
  const end = t + a + hold + d * 1.6 + 0.02;
  const src = s.noise(kind, t, end, rate);
  const flt = s.bq(type, f, q);
  if (f1) { flt.frequency.setValueAtTime(f, t); flt.frequency.exponentialRampToValueAtTime(f1, t + (sweep || a + hold + d)); }
  const g = s.gain(0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v, t + a);
  if (hold) g.gain.setValueAtTime(v, t + a + hold);
  g.gain.setTargetAtTime(0, t + a + hold, d / 4.5);
  s.chain(src, flt, g, dest);
  return g;
}
// pitched tone with optional pitch envelope
function tone(s, dest, t, o) {
  const { type = 'sine', f = 440, f1 = 0, pd = 0.1, a = 0.002, hold = 0, d = 0.2, v = 1, detune = 0 } = o;
  const end = t + a + hold + d * 1.6 + 0.02;
  const osc = s.osc(type, f, t, end, detune);
  if (f1) osc.frequency.exponentialRampToValueAtTime(Math.min(s.c.sampleRate * 0.45, Math.max(1, f1)), t + pd);
  const g = s.gain(0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v, t + a);
  if (hold) g.gain.setValueAtTime(v, t + a + hold);
  g.gain.setTargetAtTime(0, t + a + hold, d / 4.5);
  s.chain(osc, g, dest);
  return { osc, g };
}
const thump = (s, dest, t, f0, f1, d, v, pd = 0.06) => tone(s, dest, t, { f: f0, f1, pd, a: 0.0015, d, v });
// inharmonic metallic ring (struck plate / casing)
const METAL = [1, 2.76, 5.4, 8.93, 13.3];
function ring(s, dest, t, f, d, v, ratios = METAL, spread = 0.02) {
  ratios.forEach((r, i) => {
    if (f * r > s.c.sampleRate * 0.42) return; // above Nyquist: would alias / warn
    tone(s, dest, t, { type: 'sine', f: f * r * s.j(spread), a: 0.0008, d: d / (1 + i * 0.6), v: v / (1 + i * 0.7) });
  });
}
// electric crackle (sparse impulses) through a filter
function crackle(s, dest, t, o) { return nz(s, dest, t, { kind: 'crackle', type: 'bandpass', q: 0.6, ...o }); }
// gain node whose gain is driven by an oscillator (ring modulation)
function ringmod(s, input, freq, t0, t1, type = 'sine') {
  const g = s.gain(0);
  s.osc(type, freq, t0, t1).connect(g.gain);
  input.connect(g);
  return g;
}
// output bus with saturation and an optional baked reverb tail
function bus(s, out, drive = 0, wet = 0, time = 1.2, decay = 3, bright = 0.55) {
  const b = s.gain(1);
  let last = b;
  if (drive) { const sh = s.shaper(drive); b.connect(sh); last = sh; }
  last.connect(out);
  if (wet) s.verb(last, out, wet, time, decay, bright);
  return b;
}
// stereo widen: copy to the right channel with a short Haas delay
function wide(s, src, out, ms = 11, amt = 0.6) {
  if (!s.c.createChannelMerger) { src.connect(out); return; }
  const m = s.c.createChannelMerger(2);
  const dl = s.delay(ms / 1000, 0.05);
  const gL = s.gain(1), gR = s.gain(amt);
  const gD = s.gain(1 - amt * 0.5);
  src.connect(gL); gL.connect(m, 0, 0);
  src.connect(gD); gD.connect(m, 0, 1);
  src.connect(dl); dl.connect(gR); gR.connect(m, 0, 1);
  m.connect(out);
}
// clean UI tone (sine/triangle with tiny click-free attack)
function beep(s, dest, t, f, d, v = 1, type = 'sine', a = 0.003) { return tone(s, dest, t, { type, f, a, d, v }); }
// servo / motor whine
function servo(s, dest, t, f0, f1, dur, v = 0.5) {
  const o1 = s.sweep('sawtooth', f0, f1, t, dur);
  const o2 = s.sweep('square', f0 * 1.5, f1 * 1.5, t, dur);
  const bp = s.bq('bandpass', f0 * 3, 2.5); bp.frequency.setValueAtTime(f0 * 3, t); bp.frequency.exponentialRampToValueAtTime(f1 * 3, t + dur);
  const g = s.ahr(t, dur * 0.15, dur * 0.6, dur * 0.25, v);
  const m = s.mix(o1, s.chain(o2, s.gain(0.4)));
  s.chain(m, bp, g, dest);
}
// hydraulic hiss
const hiss = (s, dest, t, d, v = 0.4, f = 5000) => nz(s, dest, t, { type: 'highpass', f, q: 0.5, a: 0.01, hold: d * 0.3, d, v });

// ================================================================== guns
function gun(s, out, P) {
  const b = bus(s, out, P.drive ?? 2.2, P.verb ?? 0.35, P.verbT ?? 1.4, P.verbD ?? 3.2, 0.45);
  const w = s.gain(1); wide(s, w, b, 9, 0.5);
  // 1 transient crack
  nz(s, w, 0, { type: 'highpass', f: P.crackF ?? 2800, q: 0.6, a: 0.0004, d: P.crackD ?? 0.014, v: P.crack ?? 1 });
  // 2 body (bandpassed blast)
  nz(s, w, 0, { type: 'bandpass', f: P.bodyF ?? 1200, f1: (P.bodyF ?? 1200) * 0.45, q: P.bodyQ ?? 0.9, a: 0.001, d: P.bodyD ?? 0.09, v: P.body ?? 0.9 });
  // 3 low thump (pressure)
  thump(s, w, 0, P.thumpF0 ?? 160, P.thumpF1 ?? 55, P.thumpD ?? 0.12, P.thump ?? 0.9, P.thumpPD ?? 0.05);
  // 4 tail (rumbling decay) with stereo spread
  const tl = s.gain(1); wide(s, tl, b, 17, 0.9);
  nz(s, tl, 0.006, { kind: 'pink', type: 'lowpass', f: P.tailF ?? 1800, f1: (P.tailF ?? 1800) * 0.25, q: 0.6, a: 0.012, d: P.tailD ?? 0.45, v: P.tail ?? 0.35 });
  // 5 mechanical action clack
  if (P.mech) ring(s, w, P.mechT ?? 0.035, P.mechF ?? 2600, 0.05, P.mech);
  return w;
}

const WEAPONS = {
  rifle: { dur: 1.0, build: (s, o) => gun(s, o, { bodyF: 1100, bodyD: 0.1, thumpF0: 170, thumpF1: 60, thumpD: 0.13, tailD: 0.55, mech: 0.12 }) },
  smg: { dur: 0.6, build: (s, o) => gun(s, o, { bodyF: 1700, bodyD: 0.055, crackF: 3500, crackD: 0.01, thumpF0: 210, thumpF1: 90, thumpD: 0.07, thump: 0.6, tailD: 0.28, tail: 0.25, mech: 0.1, mechF: 3200, verb: 0.25 }) },
  shotgun: {
    dur: 1.6, build(s, o) {
      const w = gun(s, o, { bodyF: 700, bodyQ: 0.6, bodyD: 0.17, body: 1, crackF: 1800, crackD: 0.02, thumpF0: 120, thumpF1: 38, thumpD: 0.3, thump: 1.2, thumpPD: 0.09, tailF: 1200, tailD: 1.0, tail: 0.6, drive: 3, verb: 0.45, verbT: 1.8 });
      // pellet spread: a few micro-cracks smeared over the first 15 ms
      for (let i = 0; i < 5; i++) nz(s, w, 0.001 + s.r(0, 0.014), { type: 'highpass', f: 3000, a: 0.0003, d: 0.008, v: 0.4 });
    },
  },
  dmr: {
    dur: 1.5, build(s, o) {
      gun(s, o, { bodyF: 1400, bodyD: 0.12, crack: 1.3, crackF: 3200, crackD: 0.018, thumpF0: 190, thumpF1: 50, thumpD: 0.18, thump: 1, tailD: 0.9, tail: 0.45, verb: 0.5, verbT: 2, verbD: 2.4, mech: 0.12 });
    },
  },
  lmg: { dur: 0.95, build: (s, o) => gun(s, o, { bodyF: 900, bodyD: 0.09, thumpF0: 150, thumpF1: 48, thumpD: 0.14, thump: 1.1, tailD: 0.5, tail: 0.4, drive: 2.8, mech: 0.16, mechF: 1900 }) },
  pistol: { dur: 0.7, build: (s, o) => gun(s, o, { bodyF: 1500, bodyD: 0.06, crackF: 3000, thumpF0: 200, thumpF1: 80, thumpD: 0.08, thump: 0.7, tailD: 0.35, tail: 0.28, mech: 0.18, mechF: 3400, mechT: 0.02, verb: 0.3 }) },
  revolver: {
    dur: 1.5, build(s, o) {
      const w = gun(s, o, { bodyF: 900, bodyD: 0.13, crack: 1.4, crackF: 2400, crackD: 0.02, thumpF0: 140, thumpF1: 42, thumpD: 0.24, thump: 1.2, tailF: 1500, tailD: 0.95, tail: 0.55, drive: 3, verb: 0.5, verbT: 1.9 });
      ring(s, w, 0.002, 1150, 0.25, 0.08); // cylinder ring
    },
  },
  machine_pistol: { dur: 0.5, build: (s, o) => gun(s, o, { bodyF: 2100, bodyD: 0.04, crackF: 4200, crackD: 0.008, thumpF0: 260, thumpF1: 120, thumpD: 0.05, thump: 0.45, tailD: 0.22, tail: 0.2, tailF: 2400, mech: 0.12, mechF: 3800, mechT: 0.018, verb: 0.2 }) },
  sawedoff: {
    dur: 1.7, build(s, o) {
      const w = gun(s, o, { bodyF: 520, bodyQ: 0.5, bodyD: 0.2, body: 1.1, crackF: 1500, crackD: 0.025, crack: 1.2, thumpF0: 100, thumpF1: 32, thumpD: 0.36, thump: 1.3, thumpPD: 0.1, tailF: 900, tailD: 1.15, tail: 0.65, drive: 4.2, verb: 0.5, verbT: 2 });
      for (let i = 0; i < 7; i++) nz(s, w, s.r(0, 0.02), { type: 'highpass', f: 2200, a: 0.0003, d: 0.01, v: 0.45 });
    },
  },
  grenade_launcher: {
    dur: 1.0, build(s, o) {
      const b = bus(s, o, 1.6, 0.3, 1.2, 3.5);
      // hollow tube "thoonk": resonant bandpass sweep + low pop
      nz(s, b, 0, { type: 'bandpass', f: 420, f1: 180, q: 6, a: 0.002, d: 0.16, v: 1.2 });
      thump(s, b, 0, 220, 70, 0.14, 1, 0.07);
      tone(s, b, 0.002, { type: 'triangle', f: 320, f1: 140, pd: 0.09, d: 0.12, v: 0.4 });
      nz(s, b, 0, { type: 'highpass', f: 2500, a: 0.0005, d: 0.01, v: 0.5 });
      nz(s, b, 0.01, { kind: 'pink', type: 'lowpass', f: 900, f1: 300, a: 0.01, d: 0.4, v: 0.25 });
      ring(s, b, 0.05, 1800, 0.06, 0.12);
    },
  },
  rocket: {
    dur: 1.9, build(s, o) {
      const b = bus(s, o, 2, 0.45, 2, 2.5);
      const w = s.gain(1); wide(s, w, b, 14, 0.8);
      thump(s, w, 0, 130, 40, 0.25, 1.1, 0.08);
      nz(s, w, 0, { type: 'lowpass', f: 3000, f1: 400, a: 0.001, d: 0.2, v: 0.9 });
      // ignition whoosh rising then receding
      const src = s.noise('white', 0, 1.8);
      const bp = s.bq('bandpass', 600, 1.4); bp.frequency.setValueAtTime(500, 0); bp.frequency.exponentialRampToValueAtTime(2600, 0.25); bp.frequency.exponentialRampToValueAtTime(900, 1.6);
      s.chain(src, bp, s.env(s.gain(0), 0, [[0.03, 0.9], [0.25, 0.6], [1.3, 0, 'lin']]), w);
      crackle(s, w, 0.02, { f: 3500, a: 0.02, hold: 0.3, d: 0.8, v: 1.2 });
    },
  },
  plasma: {
    dur: 1.0, build(s, o) {
      const b = bus(s, o, 1.4, 0.4, 1.3, 3);
      const w = s.gain(1); wide(s, w, b, 12, 0.8);
      // energy "thwum": detuned saw pair sweeping down through resonant lowpass
      const lp = s.bq('lowpass', 4000, 8); lp.frequency.setValueAtTime(5000, 0); lp.frequency.exponentialRampToValueAtTime(500, 0.2);
      const g = s.perc(0, 0.002, 0.9, 0.22);
      const a = s.sweep('sawtooth', 900, 120, 0, 0.18, 0.4), c = s.sweep('sawtooth', 905 * 1.5, 180, 0, 0.18, 0.4);
      s.chain(s.mix(a, c), lp, g, w);
      // FM blip on top
      const car = s.sweep('sine', 1600, 300, 0, 0.12, 0.3);
      const mod = s.sweep('sine', 2400, 400, 0, 0.12, 0.3); const mg = s.gain(900); mod.connect(mg); mg.connect(car.frequency);
      s.chain(car, s.perc(0, 0.001, 0.4, 0.12), w);
      thump(s, w, 0, 140, 50, 0.12, 0.8);
      nz(s, w, 0, { type: 'highpass', f: 6000, a: 0.001, d: 0.3, v: 0.25 }); // sizzle
    },
  },
  arc: {
    dur: 0.9, build(s, o) {
      const b = bus(s, o, 2.5, 0.3, 1, 3.5);
      const w = s.gain(1); wide(s, w, b, 8, 0.9);
      crackle(s, w, 0, { type: 'highpass', f: 1800, a: 0.001, hold: 0.08, d: 0.3, v: 3 });
      crackle(s, w, 0.01, { f: 5000, q: 0.8, a: 0.001, hold: 0.06, d: 0.2, v: 2.5, rate: 1.7 });
      // mains buzz with random gating
      const buzz = s.mix(s.osc('sawtooth', 110 * s.j(0.05), 0, 0.5), s.osc('square', 167, 0, 0.5));
      const bp = s.bq('bandpass', 900, 1.5);
      const g = s.gain(0);
      let t = 0; g.gain.setValueAtTime(0, 0);
      while (t < 0.32) { g.gain.setValueAtTime(s.r(0.1, 0.6) * (1 - t / 0.35), t); t += s.r(0.008, 0.03); }
      g.gain.setValueAtTime(0, t);
      s.chain(buzz, bp, g, w);
      // initial zap
      tone(s, w, 0, { type: 'square', f: 3200, f1: 500, pd: 0.05, d: 0.06, v: 0.35 });
    },
  },
  railgun: {
    dur: 2.4, build(s, o) {
      const b = bus(s, o, 2, 0.55, 2.4, 2.1, 0.7);
      const w = s.gain(1); wide(s, w, b, 15, 0.9);
      // zap: fast high sine sweep with ring mod -> metallic crack
      const z = s.sweep('sawtooth', 5200, 160, 0, 0.09, 0.3);
      const rm = ringmod(s, z, 1730, 0, 0.3);
      s.chain(rm, s.bq('highpass', 400), s.perc(0, 0.0005, 0.9, 0.16), w);
      nz(s, w, 0, { type: 'highpass', f: 2000, a: 0.0003, d: 0.025, v: 1.4 });
      thump(s, w, 0, 110, 30, 0.45, 1.3, 0.12);
      nz(s, w, 0, { type: 'lowpass', f: 2500, f1: 200, a: 0.001, d: 0.3, v: 0.8 });
      // ionised air sizzle + long rumbling tail
      nz(s, w, 0.02, { type: 'bandpass', f: 7000, q: 1.5, a: 0.02, hold: 0.05, d: 0.9, v: 0.35 });
      nz(s, w, 0.03, { kind: 'brown', type: 'lowpass', f: 400, a: 0.05, d: 1.8, v: 0.6 });
      tone(s, w, 0.005, { type: 'sine', f: 2200, f1: 1800, pd: 1.0, d: 1.2, v: 0.06 });
    },
  },
};
const GUNMECH = {
  railgun_charge: {
    dur: 1.4, cat: 'weapon', level: 0.55, variants: 1, build(s, o) {
      const b = bus(s, o, 1.2, 0.2);
      const T = 1.1;
      const a = s.sweep('sawtooth', 120, 1400, 0, T, 1.3);
      const c = s.sweep('sine', 240, 2800, 0, T, 1.3);
      const lp = s.bq('lowpass', 500, 6); lp.frequency.setValueAtTime(500, 0); lp.frequency.exponentialRampToValueAtTime(6000, T);
      // tremolo speeding up
      const g = s.gain(0.5); const tr = s.sweep('sine', 6, 40, 0, T, 1.3); const tg = s.gain(0.35); tr.connect(tg); tg.connect(g.gain);
      const env = s.env(s.gain(0), 0, [[0.1, 0.4], [T - 0.1, 1], [0.15, 0, 'lin']]);
      s.chain(s.mix(a, c), lp, g, env, b);
      beep(s, b, T, 2600, 0.12, 0.4, 'square');
      beep(s, b, T, 3900, 0.1, 0.25);
    },
  },
  dry_fire: { dur: 0.25, build(s, o) { const b = bus(s, o); ring(s, b, 0, 3100, 0.03, 0.6); nz(s, b, 0, { type: 'highpass', f: 4000, a: 0.0003, d: 0.006, v: 0.8 }); ring(s, b, 0.045, 2300, 0.04, 0.35); } },
  reload_start: {
    dur: 0.6, build(s, o) {
      const b = bus(s, o, 0, 0.1, 0.4, 8);
      ring(s, b, 0, 2800, 0.03, 0.4); // release button
      nz(s, b, 0.03, { type: 'bandpass', f: 2500, q: 2, a: 0.01, hold: 0.04, d: 0.05, v: 0.35 }); // mag slide
      thump(s, b, 0.14, 300, 160, 0.05, 0.25);
      ring(s, b, 0.14, 1300, 0.06, 0.35, [1, 2.3, 4.1]); // mag clatter
    },
  },
  reload_end: {
    dur: 0.7, build(s, o) {
      const b = bus(s, o, 0, 0.1, 0.4, 8);
      thump(s, b, 0, 420, 180, 0.05, 0.5); ring(s, b, 0, 1700, 0.05, 0.5); // mag seat
      nz(s, b, 0.18, { type: 'bandpass', f: 1800, q: 1.5, a: 0.02, hold: 0.04, d: 0.03, v: 0.4 }); // bolt back
      nz(s, b, 0.29, { type: 'highpass', f: 2500, a: 0.0005, d: 0.01, v: 0.8 }); // slam
      thump(s, b, 0.29, 500, 200, 0.05, 0.4); ring(s, b, 0.29, 2200, 0.08, 0.55);
    },
  },
  shell_insert: { dur: 0.35, build(s, o) { const b = bus(s, o); nz(s, b, 0, { type: 'bandpass', f: 1600, q: 2, a: 0.008, hold: 0.03, d: 0.03, v: 0.3 }); thump(s, b, 0.06, 360, 180, 0.04, 0.45); ring(s, b, 0.06, 1900, 0.05, 0.35, [1, 2.2, 3.9]); } },
  pump: {
    dur: 0.55, build(s, o) {
      const b = bus(s, o, 1.2, 0.08, 0.4, 8);
      nz(s, b, 0, { type: 'bandpass', f: 1300, q: 1.2, a: 0.01, hold: 0.04, d: 0.03, v: 0.5 }); ring(s, b, 0.06, 1500, 0.06, 0.5, [1, 2.4, 4.3]); thump(s, b, 0.06, 260, 130, 0.06, 0.5);
      nz(s, b, 0.17, { type: 'bandpass', f: 1500, q: 1.2, a: 0.008, hold: 0.03, d: 0.03, v: 0.5 }); ring(s, b, 0.22, 1900, 0.07, 0.6, [1, 2.4, 4.3]); thump(s, b, 0.22, 300, 140, 0.06, 0.55);
    },
  },
  equip: {
    dur: 0.5, build(s, o) {
      const b = bus(s, o);
      nz(s, b, 0, { kind: 'pink', type: 'bandpass', f: 1200, q: 0.7, a: 0.04, hold: 0.05, d: 0.08, v: 0.35 }); // handling rustle
      ring(s, b, 0.12, 2100, 0.07, 0.5); thump(s, b, 0.12, 300, 150, 0.05, 0.4);
      ring(s, b, 0.2, 3300, 0.04, 0.25);
    },
  },
  heat_vent: {
    dur: 1.3, level: 0.5, build(s, o) {
      const b = bus(s, o, 0, 0.15);
      const w = s.gain(1); wide(s, w, b, 12, 0.9);
      nz(s, w, 0, { type: 'highpass', f: 3000, f1: 6000, q: 0.6, a: 0.02, hold: 0.25, d: 0.6, v: 0.8, sweep: 0.8 }); // steam
      nz(s, w, 0, { type: 'bandpass', f: 1200, q: 3, a: 0.02, hold: 0.15, d: 0.4, v: 0.2 });
      ring(s, w, 0, 2600, 0.05, 0.4); // latch
      ring(s, w, 0.6, 3800, 0.03, 0.12); ring(s, w, 0.85, 3500, 0.03, 0.1); // cooling ticks
    },
  },
};

// ================================================================== impacts
function blast(s, o, P) { // explosion template, size via params
  const b = bus(s, o, P.drive ?? 1.8, P.wet ?? 0.5, P.verbT ?? 2.5, P.verbD ?? 1.8, 0.4);
  const w = s.gain(1); wide(s, w, b, 19, 0.95);
  nz(s, w, 0, { type: 'highpass', f: 1500, a: 0.0005, d: 0.02, v: P.crack ?? 1 });
  thump(s, w, 0, P.f0 ?? 90, P.f1 ?? 28, P.subD ?? 0.6, P.sub ?? 1.4, P.pd ?? 0.25);
  nz(s, w, 0, { type: 'lowpass', f: P.blastF ?? 3500, f1: 250, q: 0.7, a: 0.002, d: P.blastD ?? 0.35, v: P.blast ?? 1 });
  nz(s, w, 0.005, { kind: 'brown', type: 'lowpass', f: 500, f1: 90, a: 0.02, d: P.bodyD ?? 0.9, v: P.body ?? 1.2 });
  crackle(s, w, 0.03, { f: 2600, q: 0.5, a: 0.05, hold: P.crH ?? 0.2, d: P.crD ?? 0.7, v: P.cr ?? 2 });
  nz(s, w, 0.08, { kind: 'brown', type: 'lowpass', f: 160, a: 0.2, hold: P.rumbleH ?? 0.2, d: P.tail ?? 1.5, v: P.rumble ?? 0.8 });
  return w;
}
const IMPACTS = {
  hit_metal: { dur: 0.45, build(s, o) { const b = bus(s, o, 0, 0.15, 0.6, 6); nz(s, b, 0, { type: 'highpass', f: 3500, a: 0.0003, d: 0.008, v: 0.9 }); ring(s, b, 0, s.r(1500, 2300), 0.2, 1.3); thump(s, b, 0, 400, 200, 0.03, 0.12); } },
  hit_head: {
    dur: 0.6, cat: 'ui', level: 0.5, build(s, o) {
      const b = bus(s, o, 0, 0.1, 0.5, 6);
      nz(s, b, 0, { type: 'highpass', f: 4000, a: 0.0003, d: 0.01, v: 0.7 });
      ring(s, b, 0, 2600, 0.3, 1.1, [1, 2.01, 3.03, 5.4]); // bright tink
      beep(s, b, 0.0, 5200, 0.12, 0.15);
      thump(s, b, 0, 220, 90, 0.08, 0.35);
    },
  },
  hit_armor: { dur: 0.45, build(s, o) { const b = bus(s, o, 1.5, 0.12, 0.6, 6); nz(s, b, 0, { type: 'bandpass', f: 1800, q: 1, a: 0.0005, d: 0.02, v: 0.7 }); ring(s, b, 0, s.r(650, 850), 0.12, 0.5, [1, 2.3, 3.7, 6.1]); thump(s, b, 0, 220, 90, 0.08, 0.6); } },
  hit_ground: { dur: 0.4, build(s, o) { const b = bus(s, o, 0, 0.1, 0.5, 6); nz(s, b, 0, { kind: 'grit', type: 'bandpass', f: 1800, q: 0.6, a: 0.001, d: 0.12, v: 1.4 }); nz(s, b, 0, { type: 'lowpass', f: 600, a: 0.001, d: 0.06, v: 0.7 }); nz(s, b, 0.03, { kind: 'grit', type: 'highpass', f: 3000, a: 0.01, d: 0.2, v: 0.6 }); } },
  kill_confirm: {
    dur: 0.6, cat: 'ui', level: 0.45, build(s, o) {
      const b = bus(s, o, 0, 0.15, 0.6, 5);
      thump(s, b, 0, 180, 60, 0.12, 0.9);
      beep(s, b, 0.0, 1320, 0.12, 0.5, 'triangle'); beep(s, b, 0.06, 1980, 0.2, 0.45, 'triangle');
      nz(s, b, 0, { type: 'highpass', f: 5000, a: 0.0005, d: 0.02, v: 0.4 });
    },
  },
  explosion_small: { dur: 2.0, cat: 'boom', level: 0.85, build: (s, o) => blast(s, o, { f0: 120, f1: 40, subD: 0.35, sub: 1.1, blastD: 0.22, bodyD: 0.5, body: 0.9, crD: 0.4, cr: 1.4, tail: 0.9, rumble: 0.5, verbT: 1.6, verbD: 2.6 }) },
  explosion: { dur: 3.0, cat: 'boom', level: 0.95, build: (s, o) => blast(s, o, { f0: 95, f1: 30, subD: 0.6, sub: 1.4, blastD: 0.35, bodyD: 0.9, crD: 0.8, cr: 2, tail: 1.6, rumble: 0.8, drive: 2.2 }) },
  explosion_big: {
    dur: 4.5, cat: 'boom', level: 1.0, variants: 2, build(s, o) {
      const w = blast(s, o, { f0: 75, f1: 22, pd: 0.4, subD: 1.1, sub: 1.6, blastF: 2800, blastD: 0.5, bodyD: 1.5, body: 1.5, crH: 0.5, crD: 1.4, cr: 1.4, rumbleH: 0.6, tail: 2.6, rumble: 0.8, drive: 2.6, wet: 0.6, verbT: 3.5, verbD: 1.3, crack: 1.6, blast: 1.4 });
      for (let i = 0; i < 6; i++) ring(s, w, s.r(0.3, 1.6), s.r(500, 1600), 0.12, 0.08); // falling debris
      for (let i = 0; i < 3; i++) thump(s, w, s.r(0.15, 0.8), s.r(70, 110), 30, 0.3, 0.4); // secondary pops
    },
  },
  grenade_bounce: { dur: 0.35, cat: 'impact', level: 0.45, build(s, o) { const b = bus(s, o, 0, 0.1, 0.5, 6); thump(s, b, 0, 380, 180, 0.04, 0.6); ring(s, b, 0, s.r(900, 1300), 0.09, 0.45, [1, 2.4, 3.9]); nz(s, b, 0, { kind: 'grit', type: 'bandpass', f: 2000, a: 0.001, d: 0.05, v: 0.5 }); } },
};

// ================================================================== robots
function laser(s, o, f0, f1, d, harsh = 1) {
  const b = bus(s, o, 1.8 * harsh, 0.3, 1.0, 3.5);
  const w = s.gain(1); wide(s, w, b, 10, 0.8);
  const a = s.sweep('sawtooth', f0, f1, 0, d, d + 0.2), c = s.sweep('square', f0 * 0.5, f1 * 0.5, 0, d, d + 0.2);
  const rm = ringmod(s, s.mix(a, s.chain(c, s.gain(0.5))), 440 * harsh, 0, d + 0.2, 'square');
  s.chain(rm, s.bq('lowpass', 5000, 1.5), s.perc(0, 0.001, 0.8, d * 1.4), w);
  nz(s, w, 0, { type: 'bandpass', f: f0 * 1.5, f1: f1, q: 2, a: 0.001, d: d * 0.8, v: 0.5 });
  thump(s, w, 0, 150, 60, 0.06, 0.4);
  return w;
}
const ROBOTS = {
  robot_step: {
    dur: 0.45, cat: 'step', build(s, o) {
      const b = bus(s, o, 1.2, 0.08, 0.4, 7);
      thump(s, b, 0, 150, 60, 0.08, 1);
      ring(s, b, 0.002, s.r(500, 800), 0.07, 0.35, [1, 2.2, 3.4]);
      nz(s, b, 0, { kind: 'grit', type: 'bandpass', f: 1500, a: 0.001, d: 0.06, v: 0.6 });
      servo(s, b, 0.01, 900, 700, 0.07, 0.06);
    },
  },
  robot_step_heavy: {
    dur: 1.0, cat: 'step', level: 0.7, build(s, o) {
      const b = bus(s, o, 2, 0.2, 1.2, 3);
      thump(s, b, 0, 90, 30, 0.35, 1.4, 0.1);
      ring(s, b, 0.004, s.r(220, 320), 0.25, 0.4, [1, 2.1, 3.3, 5.2]);
      nz(s, b, 0, { kind: 'brown', type: 'lowpass', f: 300, a: 0.005, d: 0.3, v: 1 });
      nz(s, b, 0.005, { kind: 'grit', type: 'bandpass', f: 900, a: 0.002, d: 0.15, v: 0.6 });
      hiss(s, b, 0.08, 0.2, 0.07, 4000);
    },
  },
  robot_laser: { dur: 0.7, cat: 'robot', level: 0.65, build: (s, o) => laser(s, o, 2200, 260, 0.14) },
  robot_cannon: {
    dur: 2.0, cat: 'boom', level: 0.85, build(s, o) {
      const w = gun(s, o, { bodyF: 600, bodyQ: 0.6, bodyD: 0.18, crackF: 1800, thumpF0: 100, thumpF1: 30, thumpD: 0.45, thump: 1.5, thumpPD: 0.12, tailF: 900, tailD: 1.3, tail: 0.7, drive: 3, verb: 0.5, verbT: 2.2, verbD: 2 });
      ring(s, w, 0.003, 420, 0.4, 0.1, [1, 2.3, 3.9]);
    },
  },
  robot_minigun: { dur: 0.35, cat: 'robot', level: 0.6, gap: 0.025, build(s, o) { const w = gun(s, o, { bodyF: 1300, bodyD: 0.04, crackF: 2800, crackD: 0.008, thumpF0: 180, thumpF1: 90, thumpD: 0.05, thump: 0.5, tailD: 0.15, tail: 0.25, drive: 3.5, verb: 0.15 }); tone(s, w, 0, { type: 'square', f: 95, d: 0.04, v: 0.25 }); } },
  robot_melee: {
    dur: 0.9, cat: 'robot', level: 0.75, build(s, o) {
      const b = bus(s, o, 2, 0.2, 0.8, 4);
      hiss(s, b, 0, 0.1, 0.3, 2500); // hydraulic
      const src = s.noise('pink', 0, 0.3); const bp = s.bq('bandpass', 400, 2); bp.frequency.setValueAtTime(400, 0); bp.frequency.exponentialRampToValueAtTime(1800, 0.16);
      s.chain(src, bp, s.env(s.gain(0), 0, [[0.12, 0.8], [0.06, 0, 'lin']]), b); // swing whoosh
      thump(s, b, 0.17, 130, 45, 0.2, 1.4);
      nz(s, b, 0.17, { type: 'bandpass', f: 1500, q: 0.8, a: 0.0005, d: 0.05, v: 1 });
      ring(s, b, 0.17, s.r(380, 520), 0.3, 0.45, [1, 2.4, 3.6, 5.9]);
    },
  },
  robot_death: {
    dur: 1.6, cat: 'robot', level: 0.8, build(s, o) {
      const b = bus(s, o, 2.2, 0.3, 1.3, 3);
      // power-down
      const pd = s.sweep('sawtooth', 600, 50, 0, 0.6, 0.8);
      s.chain(pd, s.crush(10), s.bq('lowpass', 2500, 2), s.env(s.gain(0), 0, [[0.01, 0.5], [0.6, 0, 'lin']]), b);
      crackle(s, b, 0, { type: 'highpass', f: 2000, a: 0.005, hold: 0.15, d: 0.4, v: 2.2 });
      thump(s, b, 0.02, 160, 45, 0.25, 1); nz(s, b, 0.02, { type: 'lowpass', f: 2500, f1: 300, a: 0.002, d: 0.2, v: 0.8 });
      ring(s, b, 0.35, s.r(700, 1000), 0.12, 0.25); ring(s, b, 0.5, s.r(1100, 1500), 0.1, 0.18); // clatter
      thump(s, b, 0.42, 200, 80, 0.08, 0.5);
    },
  },
  robot_death_big: {
    dur: 3.0, cat: 'boom', level: 0.95, build(s, o) {
      const w = blast(s, o, { f0: 85, f1: 26, subD: 0.8, sub: 1.5, blastD: 0.4, bodyD: 1.1, crD: 1.0, cr: 2.4, tail: 1.8, rumble: 0.9, drive: 2.4 });
      const pd = s.sweep('sawtooth', 300, 30, 0, 1.0, 1.2);
      s.chain(pd, s.crush(8), s.bq('lowpass', 1500, 3), s.env(s.gain(0), 0, [[0.02, 0.4], [1.0, 0, 'lin']]), w);
      for (let i = 0; i < 5; i++) ring(s, w, s.r(0.4, 1.3), s.r(300, 900), 0.2, 0.1, [1, 2.3, 3.8]);
      thump(s, w, 0.7, 70, 30, 0.4, 0.7); // the hulk hits the ground
    },
  },
  sniper_charge: {
    dur: 1.9, cat: 'robot', level: 0.6, ref: 12, build(s, o) {
      const b = bus(s, o, 1.3, 0.3, 1.2, 3);
      const T = 1.6;
      const a = s.sweep('sawtooth', 300, 2400, 0, T, 1.8), c = s.sweep('sine', 600, 4800, 0, T, 1.8);
      const lp = s.bq('bandpass', 1000, 4); lp.frequency.setValueAtTime(800, 0); lp.frequency.exponentialRampToValueAtTime(5000, T);
      const g = s.gain(0.6); const tr = s.sweep('square', 5, 30, 0, T, 1.8); const tg = s.gain(0.4); tr.connect(tg); tg.connect(g.gain);
      s.chain(s.mix(a, c), lp, g, s.env(s.gain(0), 0, [[0.2, 0.3], [T - 0.2, 1], [0.1, 0, 'lin']]), b);
      beep(s, b, 0, 1800, 0.08, 0.3, 'square'); beep(s, b, 0.5, 1800, 0.08, 0.3, 'square'); beep(s, b, 0.9, 1800, 0.08, 0.35, 'square');
      beep(s, b, 1.2, 1800, 0.06, 0.4, 'square'); beep(s, b, 1.4, 1800, 0.06, 0.45, 'square');
    },
  },
  robot_alert: {
    dur: 0.8, cat: 'robot', level: 0.6, ref: 8, build(s, o) {
      const b = bus(s, o, 1.5, 0.25, 0.8, 4);
      const f = s.osc('square', 700, 0, 0.6); f.frequency.setValueAtTime(700, 0.16); f.frequency.linearRampToValueAtTime(1400, 0.2); f.frequency.setValueAtTime(1400, 0.34); f.frequency.linearRampToValueAtTime(900, 0.45);
      const rm = ringmod(s, f, 230, 0, 0.6, 'triangle');
      s.chain(rm, s.bq('bandpass', 1500, 1.2), s.env(s.gain(0), 0, [[0.01, 0.8], [0.45, 0.6], [0.05, 0, 'lin']]), b);
    },
  },
  boss_roar: {
    dur: 3.6, cat: 'stinger', level: 1.0, ref: 30, duck: 1, build(s, o) {
      const b = bus(s, o, 3, 0.55, 3, 1.4, 0.4);
      const w = s.gain(1); wide(s, w, b, 21, 1);
      const T = 2.6;
      // growling detuned saw stack through moving formants
      const stack = s.gain(1);
      for (const [f, dt] of [[48, 0], [48.6, 7], [72, -5], [96.4, 3], [36, 0]]) {
        const ox = s.osc('sawtooth', f, 0, T + 0.4, dt); ox.frequency.setValueAtTime(f, 0); ox.frequency.linearRampToValueAtTime(f * 1.25, 0.6); ox.frequency.linearRampToValueAtTime(f * 0.8, T);
        ox.connect(stack);
      }
      const growl = ringmod(s, stack, 31, 0, T + 0.4, 'triangle');
      const f1 = s.bq('bandpass', 400, 3); f1.frequency.setValueAtTime(300, 0); f1.frequency.linearRampToValueAtTime(800, 0.6); f1.frequency.linearRampToValueAtTime(250, T);
      const f2 = s.bq('bandpass', 1200, 4); f2.frequency.setValueAtTime(900, 0); f2.frequency.linearRampToValueAtTime(1800, 0.7); f2.frequency.linearRampToValueAtTime(700, T);
      const env = s.env(s.gain(0), 0, [[0.25, 1], [T - 0.9, 0.8], [0.65, 0, 'lin']]);
      const sum = s.mix(s.chain(growl, f1, s.gain(1.2)), s.chain(stack, f2, s.gain(0.5)), s.chain(stack, s.bq('lowpass', 150), s.gain(0.8)));
      s.chain(sum, env, w);
      // metallic screech overtone
      const sc = s.osc('sawtooth', 2400, 0.1, T); sc.frequency.setValueAtTime(2400, 0.1); sc.frequency.linearRampToValueAtTime(3100, 0.8); sc.frequency.linearRampToValueAtTime(1900, T);
      s.chain(ringmod(s, sc, 670, 0.1, T), s.bq('bandpass', 3000, 6), s.env(s.gain(0), 0.1, [[0.4, 0.12], [T - 1, 0.06], [0.5, 0, 'lin']]), w);
      thump(s, w, 0, 60, 25, 1.2, 1.2, 0.5);
      hiss(s, w, T - 0.3, 0.6, 0.25, 3000);
    },
  },
  mortar_whistle: {
    dur: 1.5, cat: 'robot', level: 0.5, ref: 14, build(s, o) {
      const b = bus(s, o, 0, 0.3, 1.3, 3);
      const f = s.osc('sine', 1900, 0, 1.4); f.frequency.setValueAtTime(1900, 0); f.frequency.exponentialRampToValueAtTime(480, 1.3);
      s.lfo(f.frequency, 9, 12, 0, 1.4);
      s.chain(f, s.env(s.gain(0), 0, [[0.15, 0.6], [1.0, 1], [0.2, 0, 'lin']]), b);
      const n = s.noise('white', 0, 1.4); const bp = s.bq('bandpass', 2500, 6); bp.frequency.setValueAtTime(2600, 0); bp.frequency.exponentialRampToValueAtTime(700, 1.3);
      s.chain(n, bp, s.env(s.gain(0), 0, [[0.3, 0.3], [0.9, 0.6], [0.2, 0, 'lin']]), b);
    },
  },
  heal_beam: {
    dur: 1.0, cat: 'robot', level: 0.4, build(s, o) {
      const b = bus(s, o, 0, 0.4, 1.4, 2.5, 0.8);
      [523, 659, 784, 1046].forEach((f, i) => { const x = s.osc('sine', f, 0, 0.9); x.frequency.setValueAtTime(f * 0.8, 0); x.frequency.exponentialRampToValueAtTime(f, 0.25); s.lfo(x.frequency, 6 + i, f * 0.01, 0, 0.9); s.chain(x, s.ahr(i * 0.04, 0.12, 0.25, 0.4, 0.25), b); });
      nz(s, b, 0, { type: 'bandpass', f: 6000, q: 2, a: 0.1, hold: 0.2, d: 0.3, v: 0.15 });
    },
  },
  cloak: {
    dur: 1.2, cat: 'robot', level: 0.5, build(s, o) {
      const b = bus(s, o, 0, 0.4, 1.4, 2.6, 0.8);
      const n = s.noise('pink', 0, 1); const bp = s.bq('bandpass', 4000, 5); bp.frequency.setValueAtTime(5000, 0); bp.frequency.exponentialRampToValueAtTime(300, 0.7);
      s.chain(n, bp, s.env(s.gain(0), 0, [[0.05, 1], [0.7, 0, 'lin']]), b);
      const x = s.sweep('sine', 1800, 200, 0, 0.6, 0.8); const rm = ringmod(s, x, 90, 0, 0.8);
      s.chain(rm, s.env(s.gain(0), 0, [[0.02, 0.35], [0.6, 0, 'lin']]), b);
      tone(s, b, 0, { type: 'triangle', f: 3000, f1: 6000, pd: 0.3, d: 0.4, v: 0.12 });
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

// ================================================================== player
const PLAYER = {
  player_hurt: {
    dur: 0.6, cat: 'player', build(s, o) {
      const b = bus(s, o, 2, 0.05);
      thump(s, b, 0, 110, 45, 0.18, 1.3);
      nz(s, b, 0, { type: 'lowpass', f: 1200, f1: 300, a: 0.002, d: 0.12, v: 0.9 });
      nz(s, b, 0, { type: 'bandpass', f: 2600, q: 1.2, a: 0.001, d: 0.04, v: 0.5 }); // armour crunch
      ring(s, b, 0.002, 900, 0.08, 0.15, [1, 2.6, 4.4]);
    },
  },
  player_death: {
    dur: 3.5, cat: 'stinger', level: 0.85, build(s, o) {
      const b = bus(s, o, 1.6, 0.5, 2.8, 1.5);
      thump(s, b, 0, 90, 28, 0.8, 1.5, 0.3);
      nz(s, b, 0, { kind: 'brown', type: 'lowpass', f: 400, f1: 80, a: 0.005, d: 1.2, v: 1 });
      tone(s, b, 0.05, { type: 'sine', f: 4100, a: 0.2, hold: 0.5, d: 2.2, v: 0.08 }); // tinnitus
      const dr = s.osc('sawtooth', 55, 0, 3.4); dr.frequency.setValueAtTime(55, 0); dr.frequency.exponentialRampToValueAtTime(30, 3);
      s.chain(dr, s.bq('lowpass', 220, 2), s.env(s.gain(0), 0, [[0.4, 0.5], [2.6, 0, 'lin']]), b);
      thump(s, b, 0.9, 70, 40, 0.15, 0.6); thump(s, b, 1.1, 60, 35, 0.15, 0.35); thump(s, b, 2.1, 60, 35, 0.15, 0.3); thump(s, b, 2.3, 55, 30, 0.15, 0.15);
    },
  },
  footstep: {
    dur: 0.3, cat: 'step', level: 0.32, build(s, o) {
      const b = bus(s, o);
      nz(s, b, 0, { kind: 'grit', type: 'bandpass', f: s.r(1200, 2000), q: 0.6, a: 0.004, d: 0.09, v: 1.6 });
      nz(s, b, 0, { type: 'lowpass', f: 400, a: 0.003, d: 0.05, v: 0.6 });
      thump(s, b, 0, 110, 60, 0.04, 0.4);
    },
  },
  jump: { dur: 0.35, cat: 'step', level: 0.3, build(s, o) { const b = bus(s, o); nz(s, b, 0, { kind: 'pink', type: 'bandpass', f: 1500, q: 0.8, a: 0.02, hold: 0.03, d: 0.1, v: 0.7 }); ring(s, b, 0.02, 2200, 0.04, 0.15, [1, 2.4, 3.7]); nz(s, b, 0, { kind: 'grit', type: 'bandpass', f: 1800, a: 0.002, d: 0.06, v: 0.7 }); } },
  land: { dur: 0.5, cat: 'step', level: 0.5, build(s, o) { const b = bus(s, o, 1.2); thump(s, b, 0, 120, 45, 0.15, 1.2); nz(s, b, 0, { kind: 'grit', type: 'bandpass', f: 1400, a: 0.002, d: 0.14, v: 1.5 }); ring(s, b, 0.01, 1400, 0.06, 0.2, [1, 2.3, 3.5]); ring(s, b, 0.05, 2300, 0.04, 0.12, [1, 2.3, 3.5]); } },
  // slide: boots + knee pad scraping over grit; bright at the drop-in, darker and slower as it bleeds speed
  slide: {
    dur: 1.1, cat: 'step', level: 0.42, variants: 3, build(s, o) {
      const b = bus(s, o, 0.6);
      thump(s, b, 0, 95, 50, 0.1, 0.7);                                                    // drop onto the hip
      nz(s, b, 0, { kind: 'grit', type: 'bandpass', f: s.r(2200, 2800), f1: 700, sweep: 0.85, q: 0.7, a: 0.015, hold: 0.35, d: 0.45, v: 1.4 });
      nz(s, b, 0.01, { kind: 'brown', type: 'lowpass', f: 900, f1: 260, sweep: 0.8, a: 0.03, hold: 0.3, d: 0.4, v: 0.9 });
      nz(s, b, 0.02, { kind: 'crackle', type: 'highpass', f: 2600, q: 0.5, a: 0.01, hold: 0.25, d: 0.3, v: 0.5 }); // pebbles
      nz(s, b, 0.04, { kind: 'pink', type: 'bandpass', f: 1300, q: 1.4, a: 0.05, hold: 0.2, d: 0.3, v: 0.35 });      // fabric
    },
  },
  heartbeat: {
    dur: 0.8, cat: 'player', level: 0.6, variants: 1, build(s, o) {
      const b = bus(s, o, 1.4);
      const lp = s.bq('lowpass', 180, 1); lp.connect(b);
      thump(s, lp, 0, 70, 38, 0.16, 1, 0.08); thump(s, lp, 0.2, 62, 34, 0.18, 0.7, 0.08);
    },
  },
};

// ================================================================== stratagems
const STRATS = {
  strat_open: { dur: 0.45, cat: 'ui', level: 0.4, build(s, o) { const b = bus(s, o, 0, 0.2, 0.5, 6); beep(s, b, 0, 660, 0.08, 0.6, 'triangle'); beep(s, b, 0.06, 990, 0.12, 0.6, 'triangle'); servo(s, b, 0, 300, 600, 0.12, 0.1); nz(s, b, 0, { type: 'bandpass', f: 4000, q: 2, a: 0.02, d: 0.06, v: 0.1 }); } },
  strat_key: { dur: 0.18, cat: 'ui', level: 0.38, gap: 0.01, build(s, o) { const b = bus(s, o); tone(s, b, 0, { type: 'square', f: 1180, d: 0.035, v: 0.35 }); beep(s, b, 0, 2360, 0.04, 0.4); nz(s, b, 0, { type: 'highpass', f: 6000, a: 0.0005, d: 0.006, v: 0.4 }); } },
  strat_error: {
    dur: 0.45, cat: 'ui', level: 0.32, build(s, o) {
      const b = bus(s, o, 1.5);
      for (const t of [0, 0.15]) { const lp = s.bq('lowpass', 1400, 1); lp.connect(b); tone(s, lp, t, { type: 'sawtooth', f: 155, a: 0.004, hold: 0.08, d: 0.04, v: 0.6 }); tone(s, lp, t, { type: 'square', f: 163, a: 0.004, hold: 0.08, d: 0.04, v: 0.4 }); }
    },
  },
  strat_ready: { dur: 0.8, cat: 'ui', level: 0.42, build(s, o) { const b = bus(s, o, 0, 0.3, 0.9, 4); [880, 1108, 1318, 1760].forEach((f, i) => { beep(s, b, i * 0.055, f, 0.25 - i * 0.02, 0.5, 'triangle'); beep(s, b, i * 0.055, f * 2, 0.08, 0.12); }); } },
  beacon_throw: { dur: 0.5, cat: 'strat', level: 0.4, build(s, o) { const b = bus(s, o); const n = s.noise('pink', 0, 0.35); const bp = s.bq('bandpass', 600, 1.5); bp.frequency.setValueAtTime(500, 0); bp.frequency.exponentialRampToValueAtTime(2000, 0.15); bp.frequency.exponentialRampToValueAtTime(900, 0.3); s.chain(n, bp, s.env(s.gain(0), 0, [[0.08, 0.8], [0.22, 0, 'lin']]), b); ring(s, b, 0, 2800, 0.04, 0.25); beep(s, b, 0.02, 1760, 0.05, 0.15, 'square'); } },
  beacon_land: {
    dur: 0.8, cat: 'strat', level: 0.55, build(s, o) {
      const b = bus(s, o, 1, 0.25, 0.8, 4);
      thump(s, b, 0, 240, 90, 0.08, 0.8); ring(s, b, 0, 1200, 0.1, 0.35); nz(s, b, 0, { kind: 'grit', type: 'bandpass', f: 1500, a: 0.001, d: 0.08, v: 0.6 });
      beep(s, b, 0.12, 1760, 0.1, 0.5, 'square'); beep(s, b, 0.26, 2350, 0.18, 0.45, 'square'); servo(s, b, 0.1, 400, 1200, 0.25, 0.12);
    },
  },
  pod_incoming: {
    dur: 2.2, cat: 'strat', level: 0.65, ref: 20, build(s, o) {
      const b = bus(s, o, 1.5, 0.35, 1.6, 2.5);
      const w = s.gain(1); wide(s, w, b, 15, 1);
      const n = s.noise('white', 0, 2.1); const bp = s.bq('bandpass', 400, 1.2); bp.frequency.setValueAtTime(300, 0); bp.frequency.exponentialRampToValueAtTime(3500, 1.9);
      s.chain(n, bp, s.env(s.gain(0), 0, [[1.8, 1, 'exp'], [0.2, 0, 'lin']], 0.02), w);
      const t1 = s.osc('sawtooth', 900, 0, 2.1); t1.frequency.setValueAtTime(900, 0); t1.frequency.exponentialRampToValueAtTime(260, 2.0);
      s.chain(t1, s.bq('lowpass', 1500, 3), s.env(s.gain(0), 0, [[1.8, 0.3, 'exp'], [0.2, 0, 'lin']], 0.005), w);
      crackle(s, w, 0.6, { type: 'highpass', f: 2500, a: 1.2, d: 0.3, v: 1.5 });
    },
  },
  pod_land: {
    dur: 2.6, cat: 'boom', level: 0.95, build(s, o) {
      const w = blast(s, o, { f0: 80, f1: 26, subD: 0.7, sub: 1.6, blastD: 0.25, bodyD: 0.8, cr: 1, crD: 0.4, tail: 1.2, rumble: 0.7 });
      ring(s, w, 0.002, 210, 0.6, 0.35, [1, 2.05, 3.2, 4.7]); // armoured shell clang
      hiss(s, w, 0.55, 0.6, 0.35, 3500); // doors venting
      thump(s, w, 0.6, 300, 120, 0.06, 0.4); ring(s, w, 0.6, 1500, 0.08, 0.2);
    },
  },
  orbital_incoming: {
    dur: 2.6, cat: 'strat', level: 0.7, ref: 30, build(s, o) {
      const b = bus(s, o, 1.4, 0.5, 2.5, 1.8, 0.6);
      const w = s.gain(1); wide(s, w, b, 18, 1);
      const sh = s.osc('sawtooth', 3200, 0, 2.5); sh.frequency.setValueAtTime(3400, 0); sh.frequency.exponentialRampToValueAtTime(380, 2.3);
      s.chain(ringmod(s, sh, 57, 0, 2.5), s.bq('bandpass', 2000, 2), s.env(s.gain(0), 0, [[2.2, 0.5, 'exp'], [0.15, 0, 'lin']], 0.01), w);
      const n = s.noise('white', 0, 2.5); const bp = s.bq('bandpass', 5000, 2); bp.frequency.setValueAtTime(6000, 0); bp.frequency.exponentialRampToValueAtTime(800, 2.3);
      s.chain(n, bp, s.env(s.gain(0), 0, [[2.2, 0.8, 'exp'], [0.15, 0, 'lin']], 0.01), w);
      nz(s, w, 0.5, { kind: 'brown', type: 'lowpass', f: 200, a: 1.7, d: 0.3, v: 1.3 }); // rumble build-up
    },
  },
  jet_flyby: {
    dur: 3.6, cat: 'strat', level: 0.8, ref: 30, variants: 2, build(s, o) {
      const b = bus(s, o, 1.6, 0.45, 2.5, 1.6, 0.4);
      const p = s.pan(-0.9); p.pan.setValueAtTime(-0.9, 0); p.pan.linearRampToValueAtTime(0.9, 2.6); p.connect(b);
      const env = (g) => s.env(g, 0, [[1.3, 1, 'exp'], [0.15, 0.9], [1.9, 0, 'exp']], 0.02);
      // turbine roar with doppler-ish filter sweep
      const n = s.noise('pink', 0, 3.5); const lp = s.bq('lowpass', 800, 1); lp.frequency.setValueAtTime(700, 0); lp.frequency.exponentialRampToValueAtTime(6000, 1.4); lp.frequency.exponentialRampToValueAtTime(500, 3.3);
      s.chain(n, lp, env(s.gain(0)), p);
      // flanged whine: noise into a short delay with moving time
      const n2 = s.noise('white', 0, 3.5); const dl = s.delay(0.004, 0.05); dl.delayTime.setValueAtTime(0.0008, 0); dl.delayTime.linearRampToValueAtTime(0.006, 3.3);
      const fl = s.mix(n2, s.chain(n2, dl)); s.chain(fl, s.bq('bandpass', 3000, 0.8), env(s.gain(0)), s.gain(0.4), p);
      const wh = s.osc('sawtooth', 2300, 0, 3.5); wh.frequency.setValueAtTime(2400, 0); wh.frequency.linearRampToValueAtTime(2200, 1.3); wh.frequency.exponentialRampToValueAtTime(1300, 1.7); wh.frequency.linearRampToValueAtTime(1200, 3.4);
      s.chain(wh, s.bq('bandpass', 2000, 4), env(s.gain(0)), s.gain(0.08), p);
      nz(s, p, 1.25, { kind: 'brown', type: 'lowpass', f: 180, a: 0.2, hold: 0.2, d: 1.5, v: 1.4 });
    },
  },
  turret_deploy: {
    dur: 1.4, cat: 'strat', level: 0.6, build(s, o) {
      const b = bus(s, o, 1.2, 0.2, 0.8, 4);
      thump(s, b, 0, 200, 70, 0.12, 0.9); ring(s, b, 0, 600, 0.15, 0.3);
      servo(s, b, 0.15, 220, 520, 0.45, 0.35); servo(s, b, 0.62, 520, 380, 0.2, 0.25);
      thump(s, b, 0.85, 300, 140, 0.05, 0.6); ring(s, b, 0.85, 1600, 0.08, 0.4);
      beep(s, b, 1.0, 1318, 0.08, 0.35, 'triangle'); beep(s, b, 1.09, 1760, 0.15, 0.35, 'triangle');
    },
  },
  turret_fire_mg: { dur: 0.6, cat: 'weapon', level: 0.8, build: (s, o) => gun(s, o, { bodyF: 1300, bodyD: 0.06, crackF: 3200, thumpF0: 190, thumpF1: 70, thumpD: 0.08, thump: 0.7, tailD: 0.3, tail: 0.3, drive: 3, mech: 0.1, mechF: 2900, verb: 0.25 }) },
  turret_fire_mortar: {
    dur: 1.3, cat: 'weapon', level: 0.85, build(s, o) {
      const b = bus(s, o, 1.8, 0.4, 1.6, 2.6);
      nz(s, b, 0, { type: 'bandpass', f: 300, f1: 140, q: 5, a: 0.002, d: 0.2, v: 1.2 });
      thump(s, b, 0, 150, 40, 0.25, 1.2, 0.1); nz(s, b, 0, { type: 'lowpass', f: 2000, f1: 300, a: 0.001, d: 0.15, v: 0.6 });
      nz(s, b, 0.02, { kind: 'pink', type: 'bandpass', f: 1200, f1: 3000, q: 1.5, a: 0.05, d: 0.4, v: 0.25, sweep: 0.4 });
      ring(s, b, 0.03, 800, 0.2, 0.08, [1, 2.2, 3.6]);
    },
  },
  turret_fire_tesla: {
    dur: 0.9, cat: 'weapon', level: 0.75, build(s, o) {
      const b = bus(s, o, 2.8, 0.35, 1, 3.4);
      crackle(s, b, 0, { type: 'highpass', f: 1500, a: 0.001, hold: 0.1, d: 0.3, v: 3.2 });
      crackle(s, b, 0, { f: 6000, q: 0.8, a: 0.001, hold: 0.05, d: 0.25, v: 2.5, rate: 2 });
      const z = s.sweep('sawtooth', 4000, 300, 0, 0.12, 0.3); s.chain(ringmod(s, z, 1210, 0, 0.3, 'square'), s.perc(0, 0.001, 0.6, 0.15), b);
      thump(s, b, 0, 120, 45, 0.15, 0.9);
      tone(s, b, 0, { type: 'sawtooth', f: 60, a: 0.002, hold: 0.1, d: 0.15, v: 0.35 });
    },
  },
  mine_arm: { dur: 0.5, cat: 'strat', level: 0.45, build(s, o) { const b = bus(s, o, 0, 0.15, 0.5, 6); ring(s, b, 0, 2600, 0.04, 0.5); thump(s, b, 0, 300, 150, 0.04, 0.4); beep(s, b, 0.1, 1568, 0.06, 0.5, 'square'); beep(s, b, 0.2, 2093, 0.12, 0.5, 'square'); } },
  mine_beep: { dur: 0.25, cat: 'strat', level: 0.4, variants: 1, build(s, o) { const b = bus(s, o, 0, 0.15, 0.5, 6); const lp = s.bq('lowpass', 5000); lp.connect(b); beep(s, lp, 0, 2093, 0.07, 0.6, 'square'); beep(s, b, 0, 4186, 0.05, 0.2); } },
  shield_up: {
    dur: 2.0, cat: 'strat', level: 0.65, build(s, o) {
      const b = bus(s, o, 1.2, 0.45, 1.8, 2.2, 0.8);
      const w = s.gain(1); wide(s, w, b, 13, 1);
      [110, 165, 220, 330.5].forEach((f, i) => {
        const x = s.osc(i < 2 ? 'sawtooth' : 'sine', f * 0.5, 0, 1.9); x.frequency.setValueAtTime(f * 0.5, 0); x.frequency.exponentialRampToValueAtTime(f, 0.6);
        s.chain(x, s.bq('lowpass', 1800, 2), s.env(s.gain(0), 0, [[0.5, 0.35], [0.5, 0.25], [0.8, 0, 'lin']]), w);
      });
      nz(s, w, 0, { type: 'bandpass', f: 1500, f1: 7000, q: 3, a: 0.5, d: 0.6, v: 0.25, sweep: 0.6 });
      thump(s, w, 0.55, 90, 40, 0.3, 0.8);
      beep(s, w, 0.6, 1760, 0.5, 0.12); beep(s, w, 0.6, 2637, 0.5, 0.08);
    },
  },
  shield_hit: {
    dur: 0.7, cat: 'impact', level: 0.5, build(s, o) {
      const b = bus(s, o, 0, 0.3, 0.9, 4, 0.8);
      const x = s.sweep('sine', 700, 220, 0, 0.25, 0.5); s.lfo(x.frequency, 30, 60, 0, 0.5); s.chain(x, s.perc(0, 0.002, 0.7, 0.35), b);
      beep(s, b, 0, 2400 * s.j(0.05), 0.2, 0.25); nz(s, b, 0, { type: 'bandpass', f: 5000, q: 2, a: 0.001, d: 0.1, v: 0.3 });
    },
  },
  ems_blast: {
    dur: 2.4, cat: 'boom', level: 0.95, build(s, o) {
      const b = bus(s, o, 2.2, 0.5, 2.2, 1.8, 0.6);
      const w = s.gain(1); wide(s, w, b, 17, 1);
      const z = s.sweep('sawtooth', 3000, 40, 0, 0.7, 1.0); s.chain(ringmod(s, z, 333, 0, 1.0, 'square'), s.bq('lowpass', 6000), s.perc(0, 0.002, 0.9, 0.9), w);
      thump(s, w, 0, 80, 24, 0.9, 1.6, 0.4);
      crackle(s, w, 0, { type: 'highpass', f: 1500, a: 0.005, hold: 0.5, d: 0.9, v: 3 });
      nz(s, w, 0, { type: 'lowpass', f: 3000, f1: 200, a: 0.001, d: 0.3, v: 0.6 });
      tone(s, w, 0.05, { type: 'sine', f: 60, a: 0.05, hold: 0.4, d: 0.9, v: 0.5 });
    },
  },
  napalm: {
    dur: 3.2, cat: 'boom', level: 0.9, variants: 2, build(s, o) {
      const b = bus(s, o, 1.8, 0.4, 2, 2);
      const w = s.gain(1); wide(s, w, b, 19, 1);
      thump(s, w, 0, 110, 35, 0.4, 1);
      const n = s.noise('pink', 0, 3.1); const lp = s.bq('lowpass', 300, 0.8); lp.frequency.setValueAtTime(400, 0); lp.frequency.exponentialRampToValueAtTime(2500, 0.15); lp.frequency.exponentialRampToValueAtTime(700, 2.8);
      s.chain(n, lp, s.env(s.gain(0), 0, [[0.1, 1.2], [1.0, 0.7], [1.9, 0, 'lin']]), w); // whoosh + roar
      crackle(s, w, 0.05, { f: 2000, q: 0.5, a: 0.2, hold: 1.4, d: 1.0, v: 3 });
      crackle(s, w, 0.1, { type: 'highpass', f: 4000, a: 0.2, hold: 1.2, d: 0.8, v: 1.8, rate: 0.7 });
      nz(s, w, 0.05, { kind: 'brown', type: 'lowpass', f: 150, a: 0.3, hold: 1.2, d: 1.2, v: 1 });
    },
  },
  railcannon_charge: {
    dur: 1.8, cat: 'strat', level: 0.7, ref: 20, build(s, o) {
      const b = bus(s, o, 1.8, 0.45, 2, 2, 0.6);
      const T = 1.5;
      const a = s.sweep('sawtooth', 50, 400, 0, T, 1.7), c = s.sweep('sawtooth', 75.5, 600, 0, T, 1.7), e = s.sweep('sine', 200, 3200, 0, T, 1.7);
      const lp = s.bq('lowpass', 300, 8); lp.frequency.setValueAtTime(200, 0); lp.frequency.exponentialRampToValueAtTime(5000, T);
      s.chain(s.mix(a, c), lp, s.env(s.gain(0), 0, [[T, 1, 'exp'], [0.08, 0, 'lin']], 0.02), b);
      s.chain(e, s.env(s.gain(0), 0, [[T, 0.25, 'exp'], [0.05, 0, 'lin']], 0.005), b);
      nz(s, b, 0.4, { type: 'highpass', f: 5000, a: 1.1, d: 0.1, v: 0.3 });
      nz(s, b, T - 0.02, { type: 'highpass', f: 2000, a: 0.0005, d: 0.03, v: 1 });
    },
  },
};

// ================================================================== game / UI
const GAME = {
  gate_hit: { dur: 0.8, cat: 'impact', level: 0.6, build(s, o) { const b = bus(s, o, 1.8, 0.25, 1, 3.5); thump(s, b, 0, 120, 45, 0.2, 1.2); ring(s, b, 0.002, s.r(160, 230), 0.4, 0.5, [1, 1.93, 2.9, 4.4]); nz(s, b, 0, { type: 'bandpass', f: 1200, a: 0.0005, d: 0.04, v: 0.6 }); } },
  gate_alarm: {
    dur: 1.8, cat: 'stinger', level: 0.55, build(s, o) {
      const b = bus(s, o, 1.6, 0.35, 1.5, 2.5);
      for (let i = 0; i < 3; i++) {
        const t = i * 0.5;
        const x = s.osc('sawtooth', 620, t, t + 0.48); x.frequency.setValueAtTime(620, t); x.frequency.linearRampToValueAtTime(880, t + 0.22); x.frequency.setValueAtTime(880, t + 0.22); x.frequency.linearRampToValueAtTime(620, t + 0.44);
        const y = s.osc('square', 311, t, t + 0.48); y.frequency.setValueAtTime(311, t); y.frequency.linearRampToValueAtTime(440, t + 0.22); y.frequency.linearRampToValueAtTime(311, t + 0.44);
        s.chain(s.mix(x, s.chain(y, s.gain(0.4))), s.bq('bandpass', 1100, 1.2), s.ahr(t, 0.02, 0.38, 0.06, 0.8), b);
      }
    },
  },
  gate_destroyed: {
    dur: 4.5, cat: 'stinger', level: 1.0, duck: 1, build(s, o) {
      const w = blast(s, o, { f0: 70, f1: 22, pd: 0.4, subD: 1.2, sub: 1.6, blastD: 0.45, bodyD: 1.4, crD: 1.4, cr: 2.2, rumbleH: 0.8, tail: 2.4, rumble: 1.2, drive: 2.6, wet: 0.6, verbT: 3.5, verbD: 1.3 });
      for (let i = 0; i < 8; i++) ring(s, w, s.r(0.1, 2.0), s.r(120, 500), 0.5, 0.15, [1, 1.9, 2.8, 4.3]); // twisting girders
      for (let i = 0; i < 4; i++) thump(s, w, s.r(0.4, 2.2), s.r(60, 110), 30, 0.3, 0.5);
      const sc = s.osc('sawtooth', 300, 0.3, 2.5); sc.frequency.setValueAtTime(300, 0.3); sc.frequency.linearRampToValueAtTime(180, 2.3); // metal groan
      s.chain(ringmod(s, sc, 37, 0.3, 2.5), s.bq('bandpass', 700, 5), s.env(s.gain(0), 0.3, [[0.4, 0.25], [1.6, 0, 'lin']]), w);
    },
  },
  gate_rebuilt: {
    dur: 1.6, cat: 'stinger', level: 0.6, build(s, o) {
      const b = bus(s, o, 1, 0.3, 1.2, 3);
      for (let i = 0; i < 4; i++) { ring(s, b, i * 0.09, 1900 + i * 100, 0.04, 0.3); thump(s, b, i * 0.09, 300, 150, 0.03, 0.3); } // ratchets
      servo(s, b, 0.3, 200, 600, 0.4, 0.3);
      thump(s, b, 0.72, 140, 60, 0.15, 1); ring(s, b, 0.72, 400, 0.3, 0.3, [1, 2.1, 3.2]);
      [523, 784, 1046].forEach((f, i) => beep(s, b, 0.85 + i * 0.07, f, 0.5, 0.35, 'triangle'));
    },
  },
  round_start: {
    dur: 2.6, cat: 'stinger', level: 0.8, build(s, o) {
      const b = bus(s, o, 1.8, 0.5, 2.4, 1.8);
      const w = s.gain(1); wide(s, w, b, 17, 1);
      // brass-like horn swell: stacked saws with opening filter
      for (const [f, dt] of [[73.4, 0], [110, 4], [146.8, -4], [220, 6], [293.6, -3]]) {
        const x = s.osc('sawtooth', f, 0, 2.4, dt);
        const lp = s.bq('lowpass', 300, 2); lp.frequency.setValueAtTime(250, 0); lp.frequency.exponentialRampToValueAtTime(2400, 0.4); lp.frequency.exponentialRampToValueAtTime(600, 2.2);
        s.chain(x, lp, s.env(s.gain(0), 0, [[0.12, 0.3], [0.6, 0.22], [1.5, 0, 'lin']]), w);
      }
      thump(s, w, 0, 80, 30, 0.7, 1.4, 0.2);
      nz(s, w, 0, { type: 'lowpass', f: 5000, f1: 600, a: 0.001, d: 0.6, v: 0.5 }); // cymbal-ish wash
      nz(s, w, 0, { type: 'highpass', f: 6000, a: 0.001, d: 1.2, v: 0.25 });
    },
  },
  round_end: {
    dur: 2.2, cat: 'stinger', level: 0.6, build(s, o) {
      const b = bus(s, o, 0, 0.5, 2, 2.2, 0.7);
      [[293.7, 0], [440, 0.05], [587.3, 0.1], [740, 0.15]].forEach(([f, t]) => { const x = s.osc('triangle', f, t, 2.1); s.chain(x, s.ahr(t, 0.02, 0.5, 1.4, 0.3), b); beep(s, b, t, f * 2, 0.5, 0.06); });
      thump(s, b, 0, 110, 50, 0.3, 0.6);
    },
  },
  intermission: {
    dur: 2.6, cat: 'stinger', level: 0.5, build(s, o) {
      const b = bus(s, o, 0, 0.6, 2.4, 1.8, 0.8);
      [523.3, 659.3, 784, 987.8, 1174.7].forEach((f, i) => { ring(s, b, i * 0.12, f, 1.4, 0.35, [1, 2.0, 3.01, 4.2], 0.002); });
    },
  },
  boss_warning: {
    dur: 3.2, cat: 'stinger', level: 0.95, duck: 1, build(s, o) {
      const b = bus(s, o, 2.5, 0.5, 2.5, 1.6);
      const w = s.gain(1); wide(s, w, b, 19, 1);
      for (const t of [0, 1.3]) {
        for (const [f, dt] of [[55, 0], [55.4, 6], [82.4, -5], [110, 3]]) {
          const x = s.osc('sawtooth', f, t, t + 1.3, dt);
          const lp = s.bq('lowpass', 200, 3); lp.frequency.setValueAtTime(200, t); lp.frequency.exponentialRampToValueAtTime(1500, t + 0.25); lp.frequency.exponentialRampToValueAtTime(400, t + 1.1);
          s.chain(x, lp, s.env(s.gain(0), t, [[0.05, 0.4], [0.9, 0.3], [0.25, 0, 'lin']]), w);
        }
        thump(s, w, t, 60, 25, 0.9, 1.4, 0.3);
      }
    },
  },
  purchase: { dur: 0.7, cat: 'ui', level: 0.42, build(s, o) { const b = bus(s, o, 0, 0.25, 0.7, 4); ring(s, b, 0, 2093, 0.25, 0.5, [1, 2.0, 3.0], 0.001); ring(s, b, 0.08, 3136, 0.35, 0.5, [1, 2.0, 3.0], 0.001); nz(s, b, 0, { type: 'highpass', f: 5000, a: 0.0005, d: 0.02, v: 0.3 }); thump(s, b, 0, 300, 150, 0.04, 0.3); } },
  ui_click: { dur: 0.12, cat: 'ui', level: 0.32, build(s, o) { const b = bus(s, o); tone(s, b, 0, { type: 'triangle', f: 1800, f1: 1200, pd: 0.02, d: 0.03, v: 0.6 }); nz(s, b, 0, { type: 'highpass', f: 5000, a: 0.0004, d: 0.005, v: 0.5 }); } },
  ui_hover: { dur: 0.1, cat: 'ui', level: 0.14, gap: 0.04, build(s, o) { const b = bus(s, o); beep(s, b, 0, 2600, 0.035, 0.5, 'sine', 0.004); } },
  ui_back: { dur: 0.2, cat: 'ui', level: 0.32, build(s, o) { const b = bus(s, o); tone(s, b, 0, { type: 'triangle', f: 1300, f1: 700, pd: 0.06, d: 0.06, v: 0.6 }); nz(s, b, 0, { type: 'highpass', f: 4000, a: 0.0004, d: 0.005, v: 0.4 }); } },
  ui_error: { dur: 0.35, cat: 'ui', level: 0.28, build(s, o) { const b = bus(s, o, 1.4); const lp = s.bq('lowpass', 1600); lp.connect(b); tone(s, lp, 0, { type: 'square', f: 196, a: 0.003, hold: 0.07, d: 0.04, v: 0.5 }); tone(s, lp, 0.11, { type: 'square', f: 147, a: 0.003, hold: 0.1, d: 0.06, v: 0.5 }); } },
  terminal_open: {
    dur: 0.7, cat: 'ui', level: 0.4, build(s, o) {
      const b = bus(s, o, 0, 0.2, 0.6, 5);
      for (let i = 0; i < 6; i++) beep(s, b, i * 0.035, 900 + ((i * 7) % 5) * 300 + s.r(0, 100), 0.03, 0.35, 'square');
      beep(s, b, 0.23, 1568, 0.25, 0.5, 'triangle'); servo(s, b, 0, 200, 800, 0.2, 0.1);
      nz(s, b, 0, { type: 'bandpass', f: 3000, f1: 8000, q: 1, a: 0.05, d: 0.1, v: 0.15, sweep: 0.15 });
    },
  },
  credits: { dur: 0.3, cat: 'ui', level: 0.25, gap: 0.04, build(s, o) { const b = bus(s, o); ring(s, b, 0, 3520, 0.12, 0.6, [1, 2.0, 2.99], 0.001); beep(s, b, 0.03, 5274, 0.08, 0.3); } },
  xp_gain: { dur: 0.45, cat: 'ui', level: 0.22, gap: 0.04, build(s, o) { const b = bus(s, o, 0, 0.3, 0.6, 5); [1318, 1760, 2637].forEach((f, i) => beep(s, b, i * 0.04, f, 0.12, 0.5)); nz(s, b, 0, { type: 'bandpass', f: 8000, q: 2, a: 0.02, d: 0.12, v: 0.15 }); } },
  victory: {
    dur: 3.8, cat: 'stinger', level: 0.75, build(s, o) {
      const b = bus(s, o, 1.4, 0.5, 2.6, 1.6);
      const w = s.gain(1); wide(s, w, b, 15, 1);
      const chords = [[0, [261.6, 329.6, 392]], [0.35, [349.2, 440, 523.3]], [0.7, [392, 493.9, 587.3]], [1.05, [523.3, 659.3, 784, 1046.5]]];
      chords.forEach(([t, ns], ci) => ns.forEach((f) => {
        for (const dt of [-6, 6]) {
          const x = s.osc('sawtooth', f, t, 3.6, dt);
          const lp = s.bq('lowpass', 600, 1.5); lp.frequency.setValueAtTime(600, t); lp.frequency.exponentialRampToValueAtTime(3500, t + 0.08); lp.frequency.exponentialRampToValueAtTime(1200, t + 0.5);
          s.chain(x, lp, ci === 3 ? s.ahr(t, 0.03, 1.2, 1.3, 0.12) : s.ahr(t, 0.02, 0.25, 0.1, 0.12), w);
        }
      }));
      thump(s, w, 1.05, 80, 30, 0.8, 1.4, 0.2); nz(s, w, 1.05, { type: 'highpass', f: 5000, a: 0.002, d: 1.6, v: 0.3 });
      for (const t of [0, 0.35, 0.7]) thump(s, w, t, 120, 50, 0.15, 0.6);
    },
  },
  defeat: {
    dur: 4.0, cat: 'stinger', level: 0.7, build(s, o) {
      const b = bus(s, o, 1.2, 0.55, 3, 1.3);
      const chords = [[0, [220, 261.6, 329.6]], [0.9, [207.7, 246.9, 311.1]], [1.8, [174.6, 220, 261.6, 110]]];
      chords.forEach(([t, ns], ci) => ns.forEach((f) => {
        const x = s.osc('sawtooth', f, t, 3.9, 5); const y = s.osc('sawtooth', f, t, 3.9, -5);
        s.chain(s.mix(x, y), s.bq('lowpass', 900, 1), ci === 2 ? s.ahr(t, 0.2, 0.8, 1.6, 0.12) : s.ahr(t, 0.15, 0.6, 0.25, 0.12), b);
      }));
      thump(s, b, 0, 60, 26, 1, 1.4, 0.4); thump(s, b, 1.8, 55, 24, 1.2, 1.4, 0.4);
    },
  },
  countdown_tick: { dur: 0.25, cat: 'ui', level: 0.38, build(s, o) { const b = bus(s, o, 0, 0.15, 0.4, 6); beep(s, b, 0, 1760, 0.06, 0.6, 'triangle'); ring(s, b, 0, 3520, 0.03, 0.25, [1, 2.7]); } },
};

// ================================================================== loops (seamless)
// All periodic components use frequencies that are integer multiples of 1/dur so the
// crossfaded loop seam is phase-coherent.
const LOOPS = {
  drone_buzz: {
    dur: 2, loop: true, level: 0.45, ref: 6, build(s, o, T) {
      const b = bus(s, o, 1.6);
      const rot = s.mix(s.osc('sawtooth', 118, 0, T), s.osc('sawtooth', 177, 0, T, 0));
      const am = s.gain(0.55); s.chain(s.osc('sine', 32, 0, T), s.gain(0.45), am.gain); // blade chop
      s.chain(rot, s.bq('bandpass', 900, 1.6), am, b);
      const wh = s.osc('sine', 1416, 0, T); s.lfo(wh.frequency, 0.5, 18, 0, T); s.chain(wh, s.gain(0.08), b); // motor whine
      const n = s.noise('white', 0, T); const am2 = s.gain(0.3); s.chain(s.osc('sine', 32, 0, T), s.gain(0.25), am2.gain);
      s.chain(n, s.bq('bandpass', 2400, 1.2), am2, b);
    },
  },
  tank_engine: {
    dur: 2, loop: true, level: 0.6, ref: 10, build(s, o, T) {
      const b = bus(s, o, 2.6);
      const eng = s.mix(s.osc('sawtooth', 36, 0, T), s.osc('square', 54, 0, T));
      const am = s.gain(0.6); s.chain(s.osc('sine', 6, 0, T), s.gain(0.35), am.gain); // chug
      s.chain(eng, s.bq('lowpass', 320, 2), am, b);
      s.chain(s.noise('brown', 0, T), s.bq('lowpass', 220), s.gain(0.9), b);
      s.chain(s.osc('sine', 880, 0, T), s.gain(0.025), b); // turbine whine
      for (let t = 0; t < T; t += 0.25) { ring(s, b, t + 0.01, 420 * s.j(0.08), 0.08, 0.12, [1, 2.3, 3.7]); nz(s, b, t + 0.01, { kind: 'grit', type: 'bandpass', f: 1200, a: 0.002, d: 0.06, v: 0.25 }); } // treads
    },
  },
  low_health: {
    dur: 1.6, loop: true, level: 0.55, cat: 'loop', build(s, o, T) {
      const b = bus(s, o, 1.3);
      const lp = s.bq('lowpass', 200, 1); lp.connect(b);
      for (let t = 0; t < T; t += 0.8) { thump(s, lp, t + 0.01, 72, 38, 0.16, 1, 0.08); thump(s, lp, t + 0.2, 64, 34, 0.18, 0.7, 0.08); }
      s.chain(s.noise('brown', 0, T), s.bq('lowpass', 120), s.gain(0.12), b); // blood rush
      s.chain(s.osc('sine', 3750, 0, T), s.gain(0.012), b); // faint tinnitus
    },
  },
  beacon_loop: {
    dur: 1, loop: true, level: 0.4, ref: 6, build(s, o, T) {
      const b = bus(s, o, 0, 0.15, 0.6, 5);
      for (let t = 0; t < T; t += 1) { const lp = s.bq('lowpass', 4000); lp.connect(b); beep(s, lp, t + 0.01, 1760, 0.06, 0.6, 'square'); beep(s, b, t + 0.09, 2637, 0.05, 0.25, 'sine'); }
      const hum = s.mix(s.osc('sine', 220, 0, T), s.chain(s.osc('triangle', 440, 0, T), s.gain(0.3)));
      const tr = s.gain(0.15); s.chain(s.osc('sine', 4, 0, T), s.gain(0.08), tr.gain);
      s.chain(hum, tr, b);
      s.chain(s.noise('white', 0, T), s.bq('bandpass', 3000, 3), s.gain(0.03), b);
    },
  },
  drone_weld: {
    dur: 1.5, loop: true, level: 0.45, ref: 5, build(s, o, T) {
      const b = bus(s, o, 2);
      const n = s.noise('crackle', 0, T, 1.3); const g = s.gain(0); g.gain.setValueAtTime(0.5, 0);
      for (let t = 0; t < T; t += s.r(0.02, 0.06)) g.gain.linearRampToValueAtTime(s.r(0.2, 1.4), t);
      s.chain(n, s.bq('highpass', 1800, 0.6), s.gain(2), g, b);
      const sz = s.noise('white', 0, T); const g2 = s.gain(0); g2.gain.setValueAtTime(0.1, 0);
      for (let t = 0; t < T; t += s.r(0.03, 0.09)) g2.gain.linearRampToValueAtTime(s.r(0.03, 0.18), t);
      s.chain(sz, s.bq('highpass', 6000, 0.7), g2, b);
      s.chain(s.osc('square', 100, 0, T), s.bq('lowpass', 400), s.gain(0.025), b); // arc hum
    },
  },
};


// ================================================================== towers (field-upgradeable deployables)
const TOWER_SFX = {
  turret_fire_minigun: { dur: 0.3, cat: 'weapon', level: 0.6, gap: 0.03, build(s, o) { const w = gun(s, o, { bodyF: 1500, bodyD: 0.035, crackF: 3600, crackD: 0.007, thumpF0: 210, thumpF1: 100, thumpD: 0.04, thump: 0.45, tailD: 0.14, tail: 0.18, drive: 3.2, verb: 0.12 }); tone(s, w, 0, { type: 'square', f: 140, d: 0.03, v: 0.15 }); } },
  turret_fire_cannon: { dur: 1.4, cat: 'weapon', level: 0.95, build: (s, o) => gun(s, o, { bodyF: 650, bodyD: 0.16, crackF: 2200, thumpF0: 110, thumpF1: 32, thumpD: 0.3, thump: 1.5, tailD: 0.9, tail: 0.6, tailF: 1200, drive: 2.6, mech: 0.25, mechF: 1500, mechT: 0.12, verb: 0.4, verbT: 1.8 }) },
  turret_fire_howitzer: {
    dur: 2.4, cat: 'boom', level: 0.9, build(s, o) {
      const b = bus(s, o, 2.4, 0.5, 2.2, 2);
      const w = s.gain(1); wide(s, w, b, 15, 1);
      thump(s, w, 0, 85, 24, 0.6, 1.8, 0.2);
      nz(s, w, 0, { type: 'lowpass', f: 2600, f1: 220, a: 0.001, d: 0.35, v: 1.1 });
      nz(s, w, 0.01, { kind: 'brown', type: 'lowpass', f: 300, a: 0.03, hold: 0.2, d: 1.2, v: 1.1 });
      ring(s, w, 0.08, 420, 0.4, 0.12, [1, 2.1, 3.3]);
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
  gunship_cannon: { dur: 1.8, cat: 'boom', level: 0.8, build: (s, o) => gun(s, o, { bodyF: 500, bodyD: 0.18, crackF: 1800, thumpF0: 90, thumpF1: 28, thumpD: 0.35, thump: 1.6, tailD: 1.2, tail: 0.7, tailF: 900, drive: 2.8, verb: 0.55, verbT: 2.2, verbD: 2 }) },
  vehicle_ram: { dur: 0.8, cat: 'impact', level: 0.7, build(s, o) { const b = bus(s, o, 2.2, 0.2, 0.7, 4); thump(s, b, 0, 140, 45, 0.18, 1.3); ring(s, b, 0, s.r(300, 420), 0.35, 0.6, [1, 1.9, 2.8, 4.3]); nz(s, b, 0, { kind: 'grit', type: 'bandpass', f: 1600, a: 0.001, d: 0.18, v: 1.4 }); } },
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


