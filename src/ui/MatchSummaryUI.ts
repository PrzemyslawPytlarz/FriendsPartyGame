import { CHAOS_CATEGORY_COLORS, PLAYER_PALETTES } from '../core/types';
import { MatchManager } from '../match/MatchManager';

const RANK_LABELS = ['1ST', '2ND', '3RD', '4TH'];

export class MatchSummaryUI {
  constructor(private readonly match: MatchManager) {}

  public render(container: HTMLElement): void {
    const slots = this.match.getActiveSlots();
    const sorted = [...slots].sort(
      (a, b) => (this.match.matchScores.get(b.id) ?? 0) - (this.match.matchScores.get(a.id) ?? 0)
    );
    const champ = sorted[0];
    const activeCards = this.match.draftManager.getActiveCards();

    container.innerHTML = `
      <div class="screen">
        <div class="panel" style="max-width:860px; width:100%; text-align:center;">
          <div class="mini-pill" style="background:var(--gold); font-size:13px; padding:5px 14px;">MATCH COMPLETE</div>
          <h1 style="margin:10px 0 4px; font-size:40px; font-weight:900;">
            ${champ?.name ?? 'Champion'} WINS THE PARTY!
          </h1>
          <p style="margin:0 0 12px; font-weight:700; color:var(--ink-muted);">
            Final Standings after ${this.match.currentRoundIndex} rounds${this.match.isSuddenDeath ? ' + Sudden Death' : ''}
          </p>

          <div class="podium-grid">
            ${sorted
              .map((slot, idx) => {
                const pal = PLAYER_PALETTES[slot.id];
                const pts = this.match.matchScores.get(slot.id) ?? 0;
                return `
                  <div class="podium-card ${idx === 0 ? 'rank-1' : ''}">
                    <div style="font-size:18px; font-weight:900;">${RANK_LABELS[idx] ?? `${idx + 1}TH`}</div>
                    <div class="slot-badge" style="background:${pal.css}; margin:10px auto;">${pal.label}</div>
                    <div style="font-size:19px; font-weight:900;">${slot.name}</div>
                    <div style="font-size:28px; font-weight:900; color:${pal.cssDark}; margin-top:4px;">${pts} PTS</div>
                  </div>
                `;
              })
              .join('')}
          </div>

          <div style="margin:14px 0; text-align:left;">
            <div style="font-size:12px; font-weight:900; color:var(--ink-muted); margin-bottom:6px;">
              FINAL CHAOS CARD STACK (${activeCards.length}):
            </div>
            <div class="tag-row">
              ${
                activeCards.length === 0
                  ? `<span class="mini-pill">Clean Match (No Chaos Cards)</span>`
                  : activeCards
                      .map((c) => {
                        const cs = CHAOS_CATEGORY_COLORS[c.category];
                        return `<span class="chaos-mini-pill" style="background:${cs.bg}; color:${cs.text};">${c.name}</span>`;
                      })
                      .join('')
              }
            </div>
          </div>

          <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:12px; margin-top:18px;">
            <button class="btn btn-green" data-act="again">PLAY AGAIN</button>
            <button class="btn btn-cyan" data-act="lobby">BACK TO LOBBY</button>
            <button class="btn btn-white" data-act="menu">MAIN MENU</button>
          </div>
        </div>
      </div>
    `;

    container.querySelector('[data-act="again"]')?.addEventListener('click', () => {
      this.match.audio.playCardReveal();
      this.match.startMatch();
    });
    container.querySelector('[data-act="lobby"]')?.addEventListener('click', () => {
      this.match.audio.playUiClick();
      this.match.goToLobby();
    });
    container.querySelector('[data-act="menu"]')?.addEventListener('click', () => {
      this.match.audio.playUiClick();
      this.match.goToMainMenu();
    });
  }
}
