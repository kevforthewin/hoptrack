import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { exerciseRoles, groupIndex, tint, workoutRoles } from './muscleMap';
import { MUSCLE_ORDER } from './planVolume';
import { CATALOG_EXERCISES } from '../catalog/catalog';
import { isCardioExercise } from '../model/types';

describe('Muskelkarte', () => {
  it('Label-Karte und App kennen dieselben Gruppen in derselben Reihenfolge', () => {
    const meta = JSON.parse(readFileSync('public/anatomy/meta.json', 'utf8')) as { groups: string[] };
    expect(meta.groups).toEqual(MUSCLE_ORDER);
    const py = readFileSync('scripts/anatomy/figure.py', 'utf8');
    const names = [...py.matchAll(/^\s+\('([^']+)', r'/gm)].map((m) => m[1]);
    expect(names).toEqual(MUSCLE_ORDER);
  });

  it('jede Katalog-Übung hat einen Zielmuskel, der auf der Karte vorkommt', () => {
    for (const e of CATALOG_EXERCISES) {
      if (isCardioExercise(e)) continue;
      const r = exerciseRoles(e);
      expect(r.primary, e.id).toHaveLength(1);
      for (const m of [...r.primary, ...r.secondary]) expect(groupIndex(m), `${e.id}: ${m}`).toBeGreaterThan(0);
    }
  });

  it('Bankdrücken: Brust Ziel, Schultern und Trizeps helfen mit', () => {
    expect(exerciseRoles({ id: 'bench-press', muscleGroup: 'Brust' })).toEqual({ primary: ['Brust'], secondary: ['Schultern', 'Trizeps'] });
  });

  it('Cardio und unbekannte Muskeln: keine Karte', () => {
    expect(exerciseRoles({ id: 'treadmill', muscleGroup: 'Cardio' }).primary).toEqual([]);
  });

  it('Training: Nebenmuskel, der woanders Ziel war, zählt als Ziel', () => {
    const r = workoutRoles([
      { id: 'bench-press', muscleGroup: 'Brust' },
      { id: 'triceps-pushdown', muscleGroup: 'Trizeps' },
    ]);
    expect(r.primary).toEqual(['Brust', 'Trizeps']);
    expect(r.secondary).toEqual(['Schultern']);
  });

  it('färbt nur Pixel der Gruppen und behält die Schattierung', () => {
    const rgba = new Uint8ClampedArray([132, 132, 132, 255, 66, 66, 66, 255, 168, 168, 168, 255]);
    const labels = new Uint8ClampedArray([16, 16, 16, 255, 16, 16, 16, 255, 0, 0, 0, 255]); // Brust, Brust (dunkler), nichts
    tint(rgba, labels, { primary: ['Brust'], secondary: [] });
    expect([...rgba.slice(0, 3)]).toEqual([198, 98, 87]);
    expect(rgba[4]).toBeLessThan(140);
    expect([...rgba.slice(8, 11)]).toEqual([168, 168, 168]);
  });
});
