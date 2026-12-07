import { tr } from '../i18n';
/**
 * Freies Training → Trainingstag: Übungen in der Reihenfolge, in der sie gemacht wurden,
 * Sätze und Wiederholungsbereich aus dem, was tatsächlich geschafft wurde. Name aus dem Schwerpunkt (Drücken/Ziehen/Beine).
 */
import type { Exercise, SetEntry, Split } from '../model/types';

export interface DayDraftItem {
  exerciseId: string;
  sets: number;
  repMin: number;
  repMax: number;
}

const SPLIT_NAME: Record<Split, string> = { push: tr('Drücken'), pull: tr('Ziehen'), legs: tr('Beine'), other: tr('Rumpf') };

export function dayFromSession(sets: SetEntry[], exercises: Map<string, Exercise>, takenNames: string[] = []): { name: string; items: DayDraftItem[] } {
  const work = sets.filter((s) => !s.isWarmup && !s.excluded && !s.deletedAt).sort((a, b) => a.createdAt - b.createdAt);
  const order: string[] = [];
  for (const s of work) if (!order.includes(s.exerciseId)) order.push(s.exerciseId);
  const items = order.map((id) => {
    const mine = work.filter((s) => s.exerciseId === id);
    const reps = mine.map((s) => s.reps ?? 0).filter((r) => r > 0);
    const lo = reps.length ? Math.max(1, Math.min(...reps)) : 8;
    const hi = reps.length ? Math.max(...reps) : 12;
    return { exerciseId: id, sets: Math.min(5, Math.max(2, mine.length)), repMin: lo, repMax: Math.min(30, Math.max(hi, lo + 2)) };
  });
  // Name: Schwerpunkt, wenn ≥ 60 % der Übungen in einen Bereich fallen, sonst Ganzkörper
  const count = new Map<Split, number>();
  for (const id of order) {
    const sp = exercises.get(id)?.split;
    if (sp && sp !== 'other') count.set(sp, (count.get(sp) ?? 0) + 1);
  }
  const top = [...count].sort((a, b) => b[1] - a[1])[0];
  let name = top && top[1] / Math.max(1, order.length) >= 0.6 ? SPLIT_NAME[top[0]] : tr('Ganzkörper');
  if (takenNames.includes(name)) {
    for (const suffix of ['B', 'C', 'D', 'E']) {
      if (!takenNames.includes(`${name} ${suffix}`)) {
        name = `${name} ${suffix}`;
        break;
      }
    }
  }
  return { name, items };
}
