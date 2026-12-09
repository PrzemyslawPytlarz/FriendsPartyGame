import { PlayerRuntimeView, RoundContext } from '../core/RoundContext';
import { ActionSpec, GridModeType, PlayerId, StandingsEntry } from '../core/types';
import type { PlayerInputFrame } from '../player/InputProvider';

export interface ModeMetadata {
  id: string;
  name: string;
  description: string;
  rulesSummary: string;
  actionSpec: ActionSpec | null;
  showStandings: boolean;
  gridType: GridModeType;
  allowRespawn: boolean;
  isSumoMode?: boolean;
  accentColor: string;
  create: () => BaseGameMode;
}

export interface ModeEndCheck {
  ended: boolean;
  reason: string;
  /** Optional explicit winner IDs (for asymmetric modes like Boss Raid / Laser Commander) */
  explicitWinnerIds?: PlayerId[];
}

export abstract class BaseGameMode {
  public abstract readonly meta: ModeMetadata;
  protected eliminationOrder: PlayerId[] = [];

  public onStart(_ctx: RoundContext): void {
    this.eliminationOrder = [];
  }

  public abstract onFixedUpdate(
    ctx: RoundContext,
    dt: number,
    inputs: Map<PlayerId, PlayerInputFrame>
  ): void;

  /**
   * Called ONLY when the mode declares an actionSpec and the player pressed Action.
   * Returns true if the action fired (so cooldown should be applied).
   */
  public onPlayerAction(_ctx: RoundContext, _player: PlayerRuntimeView): boolean {
    return false;
  }

  public onPlayerCollision(
    _ctx: RoundContext,
    _a: PlayerRuntimeView,
    _b: PlayerRuntimeView
  ): void {
    // Optional per-mode contact behavior
  }

  public onPlayerEliminated(_ctx: RoundContext, victim: PlayerRuntimeView, _killerId?: PlayerId | null): void {
    if (!this.eliminationOrder.includes(victim.id)) {
      this.eliminationOrder.push(victim.id);
    }
  }

  public getStandings(ctx: RoundContext): StandingsEntry[] {
    const maxScore = Math.max(1, ...ctx.players.map((p) => p.score));
    return [...ctx.players]
      .sort((a, b) => b.score - a.score || Number(b.alive) - Number(a.alive))
      .map((p) => ({
        playerId: p.id,
        name: p.name,
        color: p.colorCss,
        score: p.score,
        maxScore,
        displayValue: String(Math.round(p.score)),
        alive: p.alive,
      }));
  }

  /**
   * Default Last-Survivor-Standing end check for elimination modes.
   */
  public checkRoundEnd(ctx: RoundContext): ModeEndCheck {
    const alive = ctx.getAlivePlayers();
    if (ctx.players.length > 1 && alive.length <= 1) {
      return {
        ended: true,
        reason: alive.length === 1 ? `${alive[0].name} is the last survivor!` : 'Everyone was eliminated!',
      };
    }
    if (ctx.timeRemaining <= 0) {
      return { ended: true, reason: 'Time is up!' };
    }
    return { ended: false, reason: '' };
  }

  /**
   * Builds final ranked ordering (rank 1 = best) when round ends.
   */
  public computeRankings(ctx: RoundContext, endCheck: ModeEndCheck): Array<{
    playerId: PlayerId;
    rank: number;
    score: number;
    survived: boolean;
  }> {
    if (endCheck.explicitWinnerIds && endCheck.explicitWinnerIds.length > 0) {
      const winnerSet = new Set(endCheck.explicitWinnerIds);
      return ctx.players.map((p) => ({
        playerId: p.id,
        rank: winnerSet.has(p.id) ? 1 : 2,
        score: p.score,
        survived: p.alive,
      }));
    }

    if (this.meta.showStandings) {
      const sorted = [...ctx.players].sort(
        (a, b) => b.score - a.score || Number(b.alive) - Number(a.alive)
      );
      let rank = 1;
      return sorted.map((p, idx) => {
        if (idx > 0 && sorted[idx - 1].score > p.score) {
          rank = idx + 1;
        }
        return {
          playerId: p.id,
          rank,
          score: p.score,
          survived: p.alive,
        };
      });
    }

    // Elimination ranking: alive first, then reverse elimination order
    const aliveIds = ctx.getAlivePlayers().map((p) => p.id);
    const deadReversed = [...this.eliminationOrder].reverse().filter((id) => !aliveIds.includes(id));
    const ordered = [...aliveIds, ...deadReversed];
    for (const p of ctx.players) {
      if (!ordered.includes(p.id)) ordered.push(p.id);
    }

    return ordered.map((pid, idx) => {
      const p = ctx.getPlayer(pid)!;
      // All surviving players share rank 1 on timeout
      const rank = p.alive ? 1 : idx + 1;
      return {
        playerId: pid,
        rank,
        score: p.score,
        survived: p.alive,
      };
    });
  }

  public dispose(_ctx: RoundContext): void {
    // Cleanup any mode-created meshes
  }
}
