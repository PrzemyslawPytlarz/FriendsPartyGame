import { describe, expect, it } from 'vitest';
import { AudioManager } from '../src/core/AudioManager';
import { COSMETIC_HATS, getCosmeticHatName, sanitizeCosmeticHatId } from '../src/core/cosmetics';
import {
  CARD_TRANSLATIONS,
  localizeActionLabel,
  localizeCardName,
  localizeMapName,
  localizeModeName,
  MAP_TRANSLATIONS,
  MODE_TRANSLATIONS,
} from '../src/core/contentI18n';
import { contentRegistry } from '../src/core/ContentRegistry';
import {
  detectBrowserLanguage,
  DICTIONARIES,
  getLanguage,
  setLanguage,
  SUPPORTED_LANGUAGES,
  t,
} from '../src/core/i18n';
import {
  createDefaultBindings,
  formatGamepadButton,
  formatKeyCode,
  formatMoveKeysSummary,
  InputBindingsStore,
} from '../src/core/InputBindings';
import { InputProvider } from '../src/player/InputProvider';
import { CharacterMesh } from '../src/player/CharacterMesh';

describe('Settings: i18n, InputBindings, Audio Volume & Input Suspension', () => {
  it('provides complete translations across all 4 supported languages (en, pl, de, es)', () => {
    expect(SUPPORTED_LANGUAGES.map((l) => l.code)).toEqual(['en', 'pl', 'de', 'es']);
    const enKeys = Object.keys(DICTIONARIES.en).sort();
    expect(enKeys.length).toBeGreaterThan(80);

    for (const lang of SUPPORTED_LANGUAGES) {
      const dict = DICTIONARIES[lang.code];
      expect(Object.keys(dict).sort()).toEqual(enKeys);
      for (const k of enKeys) {
        expect(dict[k as keyof typeof dict].trim().length, `Empty translation ${lang.code}.${k}`).toBeGreaterThan(0);
      }
    }

    const prev = getLanguage();
    setLanguage('pl');
    expect(t('pause.title')).toBe('MENU PAUZY');
    expect(t('draft.stackLabel', { count: 3 })).toBe('AKTYWNE KARTY CHAOSU (3)');
    setLanguage('de');
    expect(t('settings.title')).toBe('EINSTELLUNGEN');
    setLanguage('es');
    expect(t('settings.title')).toBe('AJUSTES');
    setLanguage(prev);
  });

  it('auto-detects default language from browser locale list with English fallback', () => {
    expect(detectBrowserLanguage(['pl-PL', 'en-US'])).toBe('pl');
    expect(detectBrowserLanguage(['de-AT'])).toBe('de');
    expect(detectBrowserLanguage(['es-419', 'en'])).toBe('es');
    expect(detectBrowserLanguage(['fr-FR', 'pl'])).toBe('pl');
    expect(detectBrowserLanguage(['fr-FR', 'ja-JP'])).toBe('en');
    expect(detectBrowserLanguage([])).toBe('en');
  });

  it('translates all 20 modes, 12 maps, and 40 Chaos Cards across pl, de, and es', () => {
    const modeIds = contentRegistry.getAllModeIds();
    const mapIds = contentRegistry.getAllMapIds();
    const cardIds = contentRegistry.getAllCardIds();

    for (const lang of ['pl', 'de', 'es'] as const) {
      for (const id of modeIds) {
        const entry = MODE_TRANSLATIONS[lang][id];
        expect(entry?.name.trim().length, `Missing mode name ${lang}.${id}`).toBeGreaterThan(0);
        expect(entry?.description.trim().length, `Missing mode desc ${lang}.${id}`).toBeGreaterThan(0);
      }
      for (const id of mapIds) {
        const entry = MAP_TRANSLATIONS[lang][id];
        expect(entry?.name.trim().length, `Missing map name ${lang}.${id}`).toBeGreaterThan(0);
        expect(entry?.description.trim().length, `Missing map desc ${lang}.${id}`).toBeGreaterThan(0);
      }
      for (const id of cardIds) {
        const entry = CARD_TRANSLATIONS[lang][id];
        expect(entry?.name.trim().length, `Missing card name ${lang}.${id}`).toBeGreaterThan(0);
        expect(entry?.description.trim().length, `Missing card desc ${lang}.${id}`).toBeGreaterThan(0);
      }
    }

    const prev = getLanguage();
    setLanguage('pl');
    expect(localizeModeName(contentRegistry.getMode('hot_potato')!)).toBe('Gorący Ziemniak');
    expect(localizeMapName(contentRegistry.getMap('floating_courtyard')!)).toBe('Lewitujący Dziedziniec');
    expect(localizeCardName(contentRegistry.getCard('moon_gravity')!)).toBe('Księżycowa Grawitacja');
    expect(localizeActionLabel('THROW')).toBe('RZUT');
    setLanguage(prev);
  });

  it('rebinds keyboard and gamepad inputs with automatic swap-on-conflict and clean reset', () => {
    const store = new InputBindingsStore(createDefaultBindings());

    expect(formatMoveKeysSummary(store.get().keyboardP1)).toBe('WASD');
    expect(formatMoveKeysSummary(store.get().keyboardP2)).toBe('ARROWS');

    // Swapping jump (Space) and action (KeyE) inside P1
    store.setKeyboardKey('keyboardP1', 'jump', 'KeyE');
    expect(store.get().keyboardP1.jump).toBe('KeyE');
    expect(store.get().keyboardP1.action).toBe('Space');

    // Escape cannot be bound as a gameplay key
    store.setKeyboardKey('keyboardP1', 'up', 'Escape');
    expect(store.get().keyboardP1.up).toBe('KeyW');

    // Custom move keys format cleanly
    store.setKeyboardKey('keyboardP1', 'up', 'KeyI');
    store.setKeyboardKey('keyboardP1', 'left', 'KeyJ');
    store.setKeyboardKey('keyboardP1', 'down', 'KeyK');
    store.setKeyboardKey('keyboardP1', 'right', 'KeyL');
    expect(formatMoveKeysSummary(store.get().keyboardP1)).toBe('I/J/K/L');
    expect(formatKeyCode('ShiftLeft')).toBe('L-SHIFT');

    // Gamepad swap: bind jump (0) to current action (2) -> action becomes 0
    store.setGamepadButton('jump', 2);
    expect(store.get().gamepad.jump).toBe(2);
    expect(store.get().gamepad.action).toBe(0);
    expect(formatGamepadButton(9)).toBe('START / OPTIONS');

    store.setGamepadStick('right');
    expect(store.get().gamepad.stick).toBe('right');

    // Profile reset restores only that profile
    store.resetProfile('gamepad');
    expect(store.get().gamepad).toEqual(createDefaultBindings().gamepad);
    expect(store.get().keyboardP1.up).toBe('KeyI');

    store.resetProfile('keyboardP1');
    expect(store.get().keyboardP1).toEqual(createDefaultBindings().keyboardP1);
  });

  it('suspends local gameplay input while Pause Menu is open without blocking remote inputs', () => {
    const store = new InputBindingsStore(createDefaultBindings());
    const provider = new InputProvider(store);

    provider.setRemoteInput(1, {
      moveX: 1,
      moveZ: 0,
      jumpHeld: true,
      jumpPressed: true,
      actionHeld: false,
      actionPressed: false,
    });

    provider.setGameplaySuspended(true);
    expect(provider.isGameplaySuspended()).toBe(true);

    // Local slot is frozen while menu is open
    const localFrame = provider.pollPrimaryLocal();
    expect(localFrame.moveX).toBe(0);
    expect(localFrame.jumpHeld).toBe(false);

    // Remote players keep moving seamlessly because match does not pause
    const remoteFrame = provider.pollSlot('remote', 1);
    expect(remoteFrame.moveX).toBe(1);
    expect(remoteFrame.jumpHeld).toBe(true);
  });

  it('clamps and persists SFX volume cleanly in AudioManager', () => {
    const audio = new AudioManager();
    audio.setVolume(0.65);
    expect(audio.getVolume()).toBeCloseTo(0.65, 2);
    audio.setVolume(2.5);
    expect(audio.getVolume()).toBe(1);
    audio.setVolume(-0.4);
    expect(audio.getVolume()).toBe(0);
    audio.setVolume(1);
  });

  it('builds all 19 procedural 3D cosmetic hats and preserves cosmetic hat after mode hat override', () => {
    expect(COSMETIC_HATS.length).toBe(36); // none + 35 distinct hats
    expect(sanitizeCosmeticHatId('wizard')).toBe('wizard');
    expect(sanitizeCosmeticHatId('unknown_hat')).toBe('none');

    for (const h of COSMETIC_HATS) {
      expect(h.svg).toContain('<svg');
      for (const lang of ['en', 'pl', 'de', 'es'] as const) {
        expect(h.names[lang].trim().length, `Missing hat name ${lang}.${h.id}`).toBeGreaterThan(0);
      }
    }

    const mesh = new CharacterMesh('HatTester', 0xff4757, '#FF4757');
    for (const h of COSMETIC_HATS) {
      mesh.setCosmeticHat(h.id);
      expect(mesh.getHatType()).toBe(h.id);
    }

    // Mode hat (e.g. Hot Potato bomb) overrides cosmetic hat, and clearing it restores cosmetic hat!
    mesh.setCosmeticHat('propeller');
    expect(mesh.getHatType()).toBe('propeller');
    mesh.setHatType('bomb');
    expect(mesh.getHatType()).toBe('bomb');
    mesh.setHatType('none');
    expect(mesh.getHatType()).toBe('propeller');

    const prev = getLanguage();
    setLanguage('pl');
    expect(getCosmeticHatName('top_hat')).toBe('Cylinder');
    setLanguage(prev);

    mesh.dispose();
  });
});
