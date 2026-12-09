import { ConflictPolicy, PlayerId, PlayerSlotConfig, RoundPlacement } from './types';

export interface MatchSettings {
  players: [PlayerSlotConfig, PlayerSlotConfig, PlayerSlotConfig, PlayerSlotConfig];
  picksPerPlayer: number; // 1..4 (default 2)
  cleanFirstRound: boolean; // default true
  roundTimerSeconds: number; // 15..60 (hard max 60)
  cardsPerDraft: number; // 3..6 (default 5)
  conflictPolicy: ConflictPolicy; // 'BLOCK' | 'REPLACE'
  doubleFinalRoundPoints: boolean; // default true
  modeRotation: 'vote_pool' | string; // 'vote_pool' or locked mode id
  mapRotation: 'liked_pool' | string; // 'liked_pool' or locked map id
}

export const MIN_PICKS_PER_PLAYER = 1;
export const MAX_PICKS_PER_PLAYER = 4;
export const MIN_ROUND_TIMER = 15;
export const MAX_ROUND_TIMER = 60;
export const MIN_CARDS_PER_DRAFT = 3;
export const MAX_CARDS_PER_DRAFT = 6;

export function createDefaultMatchSettings(): MatchSettings {
  return {
    players: [
      { id: 0, name: 'Player 1', input: 'keyboard_p1' },
      { id: 1, name: 'Bot Nova', input: 'bot' },
      { id: 2, name: 'Bot Sunny', input: 'bot' },
      { id: 3, name: 'Bot Spark', input: 'bot' },
    ],
    picksPerPlayer: 2,
    cleanFirstRound: true,
    roundTimerSeconds: 40,
    cardsPerDraft: 5,
    conflictPolicy: 'BLOCK',
    doubleFinalRoundPoints: true,
    modeRotation: 'vote_pool',
    mapRotation: 'liked_pool',
  };
}

export function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function sanitizeMatchSettings(settings: MatchSettings): MatchSettings {
  const sanitizedPlayers = settings.players.map((slot, index) => ({
    id: index as PlayerId,
    name: (slot.name || `Player ${index + 1}`).trim().slice(0, 16) || `Player ${index + 1}`,
    input: slot.input,
  })) as [PlayerSlotConfig, PlayerSlotConfig, PlayerSlotConfig, PlayerSlotConfig];

  // Ensure at least 2 active players exist
  const activeCount = sanitizedPlayers.filter((p) => p.input !== 'off').length;
  if (activeCount < 2) {
    if (sanitizedPlayers[0].input === 'off') sanitizedPlayers[0].input = 'keyboard_p1';
    if (sanitizedPlayers[1].input === 'off') sanitizedPlayers[1].input = 'bot';
  }

  return {
    players: sanitizedPlayers,
    picksPerPlayer: clampInt(settings.picksPerPlayer, MIN_PICKS_PER_PLAYER, MAX_PICKS_PER_PLAYER),
    cleanFirstRound: Boolean(settings.cleanFirstRound),
    roundTimerSeconds: clampInt(settings.roundTimerSeconds, MIN_ROUND_TIMER, MAX_ROUND_TIMER),
    cardsPerDraft: clampInt(settings.cardsPerDraft, MIN_CARDS_PER_DRAFT, MAX_CARDS_PER_DRAFT),
    conflictPolicy: settings.conflictPolicy === 'REPLACE' ? 'REPLACE' : 'BLOCK',
    doubleFinalRoundPoints: Boolean(settings.doubleFinalRoundPoints),
    modeRotation: settings.modeRotation || 'vote_pool',
    mapRotation: settings.mapRotation || 'liked_pool',
  };
}

export function getActivePlayerSlots(settings: MatchSettings): PlayerSlotConfig[] {
  return settings.players.filter((p) => p.input !== 'off');
}

export function getActiveHumanIds(settings: MatchSettings): PlayerId[] {
  return settings.players
    .filter((p) => p.input !== 'off' && p.input !== 'bot')
    .map((p) => p.id);
}

export function getTotalPlannedRounds(settings: MatchSettings): number {
  const activeCount = Math.max(2, getActivePlayerSlots(settings).length);
  return activeCount * settings.picksPerPlayer + (settings.cleanFirstRound ? 1 : 0);
}

const BASE_RANK_POINTS = [3, 2, 1, 0] as const;

export function awardPlacementPoints(
  rankedEntries: Array<{ playerId: PlayerId; rank: number; score: number; survived: boolean }>,
  isFinalRound: boolean,
  doubleFinalRoundPoints: boolean
): RoundPlacement[] {
  const multiplier = isFinalRound && doubleFinalRoundPoints ? 2 : 1;
  return rankedEntries.map((entry) => {
    const idx = Math.max(0, Math.min(BASE_RANK_POINTS.length - 1, entry.rank - 1));
    const basePoints = BASE_RANK_POINTS[idx];
    return {
      playerId: entry.playerId,
      rank: entry.rank,
      pointsAwarded: basePoints * multiplier,
      score: entry.score,
      survived: entry.survived,
    };
  });
}
