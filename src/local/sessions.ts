import { db, remove } from './db';

/** Training komplett löschen: Sätze, Cardio dieses Trainings und das Training selbst (Soft-Delete, wird synchronisiert) */
export async function deleteSession(id: string) {
  const [sets, cardio] = await Promise.all([db.sets.where('sessionId').equals(id).toArray(), db.cardio.toArray()]);
  for (const s of sets) if (!s.deletedAt) await remove('sets', s.id);
  for (const c of cardio) if (c.sessionId === id && !c.deletedAt) await remove('cardio', c.id);
  await remove('sessions', id);
}

/** Zurück innerhalb der App, sonst (direkt geöffnet) zum Ziel – react-router merkt sich die Position im Verlauf als idx */
export const canGoBack = () => ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0;
