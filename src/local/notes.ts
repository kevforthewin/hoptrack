import type { MachineNote } from '../model/types';
import { all, patch, remove, save } from './db';
import { deviceKeys } from './queries';

/** Free Weights haben kein Gerät: Die Notiz hängt an der Übung und gilt in jedem Gym */
export const exerciseNoteId = (exerciseId: string) => `ex:${exerciseId}`;

/**
 * Notiz zu einem Gerät bzw. einer Übung: erst die eigene, sonst die vom gematchten Gerät in einem anderen Gym
 * („Sitz 4“ gilt dort genauso). `ids`: Links/Rechts-Paare haben zwei Geräte, aber eine Notiz.
 */
export const noteFor = (ids: string[]) => rowFor(ids, (n) => !!n.note.trim());

async function rowFor(ids: string[], has: (n: MachineNote) => boolean): Promise<MachineNote | undefined> {
  if (!ids.length) return undefined;
  const [notes, keys] = await Promise.all([all('machineNotes'), deviceKeys()]);
  const written = notes.filter(has);
  for (const id of ids) {
    const own = written.find((n) => n.machineId === id);
    if (own) return own;
  }
  const same = new Set(ids.map((id) => keys.get(id)).filter(Boolean));
  return written.filter((n) => same.has(keys.get(n.machineId))).sort((a, b) => b.updatedAt - a.updatedAt)[0];
}

/** Ändert die Notiz, die gerade zu sehen ist – sonst entsteht sie am ersten Gerät. Leer = löschen */
export async function saveNote(ids: string[], text: string) {
  const note = text.trim();
  const row = (await noteFor(ids)) ?? (await all('machineNotes')).find((n) => n.machineId === ids[0]);
  if (row) await patch('machineNotes', row.id, { note });
  else if (note) await save('machineNotes', { machineId: ids[0], note });
}

const hasStep = (n: MachineNote) => !!n.stepKg;

/** Selbst eingestellte Gewichtsstufe (nur für dich); gematchte Geräte teilen sie sich wie die Notiz */
export const stepFor = async (ids: string[]) => (await rowFor(ids, hasStep))?.stepKg;

export async function saveStep(ids: string[], stepKg: number) {
  const row = (await rowFor(ids, hasStep)) ?? (await all('machineNotes')).find((n) => n.machineId === ids[0]);
  if (row) await patch('machineNotes', row.id, { stepKg });
  else await save('machineNotes', { machineId: ids[0], note: '', stepKg });
}

/** Übung geht in einer anderen auf: Notiz und Gewichtsstufe ziehen mit um, zwei Notizen werden zusammengefügt */
export async function moveExerciseNote(fromId: string, toId: string) {
  const notes = await all('machineNotes');
  const from = notes.find((n) => n.machineId === exerciseNoteId(fromId));
  if (!from) return;
  const to = notes.find((n) => n.machineId === exerciseNoteId(toId));
  if (!to) return patch('machineNotes', from.id, { machineId: exerciseNoteId(toId) });
  await patch('machineNotes', to.id, { note: [...new Set([to.note.trim(), from.note.trim()].filter(Boolean))].join(' · '), stepKg: to.stepKg ?? from.stepKg });
  await remove('machineNotes', from.id);
}
