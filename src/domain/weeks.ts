/** Regelmäßigkeit und Muskel-Versorgung im Fortschritt, je Kalenderwoche. Reine Funktionen. */
import { addWeeks, weekStart } from './insights';
import { isMinor, MUSCLE_ORDER, rangeOf } from './planVolume';

export interface WeekStat {
  start: number;
  sessions: number;
  cardio: boolean;
  current: boolean;
  /** vor dem ersten Training */
  before: boolean;
}

/** Die letzten `weeks` Kalenderwochen (leer = seit dem ersten Training), laufende zuletzt */
export function weekStats(sessions: number[], cardioDates: string[], opts: { weeks?: number; now?: number } = {}): WeekStat[] {
  const cur = weekStart(opts.now ?? Date.now());
  const first = sessions.length ? weekStart(Math.min(...sessions)) : cur;
  const count = new Map<number, number>();
  for (const ts of sessions) count.set(weekStart(ts), (count.get(weekStart(ts)) ?? 0) + 1);
  const cardio = new Set(cardioDates.map((d) => weekStart(new Date(`${d}T12:00:00`).getTime())));
  const out: WeekStat[] = [];
  for (let i = 0; opts.weeks ? i < opts.weeks : i === 0 || addWeeks(cur, -i) >= first; i++) {
    const start = addWeeks(cur, -i);
    out.unshift({ start, sessions: count.get(start) ?? 0, cardio: cardio.has(start), current: i === 0, before: start < first });
  }
  return out;
}

/** Wochen mit erreichtem Ziel. Die laufende Woche und die (meist angebrochene) allererste zählen nur, wenn das Ziel schon geschafft ist. */
export function weeksInGoal(weeks: WeekStat[], goal: number, firstSession: number): { hit: number; of: number } {
  const first = weekStart(firstSession);
  const rated = weeks.filter((w) => !w.before && (w.sessions >= goal || (!w.current && w.start !== first)));
  return { hit: rated.filter((w) => w.sessions >= goal).length, of: rated.length };
}

export interface VolumeEntry {
  ts: number;
  muscle: string;
  v: number;
  exerciseId: string;
}
export interface MuscleSupply {
  muscle: string;
  /** Sets pro Woche im Schnitt, gerundet wie angezeigt */
  sets: number;
  min: number;
  enough: boolean;
  /** Übungen, die darauf einzahlen, meiste Sets zuerst */
  from: { exerciseId: string; sets: number }[];
}

/** Sets pro Woche je Muskel im Schnitt der letzten 4 abgeschlossenen Wochen – am Anfang so viele, wie es gibt; ohne volle Woche nichts */
export function muscleSupply(entries: VolumeEntry[], firstSession: number, now = Date.now()): { muscles: MuscleSupply[]; weeks: number } | undefined {
  const cur = weekStart(now);
  const first = weekStart(firstSession);
  let weeks = [1, 2, 3, 4].map((i) => addWeeks(cur, -i)).filter((w) => w >= first);
  // die allererste Woche ist meist angebrochen
  if (weeks.length > 1) weeks = weeks.filter((w) => w !== first);
  if (!weeks.length) return undefined;
  const from = weeks.at(-1)!;
  const by = new Map<string, Map<string, number>>();
  for (const e of entries) {
    if (e.ts < from || e.ts >= cur) continue;
    const m = by.get(e.muscle) ?? new Map<string, number>();
    m.set(e.exerciseId, (m.get(e.exerciseId) ?? 0) + e.v / weeks.length);
    by.set(e.muscle, m);
  }
  const muscles = MUSCLE_ORDER.filter((m) => by.has(m) || !isMinor(m)).map((muscle) => {
    const list = [...(by.get(muscle) ?? [])].map(([exerciseId, sets]) => ({ exerciseId, sets })).sort((a, b) => b.sets - a.sets);
    const sets = Math.round(list.reduce((a, x) => a + x.sets, 0));
    const { min } = rangeOf(muscle);
    return { muscle, sets, min, enough: sets >= min, from: list };
  });
  return { muscles, weeks: weeks.length };
}
/** Was zu kurz kommt, größte Lücke zuerst */
export const lacking = (muscles: MuscleSupply[]) => muscles.filter((m) => !m.enough).sort((a, b) => a.sets / a.min - b.sets / b.min);
