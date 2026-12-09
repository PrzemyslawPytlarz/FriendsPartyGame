import * as THREE from 'three';
import { BaseArena, MapMetadata } from '../arena/BaseArena';

interface PreviewSlot {
  element: HTMLElement;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  arena: BaseArena;
  angle: number;
  hovered: boolean;
  visible: boolean;
  onEnter: () => void;
  onLeave: () => void;
}

/**
 * Single shared WebGLRenderer drawing all 12 Arena Map live spinning 3D diorama
 * previews via setScissor/setViewport (avoids Chrome WebGL context limits,
 * animates MovingPlatforms live, spins faster on hover, and pauses offscreen cards).
 */
export class DioramaPreviewRenderer {
  private renderer: THREE.WebGLRenderer | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private slots: PreviewSlot[] = [];
  private observer: IntersectionObserver | null = null;
  private rafId: number | null = null;
  private lastTime = 0;

  public mount(entries: Array<{ element: HTMLElement; meta: MapMetadata }>): void {
    this.unmount();
    if (typeof document === 'undefined' || entries.length === 0) return;

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'codex-diorama-overlay-canvas';
    document.body.appendChild(this.canvas);

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      this.renderer.setScissorTest(true);
    } catch {
      this.unmount();
      return;
    }

    if (typeof IntersectionObserver !== 'undefined') {
      this.observer = new IntersectionObserver(
        (ioEntries) => {
          for (const ioe of ioEntries) {
            const slot = this.slots.find((s) => s.element === ioe.target);
            if (slot) {
              slot.visible = ioe.isIntersecting;
            }
          }
        },
        { threshold: 0.02 }
      );
    }

    entries.forEach(({ element, meta }, idx) => {
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(40, 1.55, 0.5, 110);
      const arena = new BaseArena(meta, scene, null, null, 'none');

      const slot: PreviewSlot = {
        element,
        scene,
        camera,
        arena,
        angle: idx * 0.65,
        hovered: false,
        visible: true,
        onEnter: () => {
          slot.hovered = true;
        },
        onLeave: () => {
          slot.hovered = false;
        },
      };

      element.addEventListener('mouseenter', slot.onEnter);
      element.addEventListener('mouseleave', slot.onLeave);
      this.observer?.observe(element);
      this.slots.push(slot);
    });

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  private loop = (now: number): void => {
    if (!this.renderer || !this.canvas) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    const w = window.innerWidth;
    const h = window.innerHeight;
    if (this.canvas.width !== Math.floor(w * this.renderer.getPixelRatio()) ||
        this.canvas.height !== Math.floor(h * this.renderer.getPixelRatio())) {
      this.renderer.setSize(w, h, false);
    }

    this.renderer.setScissorTest(false);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear();
    this.renderer.setScissorTest(true);

    for (const slot of this.slots) {
      if (!slot.visible) continue;
      const rect = slot.element.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10 || rect.bottom < 0 || rect.top > h) {
        continue;
      }

      // Spin faster on hover & animate MovingPlatforms live!
      const spinSpeed = slot.hovered ? 1.55 : 0.45;
      slot.angle += dt * spinSpeed;
      slot.arena.update(dt);

      const radius = 19.5;
      slot.camera.aspect = rect.width / rect.height;
      slot.camera.updateProjectionMatrix();
      slot.camera.position.set(
        Math.cos(slot.angle) * radius,
        14.2,
        Math.sin(slot.angle) * radius
      );
      slot.camera.lookAt(0, 0.35, 0);

      const left = Math.max(0, Math.floor(rect.left));
      const bottom = Math.max(0, Math.floor(h - rect.bottom));
      const width = Math.floor(rect.width);
      const height = Math.floor(rect.height);

      this.renderer.setViewport(left, bottom, width, height);
      this.renderer.setScissor(left, bottom, width, height);
      this.renderer.render(slot.scene, slot.camera);
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  public unmount(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.observer?.disconnect();
    this.observer = null;
    for (const slot of this.slots) {
      slot.element.removeEventListener('mouseenter', slot.onEnter);
      slot.element.removeEventListener('mouseleave', slot.onLeave);
      slot.arena.dispose();
    }
    this.slots = [];
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    if (this.canvas) {
      this.canvas.remove();
      this.canvas = null;
    }
  }
}
