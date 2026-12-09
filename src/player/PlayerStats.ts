export const BASE_WALK_SPEED = 3.05; // m/s on 15x15m arena (deliberate, readable, non-twitchy)
export const MAX_EXTERNAL_VELOCITY = 2.0; // Strictly weaker than BASE_WALK_SPEED
export const BASE_GRAVITY = 22.0;
export const BASE_JUMP_VELOCITY = 10.29; // sqrt(1.5) * 8.4 -> exact 1.5x default jump height (~2.41m)
export const COYOTE_TIME = 0.12;
export const JUMP_BUFFER_TIME = 0.12;

export const NORMAL_CHARACTER_SCALE = 0.6;
export const TINY_SCALE_MULTIPLIER = 0.6; // 0.60x of normal
export const GIANT_SCALE_MULTIPLIER = 1.67; // 1.67x of normal

// 1:1 tight hitbox matching the plump 3D softbody slime (~0.86m wide x ~1.00m tall)
export const BASE_COLLIDER_RADIUS = 0.43;
export const BASE_COLLIDER_HALF_HEIGHT = 0.07;

export interface PlayerStats {
  walkSpeed: number;
  accelGround: number;
  decelGround: number;
  accelAir: number;
  turnaroundBoost: number;
  jumpVelocity: number;
  gravityScale: number;
  scaleMultiplier: number;
  knockbackTakenMultiplier: number;
  knockbackDealtMultiplier: number;
  cooldownMultiplier: number;
  maxAirJumps: number; // 0 = single jump, 1 = double jump, 99 = flappy
  canJump: boolean;
  iceSlippery: boolean;
  noBrakes: boolean;
  invertedControls: boolean;
  superTrampoline: boolean;
  startBubbleShield: boolean;
  glassCannon: boolean;
  stealthSprint: boolean;
  camoFreeze: boolean;
}

export function createBasePlayerStats(): PlayerStats {
  return {
    walkSpeed: BASE_WALK_SPEED,
    accelGround: 38,
    decelGround: 44,
    accelAir: 22,
    turnaroundBoost: 1.8,
    jumpVelocity: BASE_JUMP_VELOCITY,
    gravityScale: 1.0,
    scaleMultiplier: 1.0,
    knockbackTakenMultiplier: 1.0,
    knockbackDealtMultiplier: 1.0,
    cooldownMultiplier: 1.0,
    maxAirJumps: 1, // Everyone has a default Double Jump for mid-air saves & recovery
    canJump: true,
    iceSlippery: false,
    noBrakes: false,
    invertedControls: false,
    superTrampoline: false,
    startBubbleShield: false,
    glassCannon: false,
    stealthSprint: false,
    camoFreeze: false,
  };
}
