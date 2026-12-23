import { describe, expect, it } from 'vitest';
import { CARRY_MAX, elsewhere } from './strength';

const DAY = 86400000;
const at = (machine: string, day: number, kg: number, reps = 10) => ({
  sessionId: `${day}`,
  machineId: machine,
  gymId: `gym-${machine}`,
  date: day * DAY,
  sets: [{ weightKg: kg, reps }],
});
const id = (x: string) => x;
const run = (all: ReturnType<typeof at>[], machine = 'a', since?: number) =>
  elsewhere(
    all.filter((s) => s.machineId === machine),
    all,
    id,
    8,
    since,
  );
const before = [at('a', 1, 50), at('b', 4, 40), at('a', 8, 50), at('b', 11, 40), at('a', 15, 50)];

describe('Progress an anderen Geräten', () => {
  it('woanders stärker geworden → ein Teil davon zählt auch hier', () => {
    const r = run([...before, at('b', 18, 42.5), at('b', 22, 45), at('b', 25, 47.5)]);
    expect(r.carry?.gymId).toBe('gym-b');
    expect(r.carry!.factor).toBeGreaterThan(1.03);
    // nie mehr als der Zuwachs dort und nie über 10 %
    expect(r.carry!.factor).toBeLessThanOrEqual(1 + CARRY_MAX);
  });

  it('gleich geblieben oder schwächer → nichts', () => {
    expect(run([...before, at('b', 18, 40), at('b', 22, 40)]).carry?.factor ?? 1).toBeCloseTo(1, 2);
    expect(run([...before, at('b', 18, 35), at('b', 22, 35)]).carry).toBeUndefined();
  });

  it('nur ein Training woanders → nichts (ständiger Wechsel schaukelt sich nicht hoch)', () => {
    expect(run([...before, at('b', 18, 47.5)]).carry).toBeUndefined();
  });

  it('großer Sprung → höchstens 10 %', () => {
    expect(run([...before, ...[18, 22, 25, 29, 32].map((d) => at('b', d, 70))]).carry!.factor).toBe(1 + CARRY_MAX);
  });

  it('neues Gerät: leichter als erwartet starten', () => {
    const r = run([at('a', 1, 50, 8), at('a', 4, 50, 8)], 'c');
    expect(r.startKg).toBeCloseTo(40, 0);
    expect(run([], 'c').startKg).toBeUndefined();
  });

  it('Stagnation hier, aber woanders geht es aufwärts', () => {
    expect(run([...before, at('b', 18, 45), at('b', 22, 47.5)], 'a', 1 * DAY).growing).toBe(true);
    expect(run([...before, at('b', 18, 40), at('b', 22, 40)], 'a', 8 * DAY).growing).toBe(false);
  });
});
