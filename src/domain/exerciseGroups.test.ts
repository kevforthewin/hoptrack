import { describe, expect, it } from 'vitest';
import { CATALOG_EXERCISES } from '../catalog/catalog';
import { muscleSections, splitOfDayName, variantGroups } from './exerciseGroups';

const e = (id: string, name: string, muscleGroup: string, split: 'push' | 'pull' | 'legs' = 'push', type = 'weight_reps') => ({ id, name, muscleGroup, split, type });

describe('Übungen gruppieren', () => {
  it('Varianten in einer Zeile, Grundform als „Standard“/„Körpergewicht“', () => {
    const g = variantGroups([
      e('a', 'Seitheben (Maschine)', 'Schultern'),
      e('b', 'Seitheben (Kabel)', 'Schultern'),
      e('c', 'Seitheben (Kurzhantel)', 'Schultern'),
      e('d', 'Dips', 'Brust', 'push', 'bodyweight'),
      e('f', 'Dips (Maschine)', 'Brust'),
    ]);
    const seit = g.find((x) => x.title === 'Seitheben')!;
    expect(seit.variants.map((v) => v.label).sort()).toEqual(['Kabel', 'Kurzhantel', 'Maschine']);
    expect(g.find((x) => x.title === 'Dips')!.variants.map((v) => v.label)).toEqual(['Körpergewicht', 'Maschine']);
  });

  it('Muskeln in Trainingsreihenfolge mit Bereich; Tag-Name → Bereich', () => {
    const s = muscleSections([e('a', 'Bizepscurl', 'Bizeps', 'pull'), e('b', 'Bankdrücken', 'Brust'), e('c', 'Latzug', 'Rücken', 'pull')]);
    expect(s.map((x) => [x.muscle, x.split])).toEqual([
      ['Brust', 'push'],
      ['Rücken', 'pull'],
      ['Bizeps', 'pull'],
    ]);
    expect(splitOfDayName('Pull B')).toBe('pull');
  });
});

describe('Beine gröber gruppiert', () => {
  it('Abduktoren beim Gesäß, Adduktoren bei den Oberschenkeln vorne – keine eigenen Kacheln', () => {
    const s = muscleSections([
      e('ab', 'Abduktoren', 'Abduktoren', 'legs'),
      e('ad', 'Adduktoren', 'Adduktoren', 'legs'),
      e('le', 'Beinstrecker', 'Quadrizeps', 'legs'),
      e('ht', 'Hip Thrust', 'Gesäß', 'legs'),
    ]);
    expect(s.map((x) => x.muscle)).toEqual(['Quadrizeps', 'Gesäß']);
  });
});

describe('Oberkörper gröber gruppiert', () => {
  it('hintere Schulter bei Schultern, unterer Rücken bei Rücken', () => {
    const s = muscleSections([
      e('fp', 'Face Pulls', 'Hintere Schulter', 'pull'),
      e('sp', 'Schulterpresse', 'Schultern', 'push'),
      e('re', 'Rückenstrecker', 'Unterer Rücken', 'pull'),
      e('lz', 'Latzug', 'Rücken', 'pull'),
    ]);
    expect(s.map((x) => x.muscle).sort()).toEqual(['Rücken', 'Schultern']);
  });
});

describe('gängige Übungen zuerst', () => {
  const sections = muscleSections(CATALOG_EXERCISES);
  it('Hauptvariante bleibt vorne, Spezielles steht hinten', () => {
    const group = (title: string) => sections.flatMap((x) => x.groups).find((g) => g.title === title)!;
    expect(group('Kniebeuge').variants[0].exercise.id).toBe('squat');
    expect(group('Klimmzüge').variants[0].exercise.id).toBe('pullup');
    expect(group('French Press').variants[0].exercise.id).toBe('skullcrusher');
    const legs = sections.find((x) => x.muscle === 'Quadrizeps')!.groups.map((g) => g.title);
    expect(legs.indexOf('Beinpresse')).toBeLessThan(legs.indexOf('Box Squat'));
    expect(sections.map((x) => x.muscle)).toContain('Unterarme');
  });
});
