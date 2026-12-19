/** Lese-Abfragen für die Oberfläche (alle lokal, offline-fähig). */
import { isTravel } from '../domain/travel';
import { modelTitle } from '../catalog/catalog';
import { loadStep } from '../domain/loadStep';
import { bestLevel, historyLevels, type HistMachine, type HistSet, type HistoryLevel, type LeveledHistory } from '../domain/history';
import { computeTarget, type Prescription, type Target } from '../domain/progression';
import { estimateStartWeight, relatedVariants, type StartEstimate } from '../domain/startWeight';
import type { EquipmentModel, Exercise, Gym, GymMachine, Manufacturer, PlanDayExercise, SetEntry } from '../model/types';
import { alive, all, db, getMeta, patch, save } from './db';

export const counted = (s: SetEntry) => !s.isWarmup && !s.excluded && !s.deletedAt;

export async function myGyms(): Promise<Gym[]> {
  const links = await all('userGyms');
  const gyms = await db.gyms.bulkGet(links.map((l) => l.gymId));
  return gyms.filter(alive).sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

/**
 * Unterwegs: welches Gym den Plan bestimmt (weggelassene Übungen, gemerkter Ersatz) – das zuletzt besuchte eigene Gym.
 * Sonst stünden alle Übungen aller Gyms gleichzeitig im Training. `before`: nur Trainings vor diesem Zeitpunkt.
 */
export async function travelBaseGym(before = Infinity): Promise<string> {
  const sessions = (await all('sessions')).filter((s) => alive(s) && !isTravel(s.gymId) && s.startedAt < before).sort((a, b) => b.startedAt - a.startedAt);
  if (sessions[0]) return sessions[0].gymId;
  const last = (await getMeta<{ gymId?: string }>('lastStart'))?.gymId;
  if (last && !isTravel(last)) return last;
  return (await myGyms())[0]?.id ?? '';
}

export async function addMyGym(gymId: string) {
  const exists = (await all('userGyms')).find((l) => l.gymId === gymId);
  if (!exists) await save('userGyms', { gymId });
}

/** Geteilte Gyms durchsuchen (Name, Kette, Stadt) */
/** Gyms durchsuchen (Name, Kette, Stadt, Stadtteil, Straße); optional nur Gyms eines USC-Pakets */
export async function searchGyms(q: string, uscPlan?: string): Promise<Gym[]> {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return (await all('gyms'))
    .filter((g) => !uscPlan || g.uscPlans?.includes(uscPlan))
    .filter((g) => words.every((w) => [g.name, g.chain, g.city, g.district, g.address].some((x) => x?.toLowerCase().includes(w))))
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))
    .slice(0, 100);
}

export interface MachineView extends GymMachine {
  exercise?: Exercise;
  model?: EquipmentModel;
  manufacturer?: Manufacturer;
  modelTitle?: string;
}

export async function machineViews(machines: GymMachine[]): Promise<MachineView[]> {
  const [ex, models, mfs] = await Promise.all([all('exercises'), all('equipmentModels'), all('manufacturers')]);
  const exM = new Map(ex.map((e) => [e.id, e]));
  const moM = new Map(models.map((m) => [m.id, m]));
  const mfM = new Map(mfs.map((m) => [m.id, m]));
  return machines.map((m) => {
    const model = m.modelId ? moM.get(m.modelId) : undefined;
    const manufacturer = model ? mfM.get(model.manufacturerId) : undefined;
    return { ...m, exercise: exM.get(m.exerciseId), model, manufacturer, modelTitle: model ? modelTitle(model, manufacturer) : undefined };
  });
}

/**
 * Hersteller eines Gyms: ausdrücklich hinterlegte zuerst, dann die aus bereits erfassten Geräten (nach Anzahl).
 * `manual` = von Hand/Katalog gesetzt, `found` = nur aus Geräten abgeleitet.
 */
export async function gymBrands(gymId: string): Promise<{ id: string; manual: boolean; machines: number }[]> {
  const [gym, machines, models] = await Promise.all([db.gyms.get(gymId), db.gymMachines.where('gymId').equals(gymId).toArray(), all('equipmentModels')]);
  const mfOf = new Map(models.map((m) => [m.id, m.manufacturerId]));
  const count = new Map<string, number>();
  for (const m of machines.filter(alive)) {
    const mf = m.modelId ? mfOf.get(m.modelId) : undefined;
    if (mf) count.set(mf, (count.get(mf) ?? 0) + 1);
  }
  const manual = gym?.brands ?? [];
  const found = [...count.keys()].filter((id) => !manual.includes(id)).sort((a, b) => count.get(b)! - count.get(a)!);
  return [...manual.map((id) => ({ id, manual: true, machines: count.get(id) ?? 0 })), ...found.map((id) => ({ id, manual: false, machines: count.get(id)! }))];
}

export async function gymMachines(gymId: string): Promise<MachineView[]> {
  const ms = (await db.gymMachines.where('gymId').equals(gymId).toArray()).filter(alive);
  return machineViews(ms);
}

/** Katalogsuche: alle Wörter müssen in „Hersteller Linie Gerät“ vorkommen */
export async function searchModels(q: string, exerciseId?: string): Promise<(EquipmentModel & { title: string })[]> {
  const [models, mfs, exercises] = await Promise.all([all('equipmentModels'), all('manufacturers'), all('exercises')]);
  const mfM = new Map(mfs.map((m) => [m.id, m]));
  const exName = new Map(exercises.map((e) => [e.id, e.name]));
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return (
    models
      .filter((m) => !exerciseId || m.exerciseId === exerciseId)
      .map((m) => ({ ...m, title: modelTitle(m, mfM.get(m.manufacturerId)) }))
      .filter((m) => words.every((w) => `${m.title} ${exName.get(m.exerciseId ?? '') ?? ''}`.toLowerCase().includes(w)))
      // geprüfte Herstellermodelle zuerst
      .sort((a, b) => Number(!!b.verified) - Number(!!a.verified) || a.title.localeCompare(b.title, 'de'))
      .slice(0, 60)
  );
}

/** Alle gewerteten Sätze einer Übung als Historien-Sätze */
/** @param skipDeload Deload-Trainings auslassen (für Ziel/Progression) */
export async function exerciseHistSets(exerciseId: string, skipDeload = false): Promise<HistSet[]> {
  const sets = (await db.sets.where('exerciseId').equals(exerciseId).toArray()).filter(counted);
  const sessions = new Map(
    (await db.sessions.bulkGet([...new Set(sets.map((s) => s.sessionId))]))
      .filter(alive)
      .filter((s) => !(skipDeload && s.deload))
      .map((s) => [s.id, s]),
  );
  return sets
    .filter((s) => sessions.has(s.sessionId))
    .map((s) => ({
      sessionId: s.sessionId,
      machineId: s.machineId,
      exerciseId: s.exerciseId,
      setIndex: s.setIndex,
      side: s.side,
      travel: isTravel(sessions.get(s.sessionId)!.gymId) || undefined,
      date: sessions.get(s.sessionId)!.startedAt,
      weightKg: s.weightKg,
      reps: s.reps,
      rir: s.rir,
      durationSec: s.durationSec,
      distanceM: s.distanceM,
    }));
}

export async function allHistMachines(): Promise<HistMachine[]> {
  const keys = await deviceKeys();
  return (await db.gymMachines.toArray()).map(({ id, gymId, exerciseId, modelId }) => ({ id, gymId, exerciseId, modelId, deviceKey: keys.get(id) }));
}

/** Gerät → Schlüssel „gleiches Gerät“: eigene Verknüpfung (privat), sonst Herstellermodell */
export async function deviceKeys(): Promise<Map<string, string>> {
  const [machines, notes] = await Promise.all([db.gymMachines.toArray(), db.machineNotes.toArray()]);
  const link = new Map(
    notes
      .filter(alive)
      .filter((n) => n.linkKey)
      .map((n) => [n.machineId, n.linkKey!]),
  );
  const out = new Map<string, string>();
  for (const m of machines) {
    const k = link.get(m.id) ?? (m.modelId ? `model:${m.modelId}` : undefined);
    if (k) out.set(m.id, k);
  }
  return out;
}

export interface TargetInfo {
  levels: Record<HistoryLevel, LeveledHistory>;
  used: LeveledHistory | null;
  target: Target;
  /** erstes Mal: Startgewicht geschätzt aus einer verwandten Variante (LH ↔ KH …) */
  estimate?: StartEstimate;
}

/** Startgewicht aus der zuletzt trainierten verwandten Variante schätzen */
async function startEstimate(exercise: Exercise, prescription: Prescription): Promise<StartEstimate | undefined> {
  const related = relatedVariants(exercise, await all('exercises'));
  if (!related.length) return undefined;
  const sources = [];
  for (const e of related) {
    const sets = await exerciseHistSets(e.id, true);
    const lastDate = Math.max(0, ...sets.map((s) => s.date));
    if (!lastDate) continue;
    const lastSession = sets.find((s) => s.date === lastDate)!.sessionId;
    sources.push({ exercise: e, date: lastDate, sets: sets.filter((s) => s.sessionId === lastSession) });
  }
  return estimateStartWeight(exercise, sources, { repMin: prescription.repMin, repMax: prescription.repMax });
}

/** Ziel fürs nächste Training an einem Gerät (bzw. Freihantel) inkl. verwendeter Historien-Ebene */
export async function targetFor(args: {
  exercise: Exercise;
  machine?: GymMachine;
  prescription: Prescription;
  excludeSessionId?: string;
  startWeightKg?: number;
  /** einseitige Übung: nur Sätze dieser Seite (ältere ohne Seite zählen für beide) */
  side?: 'links' | 'rechts';
  /** Training „Unterwegs“: Geräteübungen ohne Vergleich */
  travel?: boolean;
}): Promise<TargetInfo> {
  const [allSets, machines] = await Promise.all([exerciseHistSets(args.exercise.id, true), allHistMachines()]);
  const sets = args.side ? allSets.filter((s) => !s.side || s.side === args.side) : allSets;
  const levels = historyLevels(
    { machine: args.machine, exerciseId: args.exercise.id, freeWeight: args.exercise.freeWeight, travel: args.travel },
    sets,
    machines,
    args.excludeSessionId,
  );
  const used = bestLevel(levels, args.exercise.freeWeight);
  const estimate = args.startWeightKg === undefined && !allSets.length ? await startEstimate(args.exercise, args.prescription) : undefined;
  const target = computeTarget({
    type: args.exercise.type,
    prescription: args.prescription,
    increment: args.machine?.weightStepKg ?? 2.5,
    incrementAt: (w) => loadStep(args.exercise, w, args.machine?.weightStepKg ?? 2.5),
    steps: args.machine?.weightSteps,
    startWeight: args.startWeightKg ?? estimate?.weightKg,
    history: used?.sessions ?? [],
  });
  return { levels, used, target, estimate };
}

export const prescriptionOf = (p?: PlanDayExercise): Prescription =>
  p ? { sets: p.sets, repMin: p.repMin, repMax: p.repMax, targetDurationSec: p.targetDurationSec, targetDistanceM: p.targetDistanceM } : { sets: 3, repMin: 8, repMax: 12 };

/** Zuletzt in diesem Gym für die Übung genutztes Gerät */
export async function lastMachineFor(gymId: string, exerciseId: string): Promise<string | undefined> {
  const machines = (await db.gymMachines.where('gymId').equals(gymId).toArray()).filter((m) => alive(m) && m.exerciseId === exerciseId);
  if (machines.length <= 1) return machines[0]?.id;
  const ids = new Set(machines.map((m) => m.id));
  const sets = (await db.sets.where('exerciseId').equals(exerciseId).toArray()).filter((s) => s.machineId && ids.has(s.machineId));
  sets.sort((a, b) => b.createdAt - a.createdAt);
  return sets[0]?.machineId ?? machines[0].id;
}

async function setLinkKey(machineId: string, linkKey: string) {
  const note = (await db.machineNotes.toArray()).find((n) => alive(n) && n.machineId === machineId);
  if (note) await patch('machineNotes', note.id, { linkKey });
  else await save('machineNotes', { machineId, note: '', linkKey });
}

/** „Gleiches Gerät wie dort“ (nur für dich): Gerät `machineId` mit Gerät `otherId` aus einem anderen Gym verknüpfen */
export async function linkMachines(machineId: string, otherId: string) {
  const keys = await deviceKeys();
  const key = keys.get(otherId) ?? `link:${otherId}`;
  if (!keys.get(otherId)) await setLinkKey(otherId, key);
  await setLinkKey(machineId, key);
}

/** Verknüpfung lösen – das Gerät steht danach für sich (auch ohne Herstellermodell-Vergleich) */
export const unlinkMachine = (machineId: string) => setLinkKey(machineId, `own:${machineId}`);

/**
 * „Neu hier“ entscheiden: gleiches Gerät → mit dem zuletzt genutzten Gerät der Übung in einem anderen Gym verknüpfen,
 * anderes Gerät → für sich stehen lassen.
 */
export async function decideNewHere(exerciseId: string, gymId: string, machine: GymMachine, same: boolean) {
  if (!same) return unlinkMachine(machine.id);
  const machines = new Map((await all('gymMachines')).map((m) => [m.id, m]));
  const last = (await db.sets.where('exerciseId').equals(exerciseId).toArray())
    .filter((s) => alive(s) && s.machineId && s.machineId !== machine.id && machines.get(s.machineId)?.gymId !== gymId)
    .sort((a, b) => b.createdAt - a.createdAt)[0];
  if (last?.machineId) await linkMachines(machine.id, last.machineId);
}

/** Machine Matching: Übung, die man in einem anderen Gym schon an einem Gerät gemacht hat, hier aber noch nicht */
export interface MatchCandidate {
  exerciseId: string;
  name: string;
  fromGymId: string;
  /** schwerster Arbeitssatz der letzten Einheit dort */
  last: { weightKg?: number; reps?: number };
}

/**
 * Kandidaten fürs Machine Matching beim ersten Training in einem Gym: Geräte-Übungen ohne Training hier,
 * ohne getroffene Entscheidung („gleich/anders“), aber mit Training an einem Gerät in einem anderen Gym.
 */
export async function matchCandidates(gymId: string, exerciseIds: string[]): Promise<MatchCandidate[]> {
  const [exercises, machines, notes] = await Promise.all([all('exercises'), all('gymMachines'), all('machineNotes')]);
  const exById = new Map(exercises.map((e) => [e.id, e]));
  const machineById = new Map(machines.map((m) => [m.id, m]));
  const decided = new Set(notes.filter((n) => n.linkKey).map((n) => n.machineId));
  const out: MatchCandidate[] = [];
  for (const exerciseId of [...new Set(exerciseIds)]) {
    const ex = exById.get(exerciseId);
    if (!ex || ex.freeWeight || ex.type === 'time_distance') continue;
    const here = machines.filter((m) => m.gymId === gymId && m.exerciseId === exerciseId);
    if (here.some((m) => decided.has(m.id))) continue;
    const sets = (await db.sets.where('exerciseId').equals(exerciseId).toArray()).filter((s) => alive(s) && !s.isWarmup && s.machineId);
    if (sets.some((s) => machineById.get(s.machineId!)?.gymId === gymId)) continue;
    const elsewhere = sets.filter((s) => {
      const g = machineById.get(s.machineId!)?.gymId;
      return g && g !== gymId;
    });
    if (!elsewhere.length) continue;
    const newest = elsewhere.reduce((a, c) => (c.createdAt > a.createdAt ? c : a));
    const top = elsewhere.filter((s) => s.sessionId === newest.sessionId).reduce((a, c) => ((c.weightKg ?? 0) > (a.weightKg ?? 0) ? c : a));
    out.push({ exerciseId, name: ex.name, fromGymId: machineById.get(newest.machineId!)!.gymId, last: { weightKg: top.weightKg, reps: top.reps } });
  }
  return out;
}

/** Entscheidungen aus dem Machine Matching übernehmen: Gerät hier anlegen (falls nötig) und verknüpfen bzw. für sich stehen lassen */
export async function applyMatches(gymId: string, decisions: { exerciseId: string; same: boolean }[]) {
  const [exercises, machines] = await Promise.all([all('exercises'), all('gymMachines')]);
  for (const d of decisions) {
    const ex = exercises.find((e) => e.id === d.exerciseId);
    if (!ex) continue;
    const machine =
      machines.find((m) => m.gymId === gymId && m.exerciseId === d.exerciseId) ??
      (await save('gymMachines', { gymId, exerciseId: d.exerciseId, label: ex.name, weightStepKg: 2.5 }));
    await decideNewHere(d.exerciseId, gymId, machine, d.same);
  }
}
