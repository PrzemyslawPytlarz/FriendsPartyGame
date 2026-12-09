import {
  getActivePlayerSlots,
  getTotalPlannedRounds,
  MAX_CARDS_PER_DRAFT,
  MAX_PICKS_PER_PLAYER,
  MAX_ROUND_TIMER,
  MIN_CARDS_PER_DRAFT,
  MIN_PICKS_PER_PLAYER,
  MIN_ROUND_TIMER,
} from '../core/MatchSettings';
import { InputSlotType, PLAYER_PALETTES, PlayerId } from '../core/types';
import { MatchManager } from '../match/MatchManager';

const INPUT_OPTIONS: Array<{ value: InputSlotType; label: string }> = [
  { value: 'keyboard_p1', label: 'Keyboard P1 (WASD)' },
  { value: 'keyboard_p2', label: 'Keyboard P2 (Arrows)' },
  { value: 'gamepad_0', label: 'Gamepad 1' },
  { value: 'gamepad_1', label: 'Gamepad 2' },
  { value: 'gamepad_2', label: 'Gamepad 3' },
  { value: 'gamepad_3', label: 'Gamepad 4' },
  { value: 'bot', label: 'AI Bot' },
  { value: 'off', label: 'Off' },
];

function sliderPct(val: number, min: number, max: number): string {
  return `${(((val - min) / Math.max(1, max - min)) * 100).toFixed(1)}%`;
}

export class LobbyUI {
  constructor(private readonly match: MatchManager) {}

  public render(container: HTMLElement): void {
    const s = this.match.settings;
    const reg = this.match.registry;
    const activeCount = getActivePlayerSlots(s).length;
    const totalRounds = getTotalPlannedRounds(s);
    const totalDrafts = activeCount * s.picksPerPlayer;

    container.innerHTML = `
      <div class="screen screen-scroll">
        <div class="lobby-shell">
          <div class="codex-header">
            <div style="display:flex; align-items:center; gap:12px;">
              <button class="btn btn-sm btn-white" data-act="back">MENU</button>
              <h2 style="margin:0; font-size:26px; font-weight:900;">MATCH LOBBY</h2>
            </div>
            <div style="display:flex; align-items:center; gap:10px;">
              <span class="mini-pill" data-lobby-summary style="background:#FFE66D; font-size:13px; padding:6px 12px;">
                ${activeCount} PLAYERS · ${totalRounds} ROUNDS · ${totalDrafts} DRAFTS
              </span>
              <button class="btn btn-sm btn-cyan" data-act="codex">CODEX POOLS</button>
            </div>
          </div>

          <div class="lobby-columns">
            <!-- Player Slots -->
            <div class="panel">
              <h3 style="margin:0 0 12px; font-size:19px; font-weight:900;">PLAYERS (2–4 SLOTS)</h3>
              ${s.players
                .map((slot, idx) => {
                  const pal = PLAYER_PALETTES[idx];
                  return `
                    <div class="slot-row" data-slot-row="${idx}" style="${slot.input === 'off' ? 'opacity:0.55;' : ''}">
                      <div class="slot-badge" style="background:${pal.css};">${pal.label}</div>
                      <input
                        class="lobby-input"
                        type="text"
                        maxlength="16"
                        value="${escapeHtml(slot.name)}"
                        data-player-name="${idx}"
                      />
                      <select class="lobby-select" data-player-input="${idx}">
                        ${INPUT_OPTIONS.map(
                          (opt) =>
                            `<option value="${opt.value}" ${slot.input === opt.value ? 'selected' : ''}>${opt.label}</option>`
                        ).join('')}
                      </select>
                    </div>
                  `;
                })
                .join('')}

              <div class="tag-row" style="margin-top:12px;">
                <span class="mini-pill">P1: WASD · Space Jump · E/L-Shift Action</span>
                <span class="mini-pill">P2: Arrows · / or R-Ctrl Jump · R-Shift/Enter Action</span>
              </div>
            </div>

            <!-- Match Rules -->
            <div class="panel">
              <h3 style="margin:0 0 10px; font-size:19px; font-weight:900;">MATCH SETTINGS</h3>

              <div class="setting-row">
                <span class="setting-label">Picks per Player (${MIN_PICKS_PER_PLAYER}–${MAX_PICKS_PER_PLAYER})</span>
                <div class="slider-wrap">
                  <input
                    class="game-slider"
                    type="range"
                    min="${MIN_PICKS_PER_PLAYER}"
                    max="${MAX_PICKS_PER_PLAYER}"
                    value="${s.picksPerPlayer}"
                    style="--slider-pct:${sliderPct(s.picksPerPlayer, MIN_PICKS_PER_PLAYER, MAX_PICKS_PER_PLAYER)};"
                    data-setting="picksPerPlayer"
                  />
                  <strong class="slider-val" data-val="picksPerPlayer">${s.picksPerPlayer}</strong>
                </div>
              </div>

              <div class="setting-row">
                <span class="setting-label">Round Timer (${MIN_ROUND_TIMER}–${MAX_ROUND_TIMER}s)</span>
                <div class="slider-wrap">
                  <input
                    class="game-slider"
                    type="range"
                    min="${MIN_ROUND_TIMER}"
                    max="${MAX_ROUND_TIMER}"
                    step="5"
                    value="${s.roundTimerSeconds}"
                    style="--slider-pct:${sliderPct(s.roundTimerSeconds, MIN_ROUND_TIMER, MAX_ROUND_TIMER)};"
                    data-setting="roundTimerSeconds"
                  />
                  <strong class="slider-val" data-val="roundTimerSeconds">${s.roundTimerSeconds}s</strong>
                </div>
              </div>

              <div class="setting-row">
                <span class="setting-label">Cards per Draft (${MIN_CARDS_PER_DRAFT}–${MAX_CARDS_PER_DRAFT})</span>
                <div class="slider-wrap">
                  <input
                    class="game-slider"
                    type="range"
                    min="${MIN_CARDS_PER_DRAFT}"
                    max="${MAX_CARDS_PER_DRAFT}"
                    value="${s.cardsPerDraft}"
                    style="--slider-pct:${sliderPct(s.cardsPerDraft, MIN_CARDS_PER_DRAFT, MAX_CARDS_PER_DRAFT)};"
                    data-setting="cardsPerDraft"
                  />
                  <strong class="slider-val" data-val="cardsPerDraft">${s.cardsPerDraft}</strong>
                </div>
              </div>

              <div class="setting-row">
                <span class="setting-label">Clean First Round</span>
                <button class="btn btn-sm ${s.cleanFirstRound ? 'btn-green' : 'btn-white'}" data-toggle="cleanFirstRound">
                  ${s.cleanFirstRound ? 'ON' : 'OFF'}
                </button>
              </div>

              <div class="setting-row">
                <span class="setting-label">Conflict Policy</span>
                <button class="btn btn-sm ${s.conflictPolicy === 'BLOCK' ? 'btn-coral' : 'btn-purple'}" data-toggle="conflictPolicy">
                  ${s.conflictPolicy}
                </button>
              </div>

              <div class="setting-row">
                <span class="setting-label">Double Final Round Points</span>
                <button class="btn btn-sm ${s.doubleFinalRoundPoints ? 'btn-gold' : 'btn-white'}" data-toggle="doubleFinalRoundPoints">
                  ${s.doubleFinalRoundPoints ? 'ON (2X)' : 'OFF'}
                </button>
              </div>

              <div class="setting-row">
                <span class="setting-label">Mode Rotation</span>
                <select class="lobby-select setting-select" data-select="modeRotation">
                  <option value="vote_pool" ${s.modeRotation === 'vote_pool' ? 'selected' : ''}>Mode Vote Pool (3 each)</option>
                  ${reg.modes
                    .map(
                      (m) =>
                        `<option value="${m.id}" ${s.modeRotation === m.id ? 'selected' : ''}>Locked: ${m.name}</option>`
                    )
                    .join('')}
                </select>
              </div>

              <div class="setting-row" style="border-bottom:none;">
                <span class="setting-label">Map Rotation</span>
                <select class="lobby-select setting-select" data-select="mapRotation">
                  <option value="liked_pool" ${s.mapRotation === 'liked_pool' ? 'selected' : ''}>Liked Maps Pool</option>
                  ${reg.maps
                    .map(
                      (m) =>
                        `<option value="${m.id}" ${s.mapRotation === m.id ? 'selected' : ''}>Locked: ${m.name}</option>`
                    )
                    .join('')}
                </select>
              </div>
            </div>
          </div>

          <div style="display:flex; justify-content:center; margin-top:4px;">
            <button class="btn btn-lg btn-green" data-act="start" style="min-width:340px;">
              ${s.modeRotation === 'vote_pool' ? 'PROCEED TO MODE VOTE' : 'START MATCH'}
            </button>
          </div>
        </div>
      </div>
    `;

    // Helper: sync only summary pill, slot states & start button in-place (ZERO full-page re-render!)
    const syncInPlace = () => {
      const cur = this.match.settings;
      const actCount = getActivePlayerSlots(cur).length;
      const rounds = getTotalPlannedRounds(cur);
      const drafts = actCount * cur.picksPerPlayer;

      const summaryEl = container.querySelector('[data-lobby-summary]');
      if (summaryEl) {
        summaryEl.textContent = `${actCount} PLAYERS · ${rounds} ROUNDS · ${drafts} DRAFTS`;
      }

      const startBtn = container.querySelector('[data-act="start"]');
      if (startBtn) {
        startBtn.textContent =
          cur.modeRotation === 'vote_pool' ? 'PROCEED TO MODE VOTE' : 'START MATCH';
      }

      // Sync slot dropdowns & dimmed state in case sanitizer enforced min 2 players
      cur.players.forEach((slot, idx) => {
        const row = container.querySelector<HTMLElement>(`[data-slot-row="${idx}"]`);
        if (row) row.style.opacity = slot.input === 'off' ? '0.55' : '1';
        const sel = container.querySelector<HTMLSelectElement>(`[data-player-input="${idx}"]`);
        if (sel && sel.value !== slot.input) sel.value = slot.input;
      });
    };

    // Bind navigation
    container.querySelector('[data-act="back"]')?.addEventListener('click', () => {
      this.match.audio.playUiClick();
      this.match.goToMainMenu();
    });
    container.querySelector('[data-act="codex"]')?.addEventListener('click', () => {
      this.match.audio.playUiClick();
      this.match.goToCodex();
    });
    container.querySelector('[data-act="start"]')?.addEventListener('click', () => {
      this.match.audio.playCardReveal();
      this.match.startMatch();
    });

    // Player names (update silently in-place without losing input focus!)
    container.querySelectorAll<HTMLInputElement>('[data-player-name]').forEach((input) => {
      input.addEventListener('input', () => {
        const idx = Number(input.dataset.playerName) as PlayerId;
        const next = structuredClone(this.match.settings);
        next.players[idx].name = input.value;
        this.match.updateSettings(next, false);
      });
    });

    // Player input selectors (in-place!)
    container.querySelectorAll<HTMLSelectElement>('[data-player-input]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const idx = Number(sel.dataset.playerInput) as PlayerId;
        const next = structuredClone(this.match.settings);
        next.players[idx].input = sel.value as InputSlotType;
        this.match.audio.playUiClick();
        this.match.updateSettings(next, false);
        syncInPlace();
      });
    });

    // Game-styled sliders (silky-smooth continuous drag without re-rendering DOM!)
    container.querySelectorAll<HTMLInputElement>('[data-setting]').forEach((range) => {
      range.addEventListener('input', () => {
        const key = range.dataset.setting as 'picksPerPlayer' | 'roundTimerSeconds' | 'cardsPerDraft';
        const val = Number(range.value);
        const min = Number(range.min);
        const max = Number(range.max);
        range.style.setProperty('--slider-pct', sliderPct(val, min, max));

        const next = structuredClone(this.match.settings);
        next[key] = val;
        this.match.updateSettings(next, false);

        const valEl = container.querySelector(`[data-val="${key}"]`);
        if (valEl) {
          valEl.textContent = key === 'roundTimerSeconds' ? `${this.match.settings[key]}s` : String(this.match.settings[key]);
        }
        syncInPlace();
      });
    });

    // Toggle buttons (in-place!)
    container.querySelectorAll<HTMLElement>('[data-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.toggle!;
        const next = structuredClone(this.match.settings);
        if (key === 'cleanFirstRound') {
          next.cleanFirstRound = !next.cleanFirstRound;
          btn.textContent = next.cleanFirstRound ? 'ON' : 'OFF';
          btn.className = `btn btn-sm ${next.cleanFirstRound ? 'btn-green' : 'btn-white'}`;
        } else if (key === 'doubleFinalRoundPoints') {
          next.doubleFinalRoundPoints = !next.doubleFinalRoundPoints;
          btn.textContent = next.doubleFinalRoundPoints ? 'ON (2X)' : 'OFF';
          btn.className = `btn btn-sm ${next.doubleFinalRoundPoints ? 'btn-gold' : 'btn-white'}`;
        } else if (key === 'conflictPolicy') {
          next.conflictPolicy = next.conflictPolicy === 'BLOCK' ? 'REPLACE' : 'BLOCK';
          btn.textContent = next.conflictPolicy;
          btn.className = `btn btn-sm ${next.conflictPolicy === 'BLOCK' ? 'btn-coral' : 'btn-purple'}`;
        }
        this.match.audio.playUiClick();
        this.match.updateSettings(next, false);
        syncInPlace();
      });
    });

    // Mode & Map rotation dropdowns (in-place!)
    container.querySelectorAll<HTMLSelectElement>('[data-select]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const key = sel.dataset.select as 'modeRotation' | 'mapRotation';
        const next = structuredClone(this.match.settings);
        next[key] = sel.value;
        this.match.audio.playUiClick();
        this.match.updateSettings(next, false);
        syncInPlace();
      });
    });
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
