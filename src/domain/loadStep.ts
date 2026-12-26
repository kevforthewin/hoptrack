/**
 * Gewichtsschritte: Vorschläge und −/+ nutzen dieselben – vorgeschlagen wird nur, was man auch einstellen kann.
 *
 *  - Gerät: seine Gewichtsstufe (Standard 2,5 kg). Feinere Stufen lernt die App aus den Gewichten, die man schon benutzt hat (`usedStep`).
 *  - Beinpresse, Kniebeuge … ab 100 kg: 5 kg
 *  - Kurzhanteln: bis 10 kg in 1-kg-Schritten, darüber 2 kg (wenn das Gewicht auf 2er-Stufen liegt) oder 2,5 kg
 * Ist die nächste Stufe im Verhältnis zu groß (10 → 12,5 kg), gibt es erst mehr Reps (progression.ts, BIG_STEP).
 */
export type LoadClass = 'isolation' | 'upper' | 'lower';

interface ExLike {
  id: string;
  name: string;
  muscleGroup?: string;
  freeWeight?: boolean;
}

const ISOLATION_IDS = new Set([
  'butterfly',
  'cable-fly',
  'lateral-raise-machine',
  'db-lateral-raise',
  'cable-lateral-raise',
  'triceps-press',
  'triceps-pushdown',
  'overhead-triceps',
  'reverse-fly',
  'face-pull',
  'back-extension',
  'biceps-curl-machine',
  'db-curl',
  'hammer-curl',
  'cable-curl',
  'shrug',
  'shrug-machine',
  'external-rotation',
  'ez-curl',
  'leg-extension',
  'leg-curl-seated',
  'leg-curl-lying',
  'glute-machine',
  'abductor',
  'adductor',
  'calf-raise',
  'seated-calf-raise',
  'ab-crunch',
  'rotary-torso',
  'pullover',
  'db-pullover',
  'cable-y-raise',
  'plate-front-raise',
  'internal-rotation',
  'reverse-grip-pushdown',
  'back-extension-machine',
  'superman',
  'cross-cable-triceps',
]);
const LOWER_IDS = new Set([
  'leg-press',
  'hack-squat',
  'pendulum-squat',
  'belt-squat',
  'squat',
  'smith-squat',
  'romanian-deadlift',
  'deadlift',
  'hip-thrust',
  'lunges',
  'front-squat',
  'goblet-squat',
  'bulgarian-split-squat',
  'db-rdl',
  'sumo-deadlift',
  'trap-bar-deadlift',
  'step-up',
  'rack-pull',
  'good-morning',
  'single-leg-press',
  'single-leg-rdl',
  'reverse-lunge',
  'walking-lunge',
  'pull-through',
  'box-squat',
  'zercher-squat',
  'db-split-squat',
  'smith-split-squat',
  'lateral-lunge',
  'smith-lunge',
  'stiff-leg-deadlift',
  'smith-rdl',
  'deficit-deadlift',
  'smith-hip-thrust',
  'power-clean',
  'thruster',
  'sled-push',
  'sumo-squat',
  'kettlebell-deadlift',
  'curtsy-lunge',
  'hip-thrust-machine',
]);

const ISOLATION_RE =
  /seitheb|curl|trizeps|triceps|fly|butterfly|fliegend|außenrotation|aussenrotation|face ?pull|reverse|beinstrecker|beinbeuger|abdukt|addukt|wade|shrug|crunch|bauch|rückenstreck|rotation|pec deck|pullover/i;
const LOWER_RE = /kniebeuge|squat|beinpresse|leg press|hackenschmidt|kreuzheb|deadlift|hip ?thrust|ausfallschritt|lunge/i;
const ISOLATION_MUSCLES = new Set(['Bizeps', 'Trizeps', 'Waden', 'Hintere Schulter', 'Rotatorenmanschette', 'Abduktoren', 'Adduktoren', 'Quadrizeps', 'Bauch', 'Nacken']);

export function loadClass(ex: ExLike): LoadClass {
  if (ISOLATION_IDS.has(ex.id)) return 'isolation';
  if (LOWER_IDS.has(ex.id)) return 'lower';
  if (ISOLATION_RE.test(ex.name)) return 'isolation';
  if (LOWER_RE.test(ex.name)) return 'lower';
  if (ex.muscleGroup && ISOLATION_MUSCLES.has(ex.muscleGroup)) return 'isolation';
  return ex.muscleGroup === 'Beine' || ex.muscleGroup === 'Gesäß' ? 'lower' : 'upper';
}

const isDumbbell = (ex: ExLike) => ex.freeWeight && (/^db-|hammer-curl|lateral/.test(ex.id) || /kurzhantel|\bKH\b|hammercurl/i.test(ex.name));

/** Gewichtsschritt bei Gewicht `w` (kg) für diese Übung; `equipStep` = Stufe des Geräts */
export function loadStep(ex: ExLike, w: number, equipStep = 2.5): number {
  const equip = equipStep > 0 ? equipStep : 2.5;
  if (w > 0 && isDumbbell(ex)) {
    if (w < 10) return Math.min(1, equip);
    // Kurzhantel-Ständer gehen je Studio in 2er- (12, 14, 16 …) oder 2,5er-Schritten (12,5, 15, 17,5 …) – am aktuellen Gewicht erkennbar
    const on = (step: number) => Math.abs(w / step - Math.round(w / step)) < 1e-6;
    return on(2) && !on(2.5) ? 2 : equip;
  }
  return w >= 100 && loadClass(ex) === 'lower' ? Math.max(equip, 5) : equip;
}

/** Stufe eines Geräts aus den dort benutzten Gewichten: Wer 10 und 11 kg eingestellt hat, kann in 1-kg-Schritten steigern. */
export function usedStep(ex: ExLike, equipStep: number, weights: number[]): number {
  if (isDumbbell(ex)) return equipStep;
  const w = [...new Set(weights)].filter((x) => x > 0).sort((a, b) => a - b);
  const gaps = w.slice(1).map((x, i) => Math.round((x - w[i]) * 100) / 100);
  return Math.min(equipStep, ...gaps.filter((d) => d >= 0.5));
}
