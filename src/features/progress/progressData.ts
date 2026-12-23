import { shortGymName } from '../../domain/gymName';
import { gymDisplayName, isTravel, TRAVEL_GYM } from '../../domain/travel';
import { tr } from '../../i18n';
import { BRAND, CARDIO, GREY, LIGHT_GREY, PEACH, SERIES, TRAINED, WHITE } from '../../domain/palette';
import { fmtNumber } from '../../domain/units';
/**
 * Gemeinsame Daten für den Fortschritt-Bereich: Trainings, Sätze, „Stationen“ (Gerät je Gym bzw. Freihantel),
 * Wochen-Volumen je Muskel (Hauptmuskel voll, Nebenmuskeln halb, links/rechts je Seite halb).
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { all, getMeta } from '../../local/db';
import {
  splitOfDayName,
  strengthTrend,
  type DCardio,
  type ExerciseTrend,
  type TrendStatus,
  type DExercise,
  type DSession,
  type DSet,
  type DStation,
  type Split,
} from '../../domain/dashboard';
import { weekStart } from '../../domain/insights';
import { secondaryOf } from '../../domain/muscles';
import { canonMuscle } from '../../domain/planVolume';
import { splitSide } from '../../domain/exerciseDefaults';
import { matchCatalog } from '../../import/legacyBackup';
import type { BodyweightEntry, Exercise, Gym } from '../../model/types';

/** Station-ID für Freihantel-Übungen (gym-übergreifend) */
export const FREE = (exerciseId: string) => `free:${exerciseId}`;
export const ALL_GYMS = 'all';

/** Ruhige, auf Schwarz gut unterscheidbare Farben */
export const SPLIT_COLOR: Record<Split, string> = { push: BRAND, pull: PEACH, legs: WHITE, other: GREY };
export const CARDIO_COLOR = CARDIO;
export const GYM_COLORS = SERIES;

export interface SessionInfo {
  dayName: string;
  gymName: string;
}

export interface ProgressData {
  sessions: DSession[];
  sets: DSet[];
  stations: DStation[];
  exercises: Map<string, DExercise & Exercise>;
  gyms: Gym[];
  gymColor: (gymId: string) => string;
  gymLabel: (gymId: string) => string;
  sessionInfo: Map<string, SessionInfo>;
  cardio: DCardio[];
  goal: number;
  /** weekStart → Muskel → Arbeitssätze */
  volume: Map<number, Map<string, number>>;
  /** Einzelne Volumen-Beiträge mit Zeitpunkt – für rollierende Zeiträume */
  volumeEntries: { ts: number; muscle: string; v: number }[];
  bodyweights: BodyweightEntry[];
  /** gewählter Gym-Filter (ALL_GYMS, Gym-ID oder TRAVEL_GYM) */
  filter: string;
  /** Kraft-Veränderung je Übung (12 Wochen) – dieselbe Zahl in Überblick, Übungsliste und angehefteten Karten */
  trend: ExerciseTrend[];
  trendOf: Map<string, ExerciseTrend>;
}

export const TREND_COLOR: Record<TrendStatus, string> = { up: TRAINED, flat: GREY, down: LIGHT_GREY };
/** „+13 %“, „−4 %“, „±0 %“ */
export const fmtTrendPct = (t: { pct: number; status: TrendStatus }) =>
  `${t.status === 'up' ? '+' : t.status === 'down' ? '−' : '±'}${fmtNumber(Math.abs(Math.round(t.pct * 100)), 0)} %`;

/** `gymId`: nur Trainings in diesem Gym (Standard: alle). `trainedGyms` nennt immer alle Gyms mit Trainings – für die Auswahl. */
export function useProgressData(gymId: string = ALL_GYMS): (ProgressData & { trainedGyms: Gym[]; travelTrained: boolean }) | undefined {
  return useLiveQuery(async () => {
    const [sessionsAll, setsRaw, machines, exercisesRaw, gyms, days, cardioRaw, bodyweights, goal] = await Promise.all([
      all('sessions'),
      all('sets'),
      all('gymMachines'),
      all('exercises'),
      all('gyms'),
      all('planDays'),
      all('cardio'),
      all('bodyweights'),
      getMeta<number>('weeklyGoal'),
    ]);
    const withSets = new Set(setsRaw.map((s) => s.sessionId));
    // Gyms mit Trainings, zuletzt besuchtes zuerst
    const lastVisit = new Map<string, number>();
    for (const s of sessionsAll) if (withSets.has(s.id)) lastVisit.set(s.gymId, Math.max(lastVisit.get(s.gymId) ?? 0, s.startedAt));
    const trainedGyms = gyms.filter((g) => lastVisit.has(g.id)).sort((a, b) => lastVisit.get(b.id)! - lastVisit.get(a.id)!);
    // „Unterwegs“ hat kein Gym – eigener Filter, sobald es dort ein Training gibt
    const travelTrained = lastVisit.has(TRAVEL_GYM);
    const sessionsRaw = gymId === ALL_GYMS ? sessionsAll : sessionsAll.filter((s) => s.gymId === gymId);
    const exercises = new Map(exercisesRaw.map((e) => [e.id, e as DExercise & Exercise]));
    const dayName = new Map(days.map((d) => [d.id, d.name]));
    const gymName = new Map(gyms.map((g) => [g.id, g.name]));
    const machine = new Map(machines.map((m) => [m.id, m]));

    // Trainings mit mindestens einem Satz
    const setsBySession = new Map<string, typeof setsRaw>();
    for (const s of setsRaw) setsBySession.set(s.sessionId, [...(setsBySession.get(s.sessionId) ?? []), s]);
    const sessions: DSession[] = [];
    const sessionInfo = new Map<string, SessionInfo>();
    for (const s of sessionsRaw) {
      const list = setsBySession.get(s.id);
      if (!list?.length) continue;
      let split = splitOfDayName(s.planDayId ? dayName.get(s.planDayId) : undefined);
      if (split === 'other') {
        // freies Training: häufigster Split der trainierten Übungen
        const count = new Map<Split, number>();
        for (const x of list) {
          const sp = exercises.get(x.exerciseId)?.split;
          if (sp && sp !== 'other') count.set(sp, (count.get(sp) ?? 0) + 1);
        }
        split = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'other';
      }
      sessions.push({ id: s.id, gymId: s.gymId, split, startedAt: s.startedAt });
      sessionInfo.set(s.id, {
        dayName: (s.planDayId && dayName.get(s.planDayId)) || importedTitle(s) || tr('Freies Training'),
        gymName: gymDisplayName(s.gymId, gymName.get(s.gymId)),
      });
    }
    const started = new Map(sessions.map((s) => [s.id, s.startedAt]));
    // unterwegs an fremden Geräten: zählt für Sets/Balance, aber nicht für Kraft-Verläufe (nicht vergleichbar); Free Weights zählen normal
    const travelSessions = new Set(sessions.filter((s) => isTravel(s.gymId)).map((s) => s.id));

    // Stationen: Gerät je Gym, Freihantel über alle Gyms
    const stationOf = (s: (typeof setsRaw)[number]) => {
      const ex = exercises.get(s.exerciseId);
      return ex?.freeWeight || !s.machineId ? FREE(s.exerciseId) : s.machineId;
    };
    const stations = new Map<string, DStation>();
    const sets: DSet[] = [];
    for (const s of setsRaw) {
      if (!started.has(s.sessionId)) continue;
      const id = stationOf(s);
      if (!stations.has(id)) {
        const m = id.startsWith('free:') ? undefined : machine.get(id);
        stations.set(id, {
          id,
          gymId: m?.gymId ?? ALL_GYMS,
          exerciseId: s.exerciseId,
          name: m?.label ?? exercises.get(s.exerciseId)?.name ?? '',
          weightIncrement: m?.weightStepKg ?? 2.5,
        });
      }
      sets.push({
        sessionId: s.sessionId,
        stationId: id,
        weightKg: s.weightKg,
        reps: s.reps,
        isWarmup: s.isWarmup,
        excluded: s.excluded,
        noCompare: travelSessions.has(s.sessionId) && !exercises.get(s.exerciseId)?.freeWeight,
        setIndex: s.setIndex,
        createdAt: s.createdAt,
      });
    }

    // Wochen-Volumen
    const volume = new Map<number, Map<string, number>>();
    const volumeEntries: { ts: number; muscle: string; v: number }[] = [];
    const add = (w: number, m: string, v: number, ts: number) => {
      volumeEntries.push({ ts, muscle: canonMuscle(m), v });
      const row = volume.get(w) ?? new Map<string, number>();
      const k = canonMuscle(m);
      row.set(k, (row.get(k) ?? 0) + v);
      volume.set(w, row);
    };
    for (const s of setsRaw) {
      const ts = started.get(s.sessionId);
      const ex = exercises.get(s.exerciseId);
      if (!ts || !ex || s.isWarmup || s.excluded || ex.type === 'time_distance' || !ex.muscleGroup || ex.muscleGroup === 'Cardio') continue;
      const w = weekStart(ts);
      const f = splitSide(ex.name).side ? 0.5 : 1;
      add(w, ex.muscleGroup, f, ts);
      for (const m of secondaryOf((ex.createdBy && matchCatalog(ex.name)) || ex.id)) add(w, m, f * 0.5, ts);
    }

    const myGymIds = [...new Set(sessions.map((s) => s.gymId))];
    const stationList = [...stations.values()];
    const trend = strengthTrend(sessions, sets, stationList, exercises);
    return {
      trainedGyms,
      travelTrained,
      filter: gymId,
      sessions,
      sets,
      stations: stationList,
      exercises,
      gyms,
      gymColor: (id: string) => (id === ALL_GYMS ? WHITE : GYM_COLORS[Math.max(0, myGymIds.indexOf(id)) % GYM_COLORS.length]),
      gymLabel: (id: string) => {
        const g = gyms.find((x) => x.id === id);
        // ALL_GYMS steht in den Kraft-Linien für Free Weights (gym-übergreifend)
        return id === ALL_GYMS ? tr('Free Weights') : g ? shortGymName(g) : '';
      },
      sessionInfo,
      // Cardio hat kein Gym: bei gewähltem Gym nur Cardio, das in einem Training dort eingetragen wurde
      cardio: cardioRaw.filter((c) => gymId === ALL_GYMS || (c.sessionId && started.has(c.sessionId))).map((c) => ({ date: c.date, durationMin: c.durationMin })),
      goal: goal ?? 3,
      volume,
      volumeEntries,
      bodyweights: bodyweights.sort((a, b) => a.date.localeCompare(b.date)),
      trend,
      trendOf: new Map(trend.map((t) => [t.exerciseId, t])),
    };
  }, [gymId]);
}

/** Aus Hevy/Strong übernommene Trainings: Titel steht vorne in den Notizen („Push Day: …“) */
export function importedTitle(s: { id: string; notes?: string }): string | undefined {
  if (!s.id.startsWith('imp-') || !s.notes) return undefined;
  return s.notes.split(': ')[0].trim() || undefined;
}
