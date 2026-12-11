import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { ArenaCamera } from '../src/arena/ArenaCamera';
import { AudioManager } from '../src/core/AudioManager';
import { contentRegistry } from '../src/core/ContentRegistry';
import { getArenaScaleForPlayerCount } from '../src/core/MatchSettings';
import { MAX_PLAYERS, PlayerId, PlayerSlotConfig, SLIME_COLORS } from '../src/core/types';
import {
  FIXED_PHYSICS_DT,
  GENTLE_BUMP_FORCE,
  RoundController,
  SUMO_KNOCKBACK_FORCE,
} from '../src/match/RoundController';
import { createEmptyInputFrame, PlayerInputFrame } from '../src/player/InputProvider';
import {
  BASE_COLLIDER_HALF_HEIGHT,
  BASE_COLLIDER_RADIUS,
  BASE_GRAVITY,
  BASE_JUMP_VELOCITY,
  BASE_WALK_SPEED,
  GIANT_SCALE_MULTIPLIER,
  MAX_EXTERNAL_VELOCITY,
  TINY_SCALE_MULTIPLIER,
} from '../src/player/PlayerStats';

const TWO_SLOTS: PlayerSlotConfig[] = [
  { id: 0, name: 'P1', input: 'keyboard_p1' },
  { id: 1, name: 'P2', input: 'keyboard_p2' },
];

function makeInputs(
  overrides: Partial<Record<PlayerId, Partial<PlayerInputFrame>>> = {}
): Map<PlayerId, PlayerInputFrame> {
  const m = new Map<PlayerId, PlayerInputFrame>();
  for (const id of [0, 1] as PlayerId[]) {
    m.set(id, { ...createEmptyInputFrame(), ...(overrides[id] ?? {}) });
  }
  return m;
}

function createTestRound(
  modeId: string,
  mapId = 'floating_courtyard',
  cardIds: string[] = []
): { rc: RoundController; scene: THREE.Scene } {
  const scene = new THREE.Scene();
  const camera = new ArenaCamera(16 / 9);
  const audio = new AudioManager();
  audio.setMuted(true);

  const rc = new RoundController(RAPIER, scene, camera, audio, {
    modeMeta: contentRegistry.getMode(modeId)!,
    mapMeta: contentRegistry.getMap(mapId)!,
    cardDefs: cardIds.map((id) => contentRegistry.getCard(id)!),
    playerSlots: TWO_SLOTS,
    roundDuration: 40,
    isFinalRound: false,
    doubleFinalRoundPoints: true,
    isSuddenDeath: false,
  });
  // Skip GET READY freeze for fast deterministic physics checks
  rc.introTimer = 0;
  return { rc, scene };
}

describe('Rapier3D Physics, Core Game-Feel Invariants & Full Content Smoke Suite', () => {
  beforeAll(async () => {
    await RAPIER.init();
  });

  it('enforces deliberate walk speed (~2.9-3.2 m/s), Tiny/Giant scale ratios, and zero dash on Action', () => {
    expect(BASE_WALK_SPEED).toBeGreaterThanOrEqual(2.9);
    expect(BASE_WALK_SPEED).toBeLessThanOrEqual(3.2);
    expect(TINY_SCALE_MULTIPLIER).toBeCloseTo(0.6, 2);
    expect(GIANT_SCALE_MULTIPLIER).toBeCloseTo(1.67, 2);

    // 1.5x default jump height (~2.41m vs previous ~1.60m) & compact 1:1 slime hitbox (~1.00m tall)
    const apexHeight = (BASE_JUMP_VELOCITY * BASE_JUMP_VELOCITY) / (2 * BASE_GRAVITY);
    expect(apexHeight).toBeGreaterThanOrEqual(2.35);
    expect(apexHeight).toBeLessThanOrEqual(2.48);
    expect(2 * (BASE_COLLIDER_HALF_HEIGHT + BASE_COLLIDER_RADIUS)).toBeCloseTo(1.0, 2);

    // 1. Move+Jump mode (Sumo Knockout): pressing Action does NOTHING (no dash!) and hides HUD Action badge
    const { rc } = createTestRound('sumo_knockout', 'floating_courtyard', []);
    expect(rc.ctx.hud.actionLabel).toBeNull();

    // Settle on floor first
    for (let i = 0; i < 30; i++) rc.stepFixed(FIXED_PHYSICS_DT, makeInputs());

    const p0 = rc.players[0];
    const before = p0.getPosition();
    rc.stepFixed(FIXED_PHYSICS_DT, makeInputs({ 0: { actionPressed: true, actionHeld: true } }));
    const velAfterAction = p0.getVelocity();
    expect(Math.hypot(velAfterAction.x, velAfterAction.z)).toBeLessThan(0.05);
    expect(Math.hypot(p0.getPosition().x - before.x, p0.getPosition().z - before.z)).toBeLessThan(0.02);

    // Walk forward steadily and verify capped deliberate walk speed
    for (let i = 0; i < 40; i++) {
      rc.stepFixed(FIXED_PHYSICS_DT, makeInputs({ 0: { moveX: 1 } }));
    }
    const walkVel = p0.getVelocity();
    expect(walkVel.x).toBeGreaterThan(2.85);
    expect(walkVel.x).toBeLessThanOrEqual(3.25);

    // Default Double Jump works mid-air for recovery (ground jump + 1 mid-air jump)
    expect(p0.stats.maxAirJumps).toBe(1);
    rc.stepFixed(FIXED_PHYSICS_DT, makeInputs({ 0: { jumpPressed: true, jumpHeld: true } }));
    for (let i = 0; i < 14; i++) {
      rc.stepFixed(FIXED_PHYSICS_DT, makeInputs({ 0: { moveX: -1 } }));
    }
    expect(p0.isGrounded).toBe(false);
    const vyBeforeAirJump = p0.getVelocity().y;
    rc.stepFixed(FIXED_PHYSICS_DT, makeInputs({ 0: { moveX: -1, jumpPressed: true, jumpHeld: true } }));
    expect(p0.getVelocity().y).toBeGreaterThan(vyBeforeAirJump + 2.5);
    rc.dispose();

    // 1b. Bot falling off cliff edge MUST NOT infinitely jump / wall-climb in mid-air (same 1 air-jump limit as humans!)
    const botScene = new THREE.Scene();
    const botCam = new ArenaCamera(16 / 9);
    const botAudio = new AudioManager();
    botAudio.setMuted(true);
    const rcBot = new RoundController(RAPIER, botScene, botCam, botAudio, {
      modeMeta: contentRegistry.getMode('sumo_knockout')!,
      mapMeta: contentRegistry.getMap('floating_courtyard')!,
      cardDefs: [],
      playerSlots: [
        { id: 0, name: 'Human', input: 'keyboard_p1' },
        { id: 1, name: 'TestBot', input: 'bot' },
      ],
      roundDuration: 40,
      isFinalRound: false,
      doubleFinalRoundPoints: true,
      isSuddenDeath: false,
    });
    rcBot.introTimer = 0;
    const bot = rcBot.players[1];
    // Place bot below the arena lip scraping the vertical cliff side while falling downward
    // (1 fair double-jump cannot clear the lip; any infinite-jump or wall-climb bug would spike >1 times!)
    bot.setPosition(7.96, -2.5, 0);
    bot.setVelocity(0.5, -2.0, 0);
    let midAirJumpSpikes = 0;
    let prevVy = -2.0;
    for (let i = 0; i < 140; i++) {
      const botInput = bot.botBrain.computeInput(bot, rcBot.ctx, 'sumo_knockout', FIXED_PHYSICS_DT);
      const inputs = new Map<PlayerId, PlayerInputFrame>([
        [0, createEmptyInputFrame()],
        [1, botInput],
      ]);
      rcBot.stepFixed(FIXED_PHYSICS_DT, inputs);
      if (!bot.alive) break;
      const curVy = bot.getVelocity().y;
      if (curVy - prevVy > 3.0) {
        midAirJumpSpikes++;
      }
      prevVy = curVy;
    }
    expect(midAirJumpSpikes).toBeLessThanOrEqual(1);
    expect(bot.alive).toBe(false);
    rcBot.dispose();

    // 2. Dash Mines card in Move+Jump mode unlocks ACTION: MINE, drops mine, still ZERO dash!
    const { rc: rcMine } = createTestRound('sumo_knockout', 'floating_courtyard', ['dash_mines']);
    expect(rcMine.ctx.hud.actionLabel).toBe('MINE');
    for (let i = 0; i < 20; i++) rcMine.stepFixed(FIXED_PHYSICS_DT, makeInputs());
    rcMine.stepFixed(FIXED_PHYSICS_DT, makeInputs({ 0: { actionPressed: true } }));
    expect(rcMine.players[0].getSpeedHorizontal()).toBeLessThan(0.05);
    expect(rcMine.entities.getHazardSnapshots().some((h) => h.type === 'mine')).toBe(true);
    rcMine.dispose();
  });

  it('prevents stationary players from spontaneously bouncing and keeps Sumo ~3.7x stronger than gentle bump', () => {
    expect(SUMO_KNOCKBACK_FORCE / GENTLE_BUMP_FORCE).toBeGreaterThanOrEqual(3.5);
    expect(SUMO_KNOCKBACK_FORCE / GENTLE_BUMP_FORCE).toBeLessThanOrEqual(4.0);

    // Two stationary players standing right beside each other in Red Light, Green Light MUST NOT bounce
    const { rc } = createTestRound('red_light_green_light', 'floating_courtyard', ['bubble_shield']);
    rc.players[0].setPosition(0, 0.85, 0);
    rc.players[1].setPosition(0.86, 0.85, 0);
    for (let i = 0; i < 25; i++) {
      rc.stepFixed(FIXED_PHYSICS_DT, makeInputs());
    }
    expect(rc.players[0].getSpeedHorizontal()).toBeLessThan(0.15);
    expect(rc.players[1].getSpeedHorizontal()).toBeLessThan(0.15);
    expect(rc.players[0].alive).toBe(true);
    expect(rc.players[1].alive).toBe(true);

    // Walking into rival triggers gentle bump that does NOT pop Bubble Shield!
    expect(rc.players[1].bubbleShieldActive).toBe(true);
    for (let i = 0; i < 12; i++) {
      rc.stepFixed(FIXED_PHYSICS_DT, makeInputs({ 0: { moveX: 1 } }));
    }
    expect(rc.players[1].bubbleShieldActive).toBe(true);
    rc.dispose();

    // Sumo Knockout hitbox accuracy: players 1.2m apart on flat courtyard must NOT bounce prematurely,
    // and true skin-to-skin collision delivers a strong Sumo launch!
    const { rc: rcSumo } = createTestRound('sumo_knockout', 'floating_courtyard', []);
    rcSumo.players[0].setPosition(-0.6, 0.55, -2.8);
    rcSumo.players[1].setPosition(0.6, 0.55, -2.8);
    rcSumo.stepFixed(FIXED_PHYSICS_DT, makeInputs({ 0: { moveX: 1 } }));
    // Still ~1.15m apart -> rival stays completely unlaunched
    expect(rcSumo.players[1].getSpeedHorizontal()).toBeLessThan(0.1);

    // Now collide skin-to-skin at full charge speed -> rival launches strongly!
    for (let i = 0; i < 24; i++) {
      rcSumo.stepFixed(FIXED_PHYSICS_DT, makeInputs({ 0: { moveX: 1 } }));
    }
    expect(rcSumo.players[1].getSpeedHorizontal()).toBeGreaterThan(8.5);
    rcSumo.dispose();
  });

  it('strictly caps combined external forces (Wind + Black Hole + Magnets) <= 2.0 m/s', () => {
    const { rc } = createTestRound('crown_hoarder', 'floating_courtyard', [
      'hurricane_wind',
      'black_hole',
      'player_magnets',
    ]);
    rc.players[0].setPosition(-5, 0.9, 0);
    rc.players[1].setPosition(4, 0.9, 0);

    for (let i = 0; i < 120; i++) {
      rc.stepFixed(FIXED_PHYSICS_DT, makeInputs());
      expect(rc.players[0].getExternalVelocityMagnitude()).toBeLessThanOrEqual(
        MAX_EXTERNAL_VELOCITY + 0.001
      );
      expect(rc.players[1].getExternalVelocityMagnitude()).toBeLessThanOrEqual(
        MAX_EXTERNAL_VELOCITY + 0.001
      );
    }
    rc.dispose();
  });

  it('protects movementLocked players (Laser Commander pilot) from displacement and kill cards', () => {
    const { rc } = createTestRound('laser_commander', 'floating_courtyard', [
      'move_or_die',
      'body_swap',
      'hurricane_wind',
      'earthquake',
      'portal_edges',
      'falling_anvils',
    ]);
    const pilot = rc.players.find((p) => p.role === 'pilot')!;
    expect(pilot).toBeDefined();
    expect(pilot.movementLocked).toBe(true);
    const startPos = pilot.getPosition();

    // Run 8 seconds of simulation (past Move or Die 1.55s, Earthquake 4.5s, Body Swap 7.5s)
    for (let i = 0; i < 480; i++) {
      rc.stepFixed(FIXED_PHYSICS_DT, makeInputs());
      if (rc.isFinished) break;
    }

    expect(pilot.alive).toBe(true);
    const endPos = pilot.getPosition();
    expect(Math.hypot(endPos.x - startPos.x, endPos.y - startPos.y, endPos.z - startPos.z)).toBeLessThan(
      0.05
    );
    rc.dispose();
  });

  it('spawns exactly 16 tumbling 3D gib pieces on player shatter death and cleans up completely on dispose', () => {
    const { rc, scene } = createTestRound('sumo_knockout', 'floating_courtyard', []);
    expect(rc.entities.getGibCount()).toBe(0);
    rc.ctx.eliminatePlayer(0, 1, 'Test Shatter');
    expect(rc.entities.getGibCount()).toBe(16);

    rc.dispose();
    expect(rc.entities.getActiveEntityCount()).toBe(0);
    expect(scene.children.length).toBe(0);
  });

  it('smoke-runs all 20 modes, all 12 maps, and all 40 Chaos Cards with clean resets and zero errors', () => {
    const maps = contentRegistry.getAllMapIds();
    const cards = contentRegistry.getAllCardIds();

    // Sweep all 20 modes paired across all 12 maps and chunks of all 40 Chaos Cards
    contentRegistry.modes.forEach((modeMeta, idx) => {
      const mapId = maps[idx % maps.length];
      const cardSlice = [
        cards[(idx * 2) % cards.length],
        cards[(idx * 2 + 1) % cards.length],
      ];
      const { rc, scene } = createTestRound(modeMeta.id, mapId, cardSlice);
      for (let tick = 0; tick < 15; tick++) {
        rc.stepFixed(
          FIXED_PHYSICS_DT,
          makeInputs({
            0: { moveX: 0.6, jumpPressed: tick === 3, actionPressed: tick === 6 },
            1: { moveZ: -0.6, jumpPressed: tick === 4, actionPressed: tick === 7 },
          })
        );
      }
      rc.dispose();
      expect(rc.entities.getActiveEntityCount()).toBe(0);
      expect(scene.children.length).toBe(0);
    });
  });

  it('supports up to 16 players with dynamic map scaling tiers (>4, >8, >=12) and 16 distinct spawn points', () => {
    expect(MAX_PLAYERS).toBe(16);
    expect(SLIME_COLORS.length).toBe(16);

    expect(getArenaScaleForPlayerCount(2)).toBe(1.0);
    expect(getArenaScaleForPlayerCount(4)).toBe(1.0);
    expect(getArenaScaleForPlayerCount(5)).toBeGreaterThan(1.0);
    expect(getArenaScaleForPlayerCount(8)).toBe(getArenaScaleForPlayerCount(5));
    expect(getArenaScaleForPlayerCount(9)).toBeGreaterThan(getArenaScaleForPlayerCount(8));
    expect(getArenaScaleForPlayerCount(11)).toBe(getArenaScaleForPlayerCount(9));
    expect(getArenaScaleForPlayerCount(12)).toBeGreaterThan(getArenaScaleForPlayerCount(11));
    expect(getArenaScaleForPlayerCount(16)).toBe(getArenaScaleForPlayerCount(12));

    const slots16: PlayerSlotConfig[] = Array.from({ length: 16 }, (_, i) => ({
      id: i,
      name: `P${i + 1}`,
      input: 'bot',
      colorIndex: i,
    }));

    const scene = new THREE.Scene();
    const camera = new ArenaCamera(16 / 9);
    const audio = new AudioManager();
    audio.setMuted(true);

    const rc = new RoundController(RAPIER, scene, camera, audio, {
      modeMeta: contentRegistry.getMode('sumo_knockout')!,
      mapMeta: contentRegistry.getMap('floating_courtyard')!,
      cardDefs: [],
      playerSlots: slots16,
      roundDuration: 40,
      isFinalRound: false,
      doubleFinalRoundPoints: true,
      isSuddenDeath: false,
    });
    rc.introTimer = 0;

    expect(rc.players.length).toBe(16);
    expect(rc.arena.arenaScale).toBeCloseTo(1.9, 2);
    expect(rc.arena.halfExtent).toBeCloseTo(7.5 * 1.9, 2);
    expect(rc.arena.spawnPoints.length).toBeGreaterThanOrEqual(16);

    const emptyInputs = new Map<PlayerId, PlayerInputFrame>();
    for (let i = 0; i < 16; i++) emptyInputs.set(i, createEmptyInputFrame());
    for (let tick = 0; tick < 10; tick++) {
      rc.stepFixed(FIXED_PHYSICS_DT, emptyInputs);
    }
    const snap = rc.exportWorldSnapshot(1, 'ROUND_ACTIVE');
    expect(snap.players.length).toBe(16);
    rc.dispose();
  });

  it('smoothly climbs up a ledge when a slime is hanging at eye level on a platform edge', () => {
    const { rc } = createTestRound('sumo_knockout', 'floating_courtyard', []);
    const p0 = rc.players[0];
    // Arena deck edge is at x = 7.5, top surface at y = 0.
    // Place slime just outside edge at x = 7.96, y = -0.08 (feet at -0.58, eyes peeking above y = 0!)
    p0.setPosition(7.96, -0.08, 0);
    p0.setVelocity(0, 0, 0);

    // Push inward toward the deck (-X) WITHOUT pressing Jump
    for (let tick = 0; tick < 60; tick++) {
      rc.stepFixed(FIXED_PHYSICS_DT, makeInputs({ 0: { moveX: -1 } }));
    }

    const endPos = p0.getPosition();
    expect(p0.alive).toBe(true);
    // Must have climbed smoothly onto the deck (x < 7.35 and center y >= 0.42 -> feet on y = 0!)
    expect(endPos.x).toBeLessThan(7.35);
    expect(endPos.y).toBeGreaterThanOrEqual(0.42);
    rc.dispose();
  });
});
