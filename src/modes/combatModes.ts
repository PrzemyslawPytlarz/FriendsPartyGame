import * as THREE from 'three';
import { PlayerRuntimeView, RoundContext } from '../core/RoundContext';
import { PlayerId, StandingsEntry } from '../core/types';
import { PlayerInputFrame } from '../player/InputProvider';
import { BaseGameMode, ModeEndCheck, ModeMetadata } from './BaseGameMode';

// 5. One-Shot [Action: FIRE]
export class OneShotMode extends BaseGameMode {
  public readonly meta: ModeMetadata = {
    id: 'one_shot',
    name: 'One-Shot',
    description: 'Fire a lethal laser bolt — one hit eliminates! Instant reload on kill.',
    rulesSummary: 'Press Action to fire a fast laser bolt. Scoring a kill instantly resets cooldown.',
    actionSpec: { label: 'FIRE', cooldown: 1.65, description: 'Shoot lethal laser bolt' },
    showStandings: false,
    gridType: 'none',
    allowRespawn: false,
    accentColor: '#2B3A67',
    create: () => new OneShotMode(),
  };

  public onStart(ctx: RoundContext): void {
    super.onStart(ctx);
    ctx.setModeStatus(null);
  }

  public onFixedUpdate(_ctx: RoundContext, _dt: number, _inputs: Map<PlayerId, PlayerInputFrame>): void {
    // Projectile collisions handled in ArenaEntities
  }

  public onPlayerAction(ctx: RoundContext, player: PlayerRuntimeView): boolean {
    const pos = player.getPosition();
    const yaw = player.getFacingYaw();
    const dx = Math.sin(yaw);
    const dz = Math.cos(yaw);
    ctx.entities.spawnProjectile({
      ownerId: player.id,
      x: pos.x + dx * 0.85,
      y: pos.y + 0.15,
      z: pos.z + dz * 0.85,
      vx: dx * 16.5,
      vz: dz * 16.5,
      colorHex: player.colorHex,
      radius: 0.26,
      lethal: true,
      life: 1.4,
      bounces: 0,
      kind: 'laser',
    });
    ctx.audio.playLaser();
    player.triggerSquash(0.18);
    return true;
  }

  public onPlayerEliminated(ctx: RoundContext, victim: PlayerRuntimeView, killerId?: PlayerId | null): void {
    super.onPlayerEliminated(ctx, victim, killerId);
    if (killerId !== null && killerId !== undefined) {
      const killer = ctx.getPlayer(killerId);
      if (killer && killer.alive) {
        killer.actionCooldown = 0; // Instant reload on kill!
        ctx.setModeStatus(`${killer.name} RELOAD!`);
      }
    }
  }
}

// 6. Dodgeball [Action: THROW]
export class DodgeballMode extends BaseGameMode {
  public readonly meta: ModeMetadata = {
    id: 'dodgeball',
    name: 'Dodgeball',
    description: 'Pick up bouncing dodgeballs and hurl them to shatter rivals!',
    rulesSummary: 'Walk over a red ball to grab it, then press Action to throw (Action requires a ball).',
    actionSpec: { label: 'THROW', cooldown: 0.35, description: 'Throw held dodgeball' },
    showStandings: false,
    gridType: 'none',
    allowRespawn: false,
    accentColor: '#2B3A67',
    create: () => new DodgeballMode(),
  };

  private spawnTimer = 0;

  public onStart(ctx: RoundContext): void {
    super.onStart(ctx);
    this.spawnTimer = 0;
    for (const p of ctx.players) {
      p.holdingItem = null;
      p.setHatType('none');
    }
    // Spawn 3 initial balls in the middle line
    ctx.entities.spawnDodgeballPickup(0, 0.7, 0);
    ctx.entities.spawnDodgeballPickup(-2.6, 0.7, 0);
    ctx.entities.spawnDodgeballPickup(2.6, 0.7, 0);
    ctx.setModeStatus(null);
  }

  public onFixedUpdate(ctx: RoundContext, dt: number): void {
    this.spawnTimer += dt;
    const heldCount = ctx.getAlivePlayers().filter((p) => p.holdingItem === 'dodgeball').length;
    const groundCount = ctx.entities.countPickups('dodgeball');
    if (this.spawnTimer >= 2.2 && heldCount + groundCount < 4) {
      this.spawnTimer = 0;
      const rx = (Math.random() - 0.5) * 8;
      const rz = (Math.random() - 0.5) * 8;
      ctx.entities.spawnDodgeballPickup(rx, 0.7, rz);
    }

    // Pick up dodgeballs on contact
    for (const p of ctx.getAlivePlayers()) {
      if (p.holdingItem === 'dodgeball') continue;
      const pos = p.getPosition();
      if (ctx.entities.consumeNearestPickup('dodgeball', pos.x, pos.y, pos.z, 1.15)) {
        p.holdingItem = 'dodgeball';
        p.setHatType('ball');
        ctx.audio.playCoin();
      }
    }
  }

  public onPlayerAction(ctx: RoundContext, player: PlayerRuntimeView): boolean {
    // Action ONLY works while holding a dodgeball
    if (player.holdingItem !== 'dodgeball') return false;
    player.holdingItem = null;
    player.setHatType('none');

    const pos = player.getPosition();
    const yaw = player.getFacingYaw();
    const dx = Math.sin(yaw);
    const dz = Math.cos(yaw);

    ctx.entities.spawnProjectile({
      ownerId: player.id,
      x: pos.x + dx * 0.9,
      y: pos.y + 0.2,
      z: pos.z + dz * 0.9,
      vx: dx * 13.0,
      vz: dz * 13.0,
      colorHex: 0xff3b30,
      radius: 0.42,
      lethal: true,
      life: 2.3,
      bounces: 2,
      kind: 'dodgeball',
    });
    ctx.audio.playThrow();
    player.triggerSquash(0.2);
    return true;
  }
}

// 7. King of the Ring [Action: SHOCKWAVE]
export class KingOfTheRingMode extends BaseGameMode {
  public readonly meta: ModeMetadata = {
    id: 'king_of_the_ring',
    name: 'King of the Ring',
    description: 'Stay inside the shrinking safe circle! Use Shockwave to blast rivals into the storm.',
    rulesSummary: 'Ring shrinks steadily. Leaving the safe zone burns you quickly. Action emits Shockwave.',
    actionSpec: { label: 'SHOCKWAVE', cooldown: 2.4, description: 'Blast nearby rivals outward' },
    showStandings: false,
    gridType: 'none',
    allowRespawn: false,
    accentColor: '#2B3A67',
    create: () => new KingOfTheRingMode(),
  };

  private ringMesh: THREE.Mesh | null = null;
  private startRadius = 7.6;
  private ringRadius = 7.6;
  private outsideTime: Map<PlayerId, number> = new Map();

  public onStart(ctx: RoundContext): void {
    super.onStart(ctx);
    this.startRadius = ctx.arena.halfExtent + 0.1;
    this.ringRadius = this.startRadius;
    this.outsideTime.clear();
    ctx.modeData.ringRadius = this.ringRadius;

    const geo = new THREE.RingGeometry(0.95, 1.0, 48);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x00f5d4,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
    });
    this.ringMesh = new THREE.Mesh(geo, mat);
    this.ringMesh.position.y = 0.08;
    this.ringMesh.scale.setScalar(this.ringRadius);
    ctx.scene.add(this.ringMesh);
    ctx.setModeStatus('STAY IN RING');
  }

  public onFixedUpdate(ctx: RoundContext, dt: number): void {
    const progress = Math.min(1, ctx.elapsed / Math.max(10, ctx.roundDuration * 0.85));
    const minRadius = 1.85;
    this.ringRadius = Math.max(minRadius, this.startRadius - progress * (this.startRadius - minRadius));
    ctx.modeData.ringRadius = this.ringRadius;

    if (this.ringMesh) {
      this.ringMesh.scale.setScalar(this.ringRadius);
    }

    for (const p of ctx.getAlivePlayers()) {
      const pos = p.getPosition();
      const d = Math.hypot(pos.x, pos.z);
      if (d > this.ringRadius) {
        const nextT = (this.outsideTime.get(p.id) ?? 0) + dt;
        this.outsideTime.set(p.id, nextT);
        p.setOverheadTag(`STORM ${(Math.max(0, 1.5 - nextT)).toFixed(1)}s`);
        if (nextT >= 1.5) {
          ctx.eliminatePlayer(p.id, null, 'Storm Zone');
        }
      } else {
        this.outsideTime.set(p.id, Math.max(0, (this.outsideTime.get(p.id) ?? 0) - dt * 1.5));
        p.setOverheadTag(null);
      }
    }
  }

  public onPlayerAction(ctx: RoundContext, player: PlayerRuntimeView): boolean {
    const pos = player.getPosition();
    ctx.entities.spawnShockwave(pos.x, pos.y - 0.2, pos.z, 3.8, 0x00f5d4);
    ctx.audio.playStomp();
    ctx.addCameraTrauma(0.35);
    player.triggerSquash(0.28);

    for (const other of ctx.getAlivePlayers()) {
      if (other.id === player.id) continue;
      const op = other.getPosition();
      const dx = op.x - pos.x;
      const dz = op.z - pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 4.0 && d > 0.01) {
        const strength = (1 - d / 4.0) * 8.5 + 5.0;
        other.addKnockback((dx / d) * strength, 4.2, (dz / d) * strength);
      }
    }
    return true;
  }

  public dispose(ctx: RoundContext): void {
    if (this.ringMesh) {
      ctx.scene.remove(this.ringMesh);
      this.ringMesh.geometry.dispose();
      (this.ringMesh.material as THREE.Material).dispose();
      this.ringMesh = null;
    }
  }
}

// 8. Boss Raid [Action: SLAM / BLAST] (Asymmetric 1 vs All, Live Standings)
export class BossRaidMode extends BaseGameMode {
  public readonly meta: ModeMetadata = {
    id: 'boss_raid',
    name: 'Boss Raid',
    description: 'Asymmetric 1 vs All! Giant Boss crushes hunters with Ground Slam; Hunters blast Boss HP down.',
    rulesSummary: 'Boss wins by wiping out hunters or surviving the clock. Hunters win by draining Boss HP to 0.',
    actionSpec: { label: 'SLAM / BLAST', cooldown: 1.15, description: 'Boss Ground Slam / Hunter Energy Blast' },
    showStandings: true,
    gridType: 'none',
    allowRespawn: false,
    accentColor: '#2B3A67',
    create: () => new BossRaidMode(),
  };

  private bossId: PlayerId = 0;

  public onStart(ctx: RoundContext): void {
    super.onStart(ctx);
    const bossIdx = Math.floor(Math.random() * ctx.players.length);
    const boss = ctx.players[bossIdx];
    this.bossId = boss.id;
    const hunterCount = Math.max(1, ctx.players.length - 1);

    for (const p of ctx.players) {
      if (p.id === this.bossId) {
        p.role = 'boss';
        p.maxHealth = 100 * hunterCount;
        p.health = p.maxHealth;
        p.score = p.health;
        p.setScaleMultiplier(p.scaleMultiplier * 1.65);
        p.setHatType('boss');
        p.setOverheadTag(`BOSS ${p.health} HP`);
      } else {
        p.role = 'hunter';
        p.maxHealth = 100;
        p.health = 100;
        p.score = 0;
        p.setOverheadTag('HUNTER');
      }
    }
    ctx.setModeStatus(`BOSS: ${boss.name}`);
  }

  public onFixedUpdate(ctx: RoundContext): void {
    const boss = ctx.getPlayer(this.bossId);
    if (boss && boss.alive) {
      boss.score = boss.health;
      boss.setOverheadTag(`BOSS ${Math.ceil(boss.health)} HP`);
      if (boss.health <= 0) {
        ctx.eliminatePlayer(boss.id, null, 'Boss Defeated');
      }
    }
  }

  public onPlayerAction(ctx: RoundContext, player: PlayerRuntimeView): boolean {
    const pos = player.getPosition();
    if (player.role === 'boss') {
      // Giant radial Ground Slam!
      ctx.entities.spawnShockwave(pos.x, pos.y - 0.3, pos.z, 4.3, 0xffb703);
      ctx.audio.playStomp();
      ctx.addCameraTrauma(0.55);
      player.triggerSquash(0.36);

      for (const other of ctx.getAlivePlayers()) {
        if (other.id === player.id) continue;
        const op = other.getPosition();
        const dx = op.x - pos.x;
        const dz = op.z - pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 3.6) {
          ctx.eliminatePlayer(other.id, player.id, 'Boss Ground Slam');
        } else if (d < 5.0 && d > 0.01) {
          other.addKnockback((dx / d) * 11, 5.2, (dz / d) * 11);
        }
      }
      return true;
    }

    // Hunter fires energy blast that damages Boss (22 dmg)
    const yaw = player.getFacingYaw();
    const dx = Math.sin(yaw);
    const dz = Math.cos(yaw);
    ctx.entities.spawnProjectile({
      ownerId: player.id,
      x: pos.x + dx * 0.85,
      y: pos.y + 0.15,
      z: pos.z + dz * 0.85,
      vx: dx * 14.5,
      vz: dz * 14.5,
      colorHex: 0x00f5d4,
      radius: 0.32,
      lethal: false,
      damage: 22,
      life: 1.5,
      bounces: 0,
      kind: 'blast',
    });
    ctx.audio.playLaser();
    player.triggerSquash(0.16);
    return true;
  }

  public getStandings(ctx: RoundContext): StandingsEntry[] {
    const boss = ctx.getPlayer(this.bossId);
    const entries: StandingsEntry[] = [];
    if (boss) {
      entries.push({
        playerId: boss.id,
        name: `BOSS ${boss.name}`,
        color: '#FFB703',
        score: Math.max(0, boss.health),
        maxScore: Math.max(1, boss.maxHealth),
        displayValue: `${Math.ceil(Math.max(0, boss.health))} HP`,
        alive: boss.alive,
        subtitle: 'BOSS',
      });
    }
    const maxDmg = Math.max(20, ...ctx.players.filter((p) => p.id !== this.bossId).map((p) => p.score));
    for (const p of ctx.players) {
      if (p.id === this.bossId) continue;
      entries.push({
        playerId: p.id,
        name: p.name,
        color: p.colorCss,
        score: p.score,
        maxScore: maxDmg,
        displayValue: `${Math.round(p.score)} DMG`,
        alive: p.alive,
        subtitle: 'HUNTER',
      });
    }
    return entries;
  }

  public checkRoundEnd(ctx: RoundContext): ModeEndCheck {
    const boss = ctx.getPlayer(this.bossId);
    const aliveHunters = ctx.getAlivePlayers().filter((p) => p.id !== this.bossId);

    if (!boss || !boss.alive || boss.health <= 0) {
      const hunterIds = ctx.players.filter((p) => p.id !== this.bossId).map((p) => p.id);
      return {
        ended: true,
        reason: 'Hunters defeated the Boss!',
        explicitWinnerIds: hunterIds,
      };
    }

    if (aliveHunters.length === 0) {
      return {
        ended: true,
        reason: `Boss ${boss.name} crushed all Hunters!`,
        explicitWinnerIds: [boss.id],
      };
    }

    if (ctx.timeRemaining <= 0) {
      return {
        ended: true,
        reason: `Boss ${boss.name} survived the raid!`,
        explicitWinnerIds: [boss.id],
      };
    }

    return { ended: false, reason: '' };
  }
}
