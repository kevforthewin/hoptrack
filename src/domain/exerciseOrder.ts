/**
 * Einheitliche Reihenfolge für Übungslisten – so, wie man im Gym trainiert:
 * 1. Muskelgruppe (große zuerst: Brust, Rücken, Schultern, Beine … kleine wie Arme, Waden, Bauch zuletzt)
 * 2. Bewegungsmuster (Grundübungen vor Isolation; flach → schräg → Fliegende; Kniebeuge → Presse → Beinstrecker …)
 * 3. Gerät (Langhantel → Kurzhantel → Maschine/Kabel), dann Name (links vor rechts).
 */
import { canonMuscle } from './planVolume';
import { loadClass } from './loadStep';

export interface OrderEx {
  id: string;
  name: string;
  muscleGroup?: string;
  freeWeight?: boolean;
}

export const TRAINING_MUSCLE_ORDER = [
  'Brust',
  'Rücken',
  'Schultern',
  'Hintere Schulter',
  'Quadrizeps',
  'Beinbeuger',
  'Gesäß',
  'Adduktoren',
  'Abduktoren',
  'Unterer Rücken',
  'Trizeps',
  'Bizeps',
  'Unterarme',
  'Nacken',
  'Waden',
  'Bauch',
];

/** Bewegungsmuster in Trainingsreihenfolge (erstes passendes gewinnt) */
const PATTERNS: RegExp[] = [
  /kniebeuge|squat|kreuzheb|deadlift/i,
  /beinpresse|leg press|hackenschmidt|pendel/i,
  /ausfallschritt|lunge|hip ?thrust/i,
  /^(?!.*(schräg|incline|negativ|decline)).*(bankdrück|bench|brustpresse|chest press)/i,
  /schräg|incline/i,
  /negativ|decline|dips/i,
  /klimmz|pull-?up|\bchin-?up/i,
  /latzug|pull ?down|lat /i,
  /rudern|row/i,
  /pullover/i,
  /schulterdr|schulterpresse|shoulder press|overhead press|military/i,
  /butterfly|fly|fliegend|pec/i,
  /seitheb|lateral/i,
  /face ?pull|reverse|rear|außenrot|aussenrot/i,
  /rumänisch|romanian/i,
  /beinbeuger|leg curl/i,
  /beinstrecker|leg extension/i,
  /gesäß|glute/i,
  /addukt/i,
  /abdukt/i,
  /rückenstreck|back extension|hyperext/i,
  /(trizeps|triceps).*(drück|press|dip)|close/i,
  /überkopf|overhead|french|skull/i,
  /pushdown|pressdown|trizeps|triceps/i,
  /sz|ez|langhantel.*curl|curl.*langhantel/i,
  /hammer/i,
  /preacher|scott/i,
  /curl|bizeps|biceps/i,
  /shrug/i,
  /wade|calf/i,
  /crunch|bauch|ab |rotation|beinheben/i,
];

const equipRank = (e: OrderEx) => (/\b(lh|langhantel)\b|\(langhantel\)|kniebeuge|kreuzheb/i.test(e.name) ? 0 : e.freeWeight ? 1 : /kabel|cable/i.test(e.name) ? 3 : 2);

export function exerciseKey(e: OrderEx): [number, number, number, number, string] {
  const m = TRAINING_MUSCLE_ORDER.indexOf(canonMuscle(e.muscleGroup ?? ''));
  const pattern = PATTERNS.findIndex((re) => re.test(e.name));
  return [m === -1 ? 99 : m, loadClass(e) === 'isolation' ? 1 : 0, pattern === -1 ? 99 : pattern, equipRank(e), e.name.toLocaleLowerCase('de')];
}

export function compareExercises(a: OrderEx, b: OrderEx): number {
  const ka = exerciseKey(a);
  const kb = exerciseKey(b);
  for (let i = 0; i < 4; i++) if (ka[i] !== kb[i]) return (ka[i] as number) - (kb[i] as number);
  return ka[4].localeCompare(kb[4], 'de');
}

/**
 * Speziellere Übungen: beim Durchblättern stehen sie hinter den gängigen ihrer Muskelgruppe, damit die Liste mit den bekannten anfängt.
 * Gilt nur fürs Aussuchen – im Plan und Training zählt `compareExercises`.
 */
const SPECIAL = new Set([
  'bodyweight-squat',
  'db-skullcrusher',
  'ez-overhead-triceps',
  'decline-situp',
  'band-pullup',
  'neutral-pullup',
  'smith-row',
  'single-leg-calf-raise',
  'db-incline-fly',
  'seated-overhead-press',
  'reverse-crunch',
  'single-leg-rdl',
  'floor-press',
  'cable-bench-fly',
  'feet-elevated-push-up',
  'hands-elevated-push-up',
  'db-pullover',
  'underhand-barbell-row',
  'pendlay-row',
  'meadows-row',
  'inverted-row',
  'rack-pull',
  'deficit-deadlift',
  'single-arm-pulldown',
  'wide-cable-row',
  'upright-row',
  'cable-upright-row',
  'landmine-press',
  'y-raise',
  'cable-y-raise',
  'push-press',
  'plate-front-raise',
  'db-seated-lateral-raise',
  'db-incline-lateral-raise',
  'internal-rotation',
  'turkish-get-up',
  'reverse-curl',
  'cross-body-hammer-curl',
  'high-cable-curl',
  'incline-hammer-curl',
  'db-zottman-curl',
  'drag-curl',
  'spider-curl',
  'bayesian-curl',
  'reverse-grip-pushdown',
  'jm-press',
  'close-grip-push-up',
  'sissy-squat',
  'box-squat',
  'zercher-squat',
  'db-split-squat',
  'lateral-lunge',
  'thruster',
  'burpee',
  'box-jump',
  'sled-push',
  'good-morning',
  'nordic-curl',
  'glute-ham-raise',
  'stiff-leg-deadlift',
  'single-leg-curl',
  'single-leg-extension',
  'power-clean',
  'single-leg-hip-thrust',
  'reverse-hyper',
  'pull-through',
  'kettlebell-swing',
  'toes-to-bar',
  'v-up',
  'hollow-hold',
  'bird-dog',
  'landmine-rotation',
  'dead-bug',
  'mountain-climber',
  'db-side-bend',
  'incline-cable-fly',
  'db-squeeze-press',
  'knee-push-up',
  'renegade-row',
  'superman',
  'single-arm-db-press',
  'pike-push-up',
  'battle-ropes',
  'incline-reverse-fly',
  'trap-bar-shrug',
  'smith-shrug',
  'cross-cable-triceps',
  'cable-reverse-curl',
  'behind-back-wrist-curl',
  'sumo-squat',
  'pistol-squat',
  'jump-squat',
  'wall-sit',
  'reverse-nordic',
  'ball-leg-curl',
  'cossack-squat',
  'copenhagen-plank',
  'kettlebell-deadlift',
  'curtsy-lunge',
  'single-leg-glute-bridge',
  'donkey-kick',
  'fire-hydrant',
  'band-walk',
  'donkey-calf-raise',
  'flutter-kicks',
  'heel-taps',
  'plank-shoulder-tap',
  'bench-knee-tuck',
  'low-woodchopper',
  'suitcase-carry',
  'medball-slam',
  'wall-ball',
  'high-knees',
  'jumping-jacks',
]);

/** Reihenfolge beim Aussuchen: Muskelgruppe, gängige vor speziellen, dann wie im Training */
export function compareForPicking(a: OrderEx, b: OrderEx): number {
  return exerciseKey(a)[0] - exerciseKey(b)[0] || Number(SPECIAL.has(a.id)) - Number(SPECIAL.has(b.id)) || compareExercises(a, b);
}
