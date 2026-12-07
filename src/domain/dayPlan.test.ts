import { describe, expect, it } from 'vitest';
import { preferMachinesFor, resolveDay, SPARSE_GYM_MACHINES, type DayContext } from './dayPlan';

const ctx = (over: Partial<DayContext> = {}): DayContext => ({
  machines: [],
  freeWeight: new Set(['db-bench-press', 'db-curl', 'hammer-curl', 'ez-curl', 'dips']),
  lastHere: new Map(),
  lastMachineHere: new Map(),
  knownModels: new Map(),
  ...over,
});

describe('Trainingstag im Gym auflösen', () => {
  it('nimmt das Gerät des Gyms in Vorzugsreihenfolge, sonst Freihantel', () => {
    const r = resolveDay([{ id: 'a', exerciseId: 'chest-press', slotId: 'horizontal-push' }], ctx());
    expect(r[0]).toMatchObject({ exerciseId: 'db-bench-press', reason: 'free', machineId: '' });
    const r2 = resolveDay([{ id: 'a', exerciseId: 'chest-press', slotId: 'horizontal-push' }], ctx({ machines: [{ id: 'm1', exerciseId: 'chest-press' }] }));
    expect(r2[0]).toMatchObject({ exerciseId: 'chest-press', reason: 'machine', machineId: 'm1' });
  });

  it('bevorzugt, was du hier zuletzt gemacht hast', () => {
    const r = resolveDay(
      [{ id: 'a', exerciseId: 'chest-press', slotId: 'horizontal-push' }],
      ctx({ machines: [{ id: 'm1', exerciseId: 'chest-press' }], lastHere: new Map([['db-bench-press', 5]]) }),
    );
    expect(r[0]).toMatchObject({ exerciseId: 'db-bench-press', reason: 'last-here' });
  });

  it('bevorzugt ein Gerät, dessen Modell du aus einem anderen Gym kennst', () => {
    const c = ctx({
      machines: [
        { id: 'row1', exerciseId: 'seated-row', modelId: 'x' },
        { id: 'row2', exerciseId: 'cable-row', modelId: 'matrix-row' },
      ],
      knownModels: new Map([['matrix-row', 'USC Gym Mitte']]),
    });
    const r = resolveDay([{ id: 'a', exerciseId: 'seated-row', slotId: 'horizontal-pull' }], c);
    expect(r[0]).toMatchObject({ exerciseId: 'cable-row', reason: 'model-known', knownFrom: 'USC Gym Mitte', machineId: 'row2' });
  });

  it('wählt unter mehreren gleichen Geräten das zuletzt benutzte, sonst das bekannte Modell', () => {
    const machines = [
      { id: 'a1', exerciseId: 'chest-press', modelId: 'm-a' },
      { id: 'b1', exerciseId: 'chest-press', modelId: 'm-b' },
    ];
    const items = [{ id: 'p', exerciseId: 'chest-press' }];
    expect(resolveDay(items, ctx({ machines }))[0].machineId).toBe('a1');
    expect(resolveDay(items, ctx({ machines, knownModels: new Map([['m-b', 'X']]) }))[0]).toMatchObject({ machineId: 'b1', reason: 'model-known' });
    expect(resolveDay(items, ctx({ machines, knownModels: new Map([['m-b', 'X']]), lastMachineHere: new Map([['chest-press', 'a1']]) }))[0].machineId).toBe('a1');
  });

  it('vergibt dieselbe Übung an einem Tag nicht doppelt', () => {
    const c = ctx({ machines: [{ id: 'c', exerciseId: 'cable-curl' }] });
    const r = resolveDay(
      [
        { id: 'a', exerciseId: 'biceps-curl-machine', slotId: 'biceps' },
        { id: 'b', exerciseId: 'hammer-curl', slotId: 'biceps-2' },
      ],
      c,
    );
    expect(r[0].exerciseId).toBe('cable-curl');
    expect(r[1].exerciseId).toBe('hammer-curl');
  });

  it('feste Übungen haben Vorrang vor Plätzen', () => {
    const c = ctx({ machines: [{ id: 'c', exerciseId: 'cable-curl' }] });
    const r = resolveDay(
      [
        { id: 'a', exerciseId: 'biceps-curl-machine', slotId: 'biceps' },
        { id: 'b', exerciseId: 'cable-curl' },
      ],
      c,
    );
    expect(r[0].exerciseId).toBe('db-curl');
    expect(r[1]).toMatchObject({ exerciseId: 'cable-curl', machineId: 'c' });
  });

  it('meldet fehlende Geräte bei festen Übungen', () => {
    const r = resolveDay([{ id: 'a', exerciseId: 'leg-extension' }], ctx());
    expect(r[0]).toMatchObject({ reason: 'missing', machineId: undefined });
  });

  it('Studio mit erst einem erfassten Gerät: Latzug statt Klimmzüge', () => {
    const c = ctx({ machines: [{ id: 'm1', exerciseId: 'chest-press' }], freeWeight: new Set(['pullup']), preferMachines: preferMachinesFor(1) });
    const r = resolveDay([{ id: 'a', exerciseId: 'lat-pulldown', slotId: 'vertical-pull' }], c);
    expect(r[0]).toMatchObject({ exerciseId: 'lat-pulldown', reason: 'missing' });
  });

  it('Maschinen bevorzugen nur, solange wenige Geräte erfasst sind (nicht in Functional-Boxen)', () => {
    expect(preferMachinesFor(0)).toBe(true);
    expect(preferMachinesFor(SPARSE_GYM_MACHINES - 1)).toBe(true);
    expect(preferMachinesFor(SPARSE_GYM_MACHINES)).toBe(false);
    expect(preferMachinesFor(0, 'functional')).toBe(false);
  });
});

describe('keine Übung doppelt am Tag', () => {
  it('Platz weicht einer festen Übung aus, auch wenn die Alternative hier noch kein Gerät hat', () => {
    const r = resolveDay(
      [
        { id: 'a', exerciseId: 'butterfly' },
        { id: 'b', exerciseId: 'butterfly', slotId: 'chest-iso' },
      ],
      ctx({ machines: [{ id: 'm1', exerciseId: 'butterfly' }], lastHere: new Map([['butterfly', 5]]) }),
    );
    expect(r[1].exerciseId).toBe('cable-fly');
  });
});
