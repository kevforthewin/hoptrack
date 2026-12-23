import { describe, expect, it } from 'vitest';
import type { DExercise, DSession, DSet, DStation } from './dashboard';
import { comparableLifts, liftsByExercise, sideGap } from './lifts';

const DAY = 86400000;
const NOW = new Date(2026, 10, 25, 12).getTime();
const exercises = new Map<string, DExercise>([
  ['bank', { id: 'bank', name: 'Brustpresse', type: 'weight_reps' }],
  ['pull', { id: 'pull', name: 'Klimmzug', type: 'bodyweight' }],
  ['run', { id: 'run', name: 'Laufband', type: 'time_distance' }],
]);
type S = [w: number | undefined, r: number, side?: 'links' | 'rechts'];
/** Trainings: Tage vor NOW, Gerät, Sets */
function build(rows: { ago: number; at?: string; sets: S[]; ex?: string; key?: string; travel?: boolean; deload?: boolean }[]) {
  const sessions: DSession[] = [];
  const sets: DSet[] = [];
  const stations = new Map<string, DStation>();
  rows.forEach((r, i) => {
    const id = r.at ?? 'evo';
    sessions.push({ id: `s${i}`, gymId: `gym-${id}`, split: 'push', startedAt: NOW - r.ago * DAY, deload: r.deload });
    stations.set(id, { id, gymId: `gym-${id}`, exerciseId: r.ex ?? 'bank', name: 'x', weightIncrement: 2.5, deviceKey: r.key });
    r.sets.forEach(([weightKg, reps, side], k) =>
      sets.push({ sessionId: `s${i}`, stationId: id, weightKg, reps, side, isWarmup: false, setIndex: k, createdAt: k, noCompare: r.travel }),
    );
  });
  return { sessions, sets, stations: [...stations.values()], exercises };
}
const lift = (rows: Parameters<typeof build>[0], weeks: number | undefined = 12) => liftsByExercise(build(rows), { weeks, now: NOW });
const bank = (rows: Parameters<typeof build>[0], weeks?: number) => lift(rows, weeks).get('bank')![0];

describe('Entwicklung je Übung', () => {
  it('eine Rep mehr zählt als gesteigert, auch bei vielen Reps', () => {
    const l = bank([
      { ago: 14, sets: [[20, 13]] },
      { ago: 7, sets: [[20, 14]] },
    ]);
    expect(l.state).toBe('up');
    expect(l.peak!.top).toMatchObject({ weightKg: 20, reps: 14 });
    expect(l.pts.map((p) => p.pr)).toEqual([false, true]);
  });

  it('ein schlechter Tag ist keine Schwäche, zwei hintereinander schon', () => {
    const good = [
      { ago: 21, sets: [[50, 8]] as S[] },
      { ago: 14, sets: [[55, 8]] as S[] },
    ];
    expect(bank([...good, { ago: 7, sets: [[50, 7]] }]).state).toBe('up');
    expect(bank([...good, { ago: 7, sets: [[50, 7]] }, { ago: 2, sets: [[50, 7]] }]).state).toBe('down');
    // Tagesform: knapp darunter gilt nicht als schwächer
    expect(bank([...good, { ago: 7, sets: [[55, 8]] }, { ago: 2, sets: [[55, 8]] }]).state).toBe('up');
  });

  it('hängt ab 3 Trainings ohne Steigerung – aber nur, was noch trainiert wird', () => {
    const rows = [40, 33, 26, 19, 12].map((ago, i) => ({ ago, sets: [[i ? 22.5 : 20, 10]] as S[] }));
    expect(bank(rows)).toMatchObject({ state: 'stall', since: 3 });
    expect(bank(rows.map((r) => ({ ...r, ago: r.ago + 30 }))).state).toBe('up');
  });

  it('Wiedereinstieg: alter Bestwert von vor Monaten lässt nichts „hängen“', () => {
    const l = bank(
      [
        { ago: 300, sets: [[100, 8]] },
        { ago: 21, sets: [[70, 8]] },
        { ago: 14, sets: [[75, 8]] },
        { ago: 7, sets: [[80, 8]] },
      ],
      12,
    );
    expect(l.state).toBe('up');
    expect(l.pts.some((p) => p.pr)).toBe(false);
  });

  it('Deload-Trainings zählen nicht als Rückschritt, stehen aber in der Liste', () => {
    const l = bank([
      { ago: 21, sets: [[50, 8]] },
      { ago: 14, sets: [[55, 8]] },
      { ago: 9, sets: [[35, 8]], deload: true },
      { ago: 5, sets: [[35, 8]], deload: true },
    ]);
    expect(l.state).toBe('up');
    expect(l.all).toHaveLength(4);
    expect(l.pts).toHaveLength(2);
  });

  it('jedes Gerät für sich, per Machine Matching verbundene zusammen', () => {
    const rows = [
      { ago: 20, at: 'evo', sets: [[60, 8]] as S[] },
      { ago: 15, at: 'iron', sets: [[40, 8]] as S[] },
      { ago: 10, at: 'evo', sets: [[62.5, 8]] as S[] },
    ];
    const apart = lift(rows).get('bank')!;
    expect(apart.map((l) => l.key)).toEqual(['evo', 'iron']);
    expect(apart[0].state).toBe('up');
    expect(apart[1].state).toBe('single');
    const joined = lift(rows.map((r) => ({ ...r, key: 'model:x' }))).get('bank')!;
    expect(joined).toHaveLength(1);
    expect(joined[0].pts).toHaveLength(3);
  });

  it('fremde Geräte unterwegs nur anzeigen, nicht vergleichen', () => {
    const by = lift([
      { ago: 10, at: 'x', travel: true, sets: [[60, 8]] },
      { ago: 5, at: 'x', travel: true, sets: [[90, 8]] },
    ]);
    expect(by.get('bank')![0]).toMatchObject({ comparable: false, state: 'single' });
    expect(comparableLifts(by, exercises)).toEqual([]);
  });

  it('Zeitraum begrenzt den Vergleich, PR gilt für den ganzen Verlauf; Cardio nicht im Überblick', () => {
    const rows = [
      { ago: 100, sets: [[50, 8]] as S[] },
      { ago: 20, sets: [[60, 8]] as S[] },
      { ago: 3, sets: [[60, 8]] as S[] },
    ];
    expect(bank(rows, 4).state).toBe('flat');
    expect(bank(rows, 4).pts[0].pr).toBe(true);
    expect(liftsByExercise(build(rows), { now: NOW }).get('bank')![0].state).toBe('up');
  });

  it('Körpergewicht: Reps zählen; mit Zusatzgewicht nur vergleichbare Trainings', () => {
    const l = lift([
      { ago: 14, ex: 'pull', at: 'free:pull', sets: [[undefined, 6]] },
      { ago: 7, ex: 'pull', at: 'free:pull', sets: [[undefined, 8]] },
    ]).get('pull')![0];
    expect(l.peak!.v).toBe(8);
    expect(l.state).toBe('up');
  });
});

describe('Links und rechts', () => {
  const rows = (pairs: [number, number][]) => pairs.map(([l, r], i) => ({ ago: 30 - i * 7, sets: [[20, l, 'links'] as S, [20, r, 'rechts'] as S] }));
  it('nur wenn dieselbe Seite mehrmals deutlich schwächer war', () => {
    expect(
      sideGap(
        bank(
          rows([
            [8, 11],
            [8, 11],
            [9, 12],
          ]),
        ),
      ),
    ).toMatchObject({ weak: 'links', links: { reps: 9 }, rechts: { reps: 12 } });
    // mal die eine, mal die andere
    expect(
      sideGap(
        bank(
          rows([
            [8, 11],
            [11, 8],
          ]),
        ),
      ),
    ).toBeUndefined();
    // eine Rep Unterschied ist nichts
    expect(
      sideGap(
        bank(
          rows([
            [10, 11],
            [10, 11],
          ]),
        ),
      ),
    ).toBeUndefined();
  });
});
