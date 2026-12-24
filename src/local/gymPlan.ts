/** Plan je Gym (Daten aus der lokalen DB, Logik in domain/gymPlan) */
import { useLiveQuery } from 'dexie-react-hooks';
import { hideIn, insertDone, isSplit, knows, MIN_LIST, reorder, rowsInGym, showIn, sourceGym, splitDay, type InGym } from '../domain/gymPlan';
import { defaultReps } from '../domain/slots';
import { isTravel } from '../domain/travel';
import type { PlanDayExercise } from '../model/types';
import { all, alive, db, getMeta, patch, remove, save, setMeta } from './db';
import { dayContext } from './dayPlan';
import { myGyms } from './queries';

export type GymPde = InGym<PlanDayExercise>;

const dayRows = async (dayId: string) => (await db.planDayExercises.where('planDayId').equals(dayId).toArray()).filter(alive).sort((a, b) => a.order - b.order);

/** eigene Gyms und Unterwegs-Trainings: zuletzt besuchtes Gym zuerst */
async function visitedGyms(): Promise<string[]> {
  const sessions = (await all('sessions')).filter((s) => !isTravel(s.gymId)).sort((a, b) => b.startedAt - a.startedAt);
  return [...new Set(sessions.map((s) => s.gymId))];
}

async function viewOf(rows: PlanDayExercise[], gymId: string): Promise<GymPde[]> {
  if (!isSplit(rows)) return rowsInGym(rows, gymId);
  const visited = await visitedGyms();
  const own = sourceGym(rows, gymId, visited) === gymId;
  return rowsInGym(rows, gymId, visited, own ? undefined : (await dayContext(gymId)).ctx);
}

/** Übungen eines Trainingstags in diesem Gym, in Reihenfolge */
export const dayInGym = async (dayId: string, gymId: string) => viewOf(await dayRows(dayId), gymId);

/** Übungen mehrerer Trainingstage in diesem Gym */
export const daysInGym = async (dayIds: string[], gymId: string) => (await Promise.all(dayIds.map((d) => dayInGym(d, gymId)))).flat();

/** Gym ohne eigene Auswahl: die gezeigte Liste festhalten, damit sie nicht mehr dem letzten Gym folgt */
export async function keepGymList(dayId: string, gymId: string) {
  if (!gymId || isTravel(gymId)) return;
  const rows = await dayRows(dayId);
  if (!isSplit(rows) || sourceGym(rows, gymId, await visitedGyms()) === gymId) return;
  for (const r of await viewOf(rows, gymId)) await patch('planDayExercises', r.id, showIn({ ...r, exerciseId: r.rowExerciseId }, gymId, r.exerciseId));
}

/** Übung in den Tag aufnehmen – nur in diesem Gym, wenn du in mehreren trainierst */
export async function addToDay(dayId: string, gymId: string, exerciseId: string, init: Partial<Pick<PlanDayExercise, 'sets' | 'repMin' | 'repMax'>> = {}): Promise<string> {
  await keepGymList(dayId, gymId);
  const rows = await dayRows(dayId);
  const view = rowsInGym(rows, gymId);
  const shown = view.find((r) => r.exerciseId === exerciseId);
  if (shown) return shown.id;
  const order = Math.max(-1, ...rows.map((r) => r.order)) + 1;
  const known = rows.find((r) => r.exerciseId === exerciseId);
  // steht hier gerade ein Ersatz an ihrer Stelle: beide behalten
  const swapped = view.find((r) => r.id === known?.id);
  if (known && swapped) {
    await patch('planDayExercises', known.id, showIn(known, gymId));
    await addToDay(dayId, gymId, swapped.exerciseId, { sets: known.sets, repMin: known.repMin, repMax: known.repMax });
    return known.id;
  }
  if (known) {
    await patch('planDayExercises', known.id, { ...showIn(known, gymId), order });
    return known.id;
  }
  const own = !!gymId && !isTravel(gymId) && (isSplit(rows) || (await myGyms()).length > 1);
  const type = (await db.exercises.get(exerciseId))?.type;
  return (await save('planDayExercises', { planDayId: dayId, exerciseId, order, ...defaultReps(exerciseId, type), ...init, ...(own ? { gyms: [gymId] } : {}) })).id;
}

/** Übung in diesem Gym aus dem Tag nehmen; kommt sie nirgends mehr dran, verschwindet sie ganz */
export async function removeFromDay(id: string, gymId: string) {
  const row = await db.planDayExercises.get(id);
  if (!alive(row)) return;
  await keepGymList(row.planDayId, gymId);
  const rows = await dayRows(row.planDayId);
  const r = rows.find((x) => x.id === id)!;
  const gyms = await myGyms();
  if (!r.gyms && gyms.length < 2) return remove('planDayExercises', id);
  const next = hideIn(r, gymId);
  // letzte Übung in diesem Gym: Eintrag behalten, sonst käme die Liste eines anderen Gyms zurück
  const marked = !isSplit(rows) || rows.some((x) => x.id !== id && (x.gyms?.includes(gymId) || x.skipGyms?.includes(gymId)));
  const nowhere = next.gyms ? !next.gyms.length : gyms.every((g) => next.skipGyms!.includes(g.id));
  if (nowhere && marked) return remove('planDayExercises', id);
  await patch('planDayExercises', id, next);
}

/** Andere Übung an derselben Stelle – nur in diesem Gym, solange die alte woanders noch drankommt */
export async function swapInDay(id: string, gymId: string, exerciseId: string) {
  const row = await db.planDayExercises.get(id);
  if (!alive(row)) return;
  await keepGymList(row.planDayId, gymId);
  const r = (await db.planDayExercises.get(id))!;
  const elsewhere = r.gyms ? r.gyms.some((g) => g !== gymId) : (await myGyms()).some((g) => g.id !== gymId && !r.skipGyms?.includes(g.id));
  if (elsewhere) return patch('planDayExercises', id, { insteadIn: showIn(r, gymId, exerciseId).insteadIn });
  await patch('planDayExercises', id, { exerciseId, insteadIn: undefined });
}

/** Bekommt das Gym mit diesem Training seine erste eigene Liste für den Tag? Nur, wenn du den Tag dort noch nie trainiert hast */
export async function startsGymList(dayId: string, gymId: string, exercises: number): Promise<boolean> {
  if (!gymId || isTravel(gymId) || exercises < MIN_LIST) return false;
  const [rows, gyms, sessions] = await Promise.all([dayRows(dayId), myGyms(), all('sessions')]);
  return (gyms.length > 1 || isSplit(rows)) && !rows.some((r) => knows(r, gymId)) && !sessions.some((s) => s.gymId === gymId && s.planDayId === dayId);
}

/**
 * Freies Training einem Plantag zuordnen: es zählt als dieser Tag. War es das erste Mal in diesem Gym,
 * wird das Gemachte zur Liste dort – andere Gyms bleiben, wie sie sind.
 */
export async function assignSession(sessionId: string, dayId: string, items: Pick<PlanDayExercise, 'exerciseId' | 'sets' | 'repMin' | 'repMax'>[]) {
  const session = await db.sessions.get(sessionId);
  if (!alive(session)) return;
  const { gymId } = session;
  if (await startsGymList(dayId, gymId, items.length)) {
    const rows = await dayRows(dayId);
    const ids: string[] = [];
    for (const it of items) {
      const known = rows.find((r) => r.exerciseId === it.exerciseId);
      if (known) await patch('planDayExercises', known.id, showIn(known, gymId));
      ids.push(known?.id ?? (await save('planDayExercises', { ...it, planDayId: dayId, order: rows.length, gyms: [gymId] })).id);
    }
    for (const r of rows) if (!ids.includes(r.id)) await patch('planDayExercises', r.id, hideIn(r, gymId));
    const order = insertDone(
      rows.map((r) => r.id),
      ids,
    );
    for (const [i, id] of order.entries()) await patch('planDayExercises', id, { order: i });
  }
  // frei hinzugefügte Übungen mit ihrem Platz im Plan verbinden (sonst stünden sie beim Bearbeiten doppelt da)
  const row = new Map((await dayInGym(dayId, gymId)).map((r) => [r.exerciseId, r.id]));
  const key = (k: string) => (k.startsWith('ex:') && row.get(k.split(':')[1])) || k;
  await patch('sessions', sessionId, {
    planDayId: dayId,
    order: session.order?.map(key),
    machineFor: session.machineFor && Object.fromEntries(Object.entries(session.machineFor).map(([k, v]) => [key(k), v])),
  });
}

/** Reihenfolge der in diesem Gym sichtbaren Übungen setzen */
export async function orderDay(dayId: string, ids: string[]) {
  for (const x of reorder(await dayRows(dayId), ids)) await patch('planDayExercises', x.id, { order: x.order });
}

/**
 * Einmalig: Tage, in denen sich die Übungen mehrerer Gyms gesammelt haben, auf die Gyms verteilen –
 * je Gym bleibt, was dort zuletzt gemacht wurde. Nichts wird gelöscht.
 */
export async function splitCollectedDays() {
  if (await getMeta<boolean>('gymLists')) return;
  const [gyms, days, pdes, sessions, sets] = await Promise.all([myGyms(), all('planDays'), all('planDayExercises'), all('sessions'), all('sets')]);
  if (!pdes.length || !sessions.length) return;
  if (gyms.length > 1) {
    const mine = new Set(gyms.map((g) => g.id));
    const done = new Map<string, Set<string>>();
    for (const s of sets) if (!s.isWarmup) done.set(s.sessionId, (done.get(s.sessionId) ?? new Set()).add(s.exerciseId));
    for (const d of days) {
      const trained = sessions
        .filter((s) => s.planDayId === d.id && mine.has(s.gymId) && done.has(s.id))
        .sort((a, b) => b.startedAt - a.startedAt)
        .map((s) => ({ gymId: s.gymId, exercises: done.get(s.id)! }));
      for (const x of splitDay(
        pdes.filter((p) => p.planDayId === d.id),
        trained,
      ))
        await patch('planDayExercises', x.id, { gyms: x.gyms });
    }
  }
  await setMeta('gymLists', true);
}

/**
 * Gym, für das der Plan gezeigt wird: das zuletzt besuchte, bis du ein anderes wählst.
 * Nach dem nächsten Training gilt wieder das Gym, in dem du gerade warst.
 */
export async function planGym(): Promise<string> {
  const [gyms, sessions, picked] = await Promise.all([myGyms(), all('sessions'), getMeta<{ id: string; at: number }>('planGym')]);
  const mine = new Set(gyms.map((g) => g.id));
  const last = sessions.filter((s) => mine.has(s.gymId)).sort((a, b) => b.startedAt - a.startedAt)[0];
  if (picked && mine.has(picked.id) && picked.at > (last?.startedAt ?? 0)) return picked.id;
  return last?.gymId ?? gyms[0]?.id ?? '';
}
export const setPlanGym = (id: string) => setMeta('planGym', { id, at: Date.now() });

/** gewähltes Gym für Plan-Seiten; `gyms` hat mehr als einen Eintrag → Auswahl zeigen */
export const usePlanGym = () => useLiveQuery(async () => ({ gymId: await planGym(), gyms: await myGyms() }), []);
