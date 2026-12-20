// Procedural WebAudio engine. Contract: see ARCHITECTURE.md "core/audio.js".
//
// Every sound is a dedicated synthesis recipe (audio/sfx.js) rendered in the background
// into a few AudioBuffer variants with OfflineAudioContexts (audio/render.js), starting
// as soon as the engine is created (no user gesture needed for offline rendering).
// Playback is then cheap: BufferSource -> Gain -> [air-absorption lowpass] -> PannerNode
// (equalpower, inverse distance rolloff) -> SFX bus, plus a distance-scaled send into a
// shared convolution reverb. Voice limiting: per-sound min gap + max concurrent voices,
// a global voice cap with priority stealing, and inaudible-distance culling. Master chain:
// glue compressor -> limiter -> soft clipper -> master gain.
// Music: audio/music.js (look-ahead step sequencer, crossfading tracks).
//
// Additions beyond the contract (all optional):
//   audio.ready                    Promise resolved once every sound is rendered
//   audio.stats()                  {voices, loops, rendered, total, state, track}
//   audio.setMusicIntensity(0..1)  thins hats/ghost notes at low intensity
//   audio.hasSound(name)           true for every valid sound name
//   audio.names                    array of all sound names
//   audio.library                  the render library (tests / tools)
import { SOUNDS, RENDER_ORDER } from './audio/sfx.js';
import { DRUM_RECIPES, createMusic, TRACK_NAMES } from './audio/music.js';
import { createLibrary, postMode } from './audio/render.js';
import { createSampleBank } from './audio/samples.js';
import { envReverbIR, ENV_REVERB_PRESETS } from './audio/dsp.js';

const ALL = { ...SOUNDS, ...DRUM_RECIPES };
const PUBLIC_NAMES = Object.keys(SOUNDS);
// UI first, then music drums (menu music), then the rest in category priority
const ORDER = [...RENDER_ORDER.filter((n) => SOUNDS[n].cat === 'ui'), ...Object.keys(DRUM_RECIPES), ...RENDER_ORDER.filter((n) => SOUNDS[n].cat !== 'ui')];
const MAX_VOICES = 40;
const MAX_REAL_LOOPS = 20;
const CULL = 0.006; // estimated gain below which positional sounds are not played

function softClipCurve() {
  const c = new Float32Array(2048);
  for (let i = 0; i < c.length; i++) {
    const x = (i / (c.length - 1)) * 2 - 1, a = Math.abs(x);
    c[i] = Math.sign(x) * (a < 0.75 ? a : 0.75 + 0.25 * Math.tanh((a - 0.75) / 0.25));
  }
  return c;
}
const fin = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
// Non-positional sounds routed to their own buses (Settings > Audio: UI / announcer volume).
const UI_SOUNDS = new Set(['ui_click', 'ui_hover', 'ui_back', 'ui_error', 'purchase', 'terminal_open', 'strat_open', 'strat_key', 'strat_error', 'strat_ready', 'credits', 'xp_gain']);
const ANNOUNCER_SOUNDS = new Set(['round_start', 'round_end', 'intermission', 'boss_warning', 'gate_alarm', 'gate_destroyed', 'gate_rebuilt', 'victory', 'defeat', 'countdown_tick']);

export function createAudio() {
  const samples = createSampleBank();
  const library = createLibrary(ALL, ORDER, { onError: (n, e) => console.warn('[audio] render failed', n, e?.message || e) });
  const vols = { master: 0.8, music: 0.5, sfx: 0.9, ui: 0.8, announcer: 1 };
  const L = { x: 0, y: 0, z: 0 }; // listener position (for culling / priorities)
  const warned = new Set();
  const lastPlay = new Map();
  const nameCount = new Map();
  const voices = [];
  const loops = new Set();
  let ac = null, N = null, music = null, wantMusic = null, intensity = 1;
  let currentEnv = 'rust_canyon';

  function applyEnvironment(mapId) {
    const id = ENV_REVERB_PRESETS[mapId] ? mapId : 'rust_canyon';
    currentEnv = id;
    if (!ac || !N?.cv) return;
    const p = ENV_REVERB_PRESETS[id];
    N.cv.buffer = envReverbIR(ac, id);
    N.verbHp.frequency.value = p.hp;
    N.verbLp.frequency.value = p.lp;
    N.verbGain.gain.setTargetAtTime(p.gain, ac.currentTime, 0.08);
  }

  function warnOnce(kind, name) {
    const k = kind + name;
    if (warned.has(k)) return;
    warned.add(k);
    console.warn(`[audio] unknown ${kind}`, name);
  }

  function ensure() {
    if (ac) return true;
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return false;
    try { ac = new AC({ latencyHint: 'interactive' }); } catch { try { ac = new AC(); } catch { return false; } }
    const g = (v) => { const n = ac.createGain(); n.gain.value = v; return n; };
    N = {};
    N.master = g(vols.master); N.master.connect(ac.destination);
    N.clip = ac.createWaveShaper(); N.clip.curve = softClipCurve(); N.clip.connect(N.master);
    N.limiter = ac.createDynamicsCompressor();
    N.limiter.threshold.value = -2.0; N.limiter.knee.value = 0; N.limiter.ratio.value = 20; N.limiter.attack.value = 0.003; N.limiter.release.value = 0.10;
    N.limiter.connect(N.clip);
    N.comp = ac.createDynamicsCompressor();
    N.comp.threshold.value = -15; N.comp.knee.value = 10; N.comp.ratio.value = 2.8; N.comp.attack.value = 0.014; N.comp.release.value = 0.18;
    N.comp.connect(N.limiter);
    N.mix = g(0.9); N.mix.connect(N.comp);
    N.sfx = g(vols.sfx); N.sfx.connect(N.mix);
    N.ui = g(vols.ui); N.ui.connect(N.mix);
    N.ann = g(vols.announcer); N.ann.connect(N.mix);
    N.duck = g(1); N.duck.connect(N.mix);
    N.music = g(vols.music); N.music.connect(N.duck);
    // shared per-map world reverb for sfx
    N.verbIn = g(1);
    N.verbHp = ac.createBiquadFilter(); N.verbHp.type = 'highpass'; N.verbHp.frequency.value = 165;
    N.verbLp = ac.createBiquadFilter(); N.verbLp.type = 'lowpass'; N.verbLp.frequency.value = 6500;
    N.cv = ac.createConvolver(); N.cv.normalize = false;
    N.verbGain = g(0.92);
    N.verbIn.connect(N.verbHp); N.verbHp.connect(N.verbLp); N.verbLp.connect(N.cv); N.cv.connect(N.verbGain); N.verbGain.connect(N.sfx);
    applyEnvironment(currentEnv);
    ac.onstatechange = () => { if (ac.state === 'running') resumeWanted(); };
    return true;
  }
  function running() { return ac && ac.state === 'running'; }
  function resumeWanted() {
    if (!running()) return;
    if (wantMusic) {
      if (!music) music = createMusic(ac, N.music, (n) => library.get(n));
      music.setIntensity(intensity);
      music.play(wantMusic.track, wantMusic.opts);
    }
    for (const h of loops) serviceLoop(h);
  }

  // estimated inverse-distance gain (same model the PannerNode uses); writes into ATT
  const ATT = { d: 0, a: 1 };
  function att(def, x, y, z) {
    const dx = x - L.x, dy = y - L.y, dz = z - L.z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const ref = def.ref || 5, ro = def.rolloff ?? 1;
    ATT.d = d; ATT.a = ref / (ref + ro * (Math.max(d, ref) - ref));
    return ATT;
  }
  function makePanner(def, x, y, z) {
    const p = ac.createPanner();
    p.panningModel = 'equalpower'; p.distanceModel = 'inverse';
    p.refDistance = def.ref || 5; p.rolloffFactor = def.rolloff ?? 1; p.maxDistance = 10000;
    setPos(p, x, y, z);
    return p;
  }
  function setPos(p, x, y, z) {
    if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z);
  }

  function releaseVoice(v) {
    const i = voices.indexOf(v);
    if (i >= 0) { voices.splice(i, 1); nameCount.set(v.name, (nameCount.get(v.name) || 1) - 1); }
  }
  function steal(v, now) {
    releaseVoice(v);
    try {
      const gp = v.g.gain; gp.cancelScheduledValues(now); gp.setValueAtTime(gp.value, now); gp.linearRampToValueAtTime(0, now + 0.025);
      v.src.stop(now + 0.03);
    } catch { /* already stopped */ }
  }

  function play(name, opts = {}) {
    const def = ALL[name];
    if (!def) { warnOnce('sound', name); return; }
    if (!running()) return;
    const isSample = samples.has(name);
    const buf = isSample ? samples.get(name) : library.get(name);
    if (!buf) return;
    const now = ac.currentTime;
    if (now - (lastPlay.get(name) ?? -9) < (def.gap || 0)) return;
    const vol = fin(opts.volume, 1);
    if (!(vol > 0.001)) return;
    const pos = opts.position;
    const positional = !!(pos && isFinite(pos.x) && isFinite(pos.y) && isFinite(pos.z));
    let dist = 0, a = 1;
    if (positional) { const r = att(def, pos.x, pos.y, pos.z); dist = r.d; a = r.a; if (vol * a < CULL) return; }
    const pri = (def.pri || 2) + (positional ? Math.min(1, a * 2) - 1 : 0.5) + vol * 0.2;
    // per-sound voice cap: steal the oldest of the same name
    if ((nameCount.get(name) || 0) >= (def.max || 6)) {
      for (const v of voices) if (v.name === name) { steal(v, now); break; }
    }
    // global cap: steal the lowest-priority voice, or drop this one
    if (voices.length >= MAX_VOICES) {
      let lo = null;
      for (const v of voices) if (!lo || v.pri < lo.pri || (v.pri === lo.pri && v.t0 < lo.t0)) lo = v;
      if (!lo || lo.pri > pri) return;
      steal(lo, now);
    }
    lastPlay.set(name, now);
    const jitter = def.jitter ? 1 + (Math.random() * 2 - 1) * def.jitter : 1;
    const rate = Math.max(0.1, Math.min(4, fin(opts.pitch, 1) * jitter));
    const gainVar = (def.cat === 'weapon' || def.cat === 'step' || def.cat === 'impact') ? (0.96 + Math.random() * 0.08) : 1;
    const src = ac.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate;
    const g = ac.createGain(); g.gain.value = vol * gainVar;
    src.connect(g);
    let tail = g, shelf = null, lp = null, pan = null;
    if (def.cat === 'weapon') {
      shelf = ac.createBiquadFilter();
      shelf.type = 'highshelf';
      shelf.frequency.value = 3200;
      shelf.gain.value = (Math.random() * 2 - 1) * 1.1;
      tail.connect(shelf);
      tail = shelf;
    }
    if (positional) {
      if (dist > 10) { lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.max(950, 20000 * Math.exp(-(dist - 10) / 48)); tail.connect(lp); tail = lp; }
      pan = makePanner(def, pos.x, pos.y, pos.z);
      tail.connect(pan); pan.connect(N.sfx);
    } else tail.connect(UI_SOUNDS.has(name) ? N.ui : ANNOUNCER_SOUNDS.has(name) ? N.ann : N.sfx);
    let send = null;
    const distBoost = (positional && dist > 22 && (def.cat === 'boom' || def.cat === 'weapon')) ? (1 + Math.min(0.65, (dist - 22) / 60)) : 1;
    const closeScale = (!positional && def.cat === 'weapon') ? 0.26 : 0.45;
    const wet = (def.verb || 0) * (positional ? Math.min(1, 0.15 + a * 1.4) * (1 + Math.min(1, dist / 40)) * 0.75 * distBoost : closeScale);
    if (wet > 0.01) { send = ac.createGain(); send.gain.value = wet; g.connect(send); send.connect(N.verbIn); }
    const v = { name, src, g, t0: now, pri };
    voices.push(v); nameCount.set(name, (nameCount.get(name) || 0) + 1);
    src.onended = () => {
      releaseVoice(v);
      src.disconnect(); g.disconnect(); shelf?.disconnect(); lp?.disconnect(); pan?.disconnect(); send?.disconnect();
    };
    src.start(now);
    if (def.duck && vol * a > 0.25) {
      const d = N.duck.gain, depth = 1 - 0.45 * Math.min(1, def.duck * vol * a);
      d.cancelScheduledValues(now); d.setTargetAtTime(depth, now, 0.02); d.setTargetAtTime(1, now + 0.35, 0.8);
    }
  }

  // ---------------------------------------------------------------- loops
  function startLoopNodes(h) {
    const buf = library.get(h.name);
    if (!buf) return false;
    const now = ac.currentTime;
    const src = ac.createBufferSource(); src.buffer = buf; src.loop = true; src.playbackRate.value = h.pitch;
    const g = ac.createGain(); g.gain.setValueAtTime(0, now); g.gain.setTargetAtTime(h.vol, now, 0.06);
    src.connect(g);
    let pan = null, send = null;
    if (h.pos) { pan = makePanner(h.def, h.pos.x, h.pos.y, h.pos.z); g.connect(pan); pan.connect(N.sfx); } else g.connect(N.sfx);
    if (h.def.verb) { send = ac.createGain(); send.gain.value = h.def.verb * 0.5; g.connect(send); send.connect(N.verbIn); }
    src.start(now, Math.random() * buf.duration);
    h.nodes = { src, g, pan, send };
    return true;
  }
  function stopLoopNodes(h, fade = 0.08) {
    const n = h.nodes; if (!n) return;
    h.nodes = null;
    const now = ac.currentTime;
    try {
      n.g.gain.cancelScheduledValues(now); n.g.gain.setValueAtTime(n.g.gain.value, now); n.g.gain.linearRampToValueAtTime(0, now + Math.max(0.01, fade));
      n.src.stop(now + Math.max(0.01, fade) + 0.02);
    } catch { /* ignore */ }
    n.src.onended = () => { n.src.disconnect(); n.g.disconnect(); n.pan?.disconnect(); n.send?.disconnect(); };
  }
  let realLoops = 0;
  function serviceLoop(h) {
    if (h.stopped || !running()) return;
    let audible = true;
    if (h.pos) { const r = att(h.def, h.pos.x, h.pos.y, h.pos.z); audible = h.vol * r.a > (h.nodes ? CULL * 0.6 : CULL); }
    if (audible && !h.nodes && realLoops < MAX_REAL_LOOPS) { if (startLoopNodes(h)) realLoops++; }
    else if (!audible && h.nodes) { stopLoopNodes(h); realLoops--; }
  }
  function loop(name, opts = {}) {
    const def = ALL[name];
    const dummy = { stop() {}, setVolume() {}, setPitch() {}, setPosition() {} };
    if (!def) { warnOnce('sound', name); return dummy; }
    const p = opts.position;
    const h = {
      name, def, nodes: null, stopped: false,
      vol: Math.max(0, fin(opts.volume, 1)), pitch: Math.max(0.1, fin(opts.pitch, 1)),
      pos: p && isFinite(p.x) ? { x: p.x, y: p.y, z: p.z } : null,
      stop(fade = 0.2) {
        if (h.stopped) return;
        h.stopped = true; loops.delete(h);
        if (h.nodes && ac) { stopLoopNodes(h, fin(fade, 0.2)); realLoops--; }
      },
      setVolume(v) {
        h.vol = Math.max(0, fin(v, h.vol));
        if (h.nodes) h.nodes.g.gain.setTargetAtTime(h.vol, ac.currentTime, 0.05);
      },
      setPitch(pp) {
        h.pitch = Math.max(0.1, Math.min(4, fin(pp, h.pitch)));
        if (h.nodes) h.nodes.src.playbackRate.setTargetAtTime(h.pitch, ac.currentTime, 0.05);
      },
      setPosition(v3) {
        if (!v3 || !isFinite(v3.x)) return;
        if (!h.pos) h.pos = { x: 0, y: 0, z: 0 };
        h.pos.x = v3.x; h.pos.y = v3.y; h.pos.z = v3.z;
        if (h.nodes?.pan) setPos(h.nodes.pan, v3.x, v3.y, v3.z);
      },
    };
    loops.add(h);
    serviceLoop(h);
    return h;
  }

  // ---------------------------------------------------------------- public API
  return {
    names: PUBLIC_NAMES,
    library,
    samples,
    ready: Promise.all([samples.ready, library.ready]),
    hasSound: (n) => n in SOUNDS,
    unlock() {
      if (!ensure()) return;
      if (ac.state !== 'running') ac.resume().then(resumeWanted, () => {});
      else resumeWanted();
    },
    /** Current bus volumes {master, music, sfx, ui, announcer} (0..1). */
    getVolumes() { return { ...vols }; },
    setVolumes(v = {}) {
      for (const k of ['master', 'music', 'sfx', 'ui', 'announcer']) if (typeof v[k] === 'number' && isFinite(v[k])) vols[k] = Math.max(0, Math.min(1, v[k]));
      if (!N) return;
      const t = ac.currentTime;
      N.master.gain.setTargetAtTime(vols.master, t, 0.03);
      N.music.gain.setTargetAtTime(vols.music, t, 0.03);
      N.sfx.gain.setTargetAtTime(vols.sfx, t, 0.03);
      N.ui.gain.setTargetAtTime(vols.ui, t, 0.03);
      N.ann.gain.setTargetAtTime(vols.announcer, t, 0.03);
    },
    play,
    loop,
    playMusic(track, opts = {}) {
      if (!TRACK_NAMES.includes(track)) { warnOnce('music track', track); return; }
      wantMusic = { track, opts };
      if (running()) resumeWanted();
    },
    stopMusic(fade = 1.5) { wantMusic = null; music?.stop(fin(fade, 1.5)); },
    setMusicIntensity(x) { intensity = Math.max(0, Math.min(1, fin(x, 1))); music?.setIntensity(intensity); },
    setEnvironment(mapId) { applyEnvironment(mapId); },
    updateListener(camera) {
      if (!camera?.matrixWorld) return;
      const e = camera.matrixWorld.elements;
      L.x = e[12]; L.y = e[13]; L.z = e[14];
      if (!ac) return;
      const l = ac.listener;
      let fx = -e[8], fy = -e[9], fz = -e[10];
      const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
      let ux = e[4], uy = e[5], uz = e[6];
      const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
      if (l.positionX) {
        l.positionX.value = L.x; l.positionY.value = L.y; l.positionZ.value = L.z;
        l.forwardX.value = fx; l.forwardY.value = fy; l.forwardZ.value = fz;
        l.upX.value = ux; l.upY.value = uy; l.upZ.value = uz;
      } else {
        l.setPosition(L.x, L.y, L.z);
        l.setOrientation(fx, fy, fz, ux, uy, uz);
      }
      if (loops.size) for (const h of loops) serviceLoop(h);
    },
    stats() {
      return { voices: voices.length, loops: loops.size, realLoops, rendered: library.buffers.size, total: ORDER.length, progress: library.progress(), post: postMode(), state: ac?.state || 'none', track: music?.track || null, env: currentEnv, samples: samples.stats() };
    },
  };
}
