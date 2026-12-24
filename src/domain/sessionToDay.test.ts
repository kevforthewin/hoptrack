import { describe, expect, it } from 'vitest';
import { dayFromSession, matchDay } from './sessionToDay';
import type { Exercise, SetEntry } from '../model/types';

const ex = (id: string, split: Exercise['split']) => [id, { id, name: id, type: 'weight_reps', split } as Exercise] as const;
const set = (exerciseId: string, createdAt: number, reps: number, extra: Partial<SetEntry> = {}) =>
  ({ id: `${exerciseId}${createdAt}`, sessionId: 's', exerciseId, setIndex: 0, reps, weightKg: 20, isWarmup: false, createdAt, userId: 'u', updatedAt: 0, ...extra }) as SetEntry;

describe('Freies Training als Trainingstag', () => {
  const exercises = new Map([ex('lat-pulldown', 'pull'), ex('cable-row', 'pull'), ex('hammer-curl', 'pull'), ex('chest-press', 'push')]);
  it('übernimmt Reihenfolge, Sätze und Wiederholungsbereich', () => {
    const d = dayFromSession(
      [set('cable-row', 3, 10), set('lat-pulldown', 1, 8), set('lat-pulldown', 2, 11), set('cable-row', 4, 9), set('lat-pulldown', 0, 12, { isWarmup: true })],
      exercises,
    );
    expect(d.items).toEqual([
      { exerciseId: 'lat-pulldown', sets: 2, repMin: 8, repMax: 11 },
      { exerciseId: 'cable-row', sets: 2, repMin: 9, repMax: 11 },
    ]);
    expect(d.name).toBe('Pull');
  });
  it('gemischtes Training heißt Ganzkörper, vergebene Namen bekommen B', () => {
    expect(dayFromSession([set('lat-pulldown', 1, 10), set('chest-press', 2, 10)], exercises).name).toBe('Full Body');
    expect(dayFromSession([set('lat-pulldown', 1, 10), set('hammer-curl', 2, 10)], exercises, ['Pull']).name).toBe('Pull B');
  });
});

describe('Welcher Plantag war das freie Training?', () => {
  const m = (id: string, muscleGroup: string) => [id, { id, name: id, type: 'weight_reps', split: 'other', muscleGroup } as Exercise] as const;
  const ex = new Map([
    m('bench', 'Brust'),
    m('fly', 'Brust'),
    m('press', 'Schultern'),
    m('dips', 'Trizeps'),
    m('row', 'Rücken'),
    m('pulldown', 'Rücken'),
    m('curl', 'Bizeps'),
    m('squat', 'Quadrizeps'),
  ]);
  const days = [
    { id: 'push', exerciseIds: ['bench', 'press', 'dips'] },
    { id: 'pull', exerciseIds: ['row', 'curl'] },
    { id: 'legs', exerciseIds: ['squat'] },
  ];
  it('gleiche Muskeln zählen, auch mit ganz anderen Übungen', () => {
    expect(matchDay(['fly', 'press'], days, ex)).toBe('push');
    expect(matchDay(['pulldown', 'curl'], days, ex, 'push')).toBe('pull');
  });
  it('gleich gut passende Tage: der nächste fällige', () => {
    const ab = [
      { id: 'a', exerciseIds: ['bench', 'row'] },
      { id: 'b', exerciseIds: ['bench', 'row'] },
    ];
    expect(matchDay(['bench', 'row'], ab, ex, 'b')).toBe('b');
  });
  it('nichts passt: kein Vorschlag', () => {
    expect(matchDay(['curl'], [days[2]], ex)).toBeUndefined();
    expect(matchDay(['bench'], [], ex)).toBeUndefined();
  });
});
