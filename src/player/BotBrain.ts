import { PlayerRuntimeView, RoundContext } from '../core/RoundContext';
import { createEmptyInputFrame, PlayerInputFrame } from './InputProvider';

/**
 * Context-aware AI bot brain covering all 20 modes, arena edge safety,
 * hazard avoidance, and active Chaos Cards.
 */
export class BotBrain {
  private wanderAngle: number;
  private wanderTimer = 0;
  private jumpCooldown = 0;
  private emergencyJumpsUsed = 0;
  private fakeoutJumpTimer: number;
  private actionDelay = 0;

  constructor(seed: number) {
    this.wanderAngle = seed * 1.7 + 0.5;
    this.fakeoutJumpTimer = 1.6 + (seed % 4) * 0.75 + Math.random() * 1.8;
  }

  public computeInput(
    self: PlayerRuntimeView,
    ctx: RoundContext,
    modeId: string,
    dt: number
  ): PlayerInputFrame {
    const out = createEmptyInputFrame();
    if (!self.alive) return out;

    this.wanderTimer -= dt;
    this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);
    this.fakeoutJumpTimer -= dt;
    this.actionDelay = Math.max(0, this.actionDelay - dt);
    if (self.isGrounded) {
      this.emergencyJumpsUsed = 0;
    }

    const pos = self.getPosition();
    const aliveOthers = ctx.getAlivePlayers().filter((p) => p.id !== self.id);

    // Special case: Laser Commander turret pilot aims at nearest runner
    if (modeId === 'laser_commander' && self.role === 'pilot') {
      const target = this.findNearestPlayer(pos.x, pos.z, aliveOthers);
      if (target) {
        const tp = target.getPosition();
        const beamX = (ctx.modeData.beamX as number) ?? 0;
        const beamZ = (ctx.modeData.beamZ as number) ?? 0;
        const dx = tp.x - beamX;
        const dz = tp.z - beamZ;
        const d = Math.hypot(dx, dz);
        if (d > 0.2) {
          out.moveX = dx / d;
          out.moveZ = dz / d;
        }
        if (d < 2.2 && this.actionDelay <= 0) {
          out.actionPressed = true;
          this.actionDelay = 0.6;
        }
      }
      return out;
    }

    // Special case: Red Light, Green Light — freeze on red/yellow!
    if (modeId === 'red_light_green_light') {
      const lightState = ctx.modeData.lightState as string | undefined;
      if (lightState === 'red' || lightState === 'yellow') {
        return out; // Freeze completely!
      }
    }

    let desiredX = 0;
    let desiredZ = 0;
    let wantJump = false;
    let wantAction = false;

    const nearestEnemy = this.findNearestPlayer(pos.x, pos.z, aliveOthers);
    const enemyDist = nearestEnemy
      ? Math.hypot(nearestEnemy.getPosition().x - pos.x, nearestEnemy.getPosition().z - pos.z)
      : 999;

    // 1. Mode-specific goal vector
    if (modeId === 'color_drop') {
      const safeColor = ctx.modeData.safeColorIndex as number | undefined;
      if (safeColor !== undefined) {
        const tiles = ctx.arena.getGridTiles().filter((t) => t.colorIndex === safeColor && t.state !== 'fallen');
        const best = this.findNearestPoint(pos.x, pos.z, tiles);
        if (best) {
          desiredX = best.x - pos.x;
          desiredZ = best.z - pos.z;
        }
      }
    } else if (modeId === 'crumble_chaos') {
      const solidTiles = ctx.arena.getGridTiles().filter((t) => t.state === 'solid');
      const best = this.findNearestPoint(pos.x, pos.z, solidTiles);
      if (best) {
        desiredX = best.x - pos.x;
        desiredZ = best.z - pos.z;
      }
      if (nearestEnemy && enemyDist < 2.8 && self.actionCooldown <= 0 && this.actionDelay <= 0) {
        wantAction = true;
      }
    } else if (modeId === 'floor_is_lava') {
      const lavaWarning = Boolean(ctx.modeData.lavaWarning || ctx.modeData.lavaActive);
      if (lavaWarning && ctx.arena.elevatedPoints.length > 0) {
        const high = this.findNearestPoint(pos.x, pos.z, ctx.arena.elevatedPoints);
        if (high) {
          desiredX = high.x - pos.x;
          desiredZ = high.z - pos.z;
          const d = Math.hypot(desiredX, desiredZ);
          if (d < 2.4 && pos.y < high.y + 0.5) {
            wantJump = true;
            if (self.actionCooldown <= 0) wantAction = true;
          }
        }
      } else if (nearestEnemy) {
        desiredX = nearestEnemy.getPosition().x - pos.x;
        desiredZ = nearestEnemy.getPosition().z - pos.z;
      }
    } else if (modeId === 'king_of_the_ring') {
      const ringRadius = (ctx.modeData.ringRadius as number) ?? 7;
      const distCenter = Math.hypot(pos.x, pos.z);
      if (distCenter > ringRadius * 0.72) {
        desiredX = -pos.x;
        desiredZ = -pos.z;
      } else if (nearestEnemy) {
        desiredX = nearestEnemy.getPosition().x - pos.x;
        desiredZ = nearestEnemy.getPosition().z - pos.z;
        if (enemyDist < 2.8 && self.actionCooldown <= 0) wantAction = true;
      }
    } else if (modeId === 'hill_king') {
      const hx = (ctx.modeData.hillX as number) ?? 0;
      const hz = (ctx.modeData.hillZ as number) ?? 0;
      desiredX = hx - pos.x;
      desiredZ = hz - pos.z;
      if (enemyDist < 2.6 && self.actionCooldown <= 0) wantAction = true;
    } else if (modeId === 'paint_war') {
      const unowned = ctx.arena.getGridTiles().filter((t) => t.ownerId !== self.id);
      const best = this.findNearestPoint(pos.x, pos.z, unowned);
      if (best) {
        desiredX = best.x - pos.x;
        desiredZ = best.z - pos.z;
      }
      if (self.actionCooldown <= 0 && this.actionDelay <= 0) {
        wantAction = true;
      }
    } else if (modeId === 'gold_rush') {
      const coins = ctx.entities.getPickupSnapshots().filter((p) => p.type === 'coin');
      const coin = this.findNearestPoint(pos.x, pos.z, coins);
      if (coin) {
        desiredX = coin.x - pos.x;
        desiredZ = coin.z - pos.z;
      } else if (nearestEnemy) {
        desiredX = nearestEnemy.getPosition().x - pos.x;
        desiredZ = nearestEnemy.getPosition().z - pos.z;
      }
    } else if (modeId === 'crown_hoarder') {
      const holderId = ctx.modeData.crownHolderId as number | null | undefined;
      if (holderId === self.id) {
        // Evade nearest enemy while staying centered
        if (nearestEnemy) {
          desiredX = pos.x - nearestEnemy.getPosition().x - pos.x * 0.25;
          desiredZ = pos.z - nearestEnemy.getPosition().z - pos.z * 0.25;
        }
      } else if (holderId !== null && holderId !== undefined) {
        const holder = ctx.getPlayer(holderId);
        if (holder && holder.alive) {
          desiredX = holder.getPosition().x - pos.x;
          desiredZ = holder.getPosition().z - pos.z;
        }
      } else {
        const crowns = ctx.entities.getPickupSnapshots().filter((p) => p.type === 'crown');
        const c = this.findNearestPoint(pos.x, pos.z, crowns);
        if (c) {
          desiredX = c.x - pos.x;
          desiredZ = c.z - pos.z;
        }
      }
    } else if (modeId === 'hot_potato') {
      const holderId = ctx.modeData.bombHolderId as number | null | undefined;
      if (holderId === self.id && nearestEnemy) {
        desiredX = nearestEnemy.getPosition().x - pos.x;
        desiredZ = nearestEnemy.getPosition().z - pos.z;
      } else if (holderId !== null && holderId !== undefined) {
        const holder = ctx.getPlayer(holderId);
        if (holder && holder.alive) {
          desiredX = pos.x - holder.getPosition().x;
          desiredZ = pos.z - holder.getPosition().z;
        }
      }
    } else if (modeId === 'zombie_tag') {
      if (self.role === 'zombie') {
        const humans = aliveOthers.filter((p) => p.role !== 'zombie');
        const target = this.findNearestPlayer(pos.x, pos.z, humans);
        if (target) {
          desiredX = target.getPosition().x - pos.x;
          desiredZ = target.getPosition().z - pos.z;
        }
      } else {
        const zombies = aliveOthers.filter((p) => p.role === 'zombie');
        const threat = this.findNearestPlayer(pos.x, pos.z, zombies);
        if (threat) {
          desiredX = pos.x - threat.getPosition().x;
          desiredZ = pos.z - threat.getPosition().z;
        }
      }
    } else if (modeId === 'dodgeball') {
      if (self.holdingItem === 'dodgeball' && nearestEnemy) {
        desiredX = nearestEnemy.getPosition().x - pos.x;
        desiredZ = nearestEnemy.getPosition().z - pos.z;
        if (enemyDist < 8.5 && this.actionDelay <= 0) {
          wantAction = true;
        }
      } else {
        const balls = ctx.entities.getPickupSnapshots().filter((p) => p.type === 'dodgeball');
        const ball = this.findNearestPoint(pos.x, pos.z, balls);
        if (ball) {
          desiredX = ball.x - pos.x;
          desiredZ = ball.z - pos.z;
        }
      }
    } else if (modeId === 'one_shot') {
      if (nearestEnemy) {
        desiredX = nearestEnemy.getPosition().x - pos.x;
        desiredZ = nearestEnemy.getPosition().z - pos.z;
        if (enemyDist < 10 && self.actionCooldown <= 0 && this.actionDelay <= 0) {
          wantAction = true;
        }
      }
    } else if (modeId === 'boss_raid') {
      if (self.role === 'boss') {
        if (nearestEnemy) {
          desiredX = nearestEnemy.getPosition().x - pos.x;
          desiredZ = nearestEnemy.getPosition().z - pos.z;
          if (enemyDist < 3.4 && self.actionCooldown <= 0) wantAction = true;
        }
      } else {
        const boss = aliveOthers.find((p) => p.role === 'boss');
        if (boss) {
          const bp = boss.getPosition();
          const dx = bp.x - pos.x;
          const dz = bp.z - pos.z;
          const d = Math.hypot(dx, dz);
          if (d < 4.5) {
            desiredX = -dx;
            desiredZ = -dz;
          } else {
            desiredX = dx;
            desiredZ = dz;
          }
          if (d < 11 && self.actionCooldown <= 0 && this.actionDelay <= 0) {
            wantAction = true;
          }
        }
      }
    } else if (modeId === 'laser_disco') {
      const beamAngle = (ctx.modeData.discoAngle as number) ?? 0;
      const distToBeam = Math.abs(Math.sin(beamAngle) * pos.x - Math.cos(beamAngle) * pos.z);
      if (distToBeam < 1.35) {
        wantJump = true;
        if (self.actionCooldown <= 0 && distToBeam < 0.7) wantAction = true;
      }
      if (this.wanderTimer <= 0) {
        this.wanderAngle = Math.random() * Math.PI * 2;
        this.wanderTimer = 1.2;
      }
      desiredX = Math.cos(this.wanderAngle);
      desiredZ = Math.sin(this.wanderAngle);
    } else if (modeId === 'meteor_shower') {
      const hazards = ctx.entities.getHazardSnapshots();
      let threatened = false;
      for (const h of hazards) {
        const d = Math.hypot(pos.x - h.x, pos.z - h.z);
        if (d < h.radius + 1.4) {
          desiredX += (pos.x - h.x) * 3;
          desiredZ += (pos.z - h.z) * 3;
          if (d < h.radius * 0.8 && self.actionCooldown <= 0) threatened = true;
        }
      }
      if (threatened) wantAction = true;
    } else {
      // Sumo Knockout, Vampire Arena, Falling Blocks, Laser Commander runner
      if (nearestEnemy && (modeId === 'sumo_knockout' || modeId === 'vampire_arena')) {
        desiredX = nearestEnemy.getPosition().x - pos.x;
        desiredZ = nearestEnemy.getPosition().z - pos.z;
      } else {
        if (this.wanderTimer <= 0) {
          this.wanderAngle = Math.random() * Math.PI * 2;
          this.wanderTimer = 1.1 + Math.random() * 1.1;
        }
        desiredX = Math.cos(this.wanderAngle);
        desiredZ = Math.sin(this.wanderAngle);
      }
    }

    // 2. Universal hazard avoidance (mines, anvils, lightning, meteors, blackhole)
    for (const h of ctx.entities.getHazardSnapshots()) {
      const dx = pos.x - h.x;
      const dz = pos.z - h.z;
      const d = Math.hypot(dx, dz);
      const safeDist = h.radius + 1.5;
      if (d < safeDist && d > 0.01) {
        const weight = ((safeDist - d) / safeDist) * 4.5;
        desiredX += (dx / d) * weight;
        desiredZ += (dz / d) * weight;
      }
    }

    // 3. Arena edge avoidance — steer smoothly back toward center near edges
    const margin = Math.max(2.0, ctx.arena.halfExtent - 2.1);
    if (Math.abs(pos.x) > margin) {
      desiredX += -Math.sign(pos.x) * 5.0;
    }
    if (Math.abs(pos.z) > margin) {
      desiredZ += -Math.sign(pos.z) * 5.0;
    }

    // Check if next step is over void
    const dLen = Math.hypot(desiredX, desiredZ);
    if (dLen > 0.05) {
      const nx = desiredX / dLen;
      const nz = desiredZ / dLen;
      const lookX = pos.x + nx * 1.35;
      const lookZ = pos.z + nz * 1.35;
      if (!ctx.arena.isOverSolidFloor(lookX, lookZ)) {
        // Steer inward or jump across gap
        desiredX = -pos.x;
        desiredZ = -pos.z;
        if (self.isGrounded && this.jumpCooldown <= 0 && modeId !== 'color_drop') {
          wantJump = true;
        }
      }
    }

    // Emergency off-stage Double Jump recovery: steer inward and spend only the same fair
    // mid-air recovery jump allowance that human players have (never infinite mid-air jumping!)
    let emergencyRecover = false;
    const maxEmergencyAttempts = ctx.hasCard('flappy_jumps') ? 8 : ctx.hasCard('triple_jump') ? 2 : 1;
    if (!self.isGrounded && !ctx.arena.isOverSolidFloor(pos.x, pos.z) && pos.y < 0.35) {
      desiredX = -pos.x * 8.0;
      desiredZ = -pos.z * 8.0;
      if (
        self.getVelocity().y < -0.5 &&
        this.jumpCooldown <= 0 &&
        this.emergencyJumpsUsed < maxEmergencyAttempts
      ) {
        wantJump = true;
        emergencyRecover = true;
      }
    }

    // Keep moving for Move or Die card
    if (ctx.hasCard('move_or_die') && Math.hypot(desiredX, desiredZ) < 0.25) {
      this.wanderAngle += dt * 2.1;
      desiredX = Math.cos(this.wanderAngle);
      desiredZ = Math.sin(this.wanderAngle);
    }

    // Normalize output movement
    const finalLen = Math.hypot(desiredX, desiredZ);
    if (finalLen > 0.1) {
      out.moveX = desiredX / finalLen;
      out.moveZ = desiredZ / finalLen;
    }

    // Occasional random fakeout jump to juke & bait opponents (safe from cliffs & Red Light)
    if (this.fakeoutJumpTimer <= 0) {
      this.fakeoutJumpTimer = 1.9 + Math.random() * 3.1;
      const safeFromEdge =
        Math.abs(pos.x) < ctx.arena.halfExtent - 1.8 &&
        Math.abs(pos.z) < ctx.arena.halfExtent - 1.8 &&
        ctx.arena.isOverSolidFloor(pos.x, pos.z);
      const nearAction = enemyDist < 6.5 || Math.random() < 0.45;
      if (self.isGrounded && safeFromEdge && nearAction && modeId !== 'color_drop') {
        wantJump = true;
      }
    }

    // Compensate slightly if controls are inverted? No, let bots be hilariously challenged too,
    // just mildly adaptive!
    if (wantJump && this.jumpCooldown <= 0) {
      out.jumpPressed = true;
      out.jumpHeld = true;
      if (emergencyRecover) {
        this.emergencyJumpsUsed++;
        this.jumpCooldown = 0.35;
      } else {
        this.jumpCooldown = 0.45;
      }
    }

    if (wantAction && this.actionDelay <= 0) {
      out.actionPressed = true;
      out.actionHeld = true;
      this.actionDelay = 0.55;
    }

    // Occasionally use Dash Mines if active and an enemy is nearby
    if (ctx.hasCard('dash_mines') && enemyDist < 3.2 && self.mineCooldown <= 0 && this.actionDelay <= 0) {
      out.actionPressed = true;
      this.actionDelay = 0.8;
    }

    return out;
  }

  private findNearestPlayer(
    x: number,
    z: number,
    players: PlayerRuntimeView[]
  ): PlayerRuntimeView | null {
    let best: PlayerRuntimeView | null = null;
    let bestD = Infinity;
    for (const p of players) {
      if (!p.alive) continue;
      const pos = p.getPosition();
      const d = Math.hypot(pos.x - x, pos.z - z);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  private findNearestPoint<T extends { x: number; z: number }>(
    x: number,
    z: number,
    points: T[]
  ): T | null {
    let best: T | null = null;
    let bestD = Infinity;
    for (const pt of points) {
      const d = Math.hypot(pt.x - x, pt.z - z);
      if (d < bestD) {
        bestD = d;
        best = pt;
      }
    }
    return best;
  }
}
