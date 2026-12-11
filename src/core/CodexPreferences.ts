import { MAX_PLAYERS, PlayerId } from './types';

export type CodexItemKind = 'modes' | 'maps' | 'cards';

export interface SerializedCodexProfile {
  unlikedModes: string[];
  unlikedMaps: string[];
  unlikedCards: string[];
}

interface SerializedCodexData {
  version: number;
  profiles: Record<string, SerializedCodexProfile>;
}

const STORAGE_KEY = 'chaos_cards_party_codex_v1';

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getSafeStorage(customStorage?: StorageLike): StorageLike | null {
  if (customStorage) return customStorage;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Tracks per-player (P1-P4) liked pools for Modes, Maps, and Chaos Cards.
 * Internally stores unliked IDs so newly added content defaults to LIKED automatically.
 */
export class CodexPreferences {
  private unliked: Map<PlayerId, Record<CodexItemKind, Set<string>>> = new Map();
  private remoteOverrides: Map<PlayerId, Record<CodexItemKind, Set<string>>> = new Map();
  private storage: StorageLike | null;
  private listeners: Set<() => void> = new Set();

  constructor(customStorage?: StorageLike) {
    this.storage = getSafeStorage(customStorage);
    for (let pid = 0; pid < MAX_PLAYERS; pid++) {
      this.unliked.set(pid, { modes: new Set(), maps: new Set(), cards: new Set() });
    }
    this.load();
  }

  private getLocalBucket(playerId: PlayerId): Record<CodexItemKind, Set<string>> {
    let bucket = this.unliked.get(playerId);
    if (!bucket) {
      bucket = { modes: new Set(), maps: new Set(), cards: new Set() };
      this.unliked.set(playerId, bucket);
    }
    return bucket;
  }

  public onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    this.save();
    for (const fn of this.listeners) fn();
  }

  public exportProfile(playerId: PlayerId): SerializedCodexProfile {
    const src = this.getLocalBucket(playerId);
    return {
      unlikedModes: [...src.modes],
      unlikedMaps: [...src.maps],
      unlikedCards: [...src.cards],
    };
  }

  public setRemoteProfileOverride(playerId: PlayerId, profile: SerializedCodexProfile): void {
    this.remoteOverrides.set(playerId, {
      modes: new Set(Array.isArray(profile.unlikedModes) ? profile.unlikedModes : []),
      maps: new Set(Array.isArray(profile.unlikedMaps) ? profile.unlikedMaps : []),
      cards: new Set(Array.isArray(profile.unlikedCards) ? profile.unlikedCards : []),
    });
  }

  public clearRemoteProfileOverride(playerId: PlayerId): void {
    this.remoteOverrides.delete(playerId);
  }

  public clearAllRemoteOverrides(): void {
    this.remoteOverrides.clear();
  }

  private getEffectiveUnliked(playerId: PlayerId, kind: CodexItemKind): Set<string> {
    const override = this.remoteOverrides.get(playerId);
    return override ? override[kind] : this.getLocalBucket(playerId)[kind];
  }

  public isLiked(playerId: PlayerId, kind: CodexItemKind, id: string): boolean {
    return !this.getEffectiveUnliked(playerId, kind).has(id);
  }

  public setLiked(playerId: PlayerId, kind: CodexItemKind, id: string, liked: boolean): void {
    const set = this.getLocalBucket(playerId)[kind];
    if (liked) {
      set.delete(id);
    } else {
      set.add(id);
    }
    this.emit();
  }

  public toggleLiked(playerId: PlayerId, kind: CodexItemKind, id: string): boolean {
    const next = !this.isLiked(playerId, kind, id);
    this.setLiked(playerId, kind, id, next);
    return next;
  }

  public likeAll(playerId: PlayerId, kind: CodexItemKind): void {
    this.getLocalBucket(playerId)[kind].clear();
    this.emit();
  }

  public clearTab(playerId: PlayerId, kind: CodexItemKind, allIds: readonly string[]): void {
    const set = this.getLocalBucket(playerId)[kind];
    set.clear();
    for (const id of allIds) {
      set.add(id);
    }
    this.emit();
  }

  public copyProfileToAll(sourcePlayerId: PlayerId): void {
    const source = this.getLocalBucket(sourcePlayerId);
    for (let pid = 0; pid < MAX_PLAYERS; pid++) {
      if (pid === sourcePlayerId) continue;
      const dst = this.getLocalBucket(pid);
      dst.modes = new Set(source.modes);
      dst.maps = new Set(source.maps);
      dst.cards = new Set(source.cards);
    }
    this.emit();
  }

  /**
   * Strictly returns only the IDs liked by the given player.
   */
  public getLikedIds(playerId: PlayerId, kind: CodexItemKind, allIds: readonly string[]): string[] {
    const unlikedSet = this.getEffectiveUnliked(playerId, kind);
    return allIds.filter((id) => !unlikedSet.has(id));
  }

  public getLikedCount(playerId: PlayerId, kind: CodexItemKind, allIds: readonly string[]): number {
    return this.getLikedIds(playerId, kind, allIds).length;
  }

  /**
   * Returns the union of liked maps across active human players (or active players if all bots).
   */
  public getActiveLikedMaps(
    humanPlayerIds: readonly PlayerId[],
    fallbackPlayerIds: readonly PlayerId[],
    allMapIds: readonly string[]
  ): string[] {
    const poolPlayers = humanPlayerIds.length > 0 ? humanPlayerIds : fallbackPlayerIds;
    const likedSet = new Set<string>();
    for (const pid of poolPlayers) {
      for (const mapId of this.getLikedIds(pid, 'maps', allMapIds)) {
        likedSet.add(mapId);
      }
    }
    const result = allMapIds.filter((id) => likedSet.has(id));
    return result.length > 0 ? result : [...allMapIds];
  }

  public resetAll(): void {
    for (const bucket of this.unliked.values()) {
      bucket.modes.clear();
      bucket.maps.clear();
      bucket.cards.clear();
    }
    this.emit();
  }

  private save(): void {
    if (!this.storage) return;
    try {
      const payload: SerializedCodexData = {
        version: 1,
        profiles: {},
      };
      for (const pid of [0, 1, 2, 3] as PlayerId[]) {
        const b = this.getLocalBucket(pid);
        payload.profiles[String(pid)] = {
          unlikedModes: [...b.modes],
          unlikedMaps: [...b.maps],
          unlikedCards: [...b.cards],
        };
      }
      this.storage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota / storage access errors
    }
  }

  private load(): void {
    if (!this.storage) return;
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<SerializedCodexData>;
      if (!parsed || typeof parsed !== 'object' || !parsed.profiles) return;
      for (const pid of [0, 1, 2, 3] as PlayerId[]) {
        const prof = parsed.profiles[String(pid)];
        if (!prof) continue;
        const b = this.getLocalBucket(pid);
        b.modes = new Set(Array.isArray(prof.unlikedModes) ? prof.unlikedModes : []);
        b.maps = new Set(Array.isArray(prof.unlikedMaps) ? prof.unlikedMaps : []);
        b.cards = new Set(Array.isArray(prof.unlikedCards) ? prof.unlikedCards : []);
      }
    } catch {
      // Corrupted storage falls back to defaults
    }
  }
}
