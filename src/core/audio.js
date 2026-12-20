// Procedural WebAudio engine (placeholder version: simple synthesized blips).
// Contract: see ARCHITECTURE.md "core/audio.js".
import * as THREE from 'three';

const RECIPES = {
  // name: [type, freq, dur, vol, slide, noise]
  rifle: ['noise', 900, 0.09, 0.5], smg: ['noise', 1200, 0.07, 0.4], shotgun: ['noise', 500, 0.22, 0.7],
  dmr: ['noise', 700, 0.16, 0.6], lmg: ['noise', 800, 0.1, 0.55], pistol: ['noise', 1100, 0.08, 0.45],
  revolver: ['noise', 600, 0.2, 0.7], machine_pistol: ['noise', 1300, 0.06, 0.35], sawedoff: ['noise', 450, 0.25, 0.75],
  plasma: ['saw', 600, 0.15, 0.3, -400], arc: ['square', 180, 0.2, 0.25, 300], railgun: ['saw', 220, 0.4, 0.5, -180],
  railgun_charge: ['sine', 200, 0.8, 0.2, 800], grenade_launcher: ['noise', 300, 0.18, 0.5], rocket: ['noise', 250, 0.4, 0.6],
  dry_fire: ['square', 1500, 0.03, 0.15], reload_start: ['square', 400, 0.05, 0.15], reload_end: ['square', 700, 0.06, 0.2],
  shell_insert: ['square', 500, 0.04, 0.15], pump: ['noise', 2000, 0.08, 0.2], equip: ['square', 600, 0.05, 0.12], heat_vent: ['noise', 3000, 0.4, 0.2],
  hit_metal: ['square', 1800, 0.04, 0.12], hit_head: ['sine', 1400, 0.08, 0.3, 400], hit_armor: ['square', 900, 0.05, 0.15],
  hit_ground: ['noise', 2500, 0.04, 0.08], kill_confirm: ['sine', 900, 0.12, 0.25, 500],
  explosion_small: ['noise', 200, 0.4, 0.6], explosion: ['noise', 120, 0.8, 0.9], explosion_big: ['noise', 70, 1.4, 1.0], grenade_bounce: ['square', 300, 0.04, 0.1],
  robot_laser: ['saw', 900, 0.1, 0.18, -500], robot_cannon: ['noise', 150, 0.5, 0.7], robot_minigun: ['noise', 1000, 0.05, 0.2],
  robot_melee: ['square', 150, 0.1, 0.3], robot_death: ['saw', 300, 0.35, 0.3, -250], robot_death_big: ['saw', 150, 0.8, 0.5, -120],
  sniper_charge: ['sine', 500, 1.8, 0.15, 900], robot_alert: ['square', 800, 0.15, 0.2, 200], boss_roar: ['saw', 70, 1.5, 0.8, -30],
  mortar_whistle: ['sine', 1500, 1.0, 0.15, -1100], heal_beam: ['sine', 700, 0.3, 0.1, 200], cloak: ['sine', 300, 0.3, 0.15, -200],
  robot_step: ['noise', 400, 0.04, 0.05], robot_step_heavy: ['noise', 120, 0.12, 0.25],
  player_hurt: ['saw', 220, 0.15, 0.35, -80], player_death: ['saw', 200, 1.0, 0.5, -150], footstep: ['noise', 600, 0.03, 0.05],
  jump: ['noise', 900, 0.05, 0.06], land: ['noise', 300, 0.06, 0.12], heartbeat: ['sine', 60, 0.15, 0.4],
  strat_open: ['sine', 500, 0.08, 0.2, 200], strat_key: ['square', 900, 0.04, 0.15], strat_error: ['square', 160, 0.2, 0.25],
  strat_ready: ['sine', 700, 0.25, 0.25, 600], beacon_throw: ['noise', 1500, 0.1, 0.1], beacon_land: ['square', 1200, 0.08, 0.2],
  pod_incoming: ['sine', 1200, 1.2, 0.15, -900], pod_land: ['noise', 150, 0.6, 0.8], orbital_incoming: ['sine', 2000, 1.5, 0.2, -1800],
  jet_flyby: ['noise', 600, 1.5, 0.5], turret_deploy: ['square', 300, 0.3, 0.2, 300], turret_fire_mg: ['noise', 1000, 0.06, 0.3],
  turret_fire_mortar: ['noise', 200, 0.3, 0.5], turret_fire_tesla: ['square', 150, 0.15, 0.25, 500], mine_arm: ['square', 1000, 0.06, 0.15],
  mine_beep: ['square', 1600, 0.05, 0.15], shield_up: ['sine', 300, 0.6, 0.3, 500], shield_hit: ['sine', 900, 0.1, 0.15],
  ems_blast: ['saw', 100, 0.8, 0.6, 600], napalm: ['noise', 300, 1.2, 0.6], railcannon_charge: ['sine', 300, 1.2, 0.3, 1500],
  gate_hit: ['noise', 250, 0.08, 0.15], gate_alarm: ['square', 600, 0.6, 0.25, -200], gate_destroyed: ['noise', 90, 1.5, 0.9],
  gate_rebuilt: ['sine', 400, 0.5, 0.3, 400], round_start: ['saw', 220, 0.6, 0.3, 110], round_end: ['sine', 660, 0.5, 0.25, 220],
  intermission: ['sine', 440, 0.8, 0.25, 220], boss_warning: ['saw', 110, 1.2, 0.5, 55], purchase: ['sine', 1000, 0.15, 0.25, 500],
  ui_click: ['square', 1200, 0.03, 0.1], ui_hover: ['sine', 1800, 0.02, 0.04], ui_back: ['square', 700, 0.04, 0.1],
  ui_error: ['square', 180, 0.15, 0.2], terminal_open: ['sine', 600, 0.25, 0.2, 400], credits: ['sine', 1500, 0.06, 0.08, 300],
  xp_gain: ['sine', 1200, 0.06, 0.06, 400], victory: ['sine', 523, 1.5, 0.4, 260], defeat: ['saw', 220, 1.5, 0.4, -110], countdown_tick: ['sine', 1000, 0.05, 0.15],
};
const LOOPS = new Set(['drone_buzz', 'tank_engine', 'low_health', 'beacon_loop', 'drone_weld']);

export function createAudio() {
  let ac = null, master = null, sfx = null, noiseBuf = null;
  const vols = { master: 0.8, music: 0.5, sfx: 0.9 };
  const listenerPos = new THREE.Vector3();
  const warned = new Set();
  let lastPlay = new Map();

  function ensure() {
    if (ac) return true;
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.gain.value = vols.master; master.connect(ac.destination);
      sfx = ac.createGain(); sfx.gain.value = vols.sfx; sfx.connect(master);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      return true;
    } catch { return false; }
  }

  return {
    unlock() { if (ensure() && ac.state === 'suspended') ac.resume(); },
    setVolumes(v) { Object.assign(vols, v); if (master) { master.gain.value = vols.master; sfx.gain.value = vols.sfx; } },
    play(name, opts = {}) {
      if (!ac || ac.state !== 'running') return;
      const r = RECIPES[name];
      if (!r) { if (!LOOPS.has(name) && !warned.has(name)) { warned.add(name); console.warn('[audio] unknown sound', name); } return; }
      const now = ac.currentTime;
      if ((lastPlay.get(name) || 0) > now - 0.025) return;
      lastPlay.set(name, now);
      const [type, freq, dur, vol, slide = 0] = r;
      let v = vol * (opts.volume ?? 1);
      if (opts.position) {
        const d = listenerPos.distanceTo(opts.position);
        v *= 1 / (1 + d * 0.06);
        if (v < 0.01) return;
      }
      const pitch = opts.pitch ?? (0.94 + Math.random() * 0.12);
      const g = ac.createGain();
      g.gain.setValueAtTime(v, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      g.connect(sfx);
      if (type === 'noise') {
        const src = ac.createBufferSource(); src.buffer = noiseBuf;
        const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq * pitch * 3; f.Q.value = 0.7;
        src.connect(f); f.connect(g); src.start(now, Math.random() * 0.5); src.stop(now + dur + 0.02);
      } else {
        const o = ac.createOscillator(); o.type = type === 'saw' ? 'sawtooth' : type;
        o.frequency.setValueAtTime(freq * pitch, now);
        if (slide) o.frequency.linearRampToValueAtTime(Math.max(20, (freq + slide) * pitch), now + dur);
        o.connect(g); o.start(now); o.stop(now + dur + 0.02);
      }
    },
    loop() { return { stop() {}, setVolume() {}, setPitch() {}, setPosition() {} }; },
    playMusic() {},
    stopMusic() {},
    updateListener(camera) { listenerPos.setFromMatrixPosition(camera.matrixWorld); },
  };
}
