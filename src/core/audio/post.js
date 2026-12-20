// Pure-JS post-processing for offline-rendered sounds (no DOM / WebAudio access), shared by
// the post-processing Web Worker (post.worker.js) and the main-thread fallback in render.js:
// algorithmic reverb, DC blocking, peak normalisation, silence trimming, loop crossfades.

// ------------------------------------------------------------------ algorithmic reverb (JS)
// Freeverb-style: 8 damped feedback combs + 4 allpasses per channel, stereo by offset
// delay lengths. Adds the reverb of mono `input` into outL / outR (first `len` samples).
const COMBS = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
const APS = [556, 441, 341, 225];
const VERB_NORM = new Map();
function reverbCore(input, outL, outR, len, sr, rt60, damp, gain) {
  const scale = sr / 44100;
  const pre = Math.floor(0.012 * sr);
  for (let ch = 0; ch < 2; ch++) {
    const out = ch ? outR : outL;
    const spread = ch * 23;
    const cb = [], cfb = [], cpos = [], cst = [];
    for (let i = 0; i < 8; i++) {
      const L = Math.max(1, Math.floor((COMBS[i] + spread) * scale));
      cb.push(new Float32Array(L)); cpos.push(0); cst.push(0);
      cfb.push(Math.pow(10, (-3 * L) / sr / rt60));
    }
    const ab = APS.map((a) => new Float32Array(Math.max(1, Math.floor((a + spread) * scale))));
    const apos = [0, 0, 0, 0];
    for (let n = 0; n < len; n++) {
      const x = n >= pre ? input[n - pre] : 0;
      let y = 0;
      for (let i = 0; i < 8; i++) {
        const b = cb[i], p = cpos[i];
        const o = b[p];
        cst[i] = o * (1 - damp) + cst[i] * damp;
        b[p] = x + cst[i] * cfb[i];
        cpos[i] = p + 1 === b.length ? 0 : p + 1;
        y += o;
      }
      for (let i = 0; i < 4; i++) { // true allpass, g = 0.5
        const b = ab[i], p = apos[i];
        const bo = b[p];
        const v = y + 0.5 * bo;
        y = bo - 0.5 * v;
        b[p] = v;
        apos[i] = p + 1 === b.length ? 0 : p + 1;
      }
      out[n] += y * gain;
    }
  }
}
// Adds the reverb of mono `input` to outL/outR. Calibrated so the impulse response energy
// per channel is ~0.3 (comparable to the convolver IRs used live), whatever the decay.
export function addReverb(input, outL, outR, len, sr, { time = 1.2, decay = 3, bright = 0.6 } = {}) {
  const rt60 = Math.max(0.2, Math.min(time * 1.1, 6.9 / Math.max(0.3, decay)));
  const damp = Math.min(0.7, Math.max(0.05, 0.08 + (1 - bright) * 0.4));
  const key = `${sr}|${rt60.toFixed(3)}|${damp.toFixed(3)}`;
  let g = VERB_NORM.get(key);
  if (g === undefined) {
    const n = Math.floor(sr * Math.min(4, rt60 * 1.5));
    const imp = new Float32Array(n); imp[0] = 1;
    const l = new Float32Array(n), r = new Float32Array(n);
    reverbCore(imp, l, r, n, sr, rt60, damp, 1);
    let e = 0; for (let i = 0; i < n; i++) e += l[i] * l[i];
    g = Math.sqrt(0.3 / Math.max(1e-9, e));
    VERB_NORM.set(key, g);
  }
  reverbCore(input, outL, outR, len, sr, rt60, damp, g);
}

// Stats over plain channel arrays
export function analyseArrays(chs, sampleRate) {
  let peak = 0, sum = 0, n = 0, last = 0, nan = false;
  for (const d of chs) {
    for (let i = 0; i < d.length; i++) {
      const v = d[i];
      if (v !== v) { nan = true; continue; }
      const a = v < 0 ? -v : v;
      if (a > peak) peak = a;
      sum += v * v; n++;
      if (a > 0.001) last = Math.max(last, i);
    }
  }
  return { peak, rms: Math.sqrt(sum / Math.max(1, n)), audible: last / sampleRate, duration: (chs[0]?.length || 0) / sampleRate, nan };
}

// job = {L, R, V|null, sr, level, loop, dur, xf, verbParams|null}  (L/R/V: Float32Array of the
// full render length, modified in place). Returns {L, R, stats} with trimmed/normalised arrays
// (or {L: null} when the render is silent / NaN).
export function finishArrays(job) {
  const { L, R, V, sr, level = 0.6, loop, dur, verbParams } = job;
  const len = L.length;
  if (verbParams && V) addReverb(V, L, R, len, sr, verbParams);
  // DC blocker (one-pole highpass ~18 Hz): pitch-dropping thumps and brown noise leave offset
  const k = 1 - (2 * Math.PI * 18) / sr;
  for (const d of [L, R]) { let x1 = 0, y1 = 0; for (let i = 0; i < len; i++) { const x = d[i]; y1 = x - x1 + k * y1; x1 = x; d[i] = y1; } }
  let peak = 0, nan = false;
  for (let i = 0; i < len; i++) {
    const a = Math.abs(L[i]), b = Math.abs(R[i]);
    if (a !== a || b !== b) { nan = true; continue; }
    if (a > peak) peak = a;
    if (b > peak) peak = b;
  }
  if (nan || peak < 1e-5) return { L: null, R: null, stats: { peak, nan, silent: true, audible: 0, rms: 0 } };
  const g = level / peak;
  let oL, oR;
  if (loop) {
    // fold the tail [loopLen, len) over the head [0, xf) with a linear crossfade
    const loopLen = Math.min(len, Math.floor(dur * sr)), xf = len - loopLen;
    oL = new Float32Array(loopLen); oR = new Float32Array(loopLen);
    for (const [src, o] of [[L, oL], [R, oR]]) {
      for (let i = 0; i < loopLen; i++) o[i] = src[i] * g;
      for (let i = 0; i < xf; i++) { const w = i / xf; o[i] = (src[i] * w + src[loopLen + i] * (1 - w)) * g; }
    }
  } else {
    // trim after the last sample above -60 dB re peak, then fade out
    const thr = peak * 0.001;
    let last = len - 1;
    for (; last > 0; last--) if (Math.abs(L[last]) > thr || Math.abs(R[last]) > thr) break;
    const end = Math.max(1, Math.min(len, last + Math.ceil(0.03 * sr)));
    // cut at the render length (long tail) -> longer fade so the tail never stops abruptly
    const fade = Math.min(end, end >= len - 2 ? Math.floor(Math.min(0.25, (len / sr) * 0.12) * sr) : Math.floor(0.012 * sr));
    oL = new Float32Array(end); oR = new Float32Array(end);
    for (const [src, o] of [[L, oL], [R, oR]]) {
      for (let i = 0; i < end; i++) o[i] = src[i] * g;
      for (let i = 0; i < fade; i++) o[end - 1 - i] *= i / fade;
    }
  }
  return { L: oL, R: oR, stats: { ...analyseArrays([oL, oR], sr), rawPeak: peak, gain: g } };
}
