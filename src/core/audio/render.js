// Offline renderer: turns SFX recipes (sfx.js) into ready-to-play AudioBuffers.
// Runs in OfflineAudioContexts (no user gesture needed, renders off the main thread),
// then normalises / trims / loop-crossfades the result in place.
import { Synth, SR } from './dsp.js';
import { finishArrays } from './post.js';

const OAC = typeof window !== 'undefined' ? (window.OfflineAudioContext || window.webkitOfflineAudioContext) : null;
export const canRender = !!OAC;
const LOOP_XF = 0.3; // seconds of crossfade folded into loop seams

// yield to the event loop (MessageChannel: not clamped/throttled like setTimeout)
let mc = null; const mq = [];
function yieldTask() {
  if (typeof MessageChannel === 'undefined') return new Promise((r) => setTimeout(r, 0));
  if (!mc) { mc = new MessageChannel(); mc.port1.onmessage = () => mq.shift()?.(); }
  return new Promise((r) => { mq.push(r); mc.port2.postMessage(0); });
}
function newOffline(ch, len, sr) {
  try { return new OAC({ numberOfChannels: ch, length: len, sampleRate: sr }); } catch { return new OAC(ch, len, sr); }
}

// Analyse a buffer: peak, rms, length of audible content
export function analyse(buf) {
  let peak = 0, sum = 0, n = 0, last = 0, nan = false;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < d.length; i++) {
      const v = d[i];
      if (v !== v) { nan = true; continue; }
      const a = v < 0 ? -v : v;
      if (a > peak) peak = a;
      sum += v * v; n++;
      if (a > 0.001) last = Math.max(last, i);
    }
  }
  return { peak, rms: Math.sqrt(sum / Math.max(1, n)), audible: last / buf.sampleRate, duration: buf.duration, nan };
}

// ------------------------------------------------------------------ post-processing
// Runs in a Web Worker when available (keeps reverb / normalisation off the main thread),
// otherwise inline on the main thread in short slices.
let worker = null, workerFailed = false, nextId = 1;
const pending = new Map();
function getWorker() {
  if (worker || workerFailed || typeof Worker === 'undefined') return worker;
  try {
    worker = new Worker(new URL('./post.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => { const p = pending.get(e.data.id); if (p) { pending.delete(e.data.id); p.resolve(e.data.results); } };
    worker.onerror = (e) => {
      e.preventDefault?.();
      workerFailed = true; worker = null;
      for (const p of pending.values()) p.fallback(); // re-run those jobs inline
      pending.clear();
    };
  } catch { workerFailed = true; worker = null; }
  return worker;
}
async function finishInline(jobs) {
  const out = [];
  let slice = performance.now();
  for (const j of jobs) {
    out.push(finishArrays(j));
    if (performance.now() - slice > 8) { await yieldTask(); slice = performance.now(); }
  }
  return out;
}
export const postMode = () => (worker ? 'worker' : workerFailed ? 'inline (worker failed)' : 'inline');
function finishJobs(jobs) {
  const w = getWorker();
  if (!w) return finishInline(jobs);
  // keep copies for the inline fallback (worker gets transferred buffers)
  return new Promise((resolve) => {
    const id = nextId++;
    const backup = jobs.map((j) => ({ ...j, L: j.L.slice(), R: j.R.slice(), V: j.V ? j.V.slice() : null }));
    pending.set(id, { resolve, fallback: () => finishInline(backup).then(resolve) });
    const transfer = [];
    for (const j of jobs) { transfer.push(j.L.buffer, j.R.buffer); if (j.V) transfer.push(j.V.buffer); }
    w.postMessage({ id, jobs }, transfer);
  });
}

// Render up to 10 recipe variants in ONE OfflineAudioContext: each item gets a stereo
// channel pair plus a mono reverb-send channel of a 30-channel destination (context
// start-up costs far more than the DSP). items = [{recipe, seed}] -> [{buffer, stats}]
export const BATCH_MAX = 10;
export async function renderBatch(items, sampleRate = SR) {
  if (items.length > BATCH_MAX) {
    const out = [];
    for (let i = 0; i < items.length; i += BATCH_MAX) out.push(...await renderBatch(items.slice(i, i + BATCH_MAX), sampleRate));
    return out;
  }
  const n = items.length;
  let T = 0;
  for (const it of items) T = Math.max(T, it.recipe.dur + (it.recipe.loop ? LOOP_XF : 0));
  const len = Math.ceil(T * sampleRate);
  const chs = n * 3;
  const c = newOffline(chs, len, sampleRate);
  c.destination.channelCount = chs;
  c.destination.channelCountMode = 'explicit';
  c.destination.channelInterpretation = 'discrete';
  const merger = c.createChannelMerger(chs);
  merger.connect(c.destination);
  const synths = items.map((it, k) => {
    const out = c.createGain();
    out.channelCount = 2; out.channelCountMode = 'explicit'; out.channelInterpretation = 'speakers';
    const split = c.createChannelSplitter(2);
    out.connect(split);
    split.connect(merger, 0, k * 3);
    split.connect(merger, 1, k * 3 + 1);
    const send = c.createGain();
    send.channelCount = 1; send.channelCountMode = 'explicit'; send.channelInterpretation = 'speakers';
    send.connect(merger, 0, k * 3 + 2);
    const s = new Synth(c, out, it.seed);
    s.verbSend = send;
    it.recipe.build(s, out, it.recipe.dur + (it.recipe.loop ? LOOP_XF : 0));
    return s;
  });
  const buf = await c.startRendering();
  const jobs = items.map((it, k) => {
    const r = it.recipe;
    const l = Math.min(buf.length, Math.ceil((r.dur + (r.loop ? LOOP_XF : 0)) * sampleRate));
    const vp = synths[k].verbParams || null;
    return {
      L: buf.getChannelData(k * 3).slice(0, l), R: buf.getChannelData(k * 3 + 1).slice(0, l), V: vp ? buf.getChannelData(k * 3 + 2).slice(0, l) : null,
      sr: sampleRate, level: r.level ?? 0.6, loop: !!r.loop, dur: r.dur, verbParams: vp,
    };
  });
  const done = await finishJobs(jobs);
  const res = done.map((d) => {
    if (!d.L) return { buffer: null, stats: d.stats };
    const b = c.createBuffer(2, d.L.length, sampleRate);
    b.copyToChannel(d.L, 0); b.copyToChannel(d.R, 1);
    return { buffer: b, stats: d.stats };
  });
  return res;
}
export async function renderRecipe(recipe, seed = 1, sampleRate = SR) {
  return (await renderBatch([{ recipe, seed }], sampleRate))[0];
}

// Render a whole library in the background with limited concurrency.
//   lib = createLibrary(SOUNDS, order); lib.get(name) -> AudioBuffer | null (random variant)
export const seedFor = (name, v) => v * 101 + name.length * 7 + 1;
export function createLibrary(sounds, order, { concurrency = 2, batch = BATCH_MAX, onError } = {}) {
  const buffers = new Map(); // name -> AudioBuffer[]
  const stats = new Map();   // name -> stats[]
  let done = 0, total = 0;
  // batches: consecutive runs of the priority order, sorted by length inside each run of
  // `batch` items so short sounds don't wait on long ones
  // pass 1: one variant of every sound (so everything is playable ASAP), pass 2: the rest
  const items = [];
  for (const pass of [0, 1]) {
    for (const name of order) {
      const r = sounds[name];
      const n = Math.max(1, r.variants || 1);
      for (let v = pass ? 1 : 0; v < (pass ? n : 1); v++) items.push({ name, v, recipe: r, seed: seedFor(name, v) });
    }
  }
  total = items.length;
  const queue = [];
  for (let i = 0; i < items.length; i += batch * 2) {
    const run = items.slice(i, i + batch * 2).sort((a, b) => a.recipe.dur - b.recipe.dur);
    for (let j = 0; j < run.length; j += batch) queue.push(run.slice(j, j + batch));
  }
  let readyResolve;
  const ready = new Promise((r) => { readyResolve = r; });
  async function worker() {
    while (queue.length) {
      const b = queue.shift();
      try {
        const res = await renderBatch(b);
        b.forEach((it, k) => {
          const { buffer, stats: st } = res[k];
          if (!stats.has(it.name)) stats.set(it.name, []);
          stats.get(it.name).push(st);
          if (buffer) { if (!buffers.has(it.name)) buffers.set(it.name, []); buffers.get(it.name).push(buffer); }
          else onError?.(it.name, new Error('silent render'));
        });
      } catch (e) { onError?.(b.map((it) => it.name).join(','), e); }
      done += b.length;
      if (done >= total) readyResolve();
      await yieldTask();
    }
  }
  if (canRender && total) yieldTask().then(() => { for (let i = 0; i < concurrency; i++) worker(); });
  else readyResolve();
  return {
    ready,
    get(name, rand = Math.random) { const b = buffers.get(name); return b ? b[(rand() * b.length) | 0] : null; },
    has(name) { return buffers.has(name); },
    progress() { return total ? done / total : 1; },
    stats,
    buffers,
  };
}
