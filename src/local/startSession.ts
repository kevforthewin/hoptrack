import { isTravel } from '../domain/travel';
import type { Session } from '../model/types';
import { all, db, getMeta, remove, save, setMeta } from './db';
import { sessionMappingFor } from './dayPlan';
import { keepGymList } from './gymPlan';
import { deloadState } from './plans';
import { travelBaseGym } from './queries';

/** Alle Trainingstage mit dem Namen ihres Plans, in Planreihenfolge */
export async function namedDays() {
  const [plans, days] = await Promise.all([all('plans'), all('planDays')]);
  const pm = new Map(plans.map((p) => [p.id, p]));
  return days
    .filter((d) => pm.has(d.planId))
    .sort((a, b) => pm.get(a.planId)!.order - pm.get(b.planId)!.order || a.order - b.order)
    .map((d) => ({ ...d, planName: pm.get(d.planId)!.name }));
}

/** Training anlegen: Übung je Bewegungsplatz und Gerät je Übung wie in der Vorschau. `at`: nachgetragen, Dauer unbekannt */
export async function startSession(gymId: string, dayId: string, at?: number): Promise<string> {
  const travel = isTravel(gymId);
  const deload = (await deloadState(at)).active;
  if (dayId && !travel) await keepGymList(dayId, gymId);
  // unterwegs: Plan wie im zuletzt besuchten Gym (Übungen und Ersatz), aber ohne dessen Geräte
  const base = travel ? await travelBaseGym(at) : '';
  const mapping = !dayId ? {} : travel ? (base ? { exerciseFor: (await sessionMappingFor(dayId, base)).exerciseFor } : {}) : await sessionMappingFor(dayId, gymId);
  const s = await save('sessions', { gymId, planDayId: dayId || undefined, startedAt: at ?? Date.now(), finishedAt: at, deload: deload || undefined, ...mapping });
  if (at) await setMeta('lateSession', s.id);
  // unterwegs: nicht als Standard-Gym merken
  else await setMeta('lastStart', { gymId: travel ? ((await getMeta<{ gymId: string }>('lastStart'))?.gymId ?? '') : gymId, dayId });
  return s.id;
}

/** Zeitpunkt für ein nachgetragenes Training: heute jetzt, sonst abends an dem Tag (nur der Tag zählt) */
export function lateStart(iso: string, now = Date.now()): number | undefined {
  const at = new Date(`${iso}T18:00:00`).getTime();
  if (Number.isNaN(at)) return undefined;
  if (new Date(at).toDateString() === new Date(now).toDateString()) return now;
  return at < now ? at : undefined;
}

/** nachgetragen: Ende = Beginn, denn die Dauer ist unbekannt */
export const isLate = (s: Pick<Session, 'startedAt' | 'finishedAt'>) => s.finishedAt === s.startedAt;

/**
 * Nachtragen abgebrochen, bevor ein Set drin war: leeres Training wieder entfernen.
 * Nur das zuletzt auf diesem Gerät angelegte – beim Synchronisieren kommen Trainings vor ihren Sets an.
 */
export async function dropEmptyLate() {
  const id = await getMeta<string>('lateSession');
  if (!id) return;
  const [sets, cardio] = await Promise.all([db.sets.where('sessionId').equals(id).toArray(), all('cardio')]);
  if (!sets.some((s) => !s.deletedAt) && !cardio.some((c) => c.sessionId === id)) {
    const s = await db.sessions.get(id);
    if (s && !s.deletedAt) await remove('sessions', id);
  }
  await setMeta('lateSession', null);
}
