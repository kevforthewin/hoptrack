import { describe, expect, it } from 'vitest';
import { CATALOG_EXERCISES } from '../catalog/catalog';
import { alternativesFor, repsFor, slotById, SLOTS, TEMPLATES } from './slots';

describe('Bewegungsplätze und Vorlagen', () => {
  it('alle Alternativen und Plätze existieren', () => {
    const ex = new Set(CATALOG_EXERCISES.map((e) => e.id));
    for (const s of SLOTS) for (const a of s.alternatives) expect(ex.has(a), `${s.id}: ${a}`).toBe(true);
    for (const t of TEMPLATES) for (const d of t.days) for (const s of d.slots) expect(slotById(s), `${t.id}/${d.name}: ${s}`).toBeDefined();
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
