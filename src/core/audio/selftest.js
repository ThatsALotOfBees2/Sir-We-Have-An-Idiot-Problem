// Audio self-test (browser). Renders every sound recipe + every music track offline and
// checks each is non-silent, non-clipping, NaN-free and of sensible length; then drives
// the realtime engine API (unknown-name warnings, voice limiting, loop handles).
// Run headless: node src/core/audio/selftest-run.mjs http://127.0.0.1:5188
import { SOUNDS } from './sfx.js';
import { DRUM_RECIPES, renderTrackOffline, TRACK_NAMES } from './music.js';
import { createLibrary, analyse } from './render.js';
import { createAudio } from '../audio.js';

const REQUIRED = `rifle smg shotgun dmr lmg plasma arc grenade_launcher railgun railgun_charge pistol revolver machine_pistol sawedoff rocket dry_fire reload_start reload_end shell_insert pump equip heat_vent
hit_metal hit_head hit_armor hit_ground kill_confirm explosion_small explosion explosion_big grenade_bounce
robot_step robot_step_heavy robot_laser robot_cannon robot_minigun robot_melee robot_death robot_death_big sniper_charge robot_alert drone_buzz tank_engine boss_roar mortar_whistle heal_beam cloak robot_flame robot_emp_charge robot_emp robot_hack robot_magnet robot_burrow robot_emerge robot_leap robot_blink robot_smoke robot_railgun robot_arc robot_charge robot_drill robot_split robot_holo dome_up dome_hit dome_break jam_static
player_hurt player_death footstep jump land low_health heartbeat
strat_open strat_key strat_error strat_ready beacon_throw beacon_land beacon_loop pod_incoming pod_land orbital_incoming jet_flyby turret_deploy turret_fire_mg turret_fire_mortar turret_fire_tesla mine_arm mine_beep shield_up shield_hit ems_blast napalm railcannon_charge drone_weld
gate_hit gate_alarm gate_destroyed gate_rebuilt round_start round_end intermission boss_warning purchase ui_click ui_hover ui_back ui_error terminal_open credits xp_gain victory defeat countdown_tick`.split(/\s+/);
const LOOPS = ['drone_buzz', 'tank_engine', 'low_health', 'beacon_loop', 'drone_weld'];

function seamJump(buf) {
  // ratio of the sample step across the loop seam to the 99th percentile step inside
  let worst = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    const steps = [];
    for (let i = 1; i < d.length; i += 7) steps.push(Math.abs(d[i] - d[i - 1]));
    steps.sort((a, b) => a - b);
    const p99 = steps[Math.floor(steps.length * 0.99)] || 1e-6;
    worst = Math.max(worst, Math.abs(d[0] - d[d.length - 1]) / p99);
  }
  return worst;
}

export async function runSelfTest() {
  const problems = [], rows = [];
  const t0 = performance.now();
  for (const n of REQUIRED) if (!SOUNDS[n]) problems.push(`missing recipe: ${n}`);
  for (const n of LOOPS) if (SOUNDS[n] && !SOUNDS[n].loop) problems.push(`not a loop: ${n}`);
  const all = { ...SOUNDS, ...DRUM_RECIPES };
  // render exactly the way the engine does (batched library)
  const lib = createLibrary(all, Object.keys(all));
  await lib.ready;
  const renderMs = Math.round(performance.now() - t0);
  const drumBufs = {};
  for (const [name, r] of Object.entries(all)) {
    const bufs = lib.buffers.get(name) || [];
    const sts = lib.stats.get(name) || [];
    if (bufs.length !== (r.variants || 1)) problems.push(`${name}: ${bufs.length}/${r.variants || 1} variants rendered (${JSON.stringify(sts.filter((s) => s.silent))})`);
    bufs.forEach((buffer, v) => {
      const stats = analyse(buffer);
      if (name.startsWith('mus_')) drumBufs[name] = buffer;
      const row = { name, v, dur: +buffer.duration.toFixed(3), audible: +stats.audible.toFixed(3), peak: +stats.peak.toFixed(3), rms: +stats.rms.toFixed(4), crest: +(stats.peak / Math.max(1e-9, stats.rms)).toFixed(1) };
      if (r.loop) row.seam = +seamJump(buffer).toFixed(2);
      rows.push(row);
      if (stats.nan) problems.push(`${name}#${v}: NaN samples`);
      let dc = 0; const d0 = buffer.getChannelData(0); for (let i = 0; i < d0.length; i++) dc += d0[i]; dc /= d0.length;
      row.dc = +dc.toFixed(4);
      if (Math.abs(dc) > 0.01) problems.push(`${name}#${v}: DC offset ${dc}`);
      if (stats.peak > 1.0001) problems.push(`${name}#${v}: clipping (peak ${stats.peak})`);
      if (stats.rms < 0.004) problems.push(`${name}#${v}: too quiet (rms ${stats.rms})`);
      if (!r.loop && stats.audible < Math.min(0.04, r.dur * 0.3)) problems.push(`${name}#${v}: too short (${stats.audible}s)`);
      if (r.loop && Math.abs(buffer.duration - r.dur) > 0.01) problems.push(`${name}: loop length ${buffer.duration} != ${r.dur}`);
      if (r.loop && row.seam > 3) problems.push(`${name}: loop seam discontinuity x${row.seam}`);
    });
  }
  // music
  const music = [];
  for (const tr of TRACK_NAMES) {
    const buf = await renderTrackOffline(tr, 16, (n) => drumBufs[n] || null);
    const st = analyse(buf);
    // loudness per 2 s window: must never drop out entirely
    let minWin = 1;
    const d = buf.getChannelData(0), W = buf.sampleRate * 2;
    for (let s = W / 2; s + W < d.length - buf.sampleRate; s += W) { let q = 0; for (let i = s; i < s + W; i++) q += d[i] * d[i]; minWin = Math.min(minWin, Math.sqrt(q / W)); }
    music.push({ track: tr, peak: +st.peak.toFixed(3), rms: +st.rms.toFixed(4), minWindowRms: +minWin.toFixed(4) });
    if (st.nan) problems.push(`music ${tr}: NaN`);
    if (st.peak > 1.0) problems.push(`music ${tr}: clipping peak ${st.peak}`);
    if (st.rms < 0.02) problems.push(`music ${tr}: too quiet rms ${st.rms}`);
    if (minWin < 0.005) problems.push(`music ${tr}: drops out (window rms ${minWin})`);
  }
  // realtime engine API
  const warns = [];
  const ow = console.warn;
  console.warn = (...a) => { warns.push(a.join(' ')); };
  const api = {};
  try {
    const audio = createAudio();
    audio.unlock();
    await audio.ready;
    await new Promise((r) => setTimeout(r, 200));
    api.state = audio.stats().state;
    const P = (x, y, z) => ({ x, y, z });
    audio.updateListener({ matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1.7, 0, 1] } });
    for (const n of REQUIRED) { audio.play(n); audio.play(n, { position: P(Math.random() * 30 - 15, 0, -Math.random() * 40), volume: 0.7, pitch: 1.1 }); }
    api.voicesAfterAll = audio.stats().voices;
    for (let i = 0; i < 300; i++) audio.play(['robot_step', 'robot_laser', 'robot_minigun', 'hit_metal'][i % 4], { position: P(i % 20, 0, -(i % 50)) });
    api.voicesAfterFlood = audio.stats().voices;
    audio.play('definitely_not_a_sound'); audio.play('definitely_not_a_sound');
    const hs = LOOPS.map((n, i) => audio.loop(n, { volume: 0.5, position: P(i * 3, 0, -5) }));
    audio.updateListener({ matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1.7, 0, 1] } });
    api.loopsRunning = audio.stats().realLoops;
    hs.forEach((h, i) => { h.setVolume(0.8); h.setPitch(1.2); h.setPosition(P(-i, 0, 3)); });
    audio.setVolumes({ master: 0.7, music: 0.4, sfx: 0.8 });
    for (const t of TRACK_NAMES) audio.playMusic(t);
    audio.playMusic('combat', { map: 'rust_canyon' });
    await new Promise((r) => setTimeout(r, 600));
    api.track = audio.stats().track;
    hs.forEach((h) => h.stop(0.1)); hs[0].stop();
    audio.stopMusic();
    await new Promise((r) => setTimeout(r, 300));
    api.loopsAfterStop = audio.stats().realLoops;
    audio.playMusic('nope');
  } catch (e) { problems.push(`engine API threw: ${e.message}`); } finally { console.warn = ow; }
  api.warnings = warns;
  const unknownWarn = warns.filter((w) => w.includes('unknown sound'));
  if (unknownWarn.length !== 1 || !unknownWarn[0].includes('definitely_not_a_sound')) problems.push(`expected exactly one unknown-sound warning, got: ${JSON.stringify(warns)}`);
  if (warns.filter((w) => !w.includes('definitely_not_a_sound') && !w.includes('nope')).length) problems.push(`unexpected warnings: ${JSON.stringify(warns)}`);
  if (api.state === 'running') {
    if (api.voicesAfterFlood > 40) problems.push(`voice cap exceeded: ${api.voicesAfterFlood}`);
    if (api.loopsRunning !== LOOPS.length) problems.push(`loops running ${api.loopsRunning}`);
    if (api.loopsAfterStop !== 0) problems.push(`loops left running ${api.loopsAfterStop}`);
    if (api.track !== 'combat') problems.push(`music track ${api.track}`);
  }
  return { ok: problems.length === 0, problems, sounds: rows.length, renderMs, ms: Math.round(performance.now() - t0), api, music, rows };
}
