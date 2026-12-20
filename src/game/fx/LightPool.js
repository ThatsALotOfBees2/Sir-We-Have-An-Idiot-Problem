// Fixed pool of point lights for flashes (count never changes -> no shader
// recompiles). Requests steal the light with the least remaining energy and
// are refused when every light is busy with something brighter. An `owner`
// key lets a persistent emitter (fire area, beam) keep re-using one light.
import * as THREE from 'three';

export class LightPool {
  constructor(group, count = 6) {
    this.lights = [];
    for (let i = 0; i < count; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 10, 2);
      l.castShadow = false;
      l.userData = { t: 0, d: 1, i: 0, owner: null, flick: 0 };
      group.add(l);
      this.lights.push(l);
    }
  }
  _energy(l) { const u = l.userData; return u.t > 0 ? u.i * (u.t / u.d) : 0; }
  /** flicker: 0..1 random modulation amount */
  request(pos, color, intensity, duration, distance = 10, owner = null, flicker = 0) {
    let pick = null;
    if (owner) for (const l of this.lights) if (l.userData.owner === owner && l.userData.t > 0) { pick = l; break; }
    if (!pick) {
      let bestE = Infinity;
      for (const l of this.lights) { const e = this._energy(l); if (e < bestE) { bestE = e; pick = l; } }
      if (bestE > intensity * 1.2) return null;
    }
    const u = pick.userData;
    pick.position.copy(pos);
    pick.color.set(color);
    pick.distance = distance;
    u.t = duration; u.d = duration; u.i = intensity; u.owner = owner; u.flick = flicker;
    pick.intensity = intensity;
    return pick;
  }
  update(dt) {
    for (const l of this.lights) {
      const u = l.userData;
      if (u.t > 0) {
        u.t -= dt;
        const k = Math.max(0, u.t / u.d);
        let i = u.i * k * (2 - k);    // ease-out fade
        if (u.flick) i *= 1 - u.flick * Math.random();
        l.intensity = i;
        if (u.t <= 0) { l.intensity = 0; u.owner = null; }
      } else if (l.intensity !== 0) l.intensity = 0;
    }
  }
  clear() { for (const l of this.lights) { l.userData.t = 0; l.intensity = 0; l.userData.owner = null; } }
  dispose() { for (const l of this.lights) { l.parent?.remove(l); l.dispose?.(); } }
}
