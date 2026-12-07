import { shortGymName } from '../domain/gymName';
/**
 * Vorschlag für einen Trainingstag in einem Gym (Daten aus der lokalen DB, Logik in domain/dayPlan).
 * Wird in der Vorschau auf „Training“, im Plan (Gym-Filter) und beim Start des Trainings verwendet –
 * so trainierst du genau das, was die Vorschau gezeigt hat.
 */
import { preferMachinesFor, resolveDay, type DayContext, type DayItem } from '../domain/dayPlan';
import { all, db } from './db';
import { deviceKeys } from './queries';

export interface DayPreviewItem extends DayItem {
  /** letzter Arbeitssatz (schwerster) mit diesem Gerät bzw. dieser Übung */
  last?: { w: number; r: number; at: number; sameMachine: boolean };
}

export async function dayContext(gymId: string) {
  const [sessions, sets, raw, exercises, gyms, keys] = await Promise.all([all('sessions'), all('sets'), all('gymMachines'), all('exercises'), all('gyms'), deviceKeys()]);
  // „Modell“ = Gerät-Schlüssel: eigene Verknüpfung „gleiches Gerät“, sonst Herstellermodell
  const machines = raw.map((m) => ({ ...m, modelId: keys.get(m.id) }));
  const sessionById = new Map(sessions.map((s) => [s.id, s]));
  const machineById = new Map(machines.map((m) => [m.id, m]));
  const gymName = new Map(gyms.map((g) => [g.id, shortGymName(g)]));
  const lastHere = new Map<string, number>();
  const lastMachineHere = new Map<string, { id: string; at: number }>();
  const knownModels = new Map<string, string>();
  for (const s of sets) {
    const ses = sessionById.get(s.sessionId);
    if (!ses || s.isWarmup) continue;
    if (ses.gymId === gymId) {
      if ((lastHere.get(s.exerciseId) ?? 0) < ses.startedAt) lastHere.set(s.exerciseId, ses.startedAt);
      if (s.machineId && (lastMachineHere.get(s.exerciseId)?.at ?? 0) < s.createdAt) lastMachineHere.set(s.exerciseId, { id: s.machineId, at: s.createdAt });
    } else if (s.machineId) {
      const m = machineById.get(s.machineId);
      if (m?.modelId && !knownModels.has(m.modelId)) knownModels.set(m.modelId, gymName.get(ses.gymId) ?? 'einem anderen Gym');
    }
  }
  const freeIds = new Set(exercises.filter((e) => e.freeWeight).map((e) => e.id));
  const ctx: DayContext = {
    machines: machines.filter((m) => m.gymId === gymId),
    freeWeight: freeIds,
    lastHere,
    lastMachineHere: new Map([...lastMachineHere].map(([k, v]) => [k, v.id])),
    knownModels,
    preferMachines: preferMachinesFor(machines.filter((m) => m.gymId === gymId && !freeIds.has(m.exerciseId)).length, gyms.find((g) => g.id === gymId)?.kind),
  };
  return { ctx, sets, sessionById };
}

/** Übungen und Geräte für einen Plantag in einem Gym */
export async function planDayForGym(dayId: string, gymId: string): Promise<DayPreviewItem[]> {
  const pdes = (await db.planDayExercises.where('planDayId').equals(dayId).toArray()).filter((p) => !p.deletedAt).sort((a, b) => a.order - b.order);
  const { ctx, sets, sessionById } = await dayContext(gymId);
  const items = resolveDay(
    pdes.map((p) => ({ id: p.id, exerciseId: p.insteadIn?.[gymId] ?? p.exerciseId, skipped: !!p.skipGyms?.includes(gymId) })),
    ctx,
  );
  // letzter Arbeitssatz: erst dieses Gerät, sonst die Übung allgemein
  const work = sets.filter((s) => !s.isWarmup && !s.excluded && s.weightKg !== undefined && s.reps);
  return items.map((it) => {
    const pick = (same: boolean) => {
      const cand = work.filter((s) => s.exerciseId === it.exerciseId && (!same || (it.machineId && s.machineId === it.machineId)));
      if (!cand.length) return undefined;
      const lastSession = cand.reduce((a, c) => (c.createdAt > a.createdAt ? c : a)).sessionId;
      const top = cand.filter((s) => s.sessionId === lastSession).reduce((a, c) => ((c.weightKg ?? 0) > (a.weightKg ?? 0) ? c : a));
      return { w: top.weightKg ?? 0, r: top.reps ?? 0, at: sessionById.get(lastSession)?.startedAt ?? top.createdAt, sameMachine: same };
    };
    return { ...it, last: pick(true) ?? pick(false) };
  });
}

/** Vorschlag in ein neues Training übernehmen (Ersatz-Übung pro Gym, Gerät je Übung) */
export async function sessionMappingFor(dayId: string, gymId: string) {
  const items = await planDayForGym(dayId, gymId);
  const pdes = new Map((await db.planDayExercises.where('planDayId').equals(dayId).toArray()).map((p) => [p.id, p]));
  const exerciseFor: Record<string, string> = {};
  const machineFor: Record<string, string> = {};
  for (const it of items) {
    if (it.exerciseId !== pdes.get(it.id)?.exerciseId) exerciseFor[it.id] = it.exerciseId;
    if (it.machineId !== undefined) machineFor[it.id] = it.machineId;
  }
  return { exerciseFor, machineFor };
}
