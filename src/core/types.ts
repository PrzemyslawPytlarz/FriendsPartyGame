export type PlayerId = 0 | 1 | 2 | 3;

export type InputSlotType =
  | 'keyboard_p1'
  | 'keyboard_p2'
  | 'gamepad_0'
  | 'gamepad_1'
  | 'gamepad_2'
  | 'gamepad_3'
  | 'bot'
  | 'off';

export interface PlayerPalette {
  id: PlayerId;
  label: string;
  css: string;
  cssDark: string;
  cssLight: string;
  hex: number;
  accentHex: number;
}

export const PLAYER_PALETTES: readonly PlayerPalette[] = [
  {
    id: 0,
    label: 'P1',
    css: '#FF4757',
    cssDark: '#C82333',
    cssLight: '#FF8590',
    hex: 0xff4757,
    accentHex: 0xff9aa3,
  },
  {
    id: 1,
    label: 'P2',
    css: '#00B4D8',
    cssDark: '#007EA7',
    cssLight: '#6EE7FF',
    hex: 0x00b4d8,
    accentHex: 0x90e0ef,
  },
  {
    id: 2,
    label: 'P3',
    css: '#FFB703',
    cssDark: '#D98A00',
    cssLight: '#FFE066',
    hex: 0xffb703,
    accentHex: 0xffe66d,
  },
  {
    id: 3,
    label: 'P4',
    css: '#9B51E0',
    cssDark: '#6C2BB9',
    cssLight: '#D0A2FF',
    hex: 0x9b51e0,
    accentHex: 0xd5a6ff,
  },
] as const;

export interface PlayerSlotConfig {
  id: PlayerId;
  name: string;
  input: InputSlotType;
}

export type ChaosCategory =
  | 'PHYSICS'
  | 'MOVEMENT'
  | 'SIZE'
  | 'COMBAT'
  | 'HAZARD'
  | 'RULE'
  | 'CHAOS'
  | 'VISUAL';

export const CHAOS_CATEGORY_COLORS: Record<ChaosCategory, { bg: string; border: string; text: string }> = {
  PHYSICS: { bg: '#00B4D8', border: '#0077A8', text: '#FFFFFF' },
  MOVEMENT: { bg: '#2ED573', border: '#1B9A4F', text: '#0B2E19' },
  SIZE: { bg: '#FF9F1C', border: '#C97200', text: '#241400' },
  COMBAT: { bg: '#FF4757', border: '#C01E2E', text: '#FFFFFF' },
  HAZARD: { bg: '#FF6B35', border: '#BF3E0E', text: '#FFFFFF' },
  RULE: { bg: '#A55EEA', border: '#7331B5', text: '#FFFFFF' },
  CHAOS: { bg: '#FF2E93', border: '#BA0E63', text: '#FFFFFF' },
  VISUAL: { bg: '#5352ED', border: '#2E2DB5', text: '#FFFFFF' },
};

export type ConflictTag =
  | '#rule_move'
  | '#gravity'
  | '#speed'
  | '#size'
  | '#wind'
  | '#vortex'
  | '#time'
  | '#jump'
  | '#cooldown'
  | '#magnet'
  | '#stealth';

export type ConflictPolicy = 'BLOCK' | 'REPLACE';

export type GridModeType = 'none' | 'crumble7' | 'colorDrop6' | 'paint8';

export interface ActionSpec {
  label: string;
  cooldown: number;
  description: string;
  roleOnly?: string;
}

export interface StandingsEntry {
  playerId: PlayerId;
  name: string;
  color: string;
  score: number;
  maxScore: number;
  displayValue: string;
  alive: boolean;
  subtitle?: string;
}

export interface RoundPlacement {
  playerId: PlayerId;
  rank: number;
  pointsAwarded: number;
  score: number;
  survived: boolean;
}

export interface RoundOutcome {
  winnerIds: PlayerId[];
  placements: RoundPlacement[];
  reason: string;
  isSuddenDeath: boolean;
}

export type MatchPhase =
  | 'MAIN_MENU'
  | 'CODEX'
  | 'LOBBY'
  | 'MODE_VOTE'
  | 'ROUND_INTRO'
  | 'ROUND_ACTIVE'
  | 'ROUND_END'
  | 'CHAOS_DRAFT'
  | 'MATCH_SUMMARY';

export type DraftStage =
  | 'LOTTERY_PAUSE'
  | 'LOTTERY_SPIN'
  | 'LOTTERY_REVEAL'
  | 'PICKING'
  | 'CARD_LOCKED';

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface ArenaThemePalette {
  skyTop: number;
  skyBottom: number;
  fogColor: number;
  platformMain: number;
  platformTrim: number;
  platformAccent: number;
  ambientHex: number;
  sunHex: number;
}
