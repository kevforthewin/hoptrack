/**
 * Entwicklung je Übung und Gerät – eine Quelle für Überblick, Übungsliste und Übungsansicht.
 * Gezeigt werden immer echte Sets („45 kg × 7 → 52,5 kg × 9“), nie Prozente: ein Mittel über Übungen sagt nichts Verlässliches aus.
 * Verglichen wird nur dasselbe Gerät mit sich selbst; per Machine Matching verbundene Geräte zählen als eines.
 */
import type { DExercise, DSession, DSet, DStation } from './dashboard';
import { splitSide, type Side } from './exerciseDefaults';
import { e1rm } from './metrics';
import type { WorkSet } from './progression';

const DAY = 86400000;
/** Ab so vielen Trainings ohne Steigerung „hängt“ eine Übung */
export const STALL_SESSIONS = 3;
/** „Schwächer“ erst, wenn die letzten zwei Trainings beide so weit unter dem Bestwert liegen – Tagesform schwankt um einige Prozent */
export const DROP = 0.025;
/** Was „gerade“ passiert, wird unabhängig vom gewählten Zeitraum an den letzten 12 Wochen gemessen */
const NOW_WEEKS = 12;
/** Länger nicht trainiert → hängt nicht, wird nur gerade nicht gemacht */
const ACTIVE_DAYS = 28;
/** Seitenunterschied, ab dem er erwähnt wird (Schnitt der letzten Trainings) */
export const SIDE_GAP = 0.05;

export type LiftSet = WorkSet & { side?: Side };
export interface LiftPoint {
  sessionId: string;
  stationId: string;
  gymId: string;
  ts: number;
  /** Vergleichswert des besten Sets (geschätztes Maximalgewicht, Reps, km oder Minuten) – nur zum Vergleichen, nie zum Anzeigen */
  v: number;
  top: LiftSet;
  sets: LiftSet[];
  /** besser als alle früheren Trainings an diesem Gerät */
  pr: boolean;
  /** bewusst leichtes Training: erscheint in der Liste, zählt nicht für die Bewertung */
  deload: boolean;
}
/** up = gesteigert, stall = seit mehreren Trainings nicht, down = zuletzt schwächer, flat = gleich, single = noch kein Vergleich */
export type LiftState = 'up' | 'stall' | 'down' | 'flat' | 'single';
export interface Lift {
  exerciseId: string;
  key: string;
  /** unterwegs an fremden Geräten: nur anzeigen, nicht vergleichen */
  comparable: boolean;
  /** alle Trainings an diesem Gerät, älteste zuerst (mit Deload) */
  all: LiftPoint[];
  /** im Zeitraum, ohne Deload */
  pts: LiftPoint[];
  /** bestes Training im Zeitraum */
  peak?: LiftPoint;
  state: LiftState;
  /** Trainings seit der letzten Steigerung (letzte 12 Wochen) */
  since: number;
}

const unitOf = (type: DExercise['type'], sets: LiftSet[]) =>
  type === 'time_distance' ? (sets.some((s) => s.distanceM) ? 'km' : 'min') : sets.some((s) => s.weightKg) ? 'kg' : 'reps';
const valueOf = (unit: string, s: LiftSet) =>
  unit === 'km' ? (s.distanceM ?? 0) / 1000 : unit === 'min' ? (s.durationSec ?? 0) / 60 : unit === 'kg' ? e1rm(s.weightKg ?? 0, s.reps ?? 0) : (s.reps ?? 0);
const best = <T>(list: T[], v: (x: T) => number) => list.reduce((a, b) => (v(b) > v(a) + 1e-9 ? b : a));

export interface LiftInput {
  sessions: DSession[];
  sets: DSet[];
  stations: DStation[];
  exercises: Map<string, DExercise>;
}

/** Alle Geräte je Übung, meisttrainiertes im Zeitraum zuerst. `weeks` leer = gesamter Verlauf. */
export function liftsByExercise(input: LiftInput, opts: { weeks?: number; now?: number } = {}): Map<string, Lift[]> {
  const now = opts.now ?? Date.now();
  const from = opts.weeks ? now - opts.weeks * 7 * DAY : 0;
  const session = new Map(input.sessions.map((s) => [s.id, s]));
  const station = new Map(input.stations.map((s) => [s.id, s]));
  const groups = new Map<string, Map<string, { stationId: string; sets: DSet[] }>>();
  for (const s of input.sets) {
    const st = station.get(s.stationId);
    if (!st || s.isWarmup || s.excluded || !session.has(s.sessionId)) continue;
    const key = `${st.exerciseId}|${s.noCompare ? 'travel' : (st.deviceKey ?? st.id)}`;
    const g = groups.get(key) ?? new Map();
    const row = g.get(s.sessionId) ?? { stationId: st.id, sets: [] };
    row.sets.push(s);
    g.set(s.sessionId, row);
    groups.set(key, g);
  }

  const out = new Map<string, Lift[]>();
  for (const [key, bySession] of groups) {
    const cut = key.indexOf('|');
    const exerciseId = key.slice(0, cut);
    const ex = input.exercises.get(exerciseId);
    if (!ex) continue;
    const comparable = key.slice(cut + 1) !== 'travel';
    const rows = [...bySession]
      .map(([sessionId, r]) => ({
        s: session.get(sessionId)!,
        stationId: r.stationId,
        sets: [...r.sets]
          .sort((a, b) => a.setIndex - b.setIndex || (a.side ?? '').localeCompare(b.side ?? '') || a.createdAt - b.createdAt)
          .map(({ weightKg, reps, durationSec, distanceM, side }): LiftSet => ({ weightKg, reps, durationSec, distanceM, side })),
      }))
      .filter((r) => r.s.startedAt <= now)
      .sort((a, b) => a.s.startedAt - b.s.startedAt);
    if (!rows.length) continue;
    // Einheit des letzten Trainings; früher anders erfasste (z. B. ohne Zusatzgewicht) sind nicht vergleichbar
    const unit = unitOf(ex.type, rows.at(-1)!.sets);
    let top = -Infinity;
    const all: LiftPoint[] = [];
    for (const r of rows) {
      if (unitOf(ex.type, r.sets) !== unit) continue;
      const t = best(r.sets, (x) => valueOf(unit, x));
      const v = valueOf(unit, t);
      if (v <= 0) continue;
      const deload = !!r.s.deload;
      all.push({
        sessionId: r.s.id,
        stationId: r.stationId,
        gymId: r.s.gymId,
        ts: r.s.startedAt,
        v,
        top: t,
        sets: r.sets,
        deload,
        pr: comparable && !deload && top > -Infinity && v > top + 1e-9,
      });
      if (!deload) top = Math.max(top, v);
    }
    if (!all.length) continue;
    const rated = all.filter((p) => !p.deload);
    const pts = rated.filter((p) => p.ts >= from);
    const lift: Lift = { exerciseId, key: key.slice(cut + 1), comparable, all, pts, peak: pts.length ? best(pts, (p) => p.v) : undefined, state: 'single', since: 0 };
    const recent = rated.filter((p) => p.ts >= now - NOW_WEEKS * 7 * DAY);
    if (recent.length) {
      let max = -Infinity;
      let last = 0;
      recent.forEach((p, i) => p.v > max + 1e-9 && ((max = p.v), (last = i)));
      lift.since = recent.length - 1 - last;
      const active = recent.at(-1)!.ts >= now - ACTIVE_DAYS * DAY;
      const weaker = recent.length > 2 && Math.max(...recent.slice(-2).map((p) => p.v)) <= max * (1 - DROP);
      if (comparable && pts.length > 1) lift.state = active && weaker ? 'down' : active && lift.since >= STALL_SESSIONS ? 'stall' : lift.peak!.v > pts[0].v + 1e-9 ? 'up' : 'flat';
    } else if (comparable && pts.length > 1) lift.state = lift.peak!.v > pts[0].v + 1e-9 ? 'up' : 'flat';
    out.set(exerciseId, [...(out.get(exerciseId) ?? []), lift]);
  }
  for (const list of out.values()) list.sort((a, b) => Number(b.comparable) - Number(a.comparable) || b.pts.length - a.pts.length || b.all.at(-1)!.ts - a.all.at(-1)!.ts);
  return out;
}

/** Je Übung das meisttrainierte Gerät, sofern es im Zeitraum etwas zu vergleichen gibt (ohne Cardio und getrennte „(links)/(rechts)“-Einträge) */
export function comparableLifts(byExercise: Map<string, Lift[]>, exercises: Map<string, DExercise>): Lift[] {
  return [...byExercise.values()]
    .map((l) => l[0])
    .filter((l) => {
      const ex = exercises.get(l.exerciseId)!;
      return l.state !== 'single' && ex.type !== 'time_distance' && !splitSide(ex.name).side;
    });
}
export const isStuck = (l: Lift) => l.state === 'stall' || l.state === 'down';
/** Zeitpunkt der letzten Steigerung im Zeitraum – für „Zuletzt gesteigert“ */
export const lastGain = (l: Lift) => {
  let max = l.pts[0]?.v ?? 0;
  let ts = 0;
  for (const p of l.pts) if (p.v > max + 1e-9) ((max = p.v), (ts = p.ts));
  return ts;
};

/** Hinkt eine Seite dauerhaft hinterher? Nur wenn es in den letzten Trainings immer dieselbe war und der Abstand nicht mehr Tagesform ist. */
export function sideGap(l: Lift): { weak: Side; links: LiftSet; rechts: LiftSet } | undefined {
  const rows = l.pts
    .map((p) => {
      const of = (side: Side) => p.sets.filter((s) => s.side === side);
      const L = of('links');
      const R = of('rechts');
      if (!L.length || !R.length) return undefined;
      const val = (s: LiftSet) => (L.concat(R).some((x) => x.weightKg) ? e1rm(s.weightKg ?? 0, s.reps ?? 0) : (s.reps ?? 0));
      const links = best(L, val);
      const rechts = best(R, val);
      const hi = Math.max(val(links), val(rechts));
      return hi > 0 ? { links, rechts, d: (val(links) - val(rechts)) / hi } : undefined;
    })
    .filter((x) => !!x)
    .slice(-3);
  if (rows.length < 2) return undefined;
  const same = rows.every((r) => r.d < 0) || rows.every((r) => r.d > 0);
  if (!same || Math.abs(rows.reduce((a, r) => a + r.d, 0) / rows.length) < SIDE_GAP) return undefined;
  const last = rows.at(-1)!;
  return { weak: last.d < 0 ? 'links' : 'rechts', links: last.links, rechts: last.rechts };
}
