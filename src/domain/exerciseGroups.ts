import { tr } from '../i18n';
/**
 * Übungslisten übersichtlich machen: erst Muskelgruppe, darin Übungen mit ihren Varianten in EINER Zeile
 * („Seitheben“ → Maschine · Kabel · KH). Reihenfolge wie im Training (siehe exerciseOrder).
 */
import { splitName } from '../components/ExerciseName';
import type { Split } from '../model/types';
import { compareForPicking, TRAINING_MUSCLE_ORDER } from './exerciseOrder';
import { canonMuscle } from './planVolume';

export interface GroupEx {
  id: string;
  name: string;
  muscleGroup?: string;
  split?: Split;
  type?: string;
  freeWeight?: boolean;
}

export interface VariantGroup<T extends GroupEx> {
  key: string;
  title: string;
  variants: { exercise: T; label: string }[];
}

export interface MuscleSection<T extends GroupEx> {
  muscle: string;
  split: Split;
  groups: VariantGroup<T>[];
}

const variantLabel = (e: GroupEx, tags: string[]) => (tags.length ? tags.join(' ') : e.type === 'bodyweight' ? tr('Körpergewicht') : 'Standard');

/** Übungen gleicher Muskelgruppe und gleichen Grundnamens zusammenfassen */
export function variantGroups<T extends GroupEx>(list: T[]): VariantGroup<T>[] {
  const groups = new Map<string, VariantGroup<T>>();
  for (const e of [...list].sort(compareForPicking)) {
    const { title, tags } = splitName(e.name);
    const key = `${canonMuscle(e.muscleGroup ?? '')}|${title.toLocaleLowerCase('de')}`;
    const g = groups.get(key) ?? { key, title, variants: [] };
    g.variants.push({ exercise: e, label: variantLabel(e, tags) });
    groups.set(key, g);
  }
  return [...groups.values()];
}

/** Muskelgruppen (mit Bereich Push/Pull/Beine nach Mehrheit der Übungen) in Trainingsreihenfolge */
/**
 * Gruppe zum Durchblättern (Übungsbibliothek, Übungsauswahl) – etwas gröber als die Muskelgruppe:
 * Abduktoren-Maschine trifft vor allem den mittleren Gesäßmuskel, Adduktoren stehen bei den Oberschenkeln vorne;
 * hintere Schulter und Rotatorenmanschette bei den Schultern, unterer Rücken beim Rücken.
 */
const BROWSE: Record<string, string> = {
  Abduktoren: 'Gesäß',
  Adduktoren: 'Quadrizeps',
  'Hintere Schulter': 'Schultern',
  Rotatorenmanschette: 'Schultern',
  'Unterer Rücken': 'Rücken',
};
export const browseGroup = (muscle: string) => {
  const m = canonMuscle(muscle);
  return BROWSE[m] ?? m;
};

export function muscleSections<T extends GroupEx>(list: T[]): MuscleSection<T>[] {
  const byMuscle = new Map<string, T[]>();
  for (const e of list) {
    const m = browseGroup(e.muscleGroup ?? '') || 'Sonstiges';
    byMuscle.set(m, [...(byMuscle.get(m) ?? []), e]);
  }
  const rank = (m: string) => {
    const i = TRAINING_MUSCLE_ORDER.indexOf(m);
    return i === -1 ? 99 : i;
  };
  return [...byMuscle.entries()]
    .map(([muscle, items]) => {
      const count = new Map<Split, number>();
      for (const e of items) count.set(e.split ?? 'other', (count.get(e.split ?? 'other') ?? 0) + 1);
      const split = [...count.entries()].sort((a, b) => b[1] - a[1])[0][0];
      return { muscle, split, groups: variantGroups(items) };
    })
    .sort((a, b) => rank(a.muscle) - rank(b.muscle) || a.muscle.localeCompare(b.muscle, 'de'));
}

/** Bereich eines Trainingstags aus seinem Namen („Push A“ → push) */
export function splitOfDayName(name: string): Split | undefined {
  const n = name.toLowerCase();
  return /push|drück|brust|schulter/.test(n) ? 'push' : /pull|zieh|rücken|ruecken/.test(n) ? 'pull' : /leg|bein|lower|unterk/.test(n) ? 'legs' : undefined;
}
