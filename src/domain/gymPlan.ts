/**
 * Plan je Gym: ein Trainingstag hat pro Gym seine eigene Auswahl an Übungen.
 *
 * Eine Übung steht nur einmal im Tag (Sets und Reps gelten überall gleich). `gyms` sagt, in welchen Gyms sie drankommt,
 * ohne Angabe in allen. In einem Gym ohne eigene Auswahl gilt die Liste aus dem zuletzt besuchten Gym, angepasst an die Geräte dort.
 */
import { movementOf, slotOfExercise } from './slots';
import { pickForSlot, type DayContext } from './dayPlan';

export interface GymRow {
  id: string;
  exerciseId: string;
  order: number;
  gyms?: string[];
  skipGyms?: string[];
  insteadIn?: Record<string, string>;
}

/** Zeile, wie sie in einem Gym gilt: `exerciseId` = Übung dort, `rowExerciseId` = Übung im Plan */
export type InGym<T extends GymRow> = T & { rowExerciseId: string };

export const effectiveIn = (r: GymRow, gymId: string) => r.insteadIn?.[gymId] ?? r.exerciseId;
const showsIn = (r: GymRow, gymId: string) => !r.skipGyms?.includes(gymId) && (!r.gyms || r.gyms.includes(gymId));
export const knows = (r: GymRow, gymId: string) => !!r.gyms?.includes(gymId) || !!r.skipGyms?.includes(gymId);

/** Tag, dessen Übungen schon auf Gyms verteilt sind (keine Übung gilt für alle) */
export const isSplit = (rows: GymRow[]) => rows.length > 0 && rows.every((r) => r.gyms);

/** Gym, dessen Liste gilt; `visited`: Gyms, zuletzt besuchtes zuerst */
export function sourceGym(rows: GymRow[], gymId: string, visited: string[]): string {
  if (!isSplit(rows) || rows.some((r) => knows(r, gymId))) return gymId;
  return visited.find((g) => rows.some((r) => r.gyms!.includes(g))) ?? rows.flatMap((r) => r.gyms!)[0] ?? gymId;
}

/** Ersatz für Übungen, für die es im neuen Gym kein Gerät gibt – nur wenn das Gym gut erfasst ist und etwas Gleichwertiges hat */
function adapt(list: { exerciseId: string }[], ctx: DayContext): string[] {
  const doable = (ex: string) => ctx.freeWeight.has(ex) || ctx.machines.some((m) => m.exerciseId === ex);
  const used = new Set(list.map((x) => x.exerciseId).filter(doable));
  return list.map(({ exerciseId: ex }) => {
    if (ctx.preferMachines || doable(ex)) return ex;
    const alts = (slotOfExercise(ex)?.alternatives ?? []).filter(
      (a) => a !== ex && doable(a) && !used.has(a) && ![...used].some((u) => movementOf(u) >= 0 && movementOf(u) === movementOf(a)),
    );
    if (!alts.length) return ex;
    const pick = pickForSlot(alts, ctx, used).exerciseId;
    used.add(pick);
    return pick;
  });
}

/** Übungen eines Tages in einem Gym. `ctx`: Geräte dort (nur nötig, wenn das Gym noch keine eigene Auswahl hat) */
export function rowsInGym<T extends GymRow>(rows: T[], gymId: string, visited: string[] = [], ctx?: DayContext): InGym<T>[] {
  const from = sourceGym(rows, gymId, visited);
  const list = [...rows]
    .sort((a, b) => a.order - b.order)
    .filter((r) => showsIn(r, from))
    .map((r) => ({ ...r, exerciseId: effectiveIn(r, from), rowExerciseId: r.exerciseId }));
  const ex = from !== gymId && ctx ? adapt(list, ctx) : list.map((r) => r.exerciseId);
  const seen = new Set<string>();
  // Ersatz und eigene Übung können zusammenfallen: nur einmal zeigen
  return list.map((r, i) => ({ ...r, exerciseId: ex[i] })).filter((r) => !seen.has(r.exerciseId) && seen.add(r.exerciseId));
}

type Change = Partial<Pick<GymRow, 'gyms' | 'skipGyms' | 'insteadIn'>>;
const without = (list: string[] | undefined, g: string) => {
  const rest = list?.filter((x) => x !== g);
  return rest?.length ? rest : undefined;
};
const instead = (r: GymRow, gymId: string, exerciseId: string) => {
  const rest = { ...(r.insteadIn ?? {}) };
  if (exerciseId === r.exerciseId) delete rest[gymId];
  else rest[gymId] = exerciseId;
  return Object.keys(rest).length ? rest : undefined;
};

/** Übung in einem Gym zeigen (auf Wunsch mit anderer Übung) */
export const showIn = (r: GymRow, gymId: string, exerciseId = r.exerciseId): Change => ({
  gyms: r.gyms && [...r.gyms.filter((g) => g !== gymId), gymId],
  skipGyms: without(r.skipGyms, gymId),
  insteadIn: instead(r, gymId, exerciseId),
});

/** Übung in einem Gym nicht mehr zeigen – die anderen Gyms bleiben, wie sie sind */
export const hideIn = (r: GymRow, gymId: string): Change => ({
  gyms: r.gyms?.filter((g) => g !== gymId),
  skipGyms: [...(r.skipGyms ?? []).filter((g) => g !== gymId), gymId],
  insteadIn: instead(r, gymId, r.exerciseId),
});

/** Neue Reihenfolge der sichtbaren Übungen; Übungen anderer Gyms behalten ihren Platz */
export function reorder(rows: GymRow[], visible: string[]): { id: string; order: number }[] {
  const all = [...rows].sort((a, b) => a.order - b.order);
  const moving = new Set(visible);
  let k = 0;
  const next = all.map((r) => (moving.has(r.id) ? visible[k++] : r.id));
  const before = new Map(rows.map((r) => [r.id, r.order]));
  return next.map((id, order) => ({ id, order })).filter((x) => before.get(x.id) !== x.order);
}

/** Neue Übungen dort einsortieren, wo sie gemacht wurden; was schon im Tag steht, behält seine Reihenfolge */
export function insertDone(existing: string[], done: string[]): string[] {
  const out = [...existing];
  let at = -1;
  for (const id of done) {
    const i = out.indexOf(id);
    if (i >= 0) at = Math.max(at, i);
    else out.splice(++at, 0, id);
  }
  return out;
}

/** So viele Übungen macht niemand an einem Tag: hier haben sich die Übungen mehrerer Gyms gesammelt */
export const COLLECTED_DAY = 8;
const RECENT = 3;
/** weniger Übungen sind noch keine Liste fürs Gym */
export const MIN_LIST = 3;

/**
 * Gesammelten Tag auf die Gyms verteilen: je Gym, was du dort bei den letzten Malen gemacht hast.
 * Alles andere bleibt im Tag ohne Gym (steht bei „+ Übung“ oben). `sessions`: Trainings dieses Tages, neueste zuerst.
 */
export function splitDay(rows: GymRow[], sessions: { gymId: string; exercises: Set<string> }[]): { id: string; gyms: string[] }[] {
  if (rows.length <= COLLECTED_DAY || rows.some((r) => r.gyms)) return [];
  const lists = new Map<string, Set<string>>();
  for (const gymId of new Set(sessions.map((s) => s.gymId))) {
    const here = sessions.filter((s) => s.gymId === gymId);
    const pick = (n: number) => {
      const done = new Set(here.slice(0, n).flatMap((s) => [...s.exercises]));
      return rows.filter((r) => showsIn(r, gymId) && (done.has(effectiveIn(r, gymId)) || done.has(r.exerciseId))).map((r) => r.id);
    };
    const recent = pick(RECENT);
    const ids = recent.length >= MIN_LIST ? recent : pick(here.length);
    // nur kurz angefangen: keine eigene Liste, dort gilt die aus dem letzten Gym
    if (ids.length >= MIN_LIST) lists.set(gymId, new Set(ids));
  }
  if (!lists.size) return [];
  return rows.map((r) => ({ id: r.id, gyms: [...lists].filter(([, ids]) => ids.has(r.id)).map(([g]) => g) }));
}
