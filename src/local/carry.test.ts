import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, save } from './db';
import { exerciseNoteId, saveNote, saveStep } from './notes';
import { linkMachines, matchInGym, matchOptions, targetFor } from './queries';

const DAY = 86400000;
const prescription = { sets: 3, repMin: 8, repMax: 12 };

/** Gym 1 (50 kg × 8), davor und danach Gym 2 mit anderer Brustpresse (40 → 47,5 kg) */
async function twoGyms(extra: Record<string, unknown> = {}) {
  const ex = await save('exercises', { name: 'Brustpresse', type: 'weight_reps', muscleGroup: 'Brust', split: 'push', ...extra });
  const g1 = await save('gyms', { name: 'Gym 1' });
  const g2 = await save('gyms', { name: 'Gym 2' });
  const a = await save('gymMachines', { gymId: g1.id, exerciseId: ex.id, label: 'Brustpresse', weightStepKg: 2.5 });
  const b = await save('gymMachines', { gymId: g2.id, exerciseId: ex.id, label: 'Brustpresse', weightStepKg: 2.5 });
  const train = async (m: typeof a, day: number, kg: number, reps: number) => {
    const s = await save('sessions', { gymId: m.gymId, startedAt: day * DAY, finishedAt: day * DAY + 1 });
    for (let i = 0; i < 3; i++)
      await save('sets', { sessionId: s.id, exerciseId: ex.id, machineId: m.id, setIndex: i, weightKg: kg, reps, isWarmup: false, createdAt: day * DAY + i });
  };
  await train(b, 1, 40, 10);
  await train(b, 4, 40, 10);
  await train(a, 6, 50, 8);
  await train(a, 10, 50, 8);
  await train(b, 14, 42.5, 10);
  await train(b, 18, 45, 10);
  await train(b, 23, 47.5, 8);
  await train(b, 26, 47.5, 10);
  return { ex, g1, g2, a, b, train };
}

describe('Progress geht mit ins andere Gym', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
  });

  it('zurück in Gym 1: mehr Gewicht mit Grund, aber nicht die Kilo aus Gym 2', async () => {
    const { ex, a } = await twoGyms();
    const t = await targetFor({ exercise: ex, machine: a, prescription, now: 31 * DAY });
    expect(t.used?.level).toBe('machine');
    expect(t.target).toMatchObject({ reason: 'carry', message: '+2,5 kg dank Progress in Gym 2' });
    expect(t.target.sets[0]).toEqual({ weightKg: 52.5, reps: 8 });
  });

  it('danach zählt wieder, was man in Gym 1 geschafft hat', async () => {
    const { ex, a, train } = await twoGyms();
    await train(a, 30, 52.5, 8);
    const t = await targetFor({ exercise: ex, machine: a, prescription, now: 31 * DAY });
    expect(t.target.reason).toBe('repeat');
    expect(t.target.sets[0]).toEqual({ weightKg: 52.5, reps: 9 });
  });

  it('gematcht: dieselben Kilo in beiden Gyms', async () => {
    const { ex, a, b } = await twoGyms();
    await linkMachines(a.id, b.id);
    const t = await targetFor({ exercise: ex, machine: a, prescription, now: 31 * DAY });
    expect(t.used?.level).toBe('model');
    expect(t.target.sets[0].weightKg).toBe(47.5);
  });

  it('neues Gerät in einem dritten Gym: erstes Set als Test; bei Gegengewicht und Unterwegs nicht', async () => {
    const { ex } = await twoGyms();
    const g3 = await save('gyms', { name: 'Gym 3' });
    const c = await save('gymMachines', { gymId: g3.id, exerciseId: ex.id, label: 'Brustpresse', weightStepKg: 2.5 });
    const t = await targetFor({ exercise: ex, machine: c, prescription, now: 31 * DAY });
    expect(t.used).toBeNull();
    expect(t.target.sets[0]).toEqual({ weightKg: 40, reps: 12 });
    expect(t.test).toBe(true);
    // Gerät noch nicht angelegt (entsteht beim ersten Set): derselbe Vorschlag
    expect(await targetFor({ exercise: ex, prescription, now: 31 * DAY })).toMatchObject({ test: true, target: { sets: t.target.sets } });
    expect((await targetFor({ exercise: ex, prescription, travel: true, now: 31 * DAY })).target.sets[0].weightKg).toBeUndefined();
    const assisted = { ...ex, name: 'Klimmzüge (unterstützt)' };
    expect((await targetFor({ exercise: assisted, machine: c, prescription, now: 31 * DAY })).target.sets[0].weightKg).toBeUndefined();
  });

  it('Machine Matching: nur Geräte aus anderen Gyms, an denen man trainiert hat', async () => {
    const { ex, g2, a, b } = await twoGyms();
    await save('gymMachines', { gymId: 'fremd', exerciseId: ex.id, label: 'Brustpresse', weightStepKg: 2.5 });
    expect(await matchOptions(ex.id, a.gymId, a.id)).toEqual({ options: [{ id: b.id, gymId: g2.id, title: 'Gym 2' }], linked: undefined });
    await matchInGym(ex.id, a, g2.id);
    expect((await matchOptions(ex.id, a.gymId, a.id)).linked).toBe(b.id);
    await matchInGym(ex.id, a, undefined);
    expect((await matchOptions(ex.id, a.gymId, a.id)).linked).toBeUndefined();
  });

  it('lange Pause: Test mit weniger Gewicht – aber nicht, wenn man woanders trainiert hat', async () => {
    const { ex, a, train } = await twoGyms();
    // Gym 1 zuletzt an Tag 10, Gym 2 an Tag 26
    expect((await targetFor({ exercise: ex, machine: a, prescription, now: 45 * DAY })).target.reason).toBe('carry');
    const t = await targetFor({ exercise: ex, machine: a, prescription, now: 70 * DAY });
    expect(t).toMatchObject({ test: true, before: { weightKg: 50, reps: 8 }, target: { reason: 'pause', message: '6 Wochen Pause: Wie viele Reps schaffst du?' } });
    expect(t.target.sets[0].weightKg).toBe(45);
    await train(a, 68, 45, 10);
    expect((await targetFor({ exercise: ex, machine: a, prescription, now: 70 * DAY })).target.message).toBe('Zurück zu deinen 50 kg: heute 47,5 kg');
  });

  it('Gewichtsstufe: einmal 51 kg benutzt → 1-kg-Schritte an diesem Gerät', async () => {
    const { ex, a, train } = await twoGyms();
    expect((await targetFor({ exercise: ex, machine: a, prescription, now: 31 * DAY })).step(10)).toBe(2.5);
    await train(a, 30, 51, 12);
    const t = await targetFor({ exercise: ex, machine: a, prescription, now: 31 * DAY });
    expect(t.step(10)).toBe(1);
    expect(t.target.sets[0].weightKg).toBe(54);
  });

  it('selbst eingestellte Gewichtsstufe geht vor gelernten Stufen und gilt nur an diesem Gerät', async () => {
    const { ex, a, b, train } = await twoGyms();
    await train(a, 30, 51, 12);
    await saveStep([a.id], 5);
    const t = await targetFor({ exercise: ex, machine: a, prescription, now: 31 * DAY });
    expect([t.step(10), t.fixedStep, t.target.sets[0].weightKg]).toEqual([5, true, 56]);
    expect((await targetFor({ exercise: ex, machine: b, prescription, now: 31 * DAY })).fixedStep).toBe(false);
    // ändern legt keinen zweiten Eintrag an, die Notiz bleibt
    await saveNote([a.id], 'Sitz 4');
    await saveStep([a.id], 2.5);
    expect(await db.machineNotes.toArray()).toMatchObject([{ machineId: a.id, note: 'Sitz 4', stepKg: 2.5 }]);
  });

  it('Free Weights: eigene Stufe hängt an der Übung und schlägt die Kurzhantel-Automatik', async () => {
    const ex = await save('exercises', { id: 'db-curl', name: 'Curls (Kurzhantel)', type: 'weight_reps', split: 'pull', freeWeight: true } as never);
    const step = async () => (await targetFor({ exercise: ex as never, prescription })).step(8);
    expect(await step()).toBe(1);
    await saveStep([exerciseNoteId('db-curl')], 2);
    expect(await step()).toBe(2);
  });
});
