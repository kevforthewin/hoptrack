import { describe, expect, it } from 'vitest';
import { diffText, setsLine } from './liftParts';

const plain = (s: string) => s.replace(/\u00a0/g, ' ');
describe('Sets als Text', () => {
  it('gleiches Gewicht nur einmal, einseitige je Seite eine Zeile', () => {
    const w = (weightKg: number | undefined, reps: number, side?: 'links' | 'rechts') => ({ weightKg, reps, side });
    expect(plain(setsLine('weight_reps', [w(42.5, 13), w(42.5, 13), w(42.5, 12)]))).toBe('42,5 kg × 13 · 13 · 12');
    expect(plain(setsLine('weight_reps', [w(40, 8), w(35, 10)]))).toBe('40 kg × 8 · 35 kg × 10');
    expect(plain(setsLine('weight_reps', [w(20, 8, 'links'), w(20, 10, 'rechts'), w(20, 7, 'links'), w(20, 9, 'rechts')]))).toBe('L 20 kg × 8 · 7\nR 20 kg × 10 · 9');
    expect(setsLine('bodyweight', [w(undefined, 12), w(undefined, 10)])).toBe('12 · 10 Reps');
    expect(plain(diffText(w(45, 7), w(52.5, 9)))).toBe('+7,5 kg');
    expect(diffText(w(55, 8), w(55, 9))).toBe('+1 Rep');
    expect(plain(diffText(w(30, 9), w(27.5, 7), true))).toBe('−2,5 kg');
    expect(diffText(w(30, 9), w(30, 7), true)).toBe('−2 Reps');
    expect(diffText(w(undefined, 6), w(undefined, 8))).toBe('+2 Reps');
  });
});
