/// <reference types="vite/client" />
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BaseArena } from '../src/arena/BaseArena';
import { contentRegistry } from '../src/core/ContentRegistry';
import { CARD_ICONS, getCardIconSvg, getModeIconSvg, MODE_ICONS } from '../src/ui/icons';

describe('ContentRegistry & 3D Arena Geometry Integrity', () => {
  it('registers exactly 20 modes, 12 maps, and 40 Chaos Cards with unique IDs', () => {
    expect(contentRegistry.modes).toHaveLength(20);
    expect(contentRegistry.maps).toHaveLength(12);
    expect(contentRegistry.cards).toHaveLength(40);

    expect(new Set(contentRegistry.getAllModeIds()).size).toBe(20);
    expect(new Set(contentRegistry.getAllMapIds()).size).toBe(12);
    expect(new Set(contentRegistry.getAllCardIds()).size).toBe(40);

    // Collector numbers 1..40 are contiguous and unique
    const numbers = contentRegistry.cards.map((c) => c.number).sort((a, b) => a - b);
    expect(numbers).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
  });

  it('provides 60 distinct monochrome SVG icons (20 modes + 40 cards)', () => {
    const modeSvgs = contentRegistry.modes.map((m) => {
      expect(MODE_ICONS[m.id]).toBeDefined();
      const svg = getModeIconSvg(m.id);
      expect(svg).toContain('<svg');
      expect(svg).toContain('currentColor');
      return svg;
    });
    expect(new Set(modeSvgs).size).toBe(20);

    const cardSvgs = contentRegistry.cards.map((c) => {
      expect(CARD_ICONS[c.id]).toBeDefined();
      const svg = getCardIconSvg(c.id);
      expect(svg).toContain('<svg');
      expect(svg).toContain('currentColor');
      return svg;
    });
    expect(new Set(cardSvgs).size).toBe(40);
  });

  it('has accurate Move+Jump vs Action mode specs', () => {
    const moveJumpOnly = [
      'sumo_knockout',
      'hot_potato',
      'crown_hoarder',
      'zombie_tag',
      'vampire_arena',
      'red_light_green_light',
      'falling_blocks',
      'gold_rush',
      'color_drop',
    ];
    for (const id of moveJumpOnly) {
      expect(contentRegistry.getMode(id)?.actionSpec).toBeNull();
    }

    const withAction = [
      'one_shot',
      'dodgeball',
      'king_of_the_ring',
      'boss_raid',
      'laser_commander',
      'laser_disco',
      'meteor_shower',
      'floor_is_lava',
      'crumble_chaos',
      'hill_king',
      'paint_war',
    ];
    for (const id of withAction) {
      expect(contentRegistry.getMode(id)?.actionSpec).not.toBeNull();
    }
  });

  it('builds all 12 maps cleanly with zero coplanar static z-fighting and non-clipping moving platforms', () => {
    for (const mapMeta of contentRegistry.maps) {
      const scene = new THREE.Scene();
      const arena = new BaseArena(mapMeta, scene, null, null, 'none');

      // Ensure 4 spawn points & at least some static floor
      expect(arena.spawnPoints.length).toBeGreaterThanOrEqual(4);
      expect(arena.staticBounds.length).toBeGreaterThan(0);

      // Verify zero overlapping static boxes (which would cause coplanar z-fighting)
      for (let i = 0; i < arena.staticBounds.length; i++) {
        const a = arena.staticBounds[i];
        for (let j = i + 1; j < arena.staticBounds.length; j++) {
          const b = arena.staticBounds[j];
          const overlapX = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
          const overlapY = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
          const overlapZ = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
          // Boxes may touch cleanly face-to-face (overlap <= 0.001), never intersect volumetrically
          const intersects = overlapX > 0.005 && overlapY > 0.005 && overlapZ > 0.005;
          expect(intersects, `Static box overlap in ${mapMeta.id} between #${i} and #${j}`).toBe(false);
        }
      }

      // Verify moving platforms animate smoothly without clipping static geometry
      for (const mp of arena.movingPlatforms) {
        for (const sampleT of [0, 0.5, 1]) {
          const cx = mp.start.x + (mp.end.x - mp.start.x) * sampleT;
          const cy = mp.start.y + (mp.end.y - mp.start.y) * sampleT;
          const cz = mp.start.z + (mp.end.z - mp.start.z) * sampleT;
          const minX = cx - mp.width * 0.5;
          const maxX = cx + mp.width * 0.5;
          const minY = cy - mp.height * 0.5;
          const maxY = cy + mp.height * 0.5;
          const minZ = cz - mp.depth * 0.5;
          const maxZ = cz + mp.depth * 0.5;

          for (const st of arena.staticBounds) {
            const ox = Math.min(maxX, st.maxX) - Math.max(minX, st.minX);
            const oy = Math.min(maxY, st.maxY) - Math.max(minY, st.minY);
            const oz = Math.min(maxZ, st.maxZ) - Math.max(minZ, st.minZ);
            expect(
              ox > 0.01 && oy > 0.01 && oz > 0.01,
              `Moving platform clips static box in ${mapMeta.id}`
            ).toBe(false);
          }
        }
      }

      arena.dispose();
    }
  });

  it('contains zero emojis anywhere in index.html or src/', () => {
    const rawFiles = import.meta.glob(['../index.html', '../src/**/*.ts'], {
      query: '?raw',
      import: 'default',
      eager: true,
    }) as Record<string, string>;
    const entries = Object.entries(rawFiles);
    expect(entries.length).toBeGreaterThan(25);

    const emojiRx = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2B00}-\u{2BFF}\u{FE0F}]/u;
    for (const [file, text] of entries) {
      expect(emojiRx.test(text), `Unexpected emoji found in ${file}`).toBe(false);
    }
  });
});
