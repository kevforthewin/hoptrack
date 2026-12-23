import { tr } from '../i18n';
import { LOCALE } from '../i18n';
import type { ExerciseType } from '../model/types';

/** Ein Arbeitssatz (ohne Warmup) – DB-unabhängig. */
export interface WorkSet {
  weightKg?: number;
  reps?: number;
  /** optional: Reps, die noch drin gewesen wären (0 = am Limit) */
  rir?: number;
  durationSec?: number;
  distanceM?: number;
}

export interface SessionHistory {
  date: number;
  sets: WorkSet[];
}

export interface Prescription {
  sets: number;
  repMin: number;
  repMax: number;
  targetDurationSec?: number;
  targetDistanceM?: number;
}

export interface TargetInput {
  type: ExerciseType;
  prescription: Prescription;
  /** Gewichtssprung des Geräts in kg. */
  increment: number;
  /** Optional: Schritt abhängig vom Gewicht (z. B. kleinere Schritte bei leichten Isolationsübungen) */
  incrementAt?: (weightKg: number) => number;
  /** Einstellbare Gewichte am Gerät (optional). Haben Vorrang vor `increment`. */
  steps?: number[];
  startWeight?: number;
  /** Progress an anderen Geräten seit dem letzten Training hier (strength.ts); `step` = einstellbare Stufe */
  carry?: { factor: number; from: string; step: (weightKg: number) => number };
  /** an einem anderen Gerät gerade stärker geworden: Gleichstand hier ist keine Stagnation */
  growing?: boolean;
  /** Gegengewicht (unterstützte Klimmzüge): weniger Gewicht = schwerer */
  assisted?: boolean;
  /** Vergangene Sessions an DIESER Station, älteste zuerst. */
  history: SessionHistory[];
  /** Anteil der Steigerung bei Zeit/Distanz (Default 5 %). */
  enduranceStep?: number;
}

export type TargetReason = 'first' | 'increase' | 'repeat' | 'deload' | 'carry';

export interface Target {
  reason: TargetReason;
  message: string;
  sets: WorkSet[];
}

export const STAGNATION_SESSIONS = 3;
export const DELOAD_FACTOR = 0.9;
/** höchstens so viel mehr auf einmal (ACSM: 2–10 %); eine Gewichtsstufe geht immer */
export const MAX_INCREASE = 0.1;
/** so viele Reps bleiben bei einem berechneten Ziel in Reserve */
const RESERVE = 1;

const fix = (n: number) => Math.round(n * 1000) / 1000;

export function roundToIncrement(value: number, increment: number): number {
  if (increment <= 0) return fix(value);
  return fix(Math.round(value / increment) * increment);
}

/** Nächstes einstellbares Gewicht über `w` (Stufen, sonst +Inkrement). */
export function stepUp(w: number, increment: number, steps?: number[]): number {
  if (steps?.length) {
    const next = [...steps].sort((a, b) => a - b).find((x) => x > w + 1e-9);
    if (next !== undefined) return fix(next);
  }
  return fix(w + (increment > 0 ? increment : 1));
}

/** Vorheriges einstellbares Gewicht unter `w`. */
export function stepDown(w: number, increment: number, steps?: number[]): number {
  if (steps?.length) {
    const prev = [...steps].sort((a, b) => b - a).find((x) => x < w - 1e-9);
    if (prev !== undefined) return fix(prev);
  }
  return Math.max(0, fix(w - (increment > 0 ? increment : 1)));
}

/** Größtes einstellbares Gewicht <= value. */
export function floorToStep(value: number, increment: number, steps?: number[]): number {
  if (steps?.length) {
    const below = [...steps].sort((a, b) => b - a).find((x) => x <= value + 1e-9);
    return fix(below ?? Math.min(...steps));
  }
  return floorToIncrement(value, increment);
}

export function floorToIncrement(value: number, increment: number): number {
  if (increment <= 0) return fix(value);
  return fix(Math.floor(fix(value / increment)) * increment);
}

const fmtKg = (kg: number) => `${kg.toLocaleString(LOCALE)} kg`;

export function topWeight(sets: WorkSet[]): number {
  return sets.reduce((m, s) => Math.max(m, s.weightKg ?? 0), 0);
}

/** Summe der Reps aller Sätze mit dem Top-Gewicht. */
export function repsAtTop(sets: WorkSet[], maxSets = Infinity): number {
  const top = topWeight(sets);
  return sets
    .filter((s) => (s.weightKg ?? 0) === top)
    .slice(0, maxSets)
    .reduce((a, s) => a + (s.reps ?? 0), 0);
}

function repeat<T>(n: number, f: (i: number) => T): T[] {
  return Array.from({ length: Math.max(1, n) }, (_, i) => f(i));
}

/** So viele Reps gibt ein geschafftes Set bei einem anderen Gewicht her (Epley) */
const repsWith = (s: WorkSet, weightKg: number) => fix(((s.weightKg ?? 0) * (30 + Math.min(s.reps ?? 0, 20))) / weightKg - 30);

/**
 * Nach einem Set an einem neuen Gerät: Gewicht und Reps für das nächste aus dem, was gerade ging (APRE-Prinzip:
 * die geschafften Reps bestimmen das nächste Gewicht). Passt das Gewicht schon, bleibt es.
 */
export function nextAfterTest(done: WorkSet, p: Prescription, step: (weightKg: number) => number, steps?: number[]): WorkSet {
  const w = done.weightKg ?? 0;
  const goal = Math.round((p.repMin + p.repMax) / 2);
  const reps = done.reps ?? 0;
  if (!(w > 0) || (reps >= p.repMin && reps <= p.repMax)) return { weightKg: done.weightKg, reps: Math.max(1, reps) };
  const ideal = (w * (30 + Math.min(reps, 20))) / (30 + goal + RESERVE);
  const by = step(w);
  const kg = steps?.length ? floorToStep(ideal, by, steps) : fix(w + Math.floor(fix((ideal - w) / by)) * by);
  if (!(kg > 0)) return { weightKg: w, reps: Math.max(1, reps) };
  return { weightKg: kg, reps: Math.max(1, Math.min(p.repMax, Math.floor(repsWith(done, kg)) - RESERVE)) };
}

export function computeTarget(input: TargetInput): Target {
  const history = input.history.filter((h) => h.sets.length > 0);
  if (input.type === 'time_distance') return enduranceTarget(input, history);
  if (input.assisted && history.length) return assistedTarget(input, history.at(-1)!);
  const last = history.at(-1);
  const target = strengthTarget(input, history);
  return (last && input.carry && input.type === 'weight_reps' && carried(input, last, target)) || target;
}

/**
 * Progress aus einem anderen Gym: Ziel um den Zuwachs dort anheben – erst auf die nächste einstellbare Stufe darunter.
 * Reicht es nicht für mehr Gewicht, gibt es mehr Reps; über der Rep-Range dann doch die nächste Stufe mit entsprechend weniger Reps.
 * Nur wenn das wirklich mehr ist als das normale Ziel.
 */
function carried(input: TargetInput, last: SessionHistory, target: Target): Target | undefined {
  const { prescription: p, steps } = input;
  const { factor, from, step } = input.carry!;
  const top = topWeight(last.sets);
  const done = last.sets.filter((s) => (s.weightKg ?? 0) === top).map((s) => Math.floor(s.reps ?? 0));
  // letztes Mal schon zu schwer: erst hier die Reps schaffen
  if (!(top > 0) || Math.min(...done.slice(0, p.sets)) < p.repMin) return undefined;
  const up = target.reason === 'increase';
  const base = up ? target.sets[0].weightKg! : top;
  const reps = repeat(p.sets, (i) => (up ? target.sets[i].reps! : Math.min(p.repMax, done[i] ?? done.at(-1)!)));
  // bleibt es beim Gewicht, kommt der Zuwachs auf die heute ohnehin fälligen Reps obendrauf
  const due = target.reason === 'repeat' ? target.sets.map((s) => s.reps!) : reps;
  // so viele Reps gibt der Zuwachs bei Gewicht `w` her (Epley)
  const repsAt = (w: number) => due.map((r) => Math.floor(fix(((30 + r) * factor * base) / w - 30)));
  const by = step(base);
  let weightKg = steps?.length ? Math.max(base, floorToStep(base * factor, by, steps)) : fix(base + Math.floor(fix((base * factor - base) / by)) * by);
  let next = reps;
  if (weightKg === base) {
    const heavier = stepUp(base, by, steps);
    const same = repsAt(base);
    if (Math.max(...same) > p.repMax && Math.min(...repsAt(heavier)) >= p.repMin) {
      weightKg = heavier;
      next = repsAt(heavier);
    } else next = same.map((r) => Math.min(p.repMax, r));
  }
  const goal = target.reason === 'deload' ? { weightKg: base, sum: Infinity } : { weightKg: target.sets[0].weightKg!, sum: target.sets.reduce((a, s) => a + (s.reps ?? 0), 0) };
  if (weightKg < goal.weightKg || (weightKg === goal.weightKg && next.reduce((a, r) => a + r, 0) <= goal.sum)) return undefined;
  return {
    reason: 'carry',
    message: weightKg > top ? tr('+{0} dank Progress {1}', [fmtKg(fix(weightKg - top)), from]) : tr('Mehr Reps dank Progress {0}', [from]),
    sets: next.map((r) => ({ weightKg, reps: r })),
  };
}

/** Stagnation: letzte N Sessions gleiches Top-Gewicht und keine Verbesserung der Reps */
function stagnates(history: SessionHistory[], p: Prescription): boolean {
  const recent = history.slice(-STAGNATION_SESSIONS);
  const top = topWeight(recent.at(-1)?.sets ?? []);
  if (recent.length < STAGNATION_SESSIONS || !(top > 0)) return false;
  const reps = recent.map((h) => repsAtTop(h.sets, p.sets));
  return recent.every((h) => topWeight(h.sets) === top) && reps.every((r, i) => i === 0 || r <= reps[i - 1]);
}

/** Läuft gerade der Weg zurück nach einem leichteren Training wegen Stagnation? Dann das Training davor (altes Gewicht). */
function rebuildFrom(history: SessionHistory[], p: Prescription): SessionHistory | undefined {
  for (let k = history.length - 1; k >= Math.max(STAGNATION_SESSIONS, history.length - 4); k--) {
    const before = history[k - 1];
    const full = topWeight(before.sets);
    if (!stagnates(history.slice(0, k), p)) continue;
    // seitdem durchgehend leichter: noch nicht wieder angekommen
    return history.slice(k).every((h) => topWeight(h.sets) < full) ? before : undefined;
  }
  return undefined;
}

/** Gegengewicht: weniger ist schwerer. Alle Reps geschafft → eine Stufe weniger Hilfe, sonst gleiche Hilfe und mehr Reps. */
function assistedTarget(input: TargetInput, last: SessionHistory): Target {
  const { prescription: p, steps } = input;
  const help = Math.min(...last.sets.map((s) => s.weightKg ?? 0));
  const at = last.sets.filter((s) => (s.weightKg ?? 0) === help);
  const done = repeat(p.sets, (i) => at[i]?.reps ?? 0);
  const next = help > 0 ? stepDown(help, input.increment, steps) : 0;
  if (next < help && done.reduce((a, r) => a + Math.max(0, p.repMax - r), 0) <= (p.sets >= 2 ? 1 : 0) && !at.some((s) => s.rir === 0))
    return {
      reason: 'increase',
      message: tr('Letztes Mal geschafft: heute {0} weniger Unterstützung', [fmtKg(fix(help - next))]),
      sets: repeat(p.sets, () => ({ weightKg: next, reps: p.repMin })),
    };
  let add = p.sets >= 3 ? 2 : 1;
  return {
    reason: 'repeat',
    message: tr('Gleiche Unterstützung ({0}), insgesamt 1–2 Reps mehr (bis {1} je Set).', [fmtKg(help), p.repMax]),
    sets: repeat(p.sets, (i) => {
      const r = Math.ceil(at[i]?.reps ?? at.at(-1)?.reps ?? p.repMin);
      const more = r < p.repMax && add > 0;
      if (more) add--;
      return { weightKg: help, reps: Math.min(p.repMax, more ? r + 1 : r) };
    }),
  };
}

function strengthTarget(input: TargetInput, history: SessionHistory[]): Target {
  const { prescription: p, increment, type, steps } = input;
  const last = history.at(-1);
  const inc = (w: number) => input.incrementAt?.(w) ?? increment;

  if (!last) {
    const w = input.startWeight ?? (type === 'bodyweight' ? 0 : undefined);
    return {
      reason: 'first',
      message:
        w === undefined
          ? tr('Erstes Training: Gewicht so wählen, dass {0}–{1} Reps sauber gehen.', [p.repMin, p.repMax])
          : tr('Erstes Training: {0}×{1} mit {2}.', [p.sets, p.repMin, fmtKg(w)]),
      sets: repeat(p.sets, () => ({ weightKg: w, reps: p.repMin })),
    };
  }

  const top = topWeight(last.sets);
  const topSets = last.sets.filter((s) => (s.weightKg ?? 0) === top);
  // Bewertet werden die geplanten Sätze – Zusatzsätze (z. B. ein 4. Satz) blockieren keine Steigerung.
  // Wer seine Sätze mit verschiedenen Gewichten macht (60/55/50), wird an allen gemessen.
  // Steigern, wenn alle geplanten Sätze repMax erreichen – bei mehreren Sätzen darf genau einer um 1 Wdh. fehlen (z. B. 12/12/11).
  // „Reps noch drin“ (freiwillige Angabe) zählen mit, eine bleibt Reserve.
  const planned = (topSets.length >= p.sets ? topSets : last.sets).slice(0, p.sets);
  const could = (s: WorkSet) => (s.reps ?? 0) + Math.max(0, (s.rir ?? 0) - RESERVE);
  const missing = planned.reduce((a, s) => a + Math.max(0, p.repMax - could(s)), 0);
  const allAtMax = planned.length >= p.sets && missing <= (p.sets >= 2 ? 1 : 0);

  // am Limit geschafft (0 Reps drin): Gewicht halten, erst steigern, wenn es sich sicher anfühlt
  if (allAtMax && planned.some((s) => s.rir === 0)) {
    return {
      reason: 'repeat',
      message: tr('Letztes Mal geschafft, aber am Limit – nochmal {0}, dann steigern.', [fmtKg(top)]),
      sets: repeat(p.sets, () => ({ weightKg: top, reps: p.repMax })),
    };
  }

  if (allAtMax) {
    // Wie viel mehr, entscheiden die geschafften Reps: eine Stufe immer, weitere nur bis +10 % und wenn dort alle Sätze die Rep-Range erreichen
    const repsAt = (w: number) => planned.map((s) => Math.floor(repsWith({ ...s, reps: could(s) }, w)) - RESERVE);
    let next = stepUp(top, inc(top), steps);
    for (let w = stepUp(next, inc(next), steps); top > 0 && w <= top * (1 + MAX_INCREASE) + 1e-9 && Math.min(...repsAt(w)) >= p.repMin; w = stepUp(w, inc(w), steps)) next = w;
    const reps = top > 0 ? repsAt(next).map((r) => Math.max(p.repMin, Math.min(p.repMax, r))) : repeat(p.sets, () => p.repMin);
    const jump = fix(next - top);
    const bw = type === 'bodyweight' && top === 0;
    return {
      reason: 'increase',
      message: bw ? tr('Letztes Mal geschafft: heute mit {0} Zusatzgewicht', [fmtKg(next)]) : tr('Letztes Mal geschafft: heute +{0}', [fmtKg(jump)]),
      sets: reps.map((r) => ({ weightKg: next, reps: r })),
    };
  }

  // Nach einem leichteren Neustart jedes Training eine Stufe zurück: die alte Leistung ist belegt, dafür braucht es keine Rep-für-Rep-Steigerung
  const old = rebuildFrom(history, p);
  if (old && !input.growing && planned.length >= p.sets && planned.every((s) => (s.reps ?? 0) >= p.repMin)) {
    const full = topWeight(old.sets);
    const next = Math.min(full, stepUp(top, inc(top), steps));
    return {
      reason: 'increase',
      message: next < full ? tr('Zurück zu deinen {0}: heute {1}', [fmtKg(full), fmtKg(next)]) : tr('Wieder bei deinen {0}', [fmtKg(full)]),
      sets: repeat(p.sets, () => ({ weightKg: next, reps: p.repMin })),
    };
  }

  if (stagnates(history, p) && !input.growing) {
    const deload = floorToStep(top * DELOAD_FACTOR, inc(top * DELOAD_FACTOR), steps);
    const w = deload < top ? deload : stepDown(top, inc(top), steps);
    return {
      reason: 'deload',
      message: tr('{0}× keine Steigerung bei {1} – heute leichter mit {2}, dann zurück.', [STAGNATION_SESSIONS, fmtKg(top), fmtKg(w)]),
      sets: repeat(p.sets, () => ({ weightKg: w, reps: p.repMin })),
    };
  }

  // Gleiches Gewicht: insgesamt 1–2 Wdh. mehr als letztes Mal (ab 3 Sätzen 2), je Satz höchstens +1, von vorne verteilt (dort ist man noch frisch)
  const reps = repeat(p.sets, (i) => Math.min(p.repMax, Math.ceil(topSets[i]?.reps ?? topSets.at(-1)?.reps ?? p.repMin)));
  let add = p.sets >= 3 ? 2 : 1;
  for (let i = 0; i < reps.length && add > 0; i++) {
    if (reps[i] < p.repMax) {
      reps[i]++; // höchstens +1 je Satz
      add--;
    }
  }
  const sets = reps.map((r) => ({ weightKg: top, reps: r }));
  return {
    reason: 'repeat',
    message:
      top === 0 && type === 'bodyweight'
        ? tr('Körpergewicht, insgesamt 1–2 Reps mehr (bis {0} je Set).', [p.repMax])
        : tr('Gleiches Gewicht ({0}), insgesamt 1–2 Reps mehr (bis {1} je Set).', [fmtKg(top), p.repMax]),
    sets,
  };
}

function bestEnduranceSet(sets: WorkSet[]): WorkSet {
  return sets.reduce((best, s) => {
    const bd = best.distanceM ?? 0;
    const sd = s.distanceM ?? 0;
    if (sd !== bd) return sd > bd ? s : best;
    return (s.durationSec ?? 0) > (best.durationSec ?? 0) ? s : best;
  }, sets[0]);
}

function enduranceTarget(input: TargetInput, history: SessionHistory[]): Target {
  const { prescription: p } = input;
  const step = input.enduranceStep ?? 0.05;
  const last = history.at(-1);
  const planned: WorkSet = { durationSec: p.targetDurationSec, distanceM: p.targetDistanceM };

  if (!last) {
    return {
      reason: 'first',
      message: tr('Erstes Training: Basiswert setzen.'),
      sets: repeat(p.sets, () => ({ ...planned })),
    };
  }

  const best = bestEnduranceSet(last.sets);
  const hasDistance = (best.distanceM ?? 0) > 0;

  const missedPlan =
    (p.targetDistanceM !== undefined && (best.distanceM ?? 0) < p.targetDistanceM) ||
    (p.targetDistanceM === undefined && p.targetDurationSec !== undefined && (best.durationSec ?? 0) < p.targetDurationSec);
  if (missedPlan) {
    return {
      reason: 'repeat',
      message: tr('Planziel noch nicht erreicht – gleiches Ziel nochmal.'),
      sets: repeat(p.sets, () => ({ ...planned })),
    };
  }

  if (hasDistance) {
    const distanceM = Math.ceil(((best.distanceM ?? 0) * (1 + step)) / 10) * 10;
    return {
      reason: 'increase',
      message: `+${Math.round(step * 100)} % Distanz in gleicher Zeit.`,
      sets: repeat(p.sets, () => ({ durationSec: best.durationSec, distanceM })),
    };
  }
  const durationSec = Math.ceil(((best.durationSec ?? 0) * (1 + step)) / 5) * 5;
  return {
    reason: 'increase',
    message: `+${Math.round(step * 100)} % Dauer.`,
    sets: repeat(p.sets, () => ({ durationSec })),
  };
}
