import { tr } from '../i18n';
/**
 * Freies Training → Trainingstag: Übungen in der Reihenfolge, in der sie gemacht wurden,
 * Sätze und Wiederholungsbereich aus dem, was tatsächlich geschafft wurde. Name aus dem Schwerpunkt (Push/Pull/Legs).
 */
import type { Exercise, SetEntry, Split } from '../model/types';

export interface DayDraftItem {
  exerciseId: string;
  sets: number;
  repMin: number;
  repMax: number;
}

const SPLIT_NAME: Record<Split, string> = { push: 'Push', pull: 'Pull', legs: 'Legs', other: tr('Rumpf') };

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
  let name = top && top[1] / Math.max(1, order.length) >= 0.6 ? SPLIT_NAME[top[0]] : tr('Full Body');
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

const profile = (ids: string[], exercises: Map<string, Exercise>) => {
  const m = new Map<string, number>();
  for (const id of ids) {
    const g = exercises.get(id)?.muscleGroup;
    if (g) m.set(g, (m.get(g) ?? 0) + 1);
  }
  return m;
};
const similar = (a: Map<string, number>, b: Map<string, number>) => {
  const len = (m: Map<string, number>) => Math.sqrt([...m.values()].reduce((s, n) => s + n * n, 0));
  const dot = [...a].reduce((s, [k, n]) => s + n * (b.get(k) ?? 0), 0);
  return dot / (len(a) * len(b) || 1);
};

/** Welcher Plantag war das freie Training? Gleiche Muskeln, bei Gleichstand der nächste fällige Tag. Nichts Passendes → undefined */
export function matchDay(done: string[], days: { id: string; exerciseIds: string[] }[], exercises: Map<string, Exercise>, next?: string): string | undefined {
  const mine = profile(done, exercises);
  const scored = days.map((d) => {
    const fit = similar(mine, profile(d.exerciseIds, exercises));
    const same = done.filter((id) => d.exerciseIds.includes(id)).length / Math.max(1, done.length);
    return { id: d.id, fit, score: fit + same * 0.1 + (d.id === next ? 0.05 : 0) };
  });
  return scored.filter((d) => d.fit >= 0.5).sort((a, b) => b.score - a.score)[0]?.id;
}
