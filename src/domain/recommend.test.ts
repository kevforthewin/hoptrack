import { describe, expect, it } from 'vitest';
import { rankTemplates, reasonsFor, repStyleFor } from './recommend';

const p = (experience: 'new' | 'some' | 'long', goal: 'build' | 'strength' | 'fit' | 'lose', days: number, minutes = 60) => ({ experience, goal, days, minutes });

describe('Plan-Empfehlung', () => {
  it('Einsteiger mit 3 Tagen: Ganzkörper zuerst, PPL passt auch', () => {
    const x = p('new', 'build', 3);
    expect(rankTemplates(x)).toEqual(['full-body', 'ppl', 'upper-lower']);
    expect(reasonsFor('full-body', x).length).toBeGreaterThanOrEqual(2);
  });
  it('Erfahren mit 3 Tagen und Muskelaufbau: PPL zuerst, Ganzkörper als Alternative', () => {
    expect(rankTemplates(p('long', 'build', 3)).slice(0, 2)).toEqual(['ppl', 'full-body']);
  });
  it('PPL wird bei 3–4 Tagen immer mit angeboten', () => {
    for (const e of ['new', 'some', 'long'] as const)
      for (const g of ['build', 'strength', 'fit', 'lose'] as const) for (const d of [3, 4]) expect(rankTemplates(p(e, g, d))).toContain('ppl');
  });
  it('2 Tage: Ganzkörper; 4 Tage: Upper/Lower; Bro-Split nur für Erfahrene ab 5 Tagen', () => {
    expect(rankTemplates(p('some', 'build', 2))[0]).toBe('full-body');
    expect(rankTemplates(p('some', 'build', 4))[0]).toBe('upper-lower');
    expect(rankTemplates(p('new', 'build', 5))).not.toContain('bro-split');
    expect(rankTemplates(p('long', 'build', 5))).toContain('bro-split');
  });
  it('Wiederholungen: Einsteiger/fit leichter, stärker werden schwerer', () => {
    expect(repStyleFor({ experience: 'new', goal: 'strength' })).toBe('easy');
    expect(repStyleFor({ experience: 'long', goal: 'strength' })).toBe('strength');
    expect(repStyleFor({ experience: 'some', goal: 'build' })).toBe('normal');
    expect(repStyleFor({ experience: 'long', goal: 'lose' })).toBe('easy');
  });
});
