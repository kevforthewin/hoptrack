import { tr } from '../i18n';
/**
 * Auswertungen für das Fortschritt-Dashboard – reine Funktionen ohne DB/React.
 */
import { e1rm } from './metrics';
import type { WorkSet } from './progression';
import type { ExerciseType } from '../model/types';

const DAY = 86400000;

export type Split = 'push' | 'pull' | 'legs' | 'other';
export const SPLITS: Split[] = ['push', 'pull', 'legs', 'other'];
export const SPLIT_LABEL: Record<Split, string> = { push: 'Push', pull: 'Pull', legs: 'Legs', other: tr('Frei') };

/** Trainingstag-Name -> Split ("Push", "Beine", "Legs (A)" …). */
export function splitOfDayName(name?: string): Split {
  const n = (name ?? '').toLowerCase();
  if (/push|drück|brust/.test(n)) return 'push';
  if (/pull|zieh|rücken/.test(n)) return 'pull';
  if (/leg|bein/.test(n)) return 'legs';
  return 'other';
}

export const isoOf = (ts: number) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const startOfDay = (ts: number) => {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

// ---------------------------------------------------------------------------
// Eingabedaten

export interface DSession {
  id: string;
  gymId: string;
  split: Split;
  startedAt: number;
  /** bewusst leichtes Training – zählt nicht für die Entwicklung */
  deload?: boolean;
}
export interface DSet {
  sessionId: string;
  stationId: string;
  weightKg?: number;
  reps?: number;
  durationSec?: number;
  distanceM?: number;
  side?: 'links' | 'rechts';
  isWarmup: boolean;
  excluded?: boolean;
  /** unterwegs an fremden Geräten: zählt als Training, aber nicht für Kraft-Vergleiche */
  noCompare?: boolean;
  setIndex: number;
  createdAt: number;
}
export interface DStation {
  id: string;
  gymId: string;
  exerciseId: string;
  name: string;
  weightIncrement: number;
  weightSteps?: number[];
  startWeight?: number;
  /** Machine Matching: gleicher Schlüssel = gleiches Gerät, auch in anderen Gyms */
  deviceKey?: string;
}
export interface DExercise {
  id: string;
  name: string;
  type: ExerciseType;
}
export interface DCardio {
  date: string;
  durationMin: number;
}

// ---------------------------------------------------------------------------
// 2) Push / Pull / Legs-Balance

export interface SplitStat {
  split: Split;
  sessions: number;
  sets: number;
  share: number; // Anteil an Sätzen 0..1
  lastTs?: number;
  daysSince?: number;
}

export function splitBalance(sessions: DSession[], sets: DSet[], sinceTs: number, now = Date.now()): SplitStat[] {
  const workBySession = new Map<string, number>();
  for (const s of sets) if (!s.isWarmup) workBySession.set(s.sessionId, (workBySession.get(s.sessionId) ?? 0) + 1);
  const res = SPLITS.map((split) => {
    const all = sessions.filter((s) => s.split === split);
    const inWin = all.filter((s) => s.startedAt >= sinceTs);
    const lastTs = all.reduce<number | undefined>((m, s) => (m === undefined || s.startedAt > m ? s.startedAt : m), undefined);
    return {
      split,
      sessions: inWin.length,
      sets: inWin.reduce((a, s) => a + (workBySession.get(s.id) ?? 0), 0),
      share: 0,
      lastTs,
      daysSince: lastTs === undefined ? undefined : Math.floor((startOfDay(now) - startOfDay(lastTs)) / DAY),
    };
  });
  const total = res.reduce((a, r) => a + r.sets, 0);
  for (const r of res) r.share = total ? r.sets / total : 0;
  return res;
}

/** Hinweise bei Ungleichgewicht (nur Push/Pull/Legs). */
export function balanceWarnings(stats: SplitStat[]): string[] {
  const main = stats.filter((s) => s.split !== 'other');
  const total = main.reduce((a, s) => a + s.sets, 0);
  if (!total) return [];
  const out: string[] = [];
  for (const s of main) {
    const share = s.sets / total;
    if (share < 0.2)
      out.push(
        tr('{0}: nur {1} % der Sets', [SPLIT_LABEL[s.split], Math.round(share * 100)]) +
          (s.daysSince !== undefined ? tr(', zuletzt vor {0} Tagen', [s.daysSince]) : tr(', noch nie trainiert')),
      );
    else if (s.daysSince !== undefined && s.daysSince >= 10) out.push(tr('{0}: zuletzt vor {1} Tagen', [SPLIT_LABEL[s.split], s.daysSince]));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Gemeinsame Aufbereitung: Sessions je Station (gewertete Arbeitssätze)

interface StationSession {
  sessionId: string;
  ts: number;
  sets: WorkSet[];
}

function stationSessions(sessions: DSession[], sets: DSet[]): Map<string, StationSession[]> {
  const sessTs = new Map(sessions.map((s) => [s.id, s.startedAt]));
  const tmp = new Map<string, Map<string, DSet[]>>();
  for (const s of sets) {
    if (s.isWarmup || s.excluded || s.noCompare || !sessTs.has(s.sessionId)) continue;
    const st = tmp.get(s.stationId) ?? new Map<string, DSet[]>();
    st.set(s.sessionId, [...(st.get(s.sessionId) ?? []), s]);
    tmp.set(s.stationId, st);
  }
  const out = new Map<string, StationSession[]>();
  for (const [stationId, bySess] of tmp) {
    out.set(
      stationId,
      [...bySess]
        .map(([sessionId, list]) => ({
          sessionId,
          ts: sessTs.get(sessionId)!,
          sets: list.sort((a, b) => a.setIndex - b.setIndex || a.createdAt - b.createdAt).map(({ weightKg, reps }) => ({ weightKg, reps })),
        }))
        .sort((a, b) => a.ts - b.ts),
    );
  }
  return out;
}

// ---------------------------------------------------------------------------
// 4) Fortschrittsquote: bestes e1RM letzte 4 Wochen vs. 4 Wochen davor

export interface ProgressItem {
  stationId: string;
  label: string;
  before: number;
  now: number;
  pct: number;
  unit: 'kg' | 'Reps';
}
export interface ProgressRate {
  up: ProgressItem[];
  flat: ProgressItem[];
  down: ProgressItem[];
}

const sessionScore = (type: ExerciseType, sets: WorkSet[]) => {
  const top = Math.max(0, ...sets.map((s) => s.weightKg ?? 0));
  if (type === 'bodyweight' && top === 0) return { v: Math.max(0, ...sets.map((s) => s.reps ?? 0)), unit: 'Reps' as const };
  return { v: Math.max(0, ...sets.map((s) => e1rm(s.weightKg ?? 0, s.reps ?? 0))), unit: 'kg' as const };
};

export function progressRate(
  sessions: DSession[],
  sets: DSet[],
  stations: DStation[],
  exercises: Map<string, DExercise>,
  include: (station: DStation) => boolean,
  opts: { days?: number; now?: number; threshold?: number } = {},
): ProgressRate {
  const now = opts.now ?? Date.now();
  const days = opts.days ?? 28;
  const thr = opts.threshold ?? 0.01;
  const winFrom = now - days * DAY;
  const prevFrom = winFrom - days * DAY;
  const per = stationSessions(sessions, sets);
  const res: ProgressRate = { up: [], flat: [], down: [] };
  for (const st of stations) {
    const ex = exercises.get(st.exerciseId);
    if (!ex || ex.type === 'time_distance' || !include(st)) continue;
    const hist = per.get(st.id) ?? [];
    const win = hist.filter((h) => h.ts >= winFrom);
    let prev = hist.filter((h) => h.ts >= prevFrom && h.ts < winFrom);
    if (!prev.length) prev = hist.filter((h) => h.ts < winFrom).slice(-1); // sonst letzte Session davor
    if (!win.length || !prev.length) continue;
    const best = (list: StationSession[]) => {
      const scores = list.map((h) => sessionScore(ex.type, h.sets));
      return { v: Math.max(...scores.map((s) => s.v)), unit: scores[0].unit };
    };
    const a = best(prev);
    const b = best(win);
    if (!a.v || a.unit !== b.unit) continue;
    const pct = (b.v - a.v) / a.v;
    const item = { stationId: st.id, label: st.name, before: a.v, now: b.v, pct, unit: b.unit };
    (pct > thr ? res.up : pct < -thr ? res.down : res.flat).push(item);
  }
  res.up.sort((x, y) => y.pct - x.pct);
  res.down.sort((x, y) => x.pct - y.pct);
  res.flat.sort((x, y) => x.label.localeCompare(y.label));
  return res;
}

// ---------------------------------------------------------------------------
// Fortschritt je Übung (gym-übergreifend zusammengefasst)

export interface ExerciseProgress {
  exerciseId: string;
  name: string;
  /** Mittelwert der relativen Veränderung über die Geräte (Gyms) */
  pct: number;
  parts: (ProgressItem & { gymId: string })[];
}
export interface ExerciseProgressRate {
  up: ExerciseProgress[];
  flat: ExerciseProgress[];
  down: ExerciseProgress[];
}

/** Fasst die Fortschrittsquote je Übung zusammen – unabhängig davon, in welchem Gym trainiert wurde. */
export function progressByExercise(rate: ProgressRate, stations: DStation[], exercises: Map<string, DExercise>, threshold = 0.01): ExerciseProgressRate {
  const st = new Map(stations.map((s) => [s.id, s]));
  const groups = new Map<string, ExerciseProgress>();
  for (const it of [...rate.up, ...rate.flat, ...rate.down]) {
    const s = st.get(it.stationId);
    if (!s) continue;
    const g = groups.get(s.exerciseId) ?? { exerciseId: s.exerciseId, name: exercises.get(s.exerciseId)?.name ?? it.label, pct: 0, parts: [] };
    g.parts.push({ ...it, gymId: s.gymId });
    groups.set(s.exerciseId, g);
  }
  const res: ExerciseProgressRate = { up: [], flat: [], down: [] };
  for (const g of groups.values()) {
    g.pct = g.parts.reduce((a, p) => a + p.pct, 0) / g.parts.length;
    (g.pct > threshold ? res.up : g.pct < -threshold ? res.down : res.flat).push(g);
  }
  res.up.sort((a, b) => b.pct - a.pct);
  res.down.sort((a, b) => a.pct - b.pct);
  res.flat.sort((a, b) => a.name.localeCompare(b.name));
  return res;
}
