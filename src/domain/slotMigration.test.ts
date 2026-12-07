import { describe, expect, it } from 'vitest';
import { fixSlots } from './slotMigration';

describe('Bewegungsplätze → feste Übungen', () => {
  it('nimmt die Übung aus dem meistbesuchten Gym, andere Gyms werden zum Ersatz', () => {
    const r = fixSlots(
      [{ id: 'p', exerciseId: 'chest-press', slotId: 'horizontal-push' }],
      [
        { id: 's1', gymId: 'A', startedAt: 1, exerciseFor: { p: 'chest-press' } },
        { id: 's2', gymId: 'A', startedAt: 3, exerciseFor: { p: 'chest-press' } },
        { id: 's3', gymId: 'B', startedAt: 2, exerciseFor: { p: 'db-bench-press' } },
      ],
    );
    expect(r).toEqual([{ id: 'p', exerciseId: 'chest-press', insteadIn: { B: 'db-bench-press' } }]);
  });

  it('ohne Trainings bleibt die bisherige Übung; feste Einträge werden nicht angefasst', () => {
    const r = fixSlots(
      [
        { id: 'p', exerciseId: 'butterfly', slotId: 'chest-iso' },
        { id: 'q', exerciseId: 'leg-press' },
      ],
      [],
    );
    expect(r).toEqual([{ id: 'p', exerciseId: 'butterfly', insteadIn: undefined }]);
  });

  it('gleiche Übung in beiden Gyms: kein Ersatz; zuletzt gemachte Übung im Haupt-Gym gewinnt', () => {
    const r = fixSlots(
      [{ id: 'p', exerciseId: 'lat-pulldown', slotId: 'vertical-pull' }],
      [
        { id: 's1', gymId: 'A', startedAt: 1, exerciseFor: { p: 'lat-pulldown' } },
        { id: 's2', gymId: 'A', startedAt: 5, exerciseFor: { p: 'pullup' } },
        { id: 's3', gymId: 'B', startedAt: 2, exerciseFor: { p: 'pullup' } },
      ],
    );
    expect(r).toEqual([{ id: 'p', exerciseId: 'pullup', insteadIn: undefined }]);
  });
});
