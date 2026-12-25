/**
 * Muskelkarte (Vorder-/Rückansicht der 3D-Figur): welche Gruppen eingefärbt werden und wie.
 * Bilder: public/anatomy (scripts/render-musclemap.cjs + scripts/pack-dollmap.py). Label-Karte: Grauwert = Gruppenindex × 16,
 * Index = Position in MUSCLE_ORDER + 1; dahinter die Unterarme (Wert 250), die nur auf ihrer Kachel leuchten.
 */
import { canonMuscle, MUSCLE_ORDER } from './planVolume';
import { secondaryOf } from './muscles';

/**
 * Eine Regel für alle Figuren: je kräftiger das Orange, desto mehr hat der Muskel gearbeitet. Am kräftigsten = das Orange der Knöpfe (BRAND).
 * Einzelne Übung: kräftig = Zielmuskel, hell = Synergist. Training: nach gezählten Sets (Ziel 1, Synergist ½).
 * Fortschritt: das Orange der Balken = genug Sets pro Woche, Blau = zu wenig.
 */
type RGB = readonly [number, number, number];
export const MAP_COLORS = { light: [255, 196, 148], medium: [255, 158, 84], strong: [255, 122, 26], enough: [255, 122, 26], low: [107, 134, 216] } as const satisfies Record<
  string,
  RGB
>;
/** Anteil der Figur-Schattierung, der durch die Farbe durchscheint (Muskelstruktur bleibt sichtbar) */
const SHOW_THROUGH = 0.22;

export const groupIndex = (muscle: string): number => MUSCLE_ORDER.indexOf(canonMuscle(muscle)) + 1;

/** Unterarme zählen nicht im Wochenplan, haben aber eine Fläche auf der Figur */
const colorIndex = (muscle: string): number => (muscle === 'Unterarme' ? MUSCLE_ORDER.length + 1 : groupIndex(muscle));

export interface Roles {
  primary: string[];
  secondary: string[];
  /** Arbeitssätze je Muskel in einem Training (Ziel 1, Synergist ½) – steuert, wie kräftig ein Muskel gefärbt wird */
  sets?: Record<string, number>;
  /** nur im Fortschritt: Muskeln mit zu wenig Sets pro Woche; `primary` sind dann die mit genug */
  low?: string[];
}

/** Stufen für die Sätze eines Muskels in einem Training: 1–3, 4–6, ab 7 */
export const LOAD_STEPS = [4, 7] as const;
export const loadLevel = (sets: number): 1 | 2 | 3 => {
  const n = Math.round(sets);
  return n >= LOAD_STEPS[1] ? 3 : n >= LOAD_STEPS[0] ? 2 : 1;
};
const LEVEL_COLOR = [MAP_COLORS.light, MAP_COLORS.medium, MAP_COLORS.strong] as const;
/** Farbe eines beteiligten Muskels: im Training nach Sets, bei einer Übung nach Rolle */
export const levelOf = (roles: Roles, muscle: string): 1 | 2 | 3 => (roles.sets ? loadLevel(roles.sets[muscle] ?? 0) : roles.primary.includes(muscle) ? 3 : 1);
export const cssColor = ([r, g, b]: RGB, alpha = 1) => `rgba(${r}, ${g}, ${b}, ${alpha})`;
export const levelColor = (level: 1 | 2 | 3) => cssColor(LEVEL_COLOR[level - 1]);

/** Muskeln einer Übung: Hauptmuskel + Nebenmuskeln aus dem Katalog */
export function exerciseRoles(ex: { id: string; muscleGroup?: string }): Roles {
  // nur Gruppen, die auf der Figur vorkommen (Cardio, Unterarme, eigene Namen → keine Karte)
  const primary = ex.muscleGroup && groupIndex(ex.muscleGroup) > 0 ? [canonMuscle(ex.muscleGroup)] : [];
  const secondary = secondaryOf(ex.id)
    .map(canonMuscle)
    .filter((m) => groupIndex(m) > 0 && !primary.includes(m));
  return { primary, secondary };
}

/**
 * Muskeln eines ganzen Trainings: jeder Hauptmuskel ist Ziel, Nebenmuskeln nur, wenn sie nirgends Ziel waren.
 * Mit `sets` je Übung (Arbeitssätze) zählt jeder Muskel mit – wie im Fortschritt: Ziel 1, Synergist ½.
 */
export function workoutRoles(exercises: { id: string; muscleGroup?: string; sets?: number }[]): Roles {
  const primary = new Set<string>();
  const secondary = new Set<string>();
  const sets: Record<string, number> = {};
  const add = (m: string, n: number) => (sets[m] = (sets[m] ?? 0) + n);
  for (const e of exercises) {
    const r = exerciseRoles(e);
    r.primary.forEach((m) => (primary.add(m), add(m, e.sets ?? 0)));
    r.secondary.forEach((m) => (secondary.add(m), add(m, (e.sets ?? 0) / 2)));
  }
  const counted = exercises.some((e) => e.sets !== undefined);
  // Ziel: meiste Sätze zuerst; ohne Sätze in Körper-Reihenfolge
  const order = (s: Iterable<string>) => [...s].filter((m) => groupIndex(m) > 0).sort((a, b) => (counted ? (sets[b] ?? 0) - (sets[a] ?? 0) : 0) || groupIndex(a) - groupIndex(b));
  return { primary: order(primary), secondary: order([...secondary].filter((m) => !primary.has(m))), ...(counted ? { sets } : {}) };
}

/** Farbe je Muskelgruppe (Index wie in der Label-Karte) */
function groupColors(roles: Roles): (RGB | undefined)[] {
  const c: (RGB | undefined)[] = [];
  for (const m of [...roles.secondary, ...roles.primary]) c[colorIndex(m)] = roles.low ? MAP_COLORS.enough : LEVEL_COLOR[levelOf(roles, m) - 1];
  for (const m of roles.low ?? []) c[groupIndex(m)] = MAP_COLORS.low;
  c[0] = undefined; // Hintergrund und Knochen
  return c;
}

/**
 * Färbt das Grundbild ein: Pixel einer Gruppe bekommen ihre Farbe, die Schattierung des Grundbilds bleibt
 * (Helligkeit relativ zum Grauton der Figur). `rgba` wird direkt verändert.
 */
export function tint(rgba: Uint8ClampedArray, labels: Uint8ClampedArray, roles: Roles) {
  const colors = groupColors(roles);
  for (let i = 0; i < rgba.length; i += 4) {
    const c = colors[(labels[i] + 8) >> 4];
    if (!c) continue;
    const lum = (0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]) / 132; // Grauton der Figur ≈ 132
    const k = (lum > 1.3 ? 1.3 : lum) * (1 - SHOW_THROUGH);
    const g = rgba[i + 1] * SHOW_THROUGH;
    rgba[i] = c[0] * k + g;
    rgba[i + 1] = c[1] * k + g;
    rgba[i + 2] = c[2] * k + g;
  }
}
