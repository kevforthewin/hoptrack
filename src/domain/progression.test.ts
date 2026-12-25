import { describe, expect, it } from 'vitest';
import { computeTarget, floorToIncrement, type TargetInput, type WorkSet, nextAfterTest, stepsDownTo } from './progression';

const rx = { sets: 3, repMin: 8, repMax: 12 };
const s = (weightKg: number, ...reps: number[]): WorkSet[] => reps.map((r) => ({ weightKg, reps: r }));
const base = (history: WorkSet[][], extra: Partial<TargetInput> = {}): TargetInput => ({
  type: 'weight_reps',
  prescription: rx,
  increment: 2.5,
  history: history.map((sets, i) => ({ date: i, sets })),
  ...extra,
});

describe('computeTarget – Gewicht × Reps', () => {
  it('erste Session nutzt Startgewicht und repMin', () => {
    const t = computeTarget(base([], { startWeight: 40 }));
    expect(t.reason).toBe('first');
    expect(t.sets).toEqual([
      { weightKg: 40, reps: 8 },
      { weightKg: 40, reps: 8 },
      { weightKg: 40, reps: 8 },
    ]);
  });

  it('erste Session ohne Startgewicht lässt Gewicht offen', () => {
    const t = computeTarget(base([]));
    expect(t.sets[0].weightKg).toBeUndefined();
  });

  it('steigert Gewicht, wenn alle Sätze repMax erreichen', () => {
    const t = computeTarget(base([s(40, 12, 12, 12)]));
    expect(t.reason).toBe('increase');
    expect(t.sets).toEqual(s(42.5, 8, 8, 8));
  });

  it('Reps noch drin: am Limit (0) geschafft → Gewicht halten, mit Reserve → steigern', () => {
    const limit = s(40, 12, 12, 12).map((x, i) => ({ ...x, rir: i === 2 ? 0 : 1 }));
    const t = computeTarget(base([limit]));
    expect(t.reason).toBe('repeat');
    expect(t.sets).toEqual(s(40, 12, 12, 12));
    const easy = s(40, 12, 12, 12).map((x) => ({ ...x, rir: 2 }));
    expect(computeTarget(base([easy])).reason).toBe('increase');
  });

  it('steigert nicht, wenn zu wenige Sätze absolviert wurden', () => {
    const t = computeTarget(base([s(40, 12, 12)]));
    expect(t.reason).toBe('repeat');
  });

  it('wiederholt Gewicht mit insgesamt +2 Wdh. (je Satz höchstens +1), gedeckelt bei repMax', () => {
    const t = computeTarget(base([s(40, 12, 10, 9)]));
    expect(t.reason).toBe('repeat');
    expect(t.sets).toEqual(s(40, 12, 11, 10));
    expect(computeTarget(base([s(40, 10, 9, 8)])).sets).toEqual(s(40, 11, 10, 8));
  });

  it('zwei Sätze: insgesamt +1 Wdh.', () => {
    const t = computeTarget(base([s(40, 9, 8)], { prescription: { sets: 2, repMin: 8, repMax: 12 } }));
    expect(t.sets).toEqual(s(40, 10, 8));
  });

  it('steigert auch, wenn genau 1 Wdh. fehlt (12/12/11)', () => {
    const t = computeTarget(base([s(40, 12, 12, 11)]));
    expect(t.reason).toBe('increase');
    expect(computeTarget(base([s(40, 12, 11, 11)])).reason).toBe('repeat');
  });

  it('halbe Wiederholungen werden auf ganze Ziel-Wdh. aufgerundet', () => {
    const t = computeTarget(base([s(65, 10.5, 9, 8.5)]));
    expect(t.sets.map((x) => x.reps)).toEqual([12, 10, 9]);
  });

  it('Zusatzsatz (4. Satz mit weniger Wdh.) blockiert die Steigerung nicht', () => {
    const t = computeTarget(base([s(40, 12, 12, 12, 9)]));
    expect(t.reason).toBe('increase');
    expect(t.sets).toHaveLength(3);
  });

  it('Zusatzsatz zählt nicht als Fortschritt bei der Stagnation', () => {
    const t = computeTarget(base([s(50, 10, 9, 8), s(50, 10, 9, 8, 8), s(50, 10, 9, 8)]));
    expect(t.reason).toBe('deload');
  });

  it('ignoriert leichtere Back-off-Sätze für die Bewertung', () => {
    const t = computeTarget(base([[...s(40, 12, 12, 12), ...s(30, 15)]]));
    expect(t.reason).toBe('increase');
  });

  it('Deload nach 3 Sessions ohne Fortschritt', () => {
    const t = computeTarget(base([s(50, 10, 9, 8), s(50, 10, 9, 8), s(50, 9, 9, 8)]));
    expect(t.reason).toBe('deload');
    expect(t.sets[0]).toEqual({ weightKg: 45, reps: 8 });
  });

  it('kein Deload, wenn Reps steigen', () => {
    const t = computeTarget(base([s(50, 10, 9, 8), s(50, 10, 9, 9), s(50, 10, 10, 9)]));
    expect(t.reason).toBe('repeat');
  });

  it('kein Deload, wenn Gewicht zwischendurch gewechselt hat', () => {
    const t = computeTarget(base([s(47.5, 12, 12, 12), s(50, 9, 8, 8), s(50, 9, 8, 8)]));
    expect(t.reason).toBe('repeat');
  });

  it('Deload rundet auf das Geräte-Inkrement ab', () => {
    expect(floorToIncrement(72.5 * 0.9, 5)).toBe(65);
    const t = computeTarget(base([s(20, 8, 8, 8), s(20, 8, 8, 8), s(20, 8, 8, 8)], { increment: 5 }));
    expect(t.sets[0].weightKg).toBe(15);
  });
});

describe('computeTarget – Gewichtsstufen', () => {
  const steps = [29.8, 32, 34.3, 36.6, 38.9];
  it('Steigerung springt auf die nächste echte Stufe', () => {
    const t = computeTarget(base([s(34.3, 12, 12, 12)], { steps }));
    expect(t.sets[0].weightKg).toBe(36.6);
    expect(t.message).toContain('+2,3 kg');
  });
  it('Deload auf Stufe <= 90 %', () => {
    const t = computeTarget(base([s(38.9, 9, 9, 9), s(38.9, 9, 9, 9), s(38.9, 8, 9, 9)], { steps }));
    expect(t.reason).toBe('deload');
    expect(t.sets[0].weightKg).toBe(34.3);
  });
  it('über der höchsten Stufe -> Inkrement', () => {
    const t = computeTarget(base([s(38.9, 12, 12, 12)], { steps }));
    expect(t.sets[0].weightKg).toBe(41.4);
  });
});

describe('computeTarget – Körpergewicht', () => {
  const bw = (h: WorkSet[][]) => base(h, { type: 'bodyweight', prescription: { sets: 3, repMin: 5, repMax: 10 } });

  it('erste Session ohne Zusatzgewicht', () => {
    expect(computeTarget(bw([])).sets[0]).toEqual({ weightKg: 0, reps: 5 });
  });

  it('Reps-Progression ohne Zusatzgewicht', () => {
    const t = computeTarget(bw([s(0, 7, 6, 6)]));
    expect(t.sets).toEqual(s(0, 8, 7, 6));
  });

  it('nach repMax Hinweis auf Zusatzgewicht', () => {
    const t = computeTarget(bw([s(0, 10, 10, 10)]));
    expect(t.reason).toBe('increase');
    expect(t.sets[0]).toEqual({ weightKg: 2.5, reps: 5 });
    expect(t.message).toContain('Zusatzgewicht');
  });

  it('kein Deload ohne Zusatzgewicht', () => {
    const t = computeTarget(bw([s(0, 6, 6, 6), s(0, 6, 6, 6), s(0, 6, 6, 6)]));
    expect(t.reason).toBe('repeat');
  });
});

describe('computeTarget – Zeit/Distanz', () => {
  const td = (h: WorkSet[][], p: Partial<TargetInput['prescription']> = {}) => base(h, { type: 'time_distance', prescription: { sets: 1, repMin: 0, repMax: 0, ...p } });

  it('erste Session nutzt Planwerte', () => {
    const t = computeTarget(td([], { targetDurationSec: 1200, targetDistanceM: 4000 }));
    expect(t.reason).toBe('first');
    expect(t.sets[0]).toEqual({ durationSec: 1200, distanceM: 4000 });
  });

  it('Distanz +5 % bei gleicher Zeit', () => {
    const t = computeTarget(td([[{ durationSec: 1200, distanceM: 4000 }]]));
    expect(t.sets[0]).toEqual({ durationSec: 1200, distanceM: 4200 });
  });

  it('nur Dauer (Plank) +5 % auf 5 s gerundet', () => {
    const t = computeTarget(td([[{ durationSec: 60 }]]));
    expect(t.sets[0]).toEqual({ durationSec: 65 });
  });

  it('Tragen mit Gewicht (Farmers Walk): gleiches Gewicht, etwas länger', () => {
    const t = computeTarget(
      td([
        [
          { weightKg: 24, durationSec: 60 },
          { weightKg: 32, durationSec: 40 },
        ],
      ]),
    );
    expect(t.sets[0]).toEqual({ weightKg: 32, durationSec: 45 });
    expect(t.message).toBe('5 Sekunden länger');
  });

  it('Planziel verfehlt -> wiederholen', () => {
    const t = computeTarget(td([[{ durationSec: 1200, distanceM: 3500 }]], { targetDistanceM: 4000, targetDurationSec: 1200 }));
    expect(t.reason).toBe('repeat');
    expect(t.sets[0].distanceM).toBe(4000);
  });
});

describe('computeTarget – Progress aus einem anderen Gym', () => {
  const carry = (factor: number, step = 2.5) => ({ factor, from: 'in Gym 2', step: () => step });
  const show = (h: WorkSet[][], extra: Partial<TargetInput>) => {
    const t = computeTarget(base(h, extra));
    return `${t.reason} ${t.sets[0].weightKg}: ${t.sets.map((x) => x.reps).join('/')}`;
  };

  it('nächste einstellbare Stufe darunter, gleiche Reps, mit Grund', () => {
    const t = computeTarget(base([s(50, 8, 8, 8)], { carry: carry(1.095) }));
    expect(t.sets).toEqual(s(52.5, 8, 8, 8));
    expect(t.message).toBe('+2,5 kg dank Progress in Gym 2');
  });

  it('nicht genug für mehr Gewicht: mehr Reps; über der Rep-Range: nächste Stufe', () => {
    expect(show([s(50, 8, 8, 8)], { carry: carry(1.08, 5) })).toBe('carry 50: 12/12/11');
    expect(show([s(50, 11, 11, 10)], { carry: carry(1.04) })).toBe('carry 52.5: 11/11/9');
    // Zuwachs zu klein für einen Rep → normales Ziel
    expect(show([s(50, 8, 8, 8)], { carry: carry(1.01) })).toBe('repeat 50: 9/9/8');
  });

  it('kommt zur fälligen Steigerung dazu', () => {
    expect(show([s(50, 12, 12, 12)], { carry: carry(1.09) })).toBe('carry 55: 9/9/9');
    expect(show([s(50, 12, 12, 12)], { carry: carry(1.01) })).toBe('increase 52.5: 9/9/9');
  });

  it('feste Stufen des Geräts werden eingehalten', () => {
    expect(show([s(50, 8, 8, 8)], { carry: carry(1.1), steps: [40, 47, 50, 54, 61] })).toBe('carry 54: 8/8/8');
  });

  it('letztes Mal zu schwer: nichts drauflegen', () => {
    expect(show([s(60, 5, 5, 4)], { carry: carry(1.1) })).toBe('repeat 60: 6/6/4');
  });

  it('3× gleich, aber woanders stärker geworden: kein Deload', () => {
    const h = [s(50, 10, 10, 9), s(50, 10, 10, 9), s(50, 10, 9, 9)];
    expect(show(h, {})).toMatch(/^deload/);
    expect(show(h, { growing: true })).toBe('repeat 50: 11/10/9');
  });
});

describe('computeTarget – wie viel mehr', () => {
  it('die geschafften Reps entscheiden: eine Stufe immer, höchstens +10 %', () => {
    expect(computeTarget(base([s(50, 12, 12, 12)])).sets[0].weightKg).toBe(52.5);
    expect(computeTarget(base([s(50, 20, 20, 20)])).sets).toEqual(s(55, 12, 12, 12));
    // eine Stufe geht auch über 10 %, solange der Sprung nicht riesig ist
    expect(computeTarget(base([s(20, 12, 12, 12)])).sets[0]).toEqual({ weightKg: 22.5, reps: 8 });
  });

  it('verschiedene Gewichte je Set blockieren die Steigerung nicht', () => {
    const t = computeTarget(base([[...s(60, 12), ...s(55, 12), ...s(50, 12)]]));
    expect(t.reason).toBe('increase');
  });

  it('nach dem leichteren Training jedes Mal eine Stufe zurück, danach normal weiter', () => {
    const h = [s(60, 10, 9, 8), s(60, 10, 9, 8), s(60, 10, 9, 8)];
    const seen = Array.from({ length: 6 }, () => {
      const t = computeTarget(base(h));
      h.push(t.sets);
      return `${t.reason} ${t.sets[0].weightKg}`;
    });
    expect(seen).toEqual(['deload 52.5', 'increase 55', 'increase 57.5', 'increase 60', 'repeat 60', 'repeat 60']);
    expect(computeTarget(base(h.slice(0, 4))).message).toBe('Zurück zu deinen 60 kg: heute 55 kg');
    // leichter Tag nicht geschafft: nicht weiter hoch
    expect(computeTarget(base([...h.slice(0, 3), s(52.5, 7, 6, 6)])).reason).toBe('repeat');
  });

  it('Gegengewicht: geschafft heißt weniger Unterstützung, nie mehr', () => {
    const t = computeTarget(base([s(30, 12, 12, 12)], { assisted: true }));
    expect(t.sets[0]).toEqual({ weightKg: 27.5, reps: 8 });
    expect(t.message).toBe('Letztes Mal geschafft: heute 2,5 kg weniger Unterstützung');
    expect(computeTarget(base([s(30, 9, 8, 8)], { assisted: true })).sets).toEqual(s(30, 10, 9, 8));
    expect(computeTarget(base([s(0, 12, 12, 12)], { assisted: true })).sets[0].weightKg).toBe(0);
  });
});

describe('nextAfterTest – neues Gerät', () => {
  const p = { sets: 3, repMin: 8, repMax: 12 };
  const next = (kg: number, reps: number, steps?: number[]) => nextAfterTest({ weightKg: kg, reps }, p, () => 2.5, steps);
  it('zu leicht → schwerer, zu schwer → leichter, passt → bleibt', () => {
    expect(next(40, 14)).toEqual({ weightKg: 42.5, reps: 10 });
    expect(next(40, 20)).toEqual({ weightKg: 47.5, reps: 11 });
    expect(next(40, 5).weightKg).toBe(32.5);
    expect(next(40, 10)).toEqual({ weightKg: 40, reps: 10 });
  });
  it('echte Gewichtsstufen; ohne kleinere Stufe bleibt es', () => {
    expect(next(40, 20, [30, 40, 45, 50])).toEqual({ weightKg: 45, reps: 12 });
    expect(next(2.5, 2)).toEqual({ weightKg: 2.5, reps: 2 });
  });
});

describe('computeTarget – große Gewichtsstufen', () => {
  const show = (h: WorkSet[][]) => {
    const t = computeTarget(base(h));
    return `${t.reason} ${t.sets.map((x) => `${x.weightKg}×${x.reps}`).join(' ')}`;
  };
  it('10 → 12,5 kg: erst mehr Reps, dann die nächste Stufe', () => {
    expect(show([s(10, 12, 12, 12)])).toBe('reps 10×13 10×13 10×12');
    expect(computeTarget(base([s(10, 12, 12, 12)])).message).toBe('Erst 16 Reps, dann 12,5 kg');
    expect(show([s(10, 16, 15, 14)])).toBe('increase 12.5×5 12.5×5 12.5×4');
  });
  it('geht es bei den Reps nicht weiter, trotzdem die nächste Stufe', () => {
    expect(show([s(10, 14, 13, 13), s(10, 14, 13, 13), s(10, 14, 13, 13)])).toMatch(/^increase 12.5/);
  });
  it('leichter immer in ganzen Stufen vom eigenen Gewicht aus', () => {
    expect(stepsDownTo(11, 9.9, 2.5)).toBe(8.5);
    expect(stepsDownTo(60, 54, 2.5)).toBe(52.5);
    expect(stepsDownTo(38.9, 35, 2.5, [29.8, 32, 34.3, 36.6, 38.9])).toBe(34.3);
  });
});

describe('computeTarget – lange Pause', () => {
  const after = (pauseWeeks: number, extra: Partial<TargetInput> = {}) => computeTarget(base([s(50, 10, 9, 8)], { pauseWeeks, ...extra }));
  it('bis 4 Wochen normal weiter, danach leichter mit Testset', () => {
    expect(after(3).reason).toBe('repeat');
    const t = after(6);
    expect(t.sets[0]).toEqual({ weightKg: 45, reps: 12 });
    expect(t.message).toBe('6 Wochen Pause: Wie viele Reps schaffst du?');
    expect(after(20).sets[0].weightKg).toBe(40);
    expect(after(20).message).toMatch(/^5 Monate Pause/);
  });
  it('Körpergewicht: gleiche Reps als Test; Gegengewicht: mehr Unterstützung; Zeit: kürzer', () => {
    expect(computeTarget(base([s(0, 10, 9)], { type: 'bodyweight', pauseWeeks: 6 })).sets[0]).toEqual({ weightKg: 0, reps: 10 });
    expect(after(6, { assisted: true }).sets[0]).toEqual({ weightKg: 55, reps: 8 });
    const plank = computeTarget({ ...base([], { type: 'time_distance', pauseWeeks: 6 }), history: [{ date: 1, sets: [{ durationSec: 60 }] }] });
    expect(plank.sets[0].durationSec).toBe(55);
  });
  it('Kraft noch da → direkt zurück zum alten Gewicht, sonst passend, nie darüber', () => {
    const next = (kg: number, reps: number) => nextAfterTest({ weightKg: kg, reps }, rx, () => 2.5, undefined, { weightKg: 50, reps: 10 });
    expect(next(45, 15)).toEqual({ weightKg: 50, reps: 10 });
    expect(next(45, 20)).toEqual({ weightKg: 50, reps: 10 });
    expect(next(45, 10)).toEqual({ weightKg: 45, reps: 10 });
    expect(next(45, 5).weightKg).toBe(37.5);
  });
  it('danach jedes Training eine Stufe zurück', () => {
    const W = 7 * 86400000;
    const t = computeTarget({
      ...base([]),
      history: [
        { date: 0, sets: s(50, 10, 9, 8) },
        { date: 6 * W, sets: s(45, 10, 9, 9) },
      ],
    });
    expect(t).toMatchObject({ reason: 'increase', message: 'Zurück zu deinen 50 kg: heute 47,5 kg' });
  });
});
