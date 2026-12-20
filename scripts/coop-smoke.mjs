// Automated co-op playtest: ONE Chromium, ONE browser context, two pages that
// talk over the BroadcastChannel transport (?net=local).
//   node scripts/coop-smoke.mjs [baseUrl=http://127.0.0.1:5173] [outDir=shots-coop] [--peer=host:port/path] [--viewport=WxH] [--slow=N]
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
import { BALANCE } from '../src/data/balance.js';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const pos = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const flag = (k) => process.argv.slice(2).find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const base = pos[0] || 'http://127.0.0.1:5173';
const out = pos[1] || 'shots-coop';
const peerServer = flag('peer') || null;
// --viewport=640x360 renders less (swiftshader cost ~ pixels): use on a busy machine
// --slow=N multiplies every wait (frame-starved swiftshader pages on a busy machine run at ~1 fps)
const SLOW = Math.max(1, +(flag('slow') || process.env.COOP_SMOKE_SLOW || 1));
const [VW, VH] = (flag('viewport') || '1280x720').split('x').map((n) => Math.max(320, +n || 0));
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
const context = await browser.newContext({ viewport: { width: VW, height: VH } });
// Never hold a real pointer lock: headless Chromium keeps queueing raw pointer updates (~340/s) to a
// locked canvas, and while the long synchronous sims below block the main thread those pile up in the
// renderer's Blink GC heap (multi-GB, OOM-killed). Steps set ctx.input.locked by hand instead.
const noPointerLock = () => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException('smoke: pointer lock disabled', 'NotAllowedError')); }; };
await context.addInitScript(noPointerLock);
const errors = [];
const watch = (page, tag) => {
  page.on('pageerror', (e) => errors.push(`[${tag} pageerror] ${e.message}\n${e.stack}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${tag} console] ${m.text()}`); });
};
const A = await context.newPage(); watch(A, 'host');
const B = await context.newPage(); watch(B, 'client');
for (const p of [A, B]) p.setDefaultTimeout(30000 * SLOW);
let failed = 0;
const step = async (name, fn) => {
  try { await fn(); console.log('ok  ', name); }
  catch (e) { failed++; errors.push(`[step ${name}] ${e.message}`); console.log('FAIL', name, e.message); }
};
const until = async (page, fn, arg, timeout = 15000, what = 'condition') => {
  try { await page.waitForFunction(fn, arg, { timeout: timeout * SLOW, polling: 100 }); }
  catch { throw new Error(`timed out waiting for ${what}`); }
};
const assert = (c, msg) => { if (!c) throw new Error(msg); };
// personal wallets: host's own (ctx.economy), the host-side wallet of the client, and the client's mirror
let PID_B = 0;
const hostWallets = () => A.evaluate((pid) => ({ host: window.__GAME__.wallet(0), client: window.__GAME__.wallet(pid) }), PID_B);
const clientWallet = () => B.evaluate(() => { const e = window.__GAME__.ctx.economy; return { credits: e.credits, xp: e.xp }; });
/** Poll until the client's mirrored wallet equals its host-side wallet (while the host value is stable). */
const walletsAgree = async (timeout = 8000) => {
  const t0 = Date.now(); let last;
  while (Date.now() - t0 < timeout) {
    const h1 = (await hostWallets()).client;
    await B.waitForTimeout(350);
    const c = await clientWallet();
    const h2 = (await hostWallets()).client;
    last = { h1, c, h2 };
    if (h1 && h2 && h1.credits === h2.credits && h1.xp === h2.xp && c.credits === h2.credits && c.xp === h2.xp) return h2;
  }
  throw new Error(`client wallet never matched its host-side wallet: ${JSON.stringify(last)}`);
};
const CODE = peerServer ? 'SMK' + Math.random().toString(36).slice(2, 6).toUpperCase() : 'LOCAL';
const Q = (peerServer ? `peerserver=${encodeURIComponent(peerServer)}&peersecure=0` : 'net=local') + '&nosave=1&quality=low';
console.log('transport:', peerServer ? `PeerJS via ${peerServer} (room ${CODE})` : 'local BroadcastChannel');

await step('host + join + deploy', async () => {
  await A.goto(`${base}/?coop=host&${Q}&code=${CODE}&autostart=rust_canyon&players=2&god=1&name=Alpha`, { waitUntil: 'load' });
  await until(A, () => window.__NET__?.session?.isHost, null, 30000, 'host session');
  // let the host's menu finish loading: a host page stalled for > 8 s misses the client's hello
  for (let t0 = Date.now(); Date.now() - t0 < 90000;) {
    const ms = await A.evaluate(() => new Promise((res) => { let n = 0; const s0 = performance.now(); const f = () => (++n >= 5 ? res(performance.now() - s0) : requestAnimationFrame(f)); requestAnimationFrame(f); }));
    if (ms < 2500) break;
  }
  await B.goto(`${base}/?coop=join&${Q}&code=${CODE}&name=Bravo`, { waitUntil: 'load' });
  // on a heavily loaded machine the first hello can time out: retry the join from the menu
  for (let i = 0; i < 3; i++) {
    const st = await B.waitForFunction(() => (window.__NET__?.session?.isClient ? 'in' : window.__NET__?.error ? window.__NET__.error : null), null, { timeout: 90000, polling: 250 }).then((h) => h.jsonValue()).catch(() => 'timeout');
    if (st === 'in' || st === 'timeout') break;
    console.log('     join attempt', i + 1, 'failed:', st, '- retrying');
    // the timed-out connection must be gone from the host's lobby first (else it deploys with a ghost)
    await until(A, () => window.__NET__.session.playerCount === 1 && window.__NET__.session.state === 'lobby', null, 30000, 'host lobby without the timed-out client');
    await B.evaluate(async (code) => {
      window.__NET__.error = null;
      // (no goMenu here: the host deploys at once and 'start' may already be loading the run)
      try { const s = await window.__NET__.coop.join(code, 'Bravo'); s.setReady(true); } catch (e) { window.__NET__.error = e.message; }
    }, CODE);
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
  PID_B = await B.evaluate(() => window.__GAME__.net.selfPid);
  const w = await hostWallets();
  assert(w.client && w.host && w.client !== w.host, `host should keep a wallet for the client: ${JSON.stringify(w)}`);
});

await step('large messages survive the transport (chunking)', async () => {
  await B.evaluate(() => { const t = window.__NET__.session.t, o = t.onMessage; t.onMessage = (c, m) => { if (m?.t === 'zz') window.__BIG__ = m.pad; o(c, m); }; });
  await A.evaluate(() => { const s = window.__NET__.session; for (const p of s.players.values()) if (p.conn != null) s.t.send(p.conn, { v: 2, t: 'zz', pad: 'é#{,'.repeat(15000) }); });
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

await step('armory gun replicates to squad-mates', async () => {
  // the client equips an expansion gun; the host's soldier for the client must carry that model
  for (const id of ['mg_reaper', 'sg_coachman']) {
    await B.evaluate((id) => { const W = window.__GAME__.ctx.weapons; W._armoryKeep ??= W.slots[0]; W.slots[0] = W._makeSlot(id); W._equip(0, true); }, id);
    await until(A, (id) => {
      const a = [...window.__GAME__.net.avatars.map.values()][0];
      let has = false; a?.rig.root.traverse((o) => { if (o.userData?.weaponId === id) has = true; });
      return a?.weapon === id && has;
    }, id, 15000, `host sees the client's ${id}`);
  }
  await A.waitForTimeout(500);
  await A.screenshot({ path: `${out}/host_sees_client_armory.png` });
  await B.evaluate(() => { const W = window.__GAME__.ctx.weapons; W.slots[0] = W._armoryKeep; delete W._armoryKeep; W._equip(0, true); });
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
  assert(res.queued > 0, `hitscan queued no damage request: ${JSON.stringify(res)}`);
  await until(A, (i) => !window.__GAME__.ctx.enemies.byId.has(i), res.id, 12000, `hitscan kill on host (${JSON.stringify(res)})`);
});

await step('armory co-op: client status reaches the host robot; ordnance replicas home and stick', async () => {
  const id = await B.evaluate(() => {
    const { ctx } = window.__GAME__;
    const e = ctx.enemies.list.find((x) => x.alive && ctx.enemies.byId.has(x.id));
    if (!e) return null;
    ctx.enemies.applyStatus(e, 'slow', 0.45, 3); // what a cryo beam tick does
    const P = e.position.constructor, eye = ctx.camera.position.clone();
    const v = new P().subVectors(e.position, eye).normalize().multiplyScalar(6); // slow, so the replicas are still in flight when the host is polled
    ctx.projectiles.spawn({ team: 'player', position: eye, velocity: v, damage: 0, type: 'explosive', visual: 'rocket', color: 0xff7a20, life: 8, radius: 0.15, homing: { turn: 3, target: e }, source: 'player' });
    ctx.projectiles.spawn({ team: 'player', position: eye.clone().setY(eye.y + 0.5), velocity: v.clone(), gravity: 0, damage: 0, type: 'explosive', visual: 'grenade', color: 0x7cff40, life: 6, radius: 0.12, stick: 3, source: 'player' });
    return e.id;
  });
  assert(id != null, 'no robot to test on');
  await until(A, (id) => (window.__GAME__.ctx.enemies.byId.get(id)?.slowT || 0) > 0, id, 10000, 'host robot slowed by the client');
  await until(A, (id) => window.__GAME__.ctx.projectiles.list.some((p) => p.cosmetic && p.homing?.target?.id === id), id, 10000, 'host replica homes on the same robot');
  await until(A, () => window.__GAME__.ctx.projectiles.list.some((p) => p.cosmetic && p.stick != null), null, 10000, 'host replica is sticky');
});

await step('every robot type mirrors on the client (models, modes, attacks, domes)', async () => {
  // client is not in god mode: keep it alive (and its lives intact) for the later steps
  await B.evaluate(() => { window.__GAME__.ctx.player.god = true; });
  // host: the whole roster in front of gate 0, fully held (no waves), immortal for the test
  const ids = await A.evaluate(() => {
    const g = window.__GAME__, ctx = g.ctx, E = g.enemies, gate = ctx.chokepoints.list[0].cp.dist;
    g.killAll();
    const ids = Object.keys(E).filter((id) => !E[id].boss);
    ids.forEach((id, i) => { const [e] = g.spawn(id, 1, { pathDist: Math.max(3, gate - 8 - (i % 12) * 3) }); if (e) e.hp = e.maxHp = 1e7; });
    return ids;
  });
  await until(B, (n) => window.__GAME__.ctx.enemies.list.length >= n, ids.length, 20000, 'all puppets on client');
  // host: drive ~12 s of fixed 60 Hz sim in small chunks (SwiftShader wall-clock frames are far too slow),
  // yielding between chunks so snapshots reach the client; meanwhile watch the client puppets
  const drive = A.evaluate(async () => {
    const G = window.__GAME__.ctx.game;
    for (let k = 0; k < 48; k++) { for (let i = 0; i < 15; i++) G.update(1 / 60); await new Promise((r) => setTimeout(r, 120)); }
  });
  const seenP = B.evaluate(async () => {
    const ctx = window.__GAME__.ctx, modes = new Set(), types = new Set(), atk = new Set(), states = new Set();
    const seq = new Map();
    const t0 = performance.now();
    while (performance.now() - t0 < 9000 || !window.__DRIVE_DONE__) {
      for (const e of ctx.enemies.list) {
        types.add(e.typeId); states.add(e.anim.state);
        if (e.anim.mode) modes.add(e.anim.mode);
        const s = e.net?.atkSeq; if (seq.has(e.id) && seq.get(e.id) !== s) atk.add(e.typeId); seq.set(e.id, s);
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    const domes = ctx.enemies.list.filter((e) => e.def.bubble && e.bubbleHp > 0).length;
    return { types: [...types], modes: [...modes], atk: [...atk], states: [...states], domes, holo: ctx.enemies.list.filter((e) => e.holo).length,
      placeholders: ctx.enemies.list.filter((e) => e.rig.placeholder).map((e) => e.typeId) };
  });
  await drive;
  await B.evaluate(() => { window.__DRIVE_DONE__ = true; });
  const seen = await seenP;
  console.log('     client', JSON.stringify({ types: seen.types.length, modes: seen.modes, attackers: seen.atk.length, states: seen.states, domes: seen.domes, holo: seen.holo }));
  for (const id of ids) assert(seen.types.includes(id), `no puppet of ${id} on the client`);
  assert(!seen.placeholders.length, `placeholder puppets: ${seen.placeholders.join(',')}`);
  assert(seen.atk.length >= 10, `only ${seen.atk.length} robot types attacked on the client`);
  assert(seen.domes >= 1, 'dome robots show no dome on the client');
  await B.screenshot({ path: `${out}/client_roster.png` });
  await A.evaluate(() => { const g = window.__GAME__; for (let i = 0; i < 4; i++) g.killAll(); const c = g.ctx.chokepoints.list[0]; c.hp = c.maxHp; });
  await until(B, () => window.__GAME__.ctx.enemies.list.length === 0, null, 10000, 'client roster cleared');
  // the client stays god through the live round 1 (harder waves would maul it); dropped per step that needs it
  await B.evaluate(() => { const p = window.__GAME__.ctx.player; p.health = p.maxHealth; });
});

await step('scripted boss mirrors on the client (model, phases, shield, telegraphs, weak point)', async () => {
  await B.evaluate(() => { window.__GAME__.ctx.player.god = true; });
  const id = await A.evaluate(() => {
    const g = window.__GAME__, ctx = g.ctx, gate = ctx.chokepoints.list[0].cp.dist;
    g.killAll();
    const [e] = g.spawn('citadel', 1, { pathDist: Math.max(3, gate - 30), isBoss: true });
    return e.id;
  });
  await until(B, (i) => window.__GAME__.ctx.enemies.byId.get(i)?.bk, id, 15000, 'boss puppet on client');
  // host: intro, then the pylons go up (shielded) and moves start
  const driveA = async (frames) => A.evaluate(async (n) => { const G = window.__GAME__.ctx.game; for (let k = 0; k < n / 15; k++) { for (let i = 0; i < 15; i++) G.update(1 / 60); await new Promise((r) => setTimeout(r, 100)); } }, frames);
  await driveA(60 * 6);
  const h0 = await A.evaluate((i) => { const e = window.__GAME__.ctx.enemies.byId.get(i); return { shielded: e.bk.shielded, gens: window.__GAME__.ctx.enemies.list.filter((o) => o.def.tether).length }; }, id);
  assert(h0.gens >= 1 && h0.shielded, `host boss raised no pylons: ${JSON.stringify(h0)}`);
  await until(B, (i) => { const c = window.__GAME__.ctx.enemies; return c.byId.get(i)?.bk.shielded && c.list.some((o) => o.def.tether); }, id, 10000, 'shield + pylons mirrored on client');
  // host: kill the pylons, push it into phase 2 (belly plates off, weak point live)
  await A.evaluate((i) => {
    const E = window.__GAME__.ctx.enemies, e = E.byId.get(i);
    for (const o of [...E.list]) if (o.def.tether) E.damage(o, 1e9, { source: 'debug', type: 'energy' });
    let guard = 0;
    while (e.hp / e.maxHp > 0.6 && guard++ < 400) E.damage(e, e.maxHp * 0.01, { source: 'debug', type: 'energy' });
  }, id);
  await driveA(60 * 2);
  await until(B, (i) => window.__GAME__.ctx.enemies.byId.get(i)?.bk.phase === 1, id, 10000, 'phase 2 mirrored on client');
  // telegraphs: drive the host until one is up, the client must show it
  let tg = 0;
  for (let k = 0; k < 8 && !tg; k++) { await driveA(60 * 2); tg = await A.evaluate(() => window.__GAME__.ctx.enemies.bfx.list.length); }
  assert(tg > 0, 'host boss made no telegraph in 16 s');
  await until(B, () => window.__GAME__.ctx.enemies.bfx.list.length > 0, null, 8000, 'telegraph mirrored on client');
  const c = await B.evaluate((i) => {
    const E = window.__GAME__.ctx.enemies, e = E.byId.get(i);
    return { phase: e.bk.phase, weak: E._weakMult(e, 'core'), body: E._weakMult(e, 'body'), anim: e.anim.phase, meshes: e.meshes.length, placeholder: !!e.rig.placeholder, tele: E.bfx.list.length };
  }, id);
  console.log('     client boss', JSON.stringify(c));
  assert(c.weak > 2 && c.body === 1 && !c.placeholder && c.anim === 1, `client boss state wrong: ${JSON.stringify(c)}`);
  await B.screenshot({ path: `${out}/client_boss.png` });
  await A.evaluate((i) => { const E = window.__GAME__.ctx.enemies, e = E.byId.get(i); e.untargetable = false; E.damage(e, 1e12, { source: 'debug', type: 'energy' }); window.__GAME__.killAll(); }, id);
  await until(B, (i) => !window.__GAME__.ctx.enemies.byId.has(i) && window.__GAME__.ctx.enemies.bfx.list.length === 0, id, 10000, 'boss + telegraphs removed on client');
  await A.evaluate(() => { const c = window.__GAME__.ctx.chokepoints.list[0]; c.hp = c.maxHp; });
  await B.evaluate(() => { const p = window.__GAME__.ctx.player; p.god = false; p.health = p.maxHealth; });
});

await step('round, gates, economy, modifiers sync', async () => {
  await A.evaluate(() => {
    const { ctx } = window.__GAME__;
    ctx.chokepoints.damageGate(0, 700);
    ctx.economy.addCredits(5000, 'test'); ctx.economy.addXp(4000, 'test');
    ctx.mods.apply('hollow_points');
    ctx.waves.forceReady();
  });
  // personal wallets: the client's is topped up separately (host-side, by pid)
  await A.evaluate((pid) => { window.__GAME__.credits(3000, pid); window.__GAME__.xp(3000, pid); }, PID_B);
  await until(B, () => { const c = window.__GAME__.ctx; return c.waves.state === 'combat' && c.waves.round === 1; }, null, 8000, 'client round state');
  const [a, b] = await Promise.all([A, B].map((p) => p.evaluate(() => { const c = window.__GAME__.ctx; return { gate: c.chokepoints.list.map((g) => Math.round(g.hp)), cr: c.economy.credits, xp: c.economy.xp, owned: c.mods.owned, dmg: c.mods.stats.damageMult }; })));
  await B.waitForTimeout(600);
  const b2 = await B.evaluate(() => { const c = window.__GAME__.ctx; return { gate: c.chokepoints.list.map((g) => Math.round(g.hp)), cr: c.economy.credits, xp: c.economy.xp }; });
  assert(Math.abs(b2.gate[0] - a.gate[0]) < 60, `gate hp ${b2.gate[0]} vs ${a.gate[0]}`);
  const w = await walletsAgree();
  const hw = (await hostWallets()).host;
  assert(hw.credits - w.credits >= 1900, `client wallet should be its own (+3000), not the host's (+5000): host ${hw.credits} client ${w.credits}`);
  console.log('     wallets: host', JSON.stringify(hw), 'client', JSON.stringify(w));
  assert(b.owned.hollow_points === 1, 'modifier not mirrored on client');
  assert(Math.abs(b.dmg - a.dmg) < 1e-6, 'team modifier stats differ');
});

await step('host-side kill pays the full reward into BOTH wallets; HUDs show own wallet', async () => {
  const w0 = await hostWallets();
  const reward = await A.evaluate(({ km, xm }) => {
    const g = window.__GAME__, ctx = g.ctx, s = ctx.mods.stats;
    const [e] = g.spawn('scrapper', 1, { pathDist: 40 });
    ctx.enemies.damage(e, 1e9, { type: 'energy', source: 'player', point: e.position.clone(), part: 'body' });
    const d = g.enemies.scrapper;
    return { cr: Math.round(d.credits * km * s.creditGainMult), xp: Math.round(d.xp * xm * s.xpGainMult) };
  }, { km: BALANCE.killCreditMult ?? 1, xm: BALANCE.killXpMult ?? 1 });
  const w1 = await hostWallets();
  const dh = { cr: w1.host.credits - w0.host.credits, xp: w1.host.xp - w0.host.xp };
  const dc = { cr: w1.client.credits - w0.client.credits, xp: w1.client.xp - w0.client.xp };
  console.log('     reward', JSON.stringify(reward), 'host +', JSON.stringify(dh), 'client +', JSON.stringify(dc));
  assert(reward.cr > 0 && reward.xp > 0, 'scrapper pays nothing?');
  assert(dh.cr >= reward.cr && dh.xp >= reward.xp, `host wallet did not get the full reward: ${JSON.stringify(dh)}`);
  assert(dc.cr === dh.cr && dc.xp === dh.xp, `client wallet should get the same full reward as the host: ${JSON.stringify(dc)} vs ${JSON.stringify(dh)}`);
  const w = await walletsAgree();
  // HUD formats with thousands separators ("5,000"): compare digits only
  const hudSynced = () => document.querySelector('.hz-tr .credits .cv')?.textContent.replace(/\D/g, '') === String(window.__GAME__.ctx.economy.credits);
  await until(B, hudSynced, null, 8000, 'client HUD credits refreshed');
  await until(A, hudSynced, null, 8000, 'host HUD credits refreshed');
  const hudB = await B.evaluate(() => ({ c: document.querySelector('.hz-tr .credits .cv').textContent.replace(/\D/g, ''), x: document.querySelector('.hz-tr .cur--xp .xv').textContent.replace(/\D/g, ''), e: window.__GAME__.ctx.economy.credits }));
  const hudA = await A.evaluate(() => ({ c: document.querySelector('.hz-tr .credits .cv').textContent.replace(/\D/g, ''), e: window.__GAME__.ctx.economy.credits }));
  assert(hudB.c === String(hudB.e) && hudB.e === w.credits && hudB.x === String(w.xp), `client HUD should show its own wallet: ${JSON.stringify(hudB)} vs ${JSON.stringify(w)}`);
  assert(hudA.c === String(hudA.e) && hudA.c !== hudB.c, `host HUD should show the host's own wallet: ${JSON.stringify(hudA)}`);
  const sq = await A.evaluate((pid) => window.__GAME__.net.roster.find((r) => r.pid === pid)?.credits, PID_B);
  assert(sq === (await hostWallets()).client.credits, `host squad list credits for the client: ${sq}`);
  assert(await A.evaluate(() => /¢/.test(document.querySelector('.hud-squad')?.textContent || '')), 'squad HUD shows no credits');
});

await step('host damage to client proxy -> client player hurt', async () => {
  // round 1 is live: clear the field and drop the client's god mode just for this hit
  await A.evaluate(() => window.__GAME__.killAll());
  const hp0 = await B.evaluate(() => { const p = window.__GAME__.ctx.player; p.god = false; p.health = p.maxHealth; return p.health; });
  await A.evaluate(() => { const t = window.__GAME__.ctx.targets.list.find((x) => x.remote); t.takeDamage(20, { type: 'energy', source: 'enemy', point: t.position.clone() }); });
  try { await until(B, (h) => window.__GAME__.ctx.player.health < h, hp0, 5000, 'client took damage'); }
  finally { await B.evaluate(() => { const p = window.__GAME__.ctx.player; p.god = true; p.health = p.maxHealth; }); }
});

await step('client stratagem + shop requests (paid from the client wallet, mod team-wide)', async () => {
  const before = await A.evaluate(() => ({ dep: window.__GAME__.ctx.stratagems.netSnapshot().length, pu: window.__GAME__.ctx.mods.purchases, owned: { ...window.__GAME__.ctx.mods.owned }, stats: { ...window.__GAME__.ctx.mods.stats } }));
  const w0 = await hostWallets();
  const req = await B.evaluate(() => {
    const { ctx } = window.__GAME__;
    const om = ctx.net.onMessage.bind(ctx.net);
    window.__SACK__ = null; ctx.net.onMessage = (pid, m) => { if (m?.t === 'sack') window.__SACK__ = m; om(pid, m); };
    const cp = ctx.chokepoints.list[0].cp;
    const cost = ctx.stratagems.cost('sentry_mg');
    ctx.net.requestStratagem('sentry_mg', cp.position.clone().addScaledVector(cp.forward, -6), cp.forward.clone());
    const id = ctx.mods.offers.find((o) => ctx.mods.canBuy(o));
    const modCost = id ? ctx.mods.costOf(id) : 0;
    if (id) ctx.mods.buy(id);
    return { cost, id, modCost, shopText: '' };
  });
  assert(req.id, 'client could not afford any shop offer');
  // the call-in delay is simulation time (dt is capped at 1/20 s per frame): slow on a busy machine
  await until(B, () => window.__SACK__, null, 30000, 'call-in answer from the host');
  const sack = await B.evaluate(() => window.__SACK__);
  assert(sack.ok, `host rejected the client call-in: ${sack.reason}`);
  await until(A, (n) => window.__GAME__.ctx.stratagems.netSnapshot().length > n, before.dep, 150000, 'sentry deployed on host');
  await until(B, () => window.__GAME__.net.deployables.map.size > 0, null, 15000, 'sentry puppet on client');
  await until(A, (n) => window.__GAME__.ctx.mods.purchases > n, before.pu, 15000, 'client shop purchase applied on host');
  const w1 = await hostWallets();
  // kills by the new sentry pay both wallets equally, so compare the deltas
  const dh = { cr: w1.host.credits - w0.host.credits, xp: w1.host.xp - w0.host.xp };
  const dc = { cr: w1.client.credits - w0.client.credits, xp: w1.client.xp - w0.client.xp };
  console.log('     call-in', req.cost, 'mod', req.id, req.modCost, 'XP; host +', JSON.stringify(dh), 'client', JSON.stringify(dc));
  assert(dh.cr >= 0 && dh.xp >= 0, `host wallet was charged for the client's requests: ${JSON.stringify(dh)}`);
  assert(dc.cr === dh.cr - req.cost, `client wallet should pay the call-in (${req.cost}): client ${dc.cr} vs host ${dh.cr}`);
  assert(dc.xp === dh.xp - req.modCost, `client XP should pay the modifier (${req.modCost}): client ${dc.xp} vs host ${dh.xp}`);
  const after = await A.evaluate(() => ({ owned: { ...window.__GAME__.ctx.mods.owned }, stats: { ...window.__GAME__.ctx.mods.stats } }));
  assert((after.owned[req.id] || 0) === (before.owned[req.id] || 0) + 1, `modifier ${req.id} not owned on the host`);
  await until(B, (a) => (window.__GAME__.ctx.mods.owned[a.id] || 0) === a.n, { id: req.id, n: after.owned[req.id] }, 6000, 'team modifier mirrored on client');
  const sb = await B.evaluate(() => ({ ...window.__GAME__.ctx.mods.stats }));
  for (const k of Object.keys(after.stats)) if (typeof after.stats[k] === 'number') assert(Math.abs((sb[k] ?? 0) - after.stats[k]) < 1e-6, `team stat ${k} differs: host ${after.stats[k]} client ${sb[k]}`);
  await walletsAgree();
  // shop UI explains it
  const txt = await B.evaluate(() => { const { ctx, game } = window.__GAME__; game.openModal(ctx.ui.shop, 2); const t = document.querySelector('.shop')?.textContent || ''; game.closeModal(); return t; });
  assert(/whole squad/i.test(txt), `shop UI should say upgrades boost the whole squad: ${txt.slice(0, 120)}`);
});

await step('expansion call-ins: client calls a strike + a supply pod from its own wallet; zones, blasts and pod replicate', async () => {
  // top up the client's own (host-side) wallet so it can afford both
  await A.evaluate((pid) => window.__GAME__.credits(3000, pid), PID_B);
  await walletsAgree();
  const w0 = await hostWallets();
  const req = await B.evaluate(() => {
    const { ctx } = window.__GAME__;
    const om = ctx.net.onMessage.bind(ctx.net);
    window.__SACKS__ = []; ctx.net.onMessage = (pid, m) => { if (m?.t === 'sack') window.__SACKS__.push(m); om(pid, m); };
    window.__BOOMS__ = 0;
    const ex = ctx.effects.explosion.bind(ctx.effects);
    ctx.effects.explosion = (...a) => { window.__BOOMS__++; return ex(...a); };
    for (const s of ctx.weapons.slots) if (s) s.reserve = 0;
    const cp = ctx.chokepoints.list[0].cp;
    const strikeAt = cp.position.clone().addScaledVector(cp.forward, -30);
    const podAt = ctx.player.position.clone();
    const cost = ctx.stratagems.cost('cluster_payload') + ctx.stratagems.cost('ammo_crate');
    ctx.net.requestStratagem('cluster_payload', strikeAt, cp.forward.clone().negate());
    ctx.net.requestStratagem('ammo_crate', podAt, cp.forward.clone());
    return { cost };
  });
  await until(B, () => window.__SACKS__.length >= 2, null, 30000, 'both call-in answers from the host');
  const sacks = await B.evaluate(() => window.__SACKS__);
  assert(sacks.every((s) => s.ok), `host rejected a client call-in: ${JSON.stringify(sacks)}`);
  await until(B, () => window.__GAME__.ctx.stratagems.zones.length > 0, null, 30000, 'strike telegraph zone on the client');
  await until(B, () => window.__BOOMS__ >= 8, null, 150000, 'cluster bomblets replicated to the client');
  await until(B, () => [...window.__GAME__.net.deployables.map.values()].some((d) => d.kind === 'drop_pod'), null, 150000, 'supply pod puppet on the client');
  await until(B, () => window.__GAME__.ctx.weapons.slots[0].reserve > 0, null, 150000, 'client restocked from its own crate');
  const w1 = await hostWallets();
  const dh = w1.host.credits - w0.host.credits, dc = w1.client.credits - w0.client.credits;
  console.log('     expansion: cost', req.cost, 'host +', dh, 'client', dc);
  assert(dh >= 0, `host wallet was charged for the client's call-ins (${dh})`);
  assert(dc === dh - req.cost, `client wallet should pay both call-ins (${req.cost}): client ${dc} vs host ${dh}`);
  await walletsAgree();
  await B.screenshot({ path: `${out}/client_expansion_callins.png` });
});

await step('towers: client upgrades Mk I-V from its own wallet, tier replicates, owner-only scrap refunds the seller, gunship + rover replicate', async () => {
  // the client's own sentry (deployed by its call-in above) and a host-owned one
  const ids = await A.evaluate((pidB) => {
    const { ctx } = window.__GAME__, TM = ctx.stratagems.towers;
    const mine = TM.list.find((t) => t.owner === pidB && t.alive);
    const cp = ctx.chokepoints.list[0].cp, lane = ctx.world.lane, d = lane.project(cp.position).dist;
    ctx.stratagems.debugCall('sentry_laser', lane.pointAt(d - 10, -3));
    const host = TM.list[TM.list.length - 1];
    // personal wallets: the client pays for its own upgrades, so top up ITS wallet (host-side, by pid)
    window.__GAME__.credits(400000, pidB); // upgrades are priced for the late game
    return { mine: mine?.nid, host: host.nid, pidB };
  }, PID_B);
  assert(ids.mine != null, 'client-owned sentry not found on host');
  await until(B, (n) => window.__GAME__.net.deployables.towers().some((d) => d.nid === n), ids.mine, 6000, 'tower puppet on client');
  // kill income pays both wallets equally, so the spend is the client's delta minus the host's delta
  const w0 = await hostWallets();
  let quoted = 0;
  for (let k = 1; k < 5; k++) {
    quoted += await A.evaluate((n) => window.__GAME__.ctx.stratagems.towers.byNid.get(n).upgradeCost(), ids.mine);
    await B.evaluate((n) => window.__GAME__.ctx.stratagems.requestTowerUpgrade(n), ids.mine);
    await until(A, ([n, t]) => window.__GAME__.ctx.stratagems.towers.byNid.get(n)?.tier === t, [ids.mine, k + 1], 6000, `host tier ${k + 1}`);
  }
  const w1 = await hostWallets();
  const up = { host: w1.host.credits - w0.host.credits, client: w1.client.credits - w0.client.credits };
  console.log('     upgrades quoted', quoted, 'host +', up.host, 'client +', up.client);
  assert(up.host >= 0, `host wallet was charged for the client's tower upgrades: ${up.host}`);
  assert(up.host - up.client === quoted, `client wallet should pay its upgrades (${quoted}): host ${up.host} client ${up.client}`);
  await walletsAgree();
  await until(B, (n) => { const d = window.__GAME__.net.deployables.towers().find((x) => x.nid === n); return d && d.tier === 5 && d.rig.tier === 5; }, ids.mine, 6000, 'Mk V replicated to the client puppet + model');
  // one more request at Mk V is refused and charges nothing
  const w2 = await hostWallets();
  await B.evaluate((n) => window.__GAME__.ctx.stratagems.requestTowerUpgrade(n), ids.mine);
  await B.waitForTimeout(600);
  const w3 = await hostWallets();
  assert(w3.host.credits - w2.host.credits === w3.client.credits - w2.client.credits, `an upgrade past Mk V was charged: ${JSON.stringify([w2, w3])}`);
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
  const w4 = await hostWallets();
  await B.evaluate((n) => window.__GAME__.ctx.stratagems.requestTowerSell(n), ids.mine);
  await until(A, (n) => !window.__GAME__.ctx.stratagems.towers.byNid.has(n), ids.mine, 6000, 'client tower scrapped on host');
  const w5 = await hostWallets();
  const sold = await A.evaluate(() => window.__SOLD__);
  const ref = { host: w5.host.credits - w4.host.credits, client: w5.client.credits - w4.client.credits };
  // the refund goes to the seller's (client's) wallet only; kill income lands in both equally
  assert(sold.length === 1 && sold[0].value === val && sold[0].pid === ids.pidB, `scrap event ${JSON.stringify(sold)}, expected ${val} for pid ${ids.pidB}`);
  assert(ref.client - ref.host === val, `scrap refund should go to the seller's wallet (+${val}): host +${ref.host} client +${ref.client}`);
  await walletsAgree();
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
  // personal supply bought by the client: the client's own wallet pays on the host, the grenade lands on the client
  // (start below the grenade cap so the grant is visible)
  const g0 = await B.evaluate(() => { const w = window.__GAME__.ctx.weapons; w.grenades = Math.max(0, Math.min(w.grenades, w.maxGrenades() - 1)); return w.grenades; });
  const w0 = await hostWallets();
  await B.evaluate(() => window.__GAME__.ctx.net.request('supply', { kind: 'grenade', gate: -1 }));
  await until(B, (g) => window.__GAME__.ctx.weapons.grenades > g, g0, 6000, 'client got the grenade');
  const w1 = await hostWallets();
  const dh = w1.host.credits - w0.host.credits, dc = w1.client.credits - w0.client.credits;
  assert(dh >= 0, `host wallet charged for the client's supply (${dh})`);
  assert(dc < dh, `client wallet not charged for its supply (client ${dc}, host ${dh})`);
  await walletsAgree();
  // a gate repair bought by the host is paid by the host only
  const w2 = await hostWallets();
  const rep = await A.evaluate(() => { const { ctx } = window.__GAME__; const i = ctx.chokepoints.list.findIndex((g) => !g.destroyed && g.hp < g.maxHp - 1); return i >= 0 ? ctx.net.request('supply', { kind: 'repair10', gate: i }) : null; });
  if (rep) {
    const w3 = await hostWallets();
    assert(w3.host.credits < w2.host.credits && w3.client.credits === w2.client.credits, `host repair should only charge the host: ${JSON.stringify([w2, w3])}`);
  }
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
  await B.evaluate(() => { window.__GAME__.ctx.player.god = false; });
  const pidB = await B.evaluate(() => window.__GAME__.net.selfPid);
  const lives0 = await B.evaluate(() => window.__GAME__.ctx.player.lives);
  await B.evaluate(() => window.__GAME__.ctx.player.takeDamage(1e6, null, { type: 'energy' }));
  assert(await B.evaluate(() => !window.__GAME__.ctx.player.alive), 'client did not die');
  await until(A, (pid) => { const r = window.__GAME__.net.roster.find((x) => x.pid === pid); const t = window.__GAME__.ctx.targets.list.find((x) => x.remote === pid); return r && !r.alive && t && !t.alive; }, pidB, 20000, 'host sees client down');
  await B.screenshot({ path: `${out}/client_dead.png` });
  await B.evaluate(() => { window.__GAME__.ctx.player.respawnTimer = 0.3; });
  await until(B, () => window.__GAME__.ctx.player.alive, null, 30000, 'client respawned');
  const lives1 = await B.evaluate(() => window.__GAME__.ctx.player.lives);
  assert(lives1 === lives0 - 1, `lives ${lives0} -> ${lives1}`);
  await until(A, (pid) => { const r = window.__GAME__.net.roster.find((x) => x.pid === pid); const t = window.__GAME__.ctx.targets.list.find((x) => x.remote === pid); return r && r.alive && t && t.alive; }, pidB, 20000, 'host sees client back');
  assert(await A.evaluate(() => !window.__GAME__.game.over), 'run ended on a single client death');
});

await step('out of reinforcements -> spectate squad-mate', async () => {
  await B.evaluate(() => { const p = window.__GAME__.ctx.player; p.lives = 0; p.takeDamage(1e6, null, { type: 'energy' }); });
  assert(await B.evaluate(() => window.__GAME__.ctx.player.outOfLives), 'client not out of lives');
  await until(B, () => window.__GAME__.ctx.player.spectating?.name === 'Alpha', null, 120000, 'client spectating Alpha');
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
  await until(A, () => window.__GAME__.ctx.projectiles.list.some((p) => p.cosmetic && p.team === 'player'), null, 20000, 'client grenade visible on host');
  await A.waitForTimeout(1500);
  await A.screenshot({ path: `${out}/host_combat.png` });
  await B.screenshot({ path: `${out}/client_combat.png` });
});

await step('game over reaches both', async () => {
  await A.evaluate(() => window.__GAME__.win());
  await until(A, () => document.querySelector('.results') && getComputedStyle(document.querySelector('.results').parentElement).display !== 'none', null, 20000, 'host results');
  await until(B, () => document.querySelector('.results') && getComputedStyle(document.querySelector('.results').parentElement).display !== 'none', null, 20000, 'client results');
  await A.screenshot({ path: `${out}/host_results.png` });
  await B.screenshot({ path: `${out}/client_results.png` });
  const [sa, sb] = await Promise.all([A, B].map((p) => p.evaluate(() => window.__GAME__.game.summary)));
  assert(sa?.won && sb?.won, 'both should have a won summary');
  assert(sa.coop && sb.coop, 'summary not flagged co-op');
  assert(sa.silver === sb.silver && sa.roundsCleared === sb.roundsCleared, `team summary differs: ${sa.silver}/${sa.roundsCleared} vs ${sb.silver}/${sb.roundsCleared}`);
});

await step('back to lobby', async () => {
  // DOM click: Playwright's actionability wait can hang on a frame-starved (swiftshader) page
  for (const p of [A, B]) {
    await until(p, () => document.querySelector('.results .btn.primary'), null, 30000, 'results button');
    await p.evaluate(() => document.querySelector('.results .btn.primary').click());
  }
  await until(A, () => document.querySelector('.coop-players'), null, 30000, 'host lobby');
  await until(B, () => document.querySelector('.coop-players'), null, 30000, 'client lobby');
  await A.screenshot({ path: `${out}/host_lobby.png` });
});

await step('second run in the same session; client leaves mid-run', async () => {
  await A.evaluate(() => window.__NET__.session.deploy());
  await until(A, () => window.__GAME__?.net?.isHost && !window.__GAME__.game.over, null, 300000, 'host game #2');
  await until(B, () => window.__GAME__?.net?.isClient && !window.__GAME__.game.over, null, 300000, 'client game #2');
  await until(A, () => window.__GAME__.net.avatars.map.size === 1, null, 30000, 'host sees client in run #2');
  // a fresh run gives the client a fresh wallet with the standard starting credits (no &credits= on the client)
  const pidB2 = await B.evaluate(() => window.__GAME__.net.selfPid);
  const wStart = await A.evaluate((pid) => window.__GAME__.wallet(pid), pidB2);
  const start = BALANCE.startCredits; // (the built page has no /src modules to import)
  assert(wStart && wStart.credits >= start && wStart.credits < start + 200, `client wallet in run #2 should start at ${start}: ${JSON.stringify(wStart)}`);
  // client: pause menu -> "Leave squad"
  await B.evaluate(() => { const { ctx } = window.__GAME__; ctx.net.session.leave(); ctx.game.exitToMenu(); });
  await until(B, () => !window.__NET__.session && !window.__GAME__ && document.querySelector('.menu-side'), null, 10000, 'client back in menu');
  await until(A, () => { const g = window.__GAME__; return g.net.avatars.map.size === 0 && !g.ctx.targets.list.some((t) => t.remote) && g.net.roster.length === 1 && window.__NET__.session.playerCount === 1; }, null, 10000, 'host dropped the client');
  assert(await A.evaluate((pid) => window.__GAME__.wallet(pid) === null && window.__GAME__.wallet(0) != null, pidB2), 'departed client wallet not dropped on the host');
  assert(await A.evaluate(() => !window.__GAME__.game.over), 'run ended when a client left');
});

await step('join rejected during a run, accepted in the lobby', async () => {
  let err;
  for (let i = 0; i < 3; i++) { // a frame-starved host can miss the 8 s hello timeout: ask again
    err = await B.evaluate(async (code) => { try { await window.__NET__.coop.join(code, 'Bravo'); return null; } catch (e) { return e.message; } }, CODE);
    if (!/did not answer/i.test(err || '')) break;
  }
  assert(err && /progress/i.test(err), `expected a run-in-progress reject, got ${err}`);
  await A.evaluate(() => window.__GAME__.lose());
  await until(A, () => document.querySelector('.results') && getComputedStyle(document.querySelector('.results').parentElement).display !== 'none', null, 30000, 'host results #2');
  await A.evaluate(() => document.querySelector('.results .btn.primary').click());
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
