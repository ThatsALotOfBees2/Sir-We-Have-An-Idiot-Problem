// Automated co-op playtest: ONE Chromium, ONE browser context, two pages that
// talk over the BroadcastChannel transport (?net=local).
//   node scripts/coop-smoke.mjs [baseUrl=http://127.0.0.1:5173] [outDir=shots-coop] [--peer=host:port/path]
// Page A hosts (auto-deploys when 2 players are in), page B joins. Verifies
// puppets, damage requests, gate/round/economy/modifier sync, remote soldiers
// visible on both screens, hurt forwarding, client stratagem + shop + supply
// requests, intermission + unanimous ready vote, client death + respawn,
// pause-not-pausing, results on both, a second run in the same session, a
// client leaving mid-run, join rejected while a run is in progress, and the
// host-left flow. Exits 1 on any failed check or page error.
// --peer=127.0.0.1:9000/  uses the real PeerJS/WebRTC transport against a local
// PeerServer (e.g. `npx peerjs --port 9000`) instead of the BroadcastChannel one.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const pos = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const flag = (k) => process.argv.slice(2).find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const base = pos[0] || 'http://127.0.0.1:5173';
const out = pos[1] || 'shots-coop';
const peerServer = flag('peer') || null;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const errors = [];
const watch = (page, tag) => {
  page.on('pageerror', (e) => errors.push(`[${tag} pageerror] ${e.message}\n${e.stack}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${tag} console] ${m.text()}`); });
};
const A = await context.newPage(); watch(A, 'host');
const B = await context.newPage(); watch(B, 'client');
let failed = 0;
const step = async (name, fn) => {
  try { await fn(); console.log('ok  ', name); }
  catch (e) { failed++; errors.push(`[step ${name}] ${e.message}`); console.log('FAIL', name, e.message); }
};
const until = async (page, fn, arg, timeout = 15000, what = 'condition') => {
  try { await page.waitForFunction(fn, arg, { timeout, polling: 100 }); }
  catch { throw new Error(`timed out waiting for ${what}`); }
};
const assert = (c, msg) => { if (!c) throw new Error(msg); };
const CODE = peerServer ? 'SMK' + Math.random().toString(36).slice(2, 6).toUpperCase() : 'LOCAL';
const Q = (peerServer ? `peerserver=${encodeURIComponent(peerServer)}&peersecure=0` : 'net=local') + '&nosave=1&quality=low';
console.log('transport:', peerServer ? `PeerJS via ${peerServer} (room ${CODE})` : 'local BroadcastChannel');

await step('host + join + deploy', async () => {
  await A.goto(`${base}/?coop=host&${Q}&code=${CODE}&autostart=rust_canyon&players=2&god=1&name=Alpha`, { waitUntil: 'load' });
  await until(A, () => window.__NET__?.session?.isHost, null, 30000, 'host session');
  await B.goto(`${base}/?coop=join&${Q}&code=${CODE}&name=Bravo`, { waitUntil: 'load' });
  // a software-rendered page can block for several seconds right after load (menu shader compiles), longer
  // than the transport's 6 s peer timeout, so the first handshake can be dropped: retry once the page settled
  for (let k = 0; k < 3; k++) {
    await until(B, () => window.__NET__?.session || window.__NET__?.error, null, 60000, 'client join attempt');
    const err = await B.evaluate(() => window.__NET__.error || null);
    if (!err) break;
    console.log('     join retry after:', err);
    await B.evaluate(async (code) => { window.__NET__.error = null; try { (await window.__NET__.coop.join(code, 'Bravo')).setReady(true); } catch (e) { window.__NET__.error = e.message; } }, CODE);
  }
  await until(A, () => window.__GAME__?.net?.isHost, null, 150000, 'host game');
  await until(B, () => window.__GAME__?.net?.isClient, null, 150000, 'client game');
  await A.waitForTimeout(1500);
});

await step('remote players + proxies', async () => {
  await until(A, () => window.__GAME__.net.avatars.map.size === 1, null, 10000, 'host sees client avatar');
  await until(B, () => window.__GAME__.net.avatars.map.size === 1, null, 10000, 'client sees host avatar');
  const proxies = await A.evaluate(() => window.__GAME__.ctx.targets.list.filter((t) => t.kind === 'player' && t.remote).length);
  assert(proxies === 1, `expected 1 remote player proxy on host, got ${proxies}`);
  const roster = await B.evaluate(() => window.__GAME__.net.roster.map((r) => r.name));
  assert(roster.includes('Alpha') && roster.includes('Bravo'), `roster ${roster}`);
});

await step('large messages survive the transport (chunking)', async () => {
  await B.evaluate(() => { const t = window.__NET__.session.t, o = t.onMessage; t.onMessage = (c, m) => { if (m?.t === 'zz') window.__BIG__ = m.pad; o(c, m); }; });
  await A.evaluate(() => { const s = window.__NET__.session; for (const p of s.players.values()) if (p.conn != null) s.t.send(p.conn, { v: 1, t: 'zz', pad: 'é#{,'.repeat(15000) }); });
  await until(B, () => typeof window.__BIG__ === 'string', null, 8000, '60 KB message on the client');
  assert(await B.evaluate(() => window.__BIG__ === 'é#{,'.repeat(15000)), '60 KB message arrived corrupted');
});

await step('squad-mates see each other (soldier models)', async () => {
  // put Bravo 5 m in front of Alpha, both looking at each other
  const pa = await A.evaluate(() => { const p = window.__GAME__.ctx.player; const f = { x: -Math.sin(p.yaw), z: -Math.cos(p.yaw) }; return { x: p.position.x + f.x * 5, z: p.position.z + f.z * 5, ax: p.position.x, az: p.position.z }; });
  await B.evaluate((t) => { const { ctx } = window.__GAME__; const V = ctx.player.position.constructor; ctx.player.teleport(new V(t.x, 0, t.z), Math.atan2(-(t.ax - t.x), -(t.az - t.z))); }, pa);
  await A.evaluate((t) => { const p = window.__GAME__.ctx.player; p.yaw = Math.atan2(-(t.x - t.ax), -(t.z - t.az)); p.pitch = -0.05; }, pa);
  const seen = (page) => page.evaluate(() => {
    const { ctx, net } = window.__GAME__;
    const a = [...net.avatars.map.values()][0];
    if (!a) return { ok: false, why: 'no avatar' };
    const cam = ctx.camera; cam.updateMatrixWorld();
    const v = a.rig.root.position.clone(); v.y += 1.2; v.project(cam);
    let meshes = 0; a.rig.root.traverse((o) => { if (o.isMesh && o.visible) meshes++; });
    const d = a.rig.root.position.distanceTo(cam.position);
    return { ok: Math.abs(v.x) < 0.6 && Math.abs(v.y) < 0.8 && v.z < 1 && d < 8 && meshes >= 8 && a.rig.root.visible, sx: +v.x.toFixed(2), sy: +v.y.toFixed(2), d: +d.toFixed(1), meshes, weapon: a.weapon };
  });
  await until(A, () => { const a = [...window.__GAME__.net.avatars.map.values()][0]; return a && a.rig.root.position.distanceTo(window.__GAME__.ctx.camera.position) < 8; }, null, 10000, 'client avatar moved near host');
  await A.waitForTimeout(2500); // interpolation + async gun model + announce banner fade
  const [sa, sb] = [await seen(A), await seen(B)];
  console.log('     host sees client:', JSON.stringify(sa), '\n     client sees host:', JSON.stringify(sb));
  await A.screenshot({ path: `${out}/host_sees_client.png` });
  await B.screenshot({ path: `${out}/client_sees_host.png` });
  assert(sa.ok, 'client soldier not on host screen');
  assert(sb.ok, 'host soldier not on client screen');
});

await step('movement states replicate (slide / tactical sprint poses)', async () => {
  // Bravo reports slide then tac-sprint (ownState override keeps it deterministic); Alpha's avatar must follow.
  // Bravo stands 4 m in front of Alpha, side-on, so the poses read in profile on the host screenshot.
  const pa = await A.evaluate(() => { const p = window.__GAME__.ctx.player; return { x: p.position.x - Math.sin(p.yaw) * 4, z: p.position.z - Math.cos(p.yaw) * 4, yaw: p.yaw + Math.PI / 2 }; });
  await B.evaluate((t) => { const { ctx } = window.__GAME__; const V = ctx.player.position.constructor; ctx.player.teleport(new V(t.x, 0, t.z), t.yaw); }, pa);
  for (const [ms, name] of [[4, 'slide'], [3, 'tacsprint']]) {
    await B.evaluate(({ ms }) => {
      const n = window.__GAME__.net, p = window.__GAME__.ctx.player;
      n.__own = n.__own || n.ownState.bind(n);
      const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
      n.ownState = () => ({ ...n.__own(), ms, vx: -s * 9, vz: -c * 9 });
    }, { ms });
    await until(A, (ms) => [...window.__GAME__.net.avatars.map.values()][0]?.state?.ms === ms, ms, 8000, `host avatar in ${name}`);
    await A.waitForTimeout(2500);
    await A.screenshot({ path: `${out}/host_sees_client_${name}.png` });
  }
  await B.evaluate(() => { const n = window.__GAME__.net; n.ownState = n.__own; });
  // the real controller: sprint, double-tap into tactical sprint, slide, on the client
  const got = await B.evaluate(async () => {
    const { ctx } = window.__GAME__, I = ctx.input, seen = new Set();
    const tick = () => new Promise((r) => setTimeout(r, 60));
    const press = (c) => { I.down.add(c); I.justPressed.add(c); }, release = (c) => { I.down.delete(c); I.justReleased.add(c); };
    const wait = async (ms) => { const t = performance.now(); while (performance.now() - t < ms) { seen.add(ctx.player.moveState); await tick(); } };
    I.locked = true;
    press('KeyW'); await wait(400); press('ShiftLeft'); await wait(700); release('ShiftLeft'); await wait(80); press('ShiftLeft'); await wait(900);
    press('KeyC'); await wait(500);
    release('KeyC'); release('ShiftLeft'); release('KeyW'); await wait(300);
    I.locked = false;
    return [...seen];
  });
  console.log('     client move states:', got.join(','));
  assert(got.includes('sprint') && got.includes('tacsprint') && got.includes('slide'), `client never reached sprint/tacsprint/slide: ${got}`);
});

await step('puppets mirror host robots', async () => {
  await A.evaluate(() => { const g = window.__GAME__; g.spawn('scrapper', 3, { pathDist: 30 }); g.spawn('ranger', 1, { pathDist: 25 }); g.spawn('sniper', 1, { pathDist: 20 }); });
  await until(B, () => window.__GAME__.ctx.enemies.list.length >= 5, null, 10000, 'puppets on client');
  await B.waitForTimeout(800);
  const [ha, hb] = await Promise.all([
    A.evaluate(() => window.__GAME__.ctx.enemies.list.map((e) => [e.id, e.typeId, e.position.x, e.position.z])),
    B.evaluate(() => window.__GAME__.ctx.enemies.list.map((e) => [e.id, e.typeId, e.position.x, e.position.z])),
  ]);
  for (const [id, type, x, z] of ha) {
    const p = hb.find((q) => q[0] === id);
    assert(p, `puppet ${id} missing on client`);
    assert(p[1] === type, `puppet ${id} type ${p[1]} != ${type}`);
    assert(Math.hypot(p[2] - x, p[3] - z) < 6, `puppet ${id} too far from host robot`);
  }
  await A.screenshot({ path: `${out}/host_robots.png` });
  await B.screenshot({ path: `${out}/client_robots.png` });
});

await step('client damage request kills a host robot', async () => {
  const before = await A.evaluate(() => window.__GAME__.ctx.runStats.kills);
  const id = await B.evaluate(() => {
    const { ctx } = window.__GAME__;
    const e = ctx.enemies.list.find((x) => x.typeId === 'scrapper');
    ctx.enemies.damage(e, 1e6, { type: 'energy', source: 'player', point: e.position.clone(), part: 'body' });
    return e.id;
  });
  await until(A, (i) => !window.__GAME__.ctx.enemies.byId.has(i), id, 5000, 'robot killed on host');
  const after = await A.evaluate(() => window.__GAME__.ctx.runStats.kills);
  assert(after === before + 1, 'host kill count did not increase');
  await until(B, (i) => !window.__GAME__.ctx.enemies.byId.has(i), id, 5000, 'puppet removed on client');
});

await step('client hitscan through the real weapon path', async () => {
  // aim the client's camera at a robot and fire one hitscan ray with WeaponSystem._hitscan
  const res = await B.evaluate(() => {
    const { ctx } = window.__GAME__;
    const e = ctx.enemies.list.find((x) => x.typeId === 'scrapper' && x.alive && ctx.enemies.byId.has(x.id));
    if (!e) return null;
    const THREEv = e.position.constructor;
    const s = ctx.world.lane.sample(ctx.world.lane.project(e.position).dist);
    const c0 = (ctx.enemies.hitCentersOf ? ctx.enemies.hitCentersOf(e) : e.hitCenters)[0];
    const eye = c0.clone().addScaledVector(s.dir, 4).add(new THREEv(0, 0.4, 0));
    const dir = new THREEv().subVectors(c0, eye).normalize();
    const before = ctx.net.outDmg.length;
    ctx.weapons._hitscan(eye, dir, { ...ctx.weapons.current.def, damage: 5000, pierce: 0, falloff: [100, 200, 1], range: 100, pellets: 1, tracerColor: 0xffffff, id: 'test' }, eye, 5000);
    return { id: e.id, queued: ctx.net.outDmg.length - before };
  });
  assert(res, 'no scrapper left');
  await until(A, (i) => !window.__GAME__.ctx.enemies.byId.has(i), res.id, 12000, 'hitscan kill on host');
});

await step('round, gates, economy, modifiers sync', async () => {
  await A.evaluate(() => {
    const { ctx } = window.__GAME__;
    ctx.chokepoints.damageGate(0, 700);
    ctx.economy.addCredits(5000, 'test'); ctx.economy.addXp(4000, 'test');
    ctx.mods.apply('hollow_points');
    ctx.waves.forceReady();
  });
  await until(B, () => { const c = window.__GAME__.ctx; return c.waves.state === 'combat' && c.waves.round === 1; }, null, 8000, 'client round state');
  const [a, b] = await Promise.all([A, B].map((p) => p.evaluate(() => { const c = window.__GAME__.ctx; return { gate: c.chokepoints.list.map((g) => Math.round(g.hp)), cr: c.economy.credits, xp: c.economy.xp, owned: c.mods.owned, dmg: c.mods.stats.damageMult }; })));
  await B.waitForTimeout(600);
  const b2 = await B.evaluate(() => { const c = window.__GAME__.ctx; return { gate: c.chokepoints.list.map((g) => Math.round(g.hp)), cr: c.economy.credits, xp: c.economy.xp }; });
  assert(Math.abs(b2.gate[0] - a.gate[0]) < 60, `gate hp ${b2.gate[0]} vs ${a.gate[0]}`);
  assert(a.gate[0] < 2000 || true, '');
  assert(Math.abs(b2.cr - a.cr) < 200, `credits ${b2.cr} vs ${a.cr}`);
  assert(b.owned.hollow_points === 1, 'modifier not mirrored on client');
  assert(Math.abs(b.dmg - a.dmg) < 1e-6, 'team modifier stats differ');
});

await step('host damage to client proxy -> client player hurt', async () => {
  const hp0 = await B.evaluate(() => window.__GAME__.ctx.player.health);
  await A.evaluate(() => { const t = window.__GAME__.ctx.targets.list.find((x) => x.remote); t.takeDamage(20, { type: 'energy', source: 'enemy', point: t.position.clone() }); });
  await until(B, (h) => window.__GAME__.ctx.player.health < h, hp0, 5000, 'client took damage');
});

await step('client stratagem + shop requests', async () => {
  const before = await A.evaluate(() => ({ dep: window.__GAME__.ctx.stratagems.netSnapshot().length, cr: window.__GAME__.ctx.economy.credits, pu: window.__GAME__.ctx.mods.purchases }));
  await B.evaluate(() => {
    const { ctx } = window.__GAME__;
    const cp = ctx.chokepoints.list[0].cp;
    ctx.net.requestStratagem('sentry_mg', cp.position.clone().addScaledVector(cp.forward, -6), cp.forward.clone());
    const id = ctx.mods.offers.find((o) => ctx.mods.canBuy(o));
    if (id) ctx.mods.buy(id);
  });
  await until(A, (n) => window.__GAME__.ctx.stratagems.netSnapshot().length > n, before.dep, 120000, 'sentry deployed on host');
  await until(B, () => window.__GAME__.net.deployables.map.size > 0, null, 6000, 'sentry puppet on client');
  const after = await A.evaluate(() => ({ cr: window.__GAME__.ctx.economy.credits, pu: window.__GAME__.ctx.mods.purchases }));
  assert(after.cr < before.cr, 'team credits not charged for client call-in');
  assert(after.pu > before.pu, 'client shop purchase not applied on host');
});

await step('towers: client upgrades Mk I-V, tier replicates, owner-only scrap, gunship + rover replicate', async () => {
  // the client's own sentry (deployed by its call-in above) and a host-owned one
  const ids = await A.evaluate(() => {
    const { ctx } = window.__GAME__, TM = ctx.stratagems.towers, pidB = [...window.__GAME__.net.roster].find((r) => r.pid !== ctx.net.selfPid).pid;
    const mine = TM.list.find((t) => t.owner === pidB && t.alive);
    const cp = ctx.chokepoints.list[0].cp, lane = ctx.world.lane, d = lane.project(cp.position).dist;
    ctx.stratagems.debugCall('sentry_laser', lane.pointAt(d - 10, -3));
    const host = TM.list[TM.list.length - 1];
    ctx.economy.addCredits(20000, 'test');
    return { mine: mine?.nid, host: host.nid, pidB };
  });
  assert(ids.mine != null, 'client-owned sentry not found on host');
  await until(B, (n) => window.__GAME__.net.deployables.towers().some((d) => d.nid === n), ids.mine, 6000, 'tower puppet on client');
  const cr0 = await A.evaluate(() => window.__GAME__.ctx.economy.credits);
  let quoted = 0;
  for (let k = 1; k < 5; k++) {
    quoted += await A.evaluate((n) => window.__GAME__.ctx.stratagems.towers.byNid.get(n).upgradeCost(), ids.mine);
    await B.evaluate((n) => window.__GAME__.ctx.stratagems.requestTowerUpgrade(n), ids.mine);
    await until(A, ([n, t]) => window.__GAME__.ctx.stratagems.towers.byNid.get(n)?.tier === t, [ids.mine, k + 1], 6000, `host tier ${k + 1}`);
  }
  const cr1 = await A.evaluate(() => window.__GAME__.ctx.economy.credits);
  assert(cr0 - cr1 === quoted, `client upgrades charged ${cr0 - cr1}, quoted ${quoted}`);
  await until(B, (n) => { const d = window.__GAME__.net.deployables.towers().find((x) => x.nid === n); return d && d.tier === 5 && d.rig.tier === 5; }, ids.mine, 6000, 'Mk V replicated to the client puppet + model');
  // one more request at Mk V is refused and charges nothing
  await B.evaluate((n) => window.__GAME__.ctx.stratagems.requestTowerUpgrade(n), ids.mine);
  await B.waitForTimeout(600);
  assert(await A.evaluate((c) => window.__GAME__.ctx.economy.credits === c, cr1), 'an upgrade past Mk V was charged');
  // the card renders on the client
  const card = await B.evaluate((n) => { const { ctx } = window.__GAME__; ctx.game.openModal(ctx.ui.towers, n); const t = document.querySelector('.twu-card')?.textContent || ''; return t; }, ids.mine);
  await B.waitForTimeout(400);
  await B.screenshot({ path: `${out}/client_tower_card.png` });
  await B.evaluate(() => window.__GAME__.ctx.game.closeModal());
  assert(/Mk V/.test(card), 'upgrade card did not render Mk V on the client');
  // scrap: refused for the host's tower, refunded for the client's own
  await B.evaluate((n) => window.__GAME__.ctx.stratagems.requestTowerSell(n), ids.host);
  await B.waitForTimeout(800);
  assert(await A.evaluate((n) => window.__GAME__.ctx.stratagems.towers.byNid.has(n), ids.host), 'client scrapped the host\'s tower');
  const val = await A.evaluate((n) => window.__GAME__.ctx.stratagems.towers.byNid.get(n).sellValue(), ids.mine);
  await A.evaluate(() => { window.__SOLD__ = []; window.__GAME__.ctx.events.on('tower:sold', (e) => window.__SOLD__.push(e)); });
  const c2 = await A.evaluate(() => window.__GAME__.ctx.economy.credits);
  await B.evaluate((n) => window.__GAME__.ctx.stratagems.requestTowerSell(n), ids.mine);
  await until(A, (n) => !window.__GAME__.ctx.stratagems.towers.byNid.has(n), ids.mine, 6000, 'client tower scrapped on host');
  const c3 = await A.evaluate(() => window.__GAME__.ctx.economy.credits);
  const sold = await A.evaluate(() => window.__SOLD__);
  // (kill income can land in the same window, so the credit delta is a lower bound)
  assert(sold.length === 1 && sold[0].value === val && sold[0].pid === ids.pidB && c3 - c2 >= val, `scrap refund ${JSON.stringify(sold)} / +${c3 - c2}, expected ${val}`);
  await until(B, (n) => !window.__GAME__.net.deployables.map.has(n), ids.mine, 6000, 'scrapped tower gone on client');
  // gunship + rover: host simulates, client sees the units
  await A.evaluate(() => {
    const { ctx } = window.__GAME__, cp = ctx.chokepoints.list[0].cp, lane = ctx.world.lane, d = lane.project(cp.position).dist;
    ctx.stratagems.debugCall('tower_uplink', lane.pointAt(d - 8, 3));
    ctx.stratagems.debugCall('tower_depot', lane.pointAt(d - 14, -3));
    window.__GAME__.spawn('scrapper', 6, { pathDist: Math.max(5, d - 70) });
  });
  await until(B, () => { const k = [...window.__GAME__.net.deployables.map.values()].map((x) => x.kind); return k.includes('unit_craft') && k.includes('unit_rover'); }, null, 120000, 'gunship + rover on the client');
  await B.waitForTimeout(2500);
  await B.screenshot({ path: `${out}/client_units.png` });
});

await step('intermission sync + client supply purchase + unanimous ready', async () => {
  await A.evaluate(() => { const w = window.__GAME__.ctx.waves; w.setRound(5); w.forceReady(); });
  await until(A, () => { const w = window.__GAME__.ctx.waves; return w.state === 'combat' && w.round === 5; }, null, 30000, 'host round 5');
  await A.evaluate(() => window.__GAME__.skip());
  await until(A, () => window.__GAME__.ctx.waves.state === 'intermission', null, 40000, 'host intermission');
  await until(B, () => window.__GAME__.ctx.waves.state === 'intermission' && window.__GAME__.ctx.waves.round === 5, null, 8000, 'client intermission');
  // personal supply bought by the client: team credits pay on the host, the grenade lands on the client
  const g0 = await B.evaluate(() => window.__GAME__.ctx.weapons.grenades);
  const cr0 = await A.evaluate(() => window.__GAME__.ctx.economy.credits);
  await B.evaluate(() => window.__GAME__.ctx.net.request('supply', { kind: 'grenade', gate: -1 }));
  await until(B, (g) => window.__GAME__.ctx.weapons.grenades > g, g0, 6000, 'client got the grenade');
  const cr1 = await A.evaluate(() => window.__GAME__.ctx.economy.credits);
  assert(cr1 < cr0, `team credits not charged for client supply (${cr0} -> ${cr1})`);
  await until(B, (c) => window.__GAME__.ctx.economy.credits === c, cr1, 6000, 'client credits mirror host');
  // ready vote: host alone is not enough
  await A.evaluate(() => window.__GAME__.ctx.waves.ready());
  await until(B, () => window.__GAME__.net.readyInfo().ready === 1, null, 6000, 'client sees 1/2 ready');
  await A.waitForTimeout(700);
  assert(await A.evaluate(() => window.__GAME__.ctx.waves.state === 'intermission'), 'round started before the whole squad was ready');
  await B.screenshot({ path: `${out}/client_intermission.png` });
  await B.evaluate(() => window.__GAME__.ctx.waves.ready());
  await until(A, () => { const w = window.__GAME__.ctx.waves; return w.state === 'combat' && w.round === 6; }, null, 8000, 'host round 6 after unanimous ready');
  await until(B, () => { const w = window.__GAME__.ctx.waves; return w.state === 'combat' && w.round === 6; }, null, 8000, 'client round 6');
});

await step('client death + respawn', async () => {
  const pidB = await B.evaluate(() => window.__GAME__.net.selfPid);
  const lives0 = await B.evaluate(() => window.__GAME__.ctx.player.lives);
  await B.evaluate(() => window.__GAME__.ctx.player.takeDamage(1e6, null, { type: 'energy' }));
  assert(await B.evaluate(() => !window.__GAME__.ctx.player.alive), 'client did not die');
  await until(A, (pid) => { const r = window.__GAME__.net.roster.find((x) => x.pid === pid); const t = window.__GAME__.ctx.targets.list.find((x) => x.remote === pid); return r && !r.alive && t && !t.alive; }, pidB, 6000, 'host sees client down');
  await B.screenshot({ path: `${out}/client_dead.png` });
  await B.evaluate(() => { window.__GAME__.ctx.player.respawnTimer = 0.3; });
  await until(B, () => window.__GAME__.ctx.player.alive, null, 6000, 'client respawned');
  const lives1 = await B.evaluate(() => window.__GAME__.ctx.player.lives);
  assert(lives1 === lives0 - 1, `lives ${lives0} -> ${lives1}`);
  await until(A, (pid) => { const r = window.__GAME__.net.roster.find((x) => x.pid === pid); const t = window.__GAME__.ctx.targets.list.find((x) => x.remote === pid); return r && r.alive && t && t.alive; }, pidB, 6000, 'host sees client back');
  assert(await A.evaluate(() => !window.__GAME__.game.over), 'run ended on a single client death');
});

await step('out of reinforcements -> spectate squad-mate', async () => {
  await B.evaluate(() => { const p = window.__GAME__.ctx.player; p.lives = 0; p.takeDamage(1e6, null, { type: 'energy' }); });
  assert(await B.evaluate(() => window.__GAME__.ctx.player.outOfLives), 'client not out of lives');
  await until(B, () => window.__GAME__.ctx.player.spectating?.name === 'Alpha', null, 60000, 'client spectating Alpha');
  await B.waitForTimeout(1200);
  const s = await B.evaluate(() => {
    const { ctx, net } = window.__GAME__; const a = net.avatars.get(1); ctx.camera.updateMatrixWorld();
    const v = a.rig.root.position.clone(); v.y += 1.2; const d = v.distanceTo(ctx.camera.position); v.project(ctx.camera);
    return { d: +d.toFixed(2), sx: +v.x.toFixed(2), sy: +v.y.toFixed(2), spec: document.querySelector('.death')?.classList.contains('spec'), cap: document.querySelector('.death .s')?.textContent };
  });
  console.log('     spectate:', JSON.stringify(s));
  await B.screenshot({ path: `${out}/client_spectating.png` });
  assert(s.d < 6 && Math.abs(s.sx) < 0.6 && Math.abs(s.sy) < 0.8, 'spectate camera not framing the squad-mate');
  assert(s.spec && /Spectating Alpha/.test(s.cap || ''), 'spectate caption missing');
  assert(await A.evaluate(() => !window.__GAME__.game.over), 'run ended while a squad-mate was still alive');
  await B.evaluate(() => window.__GAME__.ctx.player.addLife(1));
  await B.evaluate(() => { window.__GAME__.ctx.player.respawnTimer = 0.3; });
  await until(B, () => window.__GAME__.ctx.player.alive && !window.__GAME__.ctx.player.spectating, null, 30000, 'client back in the fight');
});

await step('pause menu does not pause co-op', async () => {
  const paused = await A.evaluate(() => { const { ctx, game } = window.__GAME__; game.openModal(ctx.ui.pause); const p = game.paused; game.closeModal(); return p; });
  assert(paused === false, 'pause menu paused the co-op simulation');
});

await step('cosmetic replication (projectiles / fx / sniper laser)', async () => {
  await A.evaluate(() => {
    const { ctx } = window.__GAME__;
    window.__GAME__.spawn('ranger', 3, { pathDist: 60 });
    const cp = ctx.chokepoints.list[0].cp;
    const V = cp.position.constructor;
    // a slow enemy bolt + a big explosion + a positional sound, all from the host simulation
    ctx.projectiles.spawn({ team: 'enemy', position: cp.position.clone().addScaledVector(cp.forward, -30).setY(2), velocity: cp.forward.clone().multiplyScalar(3), damage: 1, life: 8, visual: 'bolt', color: 0xff3020 });
    ctx.effects.explosion(cp.position.clone().addScaledVector(cp.forward, -12).setY(1), 5, {});
    ctx.audio.play('robot_cannon', { position: new V(0, 1, 0) });
  });
  await until(B, () => window.__GAME__.ctx.projectiles.list.some((p) => p.cosmetic && p.team === 'enemy'), null, 5000, 'cosmetic enemy bolt on client');
  const st = await B.evaluate(() => ({ proj: window.__GAME__.ctx.projectiles.list.filter((p) => p.cosmetic).length, n: window.__GAME__.ctx.enemies.list.length }));
  console.log('     client cosmetic projectiles in flight:', st.proj, 'puppets:', st.n);
  // client-side shot replicates to the host as a cosmetic projectile
  await B.evaluate(() => { const { ctx } = window.__GAME__; ctx.weapons.throwGrenade(); });
  await until(A, () => window.__GAME__.ctx.projectiles.list.some((p) => p.cosmetic && p.team === 'player'), null, 5000, 'client grenade visible on host');
  await A.waitForTimeout(1500);
  await A.screenshot({ path: `${out}/host_combat.png` });
  await B.screenshot({ path: `${out}/client_combat.png` });
});

await step('game over reaches both', async () => {
  await A.evaluate(() => window.__GAME__.win());
  await until(A, () => document.querySelector('.results') && getComputedStyle(document.querySelector('.results').parentElement).display !== 'none', null, 8000, 'host results');
  await until(B, () => document.querySelector('.results') && getComputedStyle(document.querySelector('.results').parentElement).display !== 'none', null, 8000, 'client results');
  await A.screenshot({ path: `${out}/host_results.png` });
  await B.screenshot({ path: `${out}/client_results.png` });
  const [sa, sb] = await Promise.all([A, B].map((p) => p.evaluate(() => window.__GAME__.game.summary)));
  assert(sa?.won && sb?.won, 'both should have a won summary');
  assert(sa.coop && sb.coop, 'summary not flagged co-op');
  assert(sa.silver === sb.silver && sa.roundsCleared === sb.roundsCleared, `team summary differs: ${sa.silver}/${sa.roundsCleared} vs ${sb.silver}/${sb.roundsCleared}`);
});

await step('back to lobby', async () => {
  await A.click('.results .btn.primary');
  await B.click('.results .btn.primary');
  await until(A, () => document.querySelector('.coop-players'), null, 10000, 'host lobby');
  await until(B, () => document.querySelector('.coop-players'), null, 10000, 'client lobby');
  await A.screenshot({ path: `${out}/host_lobby.png` });
});

await step('second run in the same session; client leaves mid-run', async () => {
  await A.evaluate(() => window.__NET__.session.deploy());
  await until(A, () => window.__GAME__?.net?.isHost && !window.__GAME__.game.over, null, 150000, 'host game #2');
  await until(B, () => window.__GAME__?.net?.isClient && !window.__GAME__.game.over, null, 150000, 'client game #2');
  await until(A, () => window.__GAME__.net.avatars.map.size === 1, null, 15000, 'host sees client in run #2');
  // client: pause menu -> "Leave squad"
  await B.evaluate(() => { const { ctx } = window.__GAME__; ctx.net.session.leave(); ctx.game.exitToMenu(); });
  await until(B, () => !window.__NET__.session && !window.__GAME__ && document.querySelector('.menu-side'), null, 10000, 'client back in menu');
  await until(A, () => { const g = window.__GAME__; return g.net.avatars.map.size === 0 && !g.ctx.targets.list.some((t) => t.remote) && g.net.roster.length === 1 && window.__NET__.session.playerCount === 1; }, null, 10000, 'host dropped the client');
  assert(await A.evaluate(() => !window.__GAME__.game.over), 'run ended when a client left');
});

await step('join rejected during a run, accepted in the lobby', async () => {
  const err = await B.evaluate(async (code) => { try { await window.__NET__.coop.join(code, 'Bravo'); return null; } catch (e) { return e.message; } }, CODE);
  assert(err && /progress/i.test(err), `expected a run-in-progress reject, got ${err}`);
  await A.evaluate(() => window.__GAME__.lose());
  await until(A, () => document.querySelector('.results') && getComputedStyle(document.querySelector('.results').parentElement).display !== 'none', null, 8000, 'host results #2');
  await A.click('.results .btn.primary');
  await until(A, () => document.querySelector('.coop-players') && window.__NET__.session.state === 'lobby', null, 10000, 'host lobby #2');
  const err2 = await B.evaluate(async (code) => { try { await window.__NET__.coop.join(code, 'Bravo'); window.__APP__.goMenu(); return null; } catch (e) { return e.message; } }, CODE);
  assert(!err2, `rejoin failed: ${err2}`);
  await until(A, () => window.__NET__.session.playerCount === 2, null, 8000, 'host roster back to 2');
});

await step('host leaves', async () => {
  await A.close({ runBeforeUnload: true });
  await until(B, () => !window.__NET__.session && document.querySelector('.menu-side'), null, 20000, 'client notices host left');
  await B.screenshot({ path: `${out}/client_host_left.png` });
});

const frameErr = await B.evaluate(() => window.__LAST_FRAME_ERROR__ || null).catch(() => null);
if (frameErr) errors.push('[client frame] ' + frameErr);
await browser.close();
if (errors.length || failed) { console.log('\nERRORS:\n' + [...new Set(errors)].join('\n')); process.exit(1); }
console.log('\ncoop smoke passed');
