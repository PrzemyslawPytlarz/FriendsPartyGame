import { PLAYER_PALETTES, PlayerId } from '../core/types';
import { MatchManager } from '../match/MatchManager';
import { VOTES_PER_PLAYER } from '../match/ModeVotePool';
import { InputProvider } from '../player/InputProvider';
import { getModeIconSvg } from './icons';

/**
 * Parallel Move-or-Die style Pre-Match Mode Vote:
 * - Single grid of all 20 modes with colored cursors for each active human player
 *   driven simultaneously by their own input (WASD / Arrows / Gamepad)
 * - Full mouse click support with quick active-voter pills
 * - Strict per-player Codex liked pool filtering + duplicate picks allowed!
 */
export class ModeVoteUI {
  private cursors: Map<PlayerId, number> = new Map();
  private mouseVoterId: PlayerId = 0;

  constructor(private readonly match: MatchManager) {}

  public resetCursors(): void {
    this.cursors.clear();
    const activeSlots = this.match.getActiveSlots();
    activeSlots.forEach((slot, i) => {
      this.cursors.set(slot.id, i % this.match.registry.modes.length);
    });
    const firstHuman = activeSlots.find((s) => s.input !== 'bot');
    this.mouseVoterId = firstHuman ? firstHuman.id : (activeSlots[0]?.id ?? 0);
  }

  public updateInputs(dt: number, inputProvider: InputProvider, container: HTMLElement): void {
    const slots = this.match.getActiveSlots();
    const modes = this.match.registry.modes;
    const allModeIds = this.match.registry.getAllModeIds();
    const cols = 5;
    let dirty = false;

    for (const slot of slots) {
      if (slot.input === 'bot') continue;
      if (this.match.modeVotePool.isPlayerDone(slot.id)) continue;

      const nav = inputProvider.pollUiNav(slot.input, dt);
      let idx = this.cursors.get(slot.id) ?? 0;

      if (nav.dx !== 0 || nav.dz !== 0) {
        idx = (idx + nav.dx + nav.dz * cols + modes.length) % modes.length;
        this.cursors.set(slot.id, idx);
        this.match.audio.playUiClick();
        dirty = true;
      }

      if (nav.confirm) {
        const chosen = modes[idx];
        if (chosen) {
          const ok = this.match.modeVotePool.submitPick(
            slot.id,
            chosen.id,
            this.match.codex,
            allModeIds
          );
          if (ok) {
            this.match.audio.playCardReveal();
            this.advanceMouseVoterIfNeeded();
            dirty = true;
          } else {
            this.match.audio.playWarning();
          }
        }
      }
    }
    inputProvider.endTick();

    if (dirty) {
      const activeIds = slots.map((s) => s.id);
      if (this.match.modeVotePool.areAllPlayersDone(activeIds)) {
        this.match.finalizeModeVoteAndBegin();
      } else {
        this.render(container);
      }
    }
  }

  private advanceMouseVoterIfNeeded(): void {
    if (!this.match.modeVotePool.isPlayerDone(this.mouseVoterId)) return;
    const nextHuman = this.match
      .getActiveSlots()
      .find((s) => s.input !== 'bot' && !this.match.modeVotePool.isPlayerDone(s.id));
    if (nextHuman) {
      this.mouseVoterId = nextHuman.id;
    }
  }

  public render(container: HTMLElement): void {
    const slots = this.match.getActiveSlots();
    const modes = this.match.registry.modes;
    const allModeIds = this.match.registry.getAllModeIds();
    const pool = this.match.modeVotePool;
    const counts = pool.getCombinedPoolCounts();
    const activeIds = slots.map((s) => s.id);
    const allDone = pool.areAllPlayersDone(activeIds);

    this.advanceMouseVoterIfNeeded();

    const activeLikedSet = new Set(
      this.match.codex.getLikedIds(this.mouseVoterId, 'modes', allModeIds)
    );

    container.innerHTML = `
      <div class="screen screen-scroll">
        <div class="vote-shell">
          <div class="codex-header">
            <div>
              <h2 style="margin:0; font-size:24px; font-weight:900;">PRE-MATCH MODE VOTE</h2>
              <div style="font-size:13px; font-weight:700; color:var(--ink-muted);">
                Each player picks ${VOTES_PER_PLAYER} liked modes into the shared pool (duplicates allowed!)
              </div>
            </div>

            <div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px;">
              ${slots
                .map((slot) => {
                  const pal = PLAYER_PALETTES[slot.id];
                  const picks = pool.getPlayerPicks(slot.id);
                  const done = picks.length >= VOTES_PER_PLAYER;
                  const isMouseTarget = slot.id === this.mouseVoterId && slot.input !== 'bot';
                  return `
                    <button
                      class="btn btn-sm"
                      style="background:${pal.css}; color:#fff; opacity:${done ? 0.65 : 1}; outline:${isMouseTarget ? '4px solid #FFB703' : 'none'};"
                      data-select-voter="${slot.id}"
                      ${slot.input === 'bot' ? 'disabled' : ''}
                    >
                      ${pal.label} ${slot.name}: ${picks.length}/${VOTES_PER_PLAYER}${done ? ' DONE' : ''}
                    </button>
                  `;
                })
                .join('')}
              <button class="btn btn-sm btn-white" data-act="undo">UNDO</button>
              <button class="btn btn-sm btn-gold" data-act="autofill">AUTO-FILL AND GO</button>
            </div>
          </div>

          <div class="vote-grid">
            ${modes
              .map((m, idx) => {
                const voteCount = counts.get(m.id) ?? 0;
                const cursorsHere = slots.filter(
                  (s) => s.input !== 'bot' && !pool.isPlayerDone(s.id) && this.cursors.get(s.id) === idx
                );
                const blockedForMouse = activeLikedSet.size > 0 && !activeLikedSet.has(m.id);
                const firstCursorPal =
                  cursorsHere.length > 0 ? PLAYER_PALETTES[cursorsHere[0].id] : null;
                return `
                  <div
                    class="vote-tile ${blockedForMouse ? 'blocked-for-active' : ''}"
                    data-vote-mode="${m.id}"
                  >
                    ${
                      firstCursorPal
                        ? `<div class="vote-cursor-ring" style="border-color:${firstCursorPal.css};"></div>`
                        : ''
                    }
                    ${voteCount > 0 ? `<span class="vote-count-badge">×${voteCount}</span>` : ''}
                    <div class="vote-cursors-bar">
                      ${cursorsHere
                        .map(
                          (s) =>
                            `<span class="cursor-dot" style="background:${PLAYER_PALETTES[s.id].css};">${PLAYER_PALETTES[s.id].label}</span>`
                        )
                        .join('')}
                    </div>
                    <div class="svg-badge" style="width:44px; height:44px; min-width:44px; background:${m.accentColor};">
                      ${getModeIconSvg(m.id)}
                    </div>
                    <div style="font-size:13px; font-weight:900; line-height:1.15;">${m.name}</div>
                    <div class="mini-pill" style="font-size:10px; background:${m.actionSpec ? '#FFE66D' : '#E6FAF0'};">
                      ${blockedForMouse ? 'UNLIKED' : m.actionSpec ? m.actionSpec.label : 'MOVE+JUMP'}
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>

          <div class="codex-header" style="padding:10px 16px;">
            <div class="tag-row" style="flex:1;">
              <strong style="font-size:13px; margin-right:6px;">SHARED POOL:</strong>
              ${
                counts.size === 0
                  ? `<span style="font-size:13px; font-weight:700; color:var(--ink-muted);">Click or press Jump/Action to submit votes...</span>`
                  : [...counts.entries()]
                      .map(([mid, cnt]) => {
                        const mode = this.match.registry.getMode(mid);
                        return `<span class="mini-pill" style="background:${mode?.accentColor ?? '#eee'}; color:#fff;">${mode?.name ?? mid}${cnt > 1 ? ` ×${cnt}` : ''}</span>`;
                      })
                      .join('')
              }
            </div>
            ${
              allDone
                ? `<button class="btn btn-green" data-act="go">SHUFFLE AND PLAY</button>`
                : `<button class="btn btn-sm btn-white" data-act="back-lobby">BACK TO LOBBY</button>`
            }
          </div>
        </div>
      </div>
    `;

    container.querySelectorAll<HTMLElement>('[data-select-voter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.mouseVoterId = Number(btn.dataset.selectVoter) as PlayerId;
        this.match.audio.playUiClick();
        this.render(container);
      });
    });

    container.querySelectorAll<HTMLElement>('[data-vote-mode]').forEach((tile) => {
      tile.addEventListener('click', () => {
        const modeId = tile.dataset.voteMode!;
        const ok = pool.submitPick(this.mouseVoterId, modeId, this.match.codex, allModeIds);
        if (ok) {
          this.match.audio.playCardReveal();
          this.advanceMouseVoterIfNeeded();
          if (pool.areAllPlayersDone(activeIds)) {
            this.match.finalizeModeVoteAndBegin();
          } else {
            this.render(container);
          }
        } else {
          this.match.audio.playWarning();
        }
      });
    });

    container.querySelector('[data-act="undo"]')?.addEventListener('click', () => {
      if (pool.undoLastPick(this.mouseVoterId)) {
        this.match.audio.playUiClick();
        this.render(container);
      }
    });

    container.querySelector('[data-act="autofill"]')?.addEventListener('click', () => {
      this.match.audio.playCardReveal();
      this.match.finalizeModeVoteAndBegin();
    });

    container.querySelector('[data-act="go"]')?.addEventListener('click', () => {
      this.match.audio.playCardReveal();
      this.match.finalizeModeVoteAndBegin();
    });

    container.querySelector('[data-act="back-lobby"]')?.addEventListener('click', () => {
      this.match.audio.playUiClick();
      this.match.goToLobby();
    });
  }
}
