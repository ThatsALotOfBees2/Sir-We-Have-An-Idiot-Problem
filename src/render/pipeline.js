// Render pipeline (SHARED CONTRACT A). Owns renderer settings, the HDR post
// stack, dynamic resolution and the 'auto' quality refinement.
//
// Frame (post path, medium..ultra):
//   1. main scene -> sceneRT (HalfFloat HDR + DepthTexture)
//      * mid-frame hook (after opaques, before transparents): copy depth to
//        `depthTexture` (soft particles may sample it in the same frame) and,
//        if AO is on, compute GTAO from it and multiply it into the opaque image.
//        Transparent effects are therefore never AO-darkened.
//   2. viewmodel scene -> sceneRT after a depth clear (never clipped, never AO-darkened)
//   3. bloom (max-channel bright pass, mip blur) -> texture sampled by the composite
//   4. composite: white balance, exposure, AgX/ACES tone map, grade (lift/gamma/gain,
//      contrast, toe, saturation), vignette, chromatic aberration, grain, dither
//   5. SMAA (high/ultra) or FXAA (medium) -> canvas
// Low (no post features): scene + viewmodel straight to the canvas (tone mapping
// in the material shaders, canvas MSAA if the context has it).
//
// ctx.render = this pipeline:
//   q, renderer, composer (= this; .passes lists the active stages), depthTexture (or null),
//   near, far, softUniforms {tDepth, cameraNear, cameraFar, resolution, depthTexel},
//   setQuality(name?) (re-resolves from settings, applies live, emits 'quality:changed' {q}),
//   applySettings(), stats(), renderScale, prewarm(), render(), setSize(w, h), dispose()
// Per-map look (set by the world on scene.userData):
//   exposure (number, linear multiplier), toneMapping ('agx'|'aces'|'neutral'),
//   grade {lift, gamma, gain: number|[r,g,b], saturation, contrast, toe, temperature (-1..1),
//          tint (-1..1), vignette, bloomStrength, bloomThreshold (post-exposure, max channel),
//          bloomRadius (0..1), skyBloom (0..1, bloom kept on sky pixels), aoIntensity}
import * as THREE from 'three';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { makeCompositeMaterial, makeAOApplyMaterial, BRIGHT_PASS_FRAG } from './shaders.js';
import { resolveQuality, isDirect, rememberAutoPick, PRESET_NAMES } from './quality.js';

const TONE = { agx: THREE.AgXToneMapping, aces: THREE.ACESFilmicToneMapping, neutral: THREE.NeutralToneMapping };
const DEFAULT_TONE = 'agx';
// default grade: AgX is soft and slightly grey out of the box; give it some bite back
const DEFAULT_GRADE = { lift: 0, gamma: 0.97, gain: 1.03, saturation: 1.16, contrast: 1.12, toe: 0.35, temperature: 0, tint: 0, vignette: 0.32, bloomStrength: 0.55, bloomThreshold: 2.0, bloomRadius: 0.15, skyBloom: 0.12, aoIntensity: 0.9 };

/** Bloom without the final blend: the composite samples `this.output`. */
class Bloom extends UnrealBloomPass {
  constructor(w, h) {
    super(new THREE.Vector2(w, h), 1, 0.35, 1.6);
    const u = this.highPassUniforms;
    u.tDepthScene = { value: null }; u.tDepthVM = { value: null };
    u.skyBloom = { value: 0.12 }; u.maxBright = { value: 8.0 };
    this.materialHighPassFilter.fragmentShader = BRIGHT_PASS_FRAG;
    this.materialHighPassFilter.needsUpdate = true;
    u.smoothWidth.value = 0.35;
  }
  /** Mask the sky out of the bright pass using the scene + viewmodel depth (null = no mask). */
  setDepth(sceneDepth, vmDepth) {
    const u = this.highPassUniforms, m = this.materialHighPassFilter;
    u.tDepthScene.value = sceneDepth; u.tDepthVM.value = vmDepth;
    const want = !!(sceneDepth && vmDepth);
    if (want !== ('USE_SKY_MASK' in m.defines)) { if (want) m.defines.USE_SKY_MASK = ''; else delete m.defines.USE_SKY_MASK; m.needsUpdate = true; }
  }
  get output() { return this.renderTargetsHorizontal[0].texture; }
  renderBloom(renderer, inputTexture) {
    renderer.getClearColor(this._oldClearColor);
    this._oldClearAlpha = renderer.getClearAlpha();
    const oldAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setClearColor(this.clearColor, 0);
    this.highPassUniforms.tDiffuse.value = inputTexture;
    this.highPassUniforms.luminosityThreshold.value = this.threshold;
    this._fsQuad.material = this.materialHighPassFilter;
    renderer.setRenderTarget(this.renderTargetBright);
    this._fsQuad.render(renderer);
    let input = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) {
      const m = this.separableBlurMaterials[i];
      this._fsQuad.material = m;
      m.uniforms.colorTexture.value = input.texture;
      m.uniforms.direction.value = UnrealBloomPass.BlurDirectionX;
      renderer.setRenderTarget(this.renderTargetsHorizontal[i]);
      this._fsQuad.render(renderer);
      m.uniforms.colorTexture.value = this.renderTargetsHorizontal[i].texture;
      m.uniforms.direction.value = UnrealBloomPass.BlurDirectionY;
      renderer.setRenderTarget(this.renderTargetsVertical[i]);
      this._fsQuad.render(renderer);
      input = this.renderTargetsVertical[i];
    }
    this._fsQuad.material = this.compositeMaterial;
    this.compositeMaterial.uniforms.bloomStrength.value = 1;
    this.compositeMaterial.uniforms.bloomRadius.value = this.radius;
    renderer.setRenderTarget(this.renderTargetsHorizontal[0]);
    this._fsQuad.render(renderer);
    renderer.setClearColor(this._oldClearColor, this._oldClearAlpha);
    renderer.autoClear = oldAutoClear;
  }
}

const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();

export class RenderPipeline {
  /**
   * @param {object} o
   * @param {THREE.WebGLRenderer} o.renderer
   * @param {THREE.Scene} o.scene  @param {THREE.PerspectiveCamera} o.camera
   * @param {THREE.Scene} [o.vmScene] @param {THREE.PerspectiveCamera} [o.vmCamera]
   * @param {object} [o.settings]  profile.settings (quality + gfx* overrides)
   * @param {object} [o.events]    EventBus ('quality:changed')
   * @param {object} [o.quality]   pre-resolved quality (else resolved from settings)
   */
  constructor(o) {
    this.renderer = o.renderer;
    this.scene = o.scene; this.camera = o.camera;
    this.vmScene = o.vmScene || null; this.vmCamera = o.vmCamera || null;
    this.settings = o.settings || {};
    this.events = o.events || null;
    this.q = o.quality || resolveQuality(this.settings.quality, this.renderer, this.settings);
    this.composer = this;
    this.passes = [];
    this.debugView = null;      // 'ao' shows the AO buffer (debug)
    this.world = null;
    this.renderScale = 1;       // user scale * dynamic scale
    this.dynScale = 1;
    this._w = 0; this._h = 0;   // canvas CSS size
    this._iw = 1; this._ih = 1; // internal render size (px)
    this._frameMs = 16.7; this._last = 0; this._t0 = performance.now();
    this._dyn = { lastChange: 0, upAt: 0, backoff: 4000, good: 0 };
    this._auto = { start: 0, samples: 0, sum: 0, lastStep: 0 };
    this.softUniforms = {
      tDepth: { value: null }, cameraNear: { value: this.camera.near }, cameraFar: { value: this.camera.far },
      resolution: { value: new THREE.Vector2(1, 1) }, depthTexel: { value: new THREE.Vector2(1, 1) },
    };
    this._infoAutoReset = this.renderer.info.autoReset;
    this.renderer.info.autoReset = false;
    this._frameInfo = { calls: 0, triangles: 0, points: 0, lines: 0 };

    // mid-frame hook (first transparent draw of the main scene)
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
    const mat = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, colorWrite: false });
    this._hookGroup = new THREE.Group();
    this._hookGroup.name = 'renderPipelineHook';
    this._hookGroup.renderOrder = -1e6;
    this._hook = new THREE.Mesh(geo, mat);
    this._hook.frustumCulled = false; this._hook.renderOrder = -1e6; this._hook.castShadow = false; this._hook.receiveShadow = false;
    this._hook.onBeforeRender = (r) => this._midFrame(r);
    this._hookGroup.add(this._hook);
    this.scene.add(this._hookGroup);

    this._aoQuad = new FullScreenQuad(makeAOApplyMaterial());
    this.compositeMat = makeCompositeMaterial();
    this._compQuad = new FullScreenQuad(this.compositeMat);
    this._compKey = '';

    this.applyRendererSettings();
    this._build();
  }

  get depthTexture() { return this.depthRT ? this.depthRT.depthTexture : null; }
  get near() { return this.camera.near; }
  get far() { return this.camera.far; }
  get direct() { return this._direct; }

  /** Renderer-level state that follows the quality (call before building the world). */
  applyRendererSettings() {
    const r = this.renderer, q = this.q;
    THREE.ColorManagement.enabled = true;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = TONE[this.scene.userData.toneMapping] ?? TONE[DEFAULT_TONE];
    const wasShadows = r.shadowMap.enabled;
    r.shadowMap.enabled = !!q.shadows;
    r.shadowMap.type = THREE.PCFShadowMap; // r187: PCF with Vogel-disk filtering; softness via light.shadow.radius
    r.shadowMap.autoUpdate = true;
    // default anisotropy for textures created from now on (loaders may still set their own)
    THREE.Texture.DEFAULT_ANISOTROPY = Math.max(1, Math.min(q.anisotropy || 1, r.capabilities.getMaxAnisotropy?.() || 1));
    if (wasShadows !== r.shadowMap.enabled && this._built) this._refreshMaterials();
    this._applyPixelRatio();
  }

  _applyPixelRatio() {
    const q = this.q;
    const base = Math.min(window.devicePixelRatio || 1, q.pixelRatio || 1);
    this._direct = isDirect(q);
    // direct path: the scale must go into the canvas itself; post path scales the internal targets
    const pr = this._direct ? base * (q.renderScale || 1) * (q.dynRes ? this.dynScale : 1) : base;
    if (Math.abs(this.renderer.getPixelRatio() - pr) > 1e-3) this.renderer.setPixelRatio(pr);
  }

  /** Attach the built world (sun/hemi drive the viewmodel lighting, sun shadows follow quality). */
  attachWorld(world) {
    this.world = world;
    this._syncWorldShadows();
  }

  _syncWorldShadows() {
    const sun = this.world?.sun, q = this.q;
    if (!sun) return;
    if (sun.castShadow !== !!q.shadows) sun.castShadow = !!q.shadows;
    const size = q.shadowSize || 1024;
    if (q.shadows && sun.shadow && sun.shadow.mapSize.x !== size) {
      sun.shadow.mapSize.set(size, size);
      sun.shadow.map?.dispose(); sun.shadow.map = null;
    }
  }

  _refreshMaterials() {
    const seen = new Set();
    const mark = (o) => {
      const m = o.material; if (!m) return;
      for (const mm of Array.isArray(m) ? m : [m]) if (!seen.has(mm)) { seen.add(mm); mm.needsUpdate = true; }
    };
    this.scene.traverse(mark);
    this.vmScene?.traverse(mark);
  }

  // ---------------------------------------------------------------- targets / passes
  _build() {
    this._disposeTargets();
    const q = this.q;
    this._direct = isDirect(q);
    this.passes = [];
    if (this._direct) {
      this.sceneRT = null; this.depthRT = null; this.gtao = null; this.bloom = null; this.smaa = null; this.fxaa = null; this.ldrRT = null;
      this.passes.push('scene+viewmodel (direct)');
      this.softUniforms.tDepth.value = null;
      this._hook.visible = false;
      this._built = true;
      this.setSize(this._w || innerWidth, this._h || innerHeight);
      return;
    }
    const w = 4, h = 4; // real size set in setSize
    const sceneDepth = new THREE.DepthTexture(w, h);
    sceneDepth.type = THREE.UnsignedIntType;
    this.sceneRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthTexture: sceneDepth, stencilBuffer: false });
    this.sceneRT.texture.name = 'pipeline.scene';
    this.passes.push('scene(HDR)');
    // the soft-particle depth copy is cheap (one blit): on whenever there is a post stack
    const copyDepth = new THREE.DepthTexture(w, h);
    copyDepth.type = THREE.UnsignedIntType;
    this.depthRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, depthTexture: copyDepth, stencilBuffer: false });
    this.depthRT.texture.generateMipmaps = false;
    this.softUniforms.tDepth.value = copyDepth;
    this.passes.push('depthCopy');
    if (q.ao) {
      this.gtao = new GTAOPass(this.scene, this.camera, w, h, { depthTexture: copyDepth }, {
        radius: 0.9, distanceExponent: 1.6, thickness: 1.4, distanceFallOff: 1.0, scale: 1.0, samples: q.aoFull ? 16 : 12,
      }, { lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: q.aoFull ? 6 : 5, rings: 2, samples: q.aoFull ? 16 : 12 });
      this.gtao.output = GTAOPass.OUTPUT.Off;
      this._aoQuad.material.uniforms.tAO.value = this.gtao.gtaoMap;
      this.passes.push(q.aoFull ? 'GTAO(full)' : 'GTAO(half)');
    }
    this.passes.push('viewmodel');
    if (q.bloom) { this.bloom = new Bloom(w, h); this.passes.push('bloom'); }
    this.passes.push('composite');
    if (q.aa === 'smaa' || q.aa === 'fxaa') {
      this.ldrRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, depthBuffer: false, stencilBuffer: false });
      this.ldrRT.texture.generateMipmaps = false;
      if (q.aa === 'smaa') { this.smaa = new SMAAPass(); this.smaa.renderToScreen = true; this.passes.push('SMAA'); }
      else { this.fxaa = new FXAAPass(); this.fxaa.renderToScreen = true; this.passes.push('FXAA'); }
    }
    this._hook.visible = true;
    this._compKey = '';
    this._built = true;
    this.setSize(this._w || innerWidth, this._h || innerHeight);
  }

  _disposeTargets() {
    for (const k of ['sceneRT', 'depthRT', 'ldrRT']) { this[k]?.depthTexture?.dispose(); this[k]?.dispose(); this[k] = null; }
    for (const k of ['gtao', 'bloom', 'smaa', 'fxaa']) { this[k]?.dispose?.(); this[k] = null; }
  }

  /** Canvas CSS size. Internal targets = drawing-buffer size * render scale. */
  setSize(w, h) {
    this._w = w; this._h = h;
    const r = this.renderer;
    this._applyPixelRatio();
    r.setSize(w, h);
    if (this._direct) { this._iw = Math.round(w * r.getPixelRatio()); this._ih = Math.round(h * r.getPixelRatio()); this.renderScale = (this.q.renderScale || 1) * (this.q.dynRes ? this.dynScale : 1); return; }
    const pr = r.getPixelRatio();
    this.renderScale = (this.q.renderScale || 1) * (this.q.dynRes ? this.dynScale : 1);
    const iw = Math.max(16, Math.round(w * pr * this.renderScale)), ih = Math.max(16, Math.round(h * pr * this.renderScale));
    this._iw = iw; this._ih = ih;
    this.sceneRT.setSize(iw, ih);
    this.depthRT.setSize(iw, ih);
    r.initRenderTarget(this.depthRT);
    this.softUniforms.resolution.value.set(iw, ih);
    this.softUniforms.depthTexel.value.set(1 / iw, 1 / ih);
    if (this.gtao) {
      const aw = this.q.aoFull ? iw : Math.max(8, Math.round(iw / 2)), ah = this.q.aoFull ? ih : Math.max(8, Math.round(ih / 2));
      this.gtao.setSize(aw, ah);
    }
    this.bloom?.setSize(iw, ih);
    this.ldrRT?.setSize(iw, ih);
    this.smaa?.setSize(iw, ih);
    this.fxaa?.setSize(iw, ih);
    this.compositeMat.uniforms.resolution.value.set(iw, ih);
  }

  // ---------------------------------------------------------------- quality changes
  /**
   * Re-resolve quality (name or the current settings.quality) + overrides and apply
   * live: pixel ratio, render scale, AA, AO, bloom, grading, camera effects, shadows
   * (materials are flagged for recompile when shadows toggle). Emits 'quality:changed' {q}.
   * The q object keeps its identity (ctx.quality === ctx.render.q).
   */
  setQuality(name = null) {
    if (name) this.settings.quality = name;
    const nq = resolveQuality(this.settings.quality, this.renderer, this.settings);
    const old = { ...this.q };
    for (const k of Object.keys(this.q)) if (!(k in nq)) delete this.q[k];
    Object.assign(this.q, nq);
    if (!this.q.dynRes) this.dynScale = 1;
    // only rebuild targets/passes when the stack itself changes; scale/brightness/fx are live
    const structural = !this._built || isDirect(old) !== isDirect(this.q) || ['ao', 'aoFull', 'bloom', 'aa'].some((k) => old[k] !== this.q[k]);
    this.applyRendererSettings();
    if (structural) this._build(); else { this._compKey = ''; this.setSize(this._w, this._h); }
    this._syncWorldShadows();
    try { this.world?.setQuality?.(this.q); } catch (e) { console.warn('[render] world.setQuality failed', e); }
    this.events?.emit('quality:changed', { q: this.q });
    return this.q;
  }
  applySettings() { return this.setQuality(null); }

  // ---------------------------------------------------------------- per-frame
  _grade() {
    const g = this.scene.userData.grade;
    if (!g) return DEFAULT_GRADE;
    // merged once per grade object (no per-frame allocation); replace userData.grade to change it
    if (g !== this._gradeSrc) { this._gradeSrc = g; this._gradeMerged = { ...DEFAULT_GRADE, ...g }; }
    return this._gradeMerged;
  }

  _setVec(u, v) { if (Array.isArray(v)) u.set(v[0], v[1], v[2]); else u.set(v, v, v); }

  _updateComposite(g, exposure, now) {
    const q = this.q, m = this.compositeMat, u = m.uniforms;
    const tm = this.scene.userData.toneMapping in TONE ? this.scene.userData.toneMapping : DEFAULT_TONE;
    // (bitmask key: no per-frame string building)
    const key = (tm === 'aces' ? 1 : tm === 'neutral' ? 2 : 0) | (q.grade ? 4 : 0) | (q.vignette ? 8 : 0) | (q.chromaticAberration ? 16 : 0) | (q.filmGrain ? 32 : 0) | (this.bloom ? 64 : 0);
    if (key !== this._compKey) {
      this._compKey = key;
      const d = {};
      d[tm === 'aces' ? 'ACES_FILMIC_TONE_MAPPING' : tm === 'neutral' ? 'NEUTRAL_TONE_MAPPING' : 'AGX_TONE_MAPPING'] = '';
      if (q.grade) d.USE_GRADE = '';
      if (q.vignette) d.USE_VIGNETTE = '';
      if (q.chromaticAberration) d.USE_CHROMA = '';
      if (q.filmGrain) d.USE_GRAIN = '';
      if (this.bloom) d.USE_BLOOM = '';
      m.defines = d; m.needsUpdate = true;
    }
    u.toneMappingExposure.value = exposure;
    u.time.value = (now - this._t0) / 1000;
    // white balance from temperature/tint (small, perceptual-ish)
    const t = g.temperature || 0, ti = g.tint || 0;
    u.whiteBalance.value.set(1 + 0.10 * t - 0.03 * ti, 1 + 0.06 * ti, 1 - 0.12 * t - 0.03 * ti);
    this._setVec(u.lift.value, g.lift ?? 0);
    this._setVec(u.gammaV.value, g.gamma ?? 1);
    this._setVec(u.gain.value, g.gain ?? 1);
    u.saturation.value = g.saturation ?? 1;
    u.contrast.value = g.contrast ?? 1;
    u.toe.value = g.toe ?? 0;
    u.vignette.value = g.vignette ?? 0.3;
    u.chroma.value = 1.6;
    u.grain.value = 0.045;
    u.bloomStrength.value = g.bloomStrength ?? 0.55;
  }

  /** Viewmodel lighting follows the map: environment map, sun colour/direction, sky fill. */
  _syncViewmodelLighting() {
    const vm = this.vmScene; if (!vm) return;
    const sc = this.scene;
    if (vm.environment !== sc.environment) vm.environment = sc.environment;
    vm.environmentIntensity = (sc.environmentIntensity ?? 1);
    const L = vm.userData.lights; if (!L) return;
    const sun = this.world?.sun;
    if (sun) {
      // sun direction in camera space (the viewmodel camera sits at the origin of vmScene)
      _v.copy(sun.position);
      if (sun.target) _v.sub(sun.target.position);
      _v.normalize();
      this.camera.getWorldQuaternion(_q).invert();
      _v.applyQuaternion(_q);
      L.key.position.copy(_v);
      L.key.color.copy(sun.color);
      L.key.intensity = sun.intensity * 0.85;
    }
    const hemi = this.world?.hemi;
    if (hemi && L.hemi) { L.hemi.color.copy(hemi.color); L.hemi.groundColor.copy(hemi.groundColor); L.hemi.intensity = hemi.intensity * (sc.environment ? 0.6 : 1.1); }
    if (L.rim && sc.environment) L.rim.intensity = 0.35;
  }

  /** Draws one frame (called by Game.render()). */
  render() {
    const r = this.renderer, q = this.q;
    const now = performance.now();
    if (this._last) this._frameTiming(now - this._last, now);
    this._last = now;
    r.info.reset();

    const ud = this.scene.userData;
    const g = this._grade();
    const exposure = (ud.exposure ?? 1) * Math.pow(2, q.brightness || 0);
    r.toneMapping = TONE[ud.toneMapping] ?? TONE[DEFAULT_TONE];
    r.toneMappingExposure = exposure;
    this._syncViewmodelLighting();
    this.softUniforms.cameraNear.value = this.camera.near;
    this.softUniforms.cameraFar.value = this.camera.far;

    if (this._direct) {
      r.setRenderTarget(null);
      r.autoClear = true;
      r.render(this.scene, this.camera);
      if (this.vmScene) { r.autoClear = false; r.clearDepth(); r.render(this.vmScene, this.vmCamera); r.autoClear = true; }
      this._snapInfo();
      return;
    }

    // 1. main scene (mid-frame hook: depth copy + AO)
    this._aoIntensity = g.aoIntensity ?? 0.9;
    r.setRenderTarget(this.sceneRT);
    r.autoClear = true;
    this._midDone = false;
    r.render(this.scene, this.camera);
    if (!this._midDone) this._midFrame(r); // no transparent pass happened (hook culled?)
    // 2. viewmodel
    if (this.vmScene) {
      r.setRenderTarget(this.sceneRT);
      r.autoClear = false; r.clearDepth();
      r.render(this.vmScene, this.vmCamera);
      r.autoClear = true;
    }
    // 3. bloom
    if (this.bloom) {
      this.bloom.threshold = (g.bloomThreshold ?? 2.0) / Math.max(0.05, exposure);
      this.bloom.radius = g.bloomRadius ?? 0.15;
      this.bloom.setDepth(this.depthRT.depthTexture, this.vmScene ? this.sceneRT.depthTexture : null);
      this.bloom.highPassUniforms.skyBloom.value = g.skyBloom ?? 0.12;
      this.bloom.renderBloom(r, this.sceneRT.texture);
      this.compositeMat.uniforms.tBloom.value = this.bloom.output;
    }
    // 4. composite
    this._updateComposite(g, exposure, now);
    this.compositeMat.uniforms.tDiffuse.value = this.debugView === 'ao' && this.gtao ? this.gtao.gtaoMap : this.sceneRT.texture;
    r.setRenderTarget(this.ldrRT || null);
    r.autoClear = false;
    this._compQuad.render(r);
    // 5. AA to the canvas
    if (this.smaa) this.smaa.render(r, null, this.ldrRT);
    else if (this.fxaa) this.fxaa.render(r, null, this.ldrRT);
    r.autoClear = true;
    r.setRenderTarget(null);
    this._snapInfo();
  }

  _snapInfo() {
    const i = this.renderer.info.render, f = this._frameInfo;
    f.calls = i.calls; f.triangles = i.triangles; f.points = i.points; f.lines = i.lines;
  }

  /** Mid-frame (inside the main scene render, before transparents). */
  _midFrame(r) {
    if (this._inMid || this._midDone) return;
    const cur = r.getRenderTarget();
    if (!this.sceneRT || cur !== this.sceneRT) return; // someone else rendering the scene (minimap, probes...)
    this._inMid = true;
    this._midDone = true;
    try {
      r.copyTextureToTexture(this.sceneRT.depthTexture, this.depthRT.depthTexture);
      if (this.gtao) {
        const ac = r.autoClear;
        this.gtao.render(r, null, null);
        r.setRenderTarget(this.sceneRT);
        r.autoClear = false;
        const au = this._aoQuad.material.uniforms;
        au.intensity.value = this._aoIntensity;
        au.tDepth.value = this.depthRT.depthTexture;
        au.cameraNear.value = this.camera.near; au.cameraFar.value = this.camera.far;
        this._aoQuad.render(r);
        r.autoClear = ac;
      }
    } catch (e) {
      if (!this._midWarned) { this._midWarned = true; console.warn('[render] mid-frame pass failed', e); }
    }
    r.setRenderTarget(cur);
    this._inMid = false;
  }

  // ---------------------------------------------------------------- dynamic resolution + auto
  _frameTiming(ms, now) {
    if (ms > 120 || document.hidden) return; // hitch / background tab: ignore
    this._frameMs += (ms - this._frameMs) * 0.08;
    const q = this.q;
    if (q.dynRes) this._dynRes(now);
    if (q.requested === 'auto') this._autoRefine(ms, now);
  }

  _dynRes(now) {
    const d = this._dyn, ft = this._frameMs;
    if (now - d.lastChange < 1500) return;
    const min = 0.6;
    let s = this.dynScale;
    if (ft > 18.6 && s > min) {
      s = Math.max(min, s - (ft > 26 ? 0.1 : 0.05));
      d.upAt = now + d.backoff;
      d.good = 0;
    } else if (ft < 17.4 && s < 1) {
      if (!d.good) d.good = now;
      if (now > d.upAt && now - d.good > 4000) {
        s = Math.min(1, s + 0.05);
        d.backoff = Math.min(60000, d.backoff * 1.6); // probing up again gets rarer: no thrashing
        d.good = 0;
      }
    } else d.good = 0;
    if (s !== this.dynScale) {
      this.dynScale = Math.round(s * 100) / 100;
      d.lastChange = now;
      this.setSize(this._w, this._h);
    }
  }

  _autoRefine(ms, now) {
    const a = this._auto;
    if (!a.start) a.start = now;
    if (now - a.start < 5000 || now - a.lastStep < 9000) return; // let loading hitches settle
    a.samples++; a.sum += ms;
    if (a.samples < 360) return;
    const avg = a.sum / a.samples;
    a.samples = 0; a.sum = 0;
    const idx = PRESET_NAMES.indexOf(this.q.name);
    const floor = !this.q.dynRes || this.dynScale <= 0.61;
    if (avg > 24 && floor && idx > 0) {
      const down = PRESET_NAMES[idx - 1];
      console.info(`[render] auto quality: ${this.q.name} averaged ${avg.toFixed(1)} ms/frame -> ${down}`);
      rememberAutoPick(this.settings, down, true);
      a.lastStep = now;
      this.dynScale = 1;
      this.setQuality('auto');
    } else if (avg < 20) {
      const saved = this.settings.autoQuality;
      if (saved && !saved.measured) rememberAutoPick(this.settings, this.q.name, true);
    }
  }

  // ---------------------------------------------------------------- warm-up
  /**
   * Compile every material in the scene + viewmodel (and optional extra objects,
   * e.g. one robot of each type) behind the loading screen, so the first sight of a
   * robot or effect doesn't hitch on shader compilation.
   * @param {THREE.Object3D[]} [extra] objects added to the scene only for the compile
   */
  async prewarm(extra = []) {
    const r = this.renderer;
    const t0 = performance.now();
    const holder = new THREE.Group();
    holder.name = 'prewarm';
    for (const o of extra) holder.add(o);
    this.scene.add(holder);
    // Programs are keyed on the output target: compile with the same render target / tone
    // mapping the real frames use (HDR sceneRT + no tone mapping on the post path, the canvas
    // + the map's tone mapping on 'low'), or every material compiles a second time on first sight.
    const ud = this.scene.userData;
    r.toneMapping = TONE[ud.toneMapping] ?? TONE[DEFAULT_TONE];
    // parts that start hidden (death debris, muzzle flashes, beams...) must compile too
    const hidden = [];
    holder.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    try {
      const target = this._direct ? null : this.sceneRT;
      const prev = r.getRenderTarget();
      r.setRenderTarget(target);
      if (r.compileAsync) {
        await r.compileAsync(this.scene, this.camera);
        r.setRenderTarget(target);
        if (this.vmScene) await r.compileAsync(this.vmScene, this.vmCamera);
      } else {
        r.compile(this.scene, this.camera);
        if (this.vmScene) r.compile(this.vmScene, this.vmCamera);
      }
      r.setRenderTarget(prev);
      // compile the post materials too by drawing one frame (also allocates targets and, with the
      // extra objects placed in view by the caller, their shadow-depth variants)
      this.render();
      // models that patch materials on their first onBeforeRender (lazy envMap etc.) compile those variants now
      this.render();
    } catch (e) {
      console.warn('[render] prewarm failed', e);
    }
    for (const o of hidden) o.visible = false;
    this.scene.remove(holder);
    this.prewarmMs = Math.round(performance.now() - t0);
  }

  stats() {
    const i = this.renderer.info;
    return {
      preset: this.q.name, requested: this.q.requested, direct: this._direct, passes: [...this.passes],
      calls: this._frameInfo.calls, triangles: this._frameInfo.triangles, points: this._frameInfo.points, lines: this._frameInfo.lines,
      programs: i.programs?.length ?? 0, geometries: i.memory.geometries, textures: i.memory.textures,
      internal: [this._iw, this._ih], renderScale: this.renderScale, dynScale: this.dynScale,
      frameMs: Math.round(this._frameMs * 10) / 10, pixelRatio: this.renderer.getPixelRatio(),
      shadowMap: this.renderer.shadowMap.enabled ? (this.q.shadowSize || 0) : 0,
      prewarmMs: this.prewarmMs ?? null,
    };
  }

  dispose() {
    this._disposeTargets();
    this.scene.remove(this._hookGroup);
    this._hook.geometry.dispose(); this._hook.material.dispose();
    this._aoQuad.material.dispose(); this._aoQuad.dispose();
    this.compositeMat.dispose(); this._compQuad.dispose();
    this.renderer.info.autoReset = this._infoAutoReset;
    this.renderer.setRenderTarget(null);
  }
}
