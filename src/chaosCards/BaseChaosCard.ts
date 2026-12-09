import { PlayerRuntimeView, RoundContext } from '../core/RoundContext';
import { ChaosCategory, ConflictTag, PlayerId } from '../core/types';
import { PlayerStats } from '../player/PlayerStats';

export interface ChaosCardDefinition {
  id: string;
  number: number; // Collector number 1..40
  name: string;
  category: ChaosCategory;
  description: string;
  conflictTags: ConflictTag[];
  create: () => BaseChaosCard;
}

export abstract class BaseChaosCard {
  public abstract readonly def: ChaosCardDefinition;

  public modifyPlayerStats(_stats: PlayerStats): void {
    // Override to modify static/base player stats for the round
  }

  public onRoundStart(_ctx: RoundContext): void {
    // Override for round-start setup
  }

  public onFixedUpdate(_ctx: RoundContext, _dt: number): void {
    // Override for continuous per-step effects
  }

  public onPlayerJump(_ctx: RoundContext, _player: PlayerRuntimeView): void {
    // Override for on-jump triggers (e.g. Jump Shockwave)
  }

  public onPlayerAction(_ctx: RoundContext, _player: PlayerRuntimeView): void {
    // Override for on-action triggers (e.g. Dash Mines — NEVER dashes!)
  }

  public onPlayerEliminated(
    _ctx: RoundContext,
    _victim: PlayerRuntimeView,
    _killerId?: PlayerId | null
  ): void {
    // Override for on-death triggers (e.g. Explosive Death, Vampire Growth)
  }

  public onRoundEnd(_ctx: RoundContext): void {
    // Override for teardown
  }
}

/**
 * Helper factory for compact, zero-boilerplate Chaos Card implementations.
 */
export function defineChaosCard(
  def: Omit<ChaosCardDefinition, 'create'>,
  hooks: {
    modifyPlayerStats?: (stats: PlayerStats) => void;
    onRoundStart?: (ctx: RoundContext, state: Record<string, number>) => void;
    onFixedUpdate?: (ctx: RoundContext, dt: number, state: Record<string, number>) => void;
    onPlayerJump?: (ctx: RoundContext, player: PlayerRuntimeView, state: Record<string, number>) => void;
    onPlayerAction?: (ctx: RoundContext, player: PlayerRuntimeView, state: Record<string, number>) => void;
    onPlayerEliminated?: (
      ctx: RoundContext,
      victim: PlayerRuntimeView,
      killerId: PlayerId | null | undefined,
      state: Record<string, number>
    ) => void;
    onRoundEnd?: (ctx: RoundContext, state: Record<string, number>) => void;
  }
): ChaosCardDefinition {
  const fullDef: ChaosCardDefinition = {
    ...def,
    create: () => new FunctionalChaosCard(fullDef, hooks),
  };
  return fullDef;
}

class FunctionalChaosCard extends BaseChaosCard {
  public readonly def: ChaosCardDefinition;
  private readonly state: Record<string, number> = {};
  private readonly hooks: Parameters<typeof defineChaosCard>[1];

  constructor(def: ChaosCardDefinition, hooks: Parameters<typeof defineChaosCard>[1]) {
    super();
    this.def = def;
    this.hooks = hooks;
  }

  public modifyPlayerStats(stats: PlayerStats): void {
    this.hooks.modifyPlayerStats?.(stats);
  }

  public onRoundStart(ctx: RoundContext): void {
    for (const k of Object.keys(this.state)) delete this.state[k];
    this.hooks.onRoundStart?.(ctx, this.state);
  }

  public onFixedUpdate(ctx: RoundContext, dt: number): void {
    this.hooks.onFixedUpdate?.(ctx, dt, this.state);
  }

  public onPlayerJump(ctx: RoundContext, player: PlayerRuntimeView): void {
    this.hooks.onPlayerJump?.(ctx, player, this.state);
  }

  public onPlayerAction(ctx: RoundContext, player: PlayerRuntimeView): void {
    this.hooks.onPlayerAction?.(ctx, player, this.state);
  }

  public onPlayerEliminated(
    ctx: RoundContext,
    victim: PlayerRuntimeView,
    killerId?: PlayerId | null
  ): void {
    this.hooks.onPlayerEliminated?.(ctx, victim, killerId, this.state);
  }

  public onRoundEnd(ctx: RoundContext): void {
    this.hooks.onRoundEnd?.(ctx, this.state);
  }
}
