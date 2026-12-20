// Visual effects (programmer-art version: simple pooled meshes / lines).
// Contract: ARCHITECTURE.md "game/Effects.js".
import * as THREE from 'three';
import { rand } from '../core/utils.js';

const glowMat = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2), transparent: true, opacity, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });

export class Effects {
  constructor(ctx) {
    this.ctx = ctx;
    this.group = new THREE.Group();
    ctx.scene.add(this.group);
    this.items = [];
    this.shakeT = 0; this.shakeI = 0;
    this.cameraShakeOffset = { x: 0, y: 0, roll: 0 };
    this.sphereGeo = new THREE.SphereGeometry(1, 12, 8);
    this.boxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.lights = [];
    for (let i = 0; i < 6; i++) { const l = new THREE.PointLight(0xffffff, 0, 10, 2); l.userData.t = 0; this.group.add(l); this.lights.push(l); }
    this.numbersEl = document.createElement('div');
    this.numbersEl.className = 'dmg-numbers';
    ctx.uiRoot.appendChild(this.numbersEl);
    this.numbers = [];
  }
  _add(obj, life, tick) { this.group.add(obj); this.items.push({ obj, life, t: 0, tick }); }

  muzzleFlash(pos, dir, { scale = 1, color = 0xffc060 } = {}) {
    const m = new THREE.Mesh(this.sphereGeo, glowMat(color));
    m.position.copy(pos); m.scale.setScalar(0.15 * scale);
    this._add(m, 0.05);
    this.light(pos, color, 3 * scale, 0.05);
  }
  tracer(from, to, { color = 0xffd27a, width = 1 } = {}) {
    const g = new THREE.BufferGeometry().setFromPoints([from.clone(), to.clone()]);
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2), transparent: true, toneMapped: false }));
    this._add(l, 0.06 * width, (it, k) => { l.material.opacity = 1 - k; });
  }
  beam(from, to, { color = 0xff2020, duration = 0.1, width = 1, jagged = false } = {}) {
    const pts = [from.clone()];
    if (jagged) {
      const n = 8;
      for (let i = 1; i < n; i++) pts.push(from.clone().lerp(to, i / n).add(new THREE.Vector3(rand(-0.4, 0.4), rand(-0.4, 0.4), rand(-0.4, 0.4))));
    }
    pts.push(to.clone());
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: new THREE.Color(color).multiplyScalar(3), transparent: true, toneMapped: false }));
    this._add(l, duration, (it, k) => { l.material.opacity = 1 - k * 0.7; });
    return l;
  }
  impact(point, normal, kind = 'spark') {
    const color = kind === 'dirt' ? 0x9a8060 : kind === 'energy' ? 0x60e0ff : 0xffc070;
    this.sparks(point, kind === 'dirt' ? 3 : 5, color);
  }
  sparks(pos, count = 6, color = 0xffc070) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.boxGeo, glowMat(color));
      m.scale.setScalar(0.05); m.position.copy(pos);
      const v = new THREE.Vector3(rand(-1, 1), rand(0, 1.5), rand(-1, 1)).multiplyScalar(rand(2, 6));
      this._add(m, rand(0.2, 0.4), (it, k, dt) => { v.y -= 15 * dt; m.position.addScaledVector(v, dt); m.material.opacity = 1 - k; });
    }
  }
  debris(pos, count = 6, color = 0x555555) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.boxGeo, new THREE.MeshStandardMaterial({ color }));
      m.scale.setScalar(rand(0.1, 0.3)); m.position.copy(pos);
      const v = new THREE.Vector3(rand(-1, 1), rand(1, 2), rand(-1, 1)).multiplyScalar(rand(2, 6));
      this._add(m, 1.5, (it, k, dt) => { v.y -= 18 * dt; m.position.addScaledVector(v, dt); if (m.position.y < 0) { m.position.y = 0; v.multiplyScalar(0.4); v.y *= -0.5; } m.rotation.x += dt * 5; if (k > 0.7) m.scale.multiplyScalar(0.9); });
    }
  }
  smoke(pos, { scale = 1, duration = 1.5 } = {}) {
    const m = new THREE.Mesh(this.sphereGeo, new THREE.MeshBasicMaterial({ color: 0x444444, transparent: true, opacity: 0.4, depthWrite: false }));
    m.position.copy(pos); m.scale.setScalar(0.5 * scale);
    this._add(m, duration, (it, k, dt) => { m.scale.setScalar((0.5 + k * 2) * scale); m.position.y += dt; m.material.opacity = 0.4 * (1 - k); });
  }
  explosion(pos, radius = 4, { color = 0xff8030, shake = true } = {}) {
    const m = new THREE.Mesh(this.sphereGeo, glowMat(color));
    m.position.copy(pos);
    this._add(m, 0.45, (it, k) => { m.scale.setScalar(radius * (0.3 + k * 0.8)); m.material.opacity = 1 - k; });
    this.smoke(pos, { scale: radius * 0.6, duration: 2 });
    this.debris(pos, 5, 0x333333);
    this.light(pos, color, 30, 0.3, radius * 4);
    if (shake) {
      const d = this.ctx.camera.position.distanceTo(pos);
      this.shake(Math.max(0, 1 - d / (radius * 8)) * Math.min(1, radius / 5), 0.4);
    }
    this.ctx.audio?.play(radius > 7 ? 'explosion_big' : radius > 3 ? 'explosion' : 'explosion_small', { position: pos });
  }
  fire(pos, radius = 5, duration = 10) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 24), glowMat(0xff5010, 0.5));
    m.rotation.x = -Math.PI / 2; m.position.copy(pos).setY(0.05);
    this._add(m, duration, (it, k) => { m.material.opacity = 0.4 * (1 - k) + Math.random() * 0.15; });
  }
  casing() {}
  light(pos, color, intensity, duration, distance = 10) {
    const l = this.lights.find((x) => x.userData.t <= 0) || this.lights[0];
    l.position.copy(pos); l.color.set(color); l.intensity = intensity; l.distance = distance; l.userData.t = duration; l.userData.d = duration; l.userData.i = intensity;
  }
  shake(intensity, duration) { this.shakeI = Math.max(this.shakeI, intensity); this.shakeT = Math.max(this.shakeT, duration); }
  damageNumber(pos, amount, { crit = false, headshot = false } = {}) {
    if (!this.ctx.settings.showDamageNumbers) return;
    if (this.numbers.length > 40) return;
    const el = document.createElement('div');
    el.className = 'dmg-num' + (crit || headshot ? ' crit' : '');
    el.textContent = Math.round(amount);
    this.numbersEl.appendChild(el);
    this.numbers.push({ el, pos: pos.clone().add(new THREE.Vector3(rand(-0.3, 0.3), 0.3, rand(-0.3, 0.3))), t: 0 });
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;
      const k = Math.min(1, it.t / it.life);
      it.tick?.(it, k, dt);
      if (it.t >= it.life) {
        this.group.remove(it.obj);
        if (it.obj.geometry !== this.sphereGeo && it.obj.geometry !== this.boxGeo) it.obj.geometry.dispose();
        it.obj.material.dispose();
        this.items.splice(i, 1);
      }
    }
    for (const l of this.lights) { if (l.userData.t > 0) { l.userData.t -= dt; l.intensity = l.userData.i * Math.max(0, l.userData.t / l.userData.d); } else l.intensity = 0; }
    this.shakeT -= dt;
    const s = this.shakeT > 0 ? this.shakeI : 0;
    if (this.shakeT <= 0) this.shakeI = 0;
    this.cameraShakeOffset.x = rand(-1, 1) * s * 0.03;
    this.cameraShakeOffset.y = rand(-1, 1) * s * 0.03;
    this.cameraShakeOffset.roll = rand(-1, 1) * s * 0.02;
    // damage numbers projected to screen
    const cam = this.ctx.camera, v = new THREE.Vector3();
    for (let i = this.numbers.length - 1; i >= 0; i--) {
      const n = this.numbers[i];
      n.t += dt; n.pos.y += dt * 1.2;
      v.copy(n.pos).project(cam);
      if (n.t > 0.8 || v.z > 1) { n.el.remove(); this.numbers.splice(i, 1); continue; }
      n.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * innerWidth}px, ${(-v.y * 0.5 + 0.5) * innerHeight}px)`;
      n.el.style.opacity = 1 - n.t / 0.8;
    }
  }
  dispose() {
    this.ctx.scene.remove(this.group);
    for (const it of this.items) { it.obj.material?.dispose?.(); }
    this.sphereGeo.dispose(); this.boxGeo.dispose();
    this.numbersEl.remove();
  }
}
