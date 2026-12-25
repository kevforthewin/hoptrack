import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATALOG_EXERCISES } from '../catalog/catalog';
import { poseAt } from './movement';
import { ALL_MOVEMENTS, movementViewsFor, NO_ANIMATION_YET } from './exerciseLibrary';
import { FIGURE } from './moreMovements';
import { secondaryOf } from './muscles';
import { TECHNIK_KEYS, technikFor } from './technik';

describe('Technik-Abdeckung', () => {
  it('jede Katalog-Übung hat eine 3D-Ansicht', () => {
    const missing = CATALOG_EXERCISES.filter((e) => !technikFor(e) && !NO_ANIMATION_YET.has(e.id)).map((e) => e.name);
    expect(missing).toEqual([]);
  });

  it('eigene Übungen: Bild zeigt die Haltung, die im Namen steht', () => {
    const key = (name: string) => technikFor({ id: 'eigene', name })?.key;
    expect(key('Face Pulls (Kabel, sitzend)')).toBe('face-pull-seated');
    expect(key('Face Pulls')).toBe('face-pull');
    expect(key('Bizepscurl sitzend (Kurzhantel)')).toBe('curl-seated');
    expect(key('Hammercurls im Sitzen')).toBe('hammer-curl-seated');
    expect(key('Seitheben sitzend')).toBe('db-seated-lateral-raise');
    expect(key('Wadenheben sitzend')).toBe('seated-calf');
    expect(key('Wadenheben stehend')).toBe('calf-raise');
    expect(key('Beinbeuger stehend')).toBe('standing-leg-curl');
    expect(key('Beinbeuger liegend (Maschine)')).toBe('leg-curl-lying');
    expect(key('Schulterdrücken sitzend (Langhantel)')).toBe('seated-overhead-press');
  });

  it('jede 3D-Bewegung hat ein Vorschaubild', () => {
    const missing = TECHNIK_KEYS.flatMap((k) => [`public/technik/${k}.webp`]).filter((f) => !existsSync(f) || statSync(f).size < 1000);
    expect(missing).toEqual([]);
  });

  it('Figur und Muskelliste sind einig: Zielmuskel kräftig, Nebenmuskeln hell', () => {
    const bad = CATALOG_EXERCISES.flatMap((e) =>
      movementViewsFor(e).flatMap((m) => {
        const main = FIGURE[e.muscleGroup ?? ''] ?? [];
        const side = secondaryOf(e.id).map((g) => FIGURE[g] ?? []);
        const light = m.secondary ?? [];
        const errors: string[] = [];
        if (main.length && !main.some((h) => m.highlight.includes(h))) errors.push('Zielmuskel leuchtet nicht kräftig');
        if (side.flat().some((h) => m.highlight.includes(h))) errors.push('Nebenmuskel leuchtet kräftig');
        if (side.some((g) => g.length && !g.some((h) => light.includes(h) || (h === 'lats' && [...light, ...m.highlight].includes('traps')))))
          errors.push('Nebenmuskel leuchtet nicht');
        if (light.some((h) => m.highlight.includes(h))) errors.push('Muskel doppelt');
        return errors.map((x) => `${e.id} (${m.id}): ${x}`);
      }),
    );
    expect(bad).toEqual([]);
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
