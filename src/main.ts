import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { ArenaCamera } from './arena/ArenaCamera';
import { AudioManager } from './core/AudioManager';
import { CodexPreferences } from './core/CodexPreferences';
import { contentRegistry } from './core/ContentRegistry';
import { MatchManager } from './match/MatchManager';
import { InputProvider } from './player/InputProvider';
import { ChaosDraftUI } from './ui/ChaosDraftUI';
import { ContentCodexUI } from './ui/ContentCodexUI';
import { DevPanel } from './ui/DevPanel';
import { LobbyUI } from './ui/LobbyUI';
import { MainMenuUI } from './ui/MainMenuUI';
import { MatchSummaryUI } from './ui/MatchSummaryUI';
import { ModeVoteUI } from './ui/ModeVoteUI';
import { RoundEndUI } from './ui/RoundEndUI';
import { RoundHUD } from './ui/RoundHUD';
import './ui/styles.css';

async function bootstrap(): Promise<void> {
  await RAPIER.init();

  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const uiRoot = document.getElementById('ui-root') as HTMLElement;
  const devRoot = document.getElementById('dev-root') as HTMLElement;
  const muteBtn = document.getElementById('audio-mute-btn') as HTMLButtonElement | null;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const scene = new THREE.Scene();
  const arenaCamera = new ArenaCamera(window.innerWidth / window.innerHeight);

  const audio = new AudioManager();
  const codex = new CodexPreferences();
  const inputProvider = new InputProvider();
  inputProvider.attach();

  // Unlock Web Audio cleanly on first user interaction
  const unlockAudio = () => audio.unlock();
  window.addEventListener('pointerdown', unlockAudio, { once: true });
  window.addEventListener('keydown', unlockAudio, { once: true });

  const updateMuteLabel = (muted: boolean) => {
    if (muteBtn) {
      muteBtn.textContent = muted ? 'SFX OFF' : 'SFX ON';
    }
  };
  updateMuteLabel(audio.isMuted());
  audio.onMuteChange(updateMuteLabel);
  muteBtn?.addEventListener('click', () => audio.toggleMute());

  const match = new MatchManager(RAPIER, scene, arenaCamera, contentRegistry, codex, audio);

  const devPanel = new DevPanel(match, devRoot);
  const mainMenuUI = new MainMenuUI(match, () => devPanel.toggle());
  const codexUI = new ContentCodexUI(match);
  const lobbyUI = new LobbyUI(match);
  const modeVoteUI = new ModeVoteUI(match);
  const chaosDraftUI = new ChaosDraftUI(match);
  const roundHUD = new RoundHUD(match);
  const roundEndUI = new RoundEndUI(match);
  const summaryUI = new MatchSummaryUI(match);

  let renderedPhase = '';

  const renderUiForPhase = () => {
    if (renderedPhase === 'CODEX' && match.phase !== 'CODEX') {
      codexUI.unmount();
    }
    if (match.phase === 'MODE_VOTE' && renderedPhase !== 'MODE_VOTE') {
      modeVoteUI.resetCursors();
    }
    renderedPhase = match.phase;

    switch (match.phase) {
      case 'MAIN_MENU':
        mainMenuUI.render(uiRoot);
        break;
      case 'CODEX':
        codexUI.render(uiRoot);
        break;
      case 'LOBBY':
        lobbyUI.render(uiRoot);
        break;
      case 'MODE_VOTE':
        modeVoteUI.render(uiRoot);
        break;
      case 'CHAOS_DRAFT':
        chaosDraftUI.render(uiRoot);
        break;
      case 'ROUND_INTRO':
      case 'ROUND_ACTIVE':
        roundHUD.reset();
        roundHUD.renderLive(uiRoot);
        break;
      case 'ROUND_END':
        roundEndUI.render(uiRoot);
        break;
      case 'MATCH_SUMMARY':
        summaryUI.render(uiRoot);
        break;
    }
  };

  match.onStateChange(renderUiForPhase);
  renderUiForPhase();

  // Global hotkeys: F1 Dev Panel, [1]-[6] Chaos Draft card pick, Space/Enter skip draft animations
  inputProvider.onGlobalKeyDown((code) => {
    if (code === 'F1') {
      audio.playUiClick();
      devPanel.toggle();
      return;
    }
    if (code === 'Escape' && devPanel.isOpen()) {
      devPanel.close();
      return;
    }

    if (match.phase === 'CHAOS_DRAFT' && match.draftState) {
      const ds = match.draftState;
      if (code === 'Space' || code === 'Enter') {
        if (ds.stage !== 'PICKING') {
          match.skipCurrentTransition();
        }
      } else if (ds.stage === 'PICKING' && code.startsWith('Digit')) {
        const winnerSlot = match.settings.players[ds.winnerPlayerId];
        if (winnerSlot.input !== 'bot') {
          const num = Number(code.replace('Digit', ''));
          if (num >= 1 && num <= ds.offeredCards.length) {
            match.selectDraftCard(num - 1);
          }
        }
      }
    } else if (match.phase === 'ROUND_END' && (code === 'Space' || code === 'Enter')) {
      match.skipCurrentTransition();
    }
  });

  window.addEventListener('resize', () => {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    arenaCamera.setAspect(window.innerWidth / window.innerHeight);
  });

  // Expose debug handle cleanly on window for verification & diagnostics
  (window as unknown as { __CHAOS_PARTY__?: unknown }).__CHAOS_PARTY__ = {
    match,
    registry: contentRegistry,
    codex,
    devPanel,
  };

  let lastFrame = performance.now();
  const loop = (now: number) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000));
    lastFrame = now;

    if (match.phase === 'MODE_VOTE') {
      modeVoteUI.updateInputs(dt, inputProvider, uiRoot);
    }

    match.update(dt, inputProvider);

    if (match.phase === 'ROUND_INTRO' || match.phase === 'ROUND_ACTIVE') {
      roundHUD.renderLive(uiRoot);
    } else if (match.phase === 'ROUND_END') {
      roundEndUI.update(match.roundEndElapsed);
    }

    renderer.render(scene, arenaCamera.camera);
    requestAnimationFrame(loop);
  };

  requestAnimationFrame(loop);
}

void bootstrap();
