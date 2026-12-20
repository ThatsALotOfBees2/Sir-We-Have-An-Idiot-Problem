// Scripted boss behaviour (data/bosses.js `kit`), mixed into EnemyManager.prototype next to enemyAbilities.js.
// Host runs everything; co-op clients only mirror (phase / move / flags in the snapshot row, telegraphs via bfx rows).
//
// e.bk = { phase, mv (active move), cds {id: s}, gcd, intro, stagger, shielded, weakOpen, openT, dmgIn, hitNote }
// Per frame (host): _bossStep(e, dt, lane) from _updateEnemy — returns true while a locking move / intro / stagger
// drives the boss (the normal AI is skipped that frame), false to let the lane AI + def.attack run.
// Every damaging move is telegraphed through enemies.bfx (circles / lines / waves / beams / tethers) for `tele` s first.
import * as THREE from 'three';
import { ENEMIES } from '../data/enemies.js';
import { BALANCE } from '../data/balance.js';
import { rand, clamp } from '../core/utils.js';

/** Move types as replicated to clients (index in the snapshot row) and fed to rigs as anim.move. */
export const BOSS_MOVES = ['', 'intro', 'stagger', 'ring', 'slam', 'barrage', 'beam', 'spin', 'charge', 'burrow', 'summon', 'shieldgen', 'hack', 'nova', 'strafe', 'siege', 'bays', 'field'];
export const BOSS_STAGES = ['', 'tele', 'act'];
const INTRO_T = 2.0, STAGGER_T = 1.2;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _gp = new THREE.Vector3();
const isWall = (t) => t.kind === 'gate' || t.kind === 'barricade';

export const BossMethods = {
  /** spawn(): set up the kit state (host and puppets). */
  _bossInit(e) {
    const kit = e.def.kit;
    e.bk = { phase: 0, mv: null, cds: {}, gcd: 2.5, intro: this.puppet ? 0 : INTRO_T, stagger: 0, shielded: false, weakOpen: false, openT: 0, dmgIn: 0, hitNote: 0, moveIdx: 0, stageIdx: 0, moveT: 0 };
    // stagger the opening cooldowns so the first moves come one by one
    for (const m of kit.moves) e.bk.cds[m.id] = m.cd * rand(0.25, 0.6);
    e.armorNow = kit.phases[0].armor ?? e.def.armor;
    e.speedMul = kit.phases[0].speed || 1;
    const a = e.anim; a.phase = 0; a.move = ''; a.moveStage = ''; a.moveT = 0; a.weakOpen = false; a.shielded = false;
    if (this.puppet) return;
    if (e.isBoss && !e.holo) {
      const ctx = this.ctx;
      ctx.events.emit('announce', { title: e.def.name.toUpperCase(), subtitle: kit.intro || e.def.role, kind: 'boss' });
      ctx.effects.shake(0.5, 0.8);
      for (let i = 0; i < 6; i++) { const ang = (i / 6) * Math.PI * 2; ctx.effects.smoke(_a.set(e.position.x + Math.cos(ang) * e.radius, 0.6, e.position.z + Math.sin(ang) * e.radius), { scale: 1.5 + e.radius * 0.4, duration: 2.5 }); }
      e.bk.intro = INTRO_T;
      // first phase's opening moves (pylons) go up during the intro
      for (const id of kit.phases[0].onEnter || []) e.bk.cds[id] = 0.6;
    }
  },

  /** Weak spot multiplier for a hit on `part` (1 if not the weak spot / gated shut). */
  _weakMult(e, part) {
    const ws = e.def.weakSpot;
    if (!ws || part !== ws.part) return 1;
    if (!e.bk) return ws.mult;
    if (e.def.weakGated && !e.bk.weakOpen) return 1;
    return e.def.kit.phases[e.bk.phase]?.weak ?? ws.mult;
  },

  /** Phase for an hp fraction. */
  _bossPhaseFor(e) {
    const P = e.def.kit.phases, k = e.hp / e.maxHp;
    let p = 0;
    for (let i = 1; i < P.length; i++) if (k <= P[i].at) p = i;
    return p;
  },

  _bossSetAnim(e) {
    const a = e.anim, bk = e.bk, mv = bk.mv;
    let move = '', stage = '', t = 0;
    if (bk.intro > 0) { move = 'intro'; stage = 'act'; t = 1 - bk.intro / INTRO_T; }
    else if (bk.stagger > 0) { move = 'stagger'; stage = 'act'; t = 1 - bk.stagger / STAGGER_T; }
    else if (mv) { move = mv.m.type; stage = mv.stage; t = clamp(mv.t / Math.max(0.01, mv.dur), 0, 1); }
    a.phase = bk.phase; a.move = move; a.moveStage = stage; a.moveT = t; a.weakOpen = bk.weakOpen; a.shielded = bk.shielded;
    bk.moveIdx = Math.max(0, BOSS_MOVES.indexOf(move)); bk.stageIdx = Math.max(0, BOSS_STAGES.indexOf(stage)); bk.moveT = t;
  },

  /** Host per-frame boss logic. Returns true when it drove the boss this frame. */
  _bossStep(e, dt, lane) {
    const ctx = this.ctx, def = e.def, kit = def.kit, bk = e.bk, a = e.anim;
    // generators
    if (this._genCount(e) > 0) bk.shielded = true; else if (bk.shielded) { bk.shielded = false; if (!e.holo) { ctx.events.emit('notify', { text: `${def.name}: shield down!`, kind: 'good', duration: 2, team: true }); ctx.audio?.play('dome_break', { position: e.position }); } }
    bk.hitNote -= dt;
    if (bk.openT > 0) { bk.openT -= dt; bk.weakOpen = bk.openT > 0 || bk.mv?.m.type === 'bays' && bk.mv.stage === 'act'; }
    // phase change
    const want = this._bossPhaseFor(e);
    if (want > bk.phase) this._bossEnterPhase(e, bk.phase + 1);
    for (const id in bk.cds) bk.cds[id] -= dt;
    bk.gcd -= dt;
    let drove = false;
    if (bk.intro > 0) {
      bk.intro -= dt;
      a.state = 'idle'; a.moving = false; a.speed = 0;
      drove = true;
    } else if (bk.stagger > 0) {
      bk.stagger -= dt;
      a.state = 'idle'; a.moving = false; a.speed = 0;
      if (Math.random() < dt * 8) ctx.effects.sparks(_a.copy(e.position).setY(e.position.y + e.height * rand(0.3, 0.9)), 4, 0xffb040);
      drove = true;
    } else {
      if (bk.mv) drove = this._bossMoveStep(e, dt, lane);
      else if (bk.gcd <= 0) this._bossPick(e);
      if (bk.mv && bk.mv.m.lock) drove = true;
    }
    if (drove && e.laser && e.channelT <= 0) e.laser.visible = false;
    this._bossSetAnim(e);
    return drove;
  },

  _genCount(e) { let n = 0; for (const o of this.list) if (o.def.tether && o.ownerId === e.id && o.alive) n++; return n; },

  _bossEnterPhase(e, p) {
    const ctx = this.ctx, def = e.def, kit = def.kit, bk = e.bk, ph = kit.phases[p];
    bk.phase = p;
    this._bossEndMove(e, true);
    bk.stagger = STAGGER_T;
    bk.gcd = STAGGER_T + 0.5;
    e.armorNow = ph.armor ?? e.armorNow;
    e.speedMul = ph.speed || 1;
    e.rig.setPhase?.(p);
    e.windup = 0; e.burstLeft = 0; if (e.channelT > 0) this._endChannel(e);
    ctx.events.emit('announce', { title: `${def.name.toUpperCase()} — PHASE ${p + 1}`, subtitle: ph.title, kind: 'boss' });
    ctx.audio?.play('boss_phase', { position: e.position });
    ctx.audio?.play('boss_roar', { position: e.position, volume: 0.6 });
    ctx.effects.shake(0.45, 0.6);
    ctx.effects.explosion(_a.copy(e.position).setY(e.position.y + e.height * 0.6), Math.min(5, e.radius * 1.2), { color: 0xffa040, shake: false });
    ctx.effects.debris?.(_a, 14, 0x55585e);
    for (const id of ph.onEnter || []) bk.cds[id] = STAGGER_T * 0.6;
    for (const m of kit.moves) bk.cds[m.id] = Math.min(bk.cds[m.id], m.cd * 0.5);
  },

  /** Choose and start the next move. */
  _bossPick(e) {
    const def = e.def, kit = def.kit, bk = e.bk;
    const ready = [];
    for (const m of kit.moves) {
      const onEnter = kit.phases[bk.phase].onEnter?.includes(m.id) && bk.cds[m.id] <= 0;
      if (!onEnter && (!m.ph.includes(bk.phase) || bk.cds[m.id] > 0)) continue;
      if (!this._bossCan(e, m)) continue;
      if (onEnter) { ready.length = 0; ready.push(m); break; }
      ready.push(m);
    }
    if (!ready.length) { bk.gcd = 0.5; return; }
    const m = ready[Math.floor(Math.random() * ready.length)];
    this._bossStart(e, m);
  },

  /** Preconditions per move type. */
  _bossCan(e, m) {
    const ctx = this.ctx, t = e.target;
    switch (m.type) {
      case 'ring': case 'slam': {
        if (m.at === 'target') return !!t && !isWall(t) && t.position.distanceTo(e.position) < (m.range || 20);
        const r = m.range || m.radius;
        return ctx.targets.list.some((o) => o.alive && o.position.distanceTo(e.position) - (o.radius || 0) < r);
      }
      case 'shieldgen': return this._genCount(e) === 0;
      case 'hack': return ctx.targets.list.some((o) => o.alive && o.kind === 'turret' && !(o.disabledT > 2) && o.position.distanceTo(e.position) < m.radius) || !!this._blockerGate(e);
      case 'siege': return !!this._siegeTarget(e);
      case 'charge': return !!t;
      case 'nova': return ctx.targets.list.some((o) => o.alive && o.position.distanceTo(e.position) < m.radius);
      case 'summon': case 'bays': {
        const max = m.max || 99;
        let n = 0; for (const o of this.list) if (o.ownerId === e.id && o.typeId === m.summon) n++;
        return n < max;
      }
      case 'burrow': return !e.flying;
      case 'strafe': return e.flying && !!t;
      default: return true;
    }
  },

  _blockerGate(e) {
    const b = this.ctx.targets.nextBlocker(e.pathDist, e.lateral, 1.5);
    return b && b.kind === 'gate' && b.pathDist - e.pathDist < 60 ? b : null;
  },
  _siegeTarget(e) {
    const ctx = this.ctx;
    const g = this._blockerGate(e);
    if (g && g.pathDist - e.pathDist < 70) return g;
    let best = null, bd = 70;
    for (const o of ctx.targets.list) if (o.alive && o.kind === 'turret') { const d = o.position.distanceTo(e.position); if (d < bd) { bd = d; best = o; } }
    return best || (e.target?.alive ? e.target : null);
  },

  /** Lane point clamped to stay in front of the blocking gate (robots never surface / land behind a standing gate). */
  _laneClamp(e, pathDist, lateral, out, lane) {
    const bl = this.ctx.targets.nextBlocker(e.pathDist, e.lateral, 1.5);
    let d = clamp(pathDist, 0, lane.length - 2);
    if (bl && !e.flying) d = Math.min(d, bl.pathDist - e.radius - 1);
    const lm = Math.max(0, lane.widthAt(d) / 2 - e.radius - 0.4);
    out.d = d; out.l = clamp(lateral, -lm, lm);
    return out;
  },

  /** Up to n target points for barrage / field moves. */
  _bossPicks(e, m, n) {
    const ctx = this.ctx, out = [];
    const near = (kind) => ctx.targets.list.filter((o) => o.alive && o.kind === kind && o.position.distanceTo(e.position) < 80).sort((p, q) => p.position.distanceTo(e.position) - q.position.distanceTo(e.position));
    if (m.pick === 'self') {
      const lane = ctx.world.lane, o = {};
      for (let i = 0; i < n; i++) {
        this._laneClamp(e, e.pathDist + rand(-4, 10), e.lateral + rand(-6, 6), o, lane);
        out.push(lane.pointAt(o.d, o.l, new THREE.Vector3()));
      }
      return out;
    }
    let pool = [];
    if (m.pick === 'turret') pool = [...near('turret'), ...near('player'), ...near('gate')];
    else if (m.pick === 'player') pool = [...near('player'), ...near('turret')];
    else if (m.pick === 'gate') pool = [...near('gate'), ...near('turret')];
    else pool = [...near('player'), ...near('turret'), ...near('gate'), ...near('barricade')];
    if (!pool.length && e.target?.alive) pool.push(e.target);
    if (!pool.length) return out;
    for (let i = 0; i < n; i++) {
      const t = pool[i % pool.length];
      const p = t.position.clone(); p.y = 0;
      // the first shot on each target is dead on (towers can't dodge), repeats scatter (players can)
      if (i >= pool.length || t.kind === 'player') { p.x += rand(-1, 1) * m.radius * (i < pool.length ? 0.3 : 1.2); p.z += rand(-1, 1) * m.radius * (i < pool.length ? 0.3 : 1.2); }
      if (t.kind === 'player' && t.velocity) p.addScaledVector(t.velocity, Math.min(1, m.tele * 0.35));
      out.push(p);
    }
    return out;
  },

  _bossStart(e, m) {
    const ctx = this.ctx, bk = e.bk, bfx = this.bfx, lane = ctx.world.lane, color = m.color ?? 0xff3a20;
    const mv = bk.mv = { m, stage: 'tele', t: 0, dur: m.tele || 0.6, tele: [], hit: new Set(), d: {} };
    const own = { owner: e.id, color };
    const pos = e.position;
    if (m.tele && m.type !== 'summon' && m.type !== 'shieldgen' && m.type !== 'bays') ctx.audio?.play('boss_telegraph', { position: pos, volume: 0.9, pitch: m.lock ? 0.85 : 1.1 });
    const dm = this._dm(e);
    switch (m.type) {
      case 'ring': mv.tele.push(bfx.wave(pos.x, pos.z, m.radius, m.speed || 12, m.width || 1.5, mv.dur, own)); ctx.audio?.play('robot_alert', { position: pos, pitch: 0.5 }); break;
      case 'slam': {
        if (m.at === 'target' && e.target) {
          const o = this._laneClamp(e, lane.project(e.target.position, e.pathDist).dist, lane.project(e.target.position, e.pathDist).lateral, {}, lane);
          mv.d.toD = o.d; mv.d.toL = o.l; mv.d.fromD = e.pathDist; mv.d.fromL = e.lateral;
          const p = lane.pointAt(o.d, o.l, _a);
          mv.tele.push(bfx.circle(p.x, p.z, m.radius, mv.dur, own));
        } else mv.tele.push(bfx.circle(pos.x, pos.z, m.radius, mv.dur, own));
        ctx.audio?.play('robot_alert', { position: pos, pitch: 0.6 });
        break;
      }
      case 'barrage': case 'field': {
        const pts = this._bossPicks(e, m, m.count);
        mv.d.pts = pts; mv.d.done = 0;
        const gap = m.gap || 0;
        pts.forEach((p, i) => {
          const tl = bfx.circle(p.x, p.z, m.radius, mv.dur + i * gap, { ...own, hold: m.type === 'field' ? m.dur : 0 });
          tl.fireAt = mv.dur + i * gap; tl.px = p.x; tl.pz = p.z;
          mv.tele.push(tl);
          // visible ordnance in flight for rockets / acid (cosmetic: the impact is resolved by the telegraph)
          if (m.type === 'barrage' && (m.visual === 'rocket' || m.visual === 'acid')) this._bossLobCosmetic(e, p, tl.fireAt, m.visual === 'acid' ? 0x60ff40 : 0xff8030, i);
        });
        mv.d.lastAt = mv.dur + (pts.length - 1) * gap;
        ctx.audio?.play(m.type === 'field' ? 'robot_emp_charge' : 'mortar_whistle', { position: pos, volume: 0.8 });
        break;
      }
      case 'beam': {
        const t = e.target; if (!t) { bk.mv = null; return; }
        const from = this._muzzle(e), to = ctx.targets.aimPoint(t, _a);
        mv.d.base = Math.atan2(to.x - from.x, to.z - from.z);
        mv.d.dir = Math.random() < 0.5 ? -1 : 1;
        mv.d.dist = clamp(Math.hypot(to.x - from.x, to.z - from.z), 8, m.range);
        // the two edges of the sweep on the ground
        const y0 = mv.d.base - m.arc / 2 * mv.d.dir, y1 = mv.d.base + m.arc / 2 * mv.d.dir;
        mv.tele.push(bfx.line(pos.x, pos.z, y0, mv.d.dist + 6, 2.2, mv.dur, own));
        mv.tele.push(bfx.line(pos.x, pos.z, y1, mv.d.dist + 6, 1.2, mv.dur, { ...own, color: 0xff8040 }));
        mv.d.beam = bfx.beam(from, _b.set(pos.x + Math.sin(y0) * mv.d.dist, 0.2, pos.z + Math.cos(y0) * mv.d.dist), m.width, mv.dur, { ...own, hold: m.dur + 0.1 });
        mv.tele.push(mv.d.beam);
        ctx.audio?.play('railcannon_charge', { position: pos, volume: 0.9 });
        break;
      }
      case 'spin': {
        mv.d.ang = Math.random() * Math.PI * 2; mv.d.beams = [];
        const y = 0.9;
        for (let i = 0; i < m.count; i++) {
          const ang = mv.d.ang + (i / m.count) * Math.PI * 2;
          mv.tele.push(bfx.line(pos.x, pos.z, ang, m.length, 1.6, mv.dur, own));
          const b = bfx.beam(_a.set(pos.x, y, pos.z), _b.set(pos.x + Math.sin(ang) * m.length, y, pos.z + Math.cos(ang) * m.length), 0.8, mv.dur, { ...own, hold: m.dur + 0.1 });
          mv.d.beams.push(b); mv.tele.push(b);
        }
        ctx.audio?.play('railcannon_charge', { position: pos, pitch: 0.8 });
        ctx.events.emit('notify', { text: `${e.def.name}: spinning beams — JUMP them!`, kind: 'warn', duration: 2, team: true });
        break;
      }
      case 'charge': {
        const bl = ctx.targets.nextBlocker(e.pathDist, e.lateral, 1.5);
        let toD = e.pathDist + (m.dist || 30);
        if (bl) toD = Math.min(toD, bl.pathDist - e.radius - 0.4);
        toD = clamp(toD, e.pathDist + 2, lane.length - 2);
        const tl = e.target && !isWall(e.target) ? lane.project(e.target.position, e.pathDist).lateral : e.lateral;
        const o = this._laneClamp(e, toD, tl, {}, lane);
        mv.d.fromD = e.pathDist; mv.d.fromL = e.lateral; mv.d.toD = o.d; mv.d.toL = o.l; mv.d.gate = bl && bl.pathDist - o.d < e.radius + 3 ? bl : null;
        const p1 = lane.pointAt(o.d, o.l, _b);
        const yaw = Math.atan2(p1.x - pos.x, p1.z - pos.z), len = Math.hypot(p1.x - pos.x, p1.z - pos.z) + e.radius;
        mv.tele.push(bfx.line(pos.x, pos.z, yaw, len, m.width || e.radius * 2, mv.dur, own));
        ctx.audio?.play('robot_charge', { position: pos, pitch: 0.6 });
        break;
      }
      case 'burrow': {
        mv.stage = 'dig'; mv.dur = m.dig; mv.d.left = m.erupts || 1;
        e.mode = 'burrow';
        ctx.audio?.play('robot_burrow', { position: pos, pitch: 0.6, volume: 1.4 });
        break;
      }
      case 'summon': mv.dur = 0.8; ctx.audio?.play('robot_alert', { position: pos, pitch: 0.8 }); break;
      case 'shieldgen': mv.dur = 1.2; ctx.audio?.play('dome_up', { position: pos }); break;
      case 'hack': {
        const ts = ctx.targets.list.filter((o) => o.alive && o.kind === 'turret' && !(o.disabledT > 2) && o.position.distanceTo(pos) < m.radius).sort((p, q) => p.position.distanceTo(pos) - q.position.distanceTo(pos)).slice(0, m.count);
        if (!ts.length) { const g = this._blockerGate(e); if (g) ts.push(g); }
        mv.d.targets = ts; mv.d.hp0 = e.hp;
        const from = this._muzzle(e);
        for (const t of ts) { const tt = bfx.tether(from, ctx.targets.aimPoint(t, _a), mv.dur, { ...own, color: 0x60ff90 }); tt.tgt = t; mv.tele.push(tt); }
        ctx.audio?.play('robot_hack', { position: pos, volume: 1.2 });
        ctx.events.emit('notify', { text: `${e.def.name} is hacking ${ts.length} ${ts[0]?.kind === 'gate' ? 'gate shield' : ts.length === 1 ? 'tower' : 'towers'} — hit it hard to break the link!`, kind: 'warn', duration: 2.5, team: true });
        break;
      }
      case 'nova': mv.tele.push(bfx.circle(pos.x, pos.z, m.radius, mv.dur, { ...own, color: 0x80b8ff })); ctx.audio?.play('robot_emp_charge', { position: pos, volume: 1.4 }); break;
      case 'strafe': {
        const t = e.target; if (!t) { bk.mv = null; return; }
        const tp = lane.project(t.position, e.pathDist);
        const d0 = clamp(tp.dist - m.len * 0.45, 0, lane.length - 2), d1 = clamp(d0 + m.len, 0, lane.length - 2);
        const lm = Math.max(0, lane.widthAt(tp.dist) / 2 - 1);
        const lat = clamp(tp.lateral, -lm, lm);
        mv.d.d0 = d0; mv.d.d1 = d1; mv.d.lat = lat; mv.d.fromD = e.pathDist; mv.d.fromL = e.lateral; mv.d.bombs = 0;
        // telegraph: chain of lane segments (the lane curves)
        const segs = 4;
        for (let i = 0; i < segs; i++) {
          const pa = lane.pointAt(d0 + (d1 - d0) * i / segs, lat, _a), pb = lane.pointAt(d0 + (d1 - d0) * (i + 1) / segs, lat, _b);
          mv.tele.push(bfx.line(pa.x, pa.z, Math.atan2(pb.x - pa.x, pb.z - pa.z), pa.distanceTo(pb) + 0.5, m.width, mv.dur, own));
        }
        ctx.audio?.play('jet_flyby', { position: pos, pitch: 0.7 });
        ctx.events.emit('notify', { text: `${e.def.name}: strafing run — get off the red line!`, kind: 'warn', duration: 2, team: true });
        break;
      }
      case 'siege': {
        const t = this._siegeTarget(e); if (!t) { bk.mv = null; return; }
        mv.d.t = t;
        const from = this._muzzle(e), to = ctx.targets.aimPoint(t, _a);
        mv.d.laser = bfx.beam(from, to, m.visual === 'beam' ? 2.2 : 0.5, mv.dur, { ...own, color: m.visual === 'beam' ? 0xffd040 : 0xff3020, hold: m.visual === 'beam' ? 0.5 : 0 });
        mv.tele.push(mv.d.laser);
        mv.tele.push(bfx.circle(t.position.x, t.position.z, m.splash, mv.dur, own));
        ctx.audio?.play(m.visual === 'beam' ? 'railcannon_charge' : 'sniper_charge', { position: pos, volume: 1.3, pitch: 0.7 });
        if (t.kind === 'gate') ctx.events.emit('notify', { text: `${e.def.name} is targeting the gate!`, kind: 'warn', duration: 2, team: true });
        break;
      }
      case 'bays': ctx.audio?.play('pod_incoming', { position: pos, pitch: 0.6 }); break;
    }
    void dm;
  },

  /** Cosmetic shell arriving at p at time `eta` (the telegraph resolves the damage). */
  _bossLobCosmetic(e, p, eta, color, i) {
    const ctx = this.ctx, mz = e.rig.muzzles?.length ? e.rig.muzzles[i % e.rig.muzzles.length] : null;
    let from;
    if (mz) { e.rig.root.updateMatrixWorld(true); from = mz.getWorldPosition(new THREE.Vector3()); } else from = e.position.clone().setY(e.position.y + e.height * 0.8);
    const flight = Math.max(0.5, eta - 0.05), g = 16;
    const vel = new THREE.Vector3((p.x - from.x) / flight, (p.y - from.y + 0.5 * g * flight * flight) / flight, (p.z - from.z) / flight);
    ctx.projectiles.spawn({ team: 'enemy', position: from, velocity: vel, gravity: g, damage: 0, splashRadius: 0, type: 'explosive', visual: 'mortar', color, life: flight + 0.02, cosmetic: true });
  },

  _bossEndMove(e, cancelled = false) {
    const bk = e.bk, mv = bk.mv;
    if (!mv) return;
    for (const t of mv.tele) if (!(t.hold > 0 && !cancelled && t.t < t.dur + t.hold)) t.done = true;
    if (cancelled) for (const t of mv.tele) t.done = true;
    const ph = e.def.kit.phases[bk.phase];
    bk.cds[mv.m.id] = mv.m.cd * (ph.cd || 1) * rand(0.9, 1.1);
    bk.gcd = (e.def.kit.gcd ?? 2.5) * (ph.cd || 1);
    if (mv.m.type === 'burrow' || e.mode === 'leap') {
      if (e.mode === 'burrowed' || e.mode === 'burrow' || e.mode === 'emerge' || e.mode === 'leap') { e.mode = ''; e.untargetable = false; e.position.y = e.flying ? e.position.y : 0; }
    }
    if (mv.m.type === 'bays') bk.openT = 0;
    bk.mv = null;
  },

  /** Advance the active move. Returns true when it moved / posed the boss itself. */
  _bossMoveStep(e, dt, lane) {
    const ctx = this.ctx, bk = e.bk, mv = bk.mv, m = mv.m, a = e.anim, pos = e.position;
    mv.t += dt;
    const dm = this._dm(e);
    const next = (stage, dur) => { mv.stage = stage; mv.t = 0; mv.dur = dur; };
    switch (m.type) {
      case 'ring': {
        if (mv.stage === 'tele') { if (mv.t >= mv.dur) { next('act', m.radius / (m.speed || 12)); e.rig.attack?.(); e.atkSeq++; e.rig.onStep?.(2, true); ctx.audio?.play('explosion_big', { position: pos, volume: 0.8 }); ctx.effects.shake(0.4, 0.4); mv.d.c = pos.clone(); } return !!m.lock; }
        const r = mv.t * (m.speed || 12), w = (m.width || 1.5) + 0.6;
        for (const t of ctx.targets.list) {
          if (!t.alive || mv.hit.has(t)) continue;
          const d = Math.hypot(t.position.x - mv.d.c.x, t.position.z - mv.d.c.z) - (isWall(t) ? (t.radius || 0) * 0.5 : 0);
          if (Math.abs(d - r) > w) continue;
          mv.hit.add(t);
          if (t.kind === 'player' && this._airborne(t)) continue;          // jumped it
          t.takeDamage(m.damage * dm * (isWall(t) ? 1.5 : 1), { type: 'explosive', source: 'enemy', attacker: e, point: mv.d.c });
        }
        if ((mv.d.dust = (mv.d.dust || 0) - dt) <= 0 && r < m.radius) {
          mv.d.dust = 0.12;
          const ang = Math.random() * Math.PI * 2;
          ctx.effects.smoke(_a.set(mv.d.c.x + Math.cos(ang) * r, 0.4, mv.d.c.z + Math.sin(ang) * r), { scale: 1.2, duration: 0.8 });
        }
        if (mv.t >= mv.dur) this._bossEndMove(e);
        return !!m.lock;
      }
      case 'slam': {
        const jump = m.at === 'target' && m.jump && mv.d.toD != null;
        if (mv.stage === 'tele') {
          if (mv.t >= mv.dur) {
            if (jump) { next('act', 0.9); e.mode = 'leap'; ctx.audio?.play('robot_leap', { position: pos, pitch: 0.6 }); }
            else { next('act', 0.35); e.rig.attack?.(); e.atkSeq++; }
          }
          return !!m.lock;
        }
        if (jump) {
          const k = clamp(mv.t / mv.dur, 0, 1);
          e.pathDist = mv.d.fromD + (mv.d.toD - mv.d.fromD) * k; e.lateral = mv.d.fromL + (mv.d.toL - mv.d.fromL) * k;
          lane.pointAt(e.pathDist, e.lateral, pos); pos.y = 4 * 5 * k * (1 - k);
          a.state = 'walk'; a.moving = true; a.modeT = k;
          if (k < 1) return true;
          e.mode = ''; pos.y = 0;
        } else if (mv.t < mv.dur) return !!m.lock;
        const c = mv.tele[0];
        const p = _a.set(c ? c.x : pos.x, 0.5, c ? c.z : pos.z);
        ctx.projectiles.explode(p, m.radius, m.damage * dm, { team: 'enemy', color: m.color ?? 0xffa060 });
        e.rig.onStep?.(2, true); e.rig.attack?.(); e.atkSeq++;
        this._bossEndMove(e);
        return !!m.lock;
      }
      case 'barrage': case 'field': {
        const fieldLive = m.type === 'field';
        for (const tl of mv.tele) {
          if (tl.fired || mv.t < tl.fireAt) continue;
          tl.fired = true;
          const p = _a.set(tl.px, Math.max(0, ctx.world.groundHeight?.(tl.px, tl.pz) ?? 0) + 0.3, tl.pz);
          if (fieldLive) {
            if (m.fire) ctx.effects.fire(p, m.radius, m.dur);
            else ctx.effects.beam(_b.copy(p).setY(p.y + 14), p, { color: m.color ?? 0x90c0ff, duration: 0.25, width: 4, jagged: true });
            tl.live = true;
            ctx.audio?.play(m.fire ? 'napalm' : 'robot_arc', { position: p, volume: 0.8 });
          } else {
            if (m.visual === 'sky' || !m.visual) ctx.effects.beam(_b.copy(p).setY(p.y + 40), p, { color: m.color ?? 0xffa040, duration: 0.18, width: 5, jagged: m.color === 0x90c0ff });
            ctx.projectiles.explode(p, m.radius, m.damage * dm, { team: 'enemy', color: m.color ?? (m.visual === 'acid' ? 0x60ff40 : 0xff8030) });
            if (m.pool) this._addZone('acid', p, m.pool.radius, m.pool.duration, m.pool.dps * dm);
          }
          mv.d.done++;
        }
        if (fieldLive && (mv.d.tick = (mv.d.tick || 0) - dt) <= 0) {
          mv.d.tick = 0.25;
          for (const tl of mv.tele) {
            if (!tl.live || tl.t > tl.dur + tl.hold) continue;
            for (const t of ctx.targets.list) {
              if (!t.alive) continue;
              const dx = t.position.x - tl.px, dz = t.position.z - tl.pz, r = tl.a + (t.radius || 0) * 0.5;
              if (dx * dx + dz * dz > r * r || (t.kind === 'player' && this._airborne(t, 1.4))) continue;
              t.takeDamage(m.dps * 0.25 * dm, { type: m.fire ? 'fire' : 'energy', source: 'enemy', attacker: e, point: _b.set(tl.px, 0.3, tl.pz) });
              if (t.kind === 'turret' && !m.fire) t.disabledT = Math.max(t.disabledT || 0, 0.6);
            }
          }
        }
        const end = mv.d.lastAt + (fieldLive ? m.dur : 0) + 0.1;
        if (mv.t >= end) { for (const tl of mv.tele) tl.done = true; this._bossEndMove(e); }
        else if (fieldLive && mv.t > mv.d.lastAt + 0.2) { mv.stage = 'act'; }
        return false;
      }
      case 'beam': {
        const B = mv.d.beam;
        if (mv.stage === 'tele') {
          if (mv.t >= mv.dur) { next('act', m.dur); e.rig.attack?.(); e.atkSeq++; ctx.audio?.play('laser_hum', { position: pos, volume: 1.2, pitch: 0.6 }); }
          const from = this._muzzle(e); B.x = from.x; B.y = from.y; B.z = from.z;
          a.state = 'windup'; a.attackT = clamp(mv.t / (m.tele || 1), 0, 1);
          return !!m.lock;
        }
        const k = clamp(mv.t / mv.dur, 0, 1);
        const yaw = mv.d.base + (k - 0.5) * m.arc * mv.d.dir;
        e.yaw = yaw; a.aimYaw = 0; a.state = 'attack'; a.attackT = k;
        const from = this._muzzle(e);
        const gy = Math.max(0, ctx.world.groundHeight?.(pos.x + Math.sin(yaw) * mv.d.dist, pos.z + Math.cos(yaw) * mv.d.dist) ?? 0);
        const end = _b.set(pos.x + Math.sin(yaw) * mv.d.dist, gy + 0.2, pos.z + Math.cos(yaw) * mv.d.dist);
        const gate = ctx.chokepoints?.shieldBlock(from, end, _gp);
        if (gate) end.copy(_gp);
        B.x = from.x; B.y = from.y; B.z = from.z; B.a = end.x; B.b = end.y; B.c = end.z;
        if ((mv.d.tick = (mv.d.tick || 0) - dt) <= 0) {
          mv.d.tick = m.tick || 0.1;
          if (gate) { ctx.chokepoints.damageGate(gate.index, m.damage * dm * (m.gateMult || 1), { type: 'energy', source: 'enemy', attacker: e, point: _gp.clone() }); ctx.effects.sparks?.(_gp, 4, 0xffe080); }
          // scorch + damage along the beam (it is a thick ray: anything near the segment)
          const dir = _c.subVectors(end, from); const len = dir.length(); dir.divideScalar(len || 1);
          for (const t of ctx.targets.list) {
            if (!t.alive || isWall(t)) continue;
            const ap = ctx.targets.aimPoint(t, _d);
            const tt = clamp(_a.subVectors(ap, from).dot(dir), 0, len);
            const dd = _a.copy(from).addScaledVector(dir, tt).distanceTo(ap);
            if (dd < (t.radius || 0.5) + m.width * 0.6 + 0.4) t.takeDamage(m.damage * dm, { type: 'energy', source: 'enemy', attacker: e, point: end });
          }
          if (Math.random() < 0.5) ctx.effects.fire?.(end.clone().setY(gy + 0.05), 1.2, 1.5);
        }
        if (mv.t >= mv.dur) this._bossEndMove(e);
        return !!m.lock;
      }
      case 'spin': {
        const y = 0.9;
        if (mv.stage === 'tele') { if (mv.t >= mv.dur) next('act', m.dur); a.state = 'windup'; return true; }
        mv.d.ang += (m.turn || 1) * dt * (e.id % 2 ? 1 : -1);
        a.state = 'attack'; a.attackT = clamp(mv.t / mv.dur, 0, 1);
        const tick = (mv.d.tick = (mv.d.tick || 0) - dt) <= 0;
        if (tick) mv.d.tick = m.tick || 0.15;
        mv.d.beams.forEach((B, i) => {
          const ang = mv.d.ang + (i / m.count) * Math.PI * 2;
          B.x = pos.x; B.y = y; B.z = pos.z; B.a = pos.x + Math.sin(ang) * m.length; B.b = y; B.c = pos.z + Math.cos(ang) * m.length;
          if (!tick) return;
          for (const t of ctx.targets.list) {
            if (!t.alive || isWall(t)) continue;
            const dx = t.position.x - pos.x, dz = t.position.z - pos.z, d = Math.hypot(dx, dz);
            if (d > m.length || d < e.radius * 0.5) continue;
            let da = Math.atan2(dx, dz) - ang; da = Math.atan2(Math.sin(da), Math.cos(da));
            if (Math.abs(da) * d > (t.radius || 0.5) + 0.6) continue;
            if (t.kind === 'player' && this._airborne(t)) continue;
            t.takeDamage(m.damage * dm, { type: 'energy', source: 'enemy', attacker: e, point: _a.set(t.position.x, y, t.position.z) });
          }
        });
        if ((mv.d.snd = (mv.d.snd || 0) - dt) <= 0) { mv.d.snd = 0.5; ctx.audio?.play('laser_hum', { position: pos, volume: 0.8 }); }
        if (mv.t >= mv.dur) this._bossEndMove(e);
        return true;
      }
      case 'charge': {
        if (mv.stage === 'tele') {
          if (mv.t >= mv.dur) { next('act', Math.max(0.3, Math.abs(mv.d.toD - mv.d.fromD) / (m.speed || 12))); ctx.audio?.play('robot_charge', { position: pos }); }
          a.state = 'windup'; a.attackT = clamp(mv.t / (m.tele || 1), 0, 1);
          return true;
        }
        const k = clamp(mv.t / mv.dur, 0, 1);
        const px = pos.x, pz = pos.z;
        e.pathDist = mv.d.fromD + (mv.d.toD - mv.d.fromD) * k; e.lateral = mv.d.fromL + (mv.d.toL - mv.d.fromL) * k;
        lane.pointAt(e.pathDist, e.lateral, pos); if (!e.flying) pos.y = 0;
        const vx = pos.x - px, vz = pos.z - pz;
        if (vx * vx + vz * vz > 1e-6) e.yaw = Math.atan2(vx, vz);
        a.state = 'walk'; a.moving = true; a.speed = Math.hypot(vx, vz) / Math.max(dt, 1e-4); e.mode = '';
        for (const t of ctx.targets.list) {
          if (!t.alive || mv.hit.has(t) || isWall(t)) continue;
          if (Math.hypot(t.position.x - pos.x, t.position.z - pos.z) > e.radius + (t.radius || 0.5) + 0.8) continue;
          mv.hit.add(t);
          t.takeDamage(m.damage * dm * (t.kind === 'turret' ? 2 : 1), { type: 'ballistic', source: 'enemy', attacker: e, point: pos.clone() });
          if (t.kind === 'player') t.pull?.((t.position.x - pos.x) * 0.4, (t.position.z - pos.z) * 0.4);
        }
        if ((mv.d.dust = (mv.d.dust || 0) - dt) <= 0) { mv.d.dust = 0.15; ctx.effects.smoke(_a.copy(pos).setY(0.4), { scale: 0.8 + e.radius * 0.4, duration: 1 }); }
        if (k >= 1) {
          const g = mv.d.gate;
          if (g?.alive) {
            g.takeDamage(m.damage * dm * (m.gateMult || 4), { type: 'ballistic', source: 'enemy', attacker: e, point: pos.clone() });
            ctx.audio?.play('gate_hit', { position: pos, volume: 1.4 });
            ctx.effects.explosion(_a.copy(pos).addScaledVector(_b.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)), e.radius).setY(1.5), 4, { color: 0xffa040 });
          }
          ctx.effects.shake(0.5, 0.5); e.rig.attack?.(); e.atkSeq++; e.rig.onStep?.(2, true);
          e.pathDist -= 1.2;
          this._bossEndMove(e);
        }
        return true;
      }
      case 'burrow': {
        a.moving = false; a.speed = 0; a.state = 'idle';
        if (mv.stage === 'dig') {
          e.mode = 'burrow'; a.mode = 'burrow'; a.modeT = clamp(mv.t / mv.dur, 0, 1);
          if (mv.t > mv.dur * 0.6) e.untargetable = true;
          if ((mv.d.dust = (mv.d.dust || 0) - dt) <= 0) { mv.d.dust = 0.2; ctx.effects.smoke(_a.copy(pos).setY(0.3), { scale: 1 + e.radius * 0.6, duration: 1.4 }); ctx.effects.debris?.(_a, 3, 0x6a5a48); }
          if (mv.t >= mv.dur) {
            next('tele', m.under + m.tele); e.mode = 'burrowed'; e.untargetable = true;
            const t = e.target?.alive && !isWall(e.target) ? e.target : this._siegeTarget(e);
            mv.d.tgt = t;
            mv.d.circle = this.bfx.circle(pos.x, pos.z, m.radius, m.under + m.tele, { owner: e.id, color: 0xffa020 });
            mv.tele.push(mv.d.circle);
            ctx.events.emit('notify', { text: `${e.def.name} went underground — keep moving!`, kind: 'warn', duration: 2, team: true });
          }
          return true;
        }
        if (mv.stage === 'tele') {
          e.mode = 'burrowed'; a.mode = 'burrowed'; a.modeT = 1; e.untargetable = true;
          const C = mv.d.circle, t = mv.d.tgt;
          // the ring tracks the target, then locks for the last `tele` seconds
          if (t?.alive && mv.t < m.under) {
            const tp = lane.project(t.position, e.pathDist);
            const o = this._laneClamp(e, tp.dist, tp.lateral, {}, lane);
            mv.d.toD = o.d; mv.d.toL = o.l;
          }
          if (mv.d.toD != null) {
            const step = 14 * dt;
            e.pathDist += clamp(mv.d.toD - e.pathDist, -step, step);
            e.lateral += clamp(mv.d.toL - e.lateral, -step, step);
            lane.pointAt(e.pathDist, e.lateral, pos); pos.y = 0;
          }
          C.x = pos.x; C.z = pos.z;
          if (mv.t >= m.under && !mv.d.locked) { mv.d.locked = true; C.t = Math.max(C.t, C.dur - m.tele); ctx.audio?.play('robot_burrow', { position: pos, volume: 1.4, pitch: 0.5 }); }
          if ((mv.d.dust = (mv.d.dust || 0) - dt) <= 0) { mv.d.dust = 0.25; ctx.effects.smoke(_a.copy(pos).setY(0.15), { scale: 0.8 + e.radius * 0.4, duration: 1.2 }); }
          if (mv.t >= mv.dur) {
            // erupt
            next('act', 1.1); e.mode = 'emerge'; a.mode = 'emerge'; a.modeT = 0;
            C.done = true;
            ctx.projectiles.explode(_a.copy(pos).setY(0.5), m.radius, m.damage * dm, { team: 'enemy', color: 0xa07850 });
            ctx.audio?.play('robot_emerge', { position: pos, volume: 1.5 });
            ctx.effects.shake(0.6, 0.6); e.rig.onStep?.(2, true);
            for (let i = 0; i < 6; i++) ctx.effects.smoke(_a.set(pos.x + rand(-3, 3), 1, pos.z + rand(-3, 3)), { scale: 2, duration: 2 });
            if (m.wave) { mv.d.wave = { c: pos.clone(), hit: new Set() }; mv.tele.push(this.bfx.wave(pos.x, pos.z, m.wave.radius, m.wave.speed, 1.5, 0.01, { owner: e.id, color: 0xffa020 })); }
            e.atkSeq++;
          }
          return true;
        }
        // act: rising out (targetable again), shockwave rolling out
        e.mode = 'emerge'; a.mode = 'emerge'; a.modeT = clamp(mv.t / mv.dur, 0, 1);
        if (mv.t > mv.dur * 0.25) e.untargetable = false;
        const W = mv.d.wave;
        if (W) {
          const r = mv.t * m.wave.speed;
          for (const t of ctx.targets.list) {
            if (!t.alive || W.hit.has(t)) continue;
            const d = Math.hypot(t.position.x - W.c.x, t.position.z - W.c.z);
            if (Math.abs(d - r) > 2 || r > m.wave.radius) continue;
            W.hit.add(t);
            if (t.kind === 'player' && this._airborne(t)) continue;
            t.takeDamage(m.wave.damage * dm, { type: 'explosive', source: 'enemy', attacker: e, point: W.c });
          }
        }
        if (mv.t >= mv.dur) {
          mv.d.left--;
          e.mode = ''; e.untargetable = false;
          bk.openT = m.expose || 4; bk.weakOpen = true;
          if (mv.d.left > 0) { mv.stage = 'dig'; mv.t = 0; mv.dur = m.dig * 0.6; mv.d.locked = false; mv.d.wave = null; e.mode = 'burrow'; ctx.audio?.play('robot_burrow', { position: pos }); }
          else { this._bossEndMove(e); bk.openT = m.expose || 4; bk.weakOpen = true; ctx.events.emit('notify', { text: `${e.def.name} is exposed — shoot the head vents!`, kind: 'good', duration: 2, team: true }); }
        }
        return true;
      }
      case 'summon': case 'bays': {
        if (m.type === 'bays') {
          if (mv.stage === 'tele') { if (mv.t >= mv.dur) { next('act', m.dur); bk.weakOpen = true; bk.openT = m.dur; this._bossSummon(e, m); ctx.events.emit('notify', { text: `${e.def.name}: hangar bays open — hit the reactor!`, kind: 'good', duration: 2, team: true }); } return false; }
          bk.weakOpen = true;
          if (mv.t >= mv.dur) { bk.weakOpen = false; bk.openT = 0; this._bossEndMove(e); }
          return false;
        }
        if (mv.stage === 'tele' && mv.t >= mv.dur * 0.5) { next('act', 0.4); this._bossSummon(e, m); }
        else if (mv.stage === 'act' && mv.t >= mv.dur) this._bossEndMove(e);
        return false;
      }
      case 'shieldgen': {
        if (mv.stage === 'tele' && mv.t >= mv.dur) {
          next('act', 0.5);
          const n = m.count, o = {};
          for (let i = 0; i < n; i++) {
            const ld = pos.x; void ld;
            this._laneClamp(e, e.pathDist + rand(2, m.spread || 8), (i - (n - 1) / 2) * ((lane.widthAt(e.pathDist) - 4) / Math.max(1, n - 1 || 1)), o, lane);
            const g = this.spawn(m.gen, { owner: e, pathDist: o.d, lateral: o.l, yaw: e.yaw });
            if (g) { ctx.effects.beam(_a.copy(pos).setY(e.height * 0.8), _b.copy(g.position).setY(g.height * 0.8), { color: 0x60b8ff, duration: 0.4, width: 3, jagged: true }); ctx.effects.smoke(_a.copy(g.position).setY(0.4), { scale: 1.2, duration: 1.2 }); }
          }
          e.rig.summon?.(); e.atkSeq++;
          bk.shielded = this._genCount(e) > 0;
          ctx.events.emit('notify', { text: `${e.def.name} raised ${n} shield pylons — destroy them!`, kind: 'warn', duration: 3, team: true });
        } else if (mv.stage === 'act' && mv.t >= mv.dur) this._bossEndMove(e);
        return false;
      }
      case 'hack': {
        const from = this._muzzle(e);
        for (const tl of mv.tele) if (tl.tgt) { tl.x = from.x; tl.y = from.y; tl.z = from.z; const ap = ctx.targets.aimPoint(tl.tgt, _a); tl.a = ap.x; tl.b = ap.y; tl.c = ap.z; if (tl.tgt.kind === 'turret' && tl.tgt.alive) tl.tgt.disabledT = Math.max(tl.tgt.disabledT || 0, 0.3); }
        // heavy damage during the lock-on breaks the link
        if (mv.d.hp0 - e.hp > e.maxHp * 0.04) {
          ctx.events.emit('notify', { text: 'Hack interrupted!', kind: 'good', duration: 1.5, team: true });
          ctx.audio?.play('jam_static', { position: pos, pitch: 1.4 });
          this._bossEndMove(e, true);
          return false;
        }
        if (mv.t >= mv.dur) {
          for (const t of mv.d.targets) {
            if (!t.alive) continue;
            if (t.kind === 'turret') t.disabledT = Math.max(t.disabledT || 0, m.disable);
            else if (t.kind === 'gate') { const g = ctx.chokepoints.list.find((q) => q.target === t); if (g) ctx.chokepoints.shieldDown?.(g.index, m.disable); }
            ctx.effects.beam(from, ctx.targets.aimPoint(t, _a), { color: 0x60ff90, duration: 0.3, width: 3, jagged: true });
            ctx.audio?.play('jam_static', { position: t.position });
          }
          if (mv.d.targets.length) ctx.events.emit('notify', { text: `${mv.d.targets.length} ${mv.d.targets[0].kind === 'gate' ? 'gate shield' : 'tower(s)'} hacked offline!`, kind: 'warn', duration: 2, team: true });
          e.rig.attack?.(); e.atkSeq++;
          this._bossEndMove(e);
        }
        return !!m.lock;
      }
      case 'nova': {
        if (mv.t < mv.dur) { a.state = 'windup'; a.attackT = clamp(mv.t / mv.dur, 0, 1); return !!m.lock; }
        const c = _a.copy(pos).setY(pos.y + e.height * 0.6);
        ctx.audio?.play('robot_emp', { position: c, volume: 1.5 });
        ctx.audio?.play('ems_blast', { position: c });
        ctx.effects.explosion(c, Math.min(6, m.radius * 0.3), { color: 0x80b8ff, shake: false });
        for (let i = 0; i < 10; i++) { const ang = (i / 10) * Math.PI * 2 + Math.random(); ctx.effects.beam(c, _b.set(c.x + Math.sin(ang) * m.radius, 0.3 + Math.random() * 2, c.z + Math.cos(ang) * m.radius), { color: 0x80b8ff, duration: 0.3, width: 2.5, jagged: true }); }
        for (const t of ctx.targets.within(pos, m.radius)) {
          if (t.kind === 'turret') t.disabledT = Math.max(t.disabledT || 0, m.disable);
          else if (t.kind === 'gate') { const g = ctx.chokepoints.list.find((q) => q.target === t); if (g) ctx.chokepoints.shieldDown?.(g.index, m.disable); }
          else if (t.kind === 'player' && !this._airborne(t, 2.5)) t.takeDamage(m.damage * dm, { type: 'energy', source: 'enemy', attacker: e, point: c });
        }
        ctx.effects.shake(0.4, 0.4);
        e.rig.attack?.(); e.atkSeq++;
        ctx.events.emit('notify', { text: `${e.def.name}: EMP overload — towers and gate shields offline`, kind: 'warn', duration: 2, team: true });
        this._bossEndMove(e);
        return !!m.lock;
      }
      case 'strafe': {
        const D = mv.d;
        if (mv.stage === 'tele') {
          // swing round to the start of the run
          const k = clamp(mv.t / mv.dur, 0, 1), s = k * k * (3 - 2 * k);
          e.pathDist = D.fromD + (D.d0 - D.fromD) * s; e.lateral = D.fromL + (D.lat - D.fromL) * s;
          const px = pos.x, pz = pos.z;
          lane.pointAt(e.pathDist, e.lateral, pos); pos.y = e.def.hoverHeight * (1 - 0.35 * s);
          const vx = pos.x - px, vz = pos.z - pz; if (vx * vx + vz * vz > 1e-6) e.yaw = Math.atan2(vx, vz);
          a.state = 'walk'; a.moving = true; a.speed = Math.hypot(vx, vz) / Math.max(dt, 1e-4);
          e.hoverY = pos.y;
          if (mv.t >= mv.dur) next('act', Math.max(0.6, (D.d1 - D.d0) / (m.speed || 20)));
          return true;
        }
        const k = clamp(mv.t / mv.dur, 0, 1);
        const px = pos.x, pz = pos.z;
        e.pathDist = D.d0 + (D.d1 - D.d0) * k; e.lateral = D.lat;
        lane.pointAt(e.pathDist, e.lateral, pos); pos.y = e.def.hoverHeight * 0.65; e.hoverY = pos.y;
        const vx = pos.x - px, vz = pos.z - pz; if (vx * vx + vz * vz > 1e-6) e.yaw = Math.atan2(vx, vz);
        a.state = 'attack'; a.moving = true; a.speed = Math.hypot(vx, vz) / Math.max(dt, 1e-4);
        const want = Math.floor(k * (m.bombs || 8));
        while (D.bombs < want) {
          D.bombs++;
          const bd = D.d0 + (D.d1 - D.d0) * (D.bombs / (m.bombs || 8));
          const p = lane.pointAt(bd, D.lat + rand(-1, 1) * m.width * 0.3, _a); p.y = 0.4;
          ctx.projectiles.explode(p, m.width * 0.75, m.damage * dm, { team: 'enemy', color: 0xff8030 });
          ctx.effects.beam(_b.copy(pos), p, { color: 0xffb040, duration: 0.1, width: 2 });
        }
        if ((D.snd = (D.snd || 0) - dt) <= 0) { D.snd = 0.12; ctx.audio?.play('robot_minigun', { position: pos, volume: 0.7 }); }
        if (k >= 1) this._bossEndMove(e);
        return true;
      }
      case 'siege': {
        const t = mv.d.t, L = mv.d.laser;
        if (!t?.alive) { this._bossEndMove(e, true); return false; }
        const from = this._muzzle(e), to = ctx.targets.aimPoint(t, _a);
        L.x = from.x; L.y = from.y; L.z = from.z; L.a = to.x; L.b = to.y; L.c = to.z;
        e.yaw = Math.atan2(to.x - pos.x, to.z - pos.z);
        if (mv.stage === 'tele') {
          a.state = 'windup'; a.attackT = clamp(mv.t / mv.dur, 0, 1);
          if (mv.t >= mv.dur) {
            next('act', m.visual === 'beam' ? 0.5 : 0.3);
            const dmg = m.damage * dm;
            if (isWall(t)) t.takeDamage(dmg * (m.gateMult || 1), { type: m.visual === 'beam' ? 'energy' : 'explosive', source: 'enemy', attacker: e, point: to.clone() });
            ctx.projectiles.explode(to.clone(), m.splash, dmg * (t.kind === 'turret' ? 1 : 0.35), { team: 'enemy', color: m.visual === 'beam' ? 0xffe060 : 0xffa040 });
            if (t.kind === 'turret' && !isWall(t)) t.takeDamage(dmg * 0.65, { type: 'explosive', source: 'enemy', attacker: e, point: to.clone() });
            ctx.effects.beam(from, to, { color: m.visual === 'beam' ? 0xfff0a0 : 0xffa040, duration: 0.35, width: m.visual === 'beam' ? 8 : 4 });
            ctx.effects.muzzleFlash(from, _b.subVectors(to, from).normalize(), { scale: 4, color: 0xffc060 });
            ctx.audio?.play(m.visual === 'beam' ? 'robot_railgun' : 'robot_cannon', { position: from, volume: 1.6, pitch: 0.6 });
            ctx.effects.shake(0.3, 0.3);
            e.rig.attack?.(); e.atkSeq++;
          }
          return !!m.lock;
        }
        a.state = 'attack';
        if (mv.t >= mv.dur) this._bossEndMove(e);
        return !!m.lock;
      }
    }
    if (mv.t > 30) this._bossEndMove(e, true);
    return false;
  },

  _bossSummon(e, m) {
    const ctx = this.ctx, lane = ctx.world.lane, sd = ENEMIES[m.summon];
    if (!sd) return;
    let alive = 0;
    for (const o of this.list) if (o.ownerId === e.id && o.typeId === m.summon) alive++;
    const n = Math.min(m.count, (m.max || 99) - alive);
    e.rig.summon?.(); e.atkSeq++;
    const o = {};
    for (let i = 0; i < n; i++) {
      let d = e.pathDist, l = e.lateral;
      if (m.where === 'ahead') { d += rand(4, 12); l += rand(-6, 6); }
      else if (m.where === 'around') { const ang = (i / n) * Math.PI * 2; d += Math.cos(ang) * (e.radius + 2); l += Math.sin(ang) * (e.radius + 2); }
      else { d -= e.radius * 0.6; l += rand(-1.5, 1.5); }
      this._laneClamp(e, d, l, o, lane);
      const s = this.spawn(m.summon, { owner: e, pathDist: o.d, lateral: o.l, yaw: e.yaw });
      if (!s) continue;
      if (sd.flying) { s.position.y = e.flying ? e.position.y - 1 : Math.max(1.5, e.height * 0.7); s.hoverY = s.position.y; }
      if (sd.hatch) s.hatchT = sd.hatch.after * rand(0.9, 1.1);
    }
    ctx.audio?.play(m.summon === 'brood_pod' ? 'robot_split' : 'pod_land', { position: e.position, volume: 0.8 });
  },

  /** Egg pods: burst into robots when their timer runs out (host). */
  _hatchStep(e, dt) {
    if (e.hatchT == null) e.hatchT = e.def.hatch.after;
    e.hatchT -= dt;
    e.anim.modeT = clamp(1 - e.hatchT / e.def.hatch.after, 0, 1);
    if (e.hatchT > 0) return false;
    const h = e.def.hatch, ctx = this.ctx;
    for (let i = 0; i < h.count; i++) this.spawn(h.type, { pathDist: e.pathDist + rand(-1, 1), lateral: e.lateral + rand(-1.5, 1.5), yaw: e.yaw });
    ctx.audio?.play('robot_split', { position: e.position });
    ctx.effects.smoke(_a.copy(e.position).setY(0.6), { scale: 1.2, duration: 1.2 });
    this._kill(e, { source: 'self' }, false);
    return true;
  },

  /** Is a player-kind target in the air (jumping a shockwave / beam)? */
  _airborne(t, h = 0.55) {
    const g = this.ctx.world?.groundHeight?.(t.position.x, t.position.z) ?? 0;
    return t.position.y - Math.max(0, g) > h;
  },

  /** Boss died: drop its telegraphs and pylons, pay the bounty banner (host). */
  _bossDied(e) {
    const ctx = this.ctx;
    this._bossEndMove(e, true);
    this.bfx.removeOwner(e.id);
    for (const o of [...this.list]) if (o.ownerId === e.id && (o.def.tether || o.def.hatch)) this._kill(o, { source: 'self', quiet: false }, false);
    if (e.isBoss && !this.puppet) {
      const cr = Math.round(e.def.credits * BALANCE.killCreditMult * (ctx.mods?.stats?.creditGainMult || 1));
      ctx.events.emit('notify', { text: `${e.def.name} destroyed — bounty +${cr} Credits, +${Math.round(e.def.xp * BALANCE.killXpMult)} XP for every squad member`, kind: 'good', duration: 4, team: true });
    }
  },
};
