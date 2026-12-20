// Credit purchases from the intermission supply panel, shared by solo play,
// the co-op host and client requests. Team things (gates) apply on the host;
// personal things (ammo, grenades, lives) are granted to the buyer. Always paid
// from the BUYER's own wallet (net/wallets.js).
import { BALANCE } from '../data/balance.js';
import { walletFor } from './wallets.js';
import { SUPPLY_BY_ID } from '../data/supplies.js';
import { applyBuff } from '../game/callins/buffs.js';

/** Cost of a supply purchase, or -1 if not possible. */
export function supplyCost(ctx, kind, gate = -1) {
  const cps = ctx.chokepoints;
  const g = cps.list[gate];
  switch (kind) {
    case 'repair10': return g && !g.destroyed && g.hp < g.maxHp - 1 ? cps.repairCost(gate, 0.1) : -1;
    case 'repairFull': return g && !g.destroyed && g.hp < g.maxHp - 1 ? cps.repairCost(gate, 1 - g.hp / g.maxHp) : -1;
    case 'rebuild': return g && g.destroyed && gate !== cps.list.length - 1 ? cps.rebuildCost(gate) : -1;
    case 'ammo': return BALANCE.ammoRefillCost;
    case 'grenade': return BALANCE.grenadeCost;
    case 'life': return BALANCE.reinforcementCost;
  }
  const sd = SUPPLY_BY_ID[kind];
  if (sd) {
    if (!sd.towers) return sd.cost;
    const hurt = ctx.net?.isClient ? (ctx.net.deployables?.towers?.() || []).some((t) => t.hp01 < 0.99)
      : ctx.stratagems?.towers?.list?.some((t) => t.alive && t.hp < t.maxHp - 1);
    return hurt ? sd.cost : -1;
  }
  return -1;
}

/** Authoritative purchase (solo or host). pid = buyer (0 / own pid = local player). */
export function performSupply(ctx, kind, gate = -1, pid = 0) {
  const cost = supplyCost(ctx, kind, gate);
  if (cost < 0) return false;
  const cps = ctx.chokepoints, eco = walletFor(ctx, pid);
  if (!eco || !eco.spendCredits(cost, kind)) return false;
  switch (kind) {
    case 'repair10': cps.repairGate(gate, 0.1); break;
    case 'repairFull': cps.repairGate(gate, 1); break;
    case 'rebuild': cps.rebuildGate(gate); break;
    case 'towerkit': for (const t of ctx.stratagems.towers.list) if (t.alive) t.hp = Math.min(t.maxHp, t.hp + t.maxHp * SUPPLY_BY_ID.towerkit.towers); break;
    case 'intel': eco.addXp(SUPPLY_BY_ID.intel.xp, 'supply'); break;
    default: {
      const local = !pid || pid === ctx.net?.selfPid;
      if (local) applyGrant(ctx, { k: kind });
      else ctx.net?.grant(pid, { k: kind });
    }
  }
  ctx.audio?.play('purchase');
  return true;
}

/** UI entry point: does the purchase locally, or asks the host in co-op. */
export function buySupply(ctx, kind, gate = -1) {
  if (ctx.net?.isClient) { ctx.net.request('supply', { kind, gate }); return true; }
  return performSupply(ctx, kind, gate, 0);
}

/** Apply a personal grant to the local player. */
export function applyGrant(ctx, g) {
  const w = ctx.weapons, p = ctx.player;
  switch (g?.k) {
    case 'ammo': w.refillAmmo(1); break;
    case 'grenade': w.addGrenades(1); break;
    case 'life': if (p.addLife) p.addLife(1); else p.lives++; break;
    case 'supply':
      w.refillAmmo(+g.ammo || 1); w.addGrenades(+g.gr || 0); p.heal(+g.heal || 0);
      ctx.events.emit('notify', { text: 'Resupplied: ammo, grenades, health', kind: 'good' });
      ctx.audio?.play('purchase');
      break;
    case 'weapon': if (g.w) w.giveSupportWeapon(g.w); break;
    case 'heal': p.heal(+g.n || 0); break;
    case 'buff': applyBuff(ctx, g); break;
    default: {
      // intermission supplies (data/supplies.js): personal buff or support weapon
      const sd = SUPPLY_BY_ID[g?.k];
      if (sd?.grant) applyBuff(ctx, { ...sd.grant, quiet: true });
      else if (sd?.weapon) w.giveSupportWeapon(sd.weapon);
    }
  }
}
