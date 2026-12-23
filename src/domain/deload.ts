import { tr } from '../i18n';
/**
 * Deload-Wochen: alle N Wochen eine leichtere Woche (weniger Sätze, ~10 % weniger Gewicht).
 * Deload-Trainings zählen nicht für die Progression – danach geht es mit dem alten Ziel weiter.
 */
import { addWeeks, weekStart } from './insights';
import { floorToStep, type Target } from './progression';

export const DELOAD_WEIGHT = 0.9;

export interface DeloadOverride {
  /** Wochenbeginn (ms), für die die manuelle Einstellung gilt */
  week: number;
  on: boolean;
}

/** Wochen seit Planstart (0 = erste Woche) */
export const weekIndex = (planStart: number, now = Date.now()) => Math.round((weekStart(now) - weekStart(planStart)) / (7 * 86400000));

/** Ist diese Woche eine Deload-Woche? */
export function isDeloadWeek(args: { every?: number; planStart?: number; override?: DeloadOverride | null; now?: number }): boolean {
  const now = args.now ?? Date.now();
  if (args.override && args.override.week === weekStart(now)) return args.override.on;
  if (!args.every || args.every < 2 || args.planStart === undefined) return false;
  return (weekIndex(args.planStart, now) + 1) % args.every === 0;
}

/** Beginn der nächsten automatischen Deload-Woche (oder undefined) */
export function nextDeloadWeek(every: number | undefined, planStart: number | undefined, now = Date.now()): number | undefined {
  if (!every || every < 2 || planStart === undefined) return undefined;
  const i = weekIndex(planStart, now);
  const k = Math.ceil((i + 1) / every) * every - 1; // Index der nächsten Deload-Woche (≥ i)
  return addWeeks(weekStart(now), k - i);
}

/** Sets in einer Deload-Woche: ein Drittel weniger */
export const deloadSets = (n: number) => Math.max(1, Math.round((n * 2) / 3));

/** nächstgelegenes Gewicht zu `to`, von `w` aus in ganzen Stufen – so bleibt es einstellbar */
const inSteps = (w: number, to: number, step: number) => Math.round((w + Math.round((to - w) / step) * step) * 1000) / 1000;

/** Ziel für eine Deload-Woche: ein Drittel weniger Sätze, ~10 % weniger Gewicht */
export function applyDeload(target: Target, increment: number | ((w: number) => number), steps?: number[], assisted = false): Target {
  const inc = (w: number) => (typeof increment === 'function' ? increment(w) : increment);
  if (!target.sets.length) return target;
  // Gegengewicht: leichter heißt mehr Unterstützung
  const factor = assisted ? 2 - DELOAD_WEIGHT : DELOAD_WEIGHT;
  return {
    reason: 'deload',
    message: tr('Deload-Woche: weniger Sets und etwa 10 % leichter – Erholung, kein PR-Versuch.'),
    sets: target.sets.slice(0, deloadSets(target.sets.length)).map((s) => ({
      ...s,
      // auf den nächsten möglichen Gewichtsschritt (bei festen Stufen: die nächstniedrigere)
      weightKg: s.weightKg
        ? steps?.length
          ? floorToStep(s.weightKg * factor, inc(s.weightKg * factor), steps)
          : inSteps(s.weightKg, s.weightKg * factor, inc(s.weightKg * factor))
        : s.weightKg,
    })),
  };
}
