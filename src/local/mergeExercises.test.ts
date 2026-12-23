import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { all, db, save } from './db';
import { mergeExercises } from './dedupe';

describe('Übungen zusammenführen', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
  });

  it('Sätze, Plan und Trainings-Zuordnung ziehen um; doppelte Plan-Einträge werden eins', async () => {
    const l = await save('exercises', { name: 'Beinstrecker (links)', type: 'weight_reps', muscleGroup: 'Quadrizeps', split: 'legs' });
    const r = await save('exercises', { name: 'Beinstrecker (rechts)', type: 'weight_reps', muscleGroup: 'Quadrizeps', split: 'legs' });
    const ses = await save('sessions', { gymId: 'g', startedAt: 1, exerciseFor: { x: l.id } });
    for (const id of [l.id, r.id]) await save('sets', { sessionId: ses.id, exerciseId: id, setIndex: 0, weightKg: 20, reps: 10, isWarmup: false, createdAt: 1 });
    await save('planDayExercises', { planDayId: 'd', exerciseId: l.id, order: 0, sets: 3, repMin: 8, repMax: 12 });
    await save('planDayExercises', { planDayId: 'd', exerciseId: r.id, order: 1, sets: 3, repMin: 8, repMax: 12 });

    await mergeExercises([l.id, r.id], 'leg-extension');

    expect((await all('sets')).every((s) => s.exerciseId === 'leg-extension')).toBe(true);
    expect((await all('planDayExercises')).map((p) => p.exerciseId)).toEqual(['leg-extension']);
    expect((await all('sessions'))[0].exerciseFor).toEqual({ x: 'leg-extension' });
    expect((await all('exercises')).length).toBe(0);
  });

  it('eigene Übung behalten und umbenennen', async () => {
    const l = await save('exercises', { name: 'Trizeps einarmig (links)', type: 'weight_reps', muscleGroup: 'Trizeps', split: 'push' });
    const r = await save('exercises', { name: 'Trizeps einarmig (rechts)', type: 'weight_reps', muscleGroup: 'Trizeps', split: 'push' });
    await mergeExercises([l.id, r.id], l.id, 'Trizeps einarmig');
    expect((await all('exercises')).map((e) => e.name)).toEqual(['Trizeps einarmig']);
  });
});
