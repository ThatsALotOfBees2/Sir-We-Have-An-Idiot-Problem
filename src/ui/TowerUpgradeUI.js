// Tower upgrade card (ctx.ui.towers). Self-contained (own DOM + CSS) so it does not depend on the
// shared modal styles.
//   * Looking at a tower within reach shows a prompt: tap [E] = open the card, hold [E] = upgrade.
//   * The card (a non-pausing modal): Mk I..V pips, role, the next tier's stat changes, Credit cost,
//     Upgrade (also [E]) and Scrap (own towers only, [X] twice) for a partial refund.
// Works on every peer: the host / solo act directly, co-op clients send 'tup' / 'tsell' requests
// (Stratagems.requestTowerUpgrade / requestTowerSell) and read tiers from the replicated rows.
import * as THREE from 'three';
import { MAX_TIER, TIER_LABELS, ROLE_COLORS, STAT_INFO, towerParams, upgradeCost, statValue, formatStat, SELL_REFUND } from '../data/towers.js';
import { canAffordTower } from '../game/towers/economy.js';

const REACH = 5.2, HOLD = 0.6, TAP = 0.3;
const TIER_HEX = ['#d8e4f0', '#4dff8a', '#3fb0ff', '#b46bff', '#ffb32e'];
const _eye = new THREE.Vector3(), _dir = new THREE.Vector3(), _to = new THREE.Vector3();

const CSS = `
.twu-prompt{position:fixed;left:50%;top:62%;transform:translateX(-50%);padding:7px 14px;border-radius:6px;background:rgba(8,12,16,.78);border:1px solid rgba(160,200,230,.25);color:#dfe8ee;font:13px/1.35 var(--font,system-ui,sans-serif);pointer-events:none;z-index:30;text-align:center;white-space:nowrap}
.twu-prompt b{color:#ffcf5a}.twu-prompt .tier{font-weight:700}.twu-prompt .bar{height:3px;margin-top:5px;background:rgba(255,255,255,.12);border-radius:2px;overflow:hidden}
.twu-prompt .bar i{display:block;height:100%;width:0;background:#ffcf5a}
.twu-wrap{position:fixed;inset:0;display:flex;align-items:center;justify-content:flex-end;padding-right:6vw;pointer-events:auto;z-index:55;background:rgba(0,0,0,.25)}
.twu-card{width:min(400px,92vw);background:rgba(12,17,22,.94);border:1px solid rgba(160,200,230,.22);border-radius:10px;padding:18px 20px;color:#dfe8ee;font:14px/1.4 var(--font,system-ui,sans-serif);box-shadow:0 12px 40px rgba(0,0,0,.5)}
.twu-card h2{margin:0;font-size:22px;letter-spacing:.02em}.twu-card .role{display:inline-block;margin:6px 0 2px;padding:2px 8px;border-radius:10px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;background:rgba(255,255,255,.06)}
.twu-card .blurb{color:#9fb0bc;font-size:12.5px;margin:6px 0 10px}
.twu-pips{display:flex;gap:5px;margin:8px 0 4px}.twu-pips span{flex:1;height:7px;border-radius:2px;background:rgba(255,255,255,.1)}
.twu-tierrow{display:flex;justify-content:space-between;font-size:12px;color:#9fb0bc}.twu-tierrow b{font-size:15px}
.twu-perk{margin:8px 0;padding:6px 9px;border-left:3px solid;background:rgba(255,255,255,.04);font-size:12.5px}
.twu-stats{width:100%;border-collapse:collapse;margin:6px 0 10px;font-size:13px}.twu-stats td{padding:3px 0;border-bottom:1px solid rgba(255,255,255,.06)}
.twu-stats td:nth-child(2),.twu-stats td:nth-child(3){text-align:right;font-variant-numeric:tabular-nums}.twu-stats .up{color:#5ef08f;font-weight:700}.twu-stats .arrow{color:#6c7c88;padding:0 6px;text-align:center}
.twu-btns{display:flex;gap:8px;margin-top:6px}.twu-btns button{flex:1;padding:9px 6px;border-radius:6px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:#e8eef2;font:600 13px var(--font,system-ui,sans-serif);cursor:pointer}
.twu-btns button.up{background:linear-gradient(#e0a020,#b07a10);border-color:#ffcf5a;color:#1a1204}.twu-btns button.sell{color:#ffb0a0}
.twu-btns button:disabled{opacity:.45;cursor:default}.twu-hint{margin-top:8px;font-size:11px;color:#7f909c;text-align:center}
.twu-owner{font-size:11.5px;color:#9fb0bc;margin-top:2px}
`;

export class TowerUpgradeUI {
  constructor(ctx, root) {
    this.ctx = ctx; this.root = root;
    this.pausesGame = false; this.isOpen = false;
    if (!document.getElementById('twu-css')) { const st = document.createElement('style'); st.id = 'twu-css'; st.textContent = CSS; document.head.appendChild(st); }
    this.prompt = document.createElement('div'); this.prompt.className = 'twu-prompt'; this.prompt.style.display = 'none';
    root.appendChild(this.prompt);
    this.wrap = null;
    this.look = null; this.holdT = 0; this.holding = false; this.holdDone = false; this.sellArm = 0;
    this.nid = null; this.renderT = 0; this.lastSig = '';
  }

  // ------------------------------------------------------------ tower views (host / solo: Tower; client: puppet)
  _towers() {
    const ctx = this.ctx;
    if (ctx.net?.isClient) return ctx.net.deployables?.towers?.() || [];
    return ctx.stratagems?.towers?.infoList?.() || [];
  }
  _byNid(nid) { for (const t of this._towers()) if (t.nid === nid) return t; return null; }
  _selfPid() { return this.ctx.net?.selfPid ?? 0; }
  _view(t) {
    const tdef = t.tdef, sdef = t.sdef, stats = this.ctx.mods.stats;
    const tier = t.tier || 1;
    const cost = tier >= MAX_TIER ? 0 : Math.round(upgradeCost(tdef, tier, sdef.creditCost) * stats.stratagemCostMult);
    return { tdef, sdef, tier, cost, own: t.owner === this._selfPid(), sell: Math.round((t.spent || 0) * SELL_REFUND), hp01: t.hp01 ?? (t.hp / t.maxHp), name: sdef.name };
  }

  /** Tower the camera is pointed at within reach (or null). */
  _lookAt() {
    const ctx = this.ctx, cam = ctx.camera;
    cam.getWorldPosition(_eye); cam.getWorldDirection(_dir);
    let best = null, bs = -Infinity;
    for (const t of this._towers()) {
      const p = t.position || t.rig?.root.position;
      if (!p) continue;
      _to.copy(p).setY(p.y + 1.0).sub(_eye);
      let dist = _to.length();
      if (t.halfWidth) dist = Math.max(0, dist - t.halfWidth);
      if (dist > REACH) continue;
      const dot = _to.normalize().dot(_dir);
      if (dot < (t.halfWidth ? 0.4 : 0.82) && dist > 1.6) continue;
      const s = dot * 2 - dist * 0.25;
      if (s > bs) { bs = s; best = t; }
    }
    return best;
  }

  update(dt) {
    const ctx = this.ctx, input = ctx.input;
    if (this.isOpen) { this._updateCard(dt); return; }
    const canAct = !ctx.uiOpen && input.locked && ctx.player.alive && !ctx.stratagems.menuOpen && !ctx.stratagems.ready && !ctx.game.over;
    const term = canAct ? ctx.chokepoints.nearestTerminal?.(ctx.player.position) : null;
    const t = canAct && !(term && term.distance < 3) ? this._lookAt() : null;
    if (t !== this.look) { this.look = t; this.holdT = 0; this.holding = false; this.holdDone = false; }
    if (!t) { this.prompt.style.display = 'none'; return; }
    const v = this._view(t);
    if (input.pressed('interact')) { this.holding = true; this.holdT = 0; this.holdDone = false; }
    if (this.holding && input.is('interact')) {
      this.holdT += dt;
      if (!this.holdDone && this.holdT >= HOLD) {
        this.holdDone = true;
        if (v.tier < MAX_TIER) this._upgrade(t, v);
      }
    }
    if (this.holding && !input.is('interact')) {
      if (!this.holdDone && this.holdT < TAP + 0.25) ctx.game.openModal(this, t.nid);
      this.holding = false; this.holdT = 0;
    }
    const tierHtml = `<span class="tier" style="color:${TIER_HEX[v.tier - 1]}">${TIER_LABELS[v.tier - 1]}</span>`;
    const next = v.tier >= MAX_TIER ? 'max tier' : `hold: upgrade <b>${v.cost}¢</b>`;
    const html = `<b>[E]</b> ${tierHtml} ${v.name} — tap: card · ${next}<div class="bar"><i style="width:${Math.min(100, (this.holdT / HOLD) * 100) | 0}%"></i></div>`;
    if (html !== this.lastPrompt) { this.prompt.innerHTML = html; this.lastPrompt = html; }
    this.prompt.style.display = 'block';
  }

  _upgrade(t, v) {
    const ctx = this.ctx;
    if (!canAffordTower(ctx, this._selfPid(), v.cost)) { ctx.events.emit('notify', { text: `Need ${v.cost} Credits`, kind: 'error', duration: 1.5 }); ctx.audio?.play('ui_error'); return; }
    // co-op client: one request per tier until the host's answer replicates (no accidental double upgrade)
    const now = performance.now();
    if (this.pend && this.pend.nid === t.nid && this.pend.tier === v.tier && now < this.pend.until) return;
    this.pend = { nid: t.nid, tier: v.tier, until: now + 1200 };
    ctx.stratagems.requestTowerUpgrade(t.nid, v.tier);
  }

  // ------------------------------------------------------------ modal
  open(nid) {
    this.nid = nid; this.isOpen = true; this.sellArm = 0; this.lastSig = '';
    this.prompt.style.display = 'none';
    this.wrap = document.createElement('div'); this.wrap.className = 'twu-wrap';
    this.wrap.addEventListener('mousedown', (e) => { if (e.target === this.wrap) this.ctx.game.closeModal(); });
    this.card = document.createElement('div'); this.card.className = 'twu-card';
    this.wrap.appendChild(this.card);
    this.root.appendChild(this.wrap);
    this.ctx.audio?.play('terminal_open');
    this._render();
  }
  close() {
    this.isOpen = false;
    this.wrap?.remove(); this.wrap = null; this.card = null;
    this.look = null; this.holding = false;
  }

  _updateCard(dt) {
    const ctx = this.ctx, input = ctx.input;
    const t = this._byNid(this.nid);
    if (!t || (t.position || t.rig?.root.position)?.distanceTo(ctx.player.position) > REACH * 3 || !ctx.player.alive) { ctx.game.closeModal(); return; }
    this.sellArm = Math.max(0, this.sellArm - dt);
    if (input.pressed('interact') || input.pressed('Enter')) this._doUpgrade();
    if (input.pressed('KeyX')) this._doSell();
    this.renderT -= dt;
    if (this.renderT <= 0) { this.renderT = 0.2; this._render(); }
  }
  _doUpgrade() {
    const t = this._byNid(this.nid); if (!t) return;
    const v = this._view(t);
    if (v.tier >= MAX_TIER) return;
    this._upgrade(t, v);
    this.renderT = 0.15;
  }
  _doSell() {
    const t = this._byNid(this.nid); if (!t) return;
    const v = this._view(t);
    if (!v.own) return;
    if (this.sellArm <= 0) { this.sellArm = 2.5; this.lastSig = ''; this._render(); return; }
    this.ctx.stratagems.requestTowerSell(this.nid);
    this.ctx.game.closeModal();
  }

  _render() {
    const t = this._byNid(this.nid);
    if (!t || !this.card) return;
    const ctx = this.ctx, v = this._view(t), tdef = v.tdef;
    const credits = ctx.economy.credits;
    const sig = [v.tier, credits >= v.cost, this.sellArm > 0, Math.round(v.hp01 * 20), v.sell].join('|');
    if (sig === this.lastSig) return;
    this.lastSig = sig;
    const cur = towerParams(tdef, v.tier), nxt = v.tier < MAX_TIER ? towerParams(tdef, v.tier + 1) : null;
    const rows = (tdef.show || []).map((k) => {
      const a = statValue(cur, k), b = nxt ? statValue(nxt, k) : a;
      if (a == null && b == null) return '';
      const changed = nxt && b !== a;
      return `<tr><td>${STAT_INFO[k]?.[0] || k}</td><td>${formatStat(k, a ?? 0)}</td><td class="arrow">${changed ? '→' : ''}</td><td class="${changed ? 'up' : ''}" style="text-align:right">${changed ? formatStat(k, b ?? 0) : ''}</td></tr>`;
    }).join('');
    const col = TIER_HEX[v.tier - 1], ncol = nxt ? TIER_HEX[v.tier] : col;
    const pips = TIER_LABELS.map((_, i) => `<span style="${i < v.tier ? `background:${TIER_HEX[i]}` : ''}"></span>`).join('');
    const perk = nxt ? `<div class="twu-perk" style="border-color:${ncol}"><b style="color:${ncol}">${TIER_LABELS[v.tier]}:</b> ${tdef.perks?.[v.tier] || ''}</div>` : `<div class="twu-perk" style="border-color:${col}">Fully upgraded — ${tdef.perks?.[MAX_TIER - 1] || ''}</div>`;
    const afford = credits >= v.cost;
    const owner = v.own ? 'Placed by you' : `Placed by ${this._ownerName(t.owner)}`;
    this.card.innerHTML = `
      <h2>${v.name}</h2>
      <span class="role" style="color:${ROLE_COLORS[tdef.role] || '#cfd8e3'}">${tdef.role}</span>
      <div class="twu-owner">${owner} · hull ${Math.round(v.hp01 * 100)}%</div>
      <div class="blurb">${tdef.blurb}</div>
      <div class="twu-tierrow"><span>Current: <b style="color:${col}">${TIER_LABELS[v.tier - 1]}</b></span><span>${nxt ? `Next: <b style="color:${ncol}">${TIER_LABELS[v.tier]}</b>` : '<b>MAX</b>'}</span></div>
      <div class="twu-pips">${pips}</div>
      ${perk}
      <table class="twu-stats">${rows}</table>
      <div class="twu-btns">
        <button class="up" data-a="up" ${!nxt || !afford ? 'disabled' : ''}>${nxt ? `Upgrade [E] — ${v.cost}¢` : 'Max tier'}</button>
        <button class="sell" data-a="sell" ${v.own ? '' : 'disabled title="Only the trooper who placed it can scrap it"'}>${this.sellArm > 0 ? `Confirm scrap +${v.sell}¢` : `Scrap [X] +${v.sell}¢`}</button>
      </div>
      <div class="twu-hint">Credits: ${credits}¢ ${nxt && !afford ? `· need ${v.cost - credits} more` : ''} · [Esc] close</div>`;
    this.card.querySelector('[data-a="up"]').addEventListener('click', () => this._doUpgrade());
    this.card.querySelector('[data-a="sell"]').addEventListener('click', () => this._doSell());
  }
  _ownerName(pid) {
    const r = this.ctx.net?.roster?.find?.((x) => x.pid === pid);
    return r?.name || 'a squad-mate';
  }

  dispose() {
    this.close();
    this.prompt.remove();
  }
}
