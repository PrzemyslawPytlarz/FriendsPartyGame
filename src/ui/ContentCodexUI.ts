import { CodexItemKind } from '../core/CodexPreferences';
import {
  CHAOS_CATEGORY_COLORS,
  ChaosCategory,
  PLAYER_PALETTES,
  PlayerId,
} from '../core/types';
import { MatchManager } from '../match/MatchManager';
import { DioramaPreviewRenderer } from './DioramaPreviewRenderer';
import { getCardIconSvg, getModeIconSvg } from './icons';

type CodexTab = 'modes' | 'maps' | 'cards';

const CARD_CATEGORIES: Array<'ALL' | ChaosCategory> = [
  'ALL',
  'PHYSICS',
  'MOVEMENT',
  'SIZE',
  'COMBAT',
  'HAZARD',
  'RULE',
  'CHAOS',
  'VISUAL',
];

export class ContentCodexUI {
  private activeTab: CodexTab = 'modes';
  private activeProfile: PlayerId = 0;
  private showLikedOnly = false;
  private cardCategory: 'ALL' | ChaosCategory = 'ALL';
  private dioramaRenderer = new DioramaPreviewRenderer();

  constructor(private readonly match: MatchManager) {}

  public unmount(): void {
    this.dioramaRenderer.unmount();
  }

  public render(container: HTMLElement): void {
    this.dioramaRenderer.unmount();

    const reg = this.match.registry;
    const codex = this.match.codex;
    const kind: CodexItemKind = this.activeTab;

    const likedModes = codex.getLikedCount(this.activeProfile, 'modes', reg.getAllModeIds());
    const likedMaps = codex.getLikedCount(this.activeProfile, 'maps', reg.getAllMapIds());
    const likedCards = codex.getLikedCount(this.activeProfile, 'cards', reg.getAllCardIds());

    container.innerHTML = `
      <div class="screen screen-scroll">
        <div class="codex-shell">
          <div class="codex-header">
            <div style="display:flex; align-items:center; gap:12px;">
              <button class="btn btn-sm btn-white" data-act="back">MENU</button>
              <h2 style="margin:0; font-size:24px; font-weight:900;">CHAOS CODEX</h2>
            </div>

            <div class="codex-tabs">
              <button class="tab-btn ${this.activeTab === 'modes' ? 'active' : ''}" data-tab="modes">
                GAME MODES (${likedModes}/${reg.modes.length})
              </button>
              <button class="tab-btn ${this.activeTab === 'maps' ? 'active' : ''}" data-tab="maps">
                ARENA MAPS (${likedMaps}/${reg.maps.length})
              </button>
              <button class="tab-btn ${this.activeTab === 'cards' ? 'active' : ''}" data-tab="cards">
                CHAOS CARDS (${likedCards}/${reg.cards.length})
              </button>
            </div>

            <div class="codex-profile-bar">
              <span style="font-size:12px; font-weight:900; color:var(--ink-muted);">PROFILE:</span>
              ${PLAYER_PALETTES.map(
                (p) => `
                  <button
                    class="profile-pill ${this.activeProfile === p.id ? 'active' : ''}"
                    style="background:${p.css};"
                    data-profile="${p.id}"
                  >${p.label}</button>
                `
              ).join('')}
            </div>
          </div>

          <div class="codex-header" style="padding:10px 16px;">
            <div class="codex-filter-bar">
              <button class="btn btn-sm btn-pink" data-act="like-all">LIKE ALL</button>
              <button class="btn btn-sm btn-white" data-act="clear-tab">CLEAR TAB</button>
              <button class="btn btn-sm btn-purple" data-act="copy-all">COPY TO ALL PLAYERS</button>
              <button class="btn btn-sm ${this.showLikedOnly ? 'btn-gold' : 'btn-white'}" data-act="toggle-filter">
                SHOW: ${this.showLikedOnly ? 'LIKED ONLY' : 'ALL'}
              </button>
            </div>

            ${
              this.activeTab === 'cards'
                ? `<div class="codex-filter-bar">
                    ${CARD_CATEGORIES.map(
                      (cat) => `
                        <button
                          class="btn btn-sm ${this.cardCategory === cat ? 'btn-dark' : 'btn-white'}"
                          data-cat="${cat}"
                        >${cat}</button>
                      `
                    ).join('')}
                  </div>`
                : `<div style="font-size:12px; font-weight:800; color:var(--ink-muted);">
                    ${
                      this.activeTab === 'maps'
                        ? 'Hover any 3D diorama to spin faster · Liked maps rotate during matches'
                        : 'Personal liked pools strictly filter Mode Vote & 5-Card Chaos Drafts'
                    }
                  </div>`
            }
          </div>

          <div class="codex-grid ${this.activeTab === 'maps' ? 'maps-grid' : ''}" id="codex-grid-body">
            ${this.renderGridBody()}
          </div>
        </div>
      </div>
    `;

    // Wire header actions
    container.querySelector('[data-act="back"]')?.addEventListener('click', () => {
      this.match.audio.playUiClick();
      this.unmount();
      this.match.goToMainMenu();
    });

    container.querySelectorAll<HTMLElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.match.audio.playUiClick();
        this.activeTab = btn.dataset.tab as CodexTab;
        this.render(container);
      });
    });

    container.querySelectorAll<HTMLElement>('[data-profile]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.match.audio.playUiClick();
        this.activeProfile = Number(btn.dataset.profile) as PlayerId;
        this.render(container);
      });
    });

    container.querySelector('[data-act="like-all"]')?.addEventListener('click', () => {
      this.match.audio.playUiClick();
      codex.likeAll(this.activeProfile, kind);
      this.render(container);
    });

    container.querySelector('[data-act="clear-tab"]')?.addEventListener('click', () => {
      this.match.audio.playUiClick();
      const allIds =
        kind === 'modes'
          ? reg.getAllModeIds()
          : kind === 'maps'
            ? reg.getAllMapIds()
            : reg.getAllCardIds();
      codex.clearTab(this.activeProfile, kind, allIds);
      this.render(container);
    });

    container.querySelector('[data-act="copy-all"]')?.addEventListener('click', () => {
      this.match.audio.playCardReveal();
      codex.copyProfileToAll(this.activeProfile);
      this.render(container);
    });

    container.querySelector('[data-act="toggle-filter"]')?.addEventListener('click', () => {
      this.match.audio.playUiClick();
      this.showLikedOnly = !this.showLikedOnly;
      this.render(container);
    });

    container.querySelectorAll<HTMLElement>('[data-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.match.audio.playUiClick();
        this.cardCategory = btn.dataset.cat as 'ALL' | ChaosCategory;
        this.render(container);
      });
    });

    // Wire individual card like toggles & live sandbox launch buttons
    container.querySelectorAll<HTMLElement>('[data-toggle-like]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.toggleLike!;
        this.match.audio.playUiClick();
        codex.toggleLiked(this.activeProfile, kind, id);
        this.render(container);
      });
    });

    container.querySelectorAll<HTMLElement>('[data-try-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.match.audio.playCardReveal();
        this.unmount();
        this.match.launchSandbox(btn.dataset.tryMode!, 'floating_courtyard', []);
      });
    });

    container.querySelectorAll<HTMLElement>('[data-try-map]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.match.audio.playCardReveal();
        this.unmount();
        this.match.launchSandbox('sumo_knockout', btn.dataset.tryMap!, []);
      });
    });

    container.querySelectorAll<HTMLElement>('[data-try-card]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.match.audio.playCardReveal();
        this.unmount();
        this.match.launchSandbox('sumo_knockout', 'floating_courtyard', [btn.dataset.tryCard!]);
      });
    });

    // Mount live spinning 3D diorama previews on the Maps tab!
    if (this.activeTab === 'maps') {
      const previewEntries: Array<{ element: HTMLElement; meta: (typeof reg.maps)[number] }> = [];
      container.querySelectorAll<HTMLElement>('[data-diorama-map]').forEach((el) => {
        const meta = reg.getMap(el.dataset.dioramaMap!);
        if (meta) previewEntries.push({ element: el, meta });
      });
      this.dioramaRenderer.mount(previewEntries);
    }
  }

  private renderGridBody(): string {
    const reg = this.match.registry;
    const codex = this.match.codex;

    if (this.activeTab === 'modes') {
      const list = reg.modes.filter(
        (m) => !this.showLikedOnly || codex.isLiked(this.activeProfile, 'modes', m.id)
      );
      return list
        .map((m) => {
          const liked = codex.isLiked(this.activeProfile, 'modes', m.id);
          const actionText = m.actionSpec ? `ACTION: ${m.actionSpec.label}` : 'MOVE + JUMP';
          return `
            <div class="showcase-card ${liked ? '' : 'unliked'}">
              <div class="showcase-top">
                <div class="svg-badge" style="background:${m.accentColor};">${getModeIconSvg(m.id)}</div>
                <div>
                  <h3 class="card-title">${m.name}</h3>
                  <div class="tag-row" style="margin-top:4px;">
                    <span class="mini-pill" style="background:${m.actionSpec ? '#FFB703' : '#E2F8EE'};">${actionText}</span>
                    ${m.showStandings ? `<span class="mini-pill" style="background:#D8F3FF;">LIVE SCORE</span>` : ''}
                  </div>
                </div>
              </div>
              <p class="card-desc">${m.description}<br/><span style="color:var(--ink);">${m.rulesSummary}</span></p>
              <div class="card-actions-row">
                <button class="like-toggle ${liked ? 'liked' : 'off'}" data-toggle-like="${m.id}">
                  ${liked ? 'LIKED' : 'OFF'}
                </button>
                <button class="btn btn-sm btn-green" data-try-mode="${m.id}">TEST LIVE →</button>
              </div>
            </div>
          `;
        })
        .join('');
    }

    if (this.activeTab === 'maps') {
      const list = reg.maps.filter(
        (m) => !this.showLikedOnly || codex.isLiked(this.activeProfile, 'maps', m.id)
      );
      return list
        .map((m) => {
          const liked = codex.isLiked(this.activeProfile, 'maps', m.id);
          return `
            <div class="showcase-card ${liked ? '' : 'unliked'}">
              <div class="diorama-viewport" data-diorama-map="${m.id}"></div>
              <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
                <h3 class="card-title">${m.name}</h3>
                <span class="mini-pill" style="background:${m.accentColor}; color:#fff;">3D LIVE</span>
              </div>
              <p class="card-desc">${m.description}</p>
              <div class="tag-row">
                ${m.features.map((f) => `<span class="mini-pill">${f}</span>`).join('')}
              </div>
              <div class="card-actions-row">
                <button class="like-toggle ${liked ? 'liked' : 'off'}" data-toggle-like="${m.id}">
                  ${liked ? 'LIKED' : 'OFF'}
                </button>
                <button class="btn btn-sm btn-cyan" data-try-map="${m.id}">EXPLORE →</button>
              </div>
            </div>
          `;
        })
        .join('');
    }

    // Chaos Cards (40)
    const list = reg.cards.filter((c) => {
      if (this.cardCategory !== 'ALL' && c.category !== this.cardCategory) return false;
      if (this.showLikedOnly && !codex.isLiked(this.activeProfile, 'cards', c.id)) return false;
      return true;
    });

    return list
      .map((c) => {
        const liked = codex.isLiked(this.activeProfile, 'cards', c.id);
        const catStyle = CHAOS_CATEGORY_COLORS[c.category];
        const num = `#${String(c.number).padStart(2, '0')}`;
        return `
          <div class="showcase-card ${liked ? '' : 'unliked'}">
            <div class="showcase-top">
              <div class="svg-badge" style="background:${catStyle.bg}; color:${catStyle.text};">${getCardIconSvg(c.id)}</div>
              <div style="flex:1;">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                  <span class="mini-pill" style="background:${catStyle.bg}; color:${catStyle.text};">${c.category}</span>
                  <span style="font-weight:900; font-size:12px; color:var(--ink-muted);">${num}</span>
                </div>
                <h3 class="card-title" style="margin-top:4px;">${c.name}</h3>
              </div>
            </div>
            <p class="card-desc">${c.description}</p>
            <div class="tag-row">
              ${
                c.conflictTags.length > 0
                  ? c.conflictTags
                      .map((t) => `<span class="mini-pill" style="background:#FFE3E6;">EXCLUDES ${t}</span>`)
                      .join('')
                  : `<span class="mini-pill" style="background:#E6FAF0;">STACKS FREELY</span>`
              }
            </div>
            <div class="card-actions-row">
              <button class="like-toggle ${liked ? 'liked' : 'off'}" data-toggle-like="${c.id}">
                ${liked ? 'LIKED' : 'OFF'}
              </button>
              <button class="btn btn-sm btn-gold" data-try-card="${c.id}">TRY →</button>
            </div>
          </div>
        `;
      })
      .join('');
  }
}
