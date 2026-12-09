import { InputSlotType } from '../core/types';

export interface PlayerInputFrame {
  moveX: number; // -1..1
  moveZ: number; // -1..1
  jumpHeld: boolean;
  jumpPressed: boolean;
  actionHeld: boolean;
  actionPressed: boolean;
}

export interface UiNavPulse {
  dx: number; // -1, 0, 1
  dz: number; // -1, 0, 1
  confirm: boolean;
  cancel: boolean;
}

export function createEmptyInputFrame(): PlayerInputFrame {
  return {
    moveX: 0,
    moveZ: 0,
    jumpHeld: false,
    jumpPressed: false,
    actionHeld: false,
    actionPressed: false,
  };
}

export class InputProvider {
  private keysDown: Set<string> = new Set();
  private keysPressedSinceTick: Set<string> = new Set();
  private prevGamepadButtons: Map<number, boolean[]> = new Map();
  private navRepeatTimers: Map<string, number> = new Map();
  private globalKeyHandlers: Set<(code: string, e: KeyboardEvent) => void> = new Set();
  private attached = false;

  private readonly onKeyDownBound = (e: KeyboardEvent) => this.handleKeyDown(e);
  private readonly onKeyUpBound = (e: KeyboardEvent) => this.handleKeyUp(e);
  private readonly onBlurBound = () => {
    this.keysDown.clear();
    this.keysPressedSinceTick.clear();
  };

  public attach(): void {
    if (this.attached || typeof window === 'undefined') return;
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    this.attached = true;
  }

  public detach(): void {
    if (!this.attached || typeof window === 'undefined') return;
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    this.attached = false;
  }

  public onGlobalKeyDown(handler: (code: string, e: KeyboardEvent) => void): () => void {
    this.globalKeyHandlers.add(handler);
    return () => this.globalKeyHandlers.delete(handler);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    // Do not hijack typing inside lobby text inputs
    const tag = (e.target as HTMLElement | null)?.tagName;
    const isTextInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

    if (e.code === 'F1') {
      e.preventDefault();
    }

    if (!isTextInput) {
      if (
        e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Slash'
      ) {
        e.preventDefault();
      }
      if (!this.keysDown.has(e.code)) {
        this.keysPressedSinceTick.add(e.code);
      }
      this.keysDown.add(e.code);
    }

    if (!isTextInput || e.code === 'F1' || e.code === 'Escape') {
      for (const h of this.globalKeyHandlers) {
        h(e.code, e);
      }
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keysDown.delete(e.code);
  }

  public isKeyDown(code: string): boolean {
    return this.keysDown.has(code);
  }

  public consumeKeyPressed(code: string): boolean {
    if (this.keysPressedSinceTick.has(code)) {
      this.keysPressedSinceTick.delete(code);
      return true;
    }
    return false;
  }

  /**
   * Call once after all consumers have read their frame input.
   */
  public endTick(): void {
    this.keysPressedSinceTick.clear();
    if (typeof navigator !== 'undefined' && navigator.getGamepads) {
      const pads = navigator.getGamepads();
      for (let i = 0; i < pads.length; i++) {
        const pad = pads[i];
        if (!pad) continue;
        this.prevGamepadButtons.set(
          i,
          pad.buttons.map((b) => b.pressed)
        );
      }
    }
  }

  public getConnectedGamepadCount(): number {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return 0;
    const pads = navigator.getGamepads();
    let count = 0;
    for (const p of pads) {
      if (p && p.connected) count++;
    }
    return count;
  }

  public pollSlot(slot: InputSlotType): PlayerInputFrame {
    if (slot === 'keyboard_p1') {
      return this.pollKeyboardP1();
    }
    if (slot === 'keyboard_p2') {
      return this.pollKeyboardP2();
    }
    if (slot.startsWith('gamepad_')) {
      const idx = Number(slot.split('_')[1] ?? 0);
      return this.pollGamepad(idx);
    }
    return createEmptyInputFrame();
  }

  private pollKeyboardP1(): PlayerInputFrame {
    let moveX = 0;
    let moveZ = 0;
    if (this.keysDown.has('KeyA')) moveX -= 1;
    if (this.keysDown.has('KeyD')) moveX += 1;
    if (this.keysDown.has('KeyW')) moveZ -= 1;
    if (this.keysDown.has('KeyS')) moveZ += 1;
    const len = Math.hypot(moveX, moveZ);
    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }

    const jumpHeld = this.keysDown.has('Space');
    const jumpPressed = this.keysPressedSinceTick.has('Space');
    const actionHeld = this.keysDown.has('KeyE') || this.keysDown.has('ShiftLeft');
    const actionPressed =
      this.keysPressedSinceTick.has('KeyE') || this.keysPressedSinceTick.has('ShiftLeft');

    return { moveX, moveZ, jumpHeld, jumpPressed, actionHeld, actionPressed };
  }

  private pollKeyboardP2(): PlayerInputFrame {
    let moveX = 0;
    let moveZ = 0;
    if (this.keysDown.has('ArrowLeft')) moveX -= 1;
    if (this.keysDown.has('ArrowRight')) moveX += 1;
    if (this.keysDown.has('ArrowUp')) moveZ -= 1;
    if (this.keysDown.has('ArrowDown')) moveZ += 1;
    const len = Math.hypot(moveX, moveZ);
    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }

    const jumpHeld = this.keysDown.has('Slash') || this.keysDown.has('ControlRight');
    const jumpPressed =
      this.keysPressedSinceTick.has('Slash') || this.keysPressedSinceTick.has('ControlRight');
    const actionHeld = this.keysDown.has('ShiftRight') || this.keysDown.has('Enter');
    const actionPressed =
      this.keysPressedSinceTick.has('ShiftRight') || this.keysPressedSinceTick.has('Enter');

    return { moveX, moveZ, jumpHeld, jumpPressed, actionHeld, actionPressed };
  }

  private pollGamepad(index: number): PlayerInputFrame {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) {
      return createEmptyInputFrame();
    }
    const pads = navigator.getGamepads();
    const pad = pads[index];
    if (!pad || !pad.connected) return createEmptyInputFrame();

    const prev = this.prevGamepadButtons.get(index) ?? [];
    const deadzone = 0.22;

    let moveX = Math.abs(pad.axes[0] ?? 0) > deadzone ? pad.axes[0] : 0;
    let moveZ = Math.abs(pad.axes[1] ?? 0) > deadzone ? pad.axes[1] : 0;

    // D-Pad override
    if (pad.buttons[14]?.pressed) moveX = -1;
    if (pad.buttons[15]?.pressed) moveX = 1;
    if (pad.buttons[12]?.pressed) moveZ = -1;
    if (pad.buttons[13]?.pressed) moveZ = 1;

    const len = Math.hypot(moveX, moveZ);
    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }

    const jumpHeld = Boolean(pad.buttons[0]?.pressed);
    const jumpPressed = jumpHeld && !prev[0];

    const actionHeld = Boolean(
      pad.buttons[2]?.pressed || pad.buttons[1]?.pressed || pad.buttons[5]?.pressed
    );
    const actionPressed =
      (Boolean(pad.buttons[2]?.pressed) && !prev[2]) ||
      (Boolean(pad.buttons[1]?.pressed) && !prev[1]) ||
      (Boolean(pad.buttons[5]?.pressed) && !prev[5]);

    return { moveX, moveZ, jumpHeld, jumpPressed, actionHeld, actionPressed };
  }

  /**
   * Produces throttled directional pulses for UI navigation (Mode Vote & Chaos Draft).
   */
  public pollUiNav(slot: InputSlotType, dt: number): UiNavPulse {
    const frame = this.pollSlot(slot);
    const key = `nav_${slot}`;
    let timer = (this.navRepeatTimers.get(key) ?? 0) - dt;
    let dx = 0;
    let dz = 0;

    const rawDx = frame.moveX > 0.45 ? 1 : frame.moveX < -0.45 ? -1 : 0;
    const rawDz = frame.moveZ > 0.45 ? 1 : frame.moveZ < -0.45 ? -1 : 0;

    if (rawDx === 0 && rawDz === 0) {
      timer = 0;
    } else if (timer <= 0) {
      dx = rawDx;
      dz = rawDz;
      timer = 0.19;
    }
    this.navRepeatTimers.set(key, timer);

    return {
      dx,
      dz,
      confirm: frame.jumpPressed || frame.actionPressed,
      cancel: false,
    };
  }
}
