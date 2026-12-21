import { describe, expect, it } from 'vitest';
import { dueDay, nextPlanDay } from './planRotation';

const days = [
  { id: 'legs', order: 2 },
  { id: 'push', order: 0 },
  { id: 'pull', order: 1 },
];

describe('nextPlanDay', () => {
  it('ohne Historie erster Tag', () => expect(nextPlanDay(days)?.id).toBe('push'));
  it('nächster Tag', () => expect(nextPlanDay(days, 'push')?.id).toBe('pull'));
  it('zyklisch', () => expect(nextPlanDay(days, 'legs')?.id).toBe('push'));
  it('unbekannter Tag -> erster', () => expect(nextPlanDay(days, 'x')?.id).toBe('push'));
  it('leer', () => expect(nextPlanDay([])).toBeUndefined());
});

describe('dueDay', () => {
  it('ohne Historie erster Tag', () => expect(dueDay(days, [])?.id).toBe('push'));
  it('regulär: Tag nach dem letzten', () => expect(dueDay(days, ['push', 'legs', 'pull'])?.id).toBe('pull'));
  it('außer der Reihe: Legs, dann Pull → Push statt Legs', () => expect(dueDay(days, ['pull', 'legs', 'push'])?.id).toBe('push'));
  it('Tag doppelt gemacht: Push, Push → Pull', () => expect(dueDay(days, ['push', 'push'])?.id).toBe('pull'));
  it('mitten im Plan eingestiegen: nach Pull kommt Legs', () => expect(dueDay(days, ['pull'])?.id).toBe('legs'));
  it('unbekannter Tag → erster', () => expect(dueDay(days, ['x'])?.id).toBe('push'));
});
