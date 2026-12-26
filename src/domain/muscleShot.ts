/**
 * Muskelbilder der Trainingsansicht (public/muskeln/<key>.webp): stehende Figur, der Zielmuskel leuchtet entlang seiner Fasern
 * vom Ansatz (dunkel) zum Ursprung (hell). `<key>-welle.webp`: 30 Bilder nebeneinander, das Leuchten läuft durch die Fasern.
 * Rendern: scripts/render-muskeln.cjs + scripts/pack-muskeln.py.
 */
import { canonMuscle } from './planVolume';

const BY_MUSCLE: Record<string, string> = {
  Brust: 'brust',
  Schultern: 'schulter',
  'Hintere Schulter': 'schulter-hinten',
  Rücken: 'ruecken',
  Nacken: 'nacken',
  Bizeps: 'bizeps',
  Trizeps: 'trizeps',
  Unterarme: 'unterarme',
  Bauch: 'bauch',
  'Unterer Rücken': 'unterer-ruecken',
  Quadrizeps: 'quadrizeps',
  Beinbeuger: 'beinbeuger',
  Gesäß: 'gesaess',
  Adduktoren: 'adduktoren',
  Abduktoren: 'abduktoren',
  Waden: 'waden',
};

/** Übungen, bei denen ein bestimmter Teil des Muskels im Vordergrund steht */
const PART: Record<string, string[]> = {
  'brust-oben': [
    'incline-chest-press',
    'incline-bench-press',
    'db-incline-press',
    'smith-incline-press',
    'low-cable-fly',
    'db-incline-fly',
    'feet-elevated-push-up',
    'incline-cable-fly',
  ],
  'brust-unten': ['decline-chest-press', 'decline-bench-press', 'dips', 'db-decline-press', 'high-cable-fly', 'hands-elevated-push-up', 'assisted-dip'],
  'schulter-seite': [
    'lateral-raise-machine',
    'db-lateral-raise',
    'cable-lateral-raise',
    'upright-row',
    'y-raise',
    'db-seated-lateral-raise',
    'db-incline-lateral-raise',
    'cable-upright-row',
    'cable-y-raise',
  ],
  'schulter-vorn': ['db-front-raise', 'cable-front-raise', 'landmine-press', 'plate-front-raise', 'internal-rotation'],
  'ruecken-mitte': [
    'seated-row',
    'cable-row',
    't-bar-row',
    'high-row',
    'db-row',
    'barbell-row',
    'inverted-row',
    'single-arm-cable-row',
    'chest-supported-row',
    'iso-row',
    'pendlay-row',
    'underhand-barbell-row',
    'smith-row',
    'chest-supported-t-bar-row',
    'meadows-row',
    'wide-cable-row',
    'db-bent-over-row',
    'renegade-row',
  ],
};
const PART_OF = new Map(Object.entries(PART).flatMap(([key, ids]) => ids.map((id) => [id, key] as const)));

export const MUSCLE_SHOTS = [...Object.values(BY_MUSCLE), ...Object.keys(PART)];

/** Bild einer Übung; ohne passende Muskelgruppe (Cardio, eigene Namen) keins */
export const muscleShotFor = (ex: { id: string; muscleGroup?: string }): string | undefined =>
  PART_OF.get(ex.id) ?? (ex.muscleGroup ? BY_MUSCLE[canonMuscle(ex.muscleGroup)] : undefined);
