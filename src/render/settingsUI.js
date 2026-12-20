// Settings > Graphics panel (owner: RENDER). DOM only; styled by the
// "Graphics settings (RENDER)" block in src/ui/ui.css.
//
//   mountGraphicsSettings(container, { settings, render?, onChange? }) -> { refresh(), dispose() }
// `settings` = profile.settings. Pass `render` (ctx.render) in-game to apply changes live
// (it emits 'quality:changed'); in the main menu changes apply on the next deploy.
import { saveProfile } from '../core/save.js';
import { resolveQuality, QUALITY_CHOICES } from './quality.js';

const LABEL = { auto: 'Auto', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };
const OPT = {
  gfxShadows: [['preset', 'Preset'], ['off', 'Off'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']],
  gfxAO: [['preset', 'Preset'], ['on', 'On'], ['off', 'Off']],
  gfxAA: [['preset', 'Preset'], ['none', 'Off'], ['fxaa', 'FXAA (fast)'], ['smaa', 'SMAA (sharp)']],
  gfxBloom: [['preset', 'Preset'], ['on', 'On'], ['off', 'Off']],
  gfxDynRes: [['preset', 'Preset'], ['on', 'On'], ['off', 'Off']],
};
const HELP = {
  quality: 'Auto picks a preset for your GPU and steps down if the frame rate can\'t keep up.',
  gfxScale: 'Renders the 3D view at a lower resolution and upscales it. Big performance win on weak GPUs.',
  gfxDynRes: 'Lowers the render resolution (down to 60%) during heavy fights to hold 60 FPS.',
  gfxShadows: 'Sun shadow resolution and reach.',
  gfxAO: 'Screen-space ambient occlusion: contact shadows in corners and under objects.',
  gfxAA: 'Edge smoothing. SMAA is sharper, FXAA is cheaper.',
  gfxBloom: 'Glow around lights, muzzle flashes and robot optics.',
  gfxBrightness: 'Exposure offset.',
};

const pct = (v) => `${Math.round(v * 100)}%`;
const ev = (v) => `${v > 0 ? '+' : ''}${(+v).toFixed(1)} EV`;

function summary(q) {
  const parts = [];
  parts.push(`${q.pixelRatio}× px${q.renderScale < 1 ? ` @ ${pct(q.renderScale)}` : ''}${q.dynRes ? ' (dynamic)' : ''}`);
  parts.push(q.shadows ? `shadows ${q.shadowSize} / ${q.shadowDistance} m` : 'no shadows');
  if (q.ao) parts.push(q.aoFull ? 'AO (full res)' : 'AO');
  if (q.bloom) parts.push('bloom');
  parts.push(q.aa === 'none' ? 'no AA' : q.aa.toUpperCase());
  if (q.grade) parts.push('filmic grade');
  return parts.join(' · ');
}

export function mountGraphicsSettings(container, { settings, render = null, onChange = null } = {}) {
  const s = settings;
  const root = document.createElement('div');
  root.className = 'gfx-settings';
  const sel = (k) => `<select data-gk="${k}">${OPT[k].map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>`;
  const row = (k, label, control, extra = '') => `<div class="gfx-row" title="${HELP[k] || ''}"><span class="gfx-label">${label}</span><span class="gfx-ctl">${control}</span><span class="gfx-val">${extra}</span></div>`;
  root.innerHTML = `
    <div class="gfx-presets" role="radiogroup" aria-label="Graphics quality" title="${HELP.quality}">
      ${QUALITY_CHOICES.map((n) => `<button type="button" class="gfx-preset" data-preset="${n}"><b>${LABEL[n]}</b><small></small></button>`).join('')}
    </div>
    <div class="gfx-summary"></div>
    <div class="gfx-grid">
      ${row('gfxScale', 'Resolution scale', '<input type="range" min="0.5" max="1" step="0.05" data-gr="gfxScale">', '')}
      ${row('gfxDynRes', 'Dynamic resolution', sel('gfxDynRes'))}
      ${row('gfxShadows', 'Shadows', sel('gfxShadows'))}
      ${row('gfxAO', 'Ambient occlusion', sel('gfxAO'))}
      ${row('gfxAA', 'Anti-aliasing', sel('gfxAA'))}
      ${row('gfxBloom', 'Bloom', sel('gfxBloom'))}
      ${row('gfxBrightness', 'Brightness', '<input type="range" min="-1" max="1" step="0.1" data-gr="gfxBrightness">', '')}
    </div>
    <div class="gfx-sub">Camera effects</div>
    <div class="gfx-toggles">
      <label><input type="checkbox" data-gc="fxVignette"> Vignette</label>
      <label><input type="checkbox" data-gc="fxGrain"> Film grain</label>
      <label><input type="checkbox" data-gc="fxChroma"> Chromatic aberration</label>
    </div>
    <div class="gfx-note"></div>`;
  container.appendChild(root);

  let applyTimer = 0;
  const commit = (heavy = false) => {
    saveProfile();
    onChange?.(s);
    if (render) {
      // rebuilding targets is cheap but not free: coalesce slider drags
      clearTimeout(applyTimer);
      applyTimer = setTimeout(() => { try { render.applySettings(); } catch (e) { console.warn('[gfx] apply failed', e); } refresh(); }, heavy ? 0 : 120);
    } else refresh();
  };

  function refresh() {
    let q;
    try { q = resolveQuality(s.quality, render?.renderer || null, s); } catch { q = null; }
    for (const b of root.querySelectorAll('[data-preset]')) {
      const n = b.dataset.preset;
      b.classList.toggle('on', (s.quality || 'auto') === n);
      b.querySelector('small').textContent = n === 'auto' ? (q && s.quality === 'auto' ? LABEL[q.name] : 'GPU-based') : '';
    }
    root.querySelector('.gfx-summary').textContent = q ? summary(q) : '';
    for (const el of root.querySelectorAll('[data-gk]')) el.value = s[el.dataset.gk] ?? 'preset';
    for (const el of root.querySelectorAll('[data-gr]')) {
      const k = el.dataset.gr, v = s[k] ?? (k === 'gfxScale' ? 1 : 0);
      el.value = v;
      el.closest('.gfx-row').querySelector('.gfx-val').textContent = k === 'gfxScale' ? pct(v) : ev(v);
    }
    for (const el of root.querySelectorAll('[data-gc]')) { el.checked = s[el.dataset.gc] !== false; el.disabled = q ? !q.cameraFx && !q.grade : false; }
    const note = root.querySelector('.gfx-note');
    note.textContent = render
      ? (q && !q.cameraFx ? 'Camera effects are off in this preset.' : 'Changes apply immediately.')
      : 'Changes apply when you deploy.';
  }

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-preset]');
    if (!b) return;
    s.quality = b.dataset.preset;
    commit(true);
  });
  root.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.gk) { s[t.dataset.gk] = t.value; commit(true); }
    else if (t.dataset.gc) { s[t.dataset.gc] = t.checked; commit(true); }
    else if (t.dataset.gr) { s[t.dataset.gr] = +t.value; commit(true); }
  });
  root.addEventListener('input', (e) => {
    const t = e.target;
    if (!t.dataset.gr) return;
    s[t.dataset.gr] = +t.value;
    t.closest('.gfx-row').querySelector('.gfx-val').textContent = t.dataset.gr === 'gfxScale' ? pct(+t.value) : ev(+t.value);
    commit(false);
  });
  refresh();
  return { refresh, dispose() { clearTimeout(applyTimer); root.remove(); } };
}
