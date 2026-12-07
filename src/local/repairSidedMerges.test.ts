import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { all, db, save } from './db';
import { mergeExercises, mergeSidedInto, repairSidedMerges } from './dedupe';

/** Links/Rechts-Varianten mit Geräten und je drei Sätzen anlegen */
async function seed() {
  const l = await save('exercises', { name: 'Kabel-Seitheben (links)', type: 'weight_reps', muscleGroup: 'Schultern', split: 'push' });
  const r = await save('exercises', { name: 'Kabel-Seitheben (rechts)', type: 'weight_reps', muscleGroup: 'Schultern', split: 'push' });
  const ml = await save('gymMachines', { gymId: 'g', exerciseId: l.id, label: 'Kabel-Seitheben (links)', weightStepKg: 1 });
  const mr = await save('gymMachines', { gymId: 'g', exerciseId: r.id, label: 'Kabel-Seitheben (rechts)', weightStepKg: 1 });
  const ses = await save('sessions', { gymId: 'g', startedAt: 1, finishedAt: 2 });
  for (let i = 0; i < 3; i++) {
    await save('sets', { sessionId: ses.id, exerciseId: l.id, machineId: ml.id, setIndex: i, weightKg: 7, reps: 10, isWarmup: false, createdAt: 1 + i });
    await save('sets', { sessionId: ses.id, exerciseId: r.id, machineId: mr.id, setIndex: i, weightKg: 6, reps: 10, isWarmup: false, createdAt: 1.5 + i });
  }
  return { l, r };
}

async function expectSided() {
  const ex = await all('exercises');
  expect(ex.map((e) => [e.name, e.unilateral])).toEqual([['Kabel-Seitheben (einseitig)', true]]);
  const sets = await all('sets');
  expect(sets.filter((s) => s.side === 'links').every((s) => s.weightKg === 7)).toBe(true);
  expect(sets.filter((s) => s.side === 'rechts').map((s) => s.weightKg)).toEqual([6, 6, 6]);
  expect((await all('gymMachines')).map((m) => m.label)).toEqual(['Kabel-Seitheben']);
}

describe('Aufräumen: Seiten-Varianten → eine einseitige Übung', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
  });

  it('„eigene Übung“ behält Links und Rechts', async () => {
    const { l, r } = await seed();
    await mergeSidedInto([l.id, r.id], l.id, 'Kabel-Seitheben (einseitig)');
    await expectSided();
  });

  it('repariert früher ohne Seiten zusammengeführte Übungen (Geräte schon zusammengelegt)', async () => {
    const { l, r } = await seed();
    await mergeExercises([l.id, r.id], l.id, 'Kabel-Seitheben (einseitig)'); // alter Fehler
    expect(await repairSidedMerges()).toBe(1);
    expect(await repairSidedMerges()).toBe(0);
    await expectSided();
  });

  it('nimmt die Seite vom Gerät, solange es Geräte für beide Seiten gibt', async () => {
    const e = await save('exercises', { name: 'Kabel-Seitheben (einseitig)', type: 'weight_reps', muscleGroup: 'Schultern', split: 'push' });
    const ml = await save('gymMachines', { gymId: 'g', exerciseId: e.id, label: 'Kabel-Seitheben (links)', weightStepKg: 1 });
    const mr = await save('gymMachines', { gymId: 'g', exerciseId: e.id, label: 'Kabel-Seitheben (rechts)', weightStepKg: 1 });
    for (let i = 0; i < 3; i++) {
      await save('sets', { sessionId: 's', exerciseId: e.id, machineId: ml.id, setIndex: i, weightKg: 7, reps: 10, isWarmup: false, createdAt: 1 + i });
      await save('sets', { sessionId: 's', exerciseId: e.id, machineId: mr.id, setIndex: i, weightKg: 6, reps: 10, isWarmup: false, createdAt: 1.5 + i });
    }
    expect(await repairSidedMerges()).toBe(1);
    await expectSided();
  });
});
