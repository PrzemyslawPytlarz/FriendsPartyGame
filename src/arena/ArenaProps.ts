import type RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from '../core/AudioManager';
import { Vec3Like } from '../core/types';
import type { PlayerController } from '../player/PlayerController';

export interface StaticBoxBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

/**
 * Pushable physics crate (climbable & shoveable). Works in full physics mode
 * and visual-only Codex preview mode (world = null).
 */
export class PushableCrate {
  public readonly group: THREE.Group;
  public readonly rigidBody: RAPIER.RigidBody | null = null;
  public readonly size: number;

  constructor(
    x: number,
    y: number,
    z: number,
    size: number,
    colorMain: number,
    colorFrame: number,
    rapier: typeof RAPIER | null,
    world: RAPIER.World | null
  ) {
    this.size = size;
    this.group = new THREE.Group();
    this.group.position.set(x, y, z);

    // Core inner block (slightly inset so outer frame strips never z-fight!)
    const innerSize = size * 0.88;
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(innerSize, innerSize, innerSize),
      new THREE.MeshStandardMaterial({ color: colorMain, roughness: 0.65 })
    );
    core.castShadow = true;
    core.receiveShadow = true;
    this.group.add(core);

    // Stylized frame cap strips cleanly separated from core faces
    const frameMat = new THREE.MeshStandardMaterial({ color: colorFrame, roughness: 0.5 });
    const barThick = size * 0.14;
    const edgeOffset = size * 0.43;

    // 4 vertical corner posts
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(barThick, size, barThick), frameMat);
        post.position.set(sx * edgeOffset, 0, sz * edgeOffset);
        post.castShadow = true;
        this.group.add(post);
      }
    }
    // Top & bottom rim rings (4 horizontal bars each, inset between posts to prevent overlap)
    const span = size - barThick * 2 - 0.01;
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const barX = new THREE.Mesh(new THREE.BoxGeometry(span, barThick, barThick), frameMat);
        barX.position.set(0, sy * edgeOffset, sz * edgeOffset);
        this.group.add(barX);
      }
      for (const sx of [-1, 1]) {
        const barZ = new THREE.Mesh(new THREE.BoxGeometry(barThick, barThick, span), frameMat);
        barZ.position.set(sx * edgeOffset, sy * edgeOffset, 0);
        this.group.add(barZ);
      }
    }

    if (rapier && world) {
      const bodyDesc = rapier.RigidBodyDesc.dynamic()
        .setTranslation(x, y, z)
        .setLinearDamping(3.8)
        .setAngularDamping(6.0);
      this.rigidBody = world.createRigidBody(bodyDesc);
      const colDesc = rapier.ColliderDesc.cuboid(size * 0.5, size * 0.5, size * 0.5)
        .setDensity(1.6)
        .setFriction(0.75)
        .setRestitution(0.05);
      world.createCollider(colDesc, this.rigidBody);
    }
  }

  public getPosition(): Vec3Like {
    if (this.rigidBody) {
      const t = this.rigidBody.translation();
      return { x: t.x, y: t.y, z: t.z };
    }
    return { x: this.group.position.x, y: this.group.position.y, z: this.group.position.z };
  }

  public syncVisual(): void {
    if (!this.rigidBody) return;
    const t = this.rigidBody.translation();
    const r = this.rigidBody.rotation();
    this.group.position.set(t.x, t.y, t.z);
    this.group.quaternion.set(r.x, r.y, r.z, r.w);
  }
}

/**
 * Kinematic moving platform (elevators, shuttles, conveyors, drifting floes, carousels).
 * Animates live in both gameplay AND Codex 3D previews.
 */
export class MovingPlatform {
  public readonly group: THREE.Group;
  public readonly rigidBody: RAPIER.RigidBody | null = null;
  public readonly width: number;
  public readonly height: number;
  public readonly depth: number;
  public readonly start: Vec3Like;
  public readonly end: Vec3Like;
  public readonly speed: number;
  public readonly phase: number;

  private elapsed = 0;
  private currentPos: Vec3Like;
  private velocity: Vec3Like = { x: 0, y: 0, z: 0 };

  constructor(opts: {
    start: Vec3Like;
    end: Vec3Like;
    width: number;
    height: number;
    depth: number;
    speed: number;
    phase?: number;
    baseColor: number;
    trimColor: number;
    rapier: typeof RAPIER | null;
    world: RAPIER.World | null;
  }) {
    this.start = { ...opts.start };
    this.end = { ...opts.end };
    this.width = opts.width;
    this.height = opts.height;
    this.depth = opts.depth;
    this.speed = opts.speed;
    this.phase = opts.phase ?? 0;
    this.currentPos = { ...opts.start };

    this.group = new THREE.Group();
    const trimH = Math.min(0.14, opts.height * 0.3);
    const bodyH = Math.max(0.08, opts.height - trimH);

    // Zero z-fighting: base sits cleanly underneath top trim cap
    const baseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(opts.width, bodyH, opts.depth),
      new THREE.MeshStandardMaterial({ color: opts.baseColor, roughness: 0.55 })
    );
    baseMesh.position.y = -trimH * 0.5;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;

    const trimMesh = new THREE.Mesh(
      new THREE.BoxGeometry(opts.width, trimH, opts.depth),
      new THREE.MeshStandardMaterial({ color: opts.trimColor, roughness: 0.35 })
    );
    trimMesh.position.y = bodyH * 0.5;
    trimMesh.castShadow = true;
    trimMesh.receiveShadow = true;

    this.group.add(baseMesh, trimMesh);
    this.group.position.set(this.start.x, this.start.y, this.start.z);

    if (opts.rapier && opts.world) {
      const bodyDesc = opts.rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(
        this.start.x,
        this.start.y,
        this.start.z
      );
      this.rigidBody = opts.world.createRigidBody(bodyDesc);
      const colDesc = opts.rapier.ColliderDesc.cuboid(
        opts.width * 0.5,
        opts.height * 0.5,
        opts.depth * 0.5
      ).setFriction(0.6);
      opts.world.createCollider(colDesc, this.rigidBody);
    }
  }

  public update(dt: number, players?: PlayerController[]): void {
    this.elapsed += dt;
    const t = 0.5 - 0.5 * Math.cos(this.elapsed * this.speed + this.phase);
    const nextX = this.start.x + (this.end.x - this.start.x) * t;
    const nextY = this.start.y + (this.end.y - this.start.y) * t;
    const nextZ = this.start.z + (this.end.z - this.start.z) * t;

    if (dt > 0.0001) {
      this.velocity = {
        x: (nextX - this.currentPos.x) / dt,
        y: (nextY - this.currentPos.y) / dt,
        z: (nextZ - this.currentPos.z) / dt,
      };
    }
    this.currentPos = { x: nextX, y: nextY, z: nextZ };
    this.group.position.set(nextX, nextY, nextZ);

    if (this.rigidBody) {
      this.rigidBody.setNextKinematicTranslation({ x: nextX, y: nextY, z: nextZ });
    }

    // Carry any standing players cleanly
    if (players) {
      const topY = nextY + this.height * 0.5;
      const halfW = this.width * 0.5 + 0.25;
      const halfD = this.depth * 0.5 + 0.25;
      for (const p of players) {
        if (!p.alive || p.movementLocked || !p.isGrounded) continue;
        const pos = p.getPosition();
        const footY = pos.y - (p.getColliderHalfHeight() + p.getColliderRadius());
        if (
          Math.abs(pos.x - nextX) <= halfW &&
          Math.abs(pos.z - nextZ) <= halfD &&
          Math.abs(footY - topY) <= 0.35
        ) {
          p.setPlatformCarry(this.velocity.x, this.velocity.z);
        }
      }
    }
  }

  public getTopY(): number {
    return this.currentPos.y + this.height * 0.5;
  }

  public containsXZ(x: number, z: number): boolean {
    return (
      Math.abs(x - this.currentPos.x) <= this.width * 0.5 &&
      Math.abs(z - this.currentPos.z) <= this.depth * 0.5
    );
  }
}

/**
 * Spring bounce pad launching players upward cleanly.
 */
export class BouncePad {
  public readonly group: THREE.Group;
  public readonly x: number;
  public readonly y: number;
  public readonly z: number;
  public readonly radius: number;
  public readonly launchSpeed: number;

  private readonly topDisc: THREE.Mesh;
  private animTimer = 0;
  private cooldownPerPlayer: Map<number, number> = new Map();

  constructor(
    x: number,
    floorTopY: number,
    z: number,
    colorHex = 0x2ed573,
    launchSpeed = 15.6,
    radius = 0.85
  ) {
    this.x = x;
    this.y = floorTopY;
    this.z = z;
    this.radius = radius;
    this.launchSpeed = launchSpeed;

    this.group = new THREE.Group();
    // Base ring sits cleanly above floorTopY (zero z-fighting)
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius * 1.08, 0.12, 20),
      new THREE.MeshStandardMaterial({ color: 0x24293d, roughness: 0.45 })
    );
    base.position.set(x, floorTopY + 0.06, z);
    base.receiveShadow = true;

    this.topDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.82, radius * 0.82, 0.1, 20),
      new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.3,
        roughness: 0.25,
      })
    );
    this.topDisc.position.set(x, floorTopY + 0.17, z);
    this.group.add(base, this.topDisc);
  }

  public update(dt: number, players?: PlayerController[], audio?: AudioManager): void {
    if (this.animTimer > 0) {
      this.animTimer = Math.max(0, this.animTimer - dt);
      const lift = Math.sin((this.animTimer / 0.22) * Math.PI) * 0.28;
      this.topDisc.position.y = this.y + 0.17 + lift;
    } else {
      this.topDisc.position.y = this.y + 0.17;
    }

    for (const [pid, cd] of this.cooldownPerPlayer) {
      if (cd - dt <= 0) this.cooldownPerPlayer.delete(pid);
      else this.cooldownPerPlayer.set(pid, cd - dt);
    }

    if (!players) return;
    for (const p of players) {
      if (!p.alive || p.movementLocked) continue;
      if (this.cooldownPerPlayer.has(p.id)) continue;
      const pos = p.getPosition();
      const footY = pos.y - (p.getColliderHalfHeight() + p.getColliderRadius());
      const dist = Math.hypot(pos.x - this.x, pos.z - this.z);
      if (dist <= this.radius + p.getColliderRadius() * 0.5 && Math.abs(footY - this.y) <= 0.5) {
        const curVel = p.getVelocity();
        p.rigidBody.setLinvel({ x: curVel.x, y: this.launchSpeed, z: curVel.z }, true);
        p.triggerSquash(-0.34);
        this.animTimer = 0.22;
        this.cooldownPerPlayer.set(p.id, 0.28);
        audio?.playBounce();
      }
    }
  }
}

/**
 * Glowing arcade pinball bumper that blasts players radially on impact.
 */
export class PinballBumper {
  public readonly group: THREE.Group;
  public readonly x: number;
  public readonly y: number;
  public readonly z: number;
  public readonly radius: number;
  public readonly force: number;
  public readonly rigidBody: RAPIER.RigidBody | null = null;

  private readonly capMesh: THREE.Mesh;
  private pulseTimer = 0;
  private cooldownPerPlayer: Map<number, number> = new Map();

  constructor(
    x: number,
    floorTopY: number,
    z: number,
    colorHex = 0xff2e93,
    rapier: typeof RAPIER | null,
    world: RAPIER.World | null,
    radius = 0.72,
    force = 9.2
  ) {
    this.x = x;
    this.y = floorTopY;
    this.z = z;
    this.radius = radius;
    this.force = force;

    this.group = new THREE.Group();
    this.group.position.set(x, floorTopY, z);

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.65, radius * 0.75, 0.62, 18),
      new THREE.MeshStandardMaterial({ color: 0x22263a, roughness: 0.4 })
    );
    stem.position.y = 0.31;
    stem.castShadow = true;

    this.capMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius * 0.94, 0.34, 20),
      new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.45,
        roughness: 0.2,
      })
    );
    this.capMesh.position.y = 0.79;
    this.capMesh.castShadow = true;

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.76, 0.07, 8, 22),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.98;

    this.group.add(stem, this.capMesh, ring);

    if (rapier && world) {
      const bodyDesc = rapier.RigidBodyDesc.fixed().setTranslation(x, floorTopY + 0.5, z);
      this.rigidBody = world.createRigidBody(bodyDesc);
      const colDesc = rapier.ColliderDesc.cylinder(0.5, radius * 0.85).setRestitution(0.2);
      world.createCollider(colDesc, this.rigidBody);
    }
  }

  public update(dt: number, players?: PlayerController[], audio?: AudioManager): void {
    if (this.pulseTimer > 0) {
      this.pulseTimer = Math.max(0, this.pulseTimer - dt);
      const s = 1 + Math.sin((this.pulseTimer / 0.18) * Math.PI) * 0.32;
      this.capMesh.scale.set(s, 1, s);
    } else {
      this.capMesh.scale.set(1, 1, 1);
    }

    for (const [pid, cd] of this.cooldownPerPlayer) {
      if (cd - dt <= 0) this.cooldownPerPlayer.delete(pid);
      else this.cooldownPerPlayer.set(pid, cd - dt);
    }

    if (!players) return;
    for (const p of players) {
      if (!p.alive || p.movementLocked) continue;
      if (this.cooldownPerPlayer.has(p.id)) continue;
      const pos = p.getPosition();
      const dx = pos.x - this.x;
      const dz = pos.z - this.z;
      const dist = Math.hypot(dx, dz);
      const hitDist = this.radius + p.getColliderRadius() + 0.16;
      if (dist <= hitDist && pos.y >= this.y - 0.2 && pos.y <= this.y + 1.8) {
        const nx = dist > 0.01 ? dx / dist : 1;
        const nz = dist > 0.01 ? dz / dist : 0;
        p.addKnockback(nx * this.force, 3.2, nz * this.force, false);
        this.pulseTimer = 0.18;
        this.cooldownPerPlayer.set(p.id, 0.22);
        audio?.playBumper();
      }
    }
  }
}
