/** Lese-Abfragen für die Oberfläche (alle lokal, offline-fähig). */
import { isTravel } from '../domain/travel';
import { modelTitle } from '../catalog/catalog';
import { elsewhere, isAssisted } from '../domain/strength';
import { loadStep, usedStep } from '../domain/loadStep';
import { shortGymName } from '../domain/gymName';
import { bestLevel, historyLevels, type HistMachine, type HistSet, type HistoryLevel, type LeveledHistory } from '../domain/history';
import { exerciseNoteId, stepFor } from './notes';
import { bestSet, computeTarget, floorToStep, STAGNATION_SESSIONS, type Prescription, type Target, type WorkSet } from '../domain/progression';
import { estimateStartWeight, relatedVariants, type StartEstimate } from '../domain/startWeight';
import type { EquipmentModel, Exercise, Gym, GymMachine, Manufacturer, PlanDayExercise, SetEntry } from '../model/types';
import { tr } from '../i18n';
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
  /** neues Gerät, die Übung aber schon woanders gemacht: erstes Set als Test, danach passt das Gewicht (nextAfterTest) */
  test?: boolean;
  /** nach langer Pause: bestes Set von damals */
  before?: WorkSet;
  /** Gewichtsstufe bei Gewicht `w` (eingestellt oder gelernt) – für Vorschläge und −/+ gleich */
  step: (w: number) => number;
  /** feste Gewichte des Geräts, falls bekannt */
  steps?: number[];
  /** Stufe selbst eingestellt */
  fixedStep: boolean;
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
  now?: number;
  /** Training aus dem Verlauf oder nachgetragen: nur, was davor war */
  before?: number;
}): Promise<TargetInfo> {
  const until = args.before ?? Infinity;
  const now = args.now ?? args.before ?? Date.now();
  const [hist, machines] = await Promise.all([exerciseHistSets(args.exercise.id, true), allHistMachines()]);
  const allSets = hist.filter((s) => s.date < until);
  const sets = args.side ? allSets.filter((s) => !s.side || s.side === args.side) : allSets;
  const levels = historyLevels(
    { machine: args.machine, exerciseId: args.exercise.id, freeWeight: args.exercise.freeWeight, travel: args.travel },
    sets,
    machines,
    args.excludeSessionId,
  );
  const used = bestLevel(levels, args.exercise.freeWeight);
  const estimate = args.startWeightKg === undefined && !allSets.length ? await startEstimate(args.exercise, args.prescription) : undefined;
  const own = used?.sessions ?? [];
  // selbst eingestellt geht vor: sonst Gerätestufe, feinere aus benutzten Gewichten gelernt
  const fixed = await stepFor([...(args.exercise.freeWeight ? [exerciseNoteId(args.exercise.id)] : []), ...(args.machine ? [args.machine.id] : [])]);
  const equip =
    fixed ??
    usedStep(
      args.exercise,
      args.machine?.weightStepKg || 2.5,
      own.slice(-10).flatMap((s) => s.sets.map((x) => x.weightKg ?? 0)),
    );
  const step = (w: number) => fixed ?? loadStep(args.exercise, w, equip);
  const steps = fixed ? undefined : args.machine?.weightSteps;
  // lange Pause: zählt nur, wenn die Übung nirgends gemacht wurde – auch nicht in einer Deload-Woche
  const lastTime = Math.max(0, ...(await exerciseHistSets(args.exercise.id)).filter((s) => s.sessionId !== args.excludeSessionId && s.date < until).map((s) => s.date));
  const pauseWeeks = lastTime ? Math.floor((now - lastTime) / (7 * 86400000)) : 0;

  // Progress aus anderen Gyms: nur Geräteübungen mit Gewicht (Free Weights haben ohnehin einen Verlauf über alle Gyms)
  const transfers = args.exercise.type === 'weight_reps' && !args.exercise.freeWeight && !args.travel && !isAssisted(args.exercise);
  const keys = new Map(machines.map((m) => [m.id, m.deviceKey]));
  const other = transfers
    ? elsewhere(own, levels.exercise.sessions, (id) => keys.get(id) ?? id, args.prescription.repMin, own.at(-STAGNATION_SESSIONS)?.date)
    : { growing: false as const };
  const carryGym = other.carry?.gymId && other.carry.gymId !== args.machine?.gymId ? await db.gyms.get(other.carry.gymId) : undefined;
  const startKg = other.startKg && args.startWeightKg === undefined ? floorToStep(other.startKg, step(other.startKg), steps) || undefined : undefined;

  const target = computeTarget({
    type: args.exercise.type,
    prescription: args.prescription,
    increment: equip,
    incrementAt: step,
    pauseWeeks,
    steps,
    startWeight: args.startWeightKg ?? estimate?.weightKg ?? startKg,
    history: own,
    carry: other.carry && { factor: other.carry.factor, from: carryGym ? tr('in {0}', [shortGymName(carryGym)]) : tr('an einem anderen Gerät'), step },
    growing: other.growing,
    assisted: isAssisted(args.exercise),
  });
  // Testset: bis zum oberen Ende der Rep-Range vorbelegt – gezählt wird, was wirklich ging
  const test = !own.length && startKg !== undefined;
  if (test) target.sets = target.sets.map((x) => ({ ...x, reps: args.prescription.repMax }));
  // nach langer Pause ebenso: leichter rein, das erste Set zeigt, was noch da ist
  const back = target.reason === 'pause' && args.exercise.type !== 'time_distance' && !isAssisted(args.exercise);
  return { levels, used, target, estimate, test: test || back, before: back ? bestSet(own.at(-1)!.sets) : undefined, step, steps, fixedStep: !!fixed };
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

/** Gerät derselben Übung in einem anderen Gym, mit dem sich ein Gerät matchen lässt */
export interface MatchOption {
  id: string;
  gymId: string;
  title: string;
}

/**
 * Machine Matching: Geräte derselben Übung in anderen Gyms, an denen man schon trainiert hat (und bereits gematchte), zuletzt genutzte zuerst.
 * `linked` = damit ist das Gerät gerade gematcht.
 */
export async function matchOptions(exerciseId: string, gymId: string, machineId?: string): Promise<{ options: MatchOption[]; linked?: string }> {
  const [machines, gyms, keys, sets] = await Promise.all([all('gymMachines'), all('gyms'), deviceKeys(), db.sets.where('exerciseId').equals(exerciseId).toArray()]);
  const last = new Map<string, number>();
  for (const s of sets) if (alive(s) && s.machineId) last.set(s.machineId, Math.max(last.get(s.machineId) ?? 0, s.createdAt));
  const gymById = new Map(gyms.map((g) => [g.id, g]));
  const key = machineId && keys.get(machineId);
  const others = machines
    .filter((m) => m.exerciseId === exerciseId && m.gymId !== gymId && (last.has(m.id) || (!!key && keys.get(m.id) === key)))
    .sort((a, b) => (last.get(b.id) ?? 0) - (last.get(a.id) ?? 0));
  const options = others.map((m) => {
    const gym = gymById.get(m.gymId);
    const name = gym ? shortGymName(gym) : tr('anderes Gym');
    // Gerätename nur, wenn es dort mehrere gibt
    return { id: m.id, gymId: m.gymId, title: others.filter((o) => o.gymId === m.gymId).length > 1 ? `${name} · ${m.label}` : name };
  });
  return { options, linked: key ? others.find((m) => keys.get(m.id) === key)?.id : undefined };
}

/** Links/Rechts-Paar: zweite Übung mit ihrem zuletzt genutzten Gerät im selben anderen Gym matchen bzw. trennen */
export async function matchInGym(exerciseId: string, machine: GymMachine, otherGymId: string | undefined) {
  if (!otherGymId) return unlinkMachine(machine.id);
  const other = (await matchOptions(exerciseId, machine.gymId, machine.id)).options.find((o) => o.gymId === otherGymId);
  if (other) await linkMachines(machine.id, other.id);
}
