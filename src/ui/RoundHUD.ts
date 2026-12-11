import { localizeActionLabel, localizeCardName, localizeModeName } from '../core/contentI18n';
import { t } from '../core/i18n';
import {
  formatGamepadButton,
  formatKeyCode,
  formatMoveKeysSummary,
  inputBindings,
} from '../core/InputBindings';
import { CHAOS_CATEGORY_COLORS, getSlotPalette } from '../core/types';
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
      ? t('hud.sandbox')
      : this.match.isSuddenDeath
        ? t('hud.suddenDeath')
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
                const slot = this.match.settings.players[pl.playerId];
                const pal = getSlotPalette(slot, pl.playerId);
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
    const localizedAction = hud.actionLabel ? localizeActionLabel(hud.actionLabel) : null;
    const actionPillHtml = localizedAction
      ? `<div class="hud-action-pill">
          ${localizedAction}
          ${
            hud.actionCooldownRatio > 0.02
              ? `<span style="margin-left:6px; font-size:15px; opacity:0.85;">${Math.round((1 - hud.actionCooldownRatio) * 100)}%</span>`
              : ''
          }
        </div>`
      : '';

    // Compact mode-aware controls hint for bottom-left corner (reflects live custom bindings)
    const localHumans = this.match
      .getActiveSlots()
      .filter((s) => s.input !== 'bot' && s.input !== 'remote');
    const primaryInput = localHumans[0]?.input;
    const bindings = inputBindings.getLiveRef();
    let moveKey: string;
    let jumpKey: string;
    let actionKey: string;
    if (primaryInput?.startsWith('gamepad_')) {
      moveKey = bindings.gamepad.stick === 'right' ? 'R-STICK' : 'L-STICK';
      jumpKey = formatGamepadButton(bindings.gamepad.jump);
      actionKey = formatGamepadButton(bindings.gamepad.action);
    } else if (primaryInput === 'keyboard_p2') {
      moveKey = formatMoveKeysSummary(bindings.keyboardP2);
      jumpKey = formatKeyCode(bindings.keyboardP2.jump);
      actionKey = formatKeyCode(bindings.keyboardP2.action);
    } else {
      moveKey = formatMoveKeysSummary(bindings.keyboardP1);
      jumpKey = formatKeyCode(bindings.keyboardP1.jump);
      actionKey = formatKeyCode(bindings.keyboardP1.action);
    }
    const activePlayer = localHumans[0]
      ? rc.players.find((p) => p.id === localHumans[0].id)
      : undefined;
    const controlsParts: string[] = [];
    if (localHumans.length > 0) {
      if (activePlayer?.role === 'pilot') {
        controlsParts.push(`<kbd>${moveKey}</kbd> ${t('hud.aim')}`);
      } else {
        controlsParts.push(`<kbd>${moveKey}</kbd> ${t('hud.move')}`);
        if (!activePlayer || activePlayer.stats.canJump) {
          controlsParts.push(`<kbd>${jumpKey}</kbd> ${t('hud.jump')}`);
        }
      }
      if (localizedAction) {
        controlsParts.push(`<kbd>${actionKey}</kbd> ${localizedAction}`);
      }
      controlsParts.push(`<kbd>ESC</kbd> ${t('hud.pause')}`);
    }
    const controlsHintHtml =
      controlsParts.length > 0
        ? `<div class="hud-controls-hint">${controlsParts.join('<span class="hud-ctrl-sep">·</span>')}</div>`
        : '';

    const html = `
      <div class="hud-layer">
        <div class="hud-top-bar">
          <div class="hud-sticker-group">
            <div class="hud-sticker" style="background:#FFB703;">${roundLabel}</div>
            <div class="hud-sticker" style="background:${mode.accentColor}; color:#fff;">${localizeModeName(mode)}</div>
            ${actionPillHtml}
          </div>

          <div class="hud-cards-strip">
            ${activeCards
              .map((c) => {
                const cs = CHAOS_CATEGORY_COLORS[c.category];
                return `<span class="chaos-mini-pill" style="background:${cs.bg}; color:${cs.text};">${localizeCardName(c)}</span>`;
              })
              .join('')}
          </div>
        </div>

        <div class="hud-timer ${timerUrgent ? 'urgent' : ''}">${timerSec}</div>

        <div class="hud-top-events">
          ${hud.modeStatusText ? `<div class="hud-mode-status">${hud.modeStatusText}</div>` : ''}
          ${topEventToastHtml}
        </div>
        ${controlsHintHtml}
        ${standingsHtml}
        ${centerOverlayHtml}
      </div>
    `;

    // Avoid unnecessary DOM thrash when nothing visually changed
    if (html === this.lastMarkupKey) return;
    this.lastMarkupKey = html;
    container.innerHTML = html;
  }
}
