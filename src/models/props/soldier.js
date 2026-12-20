// Co-op squad-mate (PROP_FACTORIES.soldier, used by src/net/Avatars.js). ~1.8 m, faces +Z, origin at the feet.
// Rig: { root, update(dt, s), setWeapon(weaponId), fire(), dispose(), ready }
//   s = {speed, moving, moveYaw?, aimPitch, firing, crouch, dead, time, sprint, tacSprint, slide, air, moveState}
// Returns at once with the procedural trooper (soldierProc.js) visible, then swaps in a realistic Microsoft
// Rocketbox soldier (src/models/player/soldierRig.js: AnimationMixer state machine + aim / arm / finger IK)
// when its GLB + baked clips load. Stays procedural on load failure or with ?models=proc.
// opts.variant: 'a' | 'b' | number (parity) picks the soldier model; default alternates per instance.
import * as THREE from 'three';
import { haloSprite } from './kit.js';
import { procSoldier } from './soldierProc.js';
import { loadSoldier, loadAnims, playerModelsEnabled } from '../player/assets.js';
import { createSoldierRig } from '../player/soldierRig.js';

let counter = 0;
let WEAPONS_MOD = null;
const loadWeapons = () => (WEAPONS_MOD ||= import('../weapons.js').catch((e) => { console.warn('[props] weapons module unavailable for soldier', e); return null; }));

export function soldier(opts = {}) {
  let variant = opts.variant ?? counter++;
  if (typeof variant === 'number') variant = (Math.abs(Math.round(variant)) % 2) ? 'b' : 'a';
  if (variant !== 'a' && variant !== 'b') variant = 'a';
  const root = new THREE.Group();
  root.name = 'soldier';
  const proc = procSoldier();
  root.add(proc.root);
  let active = proc, real = null, weaponId = null, disposed = false, token = 0;

  function applyWeapon(id) {
    if (!real || !id) return;
    const t = ++token;
    loadWeapons().then((m) => {
      if (t !== token || disposed || !m?.createWorldWeaponModel) return;
      try { const g = m.createWorldWeaponModel(id); if (g) real.setGun(g, id); } catch (e) { console.warn('[props] soldier weapon', id, e); }
    });
  }

  const ready = !playerModelsEnabled() ? Promise.resolve(false) : Promise.all([loadSoldier(variant), loadAnims()]).then(([tpl, clips]) => {
    if (disposed || !tpl?.scene || !clips?.length) return false;
    try {
      real = createSoldierRig(tpl.scene, clips, { flash: haloSprite('trooperFlash', 0xffc070, 2.2, 0.35) });
    } catch (e) { console.warn('[props] rocketbox soldier failed, keeping the procedural one', e); real = null; return false; }
    root.remove(proc.root);
    proc.dispose();
    root.add(real.root);
    active = real;
    applyWeapon(weaponId);
    return true;
  });

  return {
    root,
    ready,
    get realistic() { return active === real; },
    setWeapon(id) {
      if (!id || id === weaponId) return;
      weaponId = id;
      if (active === real) applyWeapon(id); else proc.setWeapon(id);
    },
    fire() { active.fire(); },
    update(dt, s) { active.update(dt, s); },
    dispose() { disposed = true; token++; active.dispose(); if (active !== proc) proc.dispose(); },
  };
}
