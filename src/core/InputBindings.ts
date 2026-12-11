export type KeyboardActionKey = 'up' | 'down' | 'left' | 'right' | 'jump' | 'action';
export type GamepadActionKey = 'jump' | 'action' | 'pause';
export type GamepadStickChoice = 'left' | 'right';
export type BindingProfileId = 'keyboardP1' | 'keyboardP2' | 'gamepad';

export interface KeyboardProfileBindings {
  up: string;
  down: string;
  left: string;
  right: string;
  jump: string;
  action: string;
}

export interface GamepadBindings {
  jump: number;
  action: number;
  pause: number;
  stick: GamepadStickChoice;
}

export interface AllInputBindings {
  keyboardP1: KeyboardProfileBindings;
  keyboardP2: KeyboardProfileBindings;
  gamepad: GamepadBindings;
}

const STORAGE_KEY = 'ccp_input_bindings_v1';

export function createDefaultBindings(): AllInputBindings {
  return {
    keyboardP1: {
      up: 'KeyW',
      down: 'KeyS',
      left: 'KeyA',
      right: 'KeyD',
      jump: 'Space',
      action: 'KeyE',
    },
    keyboardP2: {
      up: 'ArrowUp',
      down: 'ArrowDown',
      left: 'ArrowLeft',
      right: 'ArrowRight',
      jump: 'Slash',
      action: 'Enter',
    },
    gamepad: {
      jump: 0, // A / Cross
      action: 2, // X / Square
      pause: 9, // Start / Options
      stick: 'left',
    },
  };
}

const KEYBOARD_ACTIONS: readonly KeyboardActionKey[] = [
  'up',
  'down',
  'left',
  'right',
  'jump',
  'action',
];

const GAMEPAD_ACTIONS: readonly GamepadActionKey[] = ['jump', 'action', 'pause'];

export function formatKeyCode(code: string): string {
  if (!code) return '?';
  if (code.startsWith('Key') && code.length === 4) return code.slice(3);
  if (code.startsWith('Digit') && code.length === 6) return code.slice(5);
  if (code.startsWith('Numpad')) return `NUM ${code.slice(6).toUpperCase()}`;
  switch (code) {
    case 'Space':
      return 'SPACE';
    case 'ArrowUp':
      return 'UP';
    case 'ArrowDown':
      return 'DOWN';
    case 'ArrowLeft':
      return 'LEFT';
    case 'ArrowRight':
      return 'RIGHT';
    case 'ShiftLeft':
      return 'L-SHIFT';
    case 'ShiftRight':
      return 'R-SHIFT';
    case 'ControlLeft':
      return 'L-CTRL';
    case 'ControlRight':
      return 'R-CTRL';
    case 'AltLeft':
      return 'L-ALT';
    case 'AltRight':
      return 'R-ALT';
    case 'Enter':
      return 'ENTER';
    case 'Backspace':
      return 'BKSP';
    case 'Tab':
      return 'TAB';
    case 'Slash':
      return '/';
    case 'Period':
      return '.';
    case 'Comma':
      return ',';
    case 'Semicolon':
      return ';';
    case 'Quote':
      return "'";
    case 'BracketLeft':
      return '[';
    case 'BracketRight':
      return ']';
    case 'Backquote':
      return '`';
    case 'Minus':
      return '-';
    case 'Equal':
      return '=';
    default:
      return code.toUpperCase();
  }
}

export function formatMoveKeysSummary(kb: KeyboardProfileBindings): string {
  if (
    kb.up === 'KeyW' &&
    kb.left === 'KeyA' &&
    kb.down === 'KeyS' &&
    kb.right === 'KeyD'
  ) {
    return 'WASD';
  }
  if (
    kb.up === 'ArrowUp' &&
    kb.left === 'ArrowLeft' &&
    kb.down === 'ArrowDown' &&
    kb.right === 'ArrowRight'
  ) {
    return 'ARROWS';
  }
  return `${formatKeyCode(kb.up)}/${formatKeyCode(kb.left)}/${formatKeyCode(kb.down)}/${formatKeyCode(kb.right)}`;
}

const STANDARD_GAMEPAD_BUTTON_NAMES: Record<number, string> = {
  0: 'A / CROSS',
  1: 'B / CIRCLE',
  2: 'X / SQUARE',
  3: 'Y / TRIANGLE',
  4: 'LB / L1',
  5: 'RB / R1',
  6: 'LT / L2',
  7: 'RT / R2',
  8: 'BACK / SHARE',
  9: 'START / OPTIONS',
  10: 'L3 (STICK)',
  11: 'R3 (STICK)',
  12: 'D-PAD UP',
  13: 'D-PAD DOWN',
  14: 'D-PAD LEFT',
  15: 'D-PAD RIGHT',
};

export function formatGamepadButton(index: number): string {
  return STANDARD_GAMEPAD_BUTTON_NAMES[index] ?? `BTN ${index}`;
}

export class InputBindingsStore {
  private bindings: AllInputBindings;
  private listeners: Set<(b: AllInputBindings) => void> = new Set();

  constructor(initial?: AllInputBindings) {
    this.bindings = initial ? cloneBindings(initial) : this.loadFromStorage();
  }

  private loadFromStorage(): AllInputBindings {
    const def = createDefaultBindings();
    try {
      if (typeof window === 'undefined' || !window.localStorage) return def;
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return def;
      const parsed = JSON.parse(raw) as Partial<AllInputBindings>;
      const mergeKb = (
        src: Partial<KeyboardProfileBindings> | undefined,
        fallback: KeyboardProfileBindings
      ): KeyboardProfileBindings => ({
        up: typeof src?.up === 'string' && src.up ? src.up : fallback.up,
        down: typeof src?.down === 'string' && src.down ? src.down : fallback.down,
        left: typeof src?.left === 'string' && src.left ? src.left : fallback.left,
        right: typeof src?.right === 'string' && src.right ? src.right : fallback.right,
        jump: typeof src?.jump === 'string' && src.jump ? src.jump : fallback.jump,
        action: typeof src?.action === 'string' && src.action ? src.action : fallback.action,
      });
      const gp = parsed.gamepad;
      return {
        keyboardP1: mergeKb(parsed.keyboardP1, def.keyboardP1),
        keyboardP2: mergeKb(parsed.keyboardP2, def.keyboardP2),
        gamepad: {
          jump:
            typeof gp?.jump === 'number' && Number.isInteger(gp.jump) && gp.jump >= 0
              ? gp.jump
              : def.gamepad.jump,
          action:
            typeof gp?.action === 'number' && Number.isInteger(gp.action) && gp.action >= 0
              ? gp.action
              : def.gamepad.action,
          pause:
            typeof gp?.pause === 'number' && Number.isInteger(gp.pause) && gp.pause >= 0
              ? gp.pause
              : def.gamepad.pause,
          stick: gp?.stick === 'right' ? 'right' : 'left',
        },
      };
    } catch {
      return def;
    }
  }

  private saveAndEmit(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.bindings));
      }
    } catch {
      // ignore storage errors
    }
    const snap = this.get();
    for (const fn of this.listeners) {
      fn(snap);
    }
  }

  public get(): AllInputBindings {
    return cloneBindings(this.bindings);
  }

  public getLiveRef(): Readonly<AllInputBindings> {
    return this.bindings;
  }

  public onChange(fn: (b: AllInputBindings) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /**
   * Rebinds a keyboard key inside keyboardP1 or keyboardP2.
   * If `newCode` is already bound to another action in the SAME profile, swaps them cleanly.
   */
  public setKeyboardKey(
    profile: 'keyboardP1' | 'keyboardP2',
    action: KeyboardActionKey,
    newCode: string
  ): void {
    if (!newCode || newCode === 'Escape') return;
    const target = this.bindings[profile];
    const oldCode = target[action];
    if (oldCode === newCode) return;

    for (const other of KEYBOARD_ACTIONS) {
      if (other !== action && target[other] === newCode) {
        target[other] = oldCode;
        break;
      }
    }
    target[action] = newCode;
    this.saveAndEmit();
  }

  /**
   * Rebinds a gamepad button index (jump / action / pause).
   * If `buttonIndex` is already bound to another gamepad action, swaps them cleanly.
   */
  public setGamepadButton(action: GamepadActionKey, buttonIndex: number): void {
    if (!Number.isInteger(buttonIndex) || buttonIndex < 0) return;
    const gp = this.bindings.gamepad;
    const oldBtn = gp[action];
    if (oldBtn === buttonIndex) return;

    for (const other of GAMEPAD_ACTIONS) {
      if (other !== action && gp[other] === buttonIndex) {
        gp[other] = oldBtn;
        break;
      }
    }
    gp[action] = buttonIndex;
    this.saveAndEmit();
  }

  public setGamepadStick(stick: GamepadStickChoice): void {
    if (this.bindings.gamepad.stick === stick) return;
    this.bindings.gamepad.stick = stick;
    this.saveAndEmit();
  }

  public resetProfile(profile: BindingProfileId): void {
    const def = createDefaultBindings();
    if (profile === 'keyboardP1') {
      this.bindings.keyboardP1 = { ...def.keyboardP1 };
    } else if (profile === 'keyboardP2') {
      this.bindings.keyboardP2 = { ...def.keyboardP2 };
    } else {
      this.bindings.gamepad = { ...def.gamepad };
    }
    this.saveAndEmit();
  }

  public resetAll(): void {
    this.bindings = createDefaultBindings();
    this.saveAndEmit();
  }

  public getAllBoundKeyboardCodes(): Set<string> {
    const out = new Set<string>();
    for (const k of KEYBOARD_ACTIONS) {
      out.add(this.bindings.keyboardP1[k]);
      out.add(this.bindings.keyboardP2[k]);
    }
    return out;
  }
}

function cloneBindings(b: AllInputBindings): AllInputBindings {
  return {
    keyboardP1: { ...b.keyboardP1 },
    keyboardP2: { ...b.keyboardP2 },
    gamepad: { ...b.gamepad },
  };
}

export const inputBindings = new InputBindingsStore();
