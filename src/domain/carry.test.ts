import { describe, expect, it } from 'vitest';
import { growingElsewhere, isAssisted, progressElsewhere, startFromElsewhere } from './carry';
import type { LeveledHistory } from './history';

const DAY = 86400000;
const t = (machineId: string, day: number, kg: number, ...reps: number[]): LeveledHistory['sessions'][number] => ({
  sessionId: `${machineId}${day}`,
  machineId,
  gymId: machineId.toUpperCase(),
  date: day * DAY,
  sets: reps.map((r) => ({ weightKg: kg, reps: r })),
});
const id = (m: string) => m;
const run = (all: LeveledHistory['sessions'], keyOf = id) => {
  const own = all.filter((s) => s.machineId === 'a');
  return progressElsewhere(own, all, keyOf);
};

describe('Progress aus einem anderen Gym', () => {
  const known = [t('b', 0, 40, 10, 10, 9), t('b', 4, 40, 10, 10, 10), t('a', 10, 50, 8, 8, 8), t('b', 14, 42.5, 10, 10, 10), t('b', 18, 45, 10, 10, 10), t('b', 23, 47.5, 8, 8, 8)];

  it('drei Viertel des Zuwachses am anderen Gerät, mit dem Gym', () => {
    const c = run(known)!;
    expect(c.factor).toBeCloseTo(1.095, 2);
    expect(c.gymId).toBe('B');
  });

  it('nichts seit dem letzten Training hier → nichts mitzunehmen; nie nach unten', () => {
    expect(run(known.slice(0, 3))).toBeUndefined();
    expect(run([...known.slice(0, 3), t('b', 14, 35, 8, 8, 8)])).toBeUndefined();
    expect(run([t('b', 0, 40, 10)])).toBeUndefined();
  });

  it('neues Gerät dort: die ersten zwei Trainings zählen nicht', () => {
    const own = t('a', 0, 50, 8, 8, 8);
    const fresh = [own, t('b', 3, 30, 10), t('b', 6, 40, 10), t('b', 9, 42.5, 10)];
    expect(run(fresh)).toBeUndefined();
    expect(run([...fresh, t('b', 12, 45, 10)])!.factor).toBeCloseTo(1 + 0.75 * (45 / 42.5 - 1), 3);
  });

  it('alter Vergleichswert zählt nicht: der Zuwachs steckt schon in den eigenen Werten', () => {
    const all = [t('b', 0, 40, 10), t('b', 3, 40, 10), t('a', 150, 70, 8), t('b', 153, 55, 10)];
    expect(run(all)).toBeUndefined();
    expect(run([...all, t('b', 156, 56, 10)])!.factor).toBeLessThan(1.02);
  });

  it('höchstens 10 %; gematchte Geräte sind kein anderes Gerät', () => {
    const jump = [t('b', 0, 40, 10), t('b', 3, 40, 10), t('a', 5, 50, 8), t('b', 8, 60, 10)];
    expect(run(jump)!.factor).toBe(1.1);
    expect(run(jump, () => 'gleich')).toBeUndefined();
  });

  it('stärker geworden = keine Stagnation, sonst schon', () => {
    const own = [t('a', 0, 50, 10), t('a', 14, 50, 10), t('a', 28, 50, 10)];
    expect(growingElsewhere(own, [...own, t('b', 20, 45, 12), t('b', 24, 47.5, 12)], id, 0)).toBe(true);
    expect(growingElsewhere(own, [...own, t('b', 20, 45, 12), t('b', 24, 45, 12)], id, 0)).toBe(false);
    expect(growingElsewhere(own, own, id, 0)).toBe(false);
  });

  it('Start am neuen Gerät: deutlich leichter als dort, nie aus Trainings ohne Gerät', () => {
    expect(startFromElsewhere([t('b', 0, 50, 8, 8, 8)], 8)).toEqual({ weightKg: 40, topKg: 50, gymId: 'B' });
    // dort viele Reps: trotzdem unter dem Gewicht von dort · dort wenige Reps: entsprechend leichter
    expect(startFromElsewhere([t('b', 0, 50, 15)], 8)!.weightKg).toBe(40);
    expect(startFromElsewhere([t('b', 0, 50, 5)], 10)!.weightKg).toBeCloseTo(35, 0);
    expect(startFromElsewhere([{ ...t('b', 0, 50, 8), machineId: undefined }], 8)).toBeUndefined();
  });

  it('Gegengewicht erkennen', () => {
    expect(isAssisted({ id: 'assisted-pullup', name: 'Klimmzüge (unterstützt)' })).toBe(true);
    expect(isAssisted({ id: 'lat-pulldown', name: 'Latzug' })).toBe(false);
  });
});
