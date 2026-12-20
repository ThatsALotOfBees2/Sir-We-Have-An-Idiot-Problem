// Boss expansion test (data/bosses.js + game/bossBrain.js) in headless Chromium.
//   node scripts/bosses-smoke.mjs [baseUrl=http://127.0.0.1:5173] [outDir=shots-bosses] [ids=all|a,b]
// For every scripted boss / mini-boss: spawns it in front of gate 0 (an MG sentry + a cannon tower beside the
// gate, the player in god mode watching), then
//   * checks the intro (banner + 'intro' move), a real model (not the placeholder), boss bar entry,
//   * drives it through every phase with ctx.enemies.damage (phase index, rig.setPhase, banner),
//   * runs ~10 s of sim per phase and records which moves fire, telegraphs, damage dealt to gate / sentries / player,
//   * checks the weak point takes bonus damage (and gated weak points only while exposed),
//   * kills it, checks the payout (Credits + XP), that its generators / pods / telegraphs are cleaned up and the
//     corpse is removed after the death animation,
//   * screenshots it in phase 1 and in its last phase.
// Exits 1 on any failure or page error.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { ENEMIES_BOSSES } from '../src/data/bosses.js';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const base = process.argv[2] || 'http://127.0.0.1:5173';
const out = process.argv[3] || 'shots-bosses';
const idsArg = process.argv[4] || 'all';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(900000);
const errors = [];
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}\n${e.stack}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`[console] ${m.text()}`); });
await page.goto(`${base}/?play=rust_canyon&god=1&nosave=1&quality=low&credits=99999`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__GAME__, null, { timeout: 400000 });
await page.waitForTimeout(1500);

const ids = await page.evaluate((idsArg) => {
  const g = window.__GAME__, E = g.enemies, ctx = g.ctx;
  ctx.waves.timer = 1e9; ctx.waves.round = 20;
  const all = Object.keys(E).filter((id) => E[id].kit);
  // shared test harness on the page
  const H = window.__BT__ = { dmg: { player: 0, gate: 0, turret: 0 }, banners: [] };
  const pt = ctx.player.takeDamage.bind(ctx.player);
  ctx.player.takeDamage = (a, f, info) => { H.dmg.player += a; return pt(a, f, info); };
  ctx.events.on('announce', (b) => H.banners.push(b.title + ' | ' + (b.subtitle || '')));
  return idsArg === 'all' ? all : idsArg.split(',');
}, idsArg);

/** Camera: stand the player ~d m in front of the boss (towards the base), looking at it. */
async function frame(id, dist) {
  await page.evaluate(({ dist }) => {
    const g = window.__GAME__, ctx = g.ctx, e = ctx.enemies.list.find((o) => o.def.kit && o.isBoss) || ctx.enemies.list[0];
    if (!e) return;
    const lane = ctx.world.lane, p = new e.position.constructor();
    const d = Math.min(lane.length - 2, e.pathDist + dist);
    lane.pointAt(d, 0, p); p.y = ctx.world.groundHeight?.(p.x, p.z) ?? 0;
    const yaw = Math.atan2(-(e.position.x - p.x), -(e.position.z - p.z));
    ctx.player.teleport(p, yaw);
    const h = e.position.y + e.height * 0.5 - (p.y + 1.7);
    ctx.player.pitch = Math.atan2(h, Math.hypot(e.position.x - p.x, e.position.z - p.z));
    const G = ctx.game; for (let i = 0; i < 3; i++) { ctx.input.locked = false; G.update(1 / 60); }
  }, { dist });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${out}/${id}.png` });
}

const results = [];
for (const id of ids) {
  let r;
  try {
    r = await page.evaluate(async (id) => {
      const g = window.__GAME__, ctx = g.ctx, E = g.enemies, G = ctx.game, I = ctx.input, H = window.__BT__, EM = ctx.enemies;
      const step = (n, watch) => { for (let i = 0; i < n; i++) { I.locked = false; G.update(1 / 60); watch?.(); } };
      g.killAll(); step(5); g.killAll(); step(5);
      const gate = ctx.chokepoints.list[0];
      gate.hp = gate.maxHp; gate.shieldDownT = 0;
      // towers beside the gate (hack / barrage / siege targets)
      if (!H.towers) {
        const lane = ctx.world.lane, tp = new ctx.player.position.constructor();
        lane.pointAt(gate.cp.dist - 3, gate.cp.width * 0.3, tp); ctx.stratagems._resolve('sentry_mg', tp.clone(), new tp.constructor(0, 0, 1));
        lane.pointAt(gate.cp.dist - 4, -gate.cp.width * 0.3, tp); ctx.stratagems._resolve('sentry_mg', tp.clone(), new tp.constructor(0, 0, 1));
        H.towers = true; step(10);
      }
      for (const t of ctx.targets.list) if (t.kind === 'turret' && !t._bt) { t._bt = true; const f = t.takeDamage; t.takeDamage = (a, i) => { if (i?.source === 'enemy') H.dmg.turret += a; return f(a, i); }; }
      if (!gate.target._bt) { gate.target._bt = true; const f = gate.target.takeDamage; gate.target.takeDamage = (a, i) => { H.dmg.gate += a; return f(a, i); }; }
      for (const t of ctx.targets.list) if (t.kind === 'turret') { t.disabledT = 0; }
      H.dmg.player = H.dmg.gate = H.dmg.turret = 0; H.banners.length = 0;
      const d = E[id];
      const startD = Math.max(3, gate.cp.dist - (d.flying ? 20 : 26));
      const [e] = g.spawn(id, 1, { pathDist: startD, isBoss: true });
      if (!e || !e.bk) return { id, err: 'spawn failed / no kit state' };
      const res = { id, name: d.name, placeholder: !!e.rig.placeholder, meshes: e.meshes.length + e.decals.length, hb: e.rig.hitboxes.length, hp: Math.round(e.maxHp), phases: [], moves: {}, tele: 0, intro: false, bar: EM.bossAlive === e, setPhase: typeof e.rig.setPhase === 'function' };
      const watch = () => {
        if (e.anim.move === 'intro') res.intro = true;
        const mv = e.bk.mv; if (mv) { const k = `${e.bk.phase}:${mv.m.type}`; res.moves[k] = (res.moves[k] || 0) + 1; }
        res.tele = Math.max(res.tele, EM.bfx.list.length);
      };
      const nPh = d.kit.phases.length;
      for (let p = 0; p < nPh; p++) {
        if (p > 0) {
          // knock its hp to just under the next threshold (debug source ignores shields / untargetable)
          let guard = 0;
          while (e.alive && e.hp / e.maxHp > d.kit.phases[p].at - 0.01 && guard++ < 500) EM.damage(e, e.maxHp * 0.01, { source: 'debug', type: 'energy' });
        }
        // generators take the shield off quickly in the late part of each phase (so the weak point test is fair)
        step(60 * 9, watch);
        for (const o of [...EM.list]) if (o.def.tether && o.ownerId === e.id) EM.damage(o, 1e9, { source: 'player', type: 'energy' });
        step(60 * 3, watch);
        res.phases.push({ phase: e.bk.phase, anim: e.anim.phase, hp: +(e.hp / e.maxHp).toFixed(2) });
        if (p === 0) { e.hp = Math.max(e.hp, e.maxHp * 0.95); }
        if (!e.alive) break;
      }
      // weak point: same hit on the weak part vs the body (gated weak spots opened for the test, generators down)
      const ws = d.weakSpot;
      if (ws) {
        for (const o of [...EM.list]) if (o.def.tether && o.ownerId === e.id) EM.damage(o, 1e9, { source: 'debug', type: 'energy' });
        step(2);
        EM._bossEndMove(e, true); e.mode = ''; e.untargetable = false; e.bk.shielded = false;
        const hp0 = e.hp;
        if (d.weakGated) { e.bk.weakOpen = false; res.weakShut = EM.damage(e, 100, { source: 'player', type: 'energy', part: ws.part }); }
        e.bk.weakOpen = true; e.bk.openT = 5;
        res.weakHit = EM.damage(e, 100, { source: 'player', type: 'energy', part: ws.part });
        res.bodyHit = EM.damage(e, 100, { source: 'player', type: 'energy', part: 'body' });
        e.hp = Math.max(1, hp0);
      }
      res.dealt = { ...H.dmg };
      for (const k in res.dealt) res.dealt[k] = Math.round(res.dealt[k]);
      res.banners = H.banners.slice(0, 6);
      res.eid = e.id;
      return res;
    }, id);
  } catch (err) { r = { id, err: String(err?.stack || err).split('\n').slice(0, 3).join(' | ') }; }
  if (!r.err) {
    await frame(id, (await page.evaluate((i) => { const e = window.__GAME__.ctx.enemies.byId.get(i); return e ? Math.max(14, e.height * 2.2 + e.radius * 2) : 20; }, r.eid)));
    // kill + payout + cleanup
    try {
      Object.assign(r, await page.evaluate(async (eid) => {
        const g = window.__GAME__, ctx = g.ctx, EM = ctx.enemies, G = ctx.game, I = ctx.input;
        const e = EM.byId.get(eid);
        if (!e) return { killErr: 'boss vanished before the kill' };
        const cr0 = ctx.economy.credits, xp0 = ctx.economy.xp;
        EM._bossEndMove(e, true); e.mode = ''; e.untargetable = false; e.bk.shielded = false;
        EM.damage(e, e.hp * 50 + 1e9, { source: 'player', type: 'energy', part: 'body' });
        const paid = { credits: ctx.economy.credits - cr0, xp: ctx.economy.xp - xp0 };
        let removed = false, frames = 0;
        for (; frames < 60 * 10; frames++) { I.locked = false; G.update(1 / 60); if (!EM.dying.includes(e)) { removed = true; break; } }
        const leftovers = EM.list.filter((o) => o.ownerId === eid && (o.def.tether || o.def.hatch)).length;
        return { paid, alive: e.alive, removed, deathS: +(frames / 60).toFixed(1), leftovers, teleLeft: EM.bfx.list.filter((t) => t.owner === eid && !t.done).length, bossBar: !!EM.bossAlive };
      }, r.eid));
    } catch (err) { r.killErr = String(err).split('\n')[0]; }
  }
  results.push(r);
  const D = ENEMIES_BOSSES[r.id] || {};
  const E = { credits: D.credits, xp: D.xp, moves: [...new Set((D.kit?.moves || []).map((m) => m.type))], weak: D.weakSpot, phases: D.kit?.phases.length };
  const types = new Set(Object.keys(r.moves || {}).map((k) => k.split(':')[1]));
  const fails = [];
  if (r.err) fails.push(r.err);
  else {
    if (r.placeholder) fails.push('placeholder model');
    if (!r.setPhase) fails.push('rig has no setPhase');
    if (!r.intro) fails.push('no intro');
    if (!r.bar) fails.push('not on the boss bar');
    if (r.phases.length !== E.phases || r.phases.some((p, i) => p.phase !== i || p.anim !== i)) fails.push(`phases ${JSON.stringify(r.phases)}`);
    if (types.size < Math.min(2, E.moves.length)) fails.push(`only moves ${[...types]}`);
    if (!r.tele) fails.push('no telegraph');
    if (r.dealt.player + r.dealt.gate + r.dealt.turret < 1) fails.push('dealt no damage');
    if (E.weak && !(r.weakHit > r.bodyHit * 1.3)) fails.push(`weak ${r.weakHit} vs body ${r.bodyHit}`);
    if (r.weakShut != null && !(r.weakShut < r.weakHit * 0.8)) fails.push(`gated weak spot open while shut (${r.weakShut})`);
    if (r.killErr) fails.push(r.killErr);
    else {
      if (r.alive) fails.push('did not die');
      if (!r.removed) fails.push('corpse never removed');
      if (r.paid.credits < E.credits * 0.5 || r.paid.xp < E.xp * 0.5) fails.push(`payout ${JSON.stringify(r.paid)}`);
      if (r.leftovers) fails.push(`${r.leftovers} generators/pods left`);
      if (r.teleLeft) fails.push(`${r.teleLeft} telegraphs left`);
    }
  }
  console.log(fails.length ? 'FAIL' : 'ok  ', (r.id || id).padEnd(14), fails.length ? fails.join('; ') : '',
    r.err ? '' : `hp=${r.hp} meshes=${r.meshes} hb=${r.hb} moves=${[...types].join(',')} tele=${r.tele} dealt=${JSON.stringify(r.dealt)} weak=${Math.round(r.weakHit)}/${Math.round(r.bodyHit)}${r.weakShut != null ? ` shut=${Math.round(r.weakShut)}` : ''} paid=${JSON.stringify(r.paid)} death=${r.deathS}s`);
  r.fails = fails;
}
if (errors.length) { console.log('\nERRORS:'); for (const e of [...new Set(errors)].slice(0, 30)) console.log(e); }
await browser.close();
const bad = results.filter((r) => r.fails.length).length;
console.log(`\n${results.length} bosses, ${bad} failing, ${errors.length} errors`);
process.exit(bad || errors.length ? 1 : 0);
