// About & credits (data: src/data/credits.js).
import { ABOUT, CREDITS, THIRD_PARTY } from '../../data/credits.js';
import { esc, asset, head } from './common.js';

const link = (href, text) => {
  if (!href) return esc(text);
  const url = /^[a-z]+:\/\//i.test(href) ? href : asset(href);
  return `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`;
};

export function screenAbout(menu, main) {
  main.innerHTML = `
    ${head('About · credits & licences', 'About', 'Classified at the lowest possible level. Share freely.')}
    <div class="about">
      <section class="glass">
        <h4>The operation</h4>
        <p>${esc(ABOUT.blurb)}</p>
        <h4>Specifications</h4>
        <div class="statl">${ABOUT.facts.map(([k, v]) => `<span>${esc(k)}</span><span>${esc(v)}</span>`).join('')}</div>
        <h4>Credits</h4>
        <div class="statl">${CREDITS.map((c) => `<span>${esc(c.role)}</span><span>${esc(c.who)}</span>`).join('')}</div>
        <h4>Source</h4>
        <p>${link(ABOUT.repo, ABOUT.repo.replace(/^https?:\/\//, ''))}</p>
      </section>
      <section class="glass">
        ${THIRD_PARTY.map((g) => `<h4>${esc(g.group)}</h4><ul>${g.items.map((it) => `<li><b>${esc(it.name)}</b> — ${esc(it.by)}${it.license && it.license !== '—' ? ` · ${link(it.href, it.license)}` : ''}</li>`).join('')}</ul>`).join('')}
        <h4>Disclaimer</h4>
        <p>No robots were harmed. Several were destroyed, which is different.</p>
      </section>
    </div>`;
  return null;
}
