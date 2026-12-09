import { CodexPreferences } from '../core/CodexPreferences';
import { ConflictPolicy, ConflictTag, PlayerId } from '../core/types';
import { ChaosCardDefinition } from './BaseChaosCard';

export interface DraftOfferCard {
  card: ChaosCardDefinition;
  replacesCardIds: string[]; // Non-empty when conflictPolicy === 'REPLACE' and shares a tag
}

function shuffleArray<T>(arr: T[], rng: () => number = Math.random): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Manages the balanced bag-shuffle player draft turn queue, per-player Codex card
 * filtering, tag conflict resolution (BLOCK vs REPLACE), and permanent active stack.
 */
export class ChaosDraftManager {
  private readonly allCards: readonly ChaosCardDefinition[];
  private readonly cardById: Map<string, ChaosCardDefinition>;
  private turnQueue: PlayerId[] = [];
  private activeCardIds: string[] = [];

  constructor(allCards: readonly ChaosCardDefinition[]) {
    this.allCards = allCards;
    this.cardById = new Map(allCards.map((c) => [c.id, c]));
  }

  /**
   * Builds a balanced bag-shuffle turn queue where every active player appears
   * exactly `picksPerPlayer` times (1 shuffled bag per cycle so nobody gets starved).
   */
  public resetForMatch(
    activePlayerIds: readonly PlayerId[],
    picksPerPlayer: number,
    rng: () => number = Math.random
  ): void {
    this.activeCardIds = [];
    this.turnQueue = [];
    for (let cycle = 0; cycle < picksPerPlayer; cycle++) {
      const bag = shuffleArray([...activePlayerIds], rng);
      this.turnQueue.push(...bag);
    }
  }

  public getRemainingDrafts(): number {
    return this.turnQueue.length;
  }

  public getTurnQueueSnapshot(): readonly PlayerId[] {
    return [...this.turnQueue];
  }

  public popNextPicker(): PlayerId | null {
    return this.turnQueue.shift() ?? null;
  }

  public getActiveCardIds(): readonly string[] {
    return [...this.activeCardIds];
  }

  public getActiveCards(): ChaosCardDefinition[] {
    return this.activeCardIds
      .map((id) => this.cardById.get(id))
      .filter((c): c is ChaosCardDefinition => Boolean(c));
  }

  public setActiveCardIds(ids: readonly string[]): void {
    this.activeCardIds = [...ids];
  }

  /**
   * Returns IDs of currently active cards that share any conflict tag with `candidate`.
   */
  public findConflictingActiveCardIds(candidate: ChaosCardDefinition): string[] {
    if (candidate.conflictTags.length === 0) return [];
    const tagSet = new Set<ConflictTag>(candidate.conflictTags);
    const conflicts: string[] = [];
    for (const activeId of this.activeCardIds) {
      const active = this.cardById.get(activeId);
      if (!active) continue;
      if (active.conflictTags.some((t) => tagSet.has(t))) {
        conflicts.push(activeId);
      }
    }
    return conflicts;
  }

  /**
   * Deals up to `count` (default 5) Chaos Cards strictly from `pickerId`'s liked Codex pool,
   * never duplicating active cards and respecting BLOCK / REPLACE conflict policy.
   */
  public dealOfferForPlayer(
    pickerId: PlayerId,
    codex: CodexPreferences,
    count: number,
    conflictPolicy: ConflictPolicy,
    rng: () => number = Math.random
  ): DraftOfferCard[] {
    const allIds = this.allCards.map((c) => c.id);
    const likedIdSet = new Set(codex.getLikedIds(pickerId, 'cards', allIds));
    const activeSet = new Set(this.activeCardIds);

    const eligible: DraftOfferCard[] = [];
    for (const card of this.allCards) {
      if (!likedIdSet.has(card.id)) continue; // Strict personal liked pool
      if (activeSet.has(card.id)) continue; // Never duplicate active cards

      const conflicts = this.findConflictingActiveCardIds(card);
      if (conflictPolicy === 'BLOCK' && conflicts.length > 0) {
        continue;
      }
      eligible.push({
        card,
        replacesCardIds: conflictPolicy === 'REPLACE' ? conflicts : [],
      });
    }

    const shuffled = shuffleArray(eligible, rng);
    return shuffled.slice(0, Math.min(count, shuffled.length));
  }

  /**
   * Applies the chosen card permanently onto the active Chaos Stack.
   * Under REPLACE policy, removes any active cards sharing a conflict tag.
   */
  public lockInCard(
    cardId: string,
    conflictPolicy: ConflictPolicy
  ): { added: ChaosCardDefinition | null; replacedIds: string[] } {
    const card = this.cardById.get(cardId);
    if (!card) return { added: null, replacedIds: [] };
    if (this.activeCardIds.includes(cardId)) return { added: null, replacedIds: [] };

    const conflicts = this.findConflictingActiveCardIds(card);
    if (conflictPolicy === 'BLOCK' && conflicts.length > 0) {
      return { added: null, replacedIds: [] };
    }

    const replacedIds: string[] = [];
    if (conflictPolicy === 'REPLACE' && conflicts.length > 0) {
      const conflictSet = new Set(conflicts);
      this.activeCardIds = this.activeCardIds.filter((id) => {
        if (conflictSet.has(id)) {
          replacedIds.push(id);
          return false;
        }
        return true;
      });
    }

    this.activeCardIds.push(cardId);
    return { added: card, replacedIds };
  }
}
