import { describe, expect, it } from 'vitest';
import { cleanupSuggestions } from './exerciseCleanup';

const cat = [
  { id: 'cable-lateral-raise', name: 'Seitheben (Kabel)', type: 'weight_reps' },
  { id: 'triceps-pushdown', name: 'Trizepsdrücken (Kabel)', type: 'weight_reps' },
  { id: 'db-incline-press', name: 'Schrägbankdrücken (Kurzhantel)', type: 'weight_reps' },
];
const ex = (id: string, name: string) => ({ id, name, type: 'weight_reps' });

describe('Übungen aufräumen', () => {
  it('Varianten → Katalog, einarmige Seiten → eine eigene Übung', () => {
    const s = cleanupSuggestions(
      [
        ex('a', 'Kabel-Seitheben (links)'),
        ex('b', 'Kabel-Seitheben (rechts)'),
        ex('c', 'Schrägbankdrücken Kurzhantel 30°'),
        ex('d', 'Schrägbankdrücken Kurzhantel 45°'),
        ex('e', 'Kabel-Trizepsdrücken einarmig (links)'),
        ex('f', 'Kabel-Trizepsdrücken einarmig (rechts)'),
        ex('g', 'Trizeps einarmig'),
        ex('h', 'Trizeps Pressdown Standard'),
        ex('i', 'Mein Spezialding'),
      ],
      cat,
    );
    const by = new Map(
      s.map((x) => [
        x.from
          .map((e) => e.id)
          .sort()
          .join(''),
        x,
      ]),
    );
    expect(by.get('ab')?.target).toEqual({ kind: 'own', name: 'Kabel-Seitheben (einseitig)' });
    expect(by.get('ab')?.ownName).toBe('Kabel-Seitheben (einseitig)');
    expect(by.get('cd')?.target).toEqual({ kind: 'catalog', id: 'db-incline-press' });
    expect(by.get('efg')?.target).toEqual({ kind: 'own', name: 'Kabel-Trizepsdrücken einarmig' });
    expect(by.get('h')?.target).toEqual({ kind: 'catalog', id: 'triceps-pushdown' });
    expect(s.some((x) => x.from.some((e) => e.id === 'i'))).toBe(false);
  });
});

describe('Übungen aufräumen – fertig', () => {
  it('schon zusammengelegte einarmige Übung wird nicht erneut vorgeschlagen', () => {
    expect(
      cleanupSuggestions(
        [{ id: 'x', name: 'Kabel-Trizepsdrücken einarmig', type: 'weight_reps' }],
        [{ id: 'triceps-pushdown', name: 'Trizepsdrücken (Kabel)', type: 'weight_reps' }],
      ),
    ).toEqual([]);
  });
});
