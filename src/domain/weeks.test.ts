import { describe, expect, it } from 'vitest';
import { lacking, muscleSupply, weeksInGoal, weekStats } from './weeks';

// Mittwoch, 25.11.2026 12:00 (KW 48)
const NOW = new Date(2026, 10, 25, 12).getTime();
const nov = (d: number) => new Date(2026, 10, d, 18).getTime();

describe('Wochen im Ziel', () => {
  // KW 45: 1 (angefangen am Mittwoch), KW 46: 3, KW 47: 2, KW 48 läuft: 1
  const sessions = [nov(4), nov(9), nov(11), nov(13), nov(16), nov(18), nov(23)];
  it('laufende und angebrochene erste Woche zählen nur, wenn das Ziel geschafft ist', () => {
    const w = weekStats(sessions, ['2026-11-17'], { weeks: 12, now: NOW });
    expect(w).toHaveLength(12);
    expect(w.slice(-4).map((x) => x.sessions)).toEqual([1, 3, 2, 1]);
    expect(w.at(-1)!.current).toBe(true);
    expect(w.filter((x) => x.before)).toHaveLength(8);
    expect(w.at(-2)!.cardio).toBe(true);
    expect(weeksInGoal(w, 3, sessions[0])).toEqual({ hit: 1, of: 2 });
    expect(weeksInGoal(w, 1, sessions[0])).toEqual({ hit: 4, of: 4 });
  });
  it('ohne Zeitraum: seit dem ersten Training', () => {
    expect(weekStats(sessions, [], { now: NOW })).toHaveLength(4);
    expect(weekStats([], [], { now: NOW })).toHaveLength(1);
  });
});

describe('Sets je Muskel', () => {
  const e = (d: number, muscle: string, v: number, exerciseId = 'x') => ({ ts: nov(d), muscle, v, exerciseId });
  it('Schnitt voller Wochen, ohne laufende und angebrochene erste Woche', () => {
    const r = muscleSupply([e(4, 'Brust', 99), e(10, 'Brust', 8, 'a'), e(17, 'Brust', 4, 'b'), e(24, 'Brust', 99), e(10, 'Bizeps', 3)], nov(4), NOW)!;
    expect(r.weeks).toBe(2);
    const chest = r.muscles.find((m) => m.muscle === 'Brust')!;
    expect(chest).toMatchObject({ sets: 6, min: 6, enough: true });
    expect(chest.from).toEqual([
      { exerciseId: 'a', sets: 4 },
      { exerciseId: 'b', sets: 2 },
    ]);
    // größte Lücke zuerst; kleine Muskeln ohne Sets werden nicht angemahnt
    const low = lacking(r.muscles).map((m) => m.muscle);
    expect(low).toContain('Bizeps');
    expect(low.at(-1)).toBe('Bizeps');
    expect(low).not.toContain('Waden');
  });
  it('noch keine volle Woche: keine Bewertung', () => {
    expect(muscleSupply([e(24, 'Brust', 3)], nov(24), NOW)).toBeUndefined();
  });
});
