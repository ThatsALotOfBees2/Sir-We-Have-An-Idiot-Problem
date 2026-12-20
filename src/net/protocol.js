// Co-op wire protocol. Every message is a plain JSON-safe object
//   { v: PROTO_VERSION, t: '<type>', ...fields }
// Unknown types and other versions are ignored (hello/version mismatch is
// answered with a reject). See ARCHITECTURE.md "Co-op multiplayer".
import { ENEMY_IDS } from '../data/enemies.js';
import { TOWERS } from '../data/towers.js';

// v2 was used by two separate builds, so the merged protocol is v3:
//  * personal wallets — 'w' lost cr/xp, roster rows gained [credits, xp], new 'wal' {cr, xp};
//  * upgradable towers — deployable rows carry tier/owner, 'tup'/'tsell' requests (answered with 'rq').
export const PROTO_VERSION = 3;
export const PEER_PREFIX = 'swhaip-';
export const MAX_PLAYERS = 4;
export const LOCAL_TEST_CODE = 'LOCAL';

// tick rates (Hz)
export const RATE = { enemies: 15, players: 20, world: 5, deploy: 10, fx: 20, ping: 1 };
export const INTERP_DELAY = 0.12;     // seconds puppets render behind the host clock

export const ANIM_STATES = ['idle', 'walk', 'attack', 'windup', 'stunned', 'dead'];
export const DMG_TYPES = ['ballistic', 'energy', 'explosive', 'fire'];
export const HIT_PARTS = ['body', 'head', 'core', 'rear', 'shield', 'limb', 'bubble'];
// client weapon status effects routed to the host inside the 'dmg' list as ['s', enemyId, kind, amount, dur]
export const STATUS_KINDS = ['slow', 'vuln', 'shred'];
export const WAVE_STATES = ['pregame', 'combat', 'between', 'intermission', 'victory'];
// deployable kinds: the original call-ins, then one 'tw_<id>' per new tower (data/towers.js), then tower units
export const DEPLOY_KINDS = ['turret_mg', 'turret_mortar', 'turret_tesla', 'barricade', 'shield_dome', 'mine', 'drop_pod', 'repair_drone',
  ...Object.keys(TOWERS).filter((id) => !TOWERS[id].model.startsWith('turret_')).map((id) => 'tw_' + id),
  'unit_craft', 'unit_rover', 'unit_drone'];
/** Tower id of a deployable kind (null for non-tower kinds). */
export function towerIdOfKind(kind) {
  if (!kind) return null;
  if (kind.startsWith('tw_')) return kind.slice(3);
  for (const id in TOWERS) if (TOWERS[id].model === kind) return id;
  return null;
}
/** Player movement states (contract C), sent as index `ms` in player state messages (optional field: older peers omit it → 0). */
export const MOVE_STATES = ['idle', 'walk', 'sprint', 'tacsprint', 'slide', 'crouch', 'air', 'dead'];
export const PROJ_VISUALS = ['bolt', 'shell', 'grenade', 'rocket', 'plasma', 'mortar', 'frag'];
export { ENEMY_IDS };

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function makeRoomCode(n = 5) {
  let s = '';
  for (let i = 0; i < n; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return s;
}
export function normalizeCode(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12); }
export function defaultName() { return 'Trooper-' + String(Math.floor(Math.random() * 100)).padStart(2, '0'); }
export function cleanName(n) { return String(n || '').replace(/[<>&"]/g, '').trim().slice(0, 18) || defaultName(); }

/** Quantise to 2 decimals (keeps JSON small). */
export const q2 = (v) => Math.round(v * 100) / 100;
export const q1 = (v) => Math.round(v * 10) / 10;
export const q3 = (v) => Math.round(v * 1000) / 1000;
export const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
export const idx = (list, v) => Math.max(0, list.indexOf(v));
export const at = (list, i, d) => list[i | 0] ?? d;

export function msg(t, body = {}) { return { v: PROTO_VERSION, t, ...body }; }
export function isValid(m) { return !!m && typeof m === 'object' && m.v === PROTO_VERSION && typeof m.t === 'string'; }
