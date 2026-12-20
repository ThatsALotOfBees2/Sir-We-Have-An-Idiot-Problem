// Rotating minimap (top-right, inside the HUD's .mm-slot). Player-centred, forward = up.
// Tactical Glass palette: dark disc, lane in graphite with a dashed centre line, gates by HP
// (destroyed = dashed + X, active = signal outline), core, upgrade terminals, robots (bosses
// diamonds with a white edge, flyers small diamonds, cloaked stalkers hidden), friendly
// deployables (squares), squad-mates (blue arrows), thrown beacons; compass ring with ticks,
// N in signal orange, heading caret and a hostile notch pointing at the robot spawn.
// [minimap key, default M] toggles close / wide view. Size and on/off come from
// Settings > HUD via :root[data-minimap] (src/ui/apply.js) — the canvas follows the element size.
import * as THREE from 'three';
import { actionKey } from '../core/input.js';

const ZOOMS = [{ radius: 55, label: 'Close' }, { radius: 140, label: 'Wide' }];
const RIM = 16; // css px around the disc for ticks + letters
const CARD = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const _fwd = new THREE.Vector3();

export class Minimap {
  constructor(ctx, root) {
    this.ctx = ctx;
    const slot = root.querySelector('.hud .mm-slot');
    this.wrap = document.createElement('div');
    this.wrap.className = 'mm';
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = `inset:-${RIM}px;width:calc(100% + ${RIM * 2}px);height:calc(100% + ${RIM * 2}px)`;
    this.wrap.appendChild(this.canvas);
    this.foot = document.createElement('div');
    this.foot.className = 'mm-foot';
    this.foot.innerHTML = '<span class="label hd"></span><span class="label zm"></span>';
    this.hd = this.foot.firstChild; this.zm = this.foot.lastChild;
    if (slot) { slot.appendChild(this.wrap); slot.appendChild(this.foot); }
    else { // fallback: standalone (no HUD)
      this.wrap.style.cssText = 'position:absolute;right:36px;top:28px'; root.appendChild(this.wrap);
    }
    this.g = this.canvas.getContext('2d');
    this.zoom = 0; this.time = 0; this.drawT = 0; this.sizeT = 0; this.px = 0;
    this.col = {};
    this._buildLane();
    this._readColors();
    this._label();
  }

  _buildLane() {
    const lane = this.ctx.world.lane;
    const { left, right } = lane.edges(0);
    const fill = new Path2D();
    fill.moveTo(left[0].x, left[0].z);
    for (const p of left) fill.lineTo(p.x, p.z);
    for (let i = right.length - 1; i >= 0; i--) fill.lineTo(right[i].x, right[i].z);
    fill.closePath();
    const edges = new Path2D();
    edges.moveTo(left[0].x, left[0].z); for (const p of left) edges.lineTo(p.x, p.z);
    edges.moveTo(right[0].x, right[0].z); for (const p of right) edges.lineTo(p.x, p.z);
    const center = new Path2D();
    const pts = lane.pts;
    center.moveTo(pts[0].x, pts[0].z);
    for (let i = 0; i < pts.length; i += 4) center.lineTo(pts[i].x, pts[i].z);
    this.lanePath = fill; this.edgePath = edges; this.centerPath = center;
  }

  /** Semantic colours follow the colour-vision mode (CSS custom properties). */
  _readColors() {
    const cs = getComputedStyle(document.documentElement);
    const v = (n, d) => (cs.getPropertyValue(n) || '').trim() || d;
    this.col = { hostile: v('--hostile', '#ff4b3f'), friendly: v('--friendly', '#4cb8ff'), success: v('--success', '#46e08a'), warning: v('--warning', '#ffc23a'), signal: v('--signal', '#ff8a1e') };
  }
  _label() {
    const k = actionKey('minimap') + this.zoom;
    if (this._lk === k) return;
    this._lk = k;
    this.zm.innerHTML = `<span class="key key--s">${actionKey('minimap')}</span> ${ZOOMS[(this.zoom + 1) % ZOOMS.length].label}`;
  }

  update(dt) {
    const ctx = this.ctx;
    this.time += dt;
    if (!ctx.uiOpen && ctx.input.pressed('minimap')) { this.zoom = (this.zoom + 1) % ZOOMS.length; this.drawT = 0; }
    const hidden = ctx.game.over || (ctx.uiOpen && ctx.game.paused);
    const disp = hidden ? 'none' : '';
    if (this._disp !== disp) { this._disp = disp; this.wrap.style.display = this.foot.style.display = disp; }
    if (hidden) return;
    // canvas resolution follows the on-screen size (HUD scale, minimap size, DPR); colours follow CVD mode
    if ((this.sizeT -= dt) <= 0) {
      this.sizeT = 0.5;
      const r = this.canvas.getBoundingClientRect();
      const px = Math.round(Math.min(900, r.width * Math.min(2, devicePixelRatio || 1)));
      if (r.width > 0) this.cssW = r.width;
      if (r.width > 0 && px !== this.px) { this.px = px; this.canvas.width = this.canvas.height = px; this.drawT = 0; }
      this._readColors();
      this._label();
    }
    if (!this.px) return;
    // 30 Hz is plenty for a minimap
    if ((this.drawT -= dt) > 0) return;
    this.drawT = 1 / 30;
    this._draw();
  }

  _draw() {
    const ctx = this.ctx, g = this.g, W = this.canvas.width, C = W / 2, col = this.col;
    const cssW = this.cssW || W;
    const a = W / cssW;                      // canvas px per css px (incl. HUD scale)
    const R = C - RIM * a;                   // disc radius
    const radius = ZOOMS[this.zoom].radius;
    const s = R / radius;                    // px per metre
    const p = ctx.player.position;
    ctx.camera.getWorldDirection(_fwd);
    const yaw = Math.atan2(-_fwd.x, -_fwd.z);
    const heading = ((-yaw * 180 / Math.PI) % 360 + 360) % 360;
    const hk = Math.round(heading);
    if (this._hk !== hk) { this._hk = hk; this.hd.textContent = `${String(hk).padStart(3, '0')}° ${CARD[Math.round(hk / 22.5) % 16]}`; }

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, W);
    // disc
    g.fillStyle = 'rgba(8,11,14,0.66)';
    g.beginPath(); g.arc(C, C, R, 0, Math.PI * 2); g.fill();
    g.save();
    g.beginPath(); g.arc(C, C, R, 0, Math.PI * 2); g.clip();
    g.translate(C, C); g.rotate(yaw); g.scale(s, s); g.translate(-p.x, -p.z);
    const px = 1 / s; // one canvas pixel in metres
    // grid (world aligned, 20 m)
    g.strokeStyle = 'rgba(255,255,255,0.045)'; g.lineWidth = px;
    const gs = 20, ext = radius * 1.5;
    const gx0 = Math.floor((p.x - ext) / gs) * gs, gz0 = Math.floor((p.z - ext) / gs) * gs;
    g.beginPath();
    for (let x = gx0; x <= p.x + ext; x += gs) { g.moveTo(x, p.z - ext); g.lineTo(x, p.z + ext); }
    for (let z = gz0; z <= p.z + ext; z += gs) { g.moveTo(p.x - ext, z); g.lineTo(p.x + ext, z); }
    g.stroke();
    // lane
    g.fillStyle = '#1a2228'; g.fill(this.lanePath);
    g.fillStyle = 'rgba(220,232,240,0.09)'; g.fill(this.lanePath);
    g.lineWidth = 1.5 * a * px; g.strokeStyle = 'rgba(220,232,240,0.32)'; g.stroke(this.edgePath);
    g.setLineDash([3 * a * px, 5 * a * px]); g.lineWidth = a * px; g.strokeStyle = 'rgba(220,232,240,0.22)'; g.stroke(this.centerPath); g.setLineDash([]);
    // spawn
    const sp = ctx.world.spawn.position;
    g.fillStyle = 'rgba(255,75,63,0.28)';
    g.beginPath(); g.arc(sp.x, sp.z, 9, 0, Math.PI * 2); g.fill();

    // gates + core + terminals
    const cps = ctx.chokepoints;
    for (const gt of cps.list) {
      const cp = gt.cp, hw = cp.width / 2 + 0.5;
      const k = gt.destroyed ? 0 : gt.hp / gt.maxHp;
      const x0 = cp.position.x - cp.right.x * hw, z0 = cp.position.z - cp.right.z * hw;
      const x1 = cp.position.x + cp.right.x * hw, z1 = cp.position.z + cp.right.z * hw;
      if (gt.destroyed) {
        g.strokeStyle = col.hostile; g.lineWidth = 1.4 * a * px; g.setLineDash([3 * a * px, 2 * a * px]);
        g.beginPath(); g.moveTo(x0, z0); g.lineTo(x1, z1); g.stroke(); g.setLineDash([]);
        const cx = cp.position.x, cz = cp.position.z, d = 4 * a * px;
        g.lineWidth = 1.8 * a * px; g.beginPath(); g.moveTo(cx - d, cz - d); g.lineTo(cx + d, cz + d); g.moveTo(cx + d, cz - d); g.lineTo(cx - d, cz + d); g.stroke();
      } else {
        g.strokeStyle = k < 0.35 ? col.hostile : k < 0.7 ? col.warning : col.success;
        g.lineWidth = 5 * a * px;
        g.beginPath(); g.moveTo(x0, z0); g.lineTo(x1, z1); g.stroke();
        if (gt.index === cps.activeIndex) {
          g.strokeStyle = col.signal; g.lineWidth = 1.2 * a * px;
          const ox = cp.forward.x * 5 * a * px, oz = cp.forward.z * 5 * a * px, ex = cp.right.x * 3 * a * px, ez = cp.right.z * 3 * a * px;
          g.beginPath();
          g.moveTo(x0 - ex + ox, z0 - ez + oz); g.lineTo(x1 + ex + ox, z1 + ez + oz); g.lineTo(x1 + ex - ox, z1 + ez - oz); g.lineTo(x0 - ex - ox, z0 - ez - oz); g.closePath();
          g.stroke();
        }
      }
      if (gt.index === cps.list.length - 1) {
        const c = cp.position;
        g.fillStyle = gt.destroyed ? col.hostile : col.friendly;
        g.beginPath(); g.arc(c.x + cp.forward.x * 8, c.z + cp.forward.z * 8, 5 * a * px, 0, Math.PI * 2); g.fill();
      }
      if (gt.terminal) {
        const t = gt.terminal.root.position, d = 5 * a * px;
        g.fillStyle = '#0b0e11'; g.fillRect(t.x - d, t.z - d, 2 * d, 2 * d);
        g.strokeStyle = col.signal; g.lineWidth = a * px; g.strokeRect(t.x - d, t.z - d, 2 * d, 2 * d);
      }
    }
    // friendly deployables
    g.strokeStyle = '#0b0e11'; g.lineWidth = a * px;
    for (const t of ctx.targets.list) {
      if (!t.alive || (t.kind !== 'turret' && t.kind !== 'barricade')) continue;
      const d = (t.kind === 'turret' ? 3.5 : 4.5) * a * px;
      g.fillStyle = t.kind === 'turret' ? col.success : 'rgba(150,215,170,0.85)';
      g.fillRect(t.position.x - d, t.position.z - d, 2 * d, 2 * d); g.strokeRect(t.position.x - d, t.position.z - d, 2 * d, 2 * d);
    }
    // call-in telegraphs / area zones (strike rings pulse; gas / smoke / fire / heal areas are filled)
    for (const z of ctx.stratagems.zones || []) {
      const c = '#' + (z.color >>> 0).toString(16).padStart(6, '0');
      g.lineWidth = 1.2 * a * px; g.strokeStyle = c; g.fillStyle = c;
      g.globalAlpha = z.type === 'strike' ? 0.5 + 0.4 * Math.abs(Math.sin(this.time * 7)) : 0.6;
      g.beginPath(); g.arc(z.pos.x, z.pos.z, z.radius, 0, Math.PI * 2); g.stroke();
      g.globalAlpha = z.type === 'strike' ? 0.12 : 0.22; g.fill();
      g.globalAlpha = 1;
    }
    // thrown beacons
    for (const b of ctx.stratagems.beacons || []) {
      const bp = b.rig.root.position;
      g.strokeStyle = col.signal; g.fillStyle = col.signal; g.lineWidth = a * px;
      g.setLineDash([2 * a * px, 2 * a * px]);
      g.beginPath(); g.arc(bp.x, bp.z, (7 + Math.sin(this.time * 8)) * a * px, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
      g.beginPath(); g.arc(bp.x, bp.z, 2 * a * px, 0, Math.PI * 2); g.fill();
    }
    // robots
    const lim = radius * 1.5;
    g.fillStyle = col.hostile; g.strokeStyle = '#fff';
    for (const e of ctx.enemies.list) {
      if (e.cloak > 0.7) continue;
      const ep = e.position;
      if (Math.abs(ep.x - p.x) > lim || Math.abs(ep.z - p.z) > lim) continue;
      if (e.isBoss) {
        const r = (e.def.kit && e.def.boss ? 9 : 7) * a * px;
        g.beginPath(); g.moveTo(ep.x, ep.z - r); g.lineTo(ep.x + r, ep.z); g.lineTo(ep.x, ep.z + r); g.lineTo(ep.x - r, ep.z); g.closePath();
        g.fill(); g.lineWidth = 0.8 * a * px; g.stroke();
        if (e.def.kit) {
          // scripted boss: pulsing ring (blue while shielded) + its real footprint
          g.save(); g.strokeStyle = e.bk?.shielded ? '#7cc4ff' : col.hostile; g.lineWidth = 1.2 * a * px;
          g.globalAlpha = 0.5 + 0.4 * Math.sin(this.time * 6);
          g.beginPath(); g.arc(ep.x, ep.z, r * 1.6 + Math.max(0, e.radius - r), 0, Math.PI * 2); g.stroke(); g.restore();
        }
      } else if (e.flying) {
        const r = 3 * a * px;
        g.beginPath(); g.moveTo(ep.x, ep.z - r); g.lineTo(ep.x + r, ep.z); g.lineTo(ep.x, ep.z + r); g.lineTo(ep.x - r, ep.z); g.closePath(); g.fill();
      } else {
        g.globalAlpha = e.stunTimer > 0 ? 0.5 : 1;
        g.beginPath(); g.arc(ep.x, ep.z, (e.def.threat >= 8 ? 3.6 : 2.6) * a * px, 0, Math.PI * 2); g.fill();
        g.globalAlpha = 1;
      }
    }
    // boss telegraphs (game/bossFx.js): where the next big hit lands
    const tele = ctx.enemies.bfx?.list;
    if (tele?.length) {
      g.save(); g.strokeStyle = col.hostile; g.fillStyle = col.hostile; g.lineWidth = 1 * a * px;
      for (const t of tele) {
        if (t.done || Math.abs(t.x - p.x) > lim || Math.abs(t.z - p.z) > lim) continue;
        const k = Math.min(1, t.t / Math.max(0.01, t.dur));
        g.globalAlpha = 0.25 + 0.35 * k;
        if (t.shape === 0 || t.shape === 2) { g.beginPath(); g.arc(t.x, t.z, t.a, 0, Math.PI * 2); g.stroke(); if (t.shape === 0) { g.globalAlpha *= 0.5; g.fill(); } }
        else if (t.shape === 1) { g.beginPath(); g.moveTo(t.x, t.z); g.lineTo(t.x + Math.sin(t.a) * t.b, t.z + Math.cos(t.a) * t.b); g.lineWidth = Math.max(1, t.c) * a * px * 0.5; g.stroke(); g.lineWidth = 1 * a * px; }
      }
      g.restore();
    }
    // co-op squad-mates (avatars exist on host and clients alike): blue arrows
    const avatars = ctx.net?.avatars?.map;
    if (avatars) {
      for (const m of avatars.values()) {
        if (!m.hist?.length) continue;
        g.save(); g.translate(m.position.x, m.position.z); g.rotate(-(m.yaw || 0)); g.scale(a * px, a * px);
        g.fillStyle = m.state?.a ? col.friendly : col.hostile; g.strokeStyle = '#0b0e11'; g.lineWidth = 0.8;
        g.beginPath(); g.moveTo(0, -5); g.lineTo(4, 4); g.lineTo(0, 2); g.lineTo(-4, 4); g.closePath(); g.fill(); g.stroke();
        g.restore();
      }
    }
    g.restore();

    // view cone + player arrow (centre, pointing up)
    g.save();
    g.translate(C, C);
    const cone = g.createRadialGradient(0, 0, 0, 0, 0, R * 0.85);
    cone.addColorStop(0, 'rgba(255,255,255,0.22)'); cone.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = cone;
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R * 0.85, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5); g.closePath(); g.fill();
    g.scale(a, a);
    g.fillStyle = ctx.player.alive ? '#ffffff' : col.hostile; g.strokeStyle = '#0b0e11'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, -7); g.lineTo(5.5, 6); g.lineTo(0, 3); g.lineTo(-5.5, 6); g.closePath(); g.fill(); g.stroke();
    g.restore();

    // compass ring: ticks every 10° (30° longer), letters, heading caret, spawn notch
    g.strokeStyle = 'rgba(225,236,245,0.28)'; g.lineWidth = a;
    g.beginPath(); g.arc(C, C, R, 0, Math.PI * 2); g.stroke();
    for (let b = 0; b < 360; b += 10) {
      const t = (b - heading) * Math.PI / 180, big = b % 30 === 0;
      const r1 = R + 2 * a, r2 = R + (big ? 7 : 4) * a;
      g.strokeStyle = big ? 'rgba(225,236,245,0.6)' : 'rgba(225,236,245,0.28)';
      g.beginPath(); g.moveTo(C + r1 * Math.sin(t), C - r1 * Math.cos(t)); g.lineTo(C + r2 * Math.sin(t), C - r2 * Math.cos(t)); g.stroke();
    }
    g.font = `700 ${10 * a}px "JetBrains Mono", ui-monospace, monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const [b, l] of [[0, 'N'], [90, 'E'], [180, 'S'], [270, 'W']]) {
      const t = (b - heading) * Math.PI / 180, r = R + 12 * a;
      g.fillStyle = l === 'N' ? col.signal : 'rgba(225,236,245,0.75)';
      g.fillText(l, C + r * Math.sin(t), C - r * Math.cos(t));
    }
    g.fillStyle = '#fff';
    g.beginPath(); g.moveTo(C - 5 * a, C - R - 9 * a); g.lineTo(C + 5 * a, C - R - 9 * a); g.lineTo(C, C - R - 3 * a); g.closePath(); g.fill();
    const dx = sp.x - p.x, dz = sp.z - p.z;
    if (dx * dx + dz * dz > radius * radius) {
      const t = Math.atan2(dx, -dz) * 180 / Math.PI - heading;
      const tr = t * Math.PI / 180;
      g.fillStyle = col.hostile; g.strokeStyle = '#0b0e11'; g.lineWidth = a;
      g.beginPath(); g.arc(C + R * Math.sin(tr), C - R * Math.cos(tr), 3.2 * a, 0, Math.PI * 2); g.fill(); g.stroke();
    }
  }

  dispose() { this.wrap.remove(); this.foot.remove(); }
}
