import { tr } from '../../i18n';
import { e1rm, enduranceScore } from '../../domain/metrics';
import type { WorkSet } from '../../domain/progression';
import { fmtDuration, fmtNumber } from '../../domain/units';
import type { Exercise } from '../../model/types';

/** Vergleichswert eines Sets (für PRs) */
export const scoreOf = (type: Exercise['type'], s: WorkSet) =>
  type === 'time_distance' ? enduranceScore(s) : type === 'bodyweight' && !s.weightKg ? (s.reps ?? 0) : e1rm(s.weightKg ?? 0, s.reps ?? 0);

/** Set in Kurzform: „52,5 × 10“, „12 Reps“, „20:00 · 3 km“ */
export const shortSet = (type: Exercise['type'], s?: WorkSet) => {
  if (!s) return '–';
  if (type === 'time_distance')
    return (
      [s.weightKg ? `${fmtNumber(s.weightKg)} kg` : '', s.durationSec ? fmtDuration(s.durationSec) : '', s.distanceM ? `${fmtNumber(s.distanceM / 1000, 2)} km` : '']
        .filter(Boolean)
        .join(' · ') || '–'
    );
  if (type === 'bodyweight' && !s.weightKg) return tr('{0} Reps', [s.reps ?? '–']);
  // schmale Leerzeichen: „68,75 × 10“ passt auch auf kleine iPhones
  return `${fmtNumber(s.weightKg ?? 0)}\u2009×\u2009${s.reps ?? '–'}`;
};

/** Zahl fürs Eingabefeld */
export const fmtW = (w?: number) => (w === undefined ? '' : String(w).replace('.', ','));
