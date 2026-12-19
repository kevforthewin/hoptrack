import { tr } from '../i18n';
/**
 * Historie in drei Ebenen – der Kern des Produkts.
 *
 * ① machine   – genau dieses Gerät in diesem Gym
 * ② model     – gleiches Gerät in anderen Gyms (von dir verknüpft, früher: gleiches Herstellermodell) – vergleichbare Gewichte
 * ③ exercise  – gleiche Übung, egal welches Gerät (nur Orientierung)
 *
 * Freihantel/Körpergewicht: Gewichte sind überall gleich → Ebene „free“ (über alle Gyms, gilt wie ①).
 */
import type { SessionHistory, WorkSet } from './progression';

export type HistoryLevel = 'machine' | 'model' | 'exercise' | 'free';

export interface HistMachine {
  id: string;
  gymId: string;
  exerciseId: string;
  modelId?: string;
  /** Gerät-Schlüssel: gleiche Schlüssel = gleiches Gerät (eigene Verknüpfung, sonst Herstellermodell) */
  deviceKey?: string;
}

export interface HistSet extends WorkSet {
  sessionId: string;
  machineId?: string;
  exerciseId: string;
  date: number;
  setIndex: number;
  side?: 'links' | 'rechts';
  /** aus einem Training „Unterwegs“: Geräte-Werte nicht vergleichbar */
  travel?: boolean;
  /** Aufwärm- und „zählt nicht“-Sätze werden vorher herausgefiltert */
}

export interface LeveledHistory {
  level: HistoryLevel;
  /** Sessions, älteste zuerst */
  sessions: (SessionHistory & { sessionId: string; machineId?: string; gymId?: string })[];
}

export const LEVEL_LABEL: Record<HistoryLevel, string> = {
  machine: tr('dieses Gerät'),
  model: tr('Matched · anderes Gym'),
  exercise: tr('Übung allgemein'),
  free: tr('Free Weights · alle Gyms'),
};

/** Ob Werte der Ebene als Ziel/Vorbefüllung taugen (Gewichte vergleichbar). */
export const LEVEL_COMPARABLE: Record<HistoryLevel, boolean> = { machine: true, model: true, exercise: false, free: true };

/** Schlüssel ohne eigene Verknüpfung: Herstellermodell (bestehende Zuordnungen bleiben vergleichbar) */
export const deviceKeyOf = (m?: { modelId?: string; deviceKey?: string }) => m?.deviceKey ?? (m?.modelId ? `model:${m.modelId}` : undefined);

function group(sets: HistSet[], machines: Map<string, HistMachine>): LeveledHistory['sessions'] {
  const by = new Map<string, HistSet[]>();
  for (const s of sets) {
    const k = `${s.sessionId}|${s.machineId ?? ''}`;
    by.set(k, [...(by.get(k) ?? []), s]);
  }
  return [...by.values()]
    .map((list) => {
      list.sort((a, b) => a.setIndex - b.setIndex);
      const m = list[0].machineId ? machines.get(list[0].machineId) : undefined;
      return {
        sessionId: list[0].sessionId,
        machineId: list[0].machineId,
        gymId: m?.gymId,
        date: Math.min(...list.map((s) => s.date)),
        sets: list.map(({ weightKg, reps, rir, durationSec, distanceM }) => ({ weightKg, reps, rir, durationSec, distanceM })),
      };
    })
    .sort((a, b) => a.date - b.date);
}

/**
 * Liefert alle drei Ebenen für ein Gerät (bzw. eine Übung bei Freihantel).
 * `sets` = alle gewerteten Arbeitssätze des Nutzers (ggf. vorgefiltert auf die Übung).
 */
export function historyLevels(
  target: { machine?: HistMachine; exerciseId: string; freeWeight?: boolean; travel?: boolean },
  sets: HistSet[],
  machines: HistMachine[],
  excludeSessionId?: string,
): Record<HistoryLevel, LeveledHistory> {
  const mMap = new Map(machines.map((m) => [m.id, m]));
  const relevant = sets.filter((s) => s.exerciseId === target.exerciseId && s.sessionId !== excludeSessionId);
  const machine = target.machine;
  // ohne Gerät (Geräteübung, hier noch nichts angelegt): nur Sätze, die ebenfalls ohne Gerät erfasst wurden
  // unterwegs an fremden Geräten erfasst: nie „dieses Gerät“ (nur Übung allgemein)
  const unassigned = relevant.filter((s) => !s.machineId && !s.travel);
  const own = machine ? relevant.filter((s) => s.machineId === machine.id) : [];
  // Gerät gerade erst angelegt (z. B. beim ersten Satz): bisher ohne Gerät erfasste Sätze zählen weiter als „dieses Gerät“ –
  // sonst verschwindet „Vorher“ mitten in der Übung und die Zusammenfassung meldet fälschlich „Zum ersten Mal“
  // unterwegs: Geräteübung ohne Vergleich (nur Orientierung)
  const sameMachine = target.travel && !target.freeWeight ? [] : machine ? (own.length ? own : unassigned) : target.freeWeight ? [] : unassigned;
  const key = machine ? (mMap.get(machine.id)?.deviceKey ?? deviceKeyOf(machine)) : undefined;
  const sameModel =
    key && !target.travel
      ? relevant.filter((s) => s.machineId && s.machineId !== machine!.id && (mMap.get(s.machineId)?.deviceKey ?? deviceKeyOf(mMap.get(s.machineId))) === key)
      : [];
  return {
    machine: { level: 'machine', sessions: group(sameMachine, mMap) },
    model: { level: 'model', sessions: group(sameModel, mMap) },
    exercise: { level: 'exercise', sessions: group(relevant, mMap) },
    free: { level: 'free', sessions: target.freeWeight ? group(relevant, mMap) : [] },
  };
}

/**
 * Beste Ebene für Ziel und Vorbefüllung:
 * Freihantel → free; Gerät und gematchte Geräte (Machine Matching: dieselbe Maschine in anderen Gyms) gelten als EIN Verlauf –
 * sonst wäre der Vorschlag nach einem Training im anderen Gym veraltet. Die Ebene ist die des letzten Trainings
 * („Dieses Gerät“ oder „Matched · Gym“). Ohne beides: nichts Vergleichbares (Übungs-Ebene nur zur Orientierung).
 */
export function bestLevel(levels: Record<HistoryLevel, LeveledHistory>, freeWeight?: boolean): LeveledHistory | null {
  if (freeWeight) return levels.free.sessions.length ? levels.free : null;
  const own = levels.machine.sessions;
  const matched = levels.model.sessions;
  if (!own.length && !matched.length) return null;
  if (!matched.length) return levels.machine;
  if (!own.length) return levels.model;
  const sessions = [...own, ...matched].sort((a, b) => a.date - b.date);
  const lastIsOwn = own.includes(sessions.at(-1)!);
  return { level: lastIsOwn ? 'machine' : 'model', sessions };
}
