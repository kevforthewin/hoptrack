import { describe, expect, it } from 'vitest';
import { CATALOG_EXERCISES } from '../catalog/catalog';
import { alternativesFor, defaultReps, repsFor, slotById, SLOTS, slotsForTime, TEMPLATES } from './slots';

describe('Bewegungsplätze und Vorlagen', () => {
  it('alle Alternativen und Plätze existieren', () => {
    const ex = new Set(CATALOG_EXERCISES.map((e) => e.id));
    for (const s of SLOTS) for (const a of s.alternatives) expect(ex.has(a), `${s.id}: ${a}`).toBe(true);
    for (const t of TEMPLATES) for (const d of t.days) for (const s of d.slots) expect(slotById(s), `${t.id}/${d.name}: ${s}`).toBeDefined();
  });

  it('Empfehlungen: 45 min = 5 Übungen, 60 min = 7, mehr = 8 – Grundübungen zuerst, nichts doppelt', () => {
    for (const t of TEMPLATES)
      for (const d of t.days) {
        const at = (m: number) => slotsForTime(d, m);
        expect(at(45), `${t.id}/${d.name}`).toHaveLength(5);
        expect(at(60), `${t.id}/${d.name}`).toHaveLength(7);
        expect(at(75), `${t.id}/${d.name}`).toHaveLength(8);
        expect(new Set(at(75)).size, `${t.id}/${d.name} doppelt`).toBe(8);
        // im 45-Minuten-Training mindestens zwei Grundübungen, und sie stehen vorn
        const c = at(45).map((id) => slotById(id)!.compound);
        if (t.id !== 'bro-split') expect(c.filter(Boolean).length, `${t.id}/${d.name}`).toBeGreaterThanOrEqual(2);
        expect(c.indexOf(true) === -1 || c.indexOf(true) <= c.indexOf(false) || c.indexOf(false) === -1, `${t.id}/${d.name} Grundübung zuerst`).toBe(true);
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
