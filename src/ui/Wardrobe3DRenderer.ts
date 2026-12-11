import * as THREE from 'three';
import { CosmeticHatId } from '../core/cosmetics';
import { CharacterMesh } from '../player/CharacterMesh';
import { buildHatMesh3D, disposeObject3D } from '../player/HatMeshFactory';

export type WardrobePreviewEntry =
  | {
      kind: 'hat';
      key?: string;
      element: HTMLElement;
      hatId: CosmeticHatId;
    }
  | {
      kind: 'slime';
      key?: string;
      element: HTMLElement;
      colorHex: number;
      colorCss?: string;
      hatId: CosmeticHatId;
      excited?: boolean;
      dimmed?: boolean;
      spin?: boolean;
    };

interface BaseSlot {
  key: string;
  element: HTMLElement;
  hoverTarget: Element;
  destCanvas: HTMLCanvasElement;
  destCtx: CanvasRenderingContext2D | null;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  angle: number;
  hovered: boolean;
  paintedOnce: boolean;
  onEnter: () => void;
  onLeave: () => void;
}

interface HatSlot extends BaseSlot {
  kind: 'hat';
  hatId: CosmeticHatId;
  pivot: THREE.Group;
}

interface SlimeSlot extends BaseSlot {
  kind: 'slime';
  colorHex: number;
  hatId: CosmeticHatId;
  excited: boolean;
  dimmed: boolean;
  spin: boolean;
  mesh: CharacterMesh;
  hopY: number;
  hopVy: number;
}

type PreviewSlot = HatSlot | SlimeSlot;

/**
 * Single shared offscreen WebGL renderer that blits live 3D frames directly into each
 * slot's own in-DOM 2D `<canvas>` child.
 *
 * Why in-DOM per-slot 2D canvases backed by ONE offscreen WebGLRenderer:
 * - Only 1 WebGL context ever exists (zero browser context limit issues)
 * - Scrolling (including Firefox APZ async compositor scroll) moves the 3D hats in 100%
 *   pixel-locked lock-step with their buttons — zero lag, zero snapping/jumping, native
 *   CSS `overflow: auto` clipping, and native hover `translateY` motion!
 * - Offscreen slots outside the scroll viewport are skipped on GPU after their initial paint.
 */
export class Wardrobe3DRenderer {
  private renderer: THREE.WebGLRenderer | null = null;
  private offscreenCanvas: HTMLCanvasElement | null = null;
  private offscreenW = 0;
  private offscreenH = 0;
  private slots: PreviewSlot[] = [];
  private slotsByKey: Map<string, PreviewSlot> = new Map();
  private rafId: number | null = null;
  private lastTime = 0;

  public mount(entries: WardrobePreviewEntry[]): void {
    if (typeof document === 'undefined' || entries.length === 0) {
      this.unmount();
      return;
    }

    if (!this.offscreenCanvas || !this.renderer) {
      this.offscreenCanvas = document.createElement('canvas');
      this.offscreenCanvas.width = 160;
      this.offscreenCanvas.height = 120;
      this.offscreenW = 160;
      this.offscreenH = 120;
      try {
        this.renderer = new THREE.WebGLRenderer({
          canvas: this.offscreenCanvas,
          antialias: true,
          alpha: true,
          powerPreference: 'high-performance',
        });
        this.renderer.setPixelRatio(1);
        this.renderer.setClearColor(0x000000, 0);
      } catch {
        this.unmount();
        return;
      }
    }

    const nextSlots: PreviewSlot[] = [];
    const nextByKey = new Map<string, PreviewSlot>();
    const reusedKeys = new Set<string>();

    entries.forEach((entry, idx) => {
      const key =
        entry.key ??
        (entry.kind === 'hat' ? `hat:${entry.hatId}:${idx}` : `slime:${idx}`);
      const existing = this.slotsByKey.get(key);

      if (existing && existing.kind === entry.kind) {
        reusedKeys.add(key);
        this.rebindSlotElement(existing, entry.element);

        if (existing.kind === 'slime' && entry.kind === 'slime') {
          if (existing.colorHex !== entry.colorHex) {
            existing.colorHex = entry.colorHex;
            existing.mesh.setBaseColor(entry.colorHex);
            existing.mesh.triggerSquash(0.18);
          }
          if (existing.hatId !== entry.hatId) {
            existing.hatId = entry.hatId;
            existing.mesh.setCosmeticHat(entry.hatId);
            existing.mesh.triggerSquash(0.16);
          }
          const nextExcited = Boolean(entry.excited);
          if (nextExcited && !existing.excited && entry.spin !== false) {
            existing.hopVy = 2.6;
            existing.mesh.triggerSquash(-0.24);
            existing.mesh.triggerImpact(0, 3.2, 0);
          }
          existing.excited = nextExcited;
          existing.dimmed = Boolean(entry.dimmed);
          existing.spin = entry.spin !== false;
          if (!existing.spin) existing.angle = 0;
          existing.mesh.setOpacity(existing.dimmed ? 0.42 : 1.0);
        } else if (existing.kind === 'hat' && entry.kind === 'hat' && existing.hatId !== entry.hatId) {
          reusedKeys.delete(key);
        }

        if (reusedKeys.has(key)) {
          nextSlots.push(existing);
          nextByKey.set(key, existing);
          return;
        }
      }

      const created = this.createSlot(entry, key, idx);
      nextSlots.push(created);
      nextByKey.set(key, created);
    });

    for (const old of this.slots) {
      if (!reusedKeys.has(old.key)) {
        this.disposeSlot(old);
      }
    }

    this.slots = nextSlots;
    this.slotsByKey = nextByKey;

    if (this.rafId === null) {
      this.lastTime = performance.now();
      this.loop(this.lastTime);
    }
  }

  /**
   * Triggers a gentle in-place softbody gulp squash on a mounted slime preview slot
   * (no jumping or spinning — slime stays firmly planted in place while absorbing points).
   */
  public triggerGulp(key: string): void {
    const slot = this.slotsByKey.get(key);
    if (!slot || slot.kind !== 'slime') return;
    slot.hopY = 0;
    slot.hopVy = 0;
    slot.mesh.triggerSquash(0.22);
  }

  private attachDestCanvas(element: HTMLElement, canvas: HTMLCanvasElement): void {
    if (canvas.parentElement !== element) {
      element.replaceChildren(canvas);
    }
  }

  private createSlot(entry: WardrobePreviewEntry, key: string, idx: number): PreviewSlot {
    const scene = new THREE.Scene();
    const ambient = new THREE.AmbientLight(0xffffff, 1.0);
    const keyLight = new THREE.DirectionalLight(0xfff7e6, 1.35);
    keyLight.position.set(2.8, 4.5, 3.8);
    const rimLight = new THREE.DirectionalLight(0x90d5ff, 0.55);
    rimLight.position.set(-2.6, 1.6, -2.5);
    scene.add(ambient, keyLight, rimLight);

    const destCanvas = document.createElement('canvas');
    destCanvas.className = 'wardrobe-slot-canvas';
    const destCtx = destCanvas.getContext('2d');
    this.attachDestCanvas(entry.element, destCanvas);

    const hoverTarget = entry.element.closest('button') ?? entry.element;

    if (entry.kind === 'hat') {
      const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
      const pivot = new THREE.Group();
      scene.add(pivot);

      const hatMesh = buildHatMesh3D(entry.hatId, 1.0);
      if (hatMesh) {
        const box = new THREE.Box3().setFromObject(hatMesh);
        const center = new THREE.Vector3();
        const size = new THREE.Vector3();
        box.getCenter(center);
        box.getSize(size);
        const maxDim = Math.max(0.35, size.x, size.y, size.z);
        const normScale = 1.18 / maxDim;
        hatMesh.position.set(-center.x * normScale, -center.y * normScale, -center.z * normScale);
        hatMesh.scale.setScalar(normScale);
        pivot.add(hatMesh);
      }
      camera.position.set(0, 0.52, 2.12);
      camera.lookAt(0, 0.0, 0);

      const slot: HatSlot = {
        kind: 'hat',
        key,
        hatId: entry.hatId,
        element: entry.element,
        hoverTarget,
        destCanvas,
        destCtx,
        scene,
        camera,
        pivot,
        angle: idx * 0.45,
        hovered: false,
        paintedOnce: false,
        onEnter: () => {
          slot.hovered = true;
        },
        onLeave: () => {
          slot.hovered = false;
        },
      };
      hoverTarget.addEventListener('mouseenter', slot.onEnter);
      hoverTarget.addEventListener('mouseleave', slot.onLeave);
      return slot;
    }

    // Real in-game 3D 14-node softbody CharacterMesh!
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
    camera.position.set(0, 0.68, 2.65);
    camera.lookAt(0, 0.14, 0);

    const css = entry.colorCss ?? `#${entry.colorHex.toString(16).padStart(6, '0')}`;
    const mesh = new CharacterMesh('', entry.colorHex, css);
    mesh.setCosmeticHat(entry.hatId);
    mesh.setOpacity(entry.dimmed ? 0.42 : 1.0);
    mesh.addToScene(scene);

    const spin = entry.spin !== false;
    const slot: SlimeSlot = {
      kind: 'slime',
      key,
      colorHex: entry.colorHex,
      hatId: entry.hatId,
      excited: Boolean(entry.excited),
      dimmed: Boolean(entry.dimmed),
      spin,
      element: entry.element,
      hoverTarget,
      destCanvas,
      destCtx,
      scene,
      camera,
      mesh,
      angle: spin ? 0.22 + (idx % 5) * 0.12 : 0,
      hopY: 0,
      hopVy: spin && entry.excited ? 2.4 : 0,
      hovered: false,
      paintedOnce: false,
      onEnter: () => {
        slot.hovered = true;
      },
      onLeave: () => {
        slot.hovered = false;
      },
    };
    hoverTarget.addEventListener('mouseenter', slot.onEnter);
    hoverTarget.addEventListener('mouseleave', slot.onLeave);

    mesh.updateVisual(0.016, 0, 0, 0, slot.angle, 0, true, -0.5);
    return slot;
  }

  private rebindSlotElement(slot: PreviewSlot, newElement: HTMLElement): void {
    const nextHover = newElement.closest('button') ?? newElement;
    if (slot.hoverTarget !== nextHover) {
      slot.hoverTarget.removeEventListener('mouseenter', slot.onEnter);
      slot.hoverTarget.removeEventListener('mouseleave', slot.onLeave);
      slot.hoverTarget = nextHover;
      slot.hoverTarget.addEventListener('mouseenter', slot.onEnter);
      slot.hoverTarget.addEventListener('mouseleave', slot.onLeave);
    }
    slot.element = newElement;
    this.attachDestCanvas(newElement, slot.destCanvas);
  }

  private disposeSlot(slot: PreviewSlot): void {
    slot.hoverTarget.removeEventListener('mouseenter', slot.onEnter);
    slot.hoverTarget.removeEventListener('mouseleave', slot.onLeave);
    slot.destCanvas.remove();
    if (slot.kind === 'slime') {
      slot.mesh.removeFromScene(slot.scene);
      slot.mesh.dispose();
    } else {
      disposeObject3D(slot.scene);
    }
  }

  private loop = (now: number): void => {
    if (!this.renderer || !this.offscreenCanvas) return;
    const dt = Math.min(0.04, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);

    // Pre-render margin so fast smooth/APZ scrolling never reveals an unpainted tile!
    const preRenderMargin = 140;

    for (const slot of this.slots) {
      if (!slot.element.isConnected || !slot.destCtx) continue;
      const rect = slot.element.getBoundingClientRect();
      if (rect.width < 8 || rect.height < 8) continue;

      let visTop = -preRenderMargin;
      let visBottom = h + preRenderMargin;
      const clipEl = slot.element.closest<HTMLElement>('[data-wardrobe-scroll-clip]');
      if (clipEl) {
        const clip = clipEl.getBoundingClientRect();
        visTop = Math.max(visTop, clip.top - preRenderMargin);
        visBottom = Math.min(visBottom, clip.bottom + preRenderMargin);
      }

      const inRenderWindow =
        rect.bottom >= visTop && rect.top <= visBottom && rect.right >= 0 && rect.left <= w;
      if (!inRenderWindow && slot.paintedOnce) continue;

      if (slot.kind === 'hat') {
        const speed = slot.hovered ? 2.6 : 1.05;
        slot.angle += dt * speed;
        slot.pivot.rotation.y = slot.angle;
        slot.pivot.position.y = Math.sin(slot.angle * 1.4) * 0.05;

        if (slot.hatId === 'propeller') {
          const blades = slot.pivot.getObjectByName('propeller_blades');
          if (blades) blades.rotation.y += dt * 14;
        } else if (slot.hatId === 'halo') {
          const halo = slot.pivot.getObjectByName('halo_ring');
          if (halo) halo.rotation.z = Math.sin(now * 0.004) * 0.08;
        } else if (slot.hatId === 'sprout') {
          const sprout = slot.pivot.getObjectByName('sprout_top');
          if (sprout) sprout.rotation.z = Math.sin(now * 0.005) * 0.14;
        } else if (slot.hatId === 'antenna') {
          const ant = slot.pivot.getObjectByName('antenna_top');
          if (ant) ant.rotation.z = Math.sin(now * 0.006) * 0.12;
        } else if (slot.hatId === 'cake') {
          const flame = slot.pivot.getObjectByName('cake_flame');
          if (flame) {
            const flick = 0.88 + Math.sin(now * 0.022) * 0.18;
            flame.scale.set(0.95, flick, 0.95);
          }
        } else if (slot.hatId === 'ufo') {
          const ufo = slot.pivot.getObjectByName('ufo_top');
          if (ufo) ufo.rotation.y += dt * 2.2;
        }
      } else {
        if (slot.spin) {
          const spinSpeed = slot.excited ? 1.85 : slot.hovered ? 1.55 : 0.45;
          slot.angle += dt * spinSpeed;
        } else {
          slot.angle = 0;
        }

        if (slot.hopY > 0 || slot.hopVy > 0) {
          slot.hopVy -= 15.5 * dt;
          slot.hopY += slot.hopVy * dt;
          if (slot.hopY <= 0) {
            slot.hopY = 0;
            if (slot.hopVy < -1.2) {
              slot.mesh.triggerSquash(0.22);
            }
            slot.hopVy = 0;
          }
        }

        const grounded = slot.hopY <= 0.01;
        const horizSpeed = slot.spin ? (slot.excited ? 1.8 : 0.35) : 0;
        slot.mesh.updateVisual(
          dt,
          0,
          slot.hopY,
          0,
          slot.angle,
          horizSpeed,
          grounded,
          -0.5,
          0,
          slot.hopVy,
          0
        );
      }

      const targetW = Math.max(32, Math.round(rect.width * dpr));
      const targetH = Math.max(32, Math.round(rect.height * dpr));

      if (this.offscreenW !== targetW || this.offscreenH !== targetH) {
        this.offscreenW = targetW;
        this.offscreenH = targetH;
        this.renderer.setSize(targetW, targetH, false);
      }
      if (slot.destCanvas.width !== targetW || slot.destCanvas.height !== targetH) {
        slot.destCanvas.width = targetW;
        slot.destCanvas.height = targetH;
      }

      slot.camera.aspect = targetW / targetH;
      slot.camera.updateProjectionMatrix();

      this.renderer.clear();
      this.renderer.render(slot.scene, slot.camera);

      slot.destCtx.clearRect(0, 0, targetW, targetH);
      slot.destCtx.drawImage(this.offscreenCanvas, 0, 0, targetW, targetH);
      slot.paintedOnce = true;
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  public unmount(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    for (const slot of this.slots) {
      this.disposeSlot(slot);
    }
    this.slots = [];
    this.slotsByKey.clear();

    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    this.offscreenCanvas = null;
    this.offscreenW = 0;
    this.offscreenH = 0;
  }
}
