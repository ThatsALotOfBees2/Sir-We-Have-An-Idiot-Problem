// Robot ability overlays drawn by EnemyManager on host AND co-op clients from the robots' replicated
// state (no extra network traffic): energy domes (def.bubble), aura / jammer rings (def.aura, def.jam),
// buffed-ally markers, acid pools (zones), the shared hologram material, and EMP'd-turret arcs.
// Everything is pooled / instanced: a handful of draw calls however many robots are alive.
import * as THREE from 'three';

const MAX_RINGS = 48, MAX_MARKS = 128, MAX_POOLS = 40;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color();
const FLAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

const DOME_VS = /* glsl */`
varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal); vV = -mv.xyz; vP = position;
  gl_Position = projectionMatrix * mv;
}`;
const DOME_FS = /* glsl */`
uniform vec3 uColor; uniform float uHp; uniform float uHit; uniform float uTime;
varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main() {
  float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
  // hex-ish scan bands + a slow rising sweep
  float a = atan(vP.z, vP.x) * 6.0;
  float cell = abs(fract(vP.y * 9.0 + sin(a) * 0.15) - 0.5);
  float bands = smoothstep(0.42, 0.5, cell) * 0.35;
  float sweep = smoothstep(0.04, 0.0, abs(fract(uTime * 0.35) - vP.y)) * 0.5;
  float alpha = (0.05 + f * 0.6 + bands * (0.3 + f) + sweep) * (0.25 + 0.75 * uHp) + uHit * (0.25 + f * 0.6);
  gl_FragColor = vec4(uColor * (1.0 + uHit * 1.5), alpha * 0.85);
}`;

export class EnemyFx {
  constructor(ctx, group) {
    this.ctx = ctx;
    this.group = new THREE.Group();
    this.group.name = 'enemyFx';
    group.add(this.group);
    this.time = 0;
    // domes
    this.domeGeo = new THREE.SphereGeometry(1, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2);
    this.domeMat = new THREE.ShaderMaterial({
      vertexShader: DOME_VS, fragmentShader: DOME_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, toneMapped: false,
      uniforms: { uColor: { value: new THREE.Color(0x40c8ff) }, uHp: { value: 1 }, uHit: { value: 0 }, uTime: { value: 0 } },
    });
    this.domes = new Map(); // enemy -> mesh
    // rings (aura / jam) + buff markers: instanced flat rings with per-instance colour
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    this.rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.965, 1, 72, 1), ringMat, MAX_RINGS);
    this.rings.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_RINGS * 3), 3);
    this.rings.frustumCulled = false; this.rings.count = 0; this.rings.renderOrder = 2;
    const markMat = ringMat.clone(); markMat.opacity = 0.8;
    this.marks = new THREE.InstancedMesh(new THREE.RingGeometry(0.72, 1, 20, 1), markMat, MAX_MARKS);
    this.marks.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_MARKS * 3), 3);
    this.marks.frustumCulled = false; this.marks.count = 0; this.marks.renderOrder = 2;
    // acid pools
    const poolMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x60ff30).multiplyScalar(1.4), transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.pools = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 28), poolMat, MAX_POOLS);
    this.pools.frustumCulled = false; this.pools.count = 0;
    this.group.add(this.rings, this.marks, this.pools);
    // holograms: one shared material for every decoy mesh
    this.holoMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x50d8ff).multiplyScalar(1.6), transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    this.holoMat.userData.shared = true;
    this.arcT = 0;
  }

  /** Swap a decoy's meshes to the hologram material (rig keeps its own materials for disposal). */
  makeHolo(rig) {
    rig.root.traverse((o) => { if (o.isMesh || o.isPoints) { o.material = this.holoMat; o.castShadow = false; o.receiveShadow = false; } });
  }

  update(dt, list, zones) {
    this.time += dt;
    const t = this.time;
    this.holoMat.opacity = 0.26 + 0.12 * Math.sin(t * 23) * Math.sin(t * 7.3) + (Math.sin(t * 61) > 0.93 ? -0.2 : 0);
    // ---- domes
    for (const [e, mesh] of this.domes) if (!e.alive || !(e.bubbleHp > 0)) { this.group.remove(mesh); mesh.material.dispose(); this.domes.delete(e); }
    let nr = 0, nm = 0;
    for (const e of list) {
      const def = e.def;
      if (def.bubble && e.bubbleHp > 0 && !e.holo) {
        let mesh = this.domes.get(e);
        if (!mesh) {
          mesh = new THREE.Mesh(this.domeGeo, this.domeMat.clone());
          mesh.renderOrder = 3; mesh.frustumCulled = true;
          this.group.add(mesh); this.domes.set(e, mesh);
          this.ctx.audio?.play('dome_up', { position: e.position, volume: 0.7 });
        }
        const u = mesh.material.uniforms;
        u.uTime.value = t + e.id * 0.37;
        u.uHp.value = Math.min(1, e.bubbleHp / Math.max(1, e.bubbleMax));
        u.uHit.value = Math.max(0, (e.domeHit || 0));
        e.domeHit = Math.max(0, (e.domeHit || 0) - dt * 4);
        mesh.position.set(e.position.x, Math.max(0, e.position.y) - 0.2, e.position.z);
        const r = def.bubble.radius * (1 + Math.sin(t * 2 + e.id) * 0.008);
        mesh.scale.set(r, r * 0.92, r);
      }
      // aura / jam rings
      const ring = def.jam || def.aura;
      if (ring && !e.holo && nr < MAX_RINGS && e.mode !== 'burrowed') {
        const pulse = 1 + Math.sin(t * 3 + e.id) * 0.015;
        _p.set(e.position.x, 0.06, e.position.z);
        const R = ring.radius * pulse;
        _m.compose(_p, FLAT, _s.set(R, R, 1));
        this.rings.setMatrixAt(nr, _m);
        this.rings.setColorAt(nr, _c.set(ring.color ?? 0xffa020).multiplyScalar(1.3 + Math.sin(t * 5 + e.id) * 0.3));
        nr++;
      }
      // buffed allies: a small glowing ring at their feet in the buff colour
      if (e.buffColor && nm < MAX_MARKS && !e.holo) {
        const R = Math.max(0.5, e.radius * 1.1);
        _p.set(e.position.x, (e.flying ? e.position.y - 0.4 : 0) + 0.08, e.position.z);
        _m.compose(_p, FLAT, _s.set(R, R, 1));
        this.marks.setMatrixAt(nm, _m);
        this.marks.setColorAt(nm, _c.set(e.buffColor).multiplyScalar(1.5));
        nm++;
      }
    }
    this.rings.count = nr; this.marks.count = nm;
    if (nr) { this.rings.instanceMatrix.needsUpdate = true; this.rings.instanceColor.needsUpdate = true; }
    if (nm) { this.marks.instanceMatrix.needsUpdate = true; this.marks.instanceColor.needsUpdate = true; }
    // ---- acid pools
    let np = 0;
    for (const z of zones) {
      if (z.kind !== 'acid' || np >= MAX_POOLS) continue;
      const k = Math.min(1, z.t / 0.8, z.life ? (z.life - z.t) / 1.0 + 0.2 : 1);
      const R = z.radius * (0.6 + 0.4 * Math.min(1, z.t * 3)) * (1 + Math.sin(t * 4 + z.id) * 0.03);
      _p.set(z.pos.x, z.pos.y + 0.05, z.pos.z);
      _m.compose(_p, FLAT, _s.set(R * Math.max(0.2, k), R * Math.max(0.2, k), 1));
      this.pools.setMatrixAt(np++, _m);
    }
    this.pools.count = np;
    if (np) this.pools.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const mesh of this.domes.values()) mesh.material.dispose();
    this.domes.clear();
    this.domeGeo.dispose(); this.domeMat.dispose();
    for (const im of [this.rings, this.marks, this.pools]) { im.geometry.dispose(); im.material.dispose(); im.dispose(); }
    this.holoMat.dispose();
    this.group.parent?.remove(this.group);
  }
}
