// End-of-run results. Contract: ARCHITECTURE.md "UI".
import { Modal } from './Modal.js';
import { ENEMIES } from '../data/enemies.js';

export class ResultsUI extends Modal {
  constructor(ctx, root) { super(ctx, root, 'results'); this.pausesGame = true; this.closeOnEscape = false; }
  open(summary) { this.summary = summary; super.open(); }
  render() {
    const s = this.summary; if (!s) return;
    const st = s.stats;
    const mins = Math.floor(s.time / 60), secs = Math.floor(s.time % 60).toString().padStart(2, '0');
    const acc = st.shotsFired ? Math.round((st.shotsHit / st.shotsFired) * 100) : 0;
    const top = Object.entries(st.killsByType).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id, n]) => `${ENEMIES[id]?.name || id} ×${n}`).join(' · ');
    this.el.innerHTML = `<div class="results-big ${s.won ? 'win' : 'loss'}">${s.won ? 'VICTORY' : 'DEFEAT'}</div>
      <div class="sub">${s.reason} — ${s.mapName}</div>
      <div class="statgrid">
        <div class="card"><span class="tag">Rounds</span><b>${s.roundsCleared} / ${s.totalRounds}</b></div>
        <div class="card"><span class="tag">Kills</span><b>${s.kills}</b></div>
        <div class="card"><span class="tag">Bosses</span><b>${s.bossesKilled}</b></div>
        <div class="card"><span class="tag">Time</span><b>${mins}:${secs}</b></div>
        <div class="card"><span class="tag">Headshots</span><b>${st.headshots}</b></div>
        <div class="card"><span class="tag">Accuracy</span><b>${acc}%</b></div>
        <div class="card"><span class="tag">Call-ins</span><b>${st.stratagemsCalled}</b></div>
        <div class="card"><span class="tag">Credits earned</span><b>${st.creditsEarned}</b></div>
      </div>
      <div class="sub">${top || 'No kills.'}</div>
      <div class="row" style="margin-top:10px"><div style="font-size:30px">Silver earned: <span class="silver amt">0</span></div><div class="spacer"></div></div>`;
    const row = document.createElement('div'); row.className = 'row'; row.style.marginTop = '16px';
    row.appendChild(document.createElement('div')).className = 'spacer';
    row.appendChild(this.btn('Return to base', 'primary', () => this.ctx.game.exitToMenu()));
    this.el.appendChild(row);
    const amt = this.el.querySelector('.amt');
    const t0 = performance.now();
    const anim = () => { const k = Math.min(1, (performance.now() - t0) / 1200); amt.textContent = Math.round(s.silver * k); if (k < 1 && this.isOpen) requestAnimationFrame(anim); };
    anim();
  }
}
