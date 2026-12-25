import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { exerciseRoles, groupIndex, levelOf, loadLevel, tint, workoutRoles } from './muscleMap';
import { MUSCLE_ORDER } from './planVolume';
import { CATALOG_EXERCISES } from '../catalog/catalog';
import { isCardioExercise } from '../model/types';

describe('Muskelkarte', () => {
  it('Label-Karte und App kennen dieselben Gruppen in derselben Reihenfolge', () => {
    const meta = JSON.parse(readFileSync('public/anatomy/meta.json', 'utf8')) as { groups: string[] };
    // dahinter die Unterarme: nur für ihre Kachel, zählen nicht im Wochenplan
    expect(meta.groups).toEqual([...MUSCLE_ORDER, 'Unterarme']);
    const py = readFileSync('scripts/anatomy/figure.py', 'utf8');
    const names = [...py.matchAll(/^\s+\('([^']+)', r'/gm)].map((m) => m[1]);
    expect(names).toEqual(MUSCLE_ORDER);
  });

  it('Unterarme lassen sich einfärben (Kachel im Übungen-Tab)', () => {
    const px = new Uint8ClampedArray([132, 132, 132, 255]);
    tint(px, new Uint8ClampedArray([250, 250, 250, 255]), { primary: ['Unterarme'], secondary: [] });
    expect(px[0]).toBeGreaterThan(px[2] + 60);
  });

  it('jede Katalog-Übung hat einen Zielmuskel, der auf der Karte vorkommt', () => {
    for (const e of CATALOG_EXERCISES) {
      // Unterarme leuchten nur auf ihrer Kachel, nicht auf der Karte
      if (isCardioExercise(e) || e.muscleGroup === 'Unterarme') continue;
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

  it('Training mit Sätzen: Ziel 1, Synergist ½; meiste Sätze zuerst; Stufen', () => {
    const r = workoutRoles([
      { id: 'bench-press', muscleGroup: 'Brust', sets: 4 },
      { id: 'triceps-pushdown', muscleGroup: 'Trizeps', sets: 3 },
      { id: 'butterfly', muscleGroup: 'Brust', sets: 3 },
    ]);
    expect(r.sets?.Brust).toBe(7);
    expect(r.sets?.Trizeps).toBe(5);
    expect(r.primary).toEqual(['Brust', 'Trizeps']);
    expect([loadLevel(r.sets!.Brust), loadLevel(r.sets!.Trizeps), loadLevel(2)]).toEqual([3, 2, 1]);
    // ohne Sätze bleibt alles wie bisher
    expect(workoutRoles([{ id: 'bench-press', muscleGroup: 'Brust' }]).sets).toBeUndefined();
  });

  it('Farbstärke: bei einer Übung nach Rolle, im Training nach gezählten Sets – auch für Synergisten', () => {
    const bench = exerciseRoles({ id: 'bench-press', muscleGroup: 'Brust' });
    expect([levelOf(bench, 'Brust'), levelOf(bench, 'Trizeps')]).toEqual([3, 1]);
    // dreimal Synergist mit je 3 Sets: 9 × ½ = 4,5 → mittlere Stufe
    const push = ['bench-press', 'db-bench-press', 'shoulder-press'].map((id) => ({ id, muscleGroup: id === 'shoulder-press' ? 'Schultern' : 'Brust', sets: 3 }));
    const day = workoutRoles(push);
    expect(day.secondary).toContain('Trizeps');
    expect(day.sets!.Trizeps).toBe(4.5);
    expect(levelOf(day, 'Trizeps')).toBe(2);
  });

  it('Fortschritt: genug orange, zu wenig blau', () => {
    const rgba = new Uint8ClampedArray([132, 132, 132, 255, 132, 132, 132, 255]);
    const at = (m: string) => groupIndex(m) * 16;
    const labels = new Uint8ClampedArray([at('Brust'), 0, 0, 255, at('Quadrizeps'), 0, 0, 255]);
    tint(rgba, labels, { primary: ['Brust'], secondary: [], low: ['Quadrizeps'] });
    expect(rgba[0]).toBeGreaterThan(rgba[2]);
    expect(rgba[6]).toBeGreaterThan(rgba[4]);
  });

  it('wenig Sätze: blasser als viele', () => {
    const px = () => new Uint8ClampedArray([132, 132, 132, 255]);
    const labels = new Uint8ClampedArray([16, 16, 16, 255]);
    const few = px();
    const many = px();
    tint(few, labels, { primary: ['Brust'], secondary: [], sets: { Brust: 2 } });
    tint(many, labels, { primary: ['Brust'], secondary: [], sets: { Brust: 9 } });
    expect(many[0] - many[1]).toBeGreaterThan(few[0] - few[1]);
  });

  it('färbt nur Pixel der Gruppen und behält die Schattierung', () => {
    const rgba = new Uint8ClampedArray([132, 132, 132, 255, 66, 66, 66, 255, 168, 168, 168, 255]);
    const labels = new Uint8ClampedArray([16, 16, 16, 255, 16, 16, 16, 255, 0, 0, 0, 255]); // Brust, Brust (dunkler), nichts
    tint(rgba, labels, { primary: ['Brust'], secondary: [] });
    // 78 % Orange (BRAND) + 22 % Grauton der Figur
    expect([...rgba.slice(0, 3)]).toEqual([228, 124, 49]);
    expect(rgba[4]).toBeLessThan(140);
    expect([...rgba.slice(8, 11)]).toEqual([168, 168, 168]);
  });
});
