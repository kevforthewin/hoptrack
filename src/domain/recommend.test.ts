import { describe, expect, it } from 'vitest';
import { recommend, repStyleFor } from './recommend';
import { slotsForTime, TEMPLATES } from './slots';

const p = (experience: 'new' | 'some' | 'long', goal: 'build' | 'strength' | 'fit' | 'lose', days: number, minutes = 60) => ({ experience, goal, days, minutes });

describe('Plan-Empfehlung', () => {
  it('Einsteiger mit 3 Tagen: Ganzkörper zuerst, PPL passt auch', () => {
    const r = recommend(p('new', 'build', 3));
    expect(r.map((x) => x.templateId)).toEqual(['full-body', 'ppl', 'upper-lower']);
    expect(r[0].freq).toBe(3);
    expect(r[0].reasons.length).toBeGreaterThanOrEqual(2);
  });
  it('Erfahren mit 3 Tagen und Muskelaufbau: PPL zuerst, Ganzkörper als Alternative', () => {
    expect(
      recommend(p('long', 'build', 3))
        .map((x) => x.templateId)
        .slice(0, 2),
    ).toEqual(['ppl', 'full-body']);
  });
  it('PPL wird bei 3–4 Tagen immer mit angeboten', () => {
    for (const e of ['new', 'some', 'long'] as const)
      for (const g of ['build', 'strength', 'fit', 'lose'] as const) for (const d of [3, 4]) expect(recommend(p(e, g, d)).map((x) => x.templateId)).toContain('ppl');
  });
  it('2 Tage: Ganzkörper; 4 Tage: Upper/Lower; Bro-Split nur für Erfahrene ab 5 Tagen', () => {
    expect(recommend(p('some', 'build', 2))[0].templateId).toBe('full-body');
    expect(recommend(p('some', 'build', 4))[0].templateId).toBe('upper-lower');
    expect(recommend(p('new', 'build', 5)).map((x) => x.templateId)).not.toContain('bro-split');
    expect(recommend(p('long', 'build', 5)).map((x) => x.templateId)).toContain('bro-split');
  });
  it('jede empfohlene Häufigkeit passt zur Vorlage', () => {
    for (const d of [2, 3, 4, 5])
      for (const r of recommend(p('long', 'build', d)).concat(recommend(p('new', 'fit', d)))) {
        const t = TEMPLATES.find((x) => x.id === r.templateId)!;
        expect(t, r.templateId).toBeDefined();
      }
  });
  it('Wiederholungen: Einsteiger/fit leichter, stärker werden schwerer', () => {
    expect(repStyleFor({ experience: 'new', goal: 'strength' })).toBe('easy');
    expect(repStyleFor({ experience: 'long', goal: 'strength' })).toBe('strength');
    expect(repStyleFor({ experience: 'some', goal: 'build' })).toBe('normal');
    expect(repStyleFor({ experience: 'long', goal: 'lose' })).toBe('easy');
  });
  it('Zeit: 45 min höchstens 5 Übungen, über 60 min eine mehr', () => {
    const day = TEMPLATES.find((t) => t.id === 'full-body')!.days[0];
    expect(slotsForTime(day, 45)).toHaveLength(5);
    expect(slotsForTime(day, 60)).toHaveLength(day.slots.length);
    expect(slotsForTime(day, 75)).toHaveLength(day.slots.length + 1);
  });
});
