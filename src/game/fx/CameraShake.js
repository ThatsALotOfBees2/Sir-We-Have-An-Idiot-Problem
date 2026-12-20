// Smooth, noise-based camera shake ("trauma" model). Several overlapping
// requests combine; amplitude follows trauma^1.5 and decays over each
// request's duration. Output written into a persistent {x, y, roll} object.

// cheap smooth 1D noise: sum of incommensurate sines with random phases
function makeWave(seed) {
  const ph = [seed * 1.7, seed * 3.1 + 1, seed * 5.3 + 2, seed * 0.7 + 3];
  return (t) => (Math.sin(t * 1.0 + ph[0]) * 0.5 + Math.sin(t * 2.31 + ph[1]) * 0.28 + Math.sin(t * 4.77 + ph[2]) * 0.15 + Math.sin(t * 9.13 + ph[3]) * 0.07);
}

const MAX = 6;

export class CameraShake {
  constructor(out) {
    this.out = out;
    this.time = 0;
    this.req = [];                 // {i, d, t}
    for (let k = 0; k < MAX; k++) this.req.push({ i: 0, d: 1, t: 0 });
    this.wx = makeWave(1.3); this.wy = makeWave(2.9); this.wr = makeWave(4.1);
    this.level = 0;
  }
  add(intensity, duration) {
    if (!(intensity > 0) || !(duration > 0)) return;
    // reuse the slot with the least remaining energy
    let best = this.req[0], bestE = Infinity;
    for (const r of this.req) {
      const e = r.t > 0 ? r.i * (r.t / r.d) : 0;
      if (e < bestE) { bestE = e; best = r; }
    }
    best.i = Math.min(1.5, intensity); best.d = duration; best.t = duration;
  }
  update(dt) {
    this.time += dt;
    let trauma = 0;
    for (const r of this.req) {
      if (r.t <= 0) continue;
      r.t -= dt;
      const k = Math.max(0, r.t / r.d);
      trauma += r.i * k * k * (3 - 2 * k);   // smooth decay
    }
    trauma = Math.min(1.5, trauma);
    // light smoothing so a new hit eases in over ~1 frame instead of popping
    this.level += (trauma - this.level) * Math.min(1, dt * 40);
    const a = Math.pow(this.level, 1.5);
    const f = 22 + this.level * 14;  // stronger hits shake faster
    const t = this.time * f;
    this.out.x = this.wx(t) * a * 0.045;
    this.out.y = this.wy(t * 1.07) * a * 0.04;
    this.out.roll = this.wr(t * 0.6) * a * 0.03;
  }
  reset() { for (const r of this.req) r.t = 0; this.level = 0; this.out.x = this.out.y = this.out.roll = 0; }
}
