// Rounds, spawning budget, intermissions, victory. Contract: ARCHITECTURE.md.
import { BALANCE } from '../data/balance.js';
import { ENEMIES, REGULAR_ENEMY_IDS } from '../data/enemies.js';
import { bossesForRound } from '../data/bosses.js';
import { weightedPick, lerp, clamp } from '../core/utils.js';

export class WaveDirector {
  constructor(ctx) {
    this.ctx = ctx;
    this.totalRounds = ctx.mapDef.rounds;
    this.round = 0;
    this.state = 'pregame';
    this.timer = BALANCE.pregameTime;
    this.queue = [];
    this.spawnT = 0;
    this.isBossRound = false;
    this.usedBosses = new Set();   // bosses fought this run (rotation without repeats)
    this.roundBosses = [];
    this._lastTick = 99;
    // co-op client: state mirrors the host (applyNet); no local spawning/announcements
    this.remote = !!ctx.net?.isClient;
    this._remoteCount = 0;
    if (this.remote) return;
    ctx.events.emit('pregame:start', { duration: this.timer });
    setTimeout(() => ctx.events.emit('announce', { title: 'HOLD THE LINE', subtitle: `Robots inbound — ${Math.ceil(this.timer)}s to prepare. [B] Supply panel`, kind: 'info' }), 300);
  }
  get toSpawn() { return this.remote ? this._remoteToSpawn || 0 : this.queue.reduce((n, q) => n + (ENEMIES[q[0] === '*' ? q.slice(1) : q]?.pack || 1), 0); }
  get aliveCount() { return this.remote ? this._remoteAlive ?? this.ctx.enemies.count() : this.ctx.enemies.count(); }

  /** Player ready-up. In co-op this is a vote (round starts when the whole squad is ready). */
  ready() {
    if (this.ctx.net) { this.ctx.net.voteReady?.(); return; }
    this.forceReady();
  }
  /** End pregame / break / intermission now (solo ready, co-op unanimous ready, tests). */
  forceReady() {
    if (this.remote) { this.ctx.net?.voteReady?.(); return; }
    if (this.state === 'pregame' || this.state === 'intermission' || this.state === 'between') this.timer = Math.min(this.timer, 0.01); }
  setRound(n) { if (this.remote) return; this.round = Math.max(0, n - 1); this.state = 'between'; this.timer = 1; }
  skip() { if (this.remote) return; this.queue.length = 0; for (const e of [...this.ctx.enemies.list]) this.ctx.enemies.damage(e, 1e9, { source: 'debug', type: 'energy' }); }

  _buildWave(round) {
    const diff = this.ctx.difficulty;
    // co-op: squad size at the start of each wave (joins/leaves take effect next wave)
    this.playerMult = BALANCE.playerMult(this.ctx.net?.playerCount || 1);
    let budget = Math.round(BALANCE.waveBudget(round, diff) * this.playerMult);
    const pool = REGULAR_ENEMY_IDS.filter((id) => BALANCE.minRoundFor(ENEMIES[id]) <= round);
    const q = [];
    const counts = {};
    let guard = 0;
    while (budget > 0 && guard++ < 40000) {
      const id = weightedPick(pool, (i) => {
        const d = ENEMIES[i];
        if (d.threat > budget + 1) return 0;
        const n = d.pack || 1;
        if (d.threat * n > budget + 1) return 0;
        const age = round - BALANCE.minRoundFor(d);
        // a new type debuts in small numbers, then ramps up over ~3 rounds
        const debut = Math.min(1, 0.35 + age * 0.22);
        return d.weight * debut * (d.threat >= 4 ? 1 + age * 0.08 : Math.max(0.35, 1 - round * 0.02));
      });
      const d = ENEMIES[id];
      const n = d.pack || 1;
      if (d.threat * n > budget + 1) break;
      q.push(id); budget -= d.threat * n; counts[id] = (counts[id] || 0) + n;
    }
    // shuffle a bit, heavies later
    q.sort((a, b) => ENEMIES[a].threat - ENEMIES[b].threat + (Math.random() - 0.5) * 6);
    this.isBossRound = round % BALANCE.bossEvery === 0;
    if (this.isBossRound) {
      // rotation (data/bosses.js): a different boss each boss round, two at once on the final round of 20+ round maps
      const bosses = bossesForRound(round, this.totalRounds, this.usedBosses);
      this.roundBosses = bosses;
      q.splice(Math.floor(q.length * 0.35), 0, bosses[0]);
      if (bosses[1]) q.splice(Math.floor(q.length * 0.6), 0, bosses[1]);
    }
    // mini-bosses: guaranteed on their round, with a boss bar ('*' = spawn as boss)
    for (const id of REGULAR_ENEMY_IDS) if (ENEMIES[id].miniBossRound === round) q.splice(Math.floor(q.length * 0.55), 0, '*' + id);
    return q;
  }

  _startRound() {
    this.round++;
    this.queue = this._buildWave(this.round);
    this.state = 'combat';
    this.spawnT = 0;
    const ctx = this.ctx;
    ctx.audio?.play('round_start');
    const count = this.queue.reduce((n, q) => n + (ENEMIES[q[0] === '*' ? q.slice(1) : q]?.pack || 1), 0);
    ctx.events.emit('round:start', { round: this.round, totalRounds: this.totalRounds, isBoss: this.isBossRound, budget: count });
    const bossNames = this.isBossRound ? this.roundBosses.map((id) => ENEMIES[id]?.name || id).join(' + ') : '';
    ctx.events.emit('announce', { title: `ROUND ${this.round}`, subtitle: this.isBossRound ? `WARNING: ${this.roundBosses.length > 1 ? 'TWO BOSSES' : 'BOSS'} INBOUND — ${bossNames.toUpperCase()}` : `${count} robots detected`, kind: this.isBossRound ? 'boss' : 'info' });
    if (this.isBossRound) { ctx.audio?.play('boss_warning'); ctx.audio?.playMusic?.('boss'); }
  }

  _endRound() {
    const ctx = this.ctx;
    ctx.audio?.play('round_end');
    ctx.events.emit('round:end', { round: this.round });
    ctx.chokepoints.repairAll(BALANCE.roundEndGateRepair);
    if (this.round >= this.totalRounds) {
      this.state = 'victory';
      ctx.events.emit('game:victory', {});
      return;
    }
    if (this.round % BALANCE.intermissionEvery === 0) {
      this.state = 'intermission';
      this.timer = BALANCE.intermissionTime;
      ctx.audio?.play('intermission');
      ctx.audio?.playMusic?.('intermission');
      ctx.events.emit('intermission:start', { round: this.round, duration: this.timer });
      ctx.events.emit('announce', { title: 'INTERMISSION', subtitle: '[B] Supply panel · Visit a terminal [E] to spend XP', kind: 'good' });
    } else {
      this.state = 'between';
      this.timer = BALANCE.betweenRoundsTime;
      ctx.events.emit('announce', { title: `ROUND ${this.round} CLEARED`, kind: 'good' });
    }
  }

  /** Co-op client: mirror the host's round state ('w' message, see src/net/NetHost.js). */
  applyNet(m) {
    const states = ['pregame', 'combat', 'between', 'intermission', 'victory'];
    if (states.includes(m.st)) this.state = m.st;
    this.round = m.r | 0; this.totalRounds = m.tr | 0 || this.totalRounds;
    if (typeof m.tm === 'number') this.timer = m.tm;
    this._remoteToSpawn = m.ts | 0; this._remoteAlive = m.ac | 0;
    this.isBossRound = !!m.boss;
  }

  update(dt) {
    const ctx = this.ctx;
    if (this.remote) {
      // count down locally between host updates (smooth HUD timer + ticks)
      if (this.state !== 'combat' && this.state !== 'victory') {
        this.timer = Math.max(0, this.timer - dt);
        const sec = Math.ceil(this.timer);
        if (sec <= 5 && sec !== this._lastTick && sec > 0) { this._lastTick = sec; ctx.audio?.play('countdown_tick'); }
        if (sec > 5) this._lastTick = 99;
      }
      return;
    }
    if (this.state === 'victory') return;
    if (this.state === 'pregame' || this.state === 'between' || this.state === 'intermission') {
      this.timer -= dt;
      const sec = Math.ceil(this.timer);
      if (sec <= 5 && sec !== this._lastTick && sec > 0) { this._lastTick = sec; ctx.audio?.play('countdown_tick'); }
      if (this.timer <= 0) {
        if (this.state === 'intermission') {
          ctx.events.emit('intermission:end', { round: this.round });
          if (ctx.game.modal === ctx.ui.intermission) ctx.game.closeModal();
          ctx.audio?.playMusic?.('combat');
        }
        this._lastTick = 99;
        this._startRound();
      }
      return;
    }
    // combat
    const cap = Math.min(BALANCE.maxAliveCap, Math.round((BALANCE.maxAliveBase + this.round * BALANCE.maxAlivePerRound) * (this.playerMult || 1)));
    this.spawnT -= dt;
    if (this.queue.length && this.spawnT <= 0 && ctx.enemies.count() < cap) {
      const entry = this.queue[0];
      const mini = entry[0] === '*', id = mini ? entry.slice(1) : entry;
      const d = ENEMIES[id];
      const alive = d.maxAlive ? ctx.enemies.list.filter((e) => e.typeId === id && !e.holo).length : 0;
      const n0 = d.pack || 1;
      if (n0 > 1 && ctx.enemies.count() + n0 > cap + 2) { /* wait for room for the whole pack */ }
      else if (!d.maxAlive || alive < d.maxAlive) {
        this.queue.shift();
        if (mini) {
          // scripted mini-bosses announce themselves on spawn (bossBrain _bossInit)
          if (!d.kit) ctx.events.emit('announce', { title: d.name.toUpperCase(), subtitle: `WARNING: ${d.role.toUpperCase()} INBOUND`, kind: 'boss' });
          ctx.audio?.play('boss_warning');
        }
        const n = d.pack || 1;
        if (n > 1) {
          // a pack comes in as a loose formation
          const w = ctx.world.lane.widthAt(2), lm = Math.max(0, w / 2 - d.radius - 1), c = (Math.random() * 2 - 1) * lm * 0.6;
          for (let i = 0; i < n; i++) ctx.enemies.spawn(id, { pathDist: 1 + (i % 2) * 1.4 + Math.random() * 0.5, lateral: clamp(c + (i - (n - 1) / 2) * (d.radius * 2 + 0.6), -lm, lm) });
        } else ctx.enemies.spawn(id, { isBoss: !!d.boss || mini });
      } else this.queue.push(this.queue.shift());
      const k = clamp((this.round - 1) / 25, 0, 1);
      this.spawnT = lerp(BALANCE.spawnInterval[0], BALANCE.spawnInterval[1], k) * (0.6 + Math.random() * 0.8);
    }
    // the wave is spent: leftover mines / sentry nests / gnats / decoys don't hold the round open
    if (!this.queue.length && ctx.enemies.count() > 0 && (this._lingerT = (this._lingerT || 0) - dt) <= 0) {
      this._lingerT = 0.5;
      if (ctx.enemies.list.every((e) => e.holo || (e.def.summonOnly && e.def.lifetime))) for (const e of [...ctx.enemies.list]) ctx.enemies.damage(e, 1e9, { source: 'self', quiet: true, type: 'energy' });
    }
    if (!this.queue.length && ctx.enemies.count() === 0) this._endRound();
  }
  dispose() {}
}
