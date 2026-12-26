import { describe, expect, it } from 'vitest';
import { CATALOG_EXERCISES } from '../catalog/catalog';
import { GEAR_FILTERS, gearOf, gearsIn } from './exerciseGear';

const of = (id: string) => gearOf(CATALOG_EXERCISES.find((e) => e.id === id)!);

describe('Geräte-Filter', () => {
  it('jede Katalog-Übung gehört zu genau einer Gruppe, keine Gruppe ist fast leer', () => {
    expect(CATALOG_EXERCISES.filter((e) => !gearOf(e)).map((e) => e.id)).toEqual([]);
    for (const g of GEAR_FILTERS) expect(CATALOG_EXERCISES.filter((e) => gearOf(e) === g.id).length, g.id).toBeGreaterThan(8);
  });

  it.each([
    ['bench-press', 'barbell'],
    ['deadlift', 'barbell'],
    ['ez-curl', 'barbell'],
    ['trap-bar-shrug', 'barbell'],
    ['landmine-press', 'barbell'],
    ['hammer-curl', 'dumbbell'],
    ['goblet-squat', 'dumbbell'],
    ['lunges', 'dumbbell'],
    ['farmers-walk', 'dumbbell'],
    ['chest-press', 'machine'],
    ['lat-pulldown', 'machine'],
    ['smith-squat', 'machine'],
    ['assisted-pullup', 'machine'],
    ['treadmill', 'machine'],
    ['face-pull', 'cable'],
    ['cable-row', 'cable'],
    ['rope-pushdown', 'cable'],
    ['pullup', 'body'],
    ['band-pullup', 'body'],
    ['dips', 'body'],
    ['plank', 'body'],
    ['dead-hang', 'body'],
    ['kettlebell-swing', 'other'],
    ['medball-slam', 'other'],
    ['band-walk', 'other'],
    ['ab-wheel', 'other'],
  ])('%s → %s', (id, gear) => expect(of(id)).toBe(gear));

  it('eigene Übungen: Name, sonst gezeigte Bewegung', () => {
    expect(gearOf({ id: 'x1', name: 'Bankdrücken KH', freeWeight: true })).toBe('dumbbell');
    expect(gearOf({ id: 'x2', name: 'Seitheben Kabel links' })).toBe('cable');
    expect(gearOf({ id: 'x3', name: 'Mein Gerät' })).toBe('machine');
    expect(gearOf({ id: 'x4', name: 'Meine Übung', type: 'bodyweight' })).toBe('body');
    expect(gearOf({ id: 'x5', name: 'Meine Übung', freeWeight: true })).toBeUndefined();
  });

  it('nur Gruppen, die in der Liste vorkommen', () => {
    expect(gearsIn(CATALOG_EXERCISES.filter((e) => ['pullup', 'bench-press'].includes(e.id))).map((g) => g.id)).toEqual(['barbell', 'body']);
  });
});
