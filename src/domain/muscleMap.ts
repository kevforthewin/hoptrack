/**
 * Muskelkarte (Vorder-/Rückansicht der 3D-Figur): welche Gruppen eingefärbt werden und wie.
 * Bilder: public/anatomy (scripts/render-musclemap.cjs + scripts/pack-dollmap.py). Label-Karte: Grauwert = Gruppenindex × 16,
 * Index = Position in MUSCLE_ORDER + 1.
 */
import { canonMuscle, MUSCLE_ORDER } from './planVolume';
import { secondaryOf } from './muscles';

/** Zielmuskel (rot) und Synergisten – indirekt mittrainierte Muskeln (blau) */
/** gedämpftes Korallrot und ruhiges Blau – deutlich, aber nicht grell (wie in Anatomie-Atlanten) */
export const MAP_COLORS = { primary: [217, 89, 74], secondary: [107, 134, 216], brand: [245, 138, 66] } as const;
/** Anteil der Figur-Schattierung, der durch die Farbe durchscheint (Muskelstruktur bleibt sichtbar) */
const SHOW_THROUGH = 0.22;

export const groupIndex = (muscle: string): number => MUSCLE_ORDER.indexOf(canonMuscle(muscle)) + 1;

export interface Roles {
  primary: string[];
  secondary: string[];
  /** Arbeitssätze je Muskel in einem Training (Ziel 1, Synergist ½) – steuert, wie kräftig ein Zielmuskel gefärbt wird */
  sets?: Record<string, number>;
  /** Fortschritt: Orange für „bekommt genug Sets“ statt Rot für den Zielmuskel */
  brand?: boolean;
}

/** Stufen für die Sätze eines Muskels in einem Training: 1–3, 4–6, ab 7 */
export const LOAD_STEPS = [4, 7] as const;
export const loadLevel = (sets: number): 1 | 2 | 3 => {
  const n = Math.round(sets);
  return n >= LOAD_STEPS[1] ? 3 : n >= LOAD_STEPS[0] ? 2 : 1;
};
/** je Stufe: Anteil der Figur, der durchscheint – wenig Sätze blass, viele kräftig */
const LEVEL_SHOW_THROUGH = [0, 0.66, 0.42, 0.1] as const;
/** Farbe einer Stufe auf dem Grauton der Figur – für Legenden */
export function levelColor(level: 1 | 2 | 3): string {
  const st = LEVEL_SHOW_THROUGH[level];
  const [r, g, b] = MAP_COLORS.primary.map((c) => Math.round(c * (1 - st) + 132 * st));
  return `rgb(${r}, ${g}, ${b})`;
}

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

/**
 * Färbt das Grundbild ein: Pixel einer Gruppe bekommen die Rollenfarbe, die Schattierung des Grundbilds bleibt
 * (Helligkeit relativ zum Grauton der Figur). `rgba` wird direkt verändert.
 */
export function tint(rgba: Uint8ClampedArray, labels: Uint8ClampedArray, roles: Roles) {
  const role = new Uint8Array(17);
  const through = new Float32Array(17).fill(SHOW_THROUGH);
  for (const m of roles.secondary) role[groupIndex(m)] = 2;
  for (const m of roles.primary) {
    role[groupIndex(m)] = 1;
    if (roles.sets) through[groupIndex(m)] = LEVEL_SHOW_THROUGH[loadLevel(roles.sets[m] ?? 0)];
  }
  const [pr, pg, pb] = roles.brand ? MAP_COLORS.brand : MAP_COLORS.primary;
  const [sr, sg, sb] = MAP_COLORS.secondary;
  for (let i = 0; i < rgba.length; i += 4) {
    const gi = (labels[i] + 8) >> 4;
    const r = role[gi];
    if (!r) continue;
    const st = through[gi];
    const lum = (0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]) / 132; // Grauton der Figur ≈ 132
    const k = lum > 1.3 ? 1.3 : lum;
    const g = rgba[i + 1] * st;
    rgba[i] = (r === 1 ? pr : sr) * k * (1 - st) + g;
    rgba[i + 1] = (r === 1 ? pg : sg) * k * (1 - st) + g;
    rgba[i + 2] = (r === 1 ? pb : sb) * k * (1 - st) + g;
  }
}
