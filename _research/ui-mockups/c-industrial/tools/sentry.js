(async () => {
  const G = window.__GAME__; const ctx = G.ctx; const V = ctx.player.position.constructor;
  const t0 = ctx.waves.timer; const f0 = window.__FPS__;
  const fwd = new V(); ctx.camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const right = new V(-fwd.z, 0, fwd.x);
  const p = ctx.player.position.clone().addScaledVector(fwd, 3.6).addScaledVector(right, -0.75);
  ctx.stratagems.debugCall('sentry_mg', p);
  await new Promise(r => setTimeout(r, 2500));
  return JSON.stringify({ t0, t1: ctx.waves.timer, fps: window.__FPS__, f0, dep: ctx.deployables?.list?.length });
})()
