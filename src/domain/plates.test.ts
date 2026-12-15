import { describe, expect, it } from 'vitest';
import { isBarbell, platesPerSide } from './plates';

describe('Scheibenrechner', () => {
  it('rechnet Scheiben pro Seite bei 20-kg-Stange', () => {
    expect(platesPerSide(100)).toEqual({ plates: [20, 20], rest: 0 });
    expect(platesPerSide(62.5)).toEqual({ plates: [20, 1.25], rest: 0 });
    expect(platesPerSide(47.5)).toEqual({ plates: [10, 2.5, 1.25], rest: 0 });
    expect(platesPerSide(21)).toEqual({ plates: [], rest: 0.5 });
    expect(platesPerSide(20)).toBeNull();
  });
  it('erkennt Langhantel-Übungen', () => {
    expect(isBarbell({ id: 'bench-press', name: 'Bankdrücken (Langhantel)' })).toBe(true);
    expect(isBarbell({ id: 'deadlift', name: 'Kreuzheben' })).toBe(true);
    expect(isBarbell({ id: 'db-rdl', name: 'Rumänisches Kreuzheben (Kurzhantel)' })).toBe(false);
    expect(isBarbell({ id: 'trap-bar-deadlift', name: 'Kreuzheben (Trap Bar)' })).toBe(false);
    expect(isBarbell({ id: 'chest-press', name: 'Brustpresse' })).toBe(false);
  });
});
