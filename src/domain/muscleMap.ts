/**
 * Muskelkarte (Vorder-/Rückansicht der 3D-Figur): welche Gruppen eingefärbt werden und wie.
 * Bilder: public/anatomy (scripts/render-musclemap.cjs + scripts/pack-dollmap.py). Label-Karte: Grauwert = Gruppenindex × 16,
 * Index = Position in MUSCLE_ORDER + 1.
 */
import { canonMuscle, MUSCLE_ORDER } from './planVolume';
import { secondaryOf } from './muscles';

/** Zielmuskel (orange wie überall in der App) und mitarbeitende Muskeln (blau) */
/** gedämpftes Korallrot und ruhiges Blau – deutlich, aber nicht grell (wie in Anatomie-Atlanten) */
export const MAP_COLORS = { primary: [217, 89, 74], secondary: [107, 134, 216] } as const;
/** Anteil der Figur-Schattierung, der durch die Farbe durchscheint (Muskelstruktur bleibt sichtbar) */
const SHOW_THROUGH = 0.22;

export const groupIndex = (muscle: string): number => MUSCLE_ORDER.indexOf(canonMuscle(muscle)) + 1;

export interface Roles {
  primary: string[];
  secondary: string[];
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

/** Muskeln eines ganzen Trainings: jeder Hauptmuskel ist Ziel, Nebenmuskeln nur, wenn sie nirgends Ziel waren */
export function workoutRoles(exercises: { id: string; muscleGroup?: string }[]): Roles {
  const primary = new Set<string>();
  const secondary = new Set<string>();
  for (const e of exercises) {
    const r = exerciseRoles(e);
    r.primary.forEach((m) => primary.add(m));
    r.secondary.forEach((m) => secondary.add(m));
  }
  const order = (s: Iterable<string>) => [...s].filter((m) => groupIndex(m) > 0).sort((a, b) => groupIndex(a) - groupIndex(b));
  return { primary: order(primary), secondary: order([...secondary].filter((m) => !primary.has(m))) };
}

/**
 * Färbt das Grundbild ein: Pixel einer Gruppe bekommen die Rollenfarbe, die Schattierung des Grundbilds bleibt
 * (Helligkeit relativ zum Grauton der Figur). `rgba` wird direkt verändert.
 */
export function tint(rgba: Uint8ClampedArray, labels: Uint8ClampedArray, roles: Roles) {
  const role = new Uint8Array(17);
  for (const m of roles.secondary) role[groupIndex(m)] = 2;
  for (const m of roles.primary) role[groupIndex(m)] = 1;
  const [pr, pg, pb] = MAP_COLORS.primary;
  const [sr, sg, sb] = MAP_COLORS.secondary;
  for (let i = 0; i < rgba.length; i += 4) {
    const r = role[(labels[i] + 8) >> 4];
    if (!r) continue;
    const lum = (0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]) / 132; // Grauton der Figur ≈ 132
    const k = lum > 1.3 ? 1.3 : lum;
    const g = rgba[i + 1] * SHOW_THROUGH;
    rgba[i] = (r === 1 ? pr : sr) * k * (1 - SHOW_THROUGH) + g;
    rgba[i + 1] = (r === 1 ? pg : sg) * k * (1 - SHOW_THROUGH) + g;
    rgba[i + 2] = (r === 1 ? pb : sb) * k * (1 - SHOW_THROUGH) + g;
  }
}
