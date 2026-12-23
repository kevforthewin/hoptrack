/**
 * Progress geht mit ins andere Gym.
 *
 * Kilo sind zwischen zwei Geräten nicht vergleichbar (50 kg hier können 40 kg dort sein), der Zuwachs schon eher.
 * Deshalb wandert nie das Gewicht, sondern nur, um wie viel man seit dem letzten Training an diesem Gerät woanders stärker geworden ist:
 *  - gemessen wird jedes andere Gerät nur an sich selbst (bestes Set je Training, Epley)
 *  - Kraft ist zum Teil an das Gerät gebunden → nur drei Viertel davon, höchstens 10 %, immer abgerundet (progression.ts)
 *  - war das andere Gerät neu, zählen die ersten zwei Trainings nicht: dort lernt man erst die Bewegung
 *  - es geht nie nach unten
 */
import type { LeveledHistory } from './history';
import type { WorkSet } from './progression';

type Sessions = LeveledHistory['sessions'];

export const CARRY_SHARE = 0.75;
export const CARRY_MAX = 0.1;
/** so viele Trainings an einem neuen Gerät sind Eingewöhnung */
export const LEARNING_SESSIONS = 2;
/** Vergleichswert von vorher höchstens so alt – sonst steckt der Zuwachs schon in den eigenen Werten */
const REF_DAYS = 28;
/** Start an einem neuen Gerät: bewusst deutlich leichter */
export const START_SHARE = 0.8;

const DAY = 86400000;
const strength = (sets: WorkSet[]) => Math.max(0, ...sets.map((s) => (s.weightKg ?? 0) * (1 + Math.min(s.reps ?? 0, 15) / 30)));
const mean = (n: number[]) => n.reduce((a, b) => a + b, 0) / n.length;

/** Bei Gegengewicht (unterstützte Klimmzüge/Dips) heißt mehr Gewicht leichter – nichts davon übertragen */
export const isAssisted = (ex: { id: string; name: string }) => /assisted/.test(ex.id) || /unterstützt/i.test(ex.name);

/** Andere Geräte derselben Übung, gematchte zusammen; ohne die eigenen */
function otherDevices(own: Sessions, all: Sessions, keyOf: (machineId: string) => string): Sessions[] {
  const mine = new Set(own.flatMap((s) => (s.machineId ? [keyOf(s.machineId)] : [])));
  const by = new Map<string, Sessions>();
  for (const s of all) {
    if (!s.machineId || mine.has(keyOf(s.machineId))) continue;
    by.set(keyOf(s.machineId), [...(by.get(keyOf(s.machineId)) ?? []), s]);
  }
  return [...by.values()];
}

export interface Carry {
  /** um diesen Faktor stärker, z. B. 1,06 */
  factor: number;
  gymId?: string;
}

/**
 * Zuwachs an anderen Geräten seit dem letzten eigenen Training.
 * @param own Verlauf dieses Geräts (mit gematchten), älteste zuerst
 * @param all alle Trainings der Übung
 */
export function progressElsewhere(own: Sessions, all: Sessions, keyOf: (machineId: string) => string): Carry | undefined {
  const since = own.at(-1)?.date;
  if (since === undefined) return undefined;
  const found = otherDevices(own, all, keyOf).flatMap((list) => {
    const before = list.filter((s) => s.date <= since);
    const known = before.length >= LEARNING_SESSIONS;
    const after = (known ? list : list.slice(LEARNING_SESSIONS)).filter((s) => s.date > since);
    const recent = before.slice(-2).filter((s) => since - s.date <= REF_DAYS * DAY);
    // bekanntes Gerät: Schnitt der letzten beiden Werte von vorher; sonst das erste Training nach der Eingewöhnung bzw. Pause
    const useRecent = known && recent.length > 0;
    const ref = useRecent ? mean(recent.map((s) => strength(s.sets))) : strength(after[0]?.sets ?? []);
    const rest = useRecent ? after : after.slice(1);
    if (!rest.length || !(ref > 0)) return [];
    const gain = mean(rest.slice(-2).map((s) => strength(s.sets))) / ref - 1;
    return gain > 0 ? [{ factor: 1 + Math.min(CARRY_MAX, gain * CARRY_SHARE), gymId: rest.at(-1)!.gymId, date: rest.at(-1)!.date }] : [];
  });
  // mehrere Geräte: das zuletzt trainierte
  const best = found.sort((a, b) => b.date - a.date)[0];
  return best && { factor: best.factor, gymId: best.gymId };
}

/** Wird man seit `since` an einem anderen Gerät stärker? Dann ist Gleichstand hier keine Stagnation. */
export function growingElsewhere(own: Sessions, all: Sessions, keyOf: (machineId: string) => string, since: number): boolean {
  return otherDevices(own, all, keyOf).some((list) => {
    const later = list.filter((s) => s.date > since);
    const ref = list.filter((s) => s.date <= since).at(-1) ?? later[0];
    return later.length > 0 && strength(later.at(-1)!.sets) > strength(ref.sets) * 1.01;
  });
}

/** Erstes Mal an einem Gerät: Startgewicht aus dem letzten Training an einem anderen, deutlich leichter */
export function startFromElsewhere(all: Sessions, repMin: number): { weightKg: number; topKg: number; gymId?: string } | undefined {
  const last = all.filter((s) => s.machineId && s.sets.some((x) => (x.weightKg ?? 0) > 0 && (x.reps ?? 0) > 0)).at(-1);
  if (!last) return undefined;
  const topKg = Math.max(...last.sets.map((s) => s.weightKg ?? 0));
  return { weightKg: Math.min(topKg, strength(last.sets) / (1 + repMin / 30)) * START_SHARE, topKg, gymId: last.gymId };
}
