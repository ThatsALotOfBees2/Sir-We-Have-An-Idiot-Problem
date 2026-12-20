// Instant sample bank for studio-recorded CC0 firearm gunshots and mechanical
// foley in public/assets/audio/ (see public/assets/audio/CREDITS.md and
// src/core/audio/tools/build_audio_assets.py).
//
// Starts fetching manifest.json + MP3s immediately on engine creation (no user
// gesture needed for fetch or OfflineAudioContext decoding) so real weapon
// buffers are ready before the player even clicks Deploy. Falls back silently
// to null if any file is missing so the procedural library always covers it.

const BASE = (() => {
  let b = (import.meta.env && import.meta.env.BASE_URL) || './';
  if (!b.endsWith('/')) b += '/';
  return b;
})();

function makeDecodeCtx() {
  if (typeof window === 'undefined') return null;
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OAC) return null;
  try {
    return new OAC({ numberOfChannels: 2, length: 1, sampleRate: 44100 });
  } catch {
    try { return new OAC(2, 1, 44100); } catch { return null; }
  }
}

export function createSampleBank({ onError } = {}) {
  const buffers = new Map(); // name -> AudioBuffer[]
  const names = new Set();
  let total = 0;
  let loaded = 0;
  let failed = 0;

  async function loadAll() {
    if (typeof fetch !== 'function') return;
    const decCtx = makeDecodeCtx();
    if (!decCtx) return;

    let manifest;
    try {
      const resp = await fetch(`${BASE}assets/audio/manifest.json`);
      if (!resp.ok) return;
      manifest = await resp.json();
    } catch {
      return;
    }
    if (!manifest || typeof manifest !== 'object') return;

    const tasks = [];
    for (const [name, files] of Object.entries(manifest)) {
      if (!Array.isArray(files) || !files.length) continue;
      names.add(name);
      for (const file of files) {
        total++;
        tasks.push((async () => {
          try {
            const r = await fetch(`${BASE}assets/audio/${file}`);
            if (!r.ok) { failed++; return; }
            const ab = await r.arrayBuffer();
            const audioBuf = await decCtx.decodeAudioData(ab.slice(0));
            if (!audioBuf || !audioBuf.length) { failed++; return; }
            let arr = buffers.get(name);
            if (!arr) { arr = []; buffers.set(name, arr); }
            arr.push(audioBuf);
            loaded++;
          } catch (e) {
            failed++;
            onError?.(name, e);
          }
        })());
      }
    }
    await Promise.all(tasks);
  }

  const ready = loadAll();

  return {
    ready,
    names,
    get(name, rand = Math.random) {
      const arr = buffers.get(name);
      if (!arr || !arr.length) return null;
      return arr[(rand() * arr.length) | 0];
    },
    has(name) {
      const arr = buffers.get(name);
      return !!(arr && arr.length);
    },
    stats() {
      return { loaded, total, failed };
    },
  };
}
