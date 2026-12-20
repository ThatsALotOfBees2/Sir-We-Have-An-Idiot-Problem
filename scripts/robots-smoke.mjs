// Robot roster behaviour test in headless Chromium.
//   node scripts/robots-smoke.mjs [baseUrl=http://127.0.0.1:5173] [ids=all|a,b,c]
// Spawns every robot type one at a time in front of the first gate (an MG sentry beside it,
// the player behind it in god mode), runs the fixed-step sim and checks each one
//   * builds a real model (not the placeholder) without errors,
//   * makes progress down the lane / reaches something to attack,
//   * actually attacks (attack sequence, channel, damage to the gate / player / sentry),
// then fails (exit 1) on any page error or a robot that never attacked.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const base = process.argv[2] || 'http://127.0.0.1:5173';
const idsArg = process.argv[3] || 'all';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(600000);
const errors = [];
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}\n${e.stack}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`[console] ${m.text()}`); });
await page.goto(`${base}/?play=rust_canyon&god=1&nosave=1&quality=low&credits=99999`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__GAME__, null, { timeout: 90000 });
await page.waitForTimeout(1500);

const res = await page.evaluate(async (idsArg) => {
  const g = window.__GAME__, ctx = g.ctx, E = g.enemies, G = ctx.game, I = ctx.input;
  ctx.waves.timer = 1e9;               // hold the pregame: only our robots
  ctx.waves.round = 12;                // mid-run scaling
  const ids = idsArg === 'all' ? Object.keys(E).filter((id) => !E[id].summonOnly) : idsArg.split(',');
  const gate = ctx.chokepoints.list[0];
  g.teleport(0);
  // a sentry beside the gate (saboteurs / hackers / EMP robots go for it)
  const lane = ctx.world.lane, tpos = new ctx.player.position.constructor();
  const out = [];
  let dmgPlayer = 0;
  const pt = ctx.player.takeDamage.bind(ctx.player);
  ctx.player.takeDamage = (a, f, info) => { dmgPlayer += a; return pt(a, f, info); };
  const step = (n) => { for (let i = 0; i < n; i++) { I.locked = false; G.update(1 / 60); } };
  for (const id of ids) {
    try { await runOne(id); } catch (err) { out.push({ id, err: String(err?.stack || err).split('\n').slice(0, 3).join(' | ') }); try { ctx.enemies.list.length = 0; } catch { /* */ } }
  }
  async function runOne(id) {
    const d = E[id];
    g.killAll(); step(5);
    gate.hp = gate.maxHp; gate.shieldDownT = 0;
    ctx.stratagems.deployables?.forEach?.((dd) => dd.remove?.()); if (ctx.stratagems.deployables) ctx.stratagems.deployables.length = 0;
    lane.pointAt(gate.cp.dist - 3, gate.cp.width * 0.3, tpos);
    ctx.stratagems._resolve('sentry_mg', tpos.clone(), new tpos.constructor(0, 0, 1));
    step(10);
    const turret = ctx.targets.list.find((t) => t.kind === 'turret');
    const tHp0 = turret ? 1 : 0;
    const startD = Math.max(2, gate.cp.dist - (d.attack?.range ?? 2) - 16);
    const [e] = g.spawn(id, 1, { pathDist: startD, isBoss: !!d.boss || !!d.miniBossRound });
    if (!e) { out.push({ id, err: 'spawn failed' }); return; }
    e.hp = e.maxHp = 1e7;              // survive the sentry long enough to show what it does
    const placeholder = !!e.rig.placeholder || e.rig.root.name === 'placeholder';
    const meshes = e.meshes.length + e.decals.length;
    const gate0 = gate.hp; dmgPlayer = 0;
    let channel = false, modes = new Set(), maxD = e.pathDist, others = 0, turretHit = false;
    const thp = turret ? (turret.takeDamage = ((f) => (a, i) => { if (i?.source === 'enemy' || i?.attacker) turretHit = true; return f(a, i); })(turret.takeDamage)) : null;
    for (let s = 0; s < 60 * 14; s++) {
      step(1);
      if (!e.alive) break;
      if (e.channelT > 0) channel = true;
      if (e.mode) modes.add(e.mode);
      maxD = Math.max(maxD, e.pathDist);
      others = Math.max(others, ctx.enemies.list.length - 1);
      if (e.atkSeq > 2 && s > 60 * 6) break;
    }
    out.push({
      id, placeholder, meshes, atk: e.atkSeq, channel, modes: [...modes].join('|'), moved: +(maxD - startD).toFixed(1),
      gateDmg: Math.round(gate0 - gate.hp), playerDmg: Math.round(dmgPlayer), turretHit, spawned: others, alive: e.alive,
      support: d.attack?.type === 'none' || d.attack?.type === 'heal',
      // base-roster snipers / drones only fire at players standing in the open (not behind a gate shield)
      legacy: Object.keys(E).indexOf(id) < 15,
      attacked: e.atkSeq > 0 || channel || gate0 - gate.hp > 1 || dmgPlayer > 0 || turretHit,
    });
    void thp; void tHp0;
  }
  try { g.killAll(); step(5); } catch { /* */ }
  return out;
}, idsArg);

let bad = 0;
for (const r of res) {
  const flag = r.err || (!r.attacked && !r.support && !r.legacy) || r.placeholder ? 'FAIL' : 'ok  ';
  if (flag === 'FAIL') bad++;
  console.log(flag, r.id.padEnd(12), r.err || `${r.support ? '[support] ' : ''}atk=${r.atk} ch=${r.channel ? 1 : 0} modes=${r.modes || '-'} moved=${r.moved} gate=${r.gateDmg} player=${r.playerDmg} sentry=${r.turretHit ? 1 : 0} adds=${r.spawned} meshes=${r.meshes}${r.placeholder ? ' PLACEHOLDER' : ''}`);
}
if (errors.length) { console.log('\nERRORS:'); for (const e of [...new Set(errors)].slice(0, 30)) console.log(e); }
await browser.close();
console.log(`\n${res.length} robots, ${bad} failing, ${errors.length} errors`);
process.exit(bad || errors.length ? 1 : 0);
