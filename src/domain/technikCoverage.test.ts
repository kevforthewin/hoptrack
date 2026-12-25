import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATALOG_EXERCISES } from '../catalog/catalog';
import { poseAt } from './movement';
import { ALL_MOVEMENTS, MORE_IDS, NO_ANIMATION_YET } from './exerciseLibrary';
import { FIGURE } from './moreMovements';
import { TECHNIK_KEYS, technikFor } from './technik';

describe('Technik-Abdeckung', () => {
  it('jede Katalog-Übung hat eine 3D-Ansicht', () => {
    const missing = CATALOG_EXERCISES.filter((e) => !technikFor(e) && !NO_ANIMATION_YET.has(e.id)).map((e) => e.name);
    expect(missing).toEqual([]);
  });

  it('jede 3D-Bewegung hat ein Vorschaubild', () => {
    const missing = TECHNIK_KEYS.flatMap((k) => [`public/technik/${k}.webp`]).filter((f) => !existsSync(f) || statSync(f).size < 1000);
    expect(missing).toEqual([]);
  });

  it('neue Bewegungen: die Figur hebt immer mindestens einen Zielmuskel hervor, keiner ist zugleich Nebenmuskel', () => {
    const bad = ALL_MOVEMENTS.filter((m) => !m.highlight.length || (MORE_IDS.has(m.id) && m.highlight.some((h) => m.secondary?.includes(h)))).map((m) => m.id);
    expect(bad).toEqual([]);
    // Zielmuskel der Übungsliste leuchtet in der Figur kräftig
    const missing = CATALOG_EXERCISES.filter((e) => MORE_IDS.has(e.id)).filter((e) => {
      const m = ALL_MOVEMENTS.find((x) => x.id === e.id)!;
      return !(FIGURE[e.muscleGroup ?? ''] ?? []).some((h) => m.highlight.includes(h));
    });
    expect(missing.map((e) => e.id)).toEqual([]);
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
