// Rotating minimap (top-right). Player-centred, forward = up.
// Shows the lane, gates (coloured by HP), the core, upgrade terminals, the
// robot spawn, robots (bosses larger, flyers as diamonds, cloaked stalkers
// hidden), friendly deployables, thrown beacons and other co-op players.
// [M] toggles between the close-up and a wide view.
import * as THREE from 'three';

const STYLE_ID = 'minimap-style';
const CSS = `
.minimap { position: absolute; right: 20px; top: 16px; width: 200px; height: 200px; border-radius: 50%;
  overflow: hidden; background: rgba(8, 12, 16, 0.72); border: 2px solid rgba(160, 190, 210, 0.35);
  box-shadow: 0 2px 12px rgba(0,0,0,.55), inset 0 0 22px rgba(0,0,0,.6); pointer-events: none; }
.minimap.large { width: 280px; height: 280px; }
.minimap canvas { width: 100%; height: 100%; display: block; }
.minimap-label { position: absolute; right: 20px; top: 222px; width: 200px; text-align: center; font-size: 11px;
  color: #8a9aa6; letter-spacing: .08em; text-transform: uppercase; text-shadow: 0 1px 2px #000; pointer-events: none; }
.minimap.large + .minimap-label { top: 302px; width: 280px; }
/* push the credits/xp block below the minimap */
.hud .hud-tr { top: 246px !important; }
body.minimap-large .hud .hud-tr { top: 326px !important; }
`;

const ZOOMS = [{ radius: 55, large: false }, { radius: 140, large: true }];
const _fwd = new THREE.Vector3();

export class Minimap {
  constructor(ctx, root) {
    this.ctx = ctx;
    if (!document.getElementById(STYLE_ID)) {
      const s = document.createElement('style');
      s.id = STYLE_ID; s.textContent = CSS;
      document.head.appendChild(s);
    }
    this.wrap = document.createElement('div');
    this.wrap.className = 'minimap';
    this.canvas = document.createElement('canvas');
    this.wrap.appendChild(this.canvas);
    this.label = document.createElement('div');
    this.label.className = 'minimap-label';
    root.appendChild(this.wrap);
    root.appendChild(this.label);
    this.g = this.canvas.getContext('2d');
    this.zoom = 0;
    this.time = 0;
    this._buildLane();
    this._applyZoom();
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

  _applyZoom() {
    const z = ZOOMS[this.zoom];
    this.wrap.classList.toggle('large', z.large);
    document.body.classList.toggle('minimap-large', z.large);
    const px = (z.large ? 280 : 200) * Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = this.canvas.height = px;
    this.label.textContent = `[M] ${z.large ? 'close view' : 'wide view'}`;
  }

  update(dt) {
    const ctx = this.ctx;
    this.time += dt;
    if (ctx.input.pressed('KeyM') && !ctx.uiOpen) { this.zoom = (this.zoom + 1) % ZOOMS.length; this._applyZoom(); }
    const hidden = ctx.game.over || (ctx.uiOpen && ctx.game.paused);
    this.wrap.style.display = this.label.style.display = hidden ? 'none' : '';
    if (hidden) return;

    const g = this.g, W = this.canvas.width, R = W / 2;
    const radius = ZOOMS[this.zoom].radius;
    const s = R / radius; // px per metre
    const p = ctx.player.position;
    // camera yaw (works for local player, dead or alive)
    ctx.camera.getWorldDirection(_fwd);
    const yaw = Math.atan2(-_fwd.x, -_fwd.z);

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, W);
    g.save();
    g.beginPath(); g.arc(R, R, R, 0, Math.PI * 2); g.clip();

    // world -> screen: translate to centre, rotate so forward is up, scale, offset by player
    g.translate(R, R);
    g.rotate(yaw);
    g.scale(s, s);
    g.translate(-p.x, -p.z);
    const px = 1 / s; // one screen pixel in metres

    g.fillStyle = 'rgba(120, 140, 150, 0.22)'; g.fill(this.lanePath);
    g.lineWidth = 2 * px; g.strokeStyle = 'rgba(190, 210, 220, 0.55)'; g.stroke(this.edgePath);
    g.setLineDash([4 * px, 6 * px]); g.lineWidth = 1 * px; g.strokeStyle = 'rgba(200, 220, 230, 0.18)'; g.stroke(this.centerPath); g.setLineDash([]);

    // spawn
    const sp = ctx.world.spawn.position;
    g.fillStyle = 'rgba(255, 60, 40, 0.35)';
    g.beginPath(); g.arc(sp.x, sp.z, 9, 0, Math.PI * 2); g.fill();

    // gates + terminals
    const cps = ctx.chokepoints;
    for (const gt of cps.list) {
      const cp = gt.cp;
      const hw = cp.width / 2 + 0.5;
      const k = gt.destroyed ? 0 : gt.hp / gt.maxHp;
      const col = gt.destroyed ? 'rgba(255,70,50,0.9)' : k < 0.35 ? '#ff4a3a' : k < 0.7 ? '#ffb020' : '#4dd17a';
      g.strokeStyle = col;
      g.lineWidth = (gt.index === cps.activeIndex ? 5 : 3.5) * px;
      if (gt.destroyed) g.setLineDash([3 * px, 4 * px]);
      g.beginPath();
      g.moveTo(cp.position.x - cp.right.x * hw, cp.position.z - cp.right.z * hw);
      g.lineTo(cp.position.x + cp.right.x * hw, cp.position.z + cp.right.z * hw);
      g.stroke(); g.setLineDash([]);
      if (gt.index === cps.list.length - 1) { // core
        const c = cp.position;
        g.fillStyle = gt.destroyed ? '#ff4a3a' : '#40c0ff';
        g.beginPath(); g.arc(c.x + cp.forward.x * 8, c.z + cp.forward.z * 8, 4 * px * 2, 0, Math.PI * 2); g.fill();
      }
      if (gt.terminal) {
        const t = gt.terminal.root.position;
        g.fillStyle = '#40ffa0';
        g.fillRect(t.x - 4 * px, t.z - 4 * px, 8 * px, 8 * px);
      }
    }

    // friendly deployables & other players (from the shared target registry)
    for (const t of ctx.targets.list) {
      if (!t.alive) continue;
      if (t.kind === 'turret') { g.fillStyle = '#4dd17a'; g.beginPath(); g.arc(t.position.x, t.position.z, 3.5 * px, 0, Math.PI * 2); g.fill(); }
      else if (t.kind === 'barricade') { g.fillStyle = '#9ad0a0'; g.fillRect(t.position.x - 4 * px, t.position.z - 4 * px, 8 * px, 8 * px); }
    }
    // co-op squad-mates (avatars exist on host and clients alike)
    const avatars = ctx.net?.avatars?.map;
    if (avatars) {
      g.strokeStyle = '#fff'; g.lineWidth = 1 * px;
      for (const a of avatars.values()) {
        if (!a.hist.length) continue;
        g.fillStyle = a.state?.a ? '#4da3ff' : 'rgba(255,90,70,0.8)';
        g.beginPath(); g.arc(a.position.x, a.position.z, 4 * px, 0, Math.PI * 2); g.fill(); g.stroke();
      }
    }
    // thrown beacons
    for (const b of ctx.stratagems.beacons || []) {
      const bp = b.rig.root.position;
      g.strokeStyle = '#' + (b.def.color || 0x4da3ff).toString(16).padStart(6, '0');
      g.lineWidth = 2 * px;
      const pulse = 4 + Math.sin(this.time * 8) * 1.5;
      g.beginPath(); g.arc(bp.x, bp.z, pulse * px, 0, Math.PI * 2); g.stroke();
    }

    // robots
    for (const e of ctx.enemies.list) {
      if (e.cloak > 0.7) continue;
      const ep = e.position;
      if (Math.abs(ep.x - p.x) > radius * 1.5 || Math.abs(ep.z - p.z) > radius * 1.5) continue;
      const r = (e.isBoss ? 7 : e.def.threat >= 8 ? 4.5 : 3) * px;
      g.fillStyle = e.isBoss ? '#ff40c0' : e.stunTimer > 0 ? '#9a7bff' : '#ff3a2a';
      if (e.flying) {
        g.beginPath(); g.moveTo(ep.x, ep.z - r); g.lineTo(ep.x + r, ep.z); g.lineTo(ep.x, ep.z + r); g.lineTo(ep.x - r, ep.z); g.closePath(); g.fill();
      } else { g.beginPath(); g.arc(ep.x, ep.z, r, 0, Math.PI * 2); g.fill(); }
    }
    g.restore();

    // player arrow (always centre, pointing up) + view cone
    g.save();
    g.translate(R, R);
    const a = W / 200;
    g.fillStyle = 'rgba(255,255,255,0.08)';
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, -Math.PI / 2 - 0.6, -Math.PI / 2 + 0.6); g.closePath(); g.fill();
    g.fillStyle = ctx.player.alive ? '#ffffff' : '#ff4a3a';
    g.strokeStyle = '#000'; g.lineWidth = 1.5 * a;
    g.beginPath(); g.moveTo(0, -7 * a); g.lineTo(5 * a, 6 * a); g.lineTo(0, 3 * a); g.lineTo(-5 * a, 6 * a); g.closePath(); g.fill(); g.stroke();
    g.restore();

    // compass "N" marker on the rim (world -Z is north)
    const nx = R + Math.sin(-yaw) * (R - 10 * a) * -1, ny = R - Math.cos(-yaw) * (R - 10 * a);
    g.font = `700 ${11 * a}px system-ui, sans-serif`; g.fillStyle = '#ffb020'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('N', nx, ny);
  }

  dispose() {
    this.wrap.remove(); this.label.remove();
    document.body.classList.remove('minimap-large');
  }
}
