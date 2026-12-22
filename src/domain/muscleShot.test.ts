import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CATALOG_EXERCISES } from '../catalog/catalog';
import { isCardioExercise } from '../model/types';
import { MUSCLE_SHOTS, muscleShotFor } from './muscleShot';

describe('Muskelbilder', () => {
  it('jede Kraftübung im Katalog hat ein Bild', () => {
    const missing = CATALOG_EXERCISES.filter((e) => !isCardioExercise(e) && !muscleShotFor(e)).map((e) => e.id);
    expect(missing).toEqual([]);
  });
  it('zu jedem Bild gibt es Standbild und Welle', () => {
    for (const k of MUSCLE_SHOTS) for (const f of [k, `${k}-welle`]) expect(existsSync(join(process.cwd(), 'public/muskeln', `${f}.webp`)), f).toBe(true);
  });
  it('Teile des Muskels: Schrägbank oben, Seitheben seitlich, Rudern mit Trapez', () => {
    expect(muscleShotFor({ id: 'db-incline-press', muscleGroup: 'Brust' })).toBe('brust-oben');
    expect(muscleShotFor({ id: 'db-lateral-raise', muscleGroup: 'Schultern' })).toBe('schulter-seite');
    expect(muscleShotFor({ id: 'cable-row', muscleGroup: 'Rücken' })).toBe('ruecken-mitte');
    expect(muscleShotFor({ id: 'eigene', muscleGroup: 'Beine' })).toBe('quadrizeps');
  });
});
