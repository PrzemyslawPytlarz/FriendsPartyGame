import { MatchManager } from '../match/MatchManager';

export class MainMenuUI {
  constructor(
    private readonly match: MatchManager,
    private readonly onOpenDevPanel: () => void
  ) {}

  public render(container: HTMLElement): void {
    container.innerHTML = `
      <div class="screen">
        <div class="menu-card">
          <h1 class="game-logo">Chaos Cards<br/>Party</h1>
          <p class="game-tagline">20 Wild Modes · 12 3D Arenas · 40 Stackable Chaos Cards</p>

          <div class="menu-actions">
            <button class="btn btn-lg btn-coral" data-action="play">PLAY</button>
            <button class="btn btn-lg btn-cyan" data-action="codex">CHAOS CODEX</button>
            <button class="btn btn-lg btn-gold" data-action="dev">DEV SANDBOX (F1)</button>
          </div>

          <div class="tag-row" style="justify-content:center; margin-top:4px;">
            <span class="mini-pill">P1: WASD + SPACE + E</span>
            <span class="mini-pill">P2: ARROWS + / + R-SHIFT</span>
            <span class="mini-pill">GAMEPADS 1–4 + AI BOTS</span>
          </div>

          <div class="menu-footer">
            Built with Three.js (MIT) &amp; Rapier3D (Apache-2.0)
          </div>
        </div>
      </div>
    `;

    container.querySelector('[data-action="play"]')?.addEventListener('click', () => {
      this.match.audio.playUiClick();
      this.match.goToLobby();
    });
    container.querySelector('[data-action="codex"]')?.addEventListener('click', () => {
      this.match.audio.playUiClick();
      this.match.goToCodex();
    });
    container.querySelector('[data-action="dev"]')?.addEventListener('click', () => {
      this.match.audio.playUiClick();
      this.onOpenDevPanel();
    });
  }
}
