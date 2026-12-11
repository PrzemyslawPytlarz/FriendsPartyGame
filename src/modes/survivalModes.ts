import * as THREE from 'three';
import { PlayerRuntimeView, RoundContext } from '../core/RoundContext';
import { PlayerId } from '../core/types';
import { PlayerInputFrame } from '../player/InputProvider';
import { BaseGameMode, ModeEndCheck, ModeMetadata } from './BaseGameMode';

// 9. Laser Commander [Action: OVERCHARGE (Pilot only)]
export class LaserCommanderMode extends BaseGameMode {
  public readonly meta: ModeMetadata = {
    id: 'laser_commander',
    name: 'Laser Commander',
    description: 'One player operates an overhead Death Laser turret while runners dodge below!',
    rulesSummary: 'Pilot steers the laser beam (immune to displacement cards) & triggers Overcharge.',
    actionSpec: {
      label: 'OVERCHARGE',
      cooldown: 3.2,
      description: 'Widen and supercharge the Death Laser (Pilot only)',
      roleOnly: 'pilot',
    },
    showStandings: false,
    gridType: 'none',
    allowRespawn: false,
    accentColor: '#2B3A67',
    create: () => new LaserCommanderMode(),
  };

  private pilotId: PlayerId = 0;
  private beamX = 0;
  private beamZ = 0;
  private overchargeTimer = 0;
  private turretGroup: THREE.Group | null = null;
  private beamMesh: THREE.Mesh | null = null;
  private impactRing: THREE.Mesh | null = null;

  public onStart(ctx: RoundContext): void {
    super.onStart(ctx);
    const chosen = ctx.players[Math.floor(Math.random() * ctx.players.length)];
    this.pilotId = chosen.id;
    this.beamX = 0;
    this.beamZ = 0;
    this.overchargeTimer = 0;
    ctx.modeData.beamX = 0;
    ctx.modeData.beamZ = 0;

    for (const p of ctx.players) {
      if (p.id === this.pilotId) {
        p.role = 'pilot';
        p.movementLocked = true; // Protected from all displacement/kill Chaos Cards!
        p.setPosition(0, 6.4, -7.8);
        p.setOverheadTag('PILOT');
      } else {
        p.role = 'runner';
        p.setOverheadTag('RUNNER');
      }
    }

    // Build overhead turret perch + giant vertical Death Laser beam
    this.turretGroup = new THREE.Group();
    const perch = new THREE.Mesh(
      new THREE.CylinderGeometry(1.3, 1.0, 0.5, 16),
      new THREE.MeshStandardMaterial({ color: 0x2b2d42, roughness: 0.4 })
    );
    perch.position.set(0, 5.5, -7.8);
    this.turretGroup.add(perch);

    this.beamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48, 0.48, 12, 16),
      new THREE.MeshBasicMaterial({ color: 0xff2e63, transparent: true, opacity: 0.85 })
    );
    this.beamMesh.position.set(0, 6, 0);
    this.turretGroup.add(this.beamMesh);

    const ringGeo = new THREE.RingGeometry(0.55, 0.95, 24);
    ringGeo.rotateX(-Math.PI / 2);
    this.impactRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xffbe0b, side: THREE.DoubleSide })
    );
    this.impactRing.position.set(0, 0.08, 0);
    this.turretGroup.add(this.impactRing);

    ctx.scene.add(this.turretGroup);
    ctx.setModeStatus(`PILOT: ${chosen.name}`);
  }

  public onFixedUpdate(ctx: RoundContext, dt: number, inputs: Map<PlayerId, PlayerInputFrame>): void {
    const pilotInput = inputs.get(this.pilotId);
    this.overchargeTimer = Math.max(0, this.overchargeTimer - dt);

    const beamSpeed = this.overchargeTimer > 0 ? 6.6 : 4.6;
    if (pilotInput) {
      this.beamX += pilotInput.moveX * beamSpeed * dt;
      this.beamZ += pilotInput.moveZ * beamSpeed * dt;
    }
    const maxR = ctx.arena.halfExtent + 0.4;
    this.beamX = Math.max(-maxR, Math.min(maxR, this.beamX));
    this.beamZ = Math.max(-maxR, Math.min(maxR, this.beamZ));
    ctx.modeData.beamX = this.beamX;
    ctx.modeData.beamZ = this.beamZ;
    ctx.modeData.beamOvercharged = this.overchargeTimer > 0;

    const beamRadius = this.overchargeTimer > 0 ? 1.25 : 0.72;
    if (this.beamMesh && this.impactRing) {
      this.beamMesh.position.set(this.beamX, 5.8, this.beamZ);
      this.beamMesh.scale.set(beamRadius * 1.4, 1, beamRadius * 1.4);
      this.impactRing.position.set(this.beamX, 0.09, this.beamZ);
      this.impactRing.scale.setScalar(beamRadius * 1.25);
    }

    // Eliminate runners caught in the Death Laser (after 1.0s round start grace)
    if (ctx.elapsed > 1.0) {
      for (const p of ctx.getAlivePlayers()) {
        if (p.id === this.pilotId) continue;
        const pos = p.getPosition();
        const dist = Math.hypot(pos.x - this.beamX, pos.z - this.beamZ);
        if (dist <= beamRadius + 0.3) {
          ctx.eliminatePlayer(p.id, this.pilotId, 'Death Laser');
        }
      }
    }
  }

  public onPlayerAction(ctx: RoundContext, player: PlayerRuntimeView): boolean {
    if (player.id !== this.pilotId) return false;
    this.overchargeTimer = 1.8;
    ctx.audio.playLaser();
    ctx.addCameraTrauma(0.32);
    ctx.setModeStatus('OVERCHARGE!');
    return true;
  }

  public checkRoundEnd(ctx: RoundContext): ModeEndCheck {
    const runners = ctx.getAlivePlayers().filter((p) => p.id !== this.pilotId);
    if (runners.length === 0) {
      const pilot = ctx.getPlayer(this.pilotId);
      return {
        ended: true,
        reason: `${pilot?.name ?? 'Pilot'} zapped all runners!`,
        explicitWinnerIds: [this.pilotId],
      };
    }
    if (ctx.timeRemaining <= 0) {
      return {
        ended: true,
        reason: 'Runners survived the Death Laser!',
        explicitWinnerIds: runners.map((r) => r.id),
      };
    }
    return { ended: false, reason: '' };
  }

  public dispose(ctx: RoundContext): void {
    if (this.turretGroup) {
      ctx.scene.remove(this.turretGroup);
      this.turretGroup.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      this.turretGroup = null;
    }
  }
}

// 10. Laser Disco [Action: BLINK]
export class LaserDiscoMode extends BaseGameMode {
  public readonly meta: ModeMetadata = {
    id: 'laser_disco',
    name: 'Laser Disco',
    description: 'Jump over accelerating spinning 3D laser beams or Blink right through them!',
    rulesSummary: 'Jump or use short-range teleport Blink (Action) to dodge sweeping lasers.',
    actionSpec: { label: 'BLINK', cooldown: 2.0, description: 'Short-range teleport blink through lasers' },
    showStandings: false,
    gridType: 'none',
    allowRespawn: false,
    accentColor: '#2B3A67',
    create: () => new LaserDiscoMode(),
  };

  private discoGroup: THREE.Group | null = null;
  private angle = 0;
  private blinkGrace: Map<PlayerId, number> = new Map();

  public onStart(ctx: RoundContext): void {
    super.onStart(ctx);
    this.angle = 0;
    this.blinkGrace.clear();
    ctx.modeData.discoAngle = 0;

    this.discoGroup = new THREE.Group();
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 0.75, 1.2, 16),
      new THREE.MeshStandardMaterial({ color: 0x22263a, emissive: 0xff2e93, emissiveIntensity: 0.4 })
    );
    hub.position.y = 0.6;
    this.discoGroup.add(hub);

    // 2 perpendicular sweeping laser beams at knee/waist height (y = 0.55)
    const beamLen = ctx.arena.halfExtent * 2.26;
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xff1e7a });
    const beam1 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, beamLen, 10), beamMat);
    beam1.rotation.z = Math.PI / 2;
    beam1.position.y = 0.52;
    const beam2 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, beamLen, 10), beamMat);
    beam2.rotation.x = Math.PI / 2;
    beam2.position.y = 0.52;
    this.discoGroup.add(beam1, beam2);

    ctx.scene.add(this.discoGroup);
    ctx.setModeStatus(null);
  }

  public onFixedUpdate(ctx: RoundContext, dt: number): void {
    const angularSpeed = 0.72 + Math.min(2.1, ctx.elapsed * 0.055);
    this.angle += angularSpeed * dt;
    ctx.modeData.discoAngle = this.angle;
    if (this.discoGroup) {
      this.discoGroup.rotation.y = this.angle;
    }

    for (const [pid, t] of this.blinkGrace) {
      if (t - dt <= 0) this.blinkGrace.delete(pid);
      else this.blinkGrace.set(pid, t - dt);
    }

    if (ctx.elapsed < 1.2) return;

    const c = Math.cos(-this.angle);
    const s = Math.sin(-this.angle);
    for (const p of ctx.getAlivePlayers()) {
      if (this.blinkGrace.has(p.id)) continue;
      const pos = p.getPosition();
      // Players who jumped cleanly over y = 0.52 are safe!
      if (pos.y > 1.28) continue;
      const lx = pos.x * c - pos.z * s;
      const lz = pos.x * s + pos.z * c;
      const beamHalf = ctx.arena.halfExtent * 1.13;
      const hitBeam1 = Math.abs(lz) < 0.42 && Math.abs(lx) < beamHalf;
      const hitBeam2 = Math.abs(lx) < 0.42 && Math.abs(lz) < beamHalf;
      if (hitBeam1 || hitBeam2) {
        ctx.eliminatePlayer(p.id, null, 'Disco Laser');
      }
    }
  }

  public onPlayerAction(ctx: RoundContext, player: PlayerRuntimeView): boolean {
    // Pure teleport Blink (instant position warp, zero dash velocity!)
    const pos = player.getPosition();
    const yaw = player.getFacingYaw();
    const blinkDist = 2.6;
    const nx = pos.x + Math.sin(yaw) * blinkDist;
    const nz = pos.z + Math.cos(yaw) * blinkDist;
    ctx.entities.spawnShockwave(pos.x, pos.y, pos.z, 1.2, 0x00f5d4);
    player.setPosition(nx, pos.y + 0.12, nz);
    ctx.entities.spawnShockwave(nx, pos.y, nz, 1.4, 0xff2e93);
    this.blinkGrace.set(player.id, 0.22);
    ctx.audio.playBlink();
    return true;
  }

  public dispose(ctx: RoundContext): void {
    if (this.discoGroup) {
      ctx.scene.remove(this.discoGroup);
      this.discoGroup.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      this.discoGroup = null;
    }
  }
}

// 11. Meteor Shower [Action: SHIELD]
export class MeteorShowerMode extends BaseGameMode {
  public readonly meta: ModeMetadata = {
    id: 'meteor_shower',
    name: 'Meteor Shower',
    description: 'Dodge flaming meteors marked by warning rings! Action triggers a temporary Shield Bubble.',
    rulesSummary: 'Watch glowing floor rings for incoming meteors. Press Action for a 1.3s Shield!',
    actionSpec: { label: 'SHIELD', cooldown: 3.0, description: 'Activate brief protective Shield Bubble' },
    showStandings: false,
    gridType: 'none',
    allowRespawn: false,
    accentColor: '#2B3A67',
    create: () => new MeteorShowerMode(),
  };

  private spawnTimer = 0.6;

  public onStart(ctx: RoundContext): void {
    super.onStart(ctx);
    this.spawnTimer = 0.6;
    ctx.setModeStatus(null);
  }

  public onFixedUpdate(ctx: RoundContext, dt: number): void {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const interval = Math.max(0.32, 1.15 - ctx.elapsed * 0.022);
      this.spawnTimer = interval;
      const spread = ctx.arena.halfExtent - 0.8;
      // Aim 50% near a random alive player, 50% random spot
      const alive = ctx.getAlivePlayers();
      let tx = (Math.random() - 0.5) * 2 * spread;
      let tz = (Math.random() - 0.5) * 2 * spread;
      if (alive.length > 0 && Math.random() < 0.55) {
        const target = alive[Math.floor(Math.random() * alive.length)].getPosition();
        tx = target.x + (Math.random() - 0.5) * 2.4;
        tz = target.z + (Math.random() - 0.5) * 2.4;
      }
      ctx.entities.spawnMeteor(tx, tz, 1.35);
    }
  }

  public onPlayerAction(ctx: RoundContext, player: PlayerRuntimeView): boolean {
    player.shieldTimer = 1.35;
    ctx.audio.playShield();
    player.triggerSquash(-0.2);
    return true;
  }
}

// 12. Floor is Lava [Action: HIGH LEAP]
export class FloorIsLavaMode extends BaseGameMode {
  public readonly meta: ModeMetadata = {
    id: 'floor_is_lava',
    name: 'Floor is Lava',
    description: 'Climb elevated ledges and crates or trigger High Leap before the floor turns to molten lava!',
    rulesSummary: 'Get off the ground (y > 0.35m) whenever LAVA! erupts. Action gives a huge vertical High Leap.',
    actionSpec: { label: 'HIGH LEAP', cooldown: 2.2, description: 'Super vertical leap onto high ledges' },
    showStandings: false,
    gridType: 'none',
    allowRespawn: false,
    accentColor: '#2B3A67',
    create: () => new FloorIsLavaMode(),
  };

  private phase: 'safe' | 'warning' | 'lava' = 'safe';
  private phaseTimer = 3.2;

  public onStart(ctx: RoundContext): void {
    super.onStart(ctx);
    this.phase = 'safe';
    this.phaseTimer = 3.2;
    ctx.arena.setLavaHeight(-1.2, false);
    ctx.modeData.lavaWarning = false;
    ctx.modeData.lavaActive = false;
    ctx.setModeStatus(null);
  }

  public onFixedUpdate(ctx: RoundContext, dt: number): void {
    this.phaseTimer -= dt;
    if (this.phase === 'safe') {
      ctx.arena.setLavaHeight(-1.2, false);
      ctx.modeData.lavaWarning = false;
      ctx.modeData.lavaActive = false;
      if (this.phaseTimer <= 0) {
        this.phase = 'warning';
        this.phaseTimer = 2.4;
        ctx.audio.playWarning();
        ctx.setModeStatus('LAVA SOON!');
      }
    } else if (this.phase === 'warning') {
      const progress = 1 - Math.max(0, this.phaseTimer / 2.4);
      ctx.arena.setLavaHeight(-0.6 + progress * 0.72, true);
      ctx.modeData.lavaWarning = true;
      ctx.modeData.lavaActive = false;
      if (this.phaseTimer <= 0) {
        this.phase = 'lava';
        this.phaseTimer = 3.3;
        ctx.audio.playExplosion();
        ctx.addCameraTrauma(0.4);
        ctx.setModeStatus('LAVA!');
      }
    } else {
      ctx.arena.setLavaHeight(0.24, true);
      ctx.modeData.lavaWarning = false;
      ctx.modeData.lavaActive = true;
      for (const p of ctx.getAlivePlayers()) {
        const pos = p.getPosition();
        // Foot level below 0.32m touches the molten base floor (matched to 0.50m slime bottom)
        const footY = pos.y - 0.5 * p.scaleMultiplier;
        if (footY < 0.32) {
          ctx.eliminatePlayer(p.id, null, 'Molten Lava');
        }
      }
      if (this.phaseTimer <= 0) {
        this.phase = 'safe';
        this.phaseTimer = 3.0;
        ctx.arena.setLavaHeight(-1.2, false);
        ctx.setModeStatus('SAFE');
      }
    }
  }

  public onPlayerAction(ctx: RoundContext, player: PlayerRuntimeView): boolean {
    const vel = player.getVelocity();
    player.setVelocity(vel.x, 15.6, vel.z);
    player.triggerSquash(-0.34);
    ctx.audio.playBounce();
    return true;
  }

  public dispose(ctx: RoundContext): void {
    ctx.arena.setLavaHeight(-2, false);
  }
}

// 13. Red Light, Green Light [Move+Jump]
export class RedLightGreenLightMode extends BaseGameMode {
  public readonly meta: ModeMetadata = {
    id: 'red_light_green_light',
    name: 'Red Light, Green Light',
    description: 'Giant 3D Eye switches Green → Yellow → Red. Moving on Red shatters you instantly!',
    rulesSummary: 'Freeze completely on RED! Try nudging rivals right as Yellow turns to Red.',
    actionSpec: null,
    showStandings: false,
    gridType: 'none',
    allowRespawn: false,
    accentColor: '#2B3A67',
    create: () => new RedLightGreenLightMode(),
  };

  private state: 'green' | 'yellow' | 'red' = 'green';
  private stateTimer = 3.2;
  private redGrace = 0;
  private eyeGroup: THREE.Group | null = null;
  private irisMat: THREE.MeshStandardMaterial | null = null;
  private ringMat: THREE.MeshBasicMaterial | null = null;

  public onStart(ctx: RoundContext): void {
    super.onStart(ctx);
    this.state = 'green';
    this.stateTimer = 3.2;
    this.redGrace = 0;
    ctx.modeData.lightState = 'green';

    // Build Giant 3D Floating Eye at north edge
    this.eyeGroup = new THREE.Group();
    this.eyeGroup.position.set(0, 4.4, -8.8);
    const sclera = new THREE.Mesh(
      new THREE.SphereGeometry(1.65, 22, 18),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 })
    );
    this.irisMat = new THREE.MeshStandardMaterial({
      color: 0x2ed573,
      emissive: 0x2ed573,
      emissiveIntensity: 0.65,
    });
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 14), this.irisMat);
    iris.position.set(0, 0, 1.15);
    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0x111524 })
    );
    pupil.position.set(0, 0, 1.72);
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0x2ed573 });
    const halo = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.16, 10, 32), this.ringMat);
    this.eyeGroup.add(sclera, iris, pupil, halo);
    ctx.scene.add(this.eyeGroup);

    ctx.setModeStatus('GREEN');
  }

  public onFixedUpdate(ctx: RoundContext, dt: number): void {
    this.stateTimer -= dt;
    if (this.eyeGroup) {
      this.eyeGroup.position.y = 4.4 + Math.sin(ctx.elapsed * 2.6) * 0.22;
    }

    if (this.state === 'green' && this.stateTimer <= 0) {
      this.state = 'yellow';
      this.stateTimer = 1.05;
      ctx.modeData.lightState = 'yellow';
      this.setEyeColor(0xffc312);
      ctx.audio.playWarning();
      ctx.setModeStatus('YELLOW');
    } else if (this.state === 'yellow' && this.stateTimer <= 0) {
      this.state = 'red';
      this.stateTimer = 2.1 + Math.random() * 1.1;
      this.redGrace = 0.28;
      ctx.modeData.lightState = 'red';
      this.setEyeColor(0xff2e55);
      ctx.audio.playTick(true);
      ctx.setModeStatus('RED! FREEZE');
    } else if (this.state === 'red') {
      this.redGrace = Math.max(0, this.redGrace - dt);
      if (this.redGrace <= 0) {
        for (const p of ctx.getAlivePlayers()) {
          if (p.movementLocked) continue;
          const vel = p.getVelocity();
          const speed = Math.hypot(vel.x, vel.z);
          if (speed > 0.65) {
            ctx.eliminatePlayer(p.id, null, 'Moved on Red Light');
          }
        }
      }
      if (this.stateTimer <= 0) {
        this.state = 'green';
        this.stateTimer = 2.4 + Math.random() * 1.6;
        ctx.modeData.lightState = 'green';
        this.setEyeColor(0x2ed573);
        ctx.audio.playUiClick();
        ctx.setModeStatus('GREEN');
      }
    }
  }

  private setEyeColor(hex: number): void {
    if (this.irisMat) {
      this.irisMat.color.setHex(hex);
      this.irisMat.emissive.setHex(hex);
    }
    if (this.ringMat) {
      this.ringMat.color.setHex(hex);
    }
  }

  public dispose(ctx: RoundContext): void {
    if (this.eyeGroup) {
      ctx.scene.remove(this.eyeGroup);
      this.eyeGroup.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      this.eyeGroup = null;
    }
  }
}

// 14. Falling Blocks [Move+Jump]
const TETRIS_COLORS = [0x00f5d4, 0xffbe0b, 0x9b5de5, 0xff4757, 0x2ed573, 0x1e90ff];

export class FallingBlocksMode extends BaseGameMode {
  public readonly meta: ModeMetadata = {
    id: 'falling_blocks',
    name: 'Falling Blocks',
    description: 'Giant colorful Tetris blocks slam from the sky and stay as climbable obstacles!',
    rulesSummary: 'Dodge the falling block shadows so you aren’t crushed, then climb them!',
    actionSpec: null,
    showStandings: false,
    gridType: 'none',
    allowRespawn: false,
    accentColor: '#2B3A67',
    create: () => new FallingBlocksMode(),
  };

  private spawnTimer = 0.8;

  public onStart(ctx: RoundContext): void {
    super.onStart(ctx);
    this.spawnTimer = 0.8;
    ctx.setModeStatus(null);
  }

  public onFixedUpdate(ctx: RoundContext, dt: number): void {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = Math.max(0.75, 1.75 - ctx.elapsed * 0.025);
      const spread = ctx.arena.halfExtent - 2.0;
      const x = Math.round(((Math.random() - 0.5) * 2 * spread) / 1.5) * 1.5;
      const z = Math.round(((Math.random() - 0.5) * 2 * spread) / 1.5) * 1.5;
      const shapes: Array<[number, number, number]> = [
        [2.2, 1.35, 2.2],
        [3.2, 1.25, 1.6],
        [1.6, 1.25, 3.2],
        [2.0, 1.8, 2.0],
      ];
      const [w, h, d] = shapes[Math.floor(Math.random() * shapes.length)];
      const col = TETRIS_COLORS[Math.floor(Math.random() * TETRIS_COLORS.length)];
      ctx.entities.spawnFallingBlock(x, z, w, h, d, col);
    }
  }
}
