import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATALOG_EXERCISES } from '../catalog/catalog';
import { poseAt } from './movement';
import { ALL_MOVEMENTS, NO_ANIMATION_YET } from './exerciseLibrary';
import { TECHNIK_KEYS, technikFor } from './technik';

describe('Technik-Abdeckung', () => {
  it('jede Katalog-Übung hat eine 3D-Ansicht', () => {
    const missing = CATALOG_EXERCISES.filter((e) => !technikFor(e) && !NO_ANIMATION_YET.has(e.id)).map((e) => e.name);
    expect(missing).toEqual([]);
  });

  it('jede 3D-Bewegung hat ein Video (WebM + MP4) und ein Vorschaubild', () => {
    const missing = TECHNIK_KEYS.flatMap((k) => ['webm', 'mp4', 'webp'].map((ext) => `public/technik/${k}.${ext}`)).filter((f) => !existsSync(f) || statSync(f).size < 1000);
    expect(missing).toEqual([]);
  });

  it('Endlosbewegungen schließen nahtlos (k = 1 ist die Startstellung)', () => {
    for (const m of ALL_MOVEMENTS) {
      if (!('loop' in m) || !m.loop) continue;
      const a = poseAt(m, 0);
      const b = poseAt(m, 1);
      expect(b.thigh, m.id).toBeCloseTo(a.thigh, 5);
      expect(b.root[1], m.id).toBeCloseTo(a.root[1], 5);
    }
  });
});
