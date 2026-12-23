import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, save } from './db';
import { allHistMachines, linkMachines, targetFor, unlinkMachine } from './queries';

describe('„Gleiches Gerät“ ohne Hersteller', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
  });

  it('verknüpfte Geräte teilen den Verlauf (Ebene „gleiches Gerät“), Lösen trennt wieder', async () => {
    const ex = await save('exercises', { name: 'Latzug', type: 'weight_reps', muscleGroup: 'Rücken', split: 'pull' });
    const a = await save('gymMachines', { gymId: 'A', exerciseId: ex.id, label: 'Latzug', weightStepKg: 5 });
    const b = await save('gymMachines', { gymId: 'B', exerciseId: ex.id, label: 'Latzug', weightStepKg: 5 });
    const s = await save('sessions', { gymId: 'A', startedAt: 1, finishedAt: 2 });
    for (let i = 0; i < 3; i++) await save('sets', { sessionId: s.id, exerciseId: ex.id, machineId: a.id, setIndex: i, weightKg: 60, reps: 10, isWarmup: false, createdAt: 1 });
    const prescription = { sets: 3, repMin: 8, repMax: 12 };

    expect((await targetFor({ exercise: ex, machine: b, prescription, now: 0 })).used).toBeNull();
    await linkMachines(b.id, a.id);
    const hm = await allHistMachines();
    expect(hm.find((m) => m.id === a.id)?.deviceKey).toBe(hm.find((m) => m.id === b.id)?.deviceKey);
    const t = await targetFor({ exercise: ex, machine: b, prescription, now: 0 });
    expect(t.used?.level).toBe('model');
    expect(t.target.sets[0].weightKg).toBeGreaterThanOrEqual(60);

    await unlinkMachine(b.id);
    expect((await targetFor({ exercise: ex, machine: b, prescription, now: 0 })).used).toBeNull();
  });
});
