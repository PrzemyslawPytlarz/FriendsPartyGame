import { AudioManager } from '../core/AudioManager';
import { ContentRegistry } from '../core/ContentRegistry';
import {
  COSMETIC_HATS,
  getCosmeticHatName,
  sanitizeCosmeticHatId,
} from '../core/cosmetics';
import {
  localizeActionLabel,
  localizeCardDesc,
  localizeCardName,
  localizeCategory,
  localizeMapName,
  localizeModeName,
} from '../core/contentI18n';
import { t } from '../core/i18n';
import { formatKeyCode, formatMoveKeysSummary, inputBindings } from '../core/InputBindings';
import { getArenaSizeLabel } from '../core/MatchSettings';
import {
  CHAOS_CATEGORY_COLORS,
  getSlimeColor,
  getSlotPalette,
  MAX_PLAYERS,
  PlayerId,
  SLIME_COLORS,
} from '../core/types';
import { LobbyStationId } from '../match/LobbyWorld';
import { VOTES_PER_PLAYER } from '../match/ModeVotePool';
import { SerializedRoomState, WorldNetSnapshot } from '../net/NetProtocol';
import { ClientConnectionStatus, NetworkClient } from '../net/NetworkClient';
import { getCardIconSvg, getModeIconSvg } from './icons';
import { saveColorIndex, saveHatId, saveNickname } from './JoinRoomUI';
import { Wardrobe3DRenderer, WardrobePreviewEntry } from './Wardrobe3DRenderer';

const RANK_LABELS = ['1ST', '2ND', '3RD', '4TH'];

interface RemoteAbsorbState {
  playerId: PlayerId;
  prevScore: number;
  pointsAwarded: number;
  absorbedCount: number;
  orbTimings: number[];
  avatarEl: HTMLElement | null;
  ringEl: HTMLElement | null;
  scoreEl: HTMLElement | null;
  barEl: HTMLElement | null;
  cardEl: HTMLElement | null;
}

/**
 * Crisp native HTML/CSS UI overlay for remote full-screen /game/:CODE PCs.
 * Covers Connecting/Error, Guest Lobby, Remote Mode Vote, Remote Chaos Draft,
 * Live In-Round HUD, Animated Round End Point Absorption, and Match Summary.
 */
export class RemoteGameUI {
  private lastMarkupKey = '';
  private absorbStates: RemoteAbsorbState[] = [];
  private absorbElapsed = 0;
  private maxBarScore = 10;
  private openLobbyModal: 'none' | 'wardrobe' | 'settings' = 'none';
  private wardrobeTab: 'name' | 'color' | 'hat' = 'hat';
  private hatScrollTop = 0;
  private colorScrollTop = 0;
  private confirmLeave = false;
  private nearStation: LobbyStationId | null = null;
  private lastContainer: HTMLElement | null = null;
  private lastRoomState: SerializedRoomState | null = null;
  private lastRevealGulpKey = '';
  private readonly wardrobe3D = new Wardrobe3DRenderer();

  constructor(
    private readonly netClient: NetworkClient,
    private readonly registry: ContentRegistry,
    private readonly audio: AudioManager,
    private readonly onLeaveRoom: () => void,
    private readonly onRetry: () => void
  ) {}

  public reset(): void {
    this.lastMarkupKey = '';
    this.absorbStates = [];
    this.absorbElapsed = 0;
    this.openLobbyModal = 'none';
    this.confirmLeave = false;
    this.nearStation = null;
    this.wardrobe3D.unmount();
  }

  public invalidate(): void {
    this.lastMarkupKey = '';
  }

  public isLobbyModalOpen(): boolean {
    return this.openLobbyModal !== 'none' || this.confirmLeave;
  }

  public closeLobbyModal(): void {
    if (this.confirmLeave) {
      this.confirmLeave = false;
      this.lastMarkupKey = '';
      if (this.lastContainer && this.lastRoomState) {
        this.render(this.lastContainer, this.netClient.status, this.netClient.statusMessage, this.lastRoomState, null);
      }
      return;
    }
    if (this.openLobbyModal === 'none') return;
    this.openLobbyModal = 'none';
    this.wardrobe3D.unmount();
    this.lastMarkupKey = '';
    if (this.lastContainer && this.lastRoomState) {
      this.render(this.lastContainer, this.netClient.status, this.netClient.statusMessage, this.lastRoomState, null);
    }
  }

  public openLobbyStation(station: LobbyStationId): void {
    this.openLobbyModal = station;
    this.lastMarkupKey = '';
    this.audio.playUiClick();
    if (this.lastContainer && this.lastRoomState) {
      this.render(this.lastContainer, this.netClient.status, this.netClient.statusMessage, this.lastRoomState, null);
    }
  }

  public updateLobbyProximityPrompt(container: HTMLElement, near: LobbyStationId | null): void {
    if (near === this.nearStation) return;
    this.nearStation = near;
    const slot = container.querySelector<HTMLElement>('[data-remote-prompt-slot]');
    if (!slot) return;
    if (!near || this.openLobbyModal !== 'none') {
      slot.innerHTML = '';
      return;
    }
    const isSettings = near === 'settings';
    const actionKeyLabel = formatKeyCode(inputBindings.getLiveRef().keyboardP1.action);
    slot.innerHTML = `
      <button
        class="btn btn-md ${isSettings ? 'btn-cyan' : 'btn-gold'} lobby-interact-prompt"
        data-remote-open-near
      >
        [${actionKeyLabel}] ${isSettings ? t('lobby.settingsPc') : t('lobby.wardrobe')}
      </button>
    `;
    slot.querySelector('[data-remote-open-near]')?.addEventListener('click', () => {
      this.openLobbyStation(near);
    });
  }

  /**
   * Updates the ping badge text in-place so the 2.5s ping loop never
   * overwrites DOM or steals focus from the guest nickname input.
   */
  public updatePing(container: HTMLElement, pingMs: number): void {
    const el = container.querySelector('[data-remote-ping]');
    if (el) {
      el.textContent = `PING ${pingMs || '--'} ms`;
    }
  }

  public render(
    container: HTMLElement,
    status: ClientConnectionStatus,
    statusMessage: string,
    roomState: SerializedRoomState | null,
    worldSnapshot: WorldNetSnapshot | null
  ): void {
    if (status !== 'connected' || !roomState || this.netClient.assignedSlotId === null) {
      this.wardrobe3D.unmount();
      this.absorbStates = [];
      const key = `status:${status}:${statusMessage}`;
      if (key === this.lastMarkupKey) return;
      this.lastMarkupKey = key;

      const isBusy = status === 'connecting' || status === 'reconnecting';
      container.innerHTML = `
        <div class="screen">
          <div class="panel" style="max-width:440px; width:100%; text-align:center; display:flex; flex-direction:column; align-items:center; gap:12px;">
            ${isBusy ? `<div class="ctrl-spinner"></div>` : ''}
            <h2 style="margin:0; font-size:26px; font-weight:900;">
              ${
                status === 'reconnecting'
                  ? t('lobby.connecting')
                  : status === 'connecting'
                    ? t('ctrl.connectingTo', { code: this.netClient.roomCode })
                    : t('lobby.connectionLost')
              }
            </h2>
            <p style="margin:0; font-weight:800; color:var(--ink-muted);">${escapeHtml(
              statusMessage || t('lobby.waitingHost')
            )}</p>
            <div style="display:flex; gap:10px; margin-top:6px;">
              ${
                !isBusy
                  ? `<button class="btn btn-md btn-coral" data-remote-retry>${t('lobby.retry')}</button>`
                  : ''
              }
              <button class="btn btn-md btn-white" data-remote-leave>${t('pause.mainMenu')}</button>
            </div>
          </div>
        </div>
      `;
      container.querySelector('[data-remote-retry]')?.addEventListener('click', () => {
        this.audio.playUiClick();
        this.onRetry();
      });
      container.querySelector('[data-remote-leave]')?.addEventListener('click', () => {
        this.audio.playUiClick();
        this.onLeaveRoom();
      });
      return;
    }

    const mySlotId = this.netClient.assignedSlotId;

    this.lastContainer = container;
    this.lastRoomState = roomState;

    if (roomState.phase !== 'LOBBY') {
      this.openLobbyModal = 'none';
      this.confirmLeave = false;
      this.nearStation = null;
      if (
        roomState.phase !== 'CHAOS_DRAFT' &&
        roomState.phase !== 'ROUND_END' &&
        roomState.phase !== 'MATCH_SUMMARY'
      ) {
        this.wardrobe3D.unmount();
      }
    }

    if (roomState.phase !== 'ROUND_END') {
      this.absorbStates = [];
    }

    if (roomState.phase === 'LOBBY') {
      this.renderGuestLobby(container, roomState, mySlotId);
      return;
    }

    if (roomState.phase === 'MODE_VOTE') {
      this.renderRemoteModeVote(container, roomState, mySlotId);
      return;
    }

    if (roomState.phase === 'CHAOS_DRAFT') {
      this.renderRemoteChaosDraft(container, roomState, mySlotId);
      return;
    }

    if (roomState.phase === 'ROUND_INTRO' || roomState.phase === 'ROUND_ACTIVE') {
      this.renderRemoteHud(container, roomState, worldSnapshot, mySlotId);
      return;
    }

    if (roomState.phase === 'ROUND_END') {
      this.renderRemoteRoundEnd(container, roomState);
      return;
    }

    if (roomState.phase === 'MATCH_SUMMARY') {
      this.renderRemoteSummary(container, roomState);
    }
  }

  private renderGuestLobby(
    container: HTMLElement,
    room: SerializedRoomState,
    mySlotId: PlayerId
  ): void {
    const mySlot = room.settings.players[mySlotId];
    const myPal = getSlotPalette(mySlot, mySlotId);
    const activeSlots = room.settings.players.filter((s) => s.input !== 'off');

    const key = `lobby:${room.roomCode}:${this.openLobbyModal}:${this.wardrobeTab}:${this.confirmLeave}:${room.hostScreenOnly}:${JSON.stringify(room.settings)}:${JSON.stringify(
      room.remotePlayers.map((r) => [r.slotId, r.connected, r.kind])
    )}`;
    if (key === this.lastMarkupKey) return;
    this.lastMarkupKey = key;

    const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
    const wasEditingNick = activeEl instanceof HTMLInputElement && activeEl.id === 'guest-nick-input';
    const draftNickValue = wasEditingNick ? activeEl.value : (mySlot?.name ?? 'Player');
    const selStart = wasEditingNick ? activeEl.selectionStart : null;
    const selEnd = wasEditingNick ? activeEl.selectionEnd : null;

    const modeRotationLabel =
      room.settings.modeRotation === 'vote_pool'
        ? t('lobby.modeVotePool')
        : (() => {
            const m = this.registry.getMode(room.settings.modeRotation);
            return m ? localizeModeName(m) : room.settings.modeRotation;
          })();
    const mapRotationLabel =
      room.settings.mapRotation === 'liked_pool'
        ? t('lobby.likedMapsPool')
        : (() => {
            const m = this.registry.getMap(room.settings.mapRotation);
            return m ? localizeMapName(m) : room.settings.mapRotation;
          })();

    const actionKeyLabel = formatKeyCode(inputBindings.getLiveRef().keyboardP1.action);
    const promptHtml =
      this.nearStation && this.openLobbyModal === 'none'
        ? `
          <button
            class="btn btn-md ${this.nearStation === 'settings' ? 'btn-cyan' : 'btn-gold'} lobby-interact-prompt"
            data-remote-open-near
          >
            [${actionKeyLabel}] ${this.nearStation === 'settings' ? t('lobby.settingsPc') : t('lobby.wardrobe')}
          </button>
        `
        : '';

    let modalHtml = '';
    if (this.openLobbyModal === 'wardrobe') {
      const myColor = getSlimeColor(mySlot?.colorIndex, mySlotId);
      const myHat = sanitizeCosmeticHatId(mySlot?.hatId);
      const takenColors = new Set(
        room.settings.players
          .filter((p) => p.id !== mySlotId && p.input !== 'off')
          .map((p) => p.colorIndex ?? p.id)
      );
      const slimePreviewHtml = `
        <div class="wardrobe-preview-stage">
          <div class="wardrobe-slime-3d-box" data-wardrobe-slime="${myColor.hex}" data-wardrobe-slime-hat="${myHat}"></div>
          <div class="wardrobe-color-label">
            ${escapeHtml(mySlot?.name ?? myPal.label)} · ${myColor.name}${myHat !== 'none' ? ` · ${escapeHtml(getCosmeticHatName(myHat))}` : ''}
          </div>
        </div>
      `;

      let tabBodyHtml = '';
      if (this.wardrobeTab === 'name') {
        tabBodyHtml = `
          ${slimePreviewHtml}
          <div class="wardrobe-field">
            <label class="join-label" for="guest-nick-input">${t('lobby.yourName')}</label>
            <div style="display:flex; gap:8px;">
              <input
                id="guest-nick-input"
                class="lobby-input"
                style="font-size:17px; height:46px; text-align:center;"
                type="text"
                maxlength="16"
                value="${escapeHtml(draftNickValue)}"
              />
              <button class="btn btn-sm btn-cyan" data-guest-save-nick>${t('lobby.save')}</button>
            </div>
          </div>
        `;
      } else if (this.wardrobeTab === 'color') {
        tabBodyHtml = `
          ${slimePreviewHtml}
          <div class="wardrobe-field">
            <div class="wardrobe-color-scroll" data-wardrobe-color-scroll>
              <div class="wardrobe-swatches">
                ${SLIME_COLORS.map((c) => {
                  const isSelected = c.index === myColor.index;
                  const isTaken = takenColors.has(c.index);
                  return `
                    <button
                      class="color-swatch ${isSelected ? 'selected' : ''} ${isTaken ? 'taken' : ''}"
                      type="button"
                      style="background:${c.css};"
                      title="${c.name}${isTaken ? ` ${t('lobby.taken')}` : ''}"
                      data-guest-pick-color="${c.index}"
                      ${isTaken ? 'disabled' : ''}
                    >
                      ${isSelected ? 'OK' : isTaken ? 'X' : ''}
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          </div>
        `;
      } else {
        tabBodyHtml = `
          <div class="wardrobe-hat-scroll" data-wardrobe-scroll-clip>
            <div class="wardrobe-hat-grid-noscroll">
              ${COSMETIC_HATS.map((hat) => {
                const isSelected = hat.id === myHat;
                return `
                  <button
                    class="hat-choice-btn hat-choice-3d ${isSelected ? 'selected' : ''}"
                    type="button"
                    data-guest-pick-hat="${hat.id}"
                    title="${escapeHtml(getCosmeticHatName(hat.id))}"
                  >
                    ${
                      hat.id === 'none'
                        ? `<span class="hat-3d-viewport hat-none-icon" style="color:${hat.accent};">${hat.svg}</span>`
                        : `<span class="hat-3d-viewport" data-wardrobe-hat="${hat.id}"></span>`
                    }
                    <span class="hat-choice-name">${escapeHtml(getCosmeticHatName(hat.id))}</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        `;
      }

      modalHtml = `
        <div class="lobby-modal-backdrop" data-remote-modal-backdrop>
          <div class="panel lobby-modal-card lobby-modal-wardrobe">
            <div class="lobby-modal-header">
              <div style="display:flex; align-items:center; gap:10px;">
                <span class="mini-pill" style="background:#FFB703; font-size:12px;">${t('lobby.wardrobe')}</span>
                <h2 style="margin:0; font-size:21px; font-weight:900;">${t('lobby.playerSelect')}</h2>
              </div>
              <button class="btn btn-sm btn-white" data-remote-close-modal>${t('lobby.closeEsc')}</button>
            </div>

            <div class="wardrobe-tabs">
              <button class="tab-btn ${this.wardrobeTab === 'name' ? 'active' : ''}" data-guest-wardrobe-tab="name">
                ${t('lobby.yourName')}
              </button>
              <button class="tab-btn ${this.wardrobeTab === 'color' ? 'active' : ''}" data-guest-wardrobe-tab="color">
                ${t('lobby.slimeColor')}
              </button>
              <button class="tab-btn ${this.wardrobeTab === 'hat' ? 'active' : ''}" data-guest-wardrobe-tab="hat">
                ${t('lobby.slimeHat')} (${COSMETIC_HATS.length - 1})
              </button>
            </div>

            ${tabBodyHtml}
          </div>
        </div>
      `;
    } else if (this.openLobbyModal === 'settings') {
      modalHtml = `
        <div class="lobby-modal-backdrop" data-remote-modal-backdrop>
          <div class="panel lobby-modal-card lobby-modal-qr">
            <div class="lobby-modal-header">
              <div style="display:flex; align-items:center; gap:10px;">
                <span class="mini-pill" style="background:#00B4D8; color:#fff; font-size:12px;">${t('lobby.rulesReadOnly')}</span>
                <h2 style="margin:0; font-size:21px; font-weight:900;">${t('lobby.matchRules')}</h2>
              </div>
              <button class="btn btn-sm btn-white" data-remote-close-modal>${t('lobby.closeEsc')}</button>
            </div>
            <div class="setting-row"><span class="setting-label">${t('lobby.picksPerPlayer')}</span><strong>${room.settings.picksPerPlayer}</strong></div>
            <div class="setting-row"><span class="setting-label">${t('lobby.roundTimer')}</span><strong>${room.settings.roundTimerSeconds}s</strong></div>
            <div class="setting-row"><span class="setting-label">${t('lobby.modePool')}</span><strong>${escapeHtml(modeRotationLabel)}</strong></div>
            <div class="setting-row"><span class="setting-label">${t('lobby.mapPool')}</span><strong>${escapeHtml(mapRotationLabel)}</strong></div>
            <div class="setting-row"><span class="setting-label">${t('lobby.cardsPerDraft')}</span><strong>${room.settings.cardsPerDraft}</strong></div>
            <div class="setting-row"><span class="setting-label">${t('lobby.cleanFirstRound')}</span><strong>${room.settings.cleanFirstRound ? t('lobby.on') : t('lobby.off')}</strong></div>
            <div class="setting-row"><span class="setting-label">${t('lobby.conflictPolicy')}</span><strong>${room.settings.conflictPolicy === 'BLOCK' ? t('lobby.conflictBlock') : t('lobby.conflictReplace')}</strong></div>
            <div class="setting-row" style="border-bottom:none;"><span class="setting-label">${t('lobby.doubleFinal')}</span><strong>${room.settings.doubleFinalRoundPoints ? t('lobby.on2x') : t('lobby.off')}</strong></div>
          </div>
        </div>
      `;
    }

    const confirmLeaveHtml = this.confirmLeave
      ? `
        <div class="lobby-modal-backdrop lobby-confirm-backdrop" data-remote-confirm-backdrop>
          <div class="panel lobby-confirm-card">
            <h2 style="margin:0; font-size:24px; font-weight:900;">${t('pause.confirmLeaveTitle')}</h2>
            <p style="margin:0; font-size:14px; font-weight:700; color:var(--ink-muted); line-height:1.4;">
              ${t('pause.confirmLeaveBody')}
            </p>
            <div class="lobby-confirm-actions">
              <button class="btn btn-md btn-white" data-remote-confirm-cancel>${t('pause.confirmCancel')}</button>
              <button class="btn btn-md btn-coral" data-remote-confirm-yes>${t('pause.confirmYes')}</button>
            </div>
          </div>
        </div>
      `
      : '';

    container.innerHTML = `
      <div class="lobby-hud-layer">
        <div class="lobby-hud-top">
          <div class="lobby-hud-group">
            <span class="mini-pill" style="background:${myPal.css}; color:#fff; font-size:13px; padding:5px 12px;">
              ${t('lobby.you')} · ${escapeHtml(mySlot?.name ?? myPal.label)}
            </span>
          </div>

          <div class="lobby-hud-center-top">
            <span class="mini-pill" style="background:rgba(255,255,255,0.94); font-size:13px; padding:6px 14px;">
              ${t('lobby.waitingHost')}
            </span>
          </div>

          <div class="lobby-hud-group">
            <span class="mini-pill" data-remote-ping style="background:#DFF8FF; font-size:13px; padding:5px 10px;">
              PING ${this.netClient.pingMs || '--'} ms
            </span>
          </div>
        </div>

        <!-- Left-Center Vertical Player List -->
        <div class="lobby-players-panel">
          <div class="lobby-players-head">
            <span>${t('lobby.players')}</span>
            <span class="mini-pill" style="background:#FFE66D; font-size:12px; padding:2px 9px;">${activeSlots.length}/${MAX_PLAYERS}</span>
          </div>
          ${
            activeSlots.length > 4
              ? `<div class="mini-pill" style="background:#DFF8FF; font-size:11px; text-align:center;">${getArenaSizeLabel(activeSlots.length)}</div>`
              : ''
          }
          <div class="lobby-players-list">
            ${activeSlots
              .map((slot) => {
                const pal = getSlotPalette(slot);
                const rp = room.remotePlayers.find((r) => r.slotId === slot.id);
                const isMe = slot.id === mySlotId;
                const tag = rp
                  ? rp.kind === 'controller'
                    ? 'PHONE'
                    : 'PC'
                  : slot.input === 'bot'
                    ? 'BOT'
                    : 'HOST';
                return `
                  <div class="lobby-player-row ${isMe ? 'is-me' : ''}" style="${isMe ? `border-color:${pal.css};` : ''}">
                    <span class="lobby-roster-dot" style="background:${pal.css};"></span>
                    <span class="lobby-player-row-name">${escapeHtml(slot.name)}</span>
                    ${isMe ? `<span class="mini-pill" style="background:${pal.css}; color:#fff; font-size:10px; padding:1px 7px;">${t('lobby.you')}</span>` : ''}
                    <span class="lobby-roster-tag">${tag}</span>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>

        <div class="lobby-hud-bottom">
          <div></div>

          <div class="lobby-bottom-center">
            <div data-remote-prompt-slot>${promptHtml}</div>
          </div>

          <div class="lobby-quick-stations">
            <button class="btn btn-sm btn-cyan" data-remote-quick="settings">${t('lobby.settingsPc')}</button>
            <button class="btn btn-sm btn-gold" data-remote-quick="wardrobe">${t('lobby.wardrobe')}</button>
          </div>
        </div>
      </div>

      ${modalHtml}
      ${confirmLeaveHtml}
    `;

    const nickEl = container.querySelector<HTMLInputElement>('#guest-nick-input');
    if (wasEditingNick && nickEl) {
      nickEl.focus();
      if (selStart !== null && selEnd !== null) {
        nickEl.setSelectionRange(selStart, selEnd);
      }
    }

    const commitNick = () => {
      const val = (nickEl?.value || '').trim().slice(0, 16);
      if (val) {
        this.audio.playUiClick();
        saveNickname(val);
        this.netClient.sendLobbyUpdate({ name: val });
      }
    };

    container.querySelector('[data-guest-save-nick]')?.addEventListener('click', commitNick);
    nickEl?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitNick();
      }
    });
    container.querySelectorAll<HTMLButtonElement>('[data-guest-pick-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ci = Number(btn.dataset.guestPickColor);
        this.audio.playCardReveal();
        saveColorIndex(ci);
        this.netClient.sendLobbyUpdate({ colorIndex: ci });
      });
    });
    container.querySelectorAll<HTMLButtonElement>('[data-guest-wardrobe-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.wardrobeTab = (btn.dataset.guestWardrobeTab as 'name' | 'color' | 'hat') || 'hat';
        this.audio.playUiClick();
        this.lastMarkupKey = '';
        this.render(container, this.netClient.status, this.netClient.statusMessage, room, null);
      });
    });

    const hatScroll = container.querySelector<HTMLElement>('[data-wardrobe-scroll-clip]');
    if (hatScroll) {
      hatScroll.scrollTop = this.hatScrollTop;
      hatScroll.addEventListener('scroll', () => {
        this.hatScrollTop = hatScroll.scrollTop;
      });
    }
    const colorScroll = container.querySelector<HTMLElement>('[data-wardrobe-color-scroll]');
    if (colorScroll) {
      colorScroll.scrollTop = this.colorScrollTop;
      colorScroll.addEventListener('scroll', () => {
        this.colorScrollTop = colorScroll.scrollTop;
      });
    }

    if (this.openLobbyModal === 'wardrobe' && !this.confirmLeave) {
      const entries: WardrobePreviewEntry[] = [];
      const slimeEl = container.querySelector<HTMLElement>('[data-wardrobe-slime]');
      if (slimeEl) {
        entries.push({
          kind: 'slime',
          key: 'guest-wardrobe-slime',
          element: slimeEl,
          colorHex: Number(slimeEl.getAttribute('data-wardrobe-slime') || 0xff4757),
          hatId: sanitizeCosmeticHatId(slimeEl.getAttribute('data-wardrobe-slime-hat')),
        });
      }
      container.querySelectorAll<HTMLElement>('[data-wardrobe-hat]').forEach((el) => {
        const hatId = sanitizeCosmeticHatId(el.getAttribute('data-wardrobe-hat'));
        if (hatId !== 'none') entries.push({ kind: 'hat', key: `guest-hat:${hatId}`, element: el, hatId });
      });
      this.wardrobe3D.mount(entries);
    } else {
      this.wardrobe3D.unmount();
    }

    container.querySelectorAll<HTMLButtonElement>('[data-guest-pick-hat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hatId = sanitizeCosmeticHatId(btn.dataset.guestPickHat);
        this.audio.playCardReveal();
        saveHatId(hatId);
        this.netClient.sendLobbyUpdate({ hatId });
      });
    });
    container.querySelector('[data-remote-close-modal]')?.addEventListener('click', () => {
      this.audio.playUiClick();
      this.closeLobbyModal();
    });
    container.querySelector('[data-remote-modal-backdrop]')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) {
        this.audio.playUiClick();
        this.closeLobbyModal();
      }
    });
    container.querySelector('[data-remote-open-near]')?.addEventListener('click', () => {
      if (this.nearStation) this.openLobbyStation(this.nearStation);
    });
    container.querySelectorAll<HTMLElement>('[data-remote-quick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.openLobbyStation(btn.dataset.remoteQuick as LobbyStationId);
      });
    });
    container.querySelector('[data-remote-leave]')?.addEventListener('click', () => {
      this.audio.playUiClick();
      this.confirmLeave = true;
      this.lastMarkupKey = '';
      this.render(container, this.netClient.status, this.netClient.statusMessage, room, null);
    });
    const cancelLeave = () => {
      this.audio.playUiClick();
      this.confirmLeave = false;
      this.lastMarkupKey = '';
      this.render(container, this.netClient.status, this.netClient.statusMessage, room, null);
    };
    container.querySelector('[data-remote-confirm-cancel]')?.addEventListener('click', cancelLeave);
    container.querySelector('[data-remote-confirm-backdrop]')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) cancelLeave();
    });
    container.querySelector('[data-remote-confirm-yes]')?.addEventListener('click', () => {
      this.confirmLeave = false;
      this.audio.playUiClick();
      this.onLeaveRoom();
    });
  }

  private renderRemoteModeVote(
    container: HTMLElement,
    room: SerializedRoomState,
    mySlotId: PlayerId
  ): void {
    const mv = room.modeVote;
    if (!mv) return;
    const myPicks = mv.picksByPlayer[String(mySlotId)] ?? [];
    const remaining = Math.max(0, VOTES_PER_PLAYER - myPicks.length);
    const likedSet = new Set(mv.likedModesByPlayer[String(mySlotId)] ?? []);
    const activeSlots = room.settings.players.filter((s) => s.input !== 'off');

    const key = `vote:${JSON.stringify(mv.picksByPlayer)}:${JSON.stringify(mv.combinedCounts)}:${JSON.stringify(
      mv.likedModesByPlayer[String(mySlotId)] ?? []
    )}:${activeSlots.map((s) => s.name).join(',')}`;
    if (key === this.lastMarkupKey) return;
    this.lastMarkupKey = key;

    container.innerHTML = `
      <div class="screen screen-scroll">
        <div class="vote-shell">
          <div class="codex-header">
            <div>
              <h2 style="margin:0; font-size:24px; font-weight:900;">${t('vote.title')}</h2>
              <div style="font-size:13px; font-weight:800; color:var(--ink-muted);">
                ${
                  remaining > 0
                    ? t('vote.clientPickSub', { count: remaining })
                    : t('vote.clientLockedSub')
                }
              </div>
            </div>

            <div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px;">
              ${activeSlots
                .map((slot) => {
                  const pal = getSlotPalette(slot);
                  const picks = mv.picksByPlayer[String(slot.id)] ?? [];
                  const done = picks.length >= VOTES_PER_PLAYER;
                  const isMe = slot.id === mySlotId;
                  return `
                    <span
                      class="btn btn-sm"
                      style="background:${pal.css}; color:#fff; opacity:${done ? 0.72 : 1}; outline:${isMe ? '4px solid #FFB703' : 'none'}; cursor:default; pointer-events:none;"
                    >
                      ${escapeHtml(slot.name)}: ${picks.length}/${VOTES_PER_PLAYER}${done ? ` ${t('vote.done')}` : ''}
                    </span>
                  `;
                })
                .join('')}
              <button
                class="btn btn-sm btn-white"
                data-remote-vote-undo
                ${myPicks.length === 0 ? 'disabled style="opacity:0.5; cursor:not-allowed;"' : ''}
              >
                ${t('vote.undo')}
              </button>
            </div>
          </div>

          <div class="vote-grid">
            ${this.registry.modes
              .map((m) => {
                const isLiked = likedSet.size === 0 || likedSet.has(m.id);
                const voterColors: string[] = [];
                for (const slot of activeSlots) {
                  const css = getSlotPalette(slot).css;
                  const picks = mv.picksByPlayer[String(slot.id)] ?? [];
                  for (const pickedId of picks) {
                    if (pickedId === m.id) voterColors.push(css);
                  }
                }
                const blocked = !isLiked;
                const locked = remaining === 0;
                return `
                  <div
                    class="vote-tile ${blocked ? 'blocked-for-active' : ''} ${locked ? 'vote-locked' : ''}"
                    data-remote-vote="${m.id}"
                  >
                    ${
                      voterColors.length > 0
                        ? `<div class="vote-picks-dots">
                             ${voterColors
                               .map(
                                 (css) => `<span class="vote-pick-dot" style="background:${css};"></span>`
                               )
                               .join('')}
                           </div>`
                        : ''
                    }
                    <div class="svg-badge" style="width:44px; height:44px; min-width:44px; background:${m.accentColor};">
                      ${getModeIconSvg(m.id)}
                    </div>
                    <div style="font-size:13px; font-weight:900; line-height:1.15;">${localizeModeName(m)}</div>
                    <div class="mini-pill" style="font-size:10px; background:${m.actionSpec ? '#FFE66D' : '#E6FAF0'};">
                      ${blocked ? t('vote.unliked') : m.actionSpec ? localizeActionLabel(m.actionSpec.label) : t('vote.moveJump')}
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      </div>
    `;

    container.querySelectorAll<HTMLElement>('[data-remote-vote]').forEach((el) => {
      el.addEventListener('click', () => {
        const modeId = el.dataset.remoteVote;
        if (!modeId || remaining <= 0) return;
        if (likedSet.size > 0 && !likedSet.has(modeId)) {
          this.audio.playWarning();
          return;
        }
        this.audio.playCardReveal();
        this.netClient.sendVotePick(modeId);
      });
    });

    container.querySelector('[data-remote-vote-undo]')?.addEventListener('click', () => {
      if (myPicks.length > 0) {
        this.audio.playUiClick();
        this.netClient.sendVoteUndo();
      }
    });
  }

  private renderRemoteChaosDraft(
    container: HTMLElement,
    room: SerializedRoomState,
    mySlotId: PlayerId
  ): void {
    const ds = room.draft;
    if (!ds) return;
    const key = `draft:${JSON.stringify(ds)}:${room.activeCardIds.join(',')}:${room.settings.players
      .map((p) => p.name)
      .join(',')}`;
    if (key === this.lastMarkupKey) return;
    this.lastMarkupKey = key;

    const winnerSlot = room.settings.players[ds.winnerPlayerId];
    const winnerPal = getSlotPalette(winnerSlot, ds.winnerPlayerId);
    const isMyTurn = ds.stage === 'PICKING' && ds.winnerPlayerId === mySlotId;
    const activeCards = room.activeCardIds
      .map((id) => this.registry.getCard(id))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));

    const isLottery =
      ds.stage === 'LOTTERY_PAUSE' ||
      ds.stage === 'LOTTERY_SPIN' ||
      ds.stage === 'LOTTERY_REVEAL';

    let headline = t('draft.lotteryHeadline');
    if (ds.stage === 'LOTTERY_REVEAL') {
      headline = t('draft.revealHeadline', { name: `${winnerPal.label} ${winnerSlot.name}` });
    } else if (ds.stage === 'PICKING') {
      headline = isMyTurn
        ? t('draft.yourTurn', { count: ds.offeredCards.length })
        : t('draft.otherPicking', { name: `${winnerPal.label} ${winnerSlot.name}` });
    } else if (ds.stage === 'CARD_LOCKED') {
      const lockedOffer = ds.offeredCards[ds.lockedCardIndex];
      const lockedCard = lockedOffer ? this.registry.getCard(lockedOffer.cardId) : undefined;
      const lockedLabel = lockedCard ? localizeCardName(lockedCard) : ds.lockedCardName;
      headline = t('draft.lockedHeadline', { name: winnerSlot.name, card: lockedLabel });
    }

    const bannerBg =
      ds.stage === 'LOTTERY_PAUSE' || ds.stage === 'LOTTERY_SPIN'
        ? 'linear-gradient(90deg, #5352ed, #ffb703, #00b4d8)'
        : `linear-gradient(90deg, ${winnerPal.css}, #ffb703, #00b4d8)`;

    container.innerHTML = `
      <div class="screen screen-scroll draft-screen">
        <div class="draft-shell">
          <div class="draft-banner" style="background:${bannerBg};">
            ${escapeHtml(headline)}
          </div>

          ${
            isLottery
              ? `
                <div class="lottery-row ${ds.eligiblePlayerIds.length > 8 ? 'compact' : ''}">
                  ${ds.eligiblePlayerIds
                    .map((pid, idx) => {
                      const slot = room.settings.players[pid];
                      const pal = getSlotPalette(slot, pid);
                      const isSpinSpot =
                        ds.stage === 'LOTTERY_SPIN' && idx === ds.highlightedLotteryIndex;
                      const isWinner =
                        ds.stage === 'LOTTERY_REVEAL' && pid === ds.winnerPlayerId;
                      const isDimmed =
                        ds.stage === 'LOTTERY_REVEAL' && pid !== ds.winnerPlayerId;
                      return `
                        <div class="lottery-slime-card ${isSpinSpot ? 'spin-active' : ''} ${isWinner ? 'lottery-winner' : ''} ${isDimmed ? 'lottery-dimmed' : ''}">
                          <span class="mini-pill" style="background:${pal.css}; color:#fff; font-size:12px;">${pal.label}</span>
                          <div class="lottery-slime-wrap">
                            <div class="lottery-slime-3d-box" data-remote-lottery-slime-3d="${pid}"></div>
                          </div>
                          <div class="lottery-slime-name">${escapeHtml(slot?.name ?? pal.label)}</div>
                          ${isWinner ? `<div class="added-stamp">${t('draft.pickerBadge')}</div>` : ''}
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
                      const c = this.registry.getCard(offer.cardId);
                      if (!c) return '';
                      const cs = CHAOS_CATEGORY_COLORS[c.category];
                      const isLockedWinner =
                        ds.stage === 'CARD_LOCKED' && idx === ds.lockedCardIndex;
                      const isLockedDimmed =
                        ds.stage === 'CARD_LOCKED' && idx !== ds.lockedCardIndex;
                      const isHighlighted =
                        ds.stage === 'PICKING' &&
                        ds.highlightedCardIndex >= 0 &&
                        idx === ds.highlightedCardIndex;
                      const replacesNames = offer.replacesCardIds
                        .map((id) => {
                          const found = this.registry.getCard(id);
                          return found ? localizeCardName(found) : id;
                        })
                        .join(', ');
                      return `
                        <div
                          class="draft-card ${!isMyTurn ? 'not-pickable' : ''} ${isHighlighted ? 'highlighted' : ''} ${isLockedWinner ? 'locked-winner' : ''} ${isLockedDimmed ? 'locked-dimmed' : ''}"
                          data-remote-draft="${idx}"
                        >
                          ${isMyTurn ? `<span class="draft-hotkey">[${idx + 1}]</span>` : ''}
                          <div class="svg-badge" style="width:66px; height:66px; background:${cs.bg}; color:${cs.text};">
                            ${getCardIconSvg(c.id)}
                          </div>
                          <span class="mini-pill" style="background:${cs.bg}; color:${cs.text};">${localizeCategory(c.category)}</span>
                          <h3 class="card-title">${localizeCardName(c)}</h3>
                          <p class="card-desc">${localizeCardDesc(c)}</p>
                          ${
                            replacesNames
                              ? `<span class="mini-pill" style="background:#FFE3E6;">${t('draft.replaces', { names: escapeHtml(replacesNames) })}</span>`
                              : ''
                          }
                          ${isLockedWinner ? `<div class="added-stamp">${t('draft.addedBadge')}</div>` : ''}
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              `
          }

          <div class="draft-footer-bar">
            <div class="draft-stack-group">
              <span class="draft-stack-label">${t('draft.stackLabel', { count: activeCards.length })}</span>
              ${
                activeCards.length === 0
                  ? `<span class="draft-stack-empty">${t('draft.stackEmpty')}</span>`
                  : activeCards
                      .map((c) => {
                        const cs = CHAOS_CATEGORY_COLORS[c.category];
                        return `<span class="draft-stack-chip" style="background:${cs.bg}; color:${cs.text};">${getCardIconSvg(c.id)}<span>${localizeCardName(c)}</span></span>`;
                      })
                      .join('')
              }
            </div>
            ${
              ds.stage === 'PICKING' && !isMyTurn
                ? `<span class="draft-status-pill" style="background:#E6F7FF;"><span class="draft-status-dot" style="background:${winnerPal.css};"></span>${t('draft.waiting', { name: escapeHtml(winnerSlot.name.toUpperCase()) })}</span>`
                : ''
            }
          </div>
        </div>
      </div>
    `;

    if (isLottery) {
      const entries: WardrobePreviewEntry[] = [];
      ds.eligiblePlayerIds.forEach((pid) => {
        const el = container.querySelector<HTMLElement>(`[data-remote-lottery-slime-3d="${pid}"]`);
        if (!el) return;
        const slot = room.settings.players[pid];
        const pal = getSlotPalette(slot, pid);
        const isDimmed = ds.stage === 'LOTTERY_REVEAL' && pid !== ds.winnerPlayerId;
        entries.push({
          kind: 'slime',
          key: `remote-lottery:${pid}`,
          element: el,
          colorHex: pal.hex,
          colorCss: pal.css,
          hatId: sanitizeCosmeticHatId(slot?.hatId),
          excited: false,
          dimmed: isDimmed,
          spin: false,
        });
      });
      this.wardrobe3D.mount(entries);
      if (ds.stage === 'LOTTERY_REVEAL') {
        const revealKey = `${room.currentRoundIndex}:${ds.winnerPlayerId}:${ds.offeredCards.map((o) => o.cardId).join(',')}`;
        if (revealKey !== this.lastRevealGulpKey) {
          this.lastRevealGulpKey = revealKey;
          this.wardrobe3D.triggerGulp(`remote-lottery:${ds.winnerPlayerId}`);
        }
      } else {
        this.lastRevealGulpKey = '';
      }
    } else {
      this.lastRevealGulpKey = '';
      this.wardrobe3D.unmount();
    }

    if (isMyTurn) {
      container.querySelectorAll<HTMLElement>('[data-remote-draft]').forEach((el) => {
        el.addEventListener('click', () => {
          const idx = Number(el.dataset.remoteDraft ?? 0);
          this.audio.playCardLock();
          this.netClient.sendDraftPick(idx);
        });
      });
    }
  }

  private renderRemoteHud(
    container: HTMLElement,
    room: SerializedRoomState,
    snap: WorldNetSnapshot | null,
    mySlotId: PlayerId
  ): void {
    const mode = this.registry.getMode(room.currentModeId) ?? this.registry.modes[0];
    const hud = snap?.hud;
    const roundLabel = room.isSuddenDeath
      ? 'SUDDEN DEATH'
      : `R${room.currentRoundIndex}/${room.totalPlannedRounds}`;
    const timerSec = Math.ceil(snap?.timeRemaining ?? room.settings.roundTimerSeconds);
    const timerUrgent = timerSec <= 5 && room.phase === 'ROUND_ACTIVE';
    const me = snap?.players.find((p) => p.id === mySlotId);
    const myActionRatio = me?.actionCooldownRatio ?? hud?.actionCooldownRatio ?? 0;

    let topEventToastHtml = '';
    if (hud?.bannerText) {
      const isBig = room.phase === 'ROUND_INTRO' || hud.bannerText === 'GO!';
      topEventToastHtml = `
        <div class="hud-event-toast" style="background:${hud.bannerColor}; ${
          isBig ? 'font-size:34px; padding:10px 34px;' : ''
        }">
          ${escapeHtml(hud.bannerText)}
        </div>
      `;
    }

    const localizedAction = hud?.actionLabel ? localizeActionLabel(hud.actionLabel) : null;
    const actionPillHtml = localizedAction
      ? `<div class="hud-action-pill">
          ${escapeHtml(localizedAction)}
          ${
            myActionRatio > 0.02
              ? `<span style="margin-left:6px; font-size:15px; opacity:0.85;">${Math.round(
                  (1 - myActionRatio) * 100
                )}%</span>`
              : ''
          }
        </div>`
      : '';

    let standingsHtml = '';
    if (hud?.showStandings && hud.standings.length > 0) {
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
                      <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(entry.name)}</span>
                    </div>
                    <span style="color:var(--ink);">${escapeHtml(entry.displayValue)}</span>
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

    const activeCards = room.activeCardIds
      .map((id) => this.registry.getCard(id))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));

    const kb1 = inputBindings.getLiveRef().keyboardP1;
    const moveKey = formatMoveKeysSummary(kb1);
    const jumpKey = formatKeyCode(kb1.jump);
    const actionKey = formatKeyCode(kb1.action);
    const controlsParts: string[] = [];
    if (me?.role === 'pilot') {
      controlsParts.push(`<kbd>${moveKey}</kbd> ${t('hud.aim')}`);
    } else {
      controlsParts.push(`<kbd>${moveKey}</kbd> ${t('hud.move')}`);
      if (!room.activeCardIds.includes('no_jump')) {
        controlsParts.push(`<kbd>${jumpKey}</kbd> ${t('hud.jump')}`);
      }
    }
    if (localizedAction) {
      controlsParts.push(`<kbd>${actionKey}</kbd> ${escapeHtml(localizedAction)}`);
    }
    controlsParts.push(`<kbd>ESC</kbd> ${t('hud.pause')}`);
    const controlsHintHtml = `<div class="hud-controls-hint">${controlsParts.join('<span class="hud-ctrl-sep">·</span>')}</div>`;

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
          ${hud?.modeStatusText ? `<div class="hud-mode-status">${escapeHtml(hud.modeStatusText)}</div>` : ''}
          ${topEventToastHtml}
        </div>
        ${controlsHintHtml}
        ${standingsHtml}
      </div>
    `;

    if (html === this.lastMarkupKey) return;
    this.lastMarkupKey = html;
    container.innerHTML = html;
  }

  private renderRemoteRoundEnd(container: HTMLElement, room: SerializedRoomState): void {
    const outcome = room.lastRoundOutcome;
    if (!outcome) return;
    const key = `roundEnd:${room.currentRoundIndex}:${room.isSuddenDeath}:${JSON.stringify(outcome.placements)}`;
    if (key === this.lastMarkupKey) return;
    this.lastMarkupKey = key;

    this.absorbStates = [];
    this.absorbElapsed = Math.max(0, room.roundEndElapsed || 0);

    const winnerNames = outcome.winnerIds
      .map((id) => room.settings.players[id]?.name ?? `P${id + 1}`)
      .join(' & ');

    const isDoubled =
      !outcome.isSuddenDeath &&
      room.settings.doubleFinalRoundPoints &&
      room.currentRoundIndex >= room.totalPlannedRounds;

    const sorted = [...outcome.placements].sort((a, b) => a.rank - b.rank || a.playerId - b.playerId);

    let maxTotal = 6;
    for (const pl of sorted) {
      const target = room.matchScores[String(pl.playerId)] ?? pl.pointsAwarded;
      if (target > maxTotal) maxTotal = target;
    }
    this.maxBarScore = Math.max(6, maxTotal);

    container.innerHTML = `
      <div class="screen">
        <div class="round-end-stage">
          <div class="round-end-header">
            <div style="display:flex; justify-content:center; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
              <span class="mini-pill" style="background:var(--gold); font-size:12px; padding:4px 12px;">
                ${
                  outcome.isSuddenDeath
                    ? t('roundEnd.sdComplete')
                    : t('roundEnd.roundComplete', { cur: room.currentRoundIndex, total: room.totalPlannedRounds })
                }
              </span>
              ${
                isDoubled
                  ? `<span class="mini-pill" style="background:var(--coral); color:#fff; font-size:12px; padding:4px 12px;">${t('roundEnd.doubleFinal')}</span>`
                  : ''
              }
            </div>
            <h1 class="round-end-title">${winnerNames ? t('roundEnd.wins', { names: escapeHtml(winnerNames) }) : t('roundEnd.draw')}</h1>
            <div class="round-end-reason">${escapeHtml(outcome.reason)}</div>
          </div>

          <div class="absorb-players-row">
            ${sorted
              .map((pl) => {
                const slot = room.settings.players[pl.playerId];
                const pal = getSlotPalette(slot, pl.playerId);
                const prev = room.previousMatchScores[String(pl.playerId)] ?? 0;
                const rankLabel = RANK_LABELS[pl.rank - 1] ?? `${pl.rank}TH`;
                const startPct = Math.min(100, (prev / this.maxBarScore) * 100);

                const orbsHtml = Array.from({ length: pl.pointsAwarded }, (_, i) => {
                  const delay = (0.35 + i * 0.28).toFixed(2);
                  const startX = ((i % 2 === 0 ? -1 : 1) * (18 + (i % 3) * 14)).toFixed(0);
                  return `<div class="point-orb" style="--orb-delay:${delay}s; --orb-start-x:${startX}px;">+1</div>`;
                }).join('');

                return `
                  <div class="absorb-player-card ${pl.rank === 1 ? 'winner-card' : ''}" data-absorb-card="${pl.playerId}">
                    <div class="absorb-card-top">
                      <span class="rank-badge" style="background:${pl.rank === 1 ? '#FFB703' : '#E9EEFA'}; font-size:13px;">
                        ${rankLabel}
                      </span>
                      <span class="absorb-gain-pill" style="background:${pl.pointsAwarded > 0 ? '#2ED573' : '#E2E6F3'};">
                        ${pl.pointsAwarded > 0 ? `+${pl.pointsAwarded} ${t('roundEnd.pts')}` : `+0 ${t('roundEnd.pts')}`}
                      </span>
                    </div>

                    <div class="absorb-avatar-stage">
                      ${orbsHtml}
                      <div class="absorb-ring" data-absorb-ring="${pl.playerId}" style="border-color:${pal.css};"></div>
                      <div class="absorb-slime-3d-box" data-absorb-avatar="${pl.playerId}"></div>
                    </div>

                    <div class="absorb-player-name">${escapeHtml(slot?.name ?? pal.label)}</div>
                    <div class="absorb-total-score" data-absorb-score="${pl.playerId}" style="color:${pal.cssDark};">
                      ${prev} ${t('roundEnd.pts')}
                    </div>

                    <div class="pill-bar-track" style="height:14px;">
                      <div
                        class="pill-bar-fill"
                        data-absorb-bar="${pl.playerId}"
                        style="width:${startPct.toFixed(1)}%; background:${pal.css};"
                      ></div>
                    </div>

                    <div class="absorb-leader-slot" data-absorb-leader="${pl.playerId}"></div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      </div>
    `;

    const previewEntries: WardrobePreviewEntry[] = [];
    for (const pl of sorted) {
      const slot = room.settings.players[pl.playerId];
      const pal = getSlotPalette(slot, pl.playerId);
      const prev = room.previousMatchScores[String(pl.playerId)] ?? 0;
      const orbTimings = Array.from(
        { length: pl.pointsAwarded },
        (_, i) => 0.35 + i * 0.28 + 0.38
      );
      const avatarEl = container.querySelector<HTMLElement>(`[data-absorb-avatar="${pl.playerId}"]`);
      if (avatarEl) {
        previewEntries.push({
          kind: 'slime',
          key: `remote-absorb:${pl.playerId}`,
          element: avatarEl,
          colorHex: pal.hex,
          colorCss: pal.css,
          hatId: sanitizeCosmeticHatId(slot?.hatId),
          excited: false,
          spin: false,
        });
      }
      this.absorbStates.push({
        playerId: pl.playerId,
        prevScore: prev,
        pointsAwarded: pl.pointsAwarded,
        absorbedCount: 0,
        orbTimings,
        avatarEl,
        ringEl: container.querySelector(`[data-absorb-ring="${pl.playerId}"]`),
        scoreEl: container.querySelector(`[data-absorb-score="${pl.playerId}"]`),
        barEl: container.querySelector(`[data-absorb-bar="${pl.playerId}"]`),
        cardEl: container.querySelector(`[data-absorb-card="${pl.playerId}"]`),
      });
    }
    this.wardrobe3D.mount(previewEntries);

    this.tickRoundEnd(0);
  }

  /**
   * Advances the client-side point orb absorption animation at 60 FPS during ROUND_END.
   */
  public tickRoundEnd(dt: number): void {
    if (this.absorbStates.length === 0) return;
    this.absorbElapsed += dt;

    let anyChanged = false;
    for (const st of this.absorbStates) {
      while (
        st.absorbedCount < st.orbTimings.length &&
        this.absorbElapsed >= st.orbTimings[st.absorbedCount]
      ) {
        st.absorbedCount++;
        anyChanged = true;
        const currentScore = st.prevScore + st.absorbedCount;

        if (st.scoreEl) {
          st.scoreEl.textContent = `${currentScore} ${t('roundEnd.pts')}`;
          st.scoreEl.classList.remove('score-pop');
          void st.scoreEl.offsetWidth;
          st.scoreEl.classList.add('score-pop');
        }
        if (st.barEl) {
          const pct = Math.min(100, (currentScore / this.maxBarScore) * 100);
          st.barEl.style.width = `${pct.toFixed(1)}%`;
        }
        if (st.avatarEl) {
          this.wardrobe3D.triggerGulp(`remote-absorb:${st.playerId}`);
        }
        if (st.ringEl) {
          st.ringEl.classList.remove('ring-burst');
          void st.ringEl.offsetWidth;
          st.ringEl.classList.add('ring-burst');
        }
        if (dt > 0) {
          this.audio.playCoin();
        }
      }
    }

    if (anyChanged || this.absorbElapsed < 0.08) {
      let bestScore = -1;
      for (const st of this.absorbStates) {
        const cur = st.prevScore + st.absorbedCount;
        if (cur > bestScore) bestScore = cur;
      }
      for (const st of this.absorbStates) {
        const cur = st.prevScore + st.absorbedCount;
        const slotEl = st.cardEl?.querySelector(`[data-absorb-leader="${st.playerId}"]`);
        if (slotEl) {
          slotEl.innerHTML =
            bestScore > 0 && cur === bestScore
              ? `<span class="mini-pill" style="background:var(--gold); font-size:11px;">${t('roundEnd.leader')}</span>`
              : '';
        }
      }
    }
  }

  private renderRemoteSummary(container: HTMLElement, room: SerializedRoomState): void {
    const key = `summary:${JSON.stringify(room.matchScores)}:${room.activeCardIds.join(',')}:${this.confirmLeave}:${room.settings.players
      .filter((s) => s.input !== 'off')
      .map((s) => `${s.id}:${s.colorIndex}:${s.hatId}:${s.name}`)
      .join('|')}`;
    if (key === this.lastMarkupKey) return;
    this.lastMarkupKey = key;

    const sorted = room.settings.players
      .filter((s) => s.input !== 'off')
      .map((s) => ({ slot: s, pts: room.matchScores[String(s.id)] ?? 0 }))
      .sort((a, b) => b.pts - a.pts);

    const champ = sorted[0];
    const compact = sorted.length > 4;
    const activeCards = room.activeCardIds
      .map((id) => this.registry.getCard(id))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));

    const confirmLeaveHtml = this.confirmLeave
      ? `
        <div class="lobby-modal-backdrop lobby-confirm-backdrop" data-remote-confirm-backdrop>
          <div class="panel lobby-confirm-card">
            <h2 style="margin:0; font-size:24px; font-weight:900;">${t('pause.confirmLeaveTitle')}</h2>
            <p style="margin:0; font-size:14px; font-weight:700; color:var(--ink-muted); line-height:1.4;">
              ${t('pause.confirmLeaveBody')}
            </p>
            <div class="lobby-confirm-actions">
              <button class="btn btn-md btn-white" data-remote-confirm-cancel>${t('pause.confirmCancel')}</button>
              <button class="btn btn-md btn-coral" data-remote-confirm-yes>${t('pause.confirmYes')}</button>
            </div>
          </div>
        </div>
      `
      : '';

    container.innerHTML = `
      <div class="screen screen-scroll">
        <div class="panel summary-panel">
          <div class="mini-pill" style="background:var(--gold); font-size:13px; padding:5px 14px;">${t('summary.complete')}</div>
          <h1 style="margin:10px 0 8px; font-size:38px; font-weight:900;">
            ${t('summary.winsParty', { name: escapeHtml(champ?.slot.name ?? 'Champion') })}
          </h1>
          <div class="podium-grid ${compact ? 'compact' : ''}">
            ${sorted
              .map((entry, idx) => {
                const pal = getSlotPalette(entry.slot);
                const rankClass = idx === 0 ? 'rank-1' : idx === 1 ? 'rank-2' : idx === 2 ? 'rank-3' : '';
                return `
                  <div class="podium-card ${rankClass}">
                    <div class="podium-rank-row">
                      <span class="podium-rank-pill ${rankClass}">#${idx + 1}</span>
                      <span class="mini-pill" style="background:${pal.css}; color:#fff; font-size:11px;">${pal.label}</span>
                    </div>
                    <div class="podium-slime-wrap">
                      <div class="podium-slime-3d-box" data-remote-summary-slime="${entry.slot.id}"></div>
                    </div>
                    <div class="podium-name">${escapeHtml(entry.slot.name)}</div>
                    <div class="podium-pts" style="color:${pal.cssDark};">${entry.pts} ${t('roundEnd.pts')}</div>
                  </div>
                `;
              })
              .join('')}
          </div>
          ${
            activeCards.length > 0
              ? `
                <div class="tag-row" style="justify-content:center; margin:10px 0 14px;">
                  <strong style="font-size:13px;">${t('summary.finalStack', { count: activeCards.length })}</strong>
                  ${activeCards
                    .map((c) => {
                      const cs = CHAOS_CATEGORY_COLORS[c.category];
                      return `<span class="chaos-mini-pill" style="background:${cs.bg}; color:${cs.text};">${localizeCardName(c)}</span>`;
                    })
                    .join('')}
                </div>
              `
              : ''
          }
          <p style="font-weight:800; color:var(--ink-muted);">${t('summary.waitingHost')}</p>
          <button class="btn btn-md btn-white" data-remote-leave>${t('pause.leaveRoom')}</button>
        </div>
      </div>
      ${confirmLeaveHtml}
    `;

    const entries: WardrobePreviewEntry[] = [];
    for (const entry of sorted) {
      const el = container.querySelector<HTMLElement>(`[data-remote-summary-slime="${entry.slot.id}"]`);
      if (!el) continue;
      const pal = getSlotPalette(entry.slot);
      entries.push({
        kind: 'slime',
        key: `remote-summary:${entry.slot.id}`,
        element: el,
        colorHex: pal.hex,
        colorCss: pal.css,
        hatId: sanitizeCosmeticHatId(entry.slot.hatId),
        excited: false,
        spin: false,
      });
    }
    this.wardrobe3D.mount(entries);

    container.querySelector('[data-remote-leave]')?.addEventListener('click', () => {
      this.audio.playUiClick();
      this.confirmLeave = true;
      this.lastMarkupKey = '';
      this.render(container, this.netClient.status, this.netClient.statusMessage, room, null);
    });
    const cancelLeave = () => {
      this.audio.playUiClick();
      this.confirmLeave = false;
      this.lastMarkupKey = '';
      this.render(container, this.netClient.status, this.netClient.statusMessage, room, null);
    };
    container.querySelector('[data-remote-confirm-cancel]')?.addEventListener('click', cancelLeave);
    container.querySelector('[data-remote-confirm-backdrop]')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) cancelLeave();
    });
    container.querySelector('[data-remote-confirm-yes]')?.addEventListener('click', () => {
      this.confirmLeave = false;
      this.audio.playUiClick();
      this.onLeaveRoom();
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
