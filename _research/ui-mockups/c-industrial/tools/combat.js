(async () => {
  const G = window.__GAME__; const ctx = G.ctx; const THREE_V = ctx.player.position.constructor;
  G.god(true); G.skip();
  const d0 = ctx.chokepoints.list[0].cp.dist;
  const types = ['scrapper','brute','ranger','scrapper','gunner','skitter','scrapper','ranger','shieldbearer','scrapper','tank'];
  types.forEach((t, i) => G.spawn(t, 1, { pathDist: d0 - 4 - (i % 4) * 4, lateral: ((i * 37) % 9) - 4 }));
  const fwd = new THREE_V(); ctx.camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const right = new THREE_V(-fwd.z, 0, fwd.x);
  const p = ctx.player.position.clone().addScaledVector(fwd, 7).addScaledVector(right, -4);
  if (window.__SENTRY__) ctx.stratagems.debugCall('sentry_mg', p);
  await new Promise(r => setTimeout(r, 4000));
  const e0 = ctx.enemies.list[0]; return JSON.stringify({ rig: [e0.rig.root.position.x|0, e0.rig.root.position.z|0, e0.rig.root.visible, !!e0.rig.root.parent], paused: G.game.paused, st: ctx.waves.state, n: ctx.enemies.list.length, e: ctx.enemies.list.slice(0,3).map(e => [e.position.x|0, e.position.y|0, e.position.z|0]), pl: [ctx.player.position.x|0, ctx.player.position.z|0], fwd: [fwd.x.toFixed(2), fwd.z.toFixed(2)] });
})()
