import { describe, expect, it } from 'vitest';
import { ALL_MOVEMENTS } from './exerciseLibrary';
import { tipsFor, TIP_IDS } from './exerciseTips';

describe('Technik-Tipps', () => {
  it('jede Bewegung hat zwei bis drei Tipps', () => {
    const ids = new Set(ALL_MOVEMENTS.map((m) => m.id));
    for (const id of TIP_IDS) expect(ids.has(id), `unbekannte Bewegung ${id}`).toBe(true);
    for (const m of ALL_MOVEMENTS) {
      const n = tipsFor(m.id).length;
      expect(n >= 2 && n <= 3, `${m.id}: ${n} Tipps`).toBe(true);
    }
  });
});
