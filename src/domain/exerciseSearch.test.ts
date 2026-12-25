import { describe, expect, it } from 'vitest';
import { CATALOG_EXERCISES } from '../catalog/catalog';
import { ALIAS_IDS, matchesExercise } from './exerciseSearch';

const find = (q: string) => CATALOG_EXERCISES.filter((e) => matchesExercise(e, q)).map((e) => e.id);

describe('Übungssuche', () => {
  it('Wörter in beliebiger Reihenfolge, ohne Bindestrich, mit Abkürzung', () => {
    expect(find('curl kabel')).toEqual(expect.arrayContaining(['cable-curl', 'cable-preacher-curl', 'single-arm-cable-curl']));
    expect(find('situps')).toEqual(expect.arrayContaining(['sit-up', 'decline-situp']));
    expect(find('bankdrücken kh')).toEqual(['db-bench-press', 'db-incline-press', 'db-decline-press']);
    expect(find("farmer's walk")).toEqual(['farmers-walk']);
  });
  it('findet gängige andere Namen', () => {
    expect(find('lateral raise')).toContain('db-lateral-raise');
    expect(find('rdl')).toEqual(expect.arrayContaining(['romanian-deadlift', 'db-rdl', 'smith-rdl']));
    expect(find('latziehen')).toContain('lat-pulldown');
    expect(find('schulterdrücken maschine')).toContain('shoulder-press');
  });
  it('leere Suche zeigt alles, Unsinn nichts; Aliase nur für Katalog-Übungen', () => {
    expect(find('  ')).toHaveLength(CATALOG_EXERCISES.length);
    expect(find('xyz')).toEqual([]);
    const ids = new Set(CATALOG_EXERCISES.map((e) => e.id));
    expect(ALIAS_IDS.filter((id) => !ids.has(id))).toEqual([]);
  });
  it('sucht auch im Gerätenamen des Gyms', () => {
    expect(matchesExercise({ id: 'x', name: 'Brustpresse' }, 'hoist brust', 'Hoist ROC-IT')).toBe(true);
  });
});
