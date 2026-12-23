import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { all, db, save } from './db';
import { mergeSidedPairs } from './dedupe';
import { targetFor } from './queries';

describe('Links/Rechts → eine einseitige Übung', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
  });

  it('Sätze bekommen die Seite, Geräte und Plan werden eins, Ziel je Seite', async () => {
    const l = await save('exercises', { name: 'Beinstrecker (links)', type: 'weight_reps', muscleGroup: 'Quadrizeps', split: 'legs' });
    const r = await save('exercises', { name: 'Beinstrecker (rechts)', type: 'weight_reps', muscleGroup: 'Quadrizeps', split: 'legs' });
    const ml = await save('gymMachines', { gymId: 'g', exerciseId: l.id, label: 'Beinstrecker (links)', weightStepKg: 2.5 });
    const mr = await save('gymMachines', { gymId: 'g', exerciseId: r.id, label: 'Beinstrecker (rechts)', weightStepKg: 2.5 });
    const ses = await save('sessions', { gymId: 'g', startedAt: 1, finishedAt: 2 });
    for (let i = 0; i < 3; i++) {
      await save('sets', { sessionId: ses.id, exerciseId: l.id, machineId: ml.id, setIndex: i, weightKg: 40, reps: 12, isWarmup: false, createdAt: 1 + i });
      await save('sets', { sessionId: ses.id, exerciseId: r.id, machineId: mr.id, setIndex: i, weightKg: 30, reps: 8, isWarmup: false, createdAt: 1 + i });
    }
    await save('planDayExercises', { planDayId: 'd', exerciseId: l.id, order: 0, sets: 3, repMin: 8, repMax: 12 });
    await save('planDayExercises', { planDayId: 'd', exerciseId: r.id, order: 1, sets: 3, repMin: 8, repMax: 12 });

    expect(await mergeSidedPairs()).toBe(1);
    expect(await mergeSidedPairs()).toBe(0);

    const ex = await all('exercises');
    expect(ex.map((e) => [e.name, e.unilateral])).toEqual([['Beinstrecker', true]]);
    const sets = await all('sets');
    expect(sets.filter((s) => s.side === 'links').every((s) => s.weightKg === 40)).toBe(true);
    expect(sets.filter((s) => s.side === 'rechts').length).toBe(3);
    const machines = await all('gymMachines');
    expect(machines.map((m) => m.label)).toEqual(['Beinstrecker']);
    expect(sets.every((s) => s.machineId === machines[0].id && s.exerciseId === ex[0].id)).toBe(true);
    expect((await all('planDayExercises')).length).toBe(1);

    const p = { sets: 3, repMin: 8, repMax: 12 };
    const left = await targetFor({ exercise: ex[0], machine: machines[0], prescription: p, side: 'links', now: 0 });
    const right = await targetFor({ exercise: ex[0], machine: machines[0], prescription: p, side: 'rechts', now: 0 });
    expect(left.target.sets[0].weightKg).toBeGreaterThan(40);
    expect(right.target.sets[0].weightKg).toBe(30);
  });
});
