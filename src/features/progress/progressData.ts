import { shortGymName } from '../../domain/gymName';
import { isTravel, TRAVEL_GYM, travelName } from '../../domain/travel';
import { tr } from '../../i18n';
/**
 * Gemeinsame Daten für den Fortschritt-Bereich: Trainings, Sätze, „Stationen“ (Gerät je Gym bzw. Freihantel),
 * Wochen-Volumen je Muskel (Hauptmuskel voll, Nebenmuskeln halb, links/rechts je Seite halb).
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { all, getMeta } from '../../local/db';
import { splitOfDayName, type DCardio, type DExercise, type DSession, type DSet, type DStation, type Split } from '../../domain/dashboard';
import { deviceKeys } from '../../local/queries';
import { comparableLifts, liftsByExercise, type Lift } from '../../domain/lifts';
import type { VolumeEntry } from '../../domain/weeks';
import { secondaryOf } from '../../domain/muscles';
import { canonMuscle } from '../../domain/planVolume';
import { splitSide } from '../../domain/exerciseDefaults';
import { matchCatalog } from '../../import/legacyBackup';
import type { BodyweightEntry, Exercise, Gym } from '../../model/types';

/** Station-ID für Freihantel-Übungen (gym-übergreifend) */
export const FREE = (exerciseId: string) => `free:${exerciseId}`;
export const ALL_GYMS = 'all';

export interface ProgressData {
  sessions: DSession[];
  sets: DSet[];
  stations: DStation[];
  exercises: Map<string, DExercise & Exercise>;
  gyms: Gym[];
  gymLabel: (gymId: string) => string;
  cardio: DCardio[];
  goal: number;
  /** Working Sets je Muskel mit Zeitpunkt und Übung (Synergisten halb, links/rechts je halb) */
  volume: VolumeEntry[];
  bodyweights: BodyweightEntry[];
  /** gewählter Gym-Filter (ALL_GYMS, Gym-ID oder TRAVEL_GYM) */
  filter: string;
  /** alle Geräte je Übung, meisttrainiertes zuerst – Quelle für Überblick, Liste und Übungsansicht */
  liftsOf: Map<string, Lift[]>;
  /** je Übung das Hauptgerät, sofern es etwas zu vergleichen gibt */
  lifts: Lift[];
}

/** `gymId`: nur Trainings in diesem Gym (Standard: alle). `trainedGyms` nennt immer alle Gyms mit Trainings – für die Auswahl. */
export function useProgressData(gymId: string = ALL_GYMS, weeks?: number): (ProgressData & { trainedGyms: Gym[]; travelTrained: boolean }) | undefined {
  return useLiveQuery(async () => {
    const [sessionsAll, setsRaw, machines, exercisesRaw, gyms, days, cardioRaw, bodyweights, goal, keys] = await Promise.all([
      all('sessions'),
      all('sets'),
      all('gymMachines'),
      all('exercises'),
      all('gyms'),
      all('planDays'),
      all('cardio'),
      all('bodyweights'),
      getMeta<number>('weeklyGoal'),
      deviceKeys(),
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
    const machine = new Map(machines.map((m) => [m.id, m]));

    // Trainings mit mindestens einem Satz
    const setsBySession = new Map<string, typeof setsRaw>();
    for (const s of setsRaw) setsBySession.set(s.sessionId, [...(setsBySession.get(s.sessionId) ?? []), s]);
    const sessions: DSession[] = [];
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
      sessions.push({ id: s.id, gymId: s.gymId, split, startedAt: s.startedAt, deload: s.deload });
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
          deviceKey: m && keys.get(m.id),
        });
      }
      sets.push({
        sessionId: s.sessionId,
        stationId: id,
        weightKg: s.weightKg,
        reps: s.reps,
        durationSec: s.durationSec,
        distanceM: s.distanceM,
        side: s.side,
        isWarmup: s.isWarmup,
        excluded: s.excluded,
        noCompare: travelSessions.has(s.sessionId) && !exercises.get(s.exerciseId)?.freeWeight,
        setIndex: s.setIndex,
        createdAt: s.createdAt,
      });
    }

    const volume: VolumeEntry[] = [];
    for (const s of setsRaw) {
      const ts = started.get(s.sessionId);
      const ex = exercises.get(s.exerciseId);
      if (!ts || !ex || s.isWarmup || s.excluded || ex.type === 'time_distance' || !ex.muscleGroup || ex.muscleGroup === 'Cardio') continue;
      const add = (m: string, v: number) => volume.push({ ts, muscle: canonMuscle(m), v, exerciseId: s.exerciseId });
      const f = s.side || splitSide(ex.name).side ? 0.5 : 1;
      add(ex.muscleGroup, f);
      for (const m of secondaryOf((ex.createdBy && matchCatalog(ex.name)) || ex.id)) add(m, f * 0.5);
    }

    const stationList = [...stations.values()];
    const liftsOf = liftsByExercise({ sessions, sets, stations: stationList, exercises }, { weeks });
    return {
      trainedGyms,
      travelTrained,
      filter: gymId,
      sessions,
      sets,
      stations: stationList,
      exercises,
      gyms,
      gymLabel: (id: string) => {
        const g = gyms.find((x) => x.id === id);
        // ALL_GYMS steht für Free Weights (gym-übergreifend)
        return id === ALL_GYMS ? tr('Free Weights') : isTravel(id) ? travelName() : g ? shortGymName(g) : '';
      },
      // Cardio hat kein Gym: bei gewähltem Gym nur Cardio, das in einem Training dort eingetragen wurde
      cardio: cardioRaw.filter((c) => gymId === ALL_GYMS || (c.sessionId && started.has(c.sessionId))).map((c) => ({ date: c.date, durationMin: c.durationMin })),
      goal: goal ?? 3,
      volume,
      bodyweights: bodyweights.sort((a, b) => a.date.localeCompare(b.date)),
      liftsOf,
      lifts: comparableLifts(liftsOf, exercises),
    };
  }, [gymId, weeks]);
}

/** Aus Hevy/Strong übernommene Trainings: Titel steht vorne in den Notizen („Push Day: …“) */
export function importedTitle(s: { id: string; notes?: string }): string | undefined {
  if (!s.id.startsWith('imp-') || !s.notes) return undefined;
  return s.notes.split(': ')[0].trim() || undefined;
}
