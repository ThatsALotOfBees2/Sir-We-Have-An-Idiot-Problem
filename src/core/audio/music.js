// Procedural music: a tempo-synced, look-ahead step sequencer (16ths) with sampled
// drums (pre-rendered by the SFX library from DRUM_RECIPES) and live synth voices
// (bass, pads, arps, lead, brass stabs). Tracks crossfade.
//
//   const music = createMusic(ac, destNode, getSample);   // getSample(name) -> AudioBuffer|null
//   music.play('combat', {map: 'rust_canyon', fade: 2}); music.stop(1.5); music.setIntensity(0..1)
//   renderTrackOffline(track, seconds) -> Promise<AudioBuffer>   (tests)
import { mtof, driveCurve, reverbIR } from './dsp.js';

// ------------------------------------------------------------------ drum samples (rendered offline)
const D = (dur, level, build) => ({ dur, level, variants: 2, cat: 'music', build });
const tone = (s, dest, t, type, f, f1, pd, a, d, v) => {
  const o = s.osc(type, f, t, t + a + d * 1.6 + 0.02); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + pd);
  const g = s.perc(t, a, v, d); s.chain(o, g, dest); return g;
};
const noise = (s, dest, t, kind, type, f, q, a, d, v) => { const n = s.noise(kind, t, t + a + d * 1.6 + 0.02); s.chain(n, s.bq(type, f, q), s.perc(t, a, v, d), dest); };
const metalHat = (s, dest, t, d, v) => {
  // 6 detuned squares (classic metallic hat) through highpass
  const m = s.gain(0.25);
  for (const f of [205.3, 304.4, 369.6, 522.7, 540, 800]) s.osc('square', f * 2, t, t + d * 1.6 + 0.02).connect(m);
  s.chain(m, s.bq('highpass', 7000, 0.8), s.perc(t, 0.0008, v, d), dest);
  noise(s, dest, t, 'white', 'highpass', 9000, 0.7, 0.0008, d * 0.8, v * 0.6);
};
export const DRUM_RECIPES = {
  mus_kick: D(0.5, 0.95, (s, o) => {
    const sh = s.softSat(1.9, 0.14); sh.connect(o);
    tone(s, sh, 0, 'sine', 165, 44, 0.068, 0.0008, 0.34, 1.05);
    tone(s, sh, 0, 'triangle', 260, 72, 0.025, 0.0005, 0.045, 0.32);
    noise(s, o, 0, 'blast', 'bandpass', 3200, 0.9, 0.0004, 0.008, 0.44);
  }),
  mus_kick_heavy: D(0.8, 1.0, (s, o) => {
    const sh = s.softSat(3.4, 0.18); sh.connect(o);
    s.nwave(sh, 0, { dur: 0.006, peak: 0.85, negRatio: 0.35, drive: 1.6, gain: 0.38 });
    tone(s, sh, 0, 'sine', 142, 36, 0.088, 0.0008, 0.54, 1.25);
    tone(s, sh, 0, 'triangle', 280, 58, 0.04, 0.001, 0.06, 0.42);
    noise(s, o, 0, 'blast', 'bandpass', 2400, 1.0, 0.0005, 0.012, 0.52);
  }),
  mus_snare: D(0.5, 0.78, (s, o) => {
    const sh = s.softSat(1.5, 0.1); sh.connect(o);
    tone(s, sh, 0, 'triangle', 215, 148, 0.045, 0.0008, 0.095, 0.78);
    s.modal(sh, 0, { freqs: [360, 680, 1180], decays: [0.06, 0.04, 0.025], gains: [0.22, 0.15, 0.1], excDur: 0.003, q: 16 });
    noise(s, sh, 0, 'blast', 'bandpass', 3300, 0.75, 0.0008, 0.19, 1.05);
    noise(s, o, 0, 'white', 'highpass', 7200, 0.7, 0.0008, 0.11, 0.42);
  }),
  mus_clap: D(0.5, 0.65, (s, o) => { for (const t of [0, 0.011, 0.022]) noise(s, o, t, 'white', 'bandpass', 1500, 1.4, 0.001, 0.012, 1); noise(s, o, 0.03, 'white', 'bandpass', 1400, 1.2, 0.001, 0.2, 1); }),
  mus_hat: D(0.12, 0.35, (s, o) => metalHat(s, o, 0, 0.045, 1)),
  mus_ohat: D(0.5, 0.32, (s, o) => metalHat(s, o, 0, 0.32, 1)),
  mus_shaker: D(0.15, 0.22, (s, o) => noise(s, o, 0.005, 'white', 'bandpass', 7500, 1.2, 0.012, 0.05, 1)),
  mus_tom: D(0.8, 0.82, (s, o) => {
    const sh = s.softSat(1.9, 0.12); sh.connect(o);
    tone(s, sh, 0, 'sine', 124, 66, 0.14, 0.001, 0.45, 1.05);
    tone(s, sh, 0, 'triangle', 220, 118, 0.04, 0.0008, 0.08, 0.34);
    noise(s, o, 0, 'pink', 'lowpass', 1300, 0.75, 0.001, 0.055, 0.36);
  }),
  mus_rim: D(0.15, 0.4, (s, o) => { tone(s, o, 0, 'triangle', 1700, 0, 0, 0.0005, 0.06, 1); noise(s, o, 0, 'white', 'bandpass', 3000, 3, 0.0005, 0.03, 0.6); }),
  mus_perc: D(0.4, 0.4, (s, o) => { [1, 2.76, 5.4].forEach((r, i) => tone(s, o, 0, 'sine', 820 * r, 0, 0, 0.0008, 0.18 / (1 + i), 1 / (1 + i))); }),
  mus_crash: D(2.2, 0.38, (s, o) => { metalHat(s, o, 0, 1.6, 0.6); noise(s, o, 0, 'white', 'bandpass', 5000, 0.5, 0.002, 1.8, 1); }),
  mus_impact: D(3.0, 0.92, (s, o) => {
    const sh = s.softSat(2.3, 0.2); sh.connect(o);
    s.verb(sh, o, 0.6, 2.5, 1.5, 0.42);
    s.nwave(sh, 0, { dur: 0.015, peak: 1.0, negRatio: 0.45, drive: 2.2, gain: 0.65 });
    tone(s, sh, 0, 'sine', 92, 26, 0.32, 0.0015, 1.4, 1.35);
    noise(s, sh, 0, 'brown', 'lowpass', 420, 0.7, 0.005, 1.25, 1.05);
    noise(s, sh, 0, 'blast', 'lowpass', 2800, 0.7, 0.001, 0.26, 0.48);
  }),
};
const LANES = { k: 'mus_kick', K: 'mus_kick_heavy', s: 'mus_snare', c: 'mus_clap', h: 'mus_hat', H: 'mus_ohat', z: 'mus_shaker', t: 'mus_tom', r: 'mus_rim', p: 'mus_perc', C: 'mus_crash', I: 'mus_impact' };
const VEL = { x: 1, X: 1.25, o: 0.7, g: 0.35, '.': 0, '-': 0 };

// ------------------------------------------------------------------ scales / tracks
const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10],
  major: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11], harmonic: [0, 2, 3, 5, 7, 8, 11],
};
// Note grammar for bass/arp lanes (one char per 16th): digit = scale steps above the
// chord root ('7' = octave, 'o' = octave too, '9' = third up an octave), '-' = tie, '.' = rest.
// Lead phrases: [[step, absolute scale degree, length in steps, vel?], ...] over `bars`.
const TRACKS = {
  menu: {
    bpm: 94, root: 36, scale: 'phrygian', swing: 0,
    mix: { drums: 0.62, bass: 0.52, pad: 0.24, arp: 0.16, lead: 0.14, stab: 0.18 },
    send: { delay: 0.34, verb: 0.58 }, delayBeats: 0.75, feedback: 0.38,
    bassP: { cut: 175, env: 420, q: 2.2, drive: 2.4, sub: 0.88, decay: 0.9, reese: true },
    padP: { cut: 980, attack: 1.4, release: 2.2, detune: 11, seventh: false, oct: 1 },
    arpP: { type: 'sawtooth', oct: 1, cut: 820, decay: 0.13 },
    leadP: { type: 'sawtooth', oct: 2, cut: 1250, vib: 4.2, glide: 0.06 },
    stabP: { cut: 1650, decay: 0.65, oct: 1 },
    sections: {
      intro: {
        bars: 4, prog: [0, 0, 5, 6], pad: 1,
        I: ['x...............', '................', '................', '................'],
        t: 'x.......o.......',
        bass: '0---------------',
        arp: '0...0...0..0....',
      },
      A: {
        bars: 8, prog: [0, 0, 5, 5, 1, 1, 6, 4], pad: 1,
        K: 'x.........o.....',
        t: ['..o.....g.......', '............o...'],
        r: '....g.......g...',
        h: '..g...g...g...g.',
        bass: '0---------------',
        arp: '0...0...0..0..4.',
        stab: ['x...............', '................', '................', '................', 'x...............', '................', '................', '................'],
      },
      B: {
        bars: 8, prog: [0, 0, 5, 5, 1, 1, 6, 4], pad: 1,
        I: ['x...............', '................', '................', '................', '................', '................', '................', '................'],
        K: 'x.........o.....',
        t: ['..o.....g...o...', '......o.....g...'],
        r: '....g.......g...',
        h: '..g...g...g...g.',
        z: 'g.g.g.g.g.g.g.g.',
        bass: '0-------0---0---',
        arp: '0..0..0.0..0..4.',
        stab: ['x...............', '................', '................', '................', 'x...............', '................', '................', '................'],
        lead: {
          bars: 8,
          notes: [
            [0, 7, 14], [16, 8, 12], [28, 7, 4],
            [32, 5, 14], [48, 4, 12], [60, 1, 4],
            [64, 8, 14], [80, 7, 12], [92, 5, 4],
            [96, 6, 12], [112, 4, 16],
          ],
        },
      },
    },
    order: ['intro', 'A', 'B'], loopFrom: 1,
  },
  combat: {
    bpm: 128, root: 40, scale: 'minor', swing: 0,
    mix: { drums: 0.85, bass: 0.5, pad: 0.13, arp: 0.1, lead: 0.11, stab: 0.13 },
    send: { delay: 0.22, verb: 0.3 }, delayBeats: 0.75, feedback: 0.35,
    bassP: { cut: 260, env: 1900, q: 7, drive: 2.2, sub: 0.6, decay: 0.16 },
    padP: { cut: 1500, attack: 0.5, release: 0.9, detune: 12, seventh: false, oct: 1 },
    arpP: { type: 'square', oct: 3, cut: 2600, decay: 0.09 },
    leadP: { type: 'sawtooth', oct: 2, cut: 2200, vib: 5.5, glide: 0.03 },
    stabP: { cut: 2600, decay: 0.25, oct: 1 },
    sections: {
      intro: { bars: 2, prog: [0], k: 'x...x...x...x...', h: '..x...x...x...x.', bass: '0.0.0.0.0.0.0.0.', fill: { s: '........x.x.xxxx', C: '...............' } },
      A: {
        bars: 8, prog: [0, 0, 5, 5, 3, 3, 6, 6], pad: 1, C: ['x...............', '................'],
        k: 'x...x...x...x.o.', s: '....x.......x...', h: 'xgxgxgxgxgxgxgxg', H: '..............o.', bass: '0.07.0.00.07.0.4',
        fill: { s: '....x.......x.xx', k: 'x...x...x.x.x...' },
      },
      B: {
        bars: 8, prog: [0, 0, 5, 5, 6, 6, 4, 4], pad: 1, C: ['x...............', '................'],
        k: 'x...x...x...x.o.', s: '....x.......x...', h: 'xgxgxgxgxgxgxgxg', p: '...o......o...o.', bass: '0707070707070747', arp: '0247424702474247', stab: 'x.......x.....x.',
        lead: { bars: 4, notes: [[0, 7, 6], [6, 8, 2], [8, 7, 4], [12, 4, 4], [16, 5, 6], [22, 4, 2], [24, 2, 8], [32, 7, 6], [38, 9, 2], [40, 10, 4], [44, 9, 4], [48, 8, 8], [56, 6, 8]] },
        fill: { s: 'x.x.x.x.xxxxxxxx', k: 'x...x...x...x...' },
      },
      A2: {
        bars: 8, prog: [0, 0, 5, 5, 3, 3, 6, 6], pad: 1, C: ['x...............', '................'],
        k: 'x...x...x..xx...', s: '....x.......x...', h: 'xgxgxgxgxgxgxgxg', H: '..o...o...o...o.', bass: '0.07.0.00.07.0.4', arp: '0.4.7.4.0.4.7.9.',
        fill: { s: '....x...x.x.xxxx' },
      },
      brk: {
        bars: 4, prog: [5, 6, 0, 0], pad: 1, h: 'g.g.g.g.g.g.g.g.', bass: '0-------0-------', arp: '0247424702474247', k: ['................', '................', 'x.......x.......', 'x...x...x...x...'],
        fill: { s: 'x...x...x.x.xxxx', k: 'x...x...x...x...' },
      },
    },
    order: ['intro', 'A', 'B', 'A2', 'brk', 'B'], loopFrom: 1,
  },
  boss: {
    bpm: 148, root: 36, scale: 'phrygian', swing: 0,
    mix: { drums: 0.8, bass: 0.45, pad: 0.12, arp: 0.08, lead: 0.12, stab: 0.16 },
    send: { delay: 0.15, verb: 0.3 }, delayBeats: 0.5, feedback: 0.3,
    bassP: { cut: 200, env: 1400, q: 5, drive: 4, sub: 0.9, decay: 0.12 },
    padP: { cut: 900, attack: 0.4, release: 0.8, detune: 15, seventh: false, oct: 1 },
    arpP: { type: 'sawtooth', oct: 3, cut: 1800, decay: 0.07 },
    leadP: { type: 'sawtooth', oct: 2, cut: 1600, vib: 6, glide: 0.04 },
    stabP: { cut: 1800, decay: 0.35, oct: 1 },
    sections: {
      intro: { bars: 2, prog: [0], I: 'x...............', t: 'x...x...x...x...', stab: 'x.......x.......', bass: '0---------------', fill: { t: 'x...x...x.x.xxxx' } },
      A: {
        bars: 8, prog: [0, 0, 1, 1, 0, 0, 6, 5], pad: 1, C: ['x...............', '................'],
        K: 'x.x...x.x.x...x.', s: '........x.......', c: '........x.......', h: 'x.x.x.x.x.x.x.x.', bass: '0.0.000.0.0.0707', stab: 'x...............',
        fill: { t: '........x.x.xxxx', K: 'x.x...x.........' },
      },
      B: {
        bars: 8, prog: [0, 0, 1, 1, 6, 6, 5, 4], pad: 1, C: ['x...............', '................'],
        K: 'x.xxx.x.x.xxx.x.', s: '....x.......x...', h: 'xgxgxgxgxgxgxgxg', bass: '0000000000000707', arp: '0101010101010101', stab: 'x.....x.........',
        lead: { bars: 4, notes: [[0, 7, 12], [12, 8, 4], [16, 7, 8], [24, 5, 8], [32, 4, 12], [44, 5, 4], [48, 4, 4], [52, 3, 4], [56, 1, 8]] },
        fill: { s: 'x.x.x.x.xxxxxxxx', t: '........x.x.x.x.' },
      },
      brk: {
        bars: 4, prog: [0, 1, 0, 6], pad: 1, t: 'x..x..x.x..x..x.', I: ['x...............', '................'], bass: '0-------0-------', stab: 'x...............', h: 'g.g.g.g.g.g.g.g.',
        fill: { K: 'x.x.x.x.xxxxxxxx', s: '........x.x.xxxx' },
      },
    },
    order: ['intro', 'A', 'B', 'brk', 'B', 'A'], loopFrom: 1,
  },
  intermission: {
    bpm: 80, root: 41, scale: 'major', swing: 0.08,
    mix: { drums: 0.45, bass: 0.3, pad: 0.17, arp: 0.12, lead: 0.1, stab: 0 },
    send: { delay: 0.4, verb: 0.55 }, delayBeats: 0.75, feedback: 0.45,
    bassP: { cut: 220, env: 300, q: 1, drive: 0, sub: 0.8, decay: 1 },
    padP: { cut: 1400, attack: 1.0, release: 1.5, detune: 7, seventh: true, oct: 1 },
    arpP: { type: 'triangle', oct: 3, cut: 3500, decay: 0.3 },
    leadP: { type: 'triangle', oct: 4, cut: 4000, vib: 4.5, glide: 0 },
    sections: {
      A: { bars: 8, prog: [0, 0, 3, 3, 5, 5, 4, 4], pad: 1, bass: '0-------4-------', arp: '0...4...7...4...', z: 'g.gg.gg.g.gg.gg.', k: 'o...............', r: '........g.......' },
      B: {
        bars: 8, prog: [0, 0, 3, 3, 5, 5, 4, 4], pad: 1, bass: '0-------4---2---', arp: '0.4.7.4.9.7.4.2.', z: 'g.gg.gg.g.gg.gg.', k: 'o.....o.........', r: '....g.......g...',
        lead: { bars: 8, notes: [[0, 4, 6], [6, 2, 2], [8, 4, 8], [16, 7, 12], [32, 5, 6], [38, 4, 2], [40, 2, 8], [48, 4, 14], [64, 4, 6], [70, 5, 2], [72, 7, 8], [80, 9, 10], [96, 8, 6], [102, 7, 2], [104, 6, 8], [112, 4, 14]] },
      },
    },
    order: ['A', 'B'], loopFrom: 0,
  },
  victory: {
    bpm: 108, root: 38, scale: 'major', swing: 0,
    mix: { drums: 0.75, bass: 0.4, pad: 0.16, arp: 0.08, lead: 0.15, stab: 0.17 },
    send: { delay: 0.25, verb: 0.5 }, delayBeats: 0.75, feedback: 0.35,
    bassP: { cut: 300, env: 900, q: 2, drive: 1, sub: 0.7, decay: 0.5 },
    padP: { cut: 1800, attack: 0.6, release: 1.4, detune: 9, seventh: false, oct: 1 },
    arpP: { type: 'triangle', oct: 3, cut: 3500, decay: 0.2 },
    leadP: { type: 'sawtooth', oct: 2, cut: 2600, vib: 5, glide: 0.02 },
    stabP: { cut: 3200, decay: 0.6, oct: 1 },
    sections: {
      fanfare: {
        bars: 4, prog: [0, 3, 4, 0], C: ['x...............', '................', '................', 'x...............'],
        k: 'x.......x...x...', s: '....x.......x...', stab: 'x.....x.x.......', bass: '0.......0...0...',
        lead: { bars: 4, notes: [[0, 7, 6], [6, 7, 2], [8, 9, 4], [12, 11, 4], [16, 10, 6], [22, 9, 2], [24, 10, 8], [32, 11, 6], [38, 12, 2], [40, 13, 4], [44, 11, 4], [48, 14, 16]] },
        fill: { s: 'x.x.x.x.xxxxxxxx' },
      },
      calm: { bars: 8, prog: [0, 0, 3, 3, 5, 5, 4, 4], pad: 1, bass: '0-------4-------', arp: '0.4.7.4.0.4.7.4.', k: 'o.......', z: 'g.g.g.g.g.g.g.g.' },
    },
    order: ['fanfare', 'calm'], loopFrom: 1,
  },
  defeat: {
    bpm: 64, root: 33, scale: 'minor', swing: 0,
    mix: { drums: 0.6, bass: 0.35, pad: 0.2, arp: 0.08, lead: 0.1, stab: 0 },
    send: { delay: 0.35, verb: 0.65 }, delayBeats: 1, feedback: 0.4,
    bassP: { cut: 160, env: 200, q: 1, drive: 0.5, sub: 0.9, decay: 1 },
    padP: { cut: 900, attack: 1.4, release: 2, detune: 10, seventh: false, oct: 1 },
    arpP: { type: 'triangle', oct: 3, cut: 2000, decay: 0.4 },
    leadP: { type: 'triangle', oct: 3, cut: 2000, vib: 4, glide: 0 },
    sections: {
      fall: {
        bars: 4, prog: [0, 6, 5, 4], pad: 1, I: ['x...............', '................', 'x...............', '................'], t: '........o.......', bass: '0---------------',
        lead: { bars: 4, notes: [[0, 11, 8], [8, 10, 8], [16, 9, 12], [28, 7, 4], [32, 8, 8], [40, 7, 8], [48, 6, 16]] },
      },
      drift: { bars: 8, prog: [0, 0, 5, 5, 3, 3, 4, 4], pad: 1, bass: '0---------------', arp: '0.......4.......', t: ['o...............', '................'] },
    },
    order: ['fall', 'drift'], loopFrom: 1,
  },
};
const MAP_ROOTS = [40, 38, 41, 43, 39, 36];
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }

// ------------------------------------------------------------------ instruments (live voices)
function bassNote(c, out, t, f, dur, vel, P, curve) {
  const o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = f;
  const o1b = P.reese ? c.createOscillator() : null;
  if (o1b) { o1.detune.value = -11; o1b.type = 'sawtooth'; o1b.frequency.value = f; o1b.detune.value = 11; }
  const o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 0.5;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = P.q;
  if (P.reese) {
    lp.frequency.setValueAtTime(P.cut * 0.8, t);
    lp.frequency.linearRampToValueAtTime(P.cut + P.env * vel * 0.65, t + Math.min(dur * 0.55, 1.4));
    lp.frequency.setTargetAtTime(P.cut * 0.85, t + Math.min(dur * 0.55, 1.4), 0.5);
  } else {
    lp.frequency.setValueAtTime(P.cut + P.env * vel, t);
    lp.frequency.setTargetAtTime(P.cut, t + 0.005, Math.max(0.02, Math.min(dur, P.decay) * 0.35));
  }
  const g = c.createGain(); const sg = c.createGain(); sg.gain.value = P.sub;
  const peak = (P.reese ? 0.38 : 0.5) * vel, rel = Math.min(0.08, dur * 0.3);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + (P.reese ? 0.04 : 0.006));
  g.gain.setValueAtTime(peak, t + Math.max(0.01, dur - rel)); g.gain.linearRampToValueAtTime(0, t + dur);
  o1.connect(lp);
  if (o1b) o1b.connect(lp);
  let last = lp;
  if (curve) { const w = c.createWaveShaper(); w.curve = curve; lp.connect(w); last = w; }
  last.connect(g); o2.connect(sg); sg.connect(g); g.connect(out);
  o1.start(t); if (o1b) o1b.start(t); o2.start(t);
  o1.stop(t + dur + 0.05); if (o1b) o1b.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
}
function padChord(c, out, t, freqs, dur, vel, P) {
  const lpL = c.createBiquadFilter(); lpL.type = 'lowpass'; lpL.Q.value = 0.8;
  lpL.frequency.setValueAtTime(P.cut * 0.6, t); lpL.frequency.linearRampToValueAtTime(P.cut, t + Math.min(dur, P.attack * 2));
  const lpR = c.createBiquadFilter(); lpR.type = 'lowpass'; lpR.Q.value = 0.8;
  lpR.frequency.setValueAtTime(P.cut * 0.55, t); lpR.frequency.linearRampToValueAtTime(P.cut * 1.05, t + Math.min(dur, P.attack * 2));
  const g = c.createGain(); const a = Math.min(P.attack, dur * 0.4);
  const peak = vel * 0.16 / Math.sqrt(freqs.length);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.setValueAtTime(peak, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + P.release);
  g.connect(out);
  if (c.createStereoPanner) {
    const pL = c.createStereoPanner(); pL.pan.value = -0.55;
    const pR = c.createStereoPanner(); pR.pan.value = 0.55;
    lpL.connect(pL); pL.connect(g);
    lpR.connect(pR); pR.connect(g);
  } else {
    lpL.connect(g); lpR.connect(g);
  }
  for (const f of freqs) {
    const oL = c.createOscillator(); oL.type = 'sawtooth'; oL.frequency.value = f; oL.detune.value = -P.detune;
    oL.connect(lpL); oL.start(t); oL.stop(t + dur + P.release + 0.05);
    const oR = c.createOscillator(); oR.type = 'sawtooth'; oR.frequency.value = f; oR.detune.value = P.detune;
    oR.connect(lpR); oR.start(t); oR.stop(t + dur + P.release + 0.05);
  }
}
function pluck(c, out, t, f, vel, P) {
  const o = c.createOscillator(); o.type = P.type; o.frequency.value = f;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 3;
  lp.frequency.setValueAtTime(P.cut * 1.6, t); lp.frequency.setTargetAtTime(P.cut * 0.3, t, P.decay * 0.5);
  const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.4 * vel, t + 0.003); g.gain.setTargetAtTime(0, t + 0.003, P.decay / 3);
  o.connect(lp); lp.connect(g); g.connect(out); o.start(t); o.stop(t + P.decay * 2.5 + 0.05);
}
function leadNote(c, out, t, f, dur, vel, P, prevF) {
  const o = c.createOscillator(); o.type = P.type;
  if (prevF && P.glide) { o.frequency.setValueAtTime(prevF, t); o.frequency.exponentialRampToValueAtTime(f, t + P.glide); } else o.frequency.setValueAtTime(f, t);
  const o2 = c.createOscillator(); o2.type = P.type === 'sawtooth' ? 'square' : 'sine'; o2.frequency.value = f * 1.002;
  // delayed vibrato
  const lfo = c.createOscillator(); lfo.frequency.value = P.vib; const lg = c.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.008, t + Math.min(0.4, dur));
  lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.5; lp.frequency.setValueAtTime(P.cut * 0.5, t); lp.frequency.linearRampToValueAtTime(P.cut, t + 0.08);
  const g = c.createGain(); const peak = 0.25 * vel;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + 0.03); g.gain.setTargetAtTime(peak * 0.75, t + 0.03, 0.2);
  g.gain.setTargetAtTime(0, t + dur, 0.08);
  const g2 = c.createGain(); g2.gain.value = 0.35;
  o.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(out);
  const end = t + dur + 0.5;
  o.start(t); o2.start(t); lfo.start(t); o.stop(end); o2.stop(end); lfo.stop(end);
}
function stab(c, out, t, freqs, vel, P) {
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2;
  lp.frequency.setValueAtTime(400, t); lp.frequency.exponentialRampToValueAtTime(P.cut, t + 0.04); lp.frequency.setTargetAtTime(500, t + 0.04, P.decay * 0.5);
  const g = c.createGain(); const peak = 0.3 * vel / Math.sqrt(freqs.length);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + 0.012); g.gain.setTargetAtTime(0, t + 0.05, P.decay * 0.6);
  lp.connect(g); g.connect(out);
  for (const f of freqs) for (const dt of [-10, 0, 10]) {
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = dt; o.connect(lp); o.start(t); o.stop(t + P.decay * 3 + 0.1);
  }
}

// ------------------------------------------------------------------ sequencer core
function prepareTrack(def) {
  for (const sec of Object.values(def.sections)) {
    if (sec.lead && !sec._leadMap) {
      sec._leadMap = new Map();
      for (const n of sec.lead.notes) sec._leadMap.set(n[0], n);
    }
  }
  return def;
}
function laneChar(pat, bar, step) {
  if (!pat) return '.';
  const p = Array.isArray(pat) ? pat[bar % pat.length] : pat;
  return p[step % p.length] || '.';
}

// A playing track instance: schedules into its own gain node.
class TrackPlayer {
  constructor(c, def, out, sends, getSample, opts = {}) {
    this.c = c; this.def = prepareTrack(def); this.getSample = getSample;
    this.root = opts.root ?? def.root;
    this.scale = SCALES[def.scale] || SCALES.minor;
    this.stepDur = 60 / def.bpm / 4;
    this.gain = c.createGain(); this.gain.gain.value = 0;
    this.gain.connect(out);
    this.dly = c.createGain(); this.dly.gain.value = def.send.delay; this.gain.connect(this.dly); this.dly.connect(sends.delay);
    this.vrb = c.createGain(); this.vrb.gain.value = def.send.verb; this.gain.connect(this.vrb); this.vrb.connect(sends.verb);
    // instrument buses
    const bus = (v) => { const g = c.createGain(); g.gain.value = v; g.connect(this.gain); return g; };
    this.bus = { drums: bus(def.mix.drums), bass: bus(def.mix.bass), pad: bus(def.mix.pad), arp: bus(def.mix.arp), lead: bus(def.mix.lead), stab: bus(def.mix.stab || 0) };
    this.curve = def.bassP.drive ? driveCurve(def.bassP.drive) : null;
    this.secIdx = 0; this.barInSec = 0; this.step = 0;
    this.nextTime = 0; this.prevChord = null; this.prevLeadF = 0; this.intensity = opts.intensity ?? 1;
    this.stopAt = Infinity;
  }
  start(t, fade) {
    this.nextTime = t + 0.05;
    const g = this.gain.gain; g.cancelScheduledValues(t); g.setValueAtTime(0, t); g.linearRampToValueAtTime(1, t + Math.max(0.05, fade));
  }
  fadeOut(t, fade) {
    const g = this.gain.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + Math.max(0.05, fade));
    this.stopAt = t + fade + 0.3;
  }
  dispose() { try { this.gain.disconnect(); this.dly.disconnect(); this.vrb.disconnect(); } catch { /* ignore */ } }
  section() { const d = this.def; return d.sections[d.order[this.secIdx]]; }
  midi(deg, oct) { const s = this.scale; const o = Math.floor(deg / 7); const i = ((deg % 7) + 7) % 7; return this.root + 12 * (oct + o) + s[i]; }
  chordFreqs(deg, oct, seventh) { const ns = [deg, deg + 2, deg + 4]; if (seventh) ns.push(deg + 6); return ns.map((d) => mtof(this.midi(d, oct))); }

  scheduleUntil(tEnd) {
    let guard = 0;
    while (this.nextTime < tEnd && guard++ < 20000) {
      this.scheduleStep(this.nextTime);
      this.advance();
    }
  }
  advance() {
    const swing = this.def.swing || 0;
    this.nextTime += this.stepDur * (this.step % 2 === 0 ? 1 + swing : 1 - swing);
    this.step++;
    if (this.step >= 16) {
      this.step = 0; this.barInSec++;
      if (this.barInSec >= this.section().bars) {
        this.barInSec = 0; this.secIdx++;
        if (this.secIdx >= this.def.order.length) this.secIdx = this.def.loopFrom || 0;
      }
    }
  }
  scheduleStep(t) {
    const c = this.c, d = this.def, sec = this.section(), bar = this.barInSec, st = this.step;
    const isFillBar = sec.fill && bar === sec.bars - 1;
    const chordDeg = sec.prog[bar % sec.prog.length];
    const I = this.intensity;
    // drums
    for (const lane in LANES) {
      const pat = isFillBar && sec.fill[lane] !== undefined ? sec.fill[lane] : sec[lane];
      const ch = laneChar(pat, bar, st);
      let v = VEL[ch] || 0;
      if (!v) continue;
      if ((lane === 'h' || lane === 'z') && ch === 'g' && I < 0.5) continue;
      const buf = this.getSample(LANES[lane]);
      if (!buf) continue;
      const src = c.createBufferSource(); src.buffer = buf;
      src.playbackRate.value = lane === 't' ? 0.85 + (st % 4) * 0.06 : 1;
      const g = c.createGain(); g.gain.value = v * (0.92 + Math.random() * 0.16);
      src.connect(g); g.connect(this.bus.drums); src.start(t);
      src.onended = () => g.disconnect();
    }
    // bass
    const bc = laneChar(sec.bass, bar, st);
    if (bc !== '.' && bc !== '-') {
      let len = 1; const bp = Array.isArray(sec.bass) ? sec.bass[bar % sec.bass.length] : sec.bass;
      while (st + len < 16 && bp[st + len] === '-') len++;
      const off = bc === 'o' ? 7 : +bc;
      const f = mtof(this.midi(chordDeg + off, 0));
      bassNote(c, this.bus.bass, t, f, Math.max(0.06, len * this.stepDur * 0.92), st % 4 === 0 ? 1 : 0.8, d.bassP, this.curve);
    }
    // pad: start a chord when it changes (or at section start), hold until it changes
    if (sec.pad && st === 0) {
      if (chordDeg !== this.prevChord || bar === 0) {
        let n = 1; while (bar + n < sec.bars && sec.prog[(bar + n) % sec.prog.length] === chordDeg) n++;
        padChord(c, this.bus.pad, t, this.chordFreqs(chordDeg, d.padP.oct, d.padP.seventh), n * 16 * this.stepDur, 1, d.padP);
      }
    }
    if (st === 0) this.prevChord = sec.pad ? chordDeg : null;
    // arp
    const ac = laneChar(sec.arp, bar, st);
    if (ac !== '.' && ac !== '-') {
      const off = ac === 'o' ? 7 : +ac;
      pluck(c, this.bus.arp, t, mtof(this.midi(chordDeg + off, d.arpP.oct)), st % 4 === 0 ? 1 : 0.7, d.arpP);
    }
    // stabs (brass chords)
    if (d.stabP && laneChar(sec.stab, bar, st) === 'x') stab(c, this.bus.stab, t, this.chordFreqs(chordDeg, d.stabP.oct, false).concat([mtof(this.midi(chordDeg, d.stabP.oct - 1))]), 1, d.stabP);
    // lead phrase
    if (sec._leadMap) {
      const ph = (bar % sec.lead.bars) * 16 + st;
      const n = sec._leadMap.get(ph);
      if (n) {
        const f = mtof(this.midi(n[1], d.leadP.oct));
        leadNote(c, this.bus.lead, t, f, n[2] * this.stepDur, n[3] ?? 1, d.leadP, this.prevLeadF);
        this.prevLeadF = f;
      }
    }
  }
}

// music bus: glue compressor so dense sections never slam the master limiter
function makeOut(c, dest, level = 0.75) {
  const out = c.createGain(); out.gain.value = level;
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 3.5; comp.attack.value = 0.01; comp.release.value = 0.25;
  const lim = c.createDynamicsCompressor();
  lim.threshold.value = -4; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.1;
  out.connect(comp); comp.connect(lim); lim.connect(dest);
  return out;
}
function makeSends(c, dest) {
  const delay = c.createDelay(3); const fb = c.createGain(); const dlp = c.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2600;
  const din = c.createGain(); din.connect(delay); delay.connect(dlp); dlp.connect(fb); fb.connect(delay); dlp.connect(dest);
  const conv = c.createConvolver(); conv.normalize = false; conv.buffer = reverbIR(c, 3.2, 1.4, 0.5, 99);
  const vin = c.createGain(); vin.connect(conv); conv.connect(dest);
  return { delay: din, verb: vin, delayNode: delay, fb };
}

// ------------------------------------------------------------------ public: realtime music
export function createMusic(c, dest, getSample) {
  const out = makeOut(c, dest);
  const sends = makeSends(c, out);
  let current = null, currentName = null, currentKey = null;
  const fading = [];
  let timer = null;
  let intensity = 1;
  let lastMap = null; // combat key follows the map; 'combat' without opts reuses it

  function tick() {
    const now = c.currentTime;
    const ahead = (typeof document !== 'undefined' && document.hidden) ? 1.5 : 0.18;
    const all = current ? [current, ...fading] : fading;
    for (const p of all) {
      if (p.nextTime < now - 0.25) { // timer starved (tab hidden / jank): skip ahead instead of bursting
        while (p.nextTime < now) p.advance();
      }
      p.scheduleUntil(now + ahead);
    }
    for (let i = fading.length - 1; i >= 0; i--) if (now > fading[i].stopAt) { fading[i].dispose(); fading.splice(i, 1); }
    if (!current && !fading.length) { clearInterval(timer); timer = null; }
  }
  function ensureTimer() { if (!timer) timer = setInterval(tick, 25); }

  return {
    get track() { return currentName; },
    play(name, opts = {}) {
      const def = TRACKS[name];
      if (!def) return false;
      if (opts.map) lastMap = String(opts.map);
      const root = name === 'combat' && lastMap ? MAP_ROOTS[hashStr(lastMap) % MAP_ROOTS.length] : def.root;
      const key = `${name}|${root}`;
      if (current && currentKey === key) return true;
      const now = c.currentTime;
      const fade = opts.fade ?? (name === 'victory' || name === 'defeat' ? 0.6 : 2.0);
      if (current) { current.fadeOut(now, fade); fading.push(current); }
      current = new TrackPlayer(c, def, out, sends, getSample, { root, intensity });
      current.start(now, name === 'victory' || name === 'defeat' ? 0.3 : fade);
      sends.delayNode.delayTime.setTargetAtTime(Math.min(2.5, (60 / def.bpm) * def.delayBeats), now, 0.05);
      sends.fb.gain.setTargetAtTime(def.feedback, now, 0.05);
      currentName = name; currentKey = key;
      ensureTimer(); tick();
      return true;
    },
    stop(fade = 1.5) {
      if (!current) return;
      current.fadeOut(c.currentTime, fade); fading.push(current);
      current = null; currentName = null; currentKey = null;
    },
    setIntensity(x) { intensity = Math.max(0, Math.min(1, x)); if (current) current.intensity = intensity; },
    dispose() { clearInterval(timer); timer = null; for (const p of fading) p.dispose(); current?.dispose(); },
  };
}

// ------------------------------------------------------------------ public: offline render (tests)
export async function renderTrackOffline(name, seconds, getSample, sampleRate = 44100) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const c = new OAC(2, Math.ceil(seconds * sampleRate), sampleRate);
  const out = makeOut(c, c.destination);
  const def = TRACKS[name];
  const sends = makeSends(c, out);
  sends.delayNode.delayTime.value = (60 / def.bpm) * def.delayBeats; sends.fb.gain.value = def.feedback;
  const p = new TrackPlayer(c, def, out, sends, getSample, {});
  p.start(0, 0.05);
  p.scheduleUntil(seconds - 0.5);
  return c.startRendering();
}
export const TRACK_NAMES = Object.keys(TRACKS);
