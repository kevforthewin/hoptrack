import { tr } from '../i18n';
/**
 * Womit man eine Übung macht – für den Geräte-Filter beim Aussuchen (Übungen, Plan, Training, Tauschen).
 * Bewusst nur sechs Gruppen, so wie das Studio aufgeteilt ist: Hantelbereich, Maschinen, Kabelturm, Matte, Kleingeräte.
 * Quelle: Name („(Kabel)“, „Langhantel“ …), sonst das Gerät der gezeigten Bewegung – so passt es auch für eigene Übungen.
 */
import { technikFor } from './technik';

export type ExerciseGear = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'body' | 'other';

export const GEAR_FILTERS: { id: ExerciseGear; label: string }[] = [
  { id: 'barbell', label: tr('Langhantel') },
  { id: 'dumbbell', label: tr('Kurzhantel') },
  { id: 'machine', label: tr('Maschine') },
  { id: 'cable', label: tr('Kabelzug') },
  { id: 'body', label: tr('Körpergewicht') },
  // Medizinball, Band, Scheibe, Schlitten, Seile, Bauchroller
  { id: 'other', label: tr('Kettlebell & Co.') },
];

interface GearEx {
  id: string;
  name: string;
  type?: string;
  freeWeight?: boolean;
}

/** Name sagt es deutlich (Reihenfolge zählt: „Shrugs (Multipresse)“ vor „presse“, Kettlebell vor Hantel) */
const BY_NAME: [RegExp, ExerciseGear][] = [
  [/multipresse|smith|maschine|machine|latzug|lat ?pull|\bt-?bar\b/i, 'machine'],
  [/kettlebell|medball|medizinball|gymnastikball|battle rope/i, 'other'],
  [/kurzhantel|\bKH\b|dumbbell/i, 'dumbbell'],
  [/langhantel|\bLH\b|barbell|sz-?stange|trap ?bar|landmine/i, 'barbell'],
  [/kabel|cable|seilzug/i, 'cable'],
];

/** Gerät der gezeigten Bewegung → Gruppe (erstes passendes gewinnt) */
const BY_GEAR: [ExerciseGear, string[]][] = [
  ['dumbbell', ['dumbbell', 'dumbbells', 'goblet']],
  ['barbell', ['barbell', 'barBack', 'barHip', 'trapBar', 'landmine']],
  ['cable', ['cable', 'cableLow', 'cablesSide', 'pulley', 'kickback']],
  ['other', ['kettlebell', 'medball', 'slamBall', 'gymBall', 'miniBand', 'battleRopes', 'jumpRope', 'plateHeld', 'wheel', 'sled']],
];

const cache = new Map<string, ExerciseGear | undefined>();

/** undefined: eigene Freihantel-Übung, bei der weder Name noch Bewegung das Gerät verrät – steht nur unter „Alle“ */
export function gearOf(e: GearEx): ExerciseGear | undefined {
  const key = `${e.id}|${e.name}|${e.type}|${e.freeWeight}`;
  if (cache.has(key)) return cache.get(key);
  const kinds = new Set((technikFor(e)?.views[0]?.gear ?? []).map((g) => g.k as string));
  const gear =
    BY_NAME.find(([re]) => re.test(e.name))?.[1] ??
    BY_GEAR.find(([, ks]) => ks.some((k) => kinds.has(k)))?.[0] ??
    (e.type === 'bodyweight' || (e.type === 'time_distance' && e.freeWeight) ? 'body' : e.freeWeight ? undefined : 'machine');
  cache.set(key, gear);
  return gear;
}

/** Gruppen, die in dieser Liste vorkommen (Reihenfolge wie in `GEAR_FILTERS`) */
export const gearsIn = (list: GearEx[]) => {
  const has = new Set(list.map(gearOf));
  return GEAR_FILTERS.filter((g) => has.has(g.id));
};
