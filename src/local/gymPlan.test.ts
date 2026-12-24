import { beforeEach, describe, expect, it } from 'vitest';
import { all, db, getMeta, resetDb, save, setMeta } from './db';
import { addToDay, assignSession, dayInGym, keepGymList, planGym, removeFromDay, setPlanGym, splitCollectedDays, swapInDay } from './gymPlan';
import { mergeGymInto } from './mergeGym';
import { exportPlan, suggestNextDay } from './plans';

const EX = [
  'bench-press',
  'db-incline-press',
  'chest-press',
  'db-shoulder-press',
  'butterfly',
  'triceps-pushdown',
  'overhead-triceps',
  'shoulder-press',
  'cable-fly',
  'triceps-press',
];
const list = async (day: string, gym: string) => (await dayInGym(day, gym)).map((r) => r.exerciseId);

async function gym(id: string) {
  await save('gyms', { id, name: id });
  await save('userGyms', { gymId: id });
}
async function train(gymId: string, at: number, ex: string[]) {
  const s = await save('sessions', { gymId, planDayId: 'push', startedAt: at, finishedAt: at + 1 });
  for (const exerciseId of ex) await save('sets', { sessionId: s.id, exerciseId, setIndex: 1, weightKg: 20, reps: 8, isWarmup: false, createdAt: at });
}

describe('Plan je Gym (lokale Daten)', () => {
  beforeEach(async () => {
    await resetDb();
    await save('plans', { id: 'p', name: 'PPL', order: 0 });
    await save('planDays', { id: 'push', planId: 'p', name: 'Push', order: 0 });
  });
  const fill = async (n: number) => {
    for (const [i, exerciseId] of EX.slice(0, n).entries())
      await save('planDayExercises', { id: `r${i}`, planDayId: 'push', exerciseId, order: i, sets: 3, repMin: 8, repMax: 12 });
  };

  it('gesammelter Tag: jedes Gym behält seine Übungen, nichts wird gelöscht, passiert nur einmal', async () => {
    await gym('evo');
    await gym('iron');
    await fill(10);
    await train('evo', 1000, EX.slice(0, 5));
    await train('iron', 2000, [EX[0], EX[7], EX[8]]);
    await splitCollectedDays();
    expect(await list('push', 'evo')).toEqual(EX.slice(0, 5));
    expect(await list('push', 'iron')).toEqual([EX[0], EX[7], EX[8]]);
    expect(await all('planDayExercises')).toHaveLength(10);
    expect(await getMeta('gymLists')).toBe(true);
    // geteilt wird, was man sieht
    expect((await exportPlan('p', 'iron')).days[0].x.map((x) => x.e)).toEqual([EX[0], EX[7], EX[8]]);
  });

  it('mit nur einem Gym bleibt alles, wie es war', async () => {
    await gym('evo');
    await fill(10);
    await train('evo', 1000, EX.slice(0, 5));
    await splitCollectedDays();
    expect(await list('push', 'evo')).toHaveLength(10);
    await removeFromDay('r0', 'evo');
    expect(await all('planDayExercises')).toHaveLength(9);
    const id = await addToDay('push', 'evo', 'dips');
    expect((await all('planDayExercises')).find((r) => r.id === id)!.gyms).toBeUndefined();
  });

  it('hinzufügen, entfernen und tauschen gelten nur in diesem Gym', async () => {
    await gym('evo');
    await gym('iron');
    await fill(3);
    await addToDay('push', 'evo', 'dips');
    expect(await list('push', 'evo')).toEqual([...EX.slice(0, 3), 'dips']);
    expect(await list('push', 'iron')).toEqual(EX.slice(0, 3));
    await removeFromDay('r0', 'iron');
    expect(await list('push', 'evo')).toContain(EX[0]);
    expect(await list('push', 'iron')).not.toContain(EX[0]);
    await swapInDay('r1', 'iron', 'machine-x');
    expect(await list('push', 'evo')).toContain(EX[1]);
    expect(await list('push', 'iron')).toEqual(['machine-x', EX[2]]);
    // wieder dazunehmen: derselbe Eintrag, keine Kopie
    expect(await addToDay('push', 'iron', EX[0])).toBe('r0');
    expect((await all('planDayExercises')).filter((r) => r.exerciseId === EX[0])).toHaveLength(1);
    // ersetzte Übung wieder dazu: Ersatz und Original stehen beide da
    await addToDay('push', 'iron', EX[1]);
    expect((await list('push', 'iron')).sort()).toEqual([EX[0], EX[1], EX[2], 'machine-x'].sort());
    expect(await list('push', 'evo')).not.toContain('machine-x');
    // nirgends mehr → ganz weg
    await removeFromDay('r2', 'iron');
    await removeFromDay('r2', 'evo');
    expect((await all('planDayExercises')).some((r) => r.id === 'r2')).toBe(false);
  });

  it('neues Gym folgt dem letzten Gym, bis dort trainiert oder etwas geändert wird', async () => {
    await gym('evo');
    await gym('iron');
    await gym('neu');
    await fill(10);
    await train('evo', 1000, EX.slice(0, 5));
    await train('iron', 2000, [EX[0], EX[7], EX[8]]);
    await splitCollectedDays();
    expect(await list('push', 'neu')).toEqual([EX[0], EX[7], EX[8]]);
    await train('evo', 3000, EX.slice(0, 5));
    expect(await list('push', 'neu')).toEqual(EX.slice(0, 5));
    await keepGymList('push', 'neu');
    await train('iron', 4000, [EX[0], EX[7], EX[8]]);
    expect(await list('push', 'neu')).toEqual(EX.slice(0, 5));
    await removeFromDay('r0', 'neu');
    expect(await list('push', 'neu')).toEqual(EX.slice(1, 5));
    expect(await list('push', 'evo')).toEqual(EX.slice(0, 5));
  });

  it('Gym zusammenführen nimmt die Auswahl mit', async () => {
    await gym('alt');
    await gym('evo');
    await fill(2);
    await addToDay('push', 'alt', 'dips');
    await mergeGymInto('alt', 'evo');
    expect(await list('push', 'evo')).toContain('dips');
  });

  it('gezeigtes Gym: zuletzt besucht, eigene Wahl gilt bis zum nächsten Training', async () => {
    await gym('evo');
    await gym('iron');
    await train('evo', 1000, [EX[0]]);
    expect(await planGym()).toBe('evo');
    await setPlanGym('iron');
    expect(await planGym()).toBe('iron');
    await setMeta('planGym', { id: 'iron', at: 1500 });
    await train('evo', 2000, [EX[0]]);
    expect(await planGym()).toBe('evo');
  });

  const it3 = (ids: string[]) => ids.map((exerciseId) => ({ exerciseId, sets: 2, repMin: 8, repMax: 10 }));
  const freeTraining = (gymId: string, ids: string[]) =>
    save('sessions', { gymId, startedAt: 9000, finishedAt: 9001, order: ids.map((e) => `ex:${e}:abc`), machineFor: Object.fromEntries(ids.map((e) => [`ex:${e}:abc`, `m-${e}`])) });

  it('freies Training im neuen Gym wird zu dessen Liste, andere Gyms bleiben', async () => {
    await gym('evo');
    await gym('neu');
    await save('planDays', { id: 'pull', planId: 'p', name: 'Pull', order: 1 });
    await fill(4);
    await train('evo', 1000, EX.slice(0, 4));
    const done = ['dips', EX[2], 'cable-fly', EX[0]];
    const s = await freeTraining('neu', done);
    await assignSession(s.id, 'push', it3(done));
    expect((await list('push', 'neu')).sort()).toEqual([...done].sort());
    expect(await list('push', 'evo')).toEqual(EX.slice(0, 4));
    // zählt als Push: als Nächstes kommt Pull
    await save('sets', { sessionId: s.id, exerciseId: 'dips', setIndex: 1, weightKg: 0, reps: 8, isWarmup: false, createdAt: 9000 });
    expect(await suggestNextDay()).toBe('pull');
    // Geräte und Reihenfolge hängen jetzt an den Plan-Übungen
    const after = (await db.sessions.get(s.id))!;
    expect(after.order!.some((k) => k.startsWith('ex:'))).toBe(false);
    expect(after.machineFor!.r0).toBe(`m-${EX[0]}`);
  });

  it('kurzes freies Training oder bekanntes Gym: Plan bleibt, Training zählt', async () => {
    await gym('evo');
    await gym('neu');
    await fill(4);
    const short = await freeTraining('neu', ['dips']);
    await assignSession(short.id, 'push', it3(['dips']));
    expect(await list('push', 'neu')).toEqual(EX.slice(0, 4));
    await train('evo', 1000, EX.slice(0, 4));
    const again = await freeTraining('evo', ['dips', 'cable-fly', 'pec-deck']);
    await assignSession(again.id, 'push', it3(['dips', 'cable-fly', 'pec-deck']));
    expect(await list('push', 'evo')).toEqual(EX.slice(0, 4));
    expect((await db.sessions.get(again.id))!.planDayId).toBe('push');
  });
});
