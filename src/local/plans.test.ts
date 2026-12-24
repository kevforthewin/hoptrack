import { beforeEach, describe, expect, it } from 'vitest';
import { all, db, getMeta, patch, resetDb, save, setMeta } from './db';
import { targetFor } from './queries';
import { createPlanFromTemplate, deloadState, fixSlotEntries, setActivePlan, setDeloadThisWeek, suggestNextDay } from './plans';
import { toRemote } from '../sync/mapping';

describe('Pläne aus Vorlagen', () => {
  beforeEach(async () => {
    await resetDb();
  });

  it('Upper/Lower: 4 Tage mit festen Übungen, Wochenziel 4', async () => {
    const plan = await createPlanFromTemplate('upper-lower');
    const days = (await all('planDays')).filter((d) => d.planId === plan.id).sort((a, b) => a.order - b.order);
    expect(days.map((d) => d.name)).toEqual(['Upper A', 'Lower A', 'Upper B', 'Lower B']);
    const pdes = await all('planDayExercises');
    expect(pdes.some((p) => p.slotId)).toBe(false);
    const bench = pdes.find((p) => p.exerciseId === 'chest-press')!;
    expect([bench.sets, bench.repMin, bench.repMax]).toEqual([3, 6, 10]);
    expect(toRemote(bench as unknown as Record<string, unknown>).exercise_id).toBe('chest-press');
    expect(await getMeta('weeklyGoal')).toBe(4);
    const ppl = await createPlanFromTemplate('ppl', { days: 6 });
    // Häufigkeit steht im Wochenziel, nicht im Namen
    expect(ppl.name).toBe('Push / Pull / Legs');
    expect(await getMeta('weeklyGoal')).toBe(6);
  });

  it('Vorlage mit Gym: Übung passend zu den Geräten dort, fest gespeichert', async () => {
    const gymA = await save('gyms', { name: 'A' });
    await save('gymMachines', { gymId: gymA.id, exerciseId: 'cable-fly', label: 'Kabel', weightStepKg: 2.5 });
    for (let i = 0; i < 12; i++) await save('gymMachines', { gymId: gymA.id, exerciseId: `x${i}`, label: 'x', weightStepKg: 2.5 });
    await createPlanFromTemplate('upper-lower', {}, { gymId: gymA.id });
    const pdes = await all('planDayExercises');
    expect(pdes.some((p) => p.exerciseId === 'cable-fly')).toBe(true);
    expect(pdes.some((p) => p.exerciseId === 'butterfly')).toBe(false);
  });

  it('Pause folgt dem aktiven Plan, eine selbst gewählte bleibt', async () => {
    const short = await createPlanFromTemplate('full-body', { minutes: 45 });
    const strong = await createPlanFromTemplate('upper-lower', { goal: 'strength' });
    await setActivePlan(short.id);
    expect(await getMeta('restSec')).toBe(70);
    await setActivePlan(strong.id);
    expect(await getMeta('restSec')).toBe(120);
    await setMeta('restSec', 180);
    await setActivePlan(short.id);
    expect(await getMeta('restSec')).toBe(180);
  });

  it('alte Bewegungsplätze werden zu festen Übungen, mit Ersatz pro Gym; Doppel am Tag verschwindet', async () => {
    const day = await save('planDays', { planId: 'p', name: 'Push', order: 0 });
    const fixed = await save('planDayExercises', { planDayId: day.id, exerciseId: 'butterfly', order: 0, sets: 3, repMin: 10, repMax: 15 });
    const slotFly = await save('planDayExercises', { planDayId: day.id, exerciseId: 'butterfly', slotId: 'chest-iso', order: 1, sets: 3, repMin: 10, repMax: 15 });
    const slotPress = await save('planDayExercises', { planDayId: day.id, exerciseId: 'chest-press', slotId: 'horizontal-push', order: 2, sets: 3, repMin: 6, repMax: 10 });
    const train = async (gymId: string, at: number, exerciseFor: Record<string, string>) => {
      const s = await save('sessions', { gymId, planDayId: day.id, startedAt: at, exerciseFor });
      await save('sets', { sessionId: s.id, exerciseId: Object.values(exerciseFor)[0], setIndex: 1, isWarmup: false, createdAt: at, weightKg: 40, reps: 8 });
    };
    await train('A', 1, { [slotFly.id]: 'butterfly', [slotPress.id]: 'chest-press' });
    await train('A', 2, { [slotPress.id]: 'chest-press' });
    await train('B', 3, { [slotPress.id]: 'db-bench-press' });
    expect(await fixSlotEntries()).toBe(2);
    const pdes = (await all('planDayExercises')).sort((a, b) => a.order - b.order);
    expect(pdes.map((p) => p.exerciseId)).toEqual(['butterfly', 'chest-press']);
    expect(pdes[0].id).toBe(fixed.id);
    expect(pdes[1]).toMatchObject({ insteadIn: { B: 'db-bench-press' } });
    expect(pdes.some((p) => p.slotId)).toBe(false);
    expect(await fixSlotEntries()).toBe(0);
  });

  it('nächster Tag folgt dem zuletzt trainierten Tag desselben Plans', async () => {
    await createPlanFromTemplate('upper-lower');
    const days = (await all('planDays')).sort((a, b) => a.order - b.order);
    expect(await suggestNextDay()).toBe(days[0].id);
    const train = async (dayId: string, at: number) => {
      const s = await save('sessions', { gymId: 'g', planDayId: dayId, startedAt: at });
      await save('sets', { sessionId: s.id, exerciseId: 'chest-press', setIndex: 1, isWarmup: false, createdAt: at, weightKg: 40, reps: 8 });
    };
    await train(days[1].id, 5);
    expect(await suggestNextDay()).toBe(days[2].id);
    // nur gestartet, kein Satz → zählt nicht
    await save('sessions', { gymId: 'g', planDayId: days[2].id, startedAt: 7 });
    expect(await suggestNextDay()).toBe(days[2].id);
    await train(days[3].id, 9);
    expect(await suggestNextDay()).toBe(days[0].id);
    expect(await db.planDays.count()).toBe(4);
  });

  it('nächster Tag gehört zum aktiven Plan – nach Planwechsel der erste Tag des neuen Plans', async () => {
    const ul = await createPlanFromTemplate('upper-lower');
    const ulDays = (await all('planDays')).filter((d) => d.planId === ul.id).sort((a, b) => a.order - b.order);
    const s = await save('sessions', { gymId: 'g', planDayId: ulDays[0].id, startedAt: 5 });
    await save('sets', { sessionId: s.id, exerciseId: 'chest-press', setIndex: 1, isWarmup: false, createdAt: 5, weightKg: 40, reps: 8 });
    expect(await suggestNextDay()).toBe(ulDays[1].id);
    const ppl = await createPlanFromTemplate('ppl');
    await setMeta('activePlanId', ppl.id);
    const pplDays = (await all('planDays')).filter((d) => d.planId === ppl.id).sort((a, b) => a.order - b.order);
    expect(await suggestNextDay()).toBe(pplDays[0].id);
  });

  it('Deload: Intervall ab erstem Training, manuell übersteuerbar, zählt nicht für Progression', async () => {
    const plan = await createPlanFromTemplate('ppl');
    const days = (await all('planDays')).sort((a, b) => a.order - b.order);
    const W = 7 * 86400000;
    const now = Date.now();
    await save('sessions', { gymId: 'g', planDayId: days[0].id, startedAt: now - 3 * W });
    expect((await deloadState(now)).active).toBe(false);
    await patch('plans', plan.id, { deloadEvery: 4 });
    expect((await deloadState(now)).active).toBe(true); // 4. Woche
    await setDeloadThisWeek(false, now);
    expect((await deloadState(now)).active).toBe(false);
    expect((await deloadState(now)).manual).toBe(true);
    await setDeloadThisWeek(null, now);
    expect((await deloadState(now)).active).toBe(true);

    // Deload-Training wird bei der Zielberechnung übersprungen
    const ex = (await db.exercises.get('db-curl'))!;
    const s1 = await save('sessions', { gymId: 'g', startedAt: 1 });
    for (const i of [1, 2, 3]) await save('sets', { sessionId: s1.id, exerciseId: 'db-curl', setIndex: i, isWarmup: false, createdAt: i, weightKg: 14, reps: 12 });
    const s2 = await save('sessions', { gymId: 'g', startedAt: 2, deload: true });
    for (const i of [1, 2]) await save('sets', { sessionId: s2.id, exerciseId: 'db-curl', setIndex: i, isWarmup: false, createdAt: 10 + i, weightKg: 12, reps: 10 });
    const t = await targetFor({ exercise: ex, prescription: { sets: 3, repMin: 8, repMax: 12 }, now: 0 });
    expect(t.used?.sessions).toHaveLength(1);
    expect(t.target.reason).toBe('increase');
  });
});
