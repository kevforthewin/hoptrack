import { tr } from '../i18n';
/**
 * Trainingstag × Gym → Geräte und Hinweise für die Vorschau und den Start des Trainings.
 *
 * Im Plan stehen feste Übungen (Auswahl und Ersatz pro Gym schon eingerechnet, siehe gymPlan). Gerät: zuletzt hier benutzt → bekanntes
 * Modell → erstes erfasstes Gerät; Freihantel ohne Gerät.
 * Nur beim Anlegen aus einer Vorlage wird je Bewegungsplatz einmal eine Übung gewählt (pickTemplateDay).
 */
import { movementOf, preferredAlternatives, slotById, type GearKind, type GearStyle } from './slots';

export type DayReason = 'last-here' | 'model-known' | 'machine' | 'free' | 'missing';

export interface DayInputItem {
  id: string;
  /** Übung in diesem Gym (Ersatz pro Gym schon eingerechnet) */
  exerciseId: string;
}

export interface DayContext {
  /** Geräte in diesem Gym */
  machines: { id: string; exerciseId: string; modelId?: string }[];
  /** Freihantel-Übungen (gehen überall) */
  freeWeight: Set<string>;
  /** Übung → letzter Zeitpunkt in diesem Gym */
  lastHere: Map<string, number>;
  /** Übung → zuletzt in diesem Gym benutztes Gerät */
  lastMachineHere: Map<string, string>;
  /** Modell → Name eines anderen Gyms, in dem du darauf trainiert hast */
  knownModels: Map<string, string>;
  /** Studio mit noch wenigen erfassten Geräten: Maschinen-Alternative statt Freihantel vorschlagen (preferMachinesFor) */
  preferMachines?: boolean;
}

export interface DayItem {
  id: string;
  exerciseId: string;
  /** Gerät-ID; '' = Freihantel ohne Gerät; undefined = kein passendes Gerät erfasst */
  machineId?: string;
  reason: DayReason;
  /** bei „model-known“: Gym, aus dem du das Modell kennst */
  knownFrom?: string;
}

export function pickMachine(exerciseId: string, ctx: DayContext): { machineId?: string; knownFrom?: string } {
  const ms = ctx.machines.filter((m) => m.exerciseId === exerciseId);
  if (!ms.length) return ctx.freeWeight.has(exerciseId) ? { machineId: '' } : {};
  const last = ctx.lastMachineHere.get(exerciseId);
  if (last && ms.some((m) => m.id === last)) return { machineId: last };
  const known = ms.find((m) => m.modelId && ctx.knownModels.has(m.modelId));
  if (known) return { machineId: known.id, knownFrom: ctx.knownModels.get(known.modelId!) };
  return { machineId: ms[0].id };
}

/**
 * Solange in einem Studio erst wenige Geräte erfasst sind, heißt „kein Gerät erfasst“ nicht „gibt es hier nicht“ –
 * dann die Maschinen-Alternative vorschlagen statt auf Freihantel auszuweichen (sonst kippt nach dem ersten
 * Training mit einem einzigen erfassten Gerät jeder Platz auf Freihantel/Klimmzüge). Functional-Boxen ausgenommen.
 */
export const SPARSE_GYM_MACHINES = 10;
export const preferMachinesFor = (machineCount: number, kind?: string) => kind !== 'functional' && machineCount < SPARSE_GYM_MACHINES;

const hasMachine = (ex: string, ctx: DayContext) => ctx.machines.some((m) => m.exerciseId === ex);
const knownModelFor = (ex: string, ctx: DayContext) => ctx.machines.find((m) => m.exerciseId === ex && m.modelId && ctx.knownModels.has(m.modelId));

/** Übung für einen Platz wählen; `used` = an diesem Tag schon vergebene Übungen */
export function pickForSlot(alternatives: string[], ctx: DayContext, used: Set<string>): { exerciseId: string; reason: DayReason } {
  const doable = (ex: string) => hasMachine(ex, ctx) || ctx.freeWeight.has(ex);
  const fresh = alternatives.filter((a) => !used.has(a));
  // erst ohne Doppelungen versuchen, dann notfalls mit
  for (const pool of [fresh, alternatives]) {
    const here = pool.filter((a) => doable(a) && ctx.lastHere.has(a)).sort((a, b) => ctx.lastHere.get(b)! - ctx.lastHere.get(a)!);
    if (here.length) return { exerciseId: here[0], reason: 'last-here' };
    const known = pool.find((a) => knownModelFor(a, ctx));
    if (known) return { exerciseId: known, reason: 'model-known' };
    const machine = pool.find((a) => hasMachine(a, ctx));
    if (machine) return { exerciseId: machine, reason: 'machine' };
    // Studio mit noch wenigen erfassten Geräten: erste (Maschinen-)Alternative – das Gerät wird im Training gewählt
    if (ctx.preferMachines) {
      const mach = pool.find((a) => !ctx.freeWeight.has(a));
      if (mach) return { exerciseId: mach, reason: 'missing' };
    }
    const free = pool.find((a) => ctx.freeWeight.has(a));
    if (free) return { exerciseId: free, reason: 'free' };
    // lieber eine noch nicht genutzte Alternative (Gerät wird im Training gewählt) als dieselbe Übung zweimal am Tag
    if (pool === fresh && fresh.length) return { exerciseId: fresh[0], reason: 'missing' };
  }
  return { exerciseId: alternatives[0], reason: 'missing' };
}

export function resolveDay(items: DayInputItem[], ctx: DayContext): DayItem[] {
  return items.map((it) => {
    const exerciseId = it.exerciseId;
    let reason: DayReason = hasMachine(exerciseId, ctx) ? (ctx.lastHere.has(exerciseId) ? 'last-here' : 'machine') : ctx.freeWeight.has(exerciseId) ? 'free' : 'missing';
    const m = pickMachine(exerciseId, ctx);
    if (reason === 'machine' && m.knownFrom) reason = 'model-known';
    return { id: it.id, exerciseId, machineId: m.machineId, reason, knownFrom: m.knownFrom };
  });
}

/** Vorlage → feste Übungen: je Platz einmal die passende Alternative fürs Gym wählen, ohne Doppelungen am Tag; otherDays: Übungen anderer Tage möglichst nicht wiederholen */
export function pickTemplateDay(slotIds: string[], ctx?: DayContext, pref?: { style: GearStyle; kind: (id: string) => GearKind }, otherDays?: Set<string>): string[] {
  const used = new Set<string>();
  // pro Tag jedes Bewegungsmuster nur einmal (nicht Maschinen-Curl und Kabel-Curl)
  const usedMoves = new Set<number>();
  const newMove = (a: string) => movementOf(a) < 0 || !usedMoves.has(movementOf(a));
  return slotIds.map((id) => {
    const slot = slotById(id);
    const all = slot ? (pref ? preferredAlternatives(slot, pref.style, pref.kind) : slot.alternatives) : [];
    const moves = all.some(newMove) ? all.filter(newMove) : all;
    const fresh = moves.filter((a) => !otherDays?.has(a));
    const alts = fresh.length ? fresh : moves;
    const first = alts.find((a) => !used.has(a)) ?? alts[0];
    // Freihantel/Körpergewicht geht in jedem Gym – gewünschte Vorliebe vor den erfassten Geräten
    const ex = ctx && !(pref && pref.kind(first) !== 'machine') ? pickForSlot(alts, ctx, used).exerciseId : first;
    used.add(ex);
    usedMoves.add(movementOf(ex));
    return ex;
  });
}

export const REASON_LABEL: Record<DayReason, string> = {
  'last-here': tr('zuletzt hier gemacht'),
  'model-known': 'wie in einem anderen Gym',
  machine: tr('Gerät hier vorhanden'),
  free: 'Free Weights',
  missing: tr('neu in diesem Gym'),
};
