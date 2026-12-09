import { CHAOS_CATEGORY_COLORS, PLAYER_PALETTES } from '../core/types';
import { MatchManager } from '../match/MatchManager';

const RANK_LABELS = ['1ST', '2ND', '3RD', '4TH'];

export class RoundHUD {
  private lastMarkupKey = '';

  constructor(private readonly match: MatchManager) {}

  public reset(): void {
    this.lastMarkupKey = '';
  }

  /**
   * High-frequency HUD update (called smoothly during ROUND_INTRO, ROUND_ACTIVE, ROUND_END).
   */
  public renderLive(container: HTMLElement): void {
    const rc = this.match.roundController;
    if (!rc) return;

    const hud = rc.ctx.hud;
    const mode = rc.mode.meta;
    const activeCards = this.match.draftManager.getActiveCards();

    const roundLabel = this.match.isSandboxMode
      ? 'SANDBOX'
      : this.match.isSuddenDeath
        ? 'SUDDEN DEATH'
        : `R${this.match.currentRoundIndex}/${this.match.totalPlannedRounds}`;

    const timerSec = Math.ceil(rc.ctx.timeRemaining);
    const timerUrgent = timerSec <= 5 && this.match.phase === 'ROUND_ACTIVE';
    const isRoundEnd = this.match.phase === 'ROUND_END';
    const outcome = this.match.lastRoundOutcome;

    let centerOverlayHtml = '';
    let topEventToastHtml = '';
    if (isRoundEnd && outcome) {
      const winnerNames = outcome.winnerIds
        .map((id) => this.match.settings.players[id]?.name ?? `P${id + 1}`)
        .join(' & ');
      centerOverlayHtml = `
        <div class="hud-center-banner" style="background:linear-gradient(135deg, #ff4757, #ffb703); top:44%; pointer-events:auto;">
          <div style="font-size:20px; letter-spacing:0.08em;">ROUND COMPLETE</div>
          <div style="font-size:42px; margin:4px 0;">${winnerNames || 'DRAW'} WINS!</div>
          <div style="font-size:16px; font-weight:800; opacity:0.95;">${outcome.reason}</div>
          <div style="display:flex; justify-content:center; gap:8px; margin-top:12px; flex-wrap:wrap;">
            ${outcome.placements
              .map((pl) => {
                const pal = PLAYER_PALETTES[pl.playerId];
                const slot = this.match.settings.players[pl.playerId];
                return `<span class="mini-pill" style="background:${pal.css}; color:#fff; font-size:13px; padding:4px 10px;">
                  #${pl.rank} ${slot.name} ${pl.pointsAwarded > 0 ? `+${pl.pointsAwarded} PTS` : ''}
                </span>`;
              })
              .join('')}
          </div>
        </div>
      `;
    } else if (hud.bannerText) {
      // Pre-round GET READY! / GO! shows briefly at top-upper; all live match events sit cleanly at the top!
      if (this.match.phase === 'ROUND_INTRO' || hud.bannerText === 'GO!') {
        topEventToastHtml = `
          <div class="hud-event-toast" style="background:${hud.bannerColor}; font-size:34px; padding:10px 34px;">
            ${hud.bannerText}
          </div>
        `;
      } else {
        topEventToastHtml = `
          <div class="hud-event-toast" style="background:${hud.bannerColor};">
            ${hud.bannerText}
          </div>
        `;
      }
    }

    // Build lightweight live standings board if scoring/HP mode
    let standingsHtml = '';
    if (hud.showStandings && hud.standings.length > 0) {
      standingsHtml = `
        <div class="hud-standings-board">
          ${hud.standings
            .map((entry, idx) => {
              const pct = Math.max(0, Math.min(100, (entry.score / Math.max(1, entry.maxScore)) * 100));
              const rankText = RANK_LABELS[idx] ?? `${idx + 1}TH`;
              return `
                <div class="standings-row" style="opacity:${entry.alive ? 1 : 0.5};">
                  <div class="standings-header">
                    <div style="display:flex; align-items:center; gap:6px; min-width:0;">
                      <span class="rank-badge" style="background:${idx === 0 ? '#FFB703' : '#E9EEFA'};">${rankText}</span>
                      <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${entry.name}</span>
                    </div>
                    <span style="color:var(--ink);">${entry.displayValue}</span>
                  </div>
                  <div class="pill-bar-track">
                    <div class="pill-bar-fill" style="width:${pct.toFixed(1)}%; background:${entry.color};"></div>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      `;
    }

    // Conditional compact Action pill (zero excess words!)
    const actionPillHtml = hud.actionLabel
      ? `<div class="hud-action-pill">
          ${hud.actionLabel}
          ${
            hud.actionCooldownRatio > 0.02
              ? `<span style="margin-left:6px; font-size:15px; opacity:0.85;">${Math.round((1 - hud.actionCooldownRatio) * 100)}%</span>`
              : ''
          }
        </div>`
      : '';

    const html = `
      <div class="hud-layer">
        <div class="hud-top-bar">
          <div class="hud-sticker-group">
            <div class="hud-sticker" style="background:#FFB703;">${roundLabel}</div>
            <div class="hud-sticker" style="background:${mode.accentColor}; color:#fff;">${mode.name}</div>
            ${actionPillHtml}
          </div>

          <div class="hud-timer ${timerUrgent ? 'urgent' : ''}">${timerSec}</div>

          <div class="hud-cards-strip">
            ${activeCards
              .map((c) => {
                const cs = CHAOS_CATEGORY_COLORS[c.category];
                return `<span class="chaos-mini-pill" style="background:${cs.bg}; color:${cs.text};">${c.name}</span>`;
              })
              .join('')}
          </div>
        </div>

        <div class="hud-top-events">
          ${hud.modeStatusText ? `<div class="hud-mode-status">${hud.modeStatusText}</div>` : ''}
          ${topEventToastHtml}
        </div>
        ${
          this.match.isSandboxMode
            ? `<button class="btn btn-sm btn-white hud-sandbox-exit" data-hud-exit>MENU</button>`
            : ''
        }
        ${standingsHtml}
        ${centerOverlayHtml}
      </div>
    `;

    // Avoid unnecessary DOM thrash when nothing visually changed
    if (html === this.lastMarkupKey) return;
    this.lastMarkupKey = html;
    container.innerHTML = html;

    container.querySelector('[data-hud-exit]')?.addEventListener('click', () => {
      this.match.audio.playUiClick();
      this.match.goToMainMenu();
    });
  }
}
