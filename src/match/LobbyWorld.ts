import type RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { ArenaCamera } from '../arena/ArenaCamera';
import { AudioManager } from '../core/AudioManager';
import { onLanguageChange, t } from '../core/i18n';
import { PlayerId, PlayerSlotConfig, SLIME_COLORS } from '../core/types';
import { LobbyWorldNetSnapshot } from '../net/NetProtocol';
import { SoftbodyNodeHit } from '../player/CharacterMesh';
import { createEmptyInputFrame, InputProvider, PlayerInputFrame } from '../player/InputProvider';
import { PlayerController } from '../player/PlayerController';
import { FIXED_PHYSICS_DT } from './RoundController';

export type LobbyStationId = 'settings' | 'wardrobe';

export const LOBBY_HALF_X = 6.8;
export const LOBBY_HALF_Z = 5.4;

export const LOBBY_STATIONS: Record<
  LobbyStationId,
  { x: number; z: number; interactRadius: number; boxHalfX: number; boxHalfZ: number; boxHeight: number }
> = {
  settings: {
    x: -3.7,
    z: -3.3,
    interactRadius: 2.55,
    boxHalfX: 1.05,
    boxHalfZ: 0.65,
    boxHeight: 1.65,
  },
  wardrobe: {
    x: 3.7,
    z: -3.3,
    interactRadius: 2.55,
    boxHalfX: 1.05,
    boxHalfZ: 0.62,
    boxHeight: 2.1,
  },
};

const LOBBY_SPAWN_POINTS: ReadonlyArray<{ x: number; y: number; z: number }> = [
  { x: -1.8, y: 1.15, z: 1.4 },
  { x: 1.8, y: 1.15, z: 1.4 },
  { x: -1.8, y: 1.15, z: -0.4 },
  { x: 1.8, y: 1.15, z: -0.4 },
  { x: -3.8, y: 1.15, z: 1.6 },
  { x: 3.8, y: 1.15, z: 1.6 },
  { x: 0.0, y: 1.15, z: 2.8 },
  { x: 0.0, y: 1.15, z: -0.8 },
  { x: -4.8, y: 1.15, z: 0.0 },
  { x: 4.8, y: 1.15, z: 0.0 },
  { x: -3.2, y: 1.15, z: 3.2 },
  { x: 3.2, y: 1.15, z: 3.2 },
  { x: -5.2, y: 1.15, z: 2.8 },
  { x: 5.2, y: 1.15, z: 2.8 },
  { x: -1.4, y: 1.15, z: 3.6 },
  { x: 1.4, y: 1.15, z: 3.6 },
];

/**
 * Shared 3D Lobby Deck + Interactive Stations (Settings Computer & Wardrobe Closet).
 * Mounted identically by both Host (LobbyWorld) and Remote /game/:CODE Clients (RemoteGameRenderer)!
 */
export class LobbyEnvironment3D {
  public readonly root = new THREE.Group();
  private readonly settingsRingMat: THREE.MeshBasicMaterial;
  private readonly wardrobeRingMat: THREE.MeshBasicMaterial;
  private readonly settingsRingMesh: THREE.Mesh;
  private readonly wardrobeRingMesh: THREE.Mesh;
  private readonly monitorScreenMat: THREE.MeshStandardMaterial;
  private readonly settingsSignSprite: THREE.Sprite;
  private readonly wardrobeSignSprite: THREE.Sprite;
  private readonly signHandles: Array<{
    canvas: HTMLCanvasElement;
    texture: THREE.CanvasTexture;
    accentHexCss: string;
    getLabel: () => string;
  }> = [];
  private readonly unsubLanguage: () => void;
  private readonly clickableGroups: Array<{ station: LobbyStationId; group: THREE.Object3D }> = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly raycaster = new THREE.Raycaster();

  constructor(private readonly scene: THREE.Scene) {
    // Bright cheerful toy-arcade sky
    scene.background = new THREE.Color(0x52c7f7);
    scene.fog = new THREE.Fog(0x7be0ff, 26, 62);

    // Lighting
    const hemi = new THREE.HemisphereLight(0xffffff, 0x89d6ff, 1.05);
    const sun = new THREE.DirectionalLight(0xfff9eb, 1.2);
    sun.position.set(11, 18, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 42;
    sun.shadow.camera.left = -11;
    sun.shadow.camera.right = 11;
    sun.shadow.camera.top = 11;
    sun.shadow.camera.bottom = -11;
    this.root.add(hemi, sun);

    // Main chunky lobby deck platform
    const deckGeo = new THREE.BoxGeometry(LOBBY_HALF_X * 2, 1.2, LOBBY_HALF_Z * 2);
    const deckMat = new THREE.MeshStandardMaterial({ color: 0xf4f7ff, roughness: 0.55 });
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.y = -0.6;
    deck.receiveShadow = true;
    this.root.add(deck);
    this.track(deckGeo, deckMat);

    // Dark cartoon base rim under deck
    const rimGeo = new THREE.BoxGeometry(LOBBY_HALF_X * 2 + 0.5, 0.72, LOBBY_HALF_Z * 2 + 0.5);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x1d233d, roughness: 0.7 });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.y = -0.96;
    this.root.add(rim);
    this.track(rimGeo, rimMat);

    // Subtle checkered arcade floor tiles
    const tileGeo = new THREE.PlaneGeometry(1.7, 1.7);
    tileGeo.rotateX(-Math.PI / 2);
    const tileMat = new THREE.MeshStandardMaterial({ color: 0xe3ecff, roughness: 0.65 });
    this.track(tileGeo, tileMat);
    for (let gx = -3; gx <= 3; gx++) {
      for (let gz = -2; gz <= 2; gz++) {
        if ((gx + gz) % 2 !== 0) continue;
        const t = new THREE.Mesh(tileGeo, tileMat);
        t.position.set(gx * 1.85, 0.012, gz * 1.9);
        t.receiveShadow = true;
        this.root.add(t);
      }
    }

    // Center party rug mat
    const rugGeo = new THREE.CylinderGeometry(2.35, 2.35, 0.03, 36);
    const rugMat = new THREE.MeshStandardMaterial({ color: 0xffe66d, roughness: 0.75 });
    const rug = new THREE.Mesh(rugGeo, rugMat);
    rug.position.set(0, 0.015, 0.7);
    rug.receiveShadow = true;
    const rugInnerGeo = new THREE.CylinderGeometry(1.85, 1.85, 0.035, 36);
    const rugInnerMat = new THREE.MeshStandardMaterial({ color: 0xff6b6b, roughness: 0.75 });
    const rugInner = new THREE.Mesh(rugInnerGeo, rugInnerMat);
    rugInner.position.set(0, 0.017, 0.7);
    this.root.add(rug, rugInner);
    this.track(rugGeo, rugMat, rugInnerGeo, rugInnerMat);

    // Translucent perimeter safety railings + corner posts (keeps everyone safely on the Lobby deck!)
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xa8e6ff,
      transparent: true,
      opacity: 0.36,
      roughness: 0.15,
    });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x202744, roughness: 0.5 });
    const railTopMat = new THREE.MeshStandardMaterial({ color: 0x00b4d8, roughness: 0.35 });
    this.track(railMat, postMat, railTopMat);

    const addWallRail = (w: number, d: number, x: number, z: number) => {
      const g = new THREE.BoxGeometry(w, 0.95, d);
      const m = new THREE.Mesh(g, railMat);
      m.position.set(x, 0.48, z);
      const barGeo = new THREE.BoxGeometry(w + 0.08, 0.14, d + 0.08);
      const bar = new THREE.Mesh(barGeo, railTopMat);
      bar.position.set(x, 0.96, z);
      this.root.add(m, bar);
      this.track(g, barGeo);
    };
    addWallRail(LOBBY_HALF_X * 2, 0.18, 0, -LOBBY_HALF_Z + 0.09);
    addWallRail(LOBBY_HALF_X * 2, 0.18, 0, LOBBY_HALF_Z - 0.09);
    addWallRail(0.18, LOBBY_HALF_Z * 2, -LOBBY_HALF_X + 0.09, 0);
    addWallRail(0.18, LOBBY_HALF_Z * 2, LOBBY_HALF_X - 0.09, 0);

    const postGeo = new THREE.CylinderGeometry(0.22, 0.24, 1.2, 12);
    this.track(postGeo);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(sx * (LOBBY_HALF_X - 0.12), 0.6, sz * (LOBBY_HALF_Z - 0.12));
        post.castShadow = true;
        this.root.add(post);
      }
    }

    // ===== STATION 1: SETTINGS COMPUTER DESK (LEFT) =====
    const sPos = LOBBY_STATIONS.settings;
    const settingsGroup = new THREE.Group();
    settingsGroup.position.set(sPos.x, 0, sPos.z);

    const deskGeo = new THREE.BoxGeometry(2.05, 0.88, 1.15);
    const deskMat = new THREE.MeshStandardMaterial({ color: 0x2b3356, roughness: 0.45 });
    const desk = new THREE.Mesh(deskGeo, deskMat);
    desk.position.y = 0.44;
    desk.castShadow = true;
    desk.receiveShadow = true;

    const deskTopGeo = new THREE.BoxGeometry(2.18, 0.14, 1.28);
    const deskTopMat = new THREE.MeshStandardMaterial({ color: 0x00b4d8, roughness: 0.35 });
    const deskTop = new THREE.Mesh(deskTopGeo, deskTopMat);
    deskTop.position.y = 0.92;
    deskTop.castShadow = true;

    const monitorBodyGeo = new THREE.BoxGeometry(1.36, 0.92, 0.34);
    const monitorBodyMat = new THREE.MeshStandardMaterial({ color: 0x1a1f36, roughness: 0.4 });
    const monitorBody = new THREE.Mesh(monitorBodyGeo, monitorBodyMat);
    monitorBody.position.set(0, 1.54, -0.14);
    monitorBody.castShadow = true;

    const screenGeo = new THREE.PlaneGeometry(1.14, 0.68);
    this.monitorScreenMat = new THREE.MeshStandardMaterial({
      color: 0x48e5ff,
      emissive: 0x00c8ff,
      emissiveIntensity: 0.72,
      roughness: 0.2,
    });
    const screen = new THREE.Mesh(screenGeo, this.monitorScreenMat);
    screen.position.set(0, 1.55, 0.04);

    const standGeo = new THREE.BoxGeometry(0.32, 0.26, 0.22);
    const stand = new THREE.Mesh(standGeo, monitorBodyMat);
    stand.position.set(0, 1.06, -0.14);

    const kbGeo = new THREE.BoxGeometry(0.92, 0.08, 0.36);
    const kbMat = new THREE.MeshStandardMaterial({ color: 0xe6eeff, roughness: 0.45 });
    const kb = new THREE.Mesh(kbGeo, kbMat);
    kb.position.set(0, 1.02, 0.34);

    settingsGroup.add(desk, deskTop, monitorBody, screen, stand, kb);
    this.root.add(settingsGroup);
    this.clickableGroups.push({ station: 'settings', group: settingsGroup });
    this.track(deskGeo, deskMat, deskTopGeo, deskTopMat, monitorBodyGeo, monitorBodyMat, screenGeo, this.monitorScreenMat, standGeo, kbGeo, kbMat);

    // Settings proximity floor ring + floating 3D label
    const ringGeo = new THREE.RingGeometry(1.85, 2.22, 40);
    ringGeo.rotateX(-Math.PI / 2);
    this.settingsRingMat = new THREE.MeshBasicMaterial({
      color: 0x00b4d8,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    });
    this.settingsRingMesh = new THREE.Mesh(ringGeo, this.settingsRingMat);
    this.settingsRingMesh.position.set(sPos.x, 0.04, sPos.z + 0.35);
    this.root.add(this.settingsRingMesh);
    this.track(ringGeo, this.settingsRingMat);

    this.settingsSignSprite = this.createStationSign(() => t('lobby.settingsPc'), '#00B4D8');
    this.settingsSignSprite.position.set(sPos.x, 2.65, sPos.z);
    this.root.add(this.settingsSignSprite);

    // ===== STATION 2: WARDROBE CLOSET (RIGHT) =====
    const wPos = LOBBY_STATIONS.wardrobe;
    const wardrobeGroup = new THREE.Group();
    wardrobeGroup.position.set(wPos.x, 0, wPos.z);

    const closetGeo = new THREE.BoxGeometry(2.0, 2.12, 1.1);
    const closetMat = new THREE.MeshStandardMaterial({ color: 0xff6b6b, roughness: 0.48 });
    const closet = new THREE.Mesh(closetGeo, closetMat);
    closet.position.y = 1.06;
    closet.castShadow = true;
    closet.receiveShadow = true;

    const closetTopGeo = new THREE.BoxGeometry(2.18, 0.2, 1.24);
    const closetTopMat = new THREE.MeshStandardMaterial({ color: 0xffb703, roughness: 0.4 });
    const closetTop = new THREE.Mesh(closetTopGeo, closetTopMat);
    closetTop.position.y = 2.18;
    closetTop.castShadow = true;

    // Two wardrobe doors + mirror + golden handles
    const doorGeo = new THREE.BoxGeometry(0.84, 1.72, 0.08);
    const doorMat = new THREE.MeshStandardMaterial({ color: 0xfff3d6, roughness: 0.45 });
    const leftDoor = new THREE.Mesh(doorGeo, doorMat);
    leftDoor.position.set(-0.46, 1.06, 0.56);
    const rightDoor = new THREE.Mesh(doorGeo, doorMat);
    rightDoor.position.set(0.46, 1.06, 0.56);

    const mirrorGeo = new THREE.PlaneGeometry(0.62, 1.18);
    const mirrorMat = new THREE.MeshStandardMaterial({
      color: 0xc2f5ff,
      emissive: 0x7be0ff,
      emissiveIntensity: 0.28,
      roughness: 0.12,
      metalness: 0.35,
    });
    const mirror = new THREE.Mesh(mirrorGeo, mirrorMat);
    mirror.position.set(-0.46, 1.12, 0.61);

    const handleGeo = new THREE.SphereGeometry(0.08, 10, 8);
    const handleMat = new THREE.MeshStandardMaterial({ color: 0x1d233d, roughness: 0.3 });
    const hLeft = new THREE.Mesh(handleGeo, handleMat);
    hLeft.position.set(-0.12, 1.02, 0.63);
    const hRight = new THREE.Mesh(handleGeo, handleMat);
    hRight.position.set(0.12, 1.02, 0.63);

    // Colorful paint/costume swatches perched along the wardrobe crown
    const swatchGeo = new THREE.SphereGeometry(0.16, 12, 10);
    this.track(swatchGeo);
    for (let i = 0; i < 4; i++) {
      const sMat = new THREE.MeshStandardMaterial({ color: SLIME_COLORS[i].hex, roughness: 0.35 });
      this.track(sMat);
      const orb = new THREE.Mesh(swatchGeo, sMat);
      orb.position.set(-0.66 + i * 0.44, 2.42, 0.05);
      orb.castShadow = true;
      wardrobeGroup.add(orb);
    }

    wardrobeGroup.add(closet, closetTop, leftDoor, rightDoor, mirror, hLeft, hRight);
    this.root.add(wardrobeGroup);
    this.clickableGroups.push({ station: 'wardrobe', group: wardrobeGroup });
    this.track(closetGeo, closetMat, closetTopGeo, closetTopMat, doorGeo, doorMat, mirrorGeo, mirrorMat, handleGeo, handleMat);

    // Wardrobe proximity floor ring + floating 3D label
    const wRingGeo = new THREE.RingGeometry(1.85, 2.22, 40);
    wRingGeo.rotateX(-Math.PI / 2);
    this.wardrobeRingMat = new THREE.MeshBasicMaterial({
      color: 0xffb703,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    });
    this.wardrobeRingMesh = new THREE.Mesh(wRingGeo, this.wardrobeRingMat);
    this.wardrobeRingMesh.position.set(wPos.x, 0.04, wPos.z + 0.35);
    this.root.add(this.wardrobeRingMesh);
    this.track(wRingGeo, this.wardrobeRingMat);

    this.wardrobeSignSprite = this.createStationSign(() => t('lobby.wardrobe'), '#FFB703');
    this.wardrobeSignSprite.position.set(wPos.x, 3.05, wPos.z);
    this.root.add(this.wardrobeSignSprite);

    this.unsubLanguage = onLanguageChange(() => this.refreshStationSigns());

    scene.add(this.root);
  }

  private track(...items: Array<{ dispose: () => void }>): void {
    this.disposables.push(...items);
  }

  private drawStationSignCanvas(
    canvas: HTMLCanvasElement,
    label: string,
    accentHexCss: string
  ): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#171A2B';
    roundRectPath(ctx, 10, 12, w - 20, h - 24, 24);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    roundRectPath(ctx, 16, 16, w - 32, h - 36, 20);
    ctx.fill();

    ctx.lineWidth = 6;
    ctx.strokeStyle = accentHexCss;
    roundRectPath(ctx, 16, 16, w - 32, h - 36, 20);
    ctx.stroke();

    const maxTextWidth = w - 68;
    let fontSize = 36;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    while (fontSize > 22) {
      ctx.font = `900 ${fontSize}px system-ui, -apple-system, Segoe UI, sans-serif`;
      if (ctx.measureText(label).width <= maxTextWidth) break;
      fontSize -= 2;
    }

    ctx.fillStyle = '#171A2B';
    ctx.fillText(label, w / 2, 47, maxTextWidth);
  }

  private createStationSign(getLabel: () => string, accentHexCss: string): THREE.Sprite {
    let mat: THREE.SpriteMaterial;
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = 440;
      canvas.height = 96;
      this.drawStationSignCanvas(canvas, getLabel(), accentHexCss);
      const tex = new THREE.CanvasTexture(canvas);
      this.track(tex);
      this.signHandles.push({ canvas, texture: tex, accentHexCss, getLabel });
      mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    } else {
      mat = new THREE.SpriteMaterial({ color: 0xffffff, transparent: true });
    }
    this.track(mat);
    const sp = new THREE.Sprite(mat);
    sp.scale.set(3.25, 0.74, 1);
    return sp;
  }

  public refreshStationSigns(): void {
    for (const handle of this.signHandles) {
      this.drawStationSignCanvas(handle.canvas, handle.getLabel(), handle.accentHexCss);
      handle.texture.needsUpdate = true;
    }
  }

  public updateVisuals(nearSettings: boolean, nearWardrobe: boolean, elapsed: number): void {
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.5);
    this.monitorScreenMat.emissiveIntensity = nearSettings ? 0.95 + pulse * 0.35 : 0.62 + pulse * 0.14;

    this.settingsRingMat.opacity = nearSettings ? 0.88 : 0.36;
    this.settingsRingMesh.scale.setScalar(nearSettings ? 1.04 + pulse * 0.06 : 1.0);

    this.wardrobeRingMat.opacity = nearWardrobe ? 0.9 : 0.36;
    this.wardrobeRingMesh.scale.setScalar(nearWardrobe ? 1.04 + pulse * 0.06 : 1.0);

    this.settingsSignSprite.position.y = 2.65 + Math.sin(elapsed * 2.6) * 0.08;
    this.wardrobeSignSprite.position.y = 3.05 + Math.sin(elapsed * 2.6 + 1.4) * 0.08;
  }

  /**
   * Resolves 3D softbody node collisions against the Lobby floor, perimeter walls, and station desks.
   */
  public resolveSoftbodyNode(wx: number, wy: number, wz: number, rad: number): SoftbodyNodeHit {
    let x = wx;
    let y = wy;
    let z = wz;
    let hit = false;
    let nx = 0;
    let ny = 0;
    let nz = 0;

    if (y < rad) {
      y = rad;
      hit = true;
      ny = 1;
    }

    const limX = LOBBY_HALF_X - 0.22 - rad;
    const limZ = LOBBY_HALF_Z - 0.22 - rad;
    if (x > limX) {
      x = limX;
      hit = true;
      nx = -1;
    } else if (x < -limX) {
      x = -limX;
      hit = true;
      nx = 1;
    }
    if (z > limZ) {
      z = limZ;
      hit = true;
      nz = -1;
    } else if (z < -limZ) {
      z = -limZ;
      hit = true;
      nz = 1;
    }

    // Station desk/wardrobe AABB push-out
    for (const st of Object.values(LOBBY_STATIONS)) {
      if (y < st.boxHeight + rad) {
        const dx = x - st.x;
        const dz = z - st.z;
        const penX = st.boxHalfX + rad - Math.abs(dx);
        const penZ = st.boxHalfZ + rad - Math.abs(dz);
        if (penX > 0 && penZ > 0) {
          hit = true;
          if (penX < penZ) {
            const sgn = dx >= 0 ? 1 : -1;
            x = st.x + sgn * (st.boxHalfX + rad);
            nx = sgn;
          } else {
            const sgn = dz >= 0 ? 1 : -1;
            z = st.z + sgn * (st.boxHalfZ + rad);
            nz = sgn;
          }
        }
      }
    }

    return { x, y, z, hit, nx, ny, nz };
  }

  /**
   * Raycasts pointer click (NDC [-1..1]) against the 3D Settings PC & Wardrobe models.
   */
  public pickStationAtNdc(ndcX: number, ndcY: number, camera: THREE.Camera): LobbyStationId | null {
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
    for (const entry of this.clickableGroups) {
      const hits = this.raycaster.intersectObject(entry.group, true);
      if (hits.length > 0) {
        return entry.station;
      }
    }
    return null;
  }

  public dispose(): void {
    this.unsubLanguage();
    this.signHandles.length = 0;
    this.scene.remove(this.root);
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
  }
}

export function getNearestLobbyStation(x: number, z: number): LobbyStationId | null {
  let best: LobbyStationId | null = null;
  let bestDist = Infinity;
  for (const id of ['settings', 'wardrobe'] as const) {
    const st = LOBBY_STATIONS[id];
    const d = Math.hypot(x - st.x, z - (st.z + 0.35));
    if (d <= st.interactRadius && d < bestDist) {
      bestDist = d;
      best = id;
    }
  }
  return best;
}

/**
 * Host-authoritative playable 3D Among Us-style Lobby simulation!
 * Players walk, jump, bump each other, and approach the Settings Computer or Wardrobe.
 */
export class LobbyWorld {
  public readonly env: LobbyEnvironment3D;
  private readonly world: RAPIER.World;
  private readonly players: Map<PlayerId, PlayerController> = new Map();
  private readonly botWander: Map<PlayerId, { angle: number; timer: number }> = new Map();
  private accumulator = 0;
  private elapsed = 0;
  private disposed = false;

  constructor(
    private readonly rapier: typeof RAPIER,
    private readonly scene: THREE.Scene,
    private readonly camera: ArenaCamera,
    private readonly audio: AudioManager,
    initialSlots: PlayerSlotConfig[]
  ) {
    this.world = new rapier.World({ x: 0, y: -22, z: 0 });
    this.env = new LobbyEnvironment3D(scene);
    this.buildPhysicsColliders();
    this.syncSlots(initialSlots);

    this.camera.resetEffects();
    this.camera.setMode('gameplay', 6.4);
  }

  private buildPhysicsColliders(): void {
    // Solid floor slab
    const floorBody = this.world.createRigidBody(this.rapier.RigidBodyDesc.fixed().setTranslation(0, -0.6, 0));
    this.world.createCollider(
      this.rapier.ColliderDesc.cuboid(LOBBY_HALF_X, 0.6, LOBBY_HALF_Z).setFriction(0).setRestitution(0),
      floorBody
    );

    // 4 perimeter safety walls so players can't fall off the Lobby deck
    const wallH = 2.6;
    const addWall = (hx: number, hz: number, x: number, z: number) => {
      const b = this.world.createRigidBody(this.rapier.RigidBodyDesc.fixed().setTranslation(x, wallH * 0.5, z));
      this.world.createCollider(this.rapier.ColliderDesc.cuboid(hx, wallH * 0.5, hz).setFriction(0), b);
    };
    addWall(LOBBY_HALF_X, 0.16, 0, -LOBBY_HALF_Z + 0.08);
    addWall(LOBBY_HALF_X, 0.16, 0, LOBBY_HALF_Z - 0.08);
    addWall(0.16, LOBBY_HALF_Z, -LOBBY_HALF_X + 0.08, 0);
    addWall(0.16, LOBBY_HALF_Z, LOBBY_HALF_X - 0.08, 0);

    // Station props colliders
    for (const st of Object.values(LOBBY_STATIONS)) {
      const b = this.world.createRigidBody(
        this.rapier.RigidBodyDesc.fixed().setTranslation(st.x, st.boxHeight * 0.5, st.z)
      );
      this.world.createCollider(
        this.rapier.ColliderDesc.cuboid(st.boxHalfX, st.boxHeight * 0.5, st.boxHalfZ).setFriction(0),
        b
      );
    }
  }

  /**
   * Synchronizes active player slots in-place without resetting existing players' positions!
   */
  public syncSlots(activeSlots: PlayerSlotConfig[]): void {
    if (this.disposed) return;
    const activeIds = new Set(activeSlots.map((s) => s.id));

    // Remove players whose slot was turned off or kicked
    for (const [pid, pc] of this.players) {
      if (!activeIds.has(pid)) {
        this.world.removeRigidBody(pc.rigidBody);
        pc.dispose(this.scene);
        this.players.delete(pid);
        this.botWander.delete(pid);
      }
    }

    // Add new active players or update existing players' color / input slot
    for (const slot of activeSlots) {
      const existing = this.players.get(slot.id);
      if (existing) {
        if (existing.inputSlot !== slot.input) {
          // Recreate cleanly preserving position if input mode switched (e.g. bot <-> human/remote)
          const pos = existing.getPosition();
          this.world.removeRigidBody(existing.rigidBody);
          existing.dispose(this.scene);
          const fresh = new PlayerController(
            slot.id,
            slot.name,
            slot.input,
            pos,
            this.rapier,
            this.world,
            this.scene,
            this.audio,
            slot.colorIndex,
            slot.hatId
          );
          this.players.set(slot.id, fresh);
        } else {
          existing.setColor(slot.colorIndex ?? slot.id);
          existing.setCosmeticHat(slot.hatId);
        }
      } else {
        const sp = LOBBY_SPAWN_POINTS[slot.id % LOBBY_SPAWN_POINTS.length];
        const fresh = new PlayerController(
          slot.id,
          slot.name,
          slot.input,
          { ...sp },
          this.rapier,
          this.world,
          this.scene,
          this.audio,
          slot.colorIndex,
          slot.hatId
        );
        this.players.set(slot.id, fresh);
        this.botWander.set(slot.id, { angle: slot.id * 1.9 + 0.5, timer: 0.8 + slot.id * 0.4 });
      }
    }
  }

  public getNearStation(playerId: PlayerId): LobbyStationId | null {
    const p = this.players.get(playerId);
    if (!p) return null;
    const pos = p.getPosition();
    return getNearestLobbyStation(pos.x, pos.z);
  }

  public getPlayerPosition(playerId: PlayerId): { x: number; y: number; z: number } | null {
    const p = this.players.get(playerId);
    return p ? p.getPosition() : null;
  }

  public update(
    dt: number,
    inputProvider: InputProvider | null,
    frozenSlotIds: ReadonlySet<PlayerId> = new Set(),
    onLocalStationInteract?: (playerId: PlayerId, station: LobbyStationId) => void
  ): void {
    if (this.disposed) return;
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    this.elapsed += clampedDt;
    this.accumulator += clampedDt;

    let steps = 0;
    while (this.accumulator >= FIXED_PHYSICS_DT && steps < 4) {
      this.stepFixed(FIXED_PHYSICS_DT, inputProvider, frozenSlotIds, onLocalStationInteract);
      inputProvider?.endTick();
      this.accumulator -= FIXED_PHYSICS_DT;
      steps++;
    }

    // Highlight stations whenever ANY active player stands inside their glowing pad
    let nearSettings = false;
    let nearWardrobe = false;
    for (const p of this.players.values()) {
      const pos = p.getPosition();
      const st = getNearestLobbyStation(pos.x, pos.z);
      if (st === 'settings') nearSettings = true;
      if (st === 'wardrobe') nearWardrobe = true;
    }
    this.env.updateVisuals(nearSettings, nearWardrobe, this.elapsed);

    // Gentle centered camera framing the whole lobby + stations
    const pList = [...this.players.values()];
    if (pList.length > 0) {
      let fx = 0;
      let fz = 0;
      for (const p of pList) {
        const pos = p.getPosition();
        fx += pos.x;
        fz += pos.z;
      }
      this.camera.update(clampedDt, {
        x: (fx / pList.length) * 0.35,
        y: 0,
        z: (fz / pList.length) * 0.35 - 0.5,
      });
    } else {
      this.camera.update(clampedDt, { x: 0, y: 0, z: -0.5 });
    }
  }

  private stepFixed(
    dt: number,
    inputProvider: InputProvider | null,
    frozenSlotIds: ReadonlySet<PlayerId>,
    onLocalStationInteract?: (playerId: PlayerId, station: LobbyStationId) => void
  ): void {
    const worldResolver = (wx: number, wy: number, wz: number, rad: number) =>
      this.env.resolveSoftbodyNode(wx, wy, wz, rad);

    const allPlayers = [...this.players.values()];
    const snapshots = allPlayers.map((p) => {
      const pos = p.getPosition();
      return {
        id: p.id,
        x: pos.x,
        y: pos.y,
        z: pos.z,
        radius: p.getColliderRadius(),
        halfHeight: p.getColliderHalfHeight(),
      };
    });

    for (const p of allPlayers) {
      let frame: PlayerInputFrame = createEmptyInputFrame();
      if (!frozenSlotIds.has(p.id)) {
        if (p.isBot) {
          frame = this.computeIdleBotInput(p, dt);
        } else if (inputProvider) {
          frame = inputProvider.pollSlot(p.inputSlot, p.id);
          // Check E / Action interaction for local players standing near a station
          if (frame.actionPressed && p.inputSlot !== 'remote' && onLocalStationInteract) {
            const pos = p.getPosition();
            const station = getNearestLobbyStation(pos.x, pos.z);
            if (station) {
              onLocalStationInteract(p.id, station);
            }
          }
        }
      }

      const rivals = snapshots.filter((s) => s.id !== p.id);
      p.fixedUpdate(dt, frame, true, worldResolver, rivals);

      // Safety bounce back if anyone ever slips below deck
      const after = p.getPosition();
      if (after.y < -2.0) {
        p.setPosition(0, 1.4, 1.2);
        p.setVelocity(0, 0, 0);
      }
    }

    // Playful softbody bumping between friends in Lobby
    for (let i = 0; i < allPlayers.length; i++) {
      for (let j = i + 1; j < allPlayers.length; j++) {
        const a = allPlayers[i];
        const b = allPlayers[j];
        const pa = a.getPosition();
        const pb = b.getPosition();
        const dx = pb.x - pa.x;
        const dz = pb.z - pa.z;
        const dist = Math.hypot(dx, dz);
        const minDist = a.getColliderRadius() + b.getColliderRadius() + 0.04;
        if (dist < minDist && dist > 0.001 && Math.abs(pa.y - pb.y) < 0.9) {
          const nx = dx / dist;
          const nz = dz / dist;
          const push = (minDist - dist) * 5.2;
          a.applyBodyShove(-nx * push, -nz * push);
          b.applyBodyShove(nx * push, nz * push);
        }
      }
    }

    this.world.step();
  }

  private computeIdleBotInput(p: PlayerController, dt: number): PlayerInputFrame {
    const out = createEmptyInputFrame();
    const state = this.botWander.get(p.id) ?? { angle: 0.7, timer: 1.0 };
    state.timer -= dt;
    if (state.timer <= 0) {
      state.angle = Math.random() * Math.PI * 2;
      state.timer = 1.4 + Math.random() * 1.8;
      if (p.isGrounded && Math.random() < 0.35) {
        out.jumpPressed = true;
        out.jumpHeld = true;
      }
    }
    this.botWander.set(p.id, state);

    const pos = p.getPosition();
    let dx = Math.cos(state.angle) * 0.55;
    let dz = Math.sin(state.angle) * 0.55;
    if (Math.abs(pos.x) > LOBBY_HALF_X - 1.6) dx = -Math.sign(pos.x);
    if (Math.abs(pos.z) > LOBBY_HALF_Z - 1.5) dz = -Math.sign(pos.z);
    if (pos.z < -1.8) dz += 0.8;
    const len = Math.hypot(dx, dz);
    if (len > 0.05) {
      out.moveX = (dx / len) * 0.65;
      out.moveZ = (dz / len) * 0.65;
    }
    return out;
  }

  public exportSnapshot(tick: number): LobbyWorldNetSnapshot {
    const players = [...this.players.values()].map((p) => {
      const pos = p.getPosition();
      const vel = p.getVelocity();
      return {
        id: p.id,
        x: Number(pos.x.toFixed(3)),
        y: Number(pos.y.toFixed(3)),
        z: Number(pos.z.toFixed(3)),
        vx: Number(vel.x.toFixed(2)),
        vy: Number(vel.y.toFixed(2)),
        vz: Number(vel.z.toFixed(2)),
        yaw: Number(p.getFacingYaw().toFixed(3)),
        grounded: p.isGrounded,
        colorIndex: p.colorIndex,
        hatId: p.cosmeticHatId,
      };
    });
    return { tick, players };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const p of this.players.values()) {
      p.dispose(this.scene);
    }
    this.players.clear();
    this.botWander.clear();
    this.env.dispose();
    this.world.free();
  }
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
