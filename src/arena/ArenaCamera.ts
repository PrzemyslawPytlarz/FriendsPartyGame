import * as THREE from 'three';
import { Vec3Like } from '../core/types';

export type CameraMode = 'menu_orbit' | 'gameplay';

/**
 * Tightly framed angled 2.5D/top-down diorama camera (FOV 41°) filling ~85-90%
 * of vertical viewport space, supporting screen shake trauma, Dizzy Camera roll,
 * and live menu orbit mode.
 */
export class ArenaCamera {
  public readonly camera: THREE.PerspectiveCamera;
  private mode: CameraMode = 'menu_orbit';
  private arenaHalfExtent = 7.5;
  private orbitAngle = 0.55;
  private trauma = 0;
  private rollWobbleIntensity = 0;
  private elapsed = 0;
  private smoothedTarget = new THREE.Vector3(0, 0.4, 0);

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(41, aspect, 0.5, 160);
    this.camera.position.set(0, 17.5, 14.5);
    this.camera.lookAt(0, 0, 0);
  }

  public setAspect(aspect: number): void {
    this.camera.aspect = Math.max(0.4, aspect);
    this.camera.updateProjectionMatrix();
  }

  public setMode(mode: CameraMode, arenaHalfExtent = 7.5): void {
    this.mode = mode;
    this.arenaHalfExtent = arenaHalfExtent;
    if (mode === 'gameplay') {
      this.smoothedTarget.set(0, 0.25, 0.35);
    }
  }

  public addTrauma(amount: number): void {
    this.trauma = Math.min(1.0, this.trauma + Math.max(0, amount));
  }

  public setRollWobble(intensity: number): void {
    this.rollWobbleIntensity = Math.max(0, intensity);
  }

  public resetEffects(): void {
    this.trauma = 0;
    this.rollWobbleIntensity = 0;
  }

  public update(dt: number, focusPoint?: Vec3Like): void {
    this.elapsed += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.9);

    if (this.mode === 'menu_orbit') {
      this.orbitAngle += dt * 0.24;
      const radius = this.arenaHalfExtent * 2.55;
      const height = this.arenaHalfExtent * 1.85;
      this.camera.position.set(
        Math.cos(this.orbitAngle) * radius,
        height,
        Math.sin(this.orbitAngle) * radius
      );
      this.camera.lookAt(0, 0.2, 0);
      return;
    }

    // Gameplay tight diorama framing (~85-90% vertical fill of 15x15m arena)
    const desiredTargetX = focusPoint ? THREE.MathUtils.clamp(focusPoint.x * 0.14, -1.3, 1.3) : 0;
    const desiredTargetZ = focusPoint ? THREE.MathUtils.clamp(focusPoint.z * 0.14, -1.1, 1.3) : 0.3;
    this.smoothedTarget.x += (desiredTargetX - this.smoothedTarget.x) * Math.min(1, dt * 4.5);
    this.smoothedTarget.y += (0.2 - this.smoothedTarget.y) * Math.min(1, dt * 4.5);
    this.smoothedTarget.z += (desiredTargetZ - this.smoothedTarget.z) * Math.min(1, dt * 4.5);

    // Adjust slightly on narrow viewports so full horizontal width stays visible
    const aspectPad = this.camera.aspect < 1.35 ? 1.35 / this.camera.aspect : 1.0;
    const baseDist = this.arenaHalfExtent * 2.48 * aspectPad;
    const pitchRad = THREE.MathUtils.degToRad(52.5);

    const shake = this.trauma * this.trauma;
    const shakeX = (Math.sin(this.elapsed * 63.1) * 0.65 + Math.cos(this.elapsed * 41.7) * 0.35) * shake * 0.72;
    const shakeY = (Math.cos(this.elapsed * 57.3) * 0.65 + Math.sin(this.elapsed * 37.9) * 0.35) * shake * 0.55;

    const camX = this.smoothedTarget.x + shakeX;
    const camY = this.smoothedTarget.y + Math.sin(pitchRad) * baseDist + shakeY;
    const camZ = this.smoothedTarget.z + Math.cos(pitchRad) * baseDist;

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(this.smoothedTarget.x, this.smoothedTarget.y, this.smoothedTarget.z);

    // Dizzy Camera roll wobble + tiny trauma roll
    const dizzyRoll =
      this.rollWobbleIntensity > 0
        ? Math.sin(this.elapsed * 2.3) * 0.18 * this.rollWobbleIntensity
        : 0;
    const traumaRoll = Math.sin(this.elapsed * 47.0) * shake * 0.04;
    if (dizzyRoll !== 0 || traumaRoll !== 0) {
      this.camera.rotateZ(dizzyRoll + traumaRoll);
    }
  }
}
