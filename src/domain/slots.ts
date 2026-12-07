import { tr } from '../i18n';
/**
 * Bewegungsplätze und Plan-Vorlagen.
 *
 * Eine Vorlage legt keine Geräte fest, sondern Plätze wie „Horizontal drücken“. Erst im Gym wird
 * daraus eine konkrete Übung: die zuletzt dort gemachte Alternative, sonst die erste, für die es
 * dort ein Gerät gibt, sonst die erste Freihantel-Alternative.
 */

export interface Slot {
  id: string;
  label: string;
  /** Übungs-IDs in Vorzugsreihenfolge */
  alternatives: string[];
  /** Grundübung (3 × 6–10) oder Isolation (3 × 10–15) */
  compound: boolean;
}

export const SLOTS: Slot[] = [
  { id: 'horizontal-push', label: tr('Horizontal drücken'), compound: true, alternatives: ['chest-press', 'bench-press', 'db-bench-press'] },
  { id: 'incline-push', label: tr('Schräg drücken'), compound: true, alternatives: ['incline-chest-press', 'db-incline-press', 'incline-bench-press'] },
  { id: 'vertical-push', label: tr('Vertikal drücken'), compound: true, alternatives: ['shoulder-press', 'db-shoulder-press'] },
  { id: 'vertical-pull', label: tr('Vertikal ziehen'), compound: true, alternatives: ['lat-pulldown', 'pullup', 'assisted-pullup'] },
  { id: 'horizontal-pull', label: tr('Horizontal ziehen'), compound: true, alternatives: ['seated-row', 'cable-row', 't-bar-row', 'high-row', 'db-row'] },
  { id: 'squat', label: tr('Kniebeuge-Muster'), compound: true, alternatives: ['leg-press', 'hack-squat', 'pendulum-squat', 'belt-squat', 'squat'] },
  { id: 'hinge', label: tr('Hüfte strecken'), compound: true, alternatives: ['romanian-deadlift', 'hip-thrust', 'back-extension'] },
  { id: 'chest-iso', label: tr('Brust isoliert'), compound: false, alternatives: ['butterfly', 'cable-fly'] },
  { id: 'lateral-raise', label: tr('Seitheben'), compound: false, alternatives: ['lateral-raise-machine', 'cable-lateral-raise', 'db-lateral-raise'] },
  { id: 'rear-delt', label: tr('Hintere Schulter'), compound: false, alternatives: ['reverse-fly', 'face-pull'] },
  { id: 'biceps', label: tr('Bizeps'), compound: false, alternatives: ['biceps-curl-machine', 'cable-curl', 'db-curl', 'ez-curl'] },
  { id: 'biceps-2', label: tr('Bizeps (Variante)'), compound: false, alternatives: ['hammer-curl', 'cable-curl', 'db-curl'] },
  { id: 'triceps', label: tr('Trizeps'), compound: false, alternatives: ['triceps-press', 'triceps-pushdown', 'dip-machine'] },
  { id: 'triceps-2', label: tr('Trizeps (Variante)'), compound: false, alternatives: ['overhead-triceps', 'triceps-pushdown', 'dips'] },
  { id: 'leg-extension', label: tr('Beinstrecker'), compound: false, alternatives: ['leg-extension'] },
  { id: 'leg-curl', label: tr('Beinbeuger'), compound: false, alternatives: ['leg-curl-seated', 'leg-curl-lying'] },
  { id: 'calves', label: tr('Waden'), compound: false, alternatives: ['calf-raise', 'seated-calf-raise'] },
  { id: 'adductors', label: tr('Adduktoren'), compound: false, alternatives: ['adductor'] },
  { id: 'abs', label: tr('Bauch'), compound: false, alternatives: ['ab-crunch', 'hanging-leg-raise'] },
  { id: 'shrug', label: tr('Nacken'), compound: false, alternatives: ['shrug-machine', 'shrug'] },
];

export const slotById = (id?: string) => SLOTS.find((s) => s.id === id);
/** Wdh.-Bereich je Platz; Einsteiger und „fit bleiben“: Grundübungen 8–12 statt 6–10 (etwas leichter, gut für die Technik) */
export const repsFor = (slot: Slot, easy = false) =>
  slot.compound ? { sets: 3, repMin: easy ? 8 : 6, repMax: easy ? 12 : 10 } : { sets: 3, repMin: 10, repMax: 15 };

export interface Template {
  id: string;
  name: string;
  description: string;
  /** mögliche Trainings pro Woche (erste = Standard) */
  frequencies: number[];
  days: { name: string; slots: string[] }[];
  /** Erklärkarte: für wen, was daran gut ist, was man wissen sollte – bewusst neutral formuliert */
  guide: { fits: string; pro: string; note: string; beginner?: boolean };
}

export const TEMPLATES: Template[] = [
  {
    id: 'upper-lower',
    name: tr('Oberkörper / Unterkörper'),
    description: tr('Oberkörper und Beine im Wechsel, je zwei Varianten.'),
    frequencies: [4],
    guide: {
      fits: tr('du vier Tage pro Woche einplanen kannst.'),
      pro: tr('Mehr Übungen pro Muskel – und trotzdem kommt jeder Muskel zweimal pro Woche dran.'),
      note: tr('Läuft am besten mit festen Tagen, z. B. Mo, Di, Do, Fr.'),
    },
    days: [
      { name: tr('Oberkörper A'), slots: ['horizontal-push', 'horizontal-pull', 'vertical-push', 'vertical-pull', 'lateral-raise', 'biceps', 'triceps'] },
      { name: tr('Unterkörper A'), slots: ['squat', 'hinge', 'leg-extension', 'leg-curl', 'calves', 'abs'] },
      { name: tr('Oberkörper B'), slots: ['incline-push', 'vertical-pull', 'chest-iso', 'horizontal-pull', 'rear-delt', 'triceps-2', 'biceps-2'] },
      { name: tr('Unterkörper B'), slots: ['hinge', 'squat', 'leg-curl', 'leg-extension', 'adductors', 'calves'] },
    ],
  },
  {
    id: 'ppl',
    name: tr('Drücken / Ziehen / Beine'),
    description: tr('Drücken (Brust, Schultern, Trizeps), Ziehen (Rücken, Bizeps), Beine.'),
    frequencies: [3, 6],
    guide: {
      fits: tr('du drei oder sechs Tage pro Woche trainieren willst.'),
      pro: tr('Klare Tage: Brust und Schultern, Rücken und Bizeps, Beine.'),
      note: tr('Mit drei Tagen kommt jeder Muskel einmal pro Woche dran, mit sechs Tagen zweimal.'),
    },
    days: [
      { name: tr('Drücken'), slots: ['horizontal-push', 'incline-push', 'vertical-push', 'lateral-raise', 'triceps'] },
      { name: tr('Ziehen'), slots: ['vertical-pull', 'horizontal-pull', 'rear-delt', 'biceps', 'shrug'] },
      { name: tr('Beine'), slots: ['squat', 'hinge', 'leg-extension', 'leg-curl', 'calves', 'abs'] },
    ],
  },
  {
    id: 'full-body',
    name: tr('Ganzkörper'),
    description: tr('Zwei Ganzkörper-Einheiten im Wechsel – ideal bei wenig Zeit.'),
    frequencies: [3, 2],
    guide: {
      fits: tr('du neu dabei bist oder zwei bis drei Tage pro Woche hast.'),
      pro: tr('Jeder Muskel kommt in jedem Training dran – fällt mal ein Tag aus, ist trotzdem alles trainiert.'),
      note: tr('Pro Muskel ein, zwei Übungen je Training – dafür öfter in der Woche.'),
      beginner: true,
    },
    days: [
      { name: tr('Ganzkörper A'), slots: ['squat', 'horizontal-push', 'vertical-pull', 'leg-curl', 'lateral-raise', 'abs'] },
      { name: tr('Ganzkörper B'), slots: ['hinge', 'incline-push', 'horizontal-pull', 'vertical-push', 'leg-extension', 'biceps'] },
    ],
  },
  {
    id: 'bro-split',
    name: tr('Ein Muskel pro Tag'),
    description: tr('Jeder Muskelbereich hat seinen eigenen Tag.'),
    frequencies: [5],
    guide: {
      fits: tr('du fünf Tage pro Woche trainierst und viele Übungen pro Muskel magst.'),
      pro: tr('Viel Abwechslung – jeder Muskelbereich bekommt seinen eigenen Tag.'),
      note: tr('Jeder Muskel kommt einmal pro Woche dran, dafür mit mehreren Übungen.'),
    },
    days: [
      { name: tr('Brust'), slots: ['horizontal-push', 'incline-push', 'chest-iso', 'triceps'] },
      { name: tr('Rücken'), slots: ['vertical-pull', 'horizontal-pull', 'hinge', 'rear-delt'] },
      { name: tr('Schultern'), slots: ['vertical-push', 'lateral-raise', 'rear-delt', 'shrug'] },
      { name: tr('Beine'), slots: ['squat', 'hinge', 'leg-extension', 'leg-curl', 'calves'] },
      { name: tr('Arme'), slots: ['biceps', 'triceps', 'biceps-2', 'triceps-2', 'abs'] },
    ],
  },
];

/**
 * Welche Übung wird im Gym für einen Platz genommen?
 * @param available Übungen, für die es im Gym ein Gerät gibt
 * @param freeWeight Freihantel-Übungen (gehen überall)
 * @param lastUsed zuletzt in diesem Gym gemachte Alternative dieses Platzes
 */
export function resolveSlot(slot: Slot, available: Set<string>, freeWeight: Set<string>, lastUsed?: string): string {
  if (lastUsed && slot.alternatives.includes(lastUsed) && (available.has(lastUsed) || freeWeight.has(lastUsed))) return lastUsed;
  return slot.alternatives.find((a) => available.has(a)) ?? slot.alternatives.find((a) => freeWeight.has(a)) ?? slot.alternatives[0];
}
