/**
 * Doppelte Geräte und Übungen finden und zusammenführen.
 * Beim Zusammenführen ziehen Sätze, Notizen und Zuordnungen auf den behaltenen Eintrag um – es geht nichts verloren.
 */
import { CATALOG_EXERCISES } from '../catalog/catalog';

const CATALOG_IDS = new Set(CATALOG_EXERCISES.map((e) => e.id));
import { splitSide } from '../domain/exerciseDefaults';
import type { GymMachine } from '../model/types';
import { all, getMeta, patch, remove, setMeta } from './db';
import { dedupePlanEntries } from './plans';

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9äöüß]+/g, ' ')
    .trim();

export interface MachineDupeGroup {
  gymId: string;
  keep: GymMachine;
  remove: GymMachine[];
}

/**
 * Doppelte Geräte im selben Gym: gleiche Übung UND
 *  – gleiches Herstellermodell, oder
 *  – gleicher Name, oder
 *  – eines ohne Modell, dessen Name den Hersteller oder den Modellnamen des anderen enthält (z. B. „Butterfly Matrix“ ↔ Katalog-Gerät Matrix).
 * Verschiedene Modelle für dieselbe Übung (z. B. „Latzug alte Maschine“ und „Latzug Matrix“) sind kein Duplikat.
 */
export async function findMachineDuplicates(gymId?: string): Promise<MachineDupeGroup[]> {
  const [machines, models, mfs, sets] = await Promise.all([all('gymMachines'), all('equipmentModels'), all('manufacturers'), all('sets')]);
  const modelText = new Map(models.map((m) => [m.id, norm(`${mfs.find((f) => f.id === m.manufacturerId)?.name ?? ''} ${m.name}`)]));
  const mfName = new Map(models.map((m) => [m.id, norm(mfs.find((f) => f.id === m.manufacturerId)?.name ?? '')]));
  const setCount = new Map<string, number>();
  for (const s of sets) if (s.machineId) setCount.set(s.machineId, (setCount.get(s.machineId) ?? 0) + 1);

  const same = (a: GymMachine, b: GymMachine) => {
    if (a.exerciseId !== b.exerciseId) return false;
    if (a.modelId && b.modelId) return a.modelId === b.modelId;
    if (norm(a.label) === norm(b.label)) return true;
    const [withModel, without] = a.modelId ? [a, b] : b.modelId ? [b, a] : [undefined, undefined];
    if (!withModel || !without) return false;
    const label = ` ${norm(without.label)} `;
    const mf = mfName.get(withModel.modelId!);
    return (
      (!!mf && label.includes(` ${mf} `)) || (modelText.get(withModel.modelId!) ?? '').split(' ').some((w) => w.length > 3 && label.includes(` ${w} `) && w !== norm(without.label))
    );
  };

  const groups: MachineDupeGroup[] = [];
  const byGym = new Map<string, GymMachine[]>();
  for (const m of machines) if (!gymId || m.gymId === gymId) byGym.set(m.gymId, [...(byGym.get(m.gymId) ?? []), m]);
  for (const [g, list] of byGym) {
    const used = new Set<string>();
    for (const a of list) {
      if (used.has(a.id)) continue;
      const cluster = [a, ...list.filter((b) => b.id !== a.id && !used.has(b.id) && same(a, b))];
      if (cluster.length < 2) continue;
      cluster.forEach((m) => used.add(m.id));
      // behalten: meiste Sätze, dann mit Modell, dann ältester Stand
      const sorted = [...cluster].sort(
        (x, y) => (setCount.get(y.id) ?? 0) - (setCount.get(x.id) ?? 0) || Number(!!y.modelId) - Number(!!x.modelId) || (x.updatedAt ?? 0) - (y.updatedAt ?? 0),
      );
      groups.push({ gymId: g, keep: sorted[0], remove: sorted.slice(1) });
    }
  }
  return groups;
}

/** Geräte zusammenführen: Sätze, Notizen und Zuordnungen in Trainings ziehen um */
export async function mergeMachines(keepId: string, removeIds: string[]) {
  const ids = new Set(removeIds.filter((id) => id !== keepId));
  if (!ids.size) return 0;
  const [machines, sets, notes, sessions] = await Promise.all([all('gymMachines'), all('sets'), all('machineNotes'), all('sessions')]);
  const keep = machines.find((m) => m.id === keepId);
  if (!keep) return 0;
  let moved = 0;
  for (const s of sets)
    if (s.machineId && ids.has(s.machineId)) {
      await patch('sets', s.id, { machineId: keepId });
      moved++;
    }
  const keepNote = notes.find((n) => n.machineId === keepId);
  for (const n of notes.filter((x) => ids.has(x.machineId))) {
    if (!keepNote) await patch('machineNotes', n.id, { machineId: keepId });
    else {
      const text = [keepNote.note, n.note]
        .filter(Boolean)
        .filter((t, i, a) => a.indexOf(t) === i)
        .join(' · ');
      await patch('machineNotes', keepNote.id, { note: text });
      await remove('machineNotes', n.id);
    }
  }
  for (const s of sessions)
    if (s.machineFor && Object.values(s.machineFor).some((v) => ids.has(v)))
      await patch('sessions', s.id, { machineFor: Object.fromEntries(Object.entries(s.machineFor).map(([k, v]) => [k, ids.has(v) ? keepId : v])) });
  // Modell und Gewichtsstufen vom Duplikat übernehmen, falls beim behaltenen Gerät leer
  const donor = machines.find((m) => ids.has(m.id) && m.modelId);
  if (!keep.modelId && donor) await patch('gymMachines', keepId, { modelId: donor.modelId });
  const steps = machines.find((m) => ids.has(m.id) && m.weightSteps?.length);
  if (!keep.weightSteps?.length && steps) await patch('gymMachines', keepId, { weightSteps: steps.weightSteps });
  for (const id of ids) await remove('gymMachines', id);
  return moved;
}

export async function mergeAllMachineDuplicates(gymId?: string) {
  let n = 0;
  for (const g of await findMachineDuplicates(gymId)) {
    await mergeMachines(
      g.keep.id,
      g.remove.map((m) => m.id),
    );
    n += g.remove.length;
  }
  return n;
}

/**
 * Eigene Übungen, die genauso heißen wie eine Katalog-Übung (z. B. importiertes „Shrugs“ ↔ Katalog „Shrugs“):
 * werden automatisch auf die Katalog-Übung umgestellt (Sätze, Geräte, Pläne). Läuft beim Start.
 */
export async function repairExerciseDuplicates(): Promise<number> {
  // Klammern zählen hier mit („Shrugs“ ≠ „Shrugs (Maschine)“)
  const normEx = (x: string) =>
    x
      .toLowerCase()
      .replace(/[^a-z0-9äöüß()]+/g, ' ')
      .trim();
  const catalogByName = new Map(CATALOG_EXERCISES.map((e) => [normEx(e.name), e]));
  const catalogIds = new Set(CATALOG_EXERCISES.map((e) => e.id));
  const exercises = await all('exercises');
  let n = 0;
  for (const e of exercises) {
    if (catalogIds.has(e.id)) continue;
    const c = catalogByName.get(normEx(e.name));
    if (!c || c.type !== e.type || e.unilateral || e.name.match(/\((links|rechts)\)/i)) continue;
    for (const s of await all('sets')) if (s.exerciseId === e.id) await patch('sets', s.id, { exerciseId: c.id });
    for (const m of await all('gymMachines')) if (m.exerciseId === e.id) await patch('gymMachines', m.id, { exerciseId: c.id });
    for (const p of await all('planDayExercises')) if (p.exerciseId === e.id) await patch('planDayExercises', p.id, { exerciseId: c.id });
    await remove('exercises', e.id);
    n++;
  }
  return n;
}

/**
 * Übungen zusammenführen: Sätze, Geräte, Plan-Einträge, Trainings-Zuordnungen und angeheftete Fortschrittskarten
 * ziehen auf `toId` um, die anderen Übungen werden entfernt. Doppelte Einträge im selben Plantag werden danach zusammengelegt.
 */
export async function mergeExercises(fromIds: string[], toId: string, rename?: string) {
  const ids = new Set(fromIds.filter((id) => id !== toId));
  const [sets, machines, pdes, sessions] = await Promise.all([all('sets'), all('gymMachines'), all('planDayExercises'), all('sessions')]);
  let moved = 0;
  for (const s of sets)
    if (ids.has(s.exerciseId)) {
      await patch('sets', s.id, { exerciseId: toId });
      moved++;
    }
  for (const m of machines) if (ids.has(m.exerciseId)) await patch('gymMachines', m.id, { exerciseId: toId });
  for (const p of pdes) if (ids.has(p.exerciseId)) await patch('planDayExercises', p.id, { exerciseId: toId });
  for (const s of sessions)
    if (s.exerciseFor && Object.values(s.exerciseFor).some((v) => ids.has(v)))
      await patch('sessions', s.id, { exerciseFor: Object.fromEntries(Object.entries(s.exerciseFor).map(([k, v]) => [k, ids.has(v) ? toId : v])) });
  const pins = await getMeta<string[]>('pinnedProgress');
  if (pins?.some((p) => ids.has(p))) await setMeta('pinnedProgress', [...new Set(pins.map((p) => (ids.has(p) ? toId : p)))]);
  if (rename) await patch('exercises', toId, { name: rename });
  for (const id of ids) await remove('exercises', id);
  await dedupePlanEntries();
  // gleiche Geräte, die jetzt dieselbe Übung haben, zusammenlegen
  await mergeAllMachineDuplicates();
  return moved;
}

/**
 * „X (links)“ und „X (rechts)“ (z. B. aus dem Import) zu einer einseitigen Übung „X“ zusammenführen:
 * Sätze bekommen ihre Seite, Geräte und Plan-Einträge ziehen um, Gerätenamen verlieren den Seitenzusatz.
 * Läuft beim Start und nach einem Import; idempotent.
 */
export async function mergeSidedPairs(): Promise<number> {
  const exercises = await all('exercises');
  const byBase = new Map<string, { links?: (typeof exercises)[number]; rechts?: (typeof exercises)[number] }>();
  for (const e of exercises) {
    const { base, side } = splitSide(e.name);
    if (!side) continue;
    const k = `${base.toLowerCase()}|${e.type}`;
    byBase.set(k, { ...byBase.get(k), [side]: e });
  }
  let n = 0;
  for (const { links, rechts } of byBase.values()) {
    const keep = links ?? rechts;
    if (!keep) continue;
    const other = links && rechts ? rechts : undefined;
    const base = splitSide(keep.name).base;
    for (const s of await all('sets')) {
      if (s.side) continue;
      if (s.exerciseId === links?.id) await patch('sets', s.id, { side: 'links' });
      else if (s.exerciseId === rechts?.id) await patch('sets', s.id, { side: 'rechts' });
    }
    if (other) await mergeExercises([other.id], keep.id);
    await patch('exercises', keep.id, { name: base, unilateral: true });
    for (const m of await all('gymMachines')) if (m.exerciseId === keep.id && splitSide(m.label).side) await patch('gymMachines', m.id, { label: splitSide(m.label).base });
    n++;
  }
  if (n) await mergeAllMachineDuplicates();
  return n;
}

const stripSideLabels = async (exerciseId: string) => {
  for (const m of await all('gymMachines')) if (m.exerciseId === exerciseId && splitSide(m.label).side) await patch('gymMachines', m.id, { label: splitSide(m.label).base });
};

/**
 * Aufräumen „eine eigene Übung“ aus Seiten-Varianten („X (links)“, „X (rechts)“): wie mergeExercises,
 * aber die Sätze behalten ihre Seite und die Übung wird einseitig – im Training wieder Links und Rechts.
 */
export async function mergeSidedInto(fromIds: string[], toId: string, name: string) {
  const names = new Map((await all('exercises')).map((e) => [e.id, e.name]));
  for (const s of await all('sets')) {
    if (s.side || !fromIds.includes(s.exerciseId)) continue;
    const side = splitSide(names.get(s.exerciseId) ?? '').side;
    if (side) await patch('sets', s.id, { side });
  }
  await mergeExercises(fromIds, toId, name);
  await patch('exercises', toId, { unilateral: true });
  await stripSideLabels(toId);
  await mergeAllMachineDuplicates();
}

/**
 * Reparatur für Übungen, die früher beim Aufräumen ohne Seiten zusammengeführt wurden: erkennbar an Geräten
 * mit „(links)“/„(rechts)“ an einer nicht einseitigen Übung. Sätze bekommen die Seite ihres Geräts, die Übung wird einseitig.
 * Idempotent; läuft beim Start und nach dem Sync.
 */
export async function repairSidedMerges(): Promise<number> {
  const machines = await all('gymMachines');
  const sideOf = new Map(machines.map((m) => [m.id, splitSide(m.label).side]));
  let n = 0;
  for (const e of await all('exercises')) {
    if (e.unilateral || CATALOG_IDS.has(e.id) || splitSide(e.name).side) continue;
    if (!machines.some((m) => m.exerciseId === e.id && sideOf.get(m.id))) continue;
    const mine = (await all('sets')).filter((x) => x.exerciseId === e.id && !x.side);
    // 1) Seite aus dem Gerätenamen – nur verlässlich, solange es noch Geräte für beide Seiten gibt
    const sides = new Set(
      machines
        .filter((m) => m.exerciseId === e.id)
        .map((m) => sideOf.get(m.id))
        .filter(Boolean),
    );
    const byMachine = (x: (typeof mine)[number]) => (sides.size === 2 && x.machineId ? sideOf.get(x.machineId) : undefined);
    for (const x of mine) if (byMachine(x)) await patch('sets', x.id, { side: byMachine(x) });
    // 2) Geräte schon zusammengelegt: jede Seite hatte eigene Satznummern – doppelte Nummer im Training = erst links, dann rechts
    const rest = mine.filter((x) => !byMachine(x));
    const bySession = new Map<string, typeof rest>();
    for (const x of rest) bySession.set(x.sessionId, [...(bySession.get(x.sessionId) ?? []), x]);
    for (const list of bySession.values()) {
      const byIndex = new Map<number, typeof rest>();
      for (const x of list) byIndex.set(x.setIndex, [...(byIndex.get(x.setIndex) ?? []), x]);
      if (![...byIndex.values()].some((g) => g.length === 2)) continue;
      for (const g of byIndex.values()) {
        const [first, second] = [...g].sort((a, b) => a.createdAt - b.createdAt);
        await patch('sets', first.id, { side: 'links' });
        if (second) await patch('sets', second.id, { side: 'rechts' });
      }
    }
    await patch('exercises', e.id, { unilateral: true });
    await stripSideLabels(e.id);
    n++;
  }
  if (n) await mergeAllMachineDuplicates();
  return n;
}
