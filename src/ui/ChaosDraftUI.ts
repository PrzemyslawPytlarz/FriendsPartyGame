import { CHAOS_CATEGORY_COLORS, PLAYER_PALETTES } from '../core/types';
import { MatchManager } from '../match/MatchManager';
import { getCardIconSvg } from './icons';

export class ChaosDraftUI {
  constructor(private readonly match: MatchManager) {}

  public render(container: HTMLElement): void {
    const ds = this.match.draftState;
    if (!ds) return;

    const winnerSlot = this.match.settings.players[ds.winnerPlayerId];
    const winnerPal = PLAYER_PALETTES[ds.winnerPlayerId];
    const activeCards = this.match.draftManager.getActiveCards();

    const isLottery =
      ds.stage === 'LOTTERY_PAUSE' ||
      ds.stage === 'LOTTERY_SPIN' ||
      ds.stage === 'LOTTERY_REVEAL';

    let headline = 'MYSTERY PICKER LOTTERY!';
    if (ds.stage === 'LOTTERY_REVEAL') {
      headline = `${winnerPal.label} ${winnerSlot.name} PICKS A CHAOS CARD!`;
    } else if (ds.stage === 'PICKING') {
      headline =
        winnerSlot.input === 'bot'
          ? `${winnerSlot.name} IS CHOOSING A CHAOS CARD...`
          : `${winnerPal.label} ${winnerSlot.name}: PICK 1 OF ${ds.offeredCards.length} CARDS!`;
    } else if (ds.stage === 'CARD_LOCKED') {
      headline = `${winnerSlot.name} ADDED: ${ds.lockedCardName}!`;
    }

    container.innerHTML = `
      <div class="screen">
        <div class="draft-shell">
          <div class="draft-banner" style="background:linear-gradient(90deg, ${winnerPal.css}, #ffb703, #00b4d8);">
            ${headline}
          </div>

          ${
            isLottery
              ? `
                <div class="lottery-row">
                  ${ds.eligiblePlayerIds
                    .map((pid, idx) => {
                      const slot = this.match.settings.players[pid];
                      const pal = PLAYER_PALETTES[pid];
                      const isHighlighted =
                        ds.stage !== 'LOTTERY_PAUSE' && idx === ds.highlightedLotteryIndex;
                      const isFlipped =
                        ds.stage === 'LOTTERY_REVEAL' && pid === ds.winnerPlayerId;
                      return `
                        <div class="mystery-card ${isHighlighted ? 'highlighted' : ''} ${isFlipped ? 'flipped' : ''}">
                          <div class="mystery-face mystery-front">
                            <div style="font-size:58px; font-weight:900; line-height:1;">?</div>
                            <div style="font-size:15px; font-weight:900; letter-spacing:0.06em;">MYSTERY PICKER</div>
                          </div>
                          <div class="mystery-face mystery-back" style="background:${pal.css};">
                            <div style="font-size:34px; font-weight:900;">${pal.label}</div>
                            <div style="font-size:20px; font-weight:900;">${slot.name}</div>
                            <div class="added-stamp">WINNER!</div>
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              `
              : `
                <div class="draft-cards-row">
                  ${ds.offeredCards
                    .map((offer, idx) => {
                      const c = offer.card;
                      const catStyle = CHAOS_CATEGORY_COLORS[c.category];
                      const isLockedWinner =
                        ds.stage === 'CARD_LOCKED' && idx === ds.lockedCardIndex;
                      const isLockedDimmed =
                        ds.stage === 'CARD_LOCKED' && idx !== ds.lockedCardIndex;
                      const isHighlighted =
                        ds.stage === 'PICKING' && idx === ds.highlightedCardIndex;
                      const replacesNames = offer.replacesCardIds
                        .map((id) => this.match.registry.getCard(id)?.name ?? id)
                        .join(', ');

                      return `
                        <div
                          class="draft-card ${isHighlighted ? 'highlighted' : ''} ${isLockedWinner ? 'locked-winner' : ''} ${isLockedDimmed ? 'locked-dimmed' : ''}"
                          data-draft-idx="${idx}"
                        >
                          <span class="draft-hotkey">[${idx + 1}]</span>
                          <div class="svg-badge" style="width:66px; height:66px; background:${catStyle.bg}; color:${catStyle.text};">
                            ${getCardIconSvg(c.id)}
                          </div>
                          <span class="mini-pill" style="background:${catStyle.bg}; color:${catStyle.text};">${c.category}</span>
                          <h3 class="card-title">${c.name}</h3>
                          <p class="card-desc">${c.description}</p>
                          ${
                            replacesNames
                              ? `<span class="mini-pill" style="background:#FFE3E6;">REPLACES: ${replacesNames}</span>`
                              : ''
                          }
                          ${isLockedWinner ? `<div class="added-stamp">ADDED!</div>` : ''}
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              `
          }

          <div class="panel" style="width:100%; padding:12px 18px; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px;">
            <div class="tag-row" style="flex:1;">
              <strong style="font-size:13px;">ACTIVE CHAOS STACK (${activeCards.length}):</strong>
              ${
                activeCards.length === 0
                  ? `<span style="font-size:13px; font-weight:700; color:var(--ink-muted);">None yet — first Chaos Card incoming!</span>`
                  : activeCards
                      .map((c) => {
                        const cs = CHAOS_CATEGORY_COLORS[c.category];
                        return `<span class="chaos-mini-pill" style="background:${cs.bg}; color:${cs.text};">${c.name}</span>`;
                      })
                      .join('')
              }
            </div>
            ${
              ds.stage !== 'PICKING'
                ? `<button class="btn btn-sm btn-white" data-act="skip">SPACE / ENTER TO SKIP</button>`
                : `<span class="mini-pill">PRESS [1]–[${ds.offeredCards.length}] OR CLICK TO PICK</span>`
            }
          </div>
        </div>
      </div>
    `;

    // Wire clicks for human pickers
    if (ds.stage === 'PICKING' && winnerSlot.input !== 'bot') {
      container.querySelectorAll<HTMLElement>('[data-draft-idx]').forEach((el) => {
        el.addEventListener('click', () => {
          const idx = Number(el.dataset.draftIdx);
          this.match.selectDraftCard(idx);
        });
      });
    }

    container.querySelector('[data-act="skip"]')?.addEventListener('click', () => {
      this.match.audio.playUiClick();
      this.match.skipCurrentTransition();
    });
  }
}
