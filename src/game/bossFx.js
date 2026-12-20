// Boss telegraphs + overlays (host and co-op clients). Owned by EnemyManager (enemies.bfx).
// Telegraph = a readable warning on the ground that fills up before the attack lands, then (optionally) stays live:
//   shape 0 circle  x,z, a = radius                       (slam / barrage impact / nova / burrow eruption / field)
//   shape 1 line    x,z start, a = yaw, b = length, c = width   (charge path / strafing run / beam sweep edges)
//   shape 2 wave    x,z centre, a = max radius, b = speed, c = width (shockwave: outline during tele, then an expanding ring)
//   shape 3 beam    x,y,z from, a,b,c to, w = width      (heavy beam: thin pulsing line during tele, then a thick beam)
//   shape 4 tether  x,y,z from, a,b,c to                  (hack lock-on / power link)
// t counts up; the warning fills over [0, dur]; it stays live for `hold` more seconds, then disappears.
// Rows for co-op: [id, shape, x, y, z, a, b, c, w, t, dur, hold, color] (see netRows / applyNet).
import * as THREE from 'three';

const POOL = { circle: 28, line: 8, wave: 6, beam: 8, tether: 12 };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _z = new THREE.Vector3(0, 0, 1);
const q2 = (v) => Math.round(v * 100) / 100;
let TELE_ID = 1;

function mat(color = 0xff3020) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}

export class BossFx {
  constructor(ctx, parent) {
    this.ctx = ctx;
    this.group = new THREE.Group(); this.group.name = 'bossFx';
    parent.add(this.group);
    this.list = [];               // live telegraphs
    this.byId = new Map();
    this.time = 0;
    const G = this.geo = {
      ring: new THREE.RingGeometry(0.9, 1, 64).rotateX(-Math.PI / 2),
      disc: new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2),
      band: new THREE.RingGeometry(0.0, 1, 64).rotateX(-Math.PI / 2),
      plane: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5),
      edge: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5),
      cyl: new THREE.CylinderGeometry(1, 1, 1, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5),
    };
    this.pool = { circle: [], line: [], wave: [], beam: [], tether: [] };
    const add = (m) => { m.visible = false; m.frustumCulled = false; m.renderOrder = 3; this.group.add(m); return m; };
    for (let i = 0; i < POOL.circle; i++) this.pool.circle.push({ ring: add(new THREE.Mesh(G.ring, mat())), fill: add(new THREE.Mesh(G.disc, mat())), used: false });
    for (let i = 0; i < POOL.line; i++) this.pool.line.push({ ring: add(new THREE.Mesh(G.edge, mat())), fill: add(new THREE.Mesh(G.plane, mat())), used: false });
    for (let i = 0; i < POOL.wave; i++) this.pool.wave.push({ ring: add(new THREE.Mesh(G.ring, mat())), fill: add(new THREE.Mesh(G.ring, mat())), used: false });
    for (let i = 0; i < POOL.beam; i++) this.pool.beam.push({ ring: add(new THREE.Mesh(G.cyl, mat())), fill: add(new THREE.Mesh(G.cyl, mat())), used: false });
    for (let i = 0; i < POOL.tether; i++) this.pool.tether.push({ ring: add(new THREE.Mesh(G.cyl, mat())), fill: null, used: false });
    // generator -> boss power links (drawn every frame from the robot list; not replicated: derived on clients too)
    this.links = [];
    for (let i = 0; i < 6; i++) this.links.push(add(new THREE.Mesh(G.cyl, mat(0x60b8ff))));
    // boss shield shell (one per shielded boss, up to 2)
    this.shells = [];
    const shellGeo = new THREE.IcosahedronGeometry(1, 3);
    this.geo.shell = shellGeo;
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(shellGeo, new THREE.MeshBasicMaterial({ color: 0x4aa8ff, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, wireframe: true }));
      this.shells.push(add(m));
    }
  }

  _ground(x, z) { return this.ctx.world?.groundHeight?.(x, z) ?? 0; }

  /** Host: create a telegraph. Returns the record (mutate x/z/a/... to move it; set done = true to remove). */
  add(shape, o) {
    const t = { id: o.id ?? TELE_ID++, shape, x: o.x || 0, y: o.y || 0, z: o.z || 0, a: o.a || 0, b: o.b || 0, c: o.c || 0, w: o.w || 1, t: o.t || 0, dur: o.dur ?? 1, hold: o.hold || 0, color: o.color ?? 0xff3020, owner: o.owner || 0, slot: null, done: false };
    this.list.push(t); this.byId.set(t.id, t);
    return t;
  }
  circle(x, z, r, dur, o = {}) { return this.add(0, { ...o, x, z, a: r, dur }); }
  line(x, z, yaw, len, width, dur, o = {}) { return this.add(1, { ...o, x, z, a: yaw, b: len, c: width, dur }); }
  wave(x, z, maxR, speed, width, dur, o = {}) { return this.add(2, { ...o, x, z, a: maxR, b: speed, c: width, dur, hold: o.hold ?? maxR / Math.max(1, speed) }); }
  beam(from, to, width, dur, o = {}) { return this.add(3, { ...o, x: from.x, y: from.y, z: from.z, a: to.x, b: to.y, c: to.z, w: width, dur }); }
  tether(from, to, dur, o = {}) { return this.add(4, { ...o, x: from.x, y: from.y, z: from.z, a: to.x, b: to.y, c: to.z, dur }); }
  remove(t) { if (t) t.done = true; }
  removeOwner(ownerId) { for (const t of this.list) if (t.owner === ownerId) t.done = true; }

  /** Host: replicated rows. */
  netRows() {
    const out = [];
    for (const t of this.list) if (!t.done) out.push([t.id, t.shape, q2(t.x), q2(t.y), q2(t.z), q2(t.a), q2(t.b), q2(t.c), q2(t.w), q2(t.t), q2(t.dur), q2(t.hold), t.color]);
    return out;
  }
  /** Client: mirror the host's telegraphs. */
  applyNet(rows) {
    const keep = this._keep || (this._keep = new Set()); keep.clear();
    for (const r of rows || []) {
      if (!Array.isArray(r) || r.length < 13) continue;
      keep.add(r[0]);
      let t = this.byId.get(r[0]);
      if (!t) t = this.add(r[1] | 0, { id: r[0] });
      t.shape = r[1] | 0; t.x = +r[2] || 0; t.y = +r[3] || 0; t.z = +r[4] || 0; t.a = +r[5] || 0; t.b = +r[6] || 0; t.c = +r[7] || 0; t.w = +r[8] || 1;
      // keep local time running between snapshots unless the host is clearly elsewhere
      const ht = +r[9] || 0; if (Math.abs(ht - t.t) > 0.25) t.t = ht;
      t.dur = +r[10] || 0.01; t.hold = +r[11] || 0; t.color = r[12] | 0;
    }
    for (const t of this.list) if (!keep.has(t.id)) t.done = true;
  }

  _slot(t) {
    if (t.slot) return t.slot;
    const kind = ['circle', 'line', 'wave', 'beam', 'tether'][t.shape] || 'circle';
    const s = this.pool[kind].find((p) => !p.used);
    if (!s) return null;
    s.used = true; t.slot = s;
    s.ring.material.color.setHex(t.color); if (s.fill) s.fill.material.color.setHex(t.color);
    return s;
  }
  _free(t) {
    const s = t.slot; if (!s) return;
    s.used = false; s.ring.visible = false; if (s.fill) s.fill.visible = false; t.slot = null;
  }

  update(dt, enemies) {
    this.time += dt;
    const T = this.time;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const t = this.list[i];
      t.t += dt;
      if (t.done || t.t > t.dur + t.hold + 0.05) { this._free(t); this.list.splice(i, 1); this.byId.delete(t.id); continue; }
      const s = this._slot(t);
      if (!s) continue;
      const k = Math.min(1, t.t / Math.max(0.01, t.dur)), live = t.t > t.dur;
      const pulse = 0.75 + 0.25 * Math.sin(T * (8 + k * 18));
      const R = s.ring, F = s.fill;
      switch (t.shape) {
        case 0: { // circle: outline + filling disc; live = pulsing full disc
          const y = this._ground(t.x, t.z) + 0.07;
          R.position.set(t.x, y, t.z); R.scale.setScalar(t.a); R.visible = true;
          R.material.opacity = (live ? 0.85 : 0.45 + 0.4 * k) * pulse;
          F.position.set(t.x, y + 0.01, t.z); F.visible = true;
          F.scale.setScalar(Math.max(0.05, live ? t.a : t.a * k));
          F.material.opacity = live ? 0.3 + 0.12 * Math.sin(T * 6) : 0.12 + 0.2 * k;
          break;
        }
        case 1: { // line: edge strip (full length) + fill growing along it
          const y = this._ground(t.x, t.z) + 0.08;
          R.position.set(t.x, y, t.z); R.rotation.set(0, t.a, 0); R.scale.set(t.c, 1, t.b); R.visible = true;
          R.material.opacity = 0.18 + 0.2 * pulse;
          F.position.set(t.x, y + 0.01, t.z); F.rotation.set(0, t.a, 0); F.scale.set(t.c * 0.8, 1, Math.max(0.05, t.b * (live ? 1 : k))); F.visible = true;
          F.material.opacity = (live ? 0.5 : 0.22 + 0.3 * k) * pulse;
          break;
        }
        case 2: { // wave: full-size outline while charging, then the expanding shock ring
          const y = this._ground(t.x, t.z) + 0.07;
          R.position.set(t.x, y, t.z); R.scale.setScalar(t.a); R.visible = !live; R.material.opacity = (0.3 + 0.4 * k) * pulse;
          const r = live ? Math.min(t.a, (t.t - t.dur) * t.b) : 0;
          F.visible = live && r > 0.2;
          if (F.visible) {
            F.position.set(t.x, y + 0.02, t.z);
            F.scale.setScalar(r);   // ring geometry band = outer 10 % of the radius
            F.material.opacity = 0.95 * (1 - (r / t.a) * 0.5);
          }
          break;
        }
        case 3: case 4: { // beam / tether: cylinder from (x,y,z) to (a,b,c)
          _a.set(t.x, t.y, t.z); _b.set(t.a, t.b, t.c);
          const len = _a.distanceTo(_b);
          if (len < 0.05) { R.visible = false; if (F) F.visible = false; break; }
          _b.sub(_a).divideScalar(len);
          _q.setFromUnitVectors(_z, _b);
          const thin = t.shape === 4 ? 0.06 + 0.05 * pulse : live ? t.w * 0.5 : 0.05 + 0.04 * k;
          R.position.copy(_a); R.quaternion.copy(_q); R.scale.set(thin, thin, len); R.visible = true;
          R.material.opacity = t.shape === 4 ? 0.5 + 0.4 * pulse * k : live ? 0.9 : (0.35 + 0.5 * k) * pulse;
          if (F) {
            F.visible = live;
            if (live) { F.position.copy(_a); F.quaternion.copy(_q); const g = t.w * (1.1 + 0.15 * Math.sin(T * 30)); F.scale.set(g, g, len); F.material.opacity = 0.22; }
          }
          break;
        }
      }
    }
    // generator power links + shield shells
    let li = 0, si = 0;
    for (const e of enemies) {
      if (e.def.tether && li < this.links.length) {
        let boss = null, bd = 80;
        for (const o of enemies) if (o.def.kit && o.isBoss) { const d = o.position.distanceTo(e.position); if (d < bd) { bd = d; boss = o; } }
        if (boss) {
          const L = this.links[li++];
          _a.copy(e.position); _a.y += e.height * 0.85;
          _b.copy(boss.position); _b.y += boss.height * 0.55;
          const len = _a.distanceTo(_b); _b.sub(_a).divideScalar(len || 1);
          L.position.copy(_a); L.quaternion.setFromUnitVectors(_z, _b);
          const w = 0.09 + 0.05 * Math.sin(T * 20 + e.id); L.scale.set(w, w, len); L.visible = true;
          L.material.opacity = 0.55 + 0.3 * Math.sin(T * 13 + e.id);
        }
      }
      if (e.bk?.shielded && si < this.shells.length) {
        const S = this.shells[si++];
        S.position.copy(e.position); S.position.y += e.height * 0.5;
        S.scale.set(e.radius * 1.5 + 0.6, e.height * 0.62 + 0.4, e.radius * 1.5 + 0.6);
        S.rotation.y = T * 0.3;
        S.material.opacity = 0.1 + 0.06 * Math.sin(T * 5) + (e.domeHit || 0) * 0.3;
        e.domeHit = Math.max(0, (e.domeHit || 0) - dt * 3);
        S.visible = true;
      }
    }
    for (; li < this.links.length; li++) this.links[li].visible = false;
    for (; si < this.shells.length; si++) this.shells[si].visible = false;
  }

  /** One of every telegraph mesh, visible, for Game._prewarm (shader compile before the first boss). */
  prewarmGroup(pos) {
    const g = new THREE.Group();
    const objs = [this.pool.circle[0].ring, this.pool.circle[0].fill, this.pool.line[0].fill, this.pool.beam[0].ring, this.links[0], this.shells[0]];
    for (const o of objs) { const c = o.clone(); c.visible = true; c.position.copy(pos); c.scale.setScalar(2); g.add(c); }
    return g;
  }

  clear() { for (const t of this.list) this._free(t); this.list.length = 0; this.byId.clear(); }

  dispose() {
    this.clear();
    this.group.traverse((o) => { if (o.isMesh) o.material.dispose(); });
    for (const k in this.geo) this.geo[k].dispose();
    this.group.parent?.remove(this.group);
  }
}
