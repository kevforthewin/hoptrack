import { tr } from '../i18n';
import type { ExerciseType } from '../model/types';

export const EXERCISE_TYPE_LABEL: Record<ExerciseType, string> = {
  weight_reps: tr('Gewicht × Reps'),
  bodyweight: tr('Körpergewicht'),
  time_distance: tr('Zeit / Distanz'),
};

/** Übung ohne Gerät: „Körpergewicht“ (Klimmzüge, Dips …) statt „Freihantel“ */
export const freeLabel = (e?: { type?: ExerciseType }) => (e?.type === 'bodyweight' ? tr('Körpergewicht') : tr('Free Weights'));
