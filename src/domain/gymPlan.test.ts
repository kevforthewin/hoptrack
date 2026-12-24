import { describe, expect, it } from 'vitest';
import { hideIn, insertDone, reorder, rowsInGym, showIn, splitDay, type GymRow } from './gymPlan';
import type { DayContext } from './dayPlan';

const r = (id: string, exerciseId: string, order: number, x: Partial<GymRow> = {}): GymRow => ({ id, exerciseId, order, ...x });
const ids = (l: GymRow[]) => l.map((x) => x.exerciseId);

describe('Plan je Gym', () => {
  const rows = [
    r('a', 'bench-press', 0, { gyms: ['evo', 'iron'] }),
    r('b', 'butterfly', 1, { gyms: ['evo'] }),
    r('c', 'cable-fly', 2, { gyms: ['iron'] }),
    r('d', 'dips', 3, { gyms: [] }),
  ];

  it('jedes Gym zeigt nur seine Übungen', () => {
    expect(ids(rowsInGym(rows, 'evo'))).toEqual(['bench-press', 'butterfly']);
    expect(ids(rowsInGym(rows, 'iron'))).toEqual(['bench-press', 'cable-fly']);
  });

  it('gemeinsamer Plan: überall gleich, Übung nur fürs EVO bleibt im EVO', () => {
    const base = [r('a', 'bench-press', 0), r('b', 'butterfly', 1, { gyms: ['evo'] }), r('c', 'dips', 2, { skipGyms: ['evo'] })];
    expect(ids(rowsInGym(base, 'evo'))).toEqual(['bench-press', 'butterfly']);
    expect(ids(rowsInGym(base, 'iron', ['evo']))).toEqual(['bench-press', 'dips']);
  });

  it('neues Gym: Liste aus dem zuletzt besuchten Gym', () => {
    expect(ids(rowsInGym(rows, 'neu', ['fremd', 'iron', 'evo']))).toEqual(['bench-press', 'cable-fly']);
  });

  it('neues Gym: fehlt das Gerät, kommt eine gleichwertige Übung, die es dort gibt', () => {
    const ctx: DayContext = {
      machines: [{ id: 'm', exerciseId: 'butterfly' }],
      freeWeight: new Set(['bench-press']),
      lastHere: new Map(),
      lastMachineHere: new Map(),
      knownModels: new Map(),
    };
    expect(ids(rowsInGym(rows, 'neu', ['iron'], ctx))).toEqual(['bench-press', 'butterfly']);
    // Gym noch kaum erfasst: „kein Gerät bekannt“ heißt nicht „gibt es nicht“
    expect(ids(rowsInGym(rows, 'neu', ['iron'], { ...ctx, preferMachines: true }))).toEqual(['bench-press', 'cable-fly']);
  });

  it('alles aus einem Gym genommen: es bleibt leer', () => {
    const empty = rows.map((x) => (x.gyms!.includes('evo') ? { ...x, ...hideIn(x, 'evo') } : x));
    expect(rowsInGym(empty, 'evo', ['iron'])).toEqual([]);
    expect(ids(rowsInGym(empty, 'iron'))).toEqual(['bench-press', 'cable-fly']);
  });

  it('Ersatz gilt nur in einem Gym und steht nicht doppelt da', () => {
    const swapped = rows.map((x) => (x.id === 'b' ? { ...x, ...showIn(x, 'iron', 'cable-fly') } : x));
    expect(ids(rowsInGym(swapped, 'iron'))).toEqual(['bench-press', 'cable-fly']);
    expect(ids(rowsInGym(swapped, 'evo'))).toEqual(['bench-press', 'butterfly']);
  });

  it('Reihenfolge ändern lässt Übungen anderer Gyms stehen', () => {
    const next = reorder(rows, ['c', 'a']);
    const after = rows.map((x) => ({ ...x, order: next.find((n) => n.id === x.id)?.order ?? x.order }));
    expect(ids(rowsInGym(after, 'iron'))).toEqual(['cable-fly', 'bench-press']);
    expect(after.find((x) => x.id === 'b')!.order).toBe(1);
  });
});

it('neue Übungen kommen dorthin, wo sie gemacht wurden; Vorhandenes behält seine Reihenfolge', () => {
  expect(insertDone(['a', 'b', 'c'], ['x', 'b', 'y', 'a', 'z'])).toEqual(['x', 'a', 'b', 'y', 'z', 'c']);
  expect(insertDone([], ['x', 'y'])).toEqual(['x', 'y']);
});

describe('gesammelten Tag auf Gyms verteilen', () => {
  const many = Array.from({ length: 17 }, (_, i) => r(`p${i}`, `e${i}`, i));
  const s = (gymId: string, ...n: number[]) => ({ gymId, exercises: new Set(n.map((i) => `e${i}`)) });
  const list = (out: { id: string; gyms: string[] }[], g: string) => out.filter((x) => x.gyms.includes(g)).map((x) => x.id);

  it('je Gym bleibt, was dort bei den letzten drei Malen drankam', () => {
    const out = splitDay(many, [s('evo', 0, 1, 2), s('iron', 0, 5, 6), s('evo', 0, 1, 3), s('evo', 1, 2), s('evo', 9)]);
    expect(list(out, 'evo')).toEqual(['p0', 'p1', 'p2', 'p3']);
    expect(list(out, 'iron')).toEqual(['p0', 'p5', 'p6']);
    // nichts geht verloren
    expect(out).toHaveLength(17);
    expect(out.find((x) => x.id === 'p9')!.gyms).toEqual([]);
  });

  it('nur kurz angefangen: keine eigene Liste', () => {
    const out = splitDay(many, [s('neu', 4), s('evo', 0, 1, 2)]);
    expect(list(out, 'neu')).toEqual([]);
    expect(list(out, 'evo')).toHaveLength(3);
  });

  it('normale Tage, nie trainierte und schon verteilte bleiben unverändert', () => {
    expect(splitDay(many.slice(0, 8), [s('evo', 0, 1, 2)])).toEqual([]);
    expect(splitDay(many, [])).toEqual([]);
    expect(splitDay([{ ...many[0], gyms: ['evo'] }, ...many.slice(1)], [s('evo', 0, 1, 2)])).toEqual([]);
  });
});
