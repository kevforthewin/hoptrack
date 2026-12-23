import { describe, expect, it } from 'vitest';
import { balanceWarnings, progressByExercise, progressRate, splitBalance, splitOfDayName, type DExercise, type DSession, type DSet, type DStation } from './dashboard';

// Mittwoch, 25.11.2026 12:00
const NOW = new Date(2026, 10, 25, 12).getTime();
const day = (d: number, h = 18) => new Date(2026, 10, d, h).getTime(); // November
const sess = (id: string, ts: number, split: DSession['split'], gymId = 'g1'): DSession => ({ id, gymId, split, startedAt: ts });

describe('splitOfDayName', () => {
  it('erkennt Push/Pull/Legs', () => {
    expect(splitOfDayName('Push')).toBe('push');
    expect(splitOfDayName('Pull A')).toBe('pull');
    expect(splitOfDayName('Beine')).toBe('legs');
    expect(splitOfDayName(undefined)).toBe('other');
  });
});

describe('splitBalance', () => {
  it('Anteile, zuletzt, Warnungen', () => {
    const sessions = [sess('a', day(23), 'push'), sess('b', day(24), 'pull'), sess('c', day(2), 'legs')];
    const sets: DSet[] = [
      ...Array.from({ length: 10 }, (_, i) => ({ sessionId: 'a', stationId: 's', reps: 8, isWarmup: false, setIndex: i, createdAt: i })),
      ...Array.from({ length: 9 }, (_, i) => ({ sessionId: 'b', stationId: 's', reps: 8, isWarmup: false, setIndex: i, createdAt: i })),
      { sessionId: 'b', stationId: 's', reps: 8, isWarmup: true, setIndex: 9, createdAt: 9 },
      ...Array.from({ length: 6 }, (_, i) => ({ sessionId: 'c', stationId: 's', reps: 8, isWarmup: false, setIndex: i, createdAt: i })),
    ];
    const st = splitBalance(sessions, sets, NOW - 28 * 86400000, NOW);
    const by = Object.fromEntries(st.map((s) => [s.split, s]));
    expect(by.push).toMatchObject({ sessions: 1, sets: 10, daysSince: 2 });
    expect(by.pull.sets).toBe(9);
    expect(by.legs).toMatchObject({ sets: 6, daysSince: 23 });
    expect(by.push.share + by.pull.share + by.legs.share).toBeCloseTo(1);
    expect(balanceWarnings(st)).toEqual(['Legs: zuletzt vor 23 Tagen']);
    expect(balanceWarnings(splitBalance(sessions.slice(0, 2), sets, NOW - 28 * 86400000, NOW))).toEqual(['Legs: nur 0 % der Sets, noch nie trainiert']);
  });
});

// ---- Daten für Ziel-Erfüllung / Fortschritt / Highlights
const exercises = new Map<string, DExercise>([
  ['bank', { id: 'bank', name: 'Bankdrücken', type: 'weight_reps' }],
  ['klimm', { id: 'klimm', name: 'Klimmzüge', type: 'bodyweight' }],
]);
const stations: DStation[] = [
  { id: 'bank-evo', gymId: 'evo', exerciseId: 'bank', name: 'Bankdrücken', weightIncrement: 2.5 },
  { id: 'bank-iron', gymId: 'iron', exerciseId: 'bank', name: 'Bankdrücken', weightIncrement: 2.5 },
  { id: 'klimm-evo', gymId: 'evo', exerciseId: 'klimm', name: 'Klimmzüge', weightIncrement: 2.5 },
];
function build(rows: [string, string, number, [number, number][]][]) {
  const sessions: DSession[] = [];
  const sets: DSet[] = [];
  for (const [sid, stationId, ts, ss] of rows) {
    const gymId = stations.find((s) => s.id === stationId)!.gymId;
    if (!sessions.some((s) => s.id === sid)) sessions.push(sess(sid, ts, 'push', gymId));
    ss.forEach(([w, r], i) => sets.push({ sessionId: sid, stationId, weightKg: w, reps: r, isWarmup: false, setIndex: i, createdAt: ts + i }));
  }
  return { sessions, sets };
}

describe('progressRate', () => {
  it('vergleicht bestes e1RM 4 Wochen mit den 4 Wochen davor', () => {
    const { sessions, sets } = build([
      ['a1', 'bank-evo', day(1) - 7 * 86400000, [[60, 8]]],
      ['a2', 'bank-evo', day(20), [[65, 8]]],
      ['b1', 'bank-iron', day(2) - 7 * 86400000, [[70, 7]]],
      ['b2', 'bank-iron', day(21), [[70, 7]]],
      ['c1', 'klimm-evo', day(3) - 7 * 86400000, [[0, 8]]],
      ['c2', 'klimm-evo', day(22), [[0, 6]]],
    ]);
    const r = progressRate(sessions, sets, stations, exercises, () => true, { now: NOW });
    expect(r.up.map((x) => x.stationId)).toEqual(['bank-evo']);
    expect(r.flat.map((x) => x.stationId)).toEqual(['bank-iron']);
    expect(r.down).toMatchObject([{ stationId: 'klimm-evo', unit: 'Reps', before: 8, now: 6 }]);
  });
});

describe('progressByExercise', () => {
  it('fasst Gyms je Übung zusammen (Mittelwert)', () => {
    const { sessions, sets } = build([
      ['a1', 'bank-evo', day(1) - 7 * 86400000, [[60, 8]]],
      ['a2', 'bank-evo', day(20), [[66, 8]]], // +10 %
      ['b1', 'bank-iron', day(2) - 7 * 86400000, [[70, 8]]],
      ['b2', 'bank-iron', day(21), [[69.3, 8]]], // -1 %
    ]);
    const r = progressByExercise(
      progressRate(sessions, sets, stations, exercises, () => true, { now: NOW }),
      stations,
      exercises,
    );
    expect(r.up).toHaveLength(1);
    expect(r.up[0].name).toBe('Bankdrücken');
    expect(r.up[0].parts.map((p) => p.gymId).sort()).toEqual(['evo', 'iron']);
    expect(r.up[0].pct).toBeCloseTo((0.1 - 0.01) / 2, 2);
  });
});
