import { describe, expect, it } from 'vitest';
import { pickTemplateDay, preferMachinesFor, resolveDay, SPARSE_GYM_MACHINES, type DayContext } from './dayPlan';
import { gearKindOf } from '../catalog/catalog';
import { movementOf, TEMPLATES, type GearStyle } from './slots';

const pref = (style: GearStyle) => ({ style, kind: gearKindOf });

const ctx = (over: Partial<DayContext> = {}): DayContext => ({
  machines: [],
  freeWeight: new Set(['db-bench-press', 'db-curl', 'hammer-curl', 'ez-curl', 'dips']),
  lastHere: new Map(),
  lastMachineHere: new Map(),
  knownModels: new Map(),
  ...over,
});

describe('Vorlage → feste Übungen fürs Gym', () => {
  it('nimmt das Gerät des Gyms in Vorzugsreihenfolge, sonst Freihantel', () => {
    expect(pickTemplateDay(['horizontal-push'], ctx())).toEqual(['db-bench-press']);
    expect(pickTemplateDay(['horizontal-push'], ctx({ machines: [{ id: 'm1', exerciseId: 'chest-press' }] }))).toEqual(['chest-press']);
  });

  it('bevorzugt, was du hier zuletzt gemacht hast', () => {
    expect(pickTemplateDay(['horizontal-push'], ctx({ machines: [{ id: 'm1', exerciseId: 'chest-press' }], lastHere: new Map([['db-bench-press', 5]]) }))).toEqual([
      'db-bench-press',
    ]);
  });

  it('bevorzugt ein Gerät, dessen Modell du aus einem anderen Gym kennst', () => {
    const c = ctx({
      machines: [
        { id: 'row1', exerciseId: 'seated-row', modelId: 'x' },
        { id: 'row2', exerciseId: 'cable-row', modelId: 'matrix-row' },
      ],
      knownModels: new Map([['matrix-row', 'USC Gym Mitte']]),
    });
    expect(pickTemplateDay(['horizontal-pull'], c)).toEqual(['cable-row']);
  });

  it('vergibt dieselbe Übung an einem Tag nicht doppelt', () => {
    const c = ctx({ machines: [{ id: 'c', exerciseId: 'cable-curl' }] });
    expect(pickTemplateDay(['biceps', 'biceps-2'], c)).toEqual(['cable-curl', 'hammer-curl']);
    expect(pickTemplateDay(['biceps', 'biceps-2'])).toEqual(['biceps-curl-machine', 'hammer-curl']);
  });

  it('weicht aus, auch wenn die Alternative hier noch kein Gerät hat', () => {
    const c = ctx({ machines: [{ id: 'm1', exerciseId: 'butterfly' }], lastHere: new Map([['butterfly', 5]]) });
    expect(pickTemplateDay(['chest-iso', 'chest-iso'], c)).toEqual(['butterfly', 'cable-fly']);
  });

  it('Studio mit erst einem erfassten Gerät: Latzug statt Klimmzüge', () => {
    const c = ctx({ machines: [{ id: 'm1', exerciseId: 'chest-press' }], freeWeight: new Set(['pullup']), preferMachines: preferMachinesFor(1) });
    expect(pickTemplateDay(['vertical-pull'], c)).toEqual(['lat-pulldown']);
  });

  it('Maschinen bevorzugen nur, solange wenige Geräte erfasst sind (nicht in Functional-Boxen)', () => {
    expect(preferMachinesFor(0)).toBe(true);
    expect(preferMachinesFor(SPARSE_GYM_MACHINES - 1)).toBe(true);
    expect(preferMachinesFor(SPARSE_GYM_MACHINES)).toBe(false);
    expect(preferMachinesFor(0, 'functional')).toBe(false);
  });
});

describe('Trainingstag im Gym: Geräte', () => {
  it('nimmt das Gerät des Gyms, sonst Freihantel', () => {
    expect(resolveDay([{ id: 'a', exerciseId: 'db-bench-press' }], ctx())[0]).toMatchObject({ reason: 'free', machineId: '' });
    expect(resolveDay([{ id: 'a', exerciseId: 'chest-press' }], ctx({ machines: [{ id: 'm1', exerciseId: 'chest-press' }] }))[0]).toMatchObject({
      reason: 'machine',
      machineId: 'm1',
    });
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

  it('meldet fehlende Geräte', () => {
    expect(resolveDay([{ id: 'a', exerciseId: 'leg-extension' }], ctx())[0]).toMatchObject({ reason: 'missing', machineId: undefined });
  });
});

describe('Vorliebe Maschinen / gemischt / Freihantel', () => {
  const day = ['horizontal-push', 'vertical-pull', 'horizontal-pull', 'lateral-raise', 'leg-extension'];
  it('Maschinen: Geräte und Kabel zuerst', () => {
    expect(pickTemplateDay(day, undefined, pref('machines'))).toEqual(['chest-press', 'lat-pulldown', 'seated-row', 'lateral-raise-machine', 'leg-extension']);
  });
  it('gemischt: Grundübungen mit Freihantel, Ergänzungen an der Maschine, keine Klimmzüge als Start', () => {
    expect(pickTemplateDay(day, undefined, pref('mixed'))).toEqual(['bench-press', 'lat-pulldown', 'db-row', 'lateral-raise-machine', 'leg-extension']);
  });
  it('Freihantel: freie Gewichte, sonst Körpergewicht, Maschine nur ohne Alternative', () => {
    expect(pickTemplateDay(day, undefined, pref('free'))).toEqual(['bench-press', 'pullup', 'db-row', 'db-lateral-raise', 'leg-extension']);
  });
  it('Freihantel-Wunsch gilt auch, wenn das Gym die Maschine hat', () => {
    const c = ctx({ machines: [{ id: 'm1', exerciseId: 'chest-press' }] });
    expect(pickTemplateDay(['horizontal-push'], c, pref('free'))).toEqual(['bench-press']);
    expect(pickTemplateDay(['horizontal-push'], c, pref('machines'))).toEqual(['chest-press']);
  });

  it('Vorlagen: pro Tag kein Bewegungsmuster doppelt (z. B. Maschinen-Curl + Kabel-Curl)', () => {
    const gym = ctx({
      machines: ['biceps-curl-machine', 'cable-curl', 'triceps-press', 'triceps-pushdown', 'seated-row', 'cable-row', 'chest-press', 'shrug-machine'].map((e, i) => ({
        id: `m${i}`,
        exerciseId: e,
      })),
    });
    for (const t of TEMPLATES)
      for (const d of t.days)
        for (const c of [undefined, gym])
          for (const p of [undefined, pref('machines'), pref('free'), pref('mixed')]) {
            const moves = pickTemplateDay(
              d.plan.map(([s]) => s),
              c,
              p,
            )
              .map(movementOf)
              .filter((m) => m >= 0);
            expect(new Set(moves).size, `${t.id} ${d.name}`).toBe(moves.length);
          }
  });
});
