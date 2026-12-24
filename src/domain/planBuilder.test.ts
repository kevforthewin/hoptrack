import { describe, expect, it } from 'vitest';
import { CATALOG_EXERCISES, planCatalog } from '../catalog/catalog';
import { buildPlan, dayMinutes, MAX_OVER, planFits, planRest, templatesFor } from './planBuilder';
import { shortMuscles } from './planVolume';
import { rankTemplates, type Profile } from './recommend';
import { movementOf, slotById, TEMPLATES, type GearStyle } from './slots';

const GEAR: GearStyle[] = ['machines', 'mixed', 'free'];
const profiles: Profile[] = (['new', 'some', 'long'] as const).flatMap((experience) =>
  (['build', 'strength', 'fit', 'lose'] as const).flatMap((goal) => [2, 3, 4, 5].flatMap((days) => [45, 60, 75].map((minutes) => ({ experience, goal, days, minutes })))),
);
const label = (id: string, p: Profile, gear: string) => [id, p.experience, p.goal, `${p.days}×`, p.minutes, gear].join(' ');
const p = (over: Partial<Profile> = {}): Profile => ({ experience: 'some', goal: 'build', days: 4, minutes: 60, ...over });
const build = (id: string, over: Partial<Profile>, gear: GearStyle = 'mixed') => buildPlan(id, p(over), planCatalog, { gear });

describe('Plan aus der Einrichtung', () => {
  it('alle 432 Antworten: jeder große Muskel bekommt genug Sets, kein Tag deutlich zu lang', () => {
    for (const x of profiles)
      for (const gear of GEAR) {
        const b = buildPlan(rankTemplates(x)[0], x, planCatalog, { gear });
        expect(shortMuscles(b.volume), label(b.templateId, x, gear)).toEqual([]);
        expect(Math.max(...b.days.map((d) => d.minutes)), label(b.templateId, x, gear)).toBeLessThanOrEqual(x.minutes + MAX_OVER);
      }
  });

  it('auch „Passt auch“ passt wirklich', () => {
    for (const x of profiles)
      for (const gear of GEAR) {
        const ids = templatesFor(x, planCatalog, gear);
        expect(ids[0]).toBe(rankTemplates(x)[0]);
        for (const id of ids) expect(planFits(buildPlan(id, x, planCatalog, { gear }), x.minutes), label(id, x, gear)).toBe(true);
      }
    // zweimal pro Woche: Upper/Lower träfe jeden Muskel nur einmal – wird nicht angeboten
    expect(templatesFor(p({ days: 2 }), planCatalog, 'machines')).toEqual(['full-body']);
  });

  it('jeder Tag: 4–8 Übungen, nichts doppelt, Compound zuerst, 2–4 Sets', () => {
    for (const x of profiles)
      for (const gear of GEAR)
        for (const id of templatesFor(x, planCatalog, gear))
          for (const d of buildPlan(id, x, planCatalog, { gear }).days) {
            const at = `${label(id, x, gear)} · ${d.name}`;
            const ex = d.items.map((i) => i.exerciseId);
            expect(ex.length, at).toBeGreaterThanOrEqual(4);
            expect(ex.length, at).toBeLessThanOrEqual(8);
            expect(new Set(ex).size, at).toBe(ex.length);
            const moves = ex.map(movementOf).filter((m) => m >= 0);
            expect(new Set(moves).size, at).toBe(moves.length);
            const compound = d.items.map((i) => slotById(i.slotId)!.compound);
            expect(compound.lastIndexOf(true), at).toBeLessThan(compound.includes(false) ? compound.indexOf(false) : Infinity);
            for (const i of d.items) expect([2, 3, 4], at).toContain(i.sets);
          }
  });

  it('Bro-Split: jede Übung nur an einem Tag, Arme und hintere Schulter nur an ihrem', () => {
    // auch in einem Gym, in dem es am Bauch nur ein Gerät gibt und die Rückenstrecker-Bank das einzige Gerät für die Hüfte ist
    const ctx = {
      machines: ['ab-crunch', 'back-extension', 'leg-press'].map((exerciseId) => ({ id: exerciseId, exerciseId })),
      freeWeight: new Set(CATALOG_EXERCISES.map((e) => e.id).filter((id) => planCatalog.kind(id) !== 'machine')),
      lastHere: new Map(),
      lastMachineHere: new Map(),
      knownModels: new Map(),
      preferMachines: true,
    };
    for (const x of profiles)
      for (const gear of GEAR)
        for (const c of [undefined, ctx]) {
          const b = buildPlan('bro-split', x, planCatalog, { gear, ctx: c });
          const all = b.days.flatMap((d) => d.items.map((i) => i.exerciseId));
          expect(all.length - new Set(all).size, `${label('bro', x, gear)} ${!!c} ${all}`).toBe(0);
          const on = (slot: string) => b.days.filter((d) => d.items.some((i) => i.slotId === slot)).length;
          for (const s of ['biceps', 'triceps', 'rear-delt', 'lateral-raise', 'hinge']) expect(on(s), s).toBeLessThanOrEqual(1);
        }
  });

  it('das Ziel verändert den Plan', () => {
    const [grow, strong, lose] = (['build', 'strength', 'lose'] as const).map((goal) => build('upper-lower', { goal }));
    expect(strong.days[0].items[0]).toMatchObject({ exerciseId: 'bench-press', sets: 4, repMin: 5, repMax: 8 });
    expect(grow.days[0].items[0]).toMatchObject({ exerciseId: 'bench-press', sets: 3, repMin: 6, repMax: 10 });
    expect(strong.restSec).toBeGreaterThan(grow.restSec);
    expect(strong.days[0].items.length).toBeLessThan(grow.days[0].items.length);
    // Abnehmen: rund 10 Minuten Luft für Cardio
    for (const d of lose.days) expect(d.minutes).toBeLessThanOrEqual(52);
  });

  it('Pausen: 45 Minuten kürzer, schwere Übungen länger', () => {
    expect(planRest(p({ minutes: 45 }))).toBe(70);
    expect(planRest(p())).toBe(90);
    expect(planRest(p({ goal: 'strength' }))).toBe(120);
    // 5 min Aufwärmen + 1 min Einstellen + 3 Sets à 40 s mit 2:30 Pause
    expect(dayMinutes([{ slotId: 'squat', sets: 3 }], 90)).toBeCloseTo(15.5);
  });

  it('Einsteiger an Maschinen, 3× 45 min: Arme und Bauch dabei', () => {
    const b = build('full-body', { experience: 'new', days: 3, minutes: 45 }, 'machines');
    const ids = b.days.flatMap((d) => d.items.map((i) => i.exerciseId));
    expect(ids).toEqual(expect.arrayContaining(['biceps-curl-machine', 'ab-crunch']));
    expect(ids.every((i) => planCatalog.kind(i) === 'machine')).toBe(true);
  });

  it('alle Übungen der Vorlagen gibt es', () => {
    const ex = new Set(CATALOG_EXERCISES.map((e) => e.id));
    for (const t of TEMPLATES) for (const d of t.days) for (const [s] of d.plan) for (const a of slotById(s)!.alternatives) expect(ex.has(a), `${t.id}/${d.name}: ${a}`).toBe(true);
  });
});
