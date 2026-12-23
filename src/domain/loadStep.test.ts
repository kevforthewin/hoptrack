import { describe, expect, it } from 'vitest';
import { loadClass, loadStep, usedStep } from './loadStep';

const ex = (id: string, name: string, extra: object = {}) => ({ id, name, ...extra });

describe('loadStep', () => {
  it('nur einstellbare Gewichte: die Stufe des Geräts, auch bei kleinen Gewichten', () => {
    expect(loadStep(ex('x', 'Latzug'), 10)).toBe(2.5);
    expect(loadStep(ex('x', 'Kabel-Seitheben (links)'), 6, 2.2)).toBe(2.2);
    expect(loadStep(ex('leg-press', 'Beinpresse'), 0)).toBe(2.5);
    expect(loadStep(ex('x', 'Latzug'), 15, 5)).toBe(5);
  });
  it('lernt feinere Stufen aus benutzten Gewichten, nie gröbere', () => {
    const lat = ex('x', 'Latzug');
    expect(usedStep(lat, 2.5, [10, 11, 11])).toBe(1);
    expect(usedStep(lat, 2.5, [40, 41.25])).toBe(1.25);
    expect(usedStep(lat, 2.5, [40, 45, 50])).toBe(2.5);
    expect(usedStep(lat, 2.5, [40, 40.1])).toBe(2.5);
    expect(usedStep(lat, 5, [])).toBe(5);
    // Kurzhanteln: 6 → 7 kg heißt nicht, dass es 23 kg gibt
    expect(usedStep(ex('db-curl', 'Curl', { freeWeight: true }), 2.5, [6, 7])).toBe(2.5);
  });
  it('Kurzhanteln: bis 10 kg 1er-Schritte, darüber Gerätestufe', () => {
    expect(loadStep(ex('db-lateral-raise', 'Seitheben (Kurzhantel)', { freeWeight: true }), 6)).toBe(1);
    expect(loadStep(ex('x', 'Schrägbankdrücken Kurzhantel 30°', { freeWeight: true }), 22.5)).toBe(2.5);
    // Ständer in 2er-Schritten am Gewicht erkennen, 2,5er bleiben
    expect(loadStep(ex('x', 'Schulterdrücken Kurzhantel', { freeWeight: true }), 14)).toBe(2);
    expect(loadStep(ex('x', 'Schulterdrücken Kurzhantel', { freeWeight: true }), 12.5)).toBe(2.5);
    expect(loadStep(ex('x', 'Schulterdrücken Kurzhantel', { freeWeight: true }), 20)).toBe(2.5);
  });
  it('Grundübungen behalten die Gerätestufe, Beine ab 100 kg 5 kg', () => {
    expect(loadStep(ex('bench-press', 'Bankdrücken'), 70)).toBe(2.5);
    expect(loadStep(ex('leg-press', 'Beinpresse'), 160)).toBe(5);
  });
  it('erkennt Übungsart auch bei eigenen Übungen', () => {
    expect(loadClass(ex('x', 'Hoist Preacher Curl'))).toBe('isolation');
    expect(loadClass(ex('x', 'Wadenheben Hoist stehend (links)'))).toBe('isolation');
    expect(loadClass(ex('x', 'T-Bar Rudern'))).toBe('upper');
    expect(loadClass(ex('x', 'Kniebeuge'))).toBe('lower');
  });
});
