import { describe, expect, it } from 'vitest';
import { CATALOG_EXERCISES } from '../catalog/catalog';
import { alternativesFor, defaultReps, repsFor, slotById, SLOTS, TEMPLATES } from './slots';

describe('Bewegungsplätze und Vorlagen', () => {
  it('alle Alternativen und Plätze existieren', () => {
    const ex = new Set(CATALOG_EXERCISES.map((e) => e.id));
    for (const s of SLOTS) for (const a of s.alternatives) expect(ex.has(a), `${s.id}: ${a}`).toBe(true);
    for (const t of TEMPLATES) for (const d of t.days) for (const [s] of d.plan) expect(slotById(s), `${t.id}/${d.name}: ${s}`).toBeDefined();
  });

  it('Vorlagen: mehr Zeit = nie weniger Sets, nichts doppelt', () => {
    for (const t of TEMPLATES)
      for (const d of t.days) {
        expect(new Set(d.plan.map(([s]) => s)).size, `${t.id}/${d.name} doppelt`).toBe(d.plan.length);
        for (const [s, a, b, c] of d.plan) expect(a <= b && b <= c && c >= 2, `${t.id}/${d.name}: ${s}`).toBe(true);
      }
  });

  it('Sätze/Wdh. nach Übungstyp', () => {
    expect(repsFor(slotById('horizontal-push')!)).toEqual({ sets: 3, repMin: 6, repMax: 10 });
    expect(repsFor(slotById('biceps')!)).toEqual({ sets: 3, repMin: 10, repMax: 15 });
  });

  it('Vorschläge, wenn es eine Übung im Gym nicht gibt', () => {
    expect(alternativesFor('chest-press')).toEqual(['bench-press', 'db-bench-press']);
    expect(alternativesFor('cable-curl')).toEqual(expect.arrayContaining(['biceps-curl-machine', 'hammer-curl', 'db-curl']));
    expect(alternativesFor('cable-curl')).not.toContain('cable-curl');
    expect(alternativesFor('unbekannt')).toEqual([]);
  });
});

describe('defaultReps (nachträglich hinzugefügte Übungen)', () => {
  it('stuft ab wie die Vorlagen: Grundübung 6–10, Isolation 10–15, sonst 8–12, Cardio 1 Einheit', () => {
    expect(defaultReps('bench-press')).toEqual({ sets: 3, repMin: 6, repMax: 10 });
    expect(defaultReps('db-lateral-raise')).toEqual({ sets: 3, repMin: 10, repMax: 15 });
    expect(defaultReps('gibt-es-nicht')).toEqual({ sets: 3, repMin: 8, repMax: 12 });
    expect(defaultReps('treadmill', 'time_distance').sets).toBe(1);
  });
});
