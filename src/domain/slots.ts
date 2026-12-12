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
  /** kurz, warum die Übung im Plan steht – in der Vorschau bei der Einrichtung */
  why: string;
}

export const SLOTS: Slot[] = [
  {
    id: 'horizontal-push',
    why: tr('Hauptübung für Brust, Schulter und Trizeps'),
    label: tr('Horizontal drücken'),
    compound: true,
    alternatives: ['chest-press', 'bench-press', 'db-bench-press'],
  },
  {
    id: 'incline-push',
    why: tr('Obere Brust und Schulter'),
    label: tr('Schräg drücken'),
    compound: true,
    alternatives: ['incline-chest-press', 'db-incline-press', 'incline-bench-press'],
  },
  { id: 'vertical-push', why: tr('Hauptübung für die Schultern'), label: tr('Vertikal drücken'), compound: true, alternatives: ['shoulder-press', 'db-shoulder-press'] },
  { id: 'vertical-pull', why: tr('Hauptübung für den breiten Rücken'), label: tr('Vertikal ziehen'), compound: true, alternatives: ['lat-pulldown', 'pullup', 'assisted-pullup'] },
  {
    id: 'horizontal-pull',
    why: tr('Rückenmitte – gut für die Haltung'),
    label: tr('Horizontal ziehen'),
    compound: true,
    alternatives: ['seated-row', 'cable-row', 't-bar-row', 'high-row', 'db-row'],
  },
  {
    id: 'squat',
    why: tr('Hauptübung für die Beine'),
    label: tr('Kniebeuge-Muster'),
    compound: true,
    alternatives: ['leg-press', 'hack-squat', 'pendulum-squat', 'belt-squat', 'squat'],
  },
  { id: 'hinge', why: tr('Gesäß und Beinrückseite'), label: tr('Hüfte strecken'), compound: true, alternatives: ['romanian-deadlift', 'hip-thrust', 'back-extension'] },
  { id: 'chest-iso', why: tr('Ergänzung für die Brust'), label: tr('Brust isoliert'), compound: false, alternatives: ['butterfly', 'cable-fly'] },
  {
    id: 'lateral-raise',
    why: tr('Seitliche Schulter – für breitere Schultern'),
    label: tr('Seitheben'),
    compound: false,
    alternatives: ['lateral-raise-machine', 'cable-lateral-raise', 'db-lateral-raise'],
  },
  { id: 'rear-delt', why: tr('Hintere Schulter – gut für die Haltung'), label: tr('Hintere Schulter'), compound: false, alternatives: ['reverse-fly', 'face-pull'] },
  { id: 'biceps', why: tr('Bizeps gezielt'), label: tr('Bizeps'), compound: false, alternatives: ['biceps-curl-machine', 'cable-curl', 'db-curl', 'ez-curl'] },
  { id: 'biceps-2', why: tr('Bizeps und Unterarm'), label: tr('Bizeps (Variante)'), compound: false, alternatives: ['hammer-curl', 'cable-curl', 'db-curl'] },
  { id: 'triceps', why: tr('Trizeps gezielt'), label: tr('Trizeps'), compound: false, alternatives: ['triceps-press', 'triceps-pushdown', 'dip-machine'] },
  { id: 'triceps-2', why: tr('Trizeps, langer Kopf'), label: tr('Trizeps (Variante)'), compound: false, alternatives: ['overhead-triceps', 'triceps-pushdown', 'dips'] },
  { id: 'leg-extension', why: tr('Vorderer Oberschenkel gezielt'), label: tr('Beinstrecker'), compound: false, alternatives: ['leg-extension'] },
  { id: 'leg-curl', why: tr('Beinrückseite gezielt'), label: tr('Beinbeuger'), compound: false, alternatives: ['leg-curl-seated', 'leg-curl-lying'] },
  { id: 'calves', why: tr('Waden'), label: tr('Waden'), compound: false, alternatives: ['calf-raise', 'seated-calf-raise'] },
  { id: 'adductors', why: tr('Innenseite der Oberschenkel'), label: tr('Adduktoren'), compound: false, alternatives: ['adductor'] },
  { id: 'abs', why: tr('Bauch und Rumpfstabilität'), label: tr('Bauch'), compound: false, alternatives: ['ab-crunch', 'hanging-leg-raise'] },
  { id: 'shrug', why: tr('Oberer Rücken und Nacken'), label: tr('Nacken'), compound: false, alternatives: ['shrug-machine', 'shrug'] },
];

export const slotById = (id?: string) => SLOTS.find((s) => s.id === id);

/** Übungen eines Vorlagen-Tags je nach Zeit: ca. 45 min → höchstens 5 (Grundübungen zuerst), über 60 min → plus Extra-Übung */
export const slotsForTime = (day: { slots: string[]; extra?: string }, minutes?: number) =>
  minutes && minutes <= 45 ? day.slots.slice(0, 5) : minutes && minutes > 60 && day.extra && !day.slots.includes(day.extra) ? [...day.slots, day.extra] : day.slots;
/**
 * Wdh.-Bereiche: normal Grundübungen 6–10, Isolation 10–15.
 * easy (Einsteiger, fit bleiben, abnehmen): Grundübungen 8–12 – etwas leichter, gut für die Technik.
 * strength (stärker werden): Grundübungen 5–8, Isolation 8–12.
 */
export type RepStyle = 'normal' | 'easy' | 'strength';
export const repsFor = (slot: Slot, style: RepStyle | boolean = 'normal') => {
  const st = style === true ? 'easy' : style === false ? 'normal' : style;
  if (slot.compound) return st === 'easy' ? { sets: 3, repMin: 8, repMax: 12 } : st === 'strength' ? { sets: 3, repMin: 5, repMax: 8 } : { sets: 3, repMin: 6, repMax: 10 };
  return st === 'strength' ? { sets: 3, repMin: 8, repMax: 12 } : { sets: 3, repMin: 10, repMax: 15 };
};
/** Platz zu einer Übung (erste Vorlage, in der sie als Alternative steht) */
export const slotOfExercise = (exerciseId: string) => SLOTS.find((x) => x.alternatives.includes(exerciseId));

export interface Template {
  id: string;
  name: string;
  description: string;
  /** mögliche Trainings pro Woche (erste = Standard) */
  frequencies: number[];
  /** extra: eine Übung mehr, wenn du länger trainierst (über 60 Minuten) */
  days: { name: string; slots: string[]; extra?: string }[];
  /** Erklärkarte: für wen, was daran gut ist, was man wissen sollte – bewusst neutral formuliert */
  guide: { fits: string; pro: string; note: string; beginner?: boolean };
}

export const TEMPLATES: Template[] = [
  {
    id: 'upper-lower',
    name: tr('Upper / Lower'),
    description: tr('Oberkörper und Beine im Wechsel, je zwei Varianten.'),
    frequencies: [4, 3, 5],
    guide: {
      fits: tr('du vier Tage pro Woche einplanen kannst.'),
      pro: tr('Mehr Übungen pro Muskel – und trotzdem kommt jeder Muskel zweimal pro Woche dran.'),
      note: tr('Läuft am besten mit festen Tagen, z. B. Mo, Di, Do, Fr.'),
    },
    days: [
      { name: tr('Upper A'), slots: ['horizontal-push', 'horizontal-pull', 'vertical-push', 'vertical-pull', 'lateral-raise', 'biceps', 'triceps'], extra: 'abs' },
      { name: tr('Lower A'), slots: ['squat', 'hinge', 'leg-extension', 'leg-curl', 'calves', 'abs'], extra: 'adductors' },
      { name: tr('Upper B'), slots: ['incline-push', 'vertical-pull', 'chest-iso', 'horizontal-pull', 'rear-delt', 'triceps-2', 'biceps-2'], extra: 'lateral-raise' },
      { name: tr('Lower B'), slots: ['hinge', 'squat', 'leg-curl', 'leg-extension', 'adductors', 'calves'], extra: 'abs' },
    ],
  },
  {
    id: 'ppl',
    name: tr('Push / Pull / Legs'),
    description: tr('Push (Brust, Schultern, Trizeps), Pull (Rücken, Bizeps), Legs (Beine).'),
    frequencies: [3, 4, 5, 6],
    guide: {
      fits: tr('du drei oder sechs Tage pro Woche trainieren willst.'),
      pro: tr('Klare Tage: Brust und Schultern, Rücken und Bizeps, Beine.'),
      note: tr('Mit drei Tagen kommt jeder Muskel einmal pro Woche dran, mit sechs Tagen zweimal.'),
    },
    days: [
      { name: 'Push', slots: ['horizontal-push', 'incline-push', 'vertical-push', 'lateral-raise', 'triceps'], extra: 'chest-iso' },
      { name: 'Pull', slots: ['vertical-pull', 'horizontal-pull', 'rear-delt', 'biceps', 'shrug'], extra: 'biceps-2' },
      { name: 'Legs', slots: ['squat', 'hinge', 'leg-extension', 'leg-curl', 'calves', 'abs'], extra: 'adductors' },
    ],
  },
  {
    id: 'full-body',
    name: tr('Ganzkörper'),
    description: tr('Zwei Ganzkörper-Einheiten im Wechsel – ideal bei wenig Zeit.'),
    frequencies: [3, 2, 4],
    guide: {
      fits: tr('du neu dabei bist oder zwei bis drei Tage pro Woche hast.'),
      pro: tr('Jeder Muskel kommt in jedem Training dran – fällt mal ein Tag aus, ist trotzdem alles trainiert.'),
      note: tr('Pro Muskel ein, zwei Übungen je Training – dafür öfter in der Woche.'),
      beginner: true,
    },
    days: [
      { name: tr('Ganzkörper A'), slots: ['squat', 'horizontal-push', 'vertical-pull', 'leg-curl', 'lateral-raise', 'abs'], extra: 'triceps' },
      { name: tr('Ganzkörper B'), slots: ['hinge', 'incline-push', 'horizontal-pull', 'vertical-push', 'leg-extension', 'biceps'], extra: 'calves' },
    ],
  },
  {
    id: 'bro-split',
    name: 'Bro-Split',
    description: tr('Jeder Muskelbereich hat seinen eigenen Tag.'),
    frequencies: [5],
    guide: {
      fits: tr('du fünf Tage pro Woche trainierst und viele Übungen pro Muskel magst.'),
      pro: tr('Viel Abwechslung – jeder Muskelbereich bekommt seinen eigenen Tag.'),
      note: tr('Jeder Muskel kommt einmal pro Woche dran, dafür mit mehreren Übungen.'),
    },
    days: [
      { name: tr('Brust'), slots: ['horizontal-push', 'incline-push', 'chest-iso', 'triceps'], extra: 'triceps-2' },
      { name: tr('Rücken'), slots: ['vertical-pull', 'horizontal-pull', 'hinge', 'rear-delt'], extra: 'biceps' },
      { name: tr('Schultern'), slots: ['vertical-push', 'lateral-raise', 'rear-delt', 'shrug'], extra: 'abs' },
      { name: tr('Beine'), slots: ['squat', 'hinge', 'leg-extension', 'leg-curl', 'calves'], extra: 'adductors' },
      { name: tr('Arme'), slots: ['biceps', 'triceps', 'biceps-2', 'triceps-2', 'abs'] },
    ],
  },
];

/** Vorschläge, wenn es eine Übung im Gym nicht gibt: die anderen Alternativen aller Plätze, in denen sie vorkommt */
export const alternativesFor = (exerciseId: string): string[] =>
  [...new Set(SLOTS.filter((s) => s.alternatives.includes(exerciseId)).flatMap((s) => s.alternatives))].filter((x) => x !== exerciseId);
