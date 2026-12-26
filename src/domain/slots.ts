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
  // Pläne nur mit Maschinen: Die Hüftstreckung an der Maschine trainiert vor allem das Gesäß – dann kommt hier ein zweiter Beinbeuger
  {
    id: 'leg-curl-2',
    why: tr('Beinrückseite gezielt'),
    label: tr('Beinbeuger (Variante)'),
    compound: false,
    alternatives: ['leg-curl-lying', 'leg-curl-seated', 'romanian-deadlift'],
  },
  { id: 'calves', why: tr('Waden'), label: tr('Waden'), compound: false, alternatives: ['calf-raise', 'seated-calf-raise'] },
  { id: 'glutes', why: tr('Gesäß gezielt'), label: tr('Gesäß'), compound: false, alternatives: ['hip-thrust', 'glute-machine', 'cable-kickback', 'glute-bridge'] },
  { id: 'adductors', why: tr('Innenseite der Oberschenkel'), label: tr('Adduktoren'), compound: false, alternatives: ['adductor'] },
  { id: 'abductors', why: tr('Seitliches Gesäß'), label: tr('Abduktoren'), compound: false, alternatives: ['abductor', 'cable-abduction'] },
  { id: 'abs', why: tr('Bauch und Rumpfstabilität'), label: tr('Bauch'), compound: false, alternatives: ['ab-crunch', 'hanging-leg-raise', 'cable-crunch'] },
  {
    id: 'lat-iso',
    why: tr('Breiter Rücken gezielt – ohne dass der Bizeps mithilft'),
    label: tr('Latissimus gezielt'),
    compound: false,
    alternatives: ['straight-arm-pulldown', 'pullover'],
  },
  { id: 'lower-back', why: tr('Unterer Rücken gezielt'), label: tr('Unterer Rücken'), compound: false, alternatives: ['back-extension'] },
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
  'db-squeeze-press',
  'knee-push-up',
  'assisted-dip',
  'db-bent-over-row',
  'renegade-row',
  'single-arm-db-press',
  'pike-push-up',
  'sumo-squat',
  'pistol-squat',
  'jump-squat',
  'cossack-squat',
  'kettlebell-deadlift',
  'curtsy-lunge',
  'hip-thrust-machine',
  'medball-slam',
  'wall-ball',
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
  'db-decline-press',
  'floor-press',
  'feet-elevated-push-up',
  'hands-elevated-push-up',
  'neutral-pulldown',
  'single-arm-pulldown',
  'neutral-pullup',
  'band-pullup',
  'underhand-barbell-row',
  'smith-row',
  'chest-supported-t-bar-row',
  'meadows-row',
  'wide-cable-row',
  'seated-overhead-press',
  'db-standing-shoulder-press',
  'push-press',
  'jm-press',
  'close-grip-push-up',
  'bodyweight-squat',
  'box-squat',
  'zercher-squat',
  'db-split-squat',
  'smith-split-squat',
  'lateral-lunge',
  'smith-lunge',
  'stiff-leg-deadlift',
  'smith-rdl',
  'deficit-deadlift',
  'single-leg-hip-thrust',
  'smith-hip-thrust',
  'power-clean',
  'thruster',
  'turkish-get-up',
  'burpee',
  'box-jump',
  'sled-push',
  'farmers-walk',
]);
/** Compound (mehrgelenkig, z. B. Kniebeuge, Bankdrücken) statt Isolation – braucht längere Pausen */
export const isCompound = (exerciseId: string) => slotOfExercise(exerciseId)?.compound ?? EXTRA_COMPOUND.has(exerciseId);
const HOLDS = new Set(['plank', 'side-plank', 'hollow-hold', 'dead-hang', 'farmers-walk', 'sled-push', 'suitcase-carry', 'wall-sit', 'battle-ropes']);
/**
 * Sätze/Wdh. für eine nachträglich hinzugefügte Übung – abgestuft wie in den Vorlagen (Grundübung 6–10, Isolation 10–15);
 * Übungen ohne Vorlagen-Platz: 8–12, Cardio: 1 Einheit.
 */
export const defaultReps = (exerciseId: string, type?: string) => {
  // Halten und Tragen: mehrere Durchgänge, Cardio: 1 Einheit
  if (type === 'time_distance') return { sets: HOLDS.has(exerciseId) ? 3 : 1, repMin: 8, repMax: 12 };
  const slot = slotOfExercise(exerciseId);
  return slot ? repsFor(slot, 'normal') : { sets: 3, repMin: 8, repMax: 12 };
};

/** Übung eines Vorlagen-Tags mit Sets bei ca. 45, 60 und mehr als 60 Minuten (0 = nicht dabei) */
export type TemplateEntry = [slot: string, at45: number, at60: number, at75: number];
export interface Template {
  id: string;
  name: string;
  /** mögliche Trainings pro Woche (erste = Standard) */
  frequencies: number[];
  /** jeder Muskel hat genau einen Tag: keine Übung an zwei Tagen (sonst ist Wiederholen gewollt – öfter üben, schneller steigern) */
  noRepeat?: boolean;
  days: { name: string; plan: TemplateEntry[] }[];
}

/**
 * HopTrack-Empfehlungen. Reihenfolge = Wichtigkeit: Grundübungen zuerst, von hinten wird gekürzt (domain/planBuilder.ts).
 * Bei wenig Zeit fällt kein großer Muskel weg – kleine Übungen bekommen weniger Sets oder entfallen.
 * `planBuilder.test.ts` prüft für alle Antworten der Einrichtung: jeder große Muskel mindestens 6 Sets pro Woche, Zeit passt.
 */
export const TEMPLATES: Template[] = [
  {
    id: 'upper-lower',
    name: tr('Upper / Lower'),
    frequencies: [4, 3, 5],
    days: [
      {
        name: tr('Upper A'),
        plan: [
          ['horizontal-push', 3, 3, 3],
          ['vertical-pull', 3, 3, 3],
          ['vertical-push', 3, 3, 3],
          ['horizontal-pull', 3, 3, 3],
          ['lateral-raise', 0, 2, 3],
          ['triceps', 2, 2, 3],
          ['biceps', 0, 2, 3],
        ],
      },
      {
        name: tr('Lower A'),
        plan: [
          ['squat', 3, 3, 3],
          ['hinge', 0, 3, 3],
          ['leg-extension', 3, 3, 3],
          ['leg-curl', 3, 3, 3],
          ['calves', 3, 3, 3],
          ['abs', 3, 3, 3],
          ['abductors', 0, 0, 3],
        ],
      },
      {
        name: tr('Upper B'),
        plan: [
          ['incline-push', 3, 3, 3],
          ['horizontal-pull', 3, 3, 3],
          ['vertical-pull', 3, 3, 3],
          ['chest-iso', 3, 3, 3],
          ['rear-delt', 0, 2, 3],
          ['triceps-2', 2, 3, 3],
          ['biceps-2', 3, 3, 3],
        ],
      },
      {
        name: tr('Lower B'),
        plan: [
          ['hinge', 3, 3, 3],
          ['single-leg', 3, 3, 3],
          ['leg-extension', 0, 2, 3],
          ['leg-curl', 3, 3, 3],
          ['calves', 2, 3, 3],
          ['abs', 2, 2, 3],
          ['adductors', 0, 0, 3],
        ],
      },
    ],
  },
  {
    id: 'ppl',
    name: tr('Push / Pull / Legs'),
    frequencies: [3, 4, 5, 6],
    days: [
      {
        name: 'Push',
        plan: [
          ['horizontal-push', 3, 3, 3],
          ['incline-push', 3, 3, 3],
          ['vertical-push', 3, 3, 3],
          ['lateral-raise', 2, 3, 3],
          ['chest-iso', 0, 2, 3],
          ['triceps', 3, 3, 3],
          ['triceps-2', 0, 0, 3],
        ],
      },
      {
        name: 'Pull',
        plan: [
          ['vertical-pull', 3, 3, 3],
          ['horizontal-pull', 3, 3, 3],
          ['pull-2', 3, 3, 3],
          ['rear-delt', 2, 3, 3],
          ['biceps', 3, 3, 3],
          ['biceps-2', 0, 2, 3],
          ['abs', 0, 0, 3],
        ],
      },
      {
        name: 'Legs',
        plan: [
          ['squat', 3, 3, 3],
          ['hinge', 3, 3, 3],
          ['leg-extension', 3, 3, 3],
          ['leg-curl', 3, 3, 3],
          ['calves', 2, 3, 3],
          ['abs', 2, 3, 3],
          ['abductors', 0, 0, 3],
        ],
      },
    ],
  },
  {
    id: 'full-body',
    name: tr('Full Body'),
    frequencies: [3, 2, 4],
    days: [
      {
        name: tr('Full Body A'),
        plan: [
          ['squat', 3, 3, 3],
          ['horizontal-push', 3, 3, 3],
          ['vertical-pull', 3, 3, 3],
          ['leg-curl', 3, 3, 3],
          ['lateral-raise', 0, 0, 3],
          ['biceps', 3, 3, 3],
          ['abs', 2, 2, 2],
          ['triceps', 2, 2, 3],
        ],
      },
      {
        name: tr('Full Body B'),
        plan: [
          ['hinge', 3, 3, 3],
          ['incline-push', 3, 3, 3],
          ['horizontal-pull', 3, 3, 3],
          ['vertical-push', 3, 3, 3],
          ['leg-extension', 3, 3, 3],
          ['calves', 0, 3, 3],
          ['rear-delt', 0, 0, 2],
          ['abductors', 0, 0, 2],
        ],
      },
    ],
  },
  {
    id: 'bro-split',
    name: 'Bro-Split',
    frequencies: [5],
    noRepeat: true,
    days: [
      {
        name: tr('Brust'),
        plan: [
          ['horizontal-push', 3, 4, 4],
          ['incline-push', 3, 4, 4],
          ['chest-2', 3, 3, 4],
          ['chest-iso', 3, 3, 4],
        ],
      },
      {
        name: tr('Rücken'),
        plan: [
          ['vertical-pull', 3, 4, 4],
          ['horizontal-pull', 3, 3, 4],
          ['pull-2', 3, 3, 4],
          ['lat-iso', 3, 3, 3],
          ['lower-back', 0, 2, 3],
        ],
      },
      {
        name: tr('Schultern'),
        plan: [
          ['vertical-push', 3, 4, 4],
          ['lateral-raise', 3, 4, 4],
          ['rear-delt', 3, 3, 4],
          ['shrug', 2, 3, 4],
          ['abs', 2, 3, 3],
        ],
      },
      {
        name: tr('Beine'),
        plan: [
          ['squat', 3, 3, 3],
          ['hinge', 3, 3, 3],
          ['single-leg', 0, 0, 3],
          ['leg-extension', 3, 3, 3],
          ['leg-curl', 3, 3, 3],
          ['calves', 3, 3, 3],
          ['abductors', 0, 2, 3],
        ],
      },
      {
        name: tr('Arme'),
        plan: [
          ['biceps', 3, 4, 4],
          ['triceps', 3, 4, 4],
          ['biceps-2', 3, 3, 4],
          ['triceps-2', 3, 3, 4],
          ['abs', 2, 3, 3],
        ],
      },
    ],
  },
];

/** Ähnliche Übungen ohne Vorlagen-Platz (gleicher Muskel, gleiche Bewegung), die gängigsten zuerst */
const FAMILIES: string[][] = [
  ['db-bench-press', 'chest-press', 'floor-press', 'cable-chest-press', 'push-up', 'smith-bench-press', 'db-squeeze-press'],
  ['push-up', 'hands-elevated-push-up', 'feet-elevated-push-up', 'close-grip-push-up', 'knee-push-up', 'db-bench-press'],
  ['decline-chest-press', 'dips', 'assisted-dip', 'decline-bench-press', 'db-decline-press', 'high-cable-fly'],
  ['db-incline-press', 'incline-chest-press', 'smith-incline-press', 'db-incline-fly', 'low-cable-fly', 'incline-cable-fly', 'landmine-press'],
  ['butterfly', 'cable-fly', 'db-fly', 'high-cable-fly', 'low-cable-fly', 'cable-bench-fly', 'db-incline-fly', 'incline-cable-fly'],
  ['pullover', 'straight-arm-pulldown', 'db-pullover'],
  ['lat-pulldown', 'neutral-pulldown', 'close-grip-pulldown', 'single-arm-pulldown', 'pullup', 'chin-up', 'neutral-pullup', 'band-pullup', 'assisted-pullup'],
  ['barbell-row', 'underhand-barbell-row', 'pendlay-row', 'smith-row', 't-bar-row', 'db-row', 'db-bent-over-row'],
  ['chest-supported-row', 'chest-supported-t-bar-row', 't-bar-row', 'seated-row', 'cable-row', 'inverted-row'],
  ['cable-row', 'wide-cable-row', 'seated-row', 'high-row', 'inverted-row'],
  ['db-row', 'single-arm-cable-row', 'iso-row', 'meadows-row', 'renegade-row', 'db-bent-over-row'],
  [
    'db-shoulder-press',
    'shoulder-press',
    'overhead-press',
    'seated-overhead-press',
    'db-standing-shoulder-press',
    'smith-shoulder-press',
    'arnold-press',
    'landmine-press',
    'push-press',
    'single-arm-db-press',
    'pike-push-up',
  ],
  [
    'db-lateral-raise',
    'cable-lateral-raise',
    'lateral-raise-machine',
    'db-seated-lateral-raise',
    'db-incline-lateral-raise',
    'upright-row',
    'cable-upright-row',
    'y-raise',
    'cable-y-raise',
  ],
  ['db-front-raise', 'cable-front-raise', 'plate-front-raise'],
  ['reverse-fly', 'cable-reverse-fly', 'rear-delt-fly-db', 'incline-reverse-fly', 'face-pull'],
  ['shrug', 'shrug-machine', 'barbell-shrug', 'trap-bar-shrug', 'smith-shrug'],
  ['external-rotation', 'face-pull'],
  ['internal-rotation', 'external-rotation'],
  ['barbell-curl', 'ez-curl', 'db-curl', 'cable-curl', 'drag-curl', 'single-arm-cable-curl'],
  ['cable-curl', 'single-arm-cable-curl', 'high-cable-curl', 'bayesian-curl', 'db-curl'],
  ['preacher-curl', 'biceps-curl-machine', 'cable-preacher-curl', 'db-preacher-curl', 'spider-curl', 'concentration-curl'],
  ['hammer-curl', 'rope-hammer-curl', 'cross-body-hammer-curl', 'incline-hammer-curl', 'reverse-curl', 'db-zottman-curl', 'cable-reverse-curl'],
  ['triceps-pushdown', 'rope-pushdown', 'triceps-press', 'single-arm-pushdown', 'reverse-grip-pushdown', 'cable-triceps-kickback', 'triceps-kickback', 'cross-cable-triceps'],
  ['overhead-triceps', 'db-overhead-triceps', 'ez-overhead-triceps', 'single-arm-overhead-triceps'],
  ['skullcrusher', 'db-skullcrusher', 'overhead-triceps', 'jm-press'],
  ['close-grip-bench-press', 'dip-machine', 'bench-dips', 'close-grip-push-up', 'jm-press'],
  ['wrist-curl', 'reverse-wrist-curl', 'behind-back-wrist-curl', 'reverse-curl'],
  ['farmers-walk', 'suitcase-carry', 'dead-hang', 'wrist-curl'],
  ['squat', 'smith-squat', 'front-squat', 'goblet-squat', 'box-squat', 'zercher-squat', 'bodyweight-squat', 'leg-press', 'sumo-squat'],
  ['bodyweight-squat', 'wall-sit', 'jump-squat', 'pistol-squat', 'goblet-squat'],
  [
    'bulgarian-split-squat',
    'db-split-squat',
    'smith-split-squat',
    'lunges',
    'reverse-lunge',
    'walking-lunge',
    'smith-lunge',
    'lateral-lunge',
    'single-leg-press',
    'step-up',
    'curtsy-lunge',
    'pistol-squat',
  ],
  ['leg-extension', 'single-leg-extension', 'sissy-squat', 'reverse-nordic', 'wall-sit'],
  ['leg-curl-seated', 'leg-curl-lying', 'standing-leg-curl', 'single-leg-curl', 'nordic-curl', 'glute-ham-raise', 'ball-leg-curl'],
  ['romanian-deadlift', 'db-rdl', 'smith-rdl', 'stiff-leg-deadlift', 'good-morning', 'single-leg-rdl'],
  ['deadlift', 'trap-bar-deadlift', 'sumo-deadlift', 'rack-pull', 'deficit-deadlift', 'kettlebell-deadlift'],
  ['back-extension', 'back-extension-machine', 'reverse-hyper', 'superman', 'good-morning'],
  ['hip-thrust', 'hip-thrust-machine', 'smith-hip-thrust', 'glute-bridge', 'single-leg-glute-bridge', 'single-leg-hip-thrust', 'pull-through', 'reverse-hyper', 'kettlebell-swing'],
  ['glute-machine', 'cable-kickback', 'donkey-kick', 'single-leg-glute-bridge'],
  ['abductor', 'cable-abduction', 'band-walk', 'fire-hydrant'],
  ['adductor', 'cable-adduction', 'cossack-squat', 'copenhagen-plank', 'sumo-squat'],
  ['calf-raise', 'smith-calf-raise', 'leg-press-calf-raise', 'single-leg-calf-raise', 'seated-calf-raise', 'db-calf-raise', 'donkey-calf-raise'],
  ['crunch', 'ab-crunch', 'cable-crunch', 'sit-up', 'decline-situp', 'reverse-crunch', 'v-up', 'heel-taps'],
  ['hanging-leg-raise', 'hanging-knee-raise', 'captains-chair', 'lying-leg-raise', 'toes-to-bar', 'reverse-crunch', 'bench-knee-tuck', 'flutter-kicks'],
  ['plank', 'hollow-hold', 'side-plank', 'dead-bug', 'ab-wheel', 'bird-dog', 'plank-shoulder-tap'],
  ['rotary-torso', 'russian-twist', 'woodchopper', 'low-woodchopper', 'landmine-rotation', 'bicycle-crunch', 'pallof-press', 'db-side-bend', 'side-plank', 'suitcase-carry'],
  ['kettlebell-swing', 'power-clean', 'trap-bar-deadlift'],
  ['thruster', 'wall-ball', 'push-press', 'goblet-squat'],
  ['burpee', 'mountain-climber', 'box-jump', 'sled-push', 'medball-slam', 'battle-ropes', 'high-knees', 'jumping-jacks'],
  ['turkish-get-up', 'db-standing-shoulder-press', 'kettlebell-swing'],
];

/** Vorschläge, wenn es eine Übung im Gym nicht gibt: die anderen Alternativen aller Plätze, in denen sie vorkommt */
export const alternativesFor = (exerciseId: string): string[] => {
  const pick = (lists: string[][]) => [...new Set(lists.filter((l) => l.includes(exerciseId)).flat())].filter((x) => x !== exerciseId);
  const own = pick(SLOTS.map((s) => s.alternatives));
  return own.length ? own : pick(FAMILIES).slice(0, 6);
};
