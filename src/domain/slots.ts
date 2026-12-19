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
    alternatives: ['seated-row', 'cable-row', 't-bar-row', 'high-row', 'db-row', 'barbell-row'],
  },
  {
    id: 'pull-2',
    why: tr('Zweite Rückenübung – für einen dichten Rücken'),
    label: tr('Rücken (Variante)'),
    compound: true,
    alternatives: ['high-row', 't-bar-row', 'db-row', 'cable-row', 'seated-row', 'barbell-row'],
  },
  {
    id: 'chest-2',
    why: tr('Zweite Druckübung für die Brust'),
    label: tr('Brust (Variante)'),
    compound: true,
    alternatives: ['decline-chest-press', 'db-bench-press', 'dips', 'smith-bench-press'],
  },
  {
    id: 'squat',
    why: tr('Hauptübung für die Beine'),
    label: tr('Kniebeuge-Muster'),
    compound: true,
    alternatives: ['leg-press', 'hack-squat', 'pendulum-squat', 'belt-squat', 'squat'],
  },
  { id: 'hinge', why: tr('Gesäß und Beinrückseite'), label: tr('Hüfte strecken'), compound: true, alternatives: ['romanian-deadlift', 'hip-thrust', 'back-extension'] },
  {
    id: 'single-leg',
    why: tr('Ein Bein nach dem anderen – Gesäß, Beine und Gleichgewicht'),
    label: tr('Einbeinig'),
    compound: true,
    alternatives: ['bulgarian-split-squat', 'lunges', 'step-up'],
  },
  { id: 'chest-iso', why: tr('Ergänzung für die Brust'), label: tr('Brust isoliert'), compound: false, alternatives: ['butterfly', 'cable-fly', 'db-fly'] },
  {
    id: 'lateral-raise',
    why: tr('Seitliche Schulter – für breitere Schultern'),
    label: tr('Seitheben'),
    compound: false,
    alternatives: ['lateral-raise-machine', 'cable-lateral-raise', 'db-lateral-raise'],
  },
  {
    id: 'rear-delt',
    why: tr('Hintere Schulter – gut für die Haltung'),
    label: tr('Hintere Schulter'),
    compound: false,
    alternatives: ['reverse-fly', 'face-pull', 'rear-delt-fly-db'],
  },
  { id: 'biceps', why: tr('Bizeps gezielt'), label: tr('Bizeps'), compound: false, alternatives: ['biceps-curl-machine', 'cable-curl', 'db-curl', 'ez-curl'] },
  {
    id: 'biceps-2',
    why: tr('Bizeps und Unterarm'),
    label: tr('Bizeps (Variante)'),
    compound: false,
    alternatives: ['hammer-curl', 'preacher-curl', 'incline-db-curl', 'cable-curl'],
  },
  { id: 'triceps', why: tr('Trizeps gezielt'), label: tr('Trizeps'), compound: false, alternatives: ['triceps-press', 'triceps-pushdown', 'dip-machine', 'skullcrusher'] },
  {
    id: 'triceps-2',
    why: tr('Trizeps, langer Kopf'),
    label: tr('Trizeps (Variante)'),
    compound: false,
    alternatives: ['overhead-triceps', 'triceps-pushdown', 'dips', 'db-overhead-triceps'],
  },
  { id: 'leg-extension', why: tr('Vorderer Oberschenkel gezielt'), label: tr('Beinstrecker'), compound: false, alternatives: ['leg-extension'] },
  { id: 'leg-curl', why: tr('Beinrückseite gezielt'), label: tr('Beinbeuger'), compound: false, alternatives: ['leg-curl-seated', 'leg-curl-lying'] },
  { id: 'calves', why: tr('Waden'), label: tr('Waden'), compound: false, alternatives: ['calf-raise', 'seated-calf-raise'] },
  { id: 'glutes', why: tr('Gesäß gezielt'), label: tr('Gesäß'), compound: false, alternatives: ['hip-thrust', 'glute-machine', 'cable-kickback', 'glute-bridge'] },
  { id: 'adductors', why: tr('Innenseite der Oberschenkel'), label: tr('Adduktoren'), compound: false, alternatives: ['adductor'] },
  { id: 'abs', why: tr('Bauch und Rumpfstabilität'), label: tr('Bauch'), compound: false, alternatives: ['ab-crunch', 'hanging-leg-raise'] },
  { id: 'shrug', why: tr('Oberer Rücken und Nacken'), label: tr('Nacken'), compound: false, alternatives: ['shrug-machine', 'shrug'] },
];

export const slotById = (id?: string) => SLOTS.find((s) => s.id === id);

/** Vorliebe beim Anlegen einer Empfehlung */
export type GearStyle = 'machines' | 'mixed' | 'free';
/** Geräteart einer Übung: Freihantel, Körpergewicht oder Maschine/Kabel */
export type GearKind = 'free' | 'body' | 'machine';
const GEAR_RANK: Record<GearStyle, Record<'compound' | 'iso', Record<GearKind, number>>> = {
  machines: { compound: { machine: 0, free: 1, body: 2 }, iso: { machine: 0, free: 1, body: 2 } },
  // Klimmzüge/Dips nur, wenn es keine Freihantel-Variante gibt – für viele zu schwer als Start
  free: { compound: { free: 0, body: 1, machine: 2 }, iso: { free: 0, body: 1, machine: 2 } },
  // Grundübungen mit freien Gewichten, Ergänzungen an Maschine und Kabelzug
  mixed: { compound: { free: 0, machine: 1, body: 2 }, iso: { machine: 0, free: 1, body: 2 } },
};
/** Alternativen eines Platzes nach Vorliebe sortieren (stabil – innerhalb einer Art bleibt die Reihenfolge) */
export const preferredAlternatives = (slot: Slot, style: GearStyle | undefined, kind: (id: string) => GearKind) => {
  if (!style) return slot.alternatives;
  const r = GEAR_RANK[style][slot.compound ? 'compound' : 'iso'];
  return [...slot.alternatives].sort((a, b) => r[kind(a)] - r[kind(b)]);
};

/**
 * Übungen eines Vorlagen-Tags je nach Zeit (immer 3 Sätze pro Übung):
 * ca. 45 min → 5 Übungen, ca. 60 min → 7, mehr als 60 min → 8 (plus Extra-Übung).
 * Faustregel: ein Satz mit Pause (Grundübung 2–3 min, Isolation 1–2 min) dauert rund 2½ Minuten,
 * dazu ca. 5 Minuten Aufwärmen – 45 min ≈ 15 Sätze, 60 min ≈ 21, 75 min ≈ 24.
 */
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
/**
 * Bewegungsmuster: Übungen derselben Gruppe sind praktisch dieselbe Übung (Curl an Maschine, Kabel oder mit Kurzhantel).
 * Eine Vorlage nimmt pro Tag höchstens eine davon – die Variante soll einen anderen Reiz setzen (z. B. Hammercurl).
 */
const MOVEMENTS: string[][] = [
  ['biceps-curl-machine', 'cable-curl', 'db-curl', 'ez-curl', 'barbell-curl'],
  ['triceps-press', 'triceps-pushdown'],
  ['overhead-triceps', 'db-overhead-triceps'],
  ['seated-row', 'cable-row'],
  ['chest-press', 'bench-press', 'db-bench-press', 'smith-bench-press'],
  ['shrug-machine', 'shrug'],
];
export const movementOf = (exerciseId: string) => MOVEMENTS.findIndex((g) => g.includes(exerciseId));

/** Grundübungen ohne eigenen Vorlagen-Platz */
const EXTRA_COMPOUND = new Set([
  'smith-squat',
  'deadlift',
  'smith-incline-press',
  'close-grip-bench-press',
  'decline-bench-press',
  'push-up',
  'overhead-press',
  'arnold-press',
  'smith-shoulder-press',
  'bench-dips',
  'chin-up',
  'inverted-row',
  'front-squat',
  'goblet-squat',
  'db-rdl',
  'sumo-deadlift',
  'trap-bar-deadlift',
  'cable-chest-press',
  'landmine-press',
  'single-arm-cable-row',
  'chest-supported-row',
  'iso-row',
  'close-grip-pulldown',
  'pendlay-row',
  'rack-pull',
  'good-morning',
  'single-leg-press',
  'single-leg-rdl',
  'reverse-lunge',
  'walking-lunge',
]);
/** Compound (mehrgelenkig, z. B. Kniebeuge, Bankdrücken) statt Isolation – braucht längere Pausen */
export const isCompound = (exerciseId: string) => slotOfExercise(exerciseId)?.compound ?? EXTRA_COMPOUND.has(exerciseId);
/**
 * Sätze/Wdh. für eine nachträglich hinzugefügte Übung – abgestuft wie in den Vorlagen (Grundübung 6–10, Isolation 10–15);
 * Übungen ohne Vorlagen-Platz: 8–12, Cardio: 1 Einheit.
 */
export const defaultReps = (exerciseId: string, type?: string) => {
  if (type === 'time_distance') return { sets: 1, repMin: 8, repMax: 12 };
  const slot = slotOfExercise(exerciseId);
  return slot ? repsFor(slot, 'normal') : { sets: 3, repMin: 8, repMax: 12 };
};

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

/**
 * HopTrack-Empfehlungen. Jeder Tag hat 7 Übungen (≈ 60 min): die ersten 5 sind die 45-Minuten-Version
 * (Grundübungen zuerst), `extra` kommt bei mehr als 60 min dazu. Grundlage (Stand der Trainingswissenschaft):
 * etwa 10–20 harte Sätze pro Muskel und Woche, jeder Muskel möglichst zweimal pro Woche, Grundübungen vor Isolation.
 */
export const TEMPLATES: Template[] = [
  {
    id: 'upper-lower',
    name: tr('Upper / Lower'),
    description: tr('Upper/Lower im Wechsel, je zwei Varianten.'),
    frequencies: [4, 3, 5],
    guide: {
      fits: tr('du vier Tage pro Woche einplanen kannst.'),
      pro: tr('Mehr Übungen pro Muskel – und trotzdem kommt jeder Muskel zweimal pro Woche dran.'),
      note: tr('Läuft am besten mit festen Tagen, z. B. Mo, Di, Do, Fr.'),
    },
    days: [
      { name: tr('Upper A'), slots: ['horizontal-push', 'vertical-pull', 'vertical-push', 'horizontal-pull', 'lateral-raise', 'triceps', 'biceps'], extra: 'rear-delt' },
      { name: tr('Lower A'), slots: ['squat', 'hinge', 'leg-curl', 'leg-extension', 'calves', 'adductors', 'abs'], extra: 'glutes' },
      { name: tr('Upper B'), slots: ['incline-push', 'horizontal-pull', 'vertical-pull', 'chest-iso', 'rear-delt', 'triceps-2', 'biceps-2'], extra: 'lateral-raise' },
      { name: tr('Lower B'), slots: ['hinge', 'single-leg', 'leg-extension', 'leg-curl', 'glutes', 'calves', 'abs'], extra: 'adductors' },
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
      { name: 'Push', slots: ['horizontal-push', 'incline-push', 'vertical-push', 'lateral-raise', 'triceps', 'chest-iso', 'triceps-2'], extra: 'abs' },
      { name: 'Pull', slots: ['vertical-pull', 'horizontal-pull', 'pull-2', 'rear-delt', 'biceps', 'biceps-2', 'shrug'], extra: 'abs' },
      { name: 'Legs', slots: ['squat', 'hinge', 'leg-extension', 'leg-curl', 'calves', 'adductors', 'abs'], extra: 'glutes' },
    ],
  },
  {
    id: 'full-body',
    name: tr('Full Body'),
    description: tr('Zwei Full-Body-Einheiten im Wechsel – ideal bei wenig Zeit.'),
    frequencies: [3, 2, 4],
    guide: {
      fits: tr('du neu dabei bist oder zwei bis drei Tage pro Woche hast.'),
      pro: tr('Jeder Muskel kommt in jedem Training dran – fällt mal ein Tag aus, ist trotzdem alles trainiert.'),
      note: tr('Pro Muskel ein, zwei Übungen je Training – dafür öfter in der Woche.'),
      beginner: true,
    },
    days: [
      { name: tr('Full Body A'), slots: ['squat', 'horizontal-push', 'vertical-pull', 'leg-curl', 'lateral-raise', 'triceps', 'abs'], extra: 'calves' },
      { name: tr('Full Body B'), slots: ['hinge', 'incline-push', 'horizontal-pull', 'vertical-push', 'leg-extension', 'biceps', 'calves'], extra: 'abs' },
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
      { name: tr('Brust'), slots: ['horizontal-push', 'incline-push', 'chest-2', 'chest-iso', 'triceps', 'triceps-2', 'abs'], extra: 'lateral-raise' },
      { name: tr('Rücken'), slots: ['vertical-pull', 'horizontal-pull', 'pull-2', 'hinge', 'rear-delt', 'shrug', 'biceps'], extra: 'abs' },
      { name: tr('Schultern'), slots: ['vertical-push', 'lateral-raise', 'rear-delt', 'incline-push', 'shrug', 'triceps', 'abs'], extra: 'biceps' },
      { name: tr('Beine'), slots: ['squat', 'hinge', 'leg-extension', 'leg-curl', 'calves', 'single-leg', 'adductors'], extra: 'abs' },
      { name: tr('Arme'), slots: ['biceps', 'triceps', 'biceps-2', 'triceps-2', 'abs', 'lateral-raise', 'rear-delt'], extra: 'shrug' },
    ],
  },
];

/** Vorschläge, wenn es eine Übung im Gym nicht gibt: die anderen Alternativen aller Plätze, in denen sie vorkommt */
export const alternativesFor = (exerciseId: string): string[] =>
  [...new Set(SLOTS.filter((s) => s.alternatives.includes(exerciseId)).flatMap((s) => s.alternatives))].filter((x) => x !== exerciseId);
