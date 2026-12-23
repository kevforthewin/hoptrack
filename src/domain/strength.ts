/**
 * Progress geht mit ins andere Gym – „Wechselkurs“-Modell.
 *
 * Kilo sind zwischen zwei Geräten nicht vergleichbar (50 kg hier können 40 kg dort sein). Deshalb:
 *     Leistung an einem Gerät = gemeinsame Kraft in dieser Übung × Faktor des Geräts
 * Beides lernt die App aus allen Trainings der Übung (Kalman-Filter, gerechnet in Logarithmen): Ein einzelner guter Tag zählt wenig,
 * ein Trend viel; was man an einem Gerät dazugewinnt, hebt über die gemeinsame Kraft auch die Erwartung an den anderen.
 * Leistung eines Trainings = bestes Set, umgerechnet mit Epley.
 *
 * Die Zahlen unten sind Startwerte (Annahmen), an echten Trainings zu überprüfen – keine Messwerte aus Studien.
 */
import type { LeveledHistory } from './history';
import type { WorkSet } from './progression';

type Sessions = LeveledHistory['sessions'];

const DAY = 86400000;
/** Tagesform: so stark schwankt die Leistung von Training zu Training */
const NOISE = 0.035 ** 2;
/** so schnell ändert sich die gemeinsame Kraft bzw. der Faktor eines Geräts (je Tag) */
const DRIFT = 0.03 ** 2 / 7;
const DEVICE_DRIFT = 0.012 ** 2 / 7;
/** so verschieden schwer fühlen sich Geräte derselben Übung an */
const DEVICE_SPREAD = 0.25 ** 2;
/** an einem neuen Gerät lernt man erst die Bewegung: die ersten Trainings zählen weniger */
const LEARNING_SESSIONS = 2;
const LEARNING_NOISE = 4;
/** höchstens so viel auf einmal mitnehmen (ACSM: 2–10 % je Steigerung) */
export const CARRY_MAX = 0.1;
/** erst nach echter Abwesenheit: so viele Trainings woanders seit dem letzten hier */
export const AWAY_SESSIONS = 2;
/** Testset an einem neuen Gerät: bewusst leichter als erwartet */
const START_SHARE = 0.8;

/** Bei Gegengewicht (unterstützte Klimmzüge/Dips) heißt mehr Gewicht leichter – nichts davon übertragen */
export const isAssisted = (ex: { id: string; name: string }) => /assisted/.test(ex.id) || /unterstützt/i.test(ex.name);

const performance = (sets: WorkSet[]) => Math.max(0, ...sets.map((s) => (s.weightKg ?? 0) * (1 + Math.min(s.reps ?? 0, 20) / 30)));

/** Erwartete Leistung je Gerät nach jedem Training: levels[i].get(key) = Logarithmus nach Training i */
function track(all: Sessions, keyOf: (machineId: string) => string) {
  const list = all.filter((s) => s.machineId && performance(s.sets) > 0);
  const keys: string[] = [];
  const visits = new Map<string, number>();
  // Zustand: [gemeinsame Kraft, Faktor je Gerät …] mit Unsicherheit P
  let m: number[] = [0];
  let P: number[][] = [[100]];
  let date = list[0]?.date ?? 0;
  const levels = list.map((s) => {
    const key = keyOf(s.machineId!);
    if (!keys.includes(key)) {
      keys.push(key);
      m.push(0);
      P = [...P.map((r) => [...r, 0]), m.map((_, i) => (i === m.length - 1 ? DEVICE_SPREAD : 0))];
    }
    const days = Math.max(0, s.date - date) / DAY;
    date = s.date;
    P = P.map((r, i) => r.map((x, j) => (i === j ? x + days * (i ? DEVICE_DRIFT : DRIFT) : x)));
    const n = (visits.get(key) ?? 0) + 1;
    visits.set(key, n);
    const learning = keys.length > 1 && n <= LEARNING_SESSIONS && key !== keys[0];
    const k = keys.indexOf(key) + 1;
    const PH = P.map((r) => r[0] + r[k]);
    const total = PH[0] + PH[k] + NOISE * (learning ? LEARNING_NOISE : 1);
    const miss = Math.log(performance(s.sets)) - m[0] - m[k];
    m = m.map((x, i) => x + (PH[i] / total) * miss);
    P = P.map((r, i) => r.map((x, j) => x - (PH[i] * PH[j]) / total));
    return new Map(keys.map((d, i) => [d, m[0] + m[i + 1]]));
  });
  return { list, levels };
}

export interface Elsewhere {
  /** Rückkehr nach Trainings woanders: um diesen Faktor stärker als beim letzten Mal hier, z. B. 1,06 */
  carry?: { factor: number; gymId?: string };
  /** an einem anderen Gerät ging es zuletzt aufwärts → Gleichstand hier ist keine Stagnation */
  growing: boolean;
  /** noch nie an diesem Gerät, die Übung aber schon woanders gemacht: Gewicht fürs Testset */
  startKg?: number;
}

/**
 * Was die Trainings an anderen Geräten für dieses Gerät bedeuten.
 * @param own Verlauf dieses Geräts (mit gematchten), älteste zuerst; leer = neues Gerät
 * @param all alle Trainings der Übung, älteste zuerst
 * @param since seit wann „gleich geblieben“ geprüft wird (drittletztes Training hier)
 */
export function elsewhere(own: Sessions, all: Sessions, keyOf: (machineId: string) => string, repMin: number, since?: number): Elsewhere {
  const { list, levels } = track(all, keyOf);
  const now = levels.at(-1);
  if (!now) return { growing: false };
  if (!own.length) {
    const known = [...now.values()];
    const expected = Math.exp(known.reduce((a, x) => a + x, 0) / known.length);
    return { growing: false, startKg: (expected / (1 + repMin / 30)) * START_SHARE };
  }
  const mine = new Set(own.flatMap((s) => (s.machineId ? [keyOf(s.machineId)] : [])));
  const key = [...mine][0];
  const isOwn = (s: Sessions[number]) => mine.has(keyOf(s.machineId!));
  const lastOwn = list.findLastIndex(isOwn);
  if (lastOwn < 0) return { growing: false };
  const away = list.slice(lastOwn + 1);
  const gain = Math.exp(now.get(key)! - levels[lastOwn].get(key)!) - 1;
  const from = since === undefined ? -1 : list.findLastIndex((s) => s.date <= since);
  const growing =
    from >= 0 &&
    [...now.keys()].some((d) => {
      if (mine.has(d)) return false;
      const before = levels
        .slice(from)
        .find((l) => l.has(d))!
        .get(d)!;
      return now.get(d)! - before > 0.01;
    });
  return {
    growing,
    carry: away.length >= AWAY_SESSIONS && gain > 0 ? { factor: 1 + Math.min(CARRY_MAX, gain), gymId: away.at(-1)!.gymId } : undefined,
  };
}
