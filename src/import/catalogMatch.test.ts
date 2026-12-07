import { expect, it } from 'vitest';
import { matchCatalog } from './legacyBackup';
import { movementViewsFor } from '../domain/exerciseLibrary';
it('eigene Bauch-Übungen bekommen ein Bild', () => {
  expect(matchCatalog('bauchmuskelmaschine')).toBe('ab-crunch');
  expect(movementViewsFor({ id: 'own1', name: 'Bauchmuskelmaschine' }).length).toBeGreaterThan(0);
  expect(movementViewsFor({ id: 'own2', name: 'Bauchmaschine' }).length).toBeGreaterThan(0);
});
