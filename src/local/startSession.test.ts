import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { all, db, save } from './db';
import { targetFor } from './queries';
import { dropEmptyLate, isLate, lateStart, startSession } from './startSession';

const noon = new Date(2026, 11, 25, 12).getTime();

describe('Training nachtragen', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
  });

  it('nur vergangene Tage und heute, nie die Zukunft', () => {
    expect(new Date(lateStart('2026-12-24', noon)!).getDate()).toBe(24);
    expect(lateStart('2026-12-25', noon)).toBe(noon);
    expect(lateStart('2026-12-26', noon)).toBeUndefined();
    expect(lateStart('', noon)).toBeUndefined();
  });

  it('gilt als beendet mit unbekannter Dauer; ohne Set verschwindet es wieder, mit Set bleibt es', async () => {
    const at = lateStart('2026-12-20', noon)!;
    await startSession('g', '', at);
    expect((await all('sessions')).map(isLate)).toEqual([true]);
    await dropEmptyLate();
    expect(await all('sessions')).toHaveLength(0);
    const id = await startSession('g', '', at);
    await save('sets', { sessionId: id, exerciseId: 'x', setIndex: 0, weightKg: 50, reps: 8, isWarmup: false, createdAt: at + 1 });
    await dropEmptyLate();
    expect(await all('sessions')).toHaveLength(1);
  });

  it('leere Trainings von anderen Geräten bleiben stehen (Sets kommen beim Synchronisieren später)', async () => {
    await save('sessions', { gymId: 'g', startedAt: 5, finishedAt: 5 });
    await dropEmptyLate();
    expect(await all('sessions')).toHaveLength(1);
  });

  it('Ziel vergleicht nur mit Trainings davor, nicht mit späteren', async () => {
    const DAY = 86400000;
    const exercise = await save('exercises', { name: 'Brustpresse', type: 'weight_reps', muscleGroup: 'Brust', split: 'push' });
    const machine = await save('gymMachines', { gymId: 'g', exerciseId: exercise.id, label: 'Brustpresse', weightStepKg: 2.5 });
    for (const [day, weightKg] of [
      [10, 50],
      [14, 60],
    ]) {
      const s = await save('sessions', { gymId: 'g', startedAt: day * DAY, finishedAt: day * DAY + 1 });
      for (let i = 0; i < 3; i++)
        await save('sets', { sessionId: s.id, exerciseId: exercise.id, machineId: machine.id, setIndex: i, weightKg, reps: 12, isWarmup: false, createdAt: day * DAY + i });
    }
    const prescription = { sets: 3, repMin: 8, repMax: 12 };
    const t = await targetFor({ exercise, machine, prescription, before: 12 * DAY });
    expect([t.target.reason, t.target.sets[0].weightKg]).toEqual(['increase', 52.5]);
    expect((await targetFor({ exercise, machine, prescription, now: 16 * DAY })).target.sets[0].weightKg).toBeGreaterThan(60);
  });
});
