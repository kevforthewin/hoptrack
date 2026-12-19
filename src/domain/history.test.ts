import { describe, expect, it } from 'vitest';
import { bestLevel, historyLevels, type HistMachine, type HistSet } from './history';

const machines: HistMachine[] = [
  { id: 'a1', gymId: 'A', exerciseId: 'bp', modelId: 'hoist-cp' },
  { id: 'b1', gymId: 'B', exerciseId: 'bp', modelId: 'hoist-cp' },
  { id: 'c1', gymId: 'C', exerciseId: 'bp', modelId: 'matrix-cp' },
  { id: 'c2', gymId: 'C', exerciseId: 'bp' },
];
const set = (sessionId: string, machineId: string | undefined, date: number, weightKg: number, setIndex = 1): HistSet => ({
  sessionId,
  machineId,
  exerciseId: 'bp',
  date,
  setIndex,
  weightKg,
  reps: 10,
});
const sets: HistSet[] = [set('s1', 'a1', 1, 50), set('s1', 'a1', 1, 50, 2), set('s2', 'b1', 2, 55), set('s3', 'c1', 3, 70), set('s4', 'c2', 4, 30)];

describe('historyLevels', () => {
  it('Unterwegs: fremde Geräte sind nie „dieses Gerät“ – nur Orientierung; Free Weights zählen normal', () => {
    const trip = { ...set('t1', undefined, 6, 90), travel: true };
    // zuhause neues Gerät ohne eigene Sätze: Unterwegs-Satz zählt nicht als Verlauf
    const home = historyLevels({ machine: { id: 'a9', gymId: 'A', exerciseId: 'bp' }, exerciseId: 'bp' }, [trip], machines);
    expect(home.machine.sessions).toHaveLength(0);
    expect(bestLevel(home)).toBeNull();
    expect(home.exercise.sessions.map((x) => x.sessionId)).toEqual(['t1']);
    // im Unterwegs-Training: kein Vergleich, auch nicht mit Sätzen ohne Gerät von früher
    const away = historyLevels({ exerciseId: 'bp', travel: true }, [...sets, set('old', undefined, 0, 40)], machines);
    expect(bestLevel(away)).toBeNull();
    expect(away.exercise.sessions).toHaveLength(5);
    // Free Weights: der Unterwegs-Satz zählt wie überall
    const free = historyLevels({ exerciseId: 'bp', freeWeight: true }, [trip], machines);
    expect(bestLevel(free, true)?.sessions.map((x) => x.sessionId)).toEqual(['t1']);
  });

  it('trennt Gerät, gleiches Modell und Übung', () => {
    const l = historyLevels({ machine: machines[0], exerciseId: 'bp' }, sets, machines);
    expect(l.machine.sessions.map((s) => s.sessionId)).toEqual(['s1']);
    expect(l.machine.sessions[0].sets).toHaveLength(2);
    expect(l.model.sessions.map((s) => s.sessionId)).toEqual(['s2']);
    expect(l.model.sessions[0].gymId).toBe('B');
    expect(l.exercise.sessions.map((s) => s.sessionId)).toEqual(['s1', 's2', 's3', 's4']);
    expect(l.free.sessions).toHaveLength(0);
  });

  it('bestLevel: Gerät und gematchtes Gerät sind ein Verlauf – das neueste Training zählt, Übung nie als Ziel', () => {
    // a1 (Gym A) zuletzt am Tag 1, das gematchte b1 (Gym B) am Tag 2 → Ziel aus Gym B
    const both = bestLevel(historyLevels({ machine: machines[0], exerciseId: 'bp' }, sets, machines));
    expect(both?.level).toBe('model');
    expect(both?.sessions.map((s) => s.sessionId)).toEqual(['s1', 's2']);
    // danach wieder in Gym A trainiert → „Dieses Gerät“
    const later = [...sets, set('s5', 'a1', 5, 57.5)];
    const own = bestLevel(historyLevels({ machine: machines[0], exerciseId: 'bp' }, later, machines));
    expect(own?.level).toBe('machine');
    expect(own?.sessions.map((s) => s.sessionId)).toEqual(['s1', 's2', 's5']);
    // ohne gematchte Geräte: nur das eigene
    expect(bestLevel(historyLevels({ machine: machines[3], exerciseId: 'bp' }, sets, machines))?.level).toBe('machine');
    // neues Gerät gleiches Modell in Gym D → Modell-Ebene
    const d: HistMachine = { id: 'd1', gymId: 'D', exerciseId: 'bp', modelId: 'hoist-cp' };
    const l = historyLevels({ machine: d, exerciseId: 'bp' }, sets, [...machines, d]);
    expect(bestLevel(l)?.level).toBe('model');
    expect(l.model.sessions.map((s) => s.sessionId)).toEqual(['s1', 's2']);
    // Gerät ohne Modell und ohne Historie → nichts Vergleichbares
    const e: HistMachine = { id: 'e1', gymId: 'E', exerciseId: 'bp' };
    expect(bestLevel(historyLevels({ machine: e, exerciseId: 'bp' }, sets, [...machines, e]))).toBeNull();
  });

  it('Freihantel: alle Gyms gemeinsam, aktuelles Training ausgeschlossen', () => {
    const l = historyLevels({ exerciseId: 'bp', freeWeight: true }, sets, machines, 's4');
    expect(bestLevel(l, true)?.sessions.map((s) => s.sessionId)).toEqual(['s1', 's2', 's3']);
  });

  it('frisch angelegtes Gerät ohne eigene Sätze: bisher ohne Gerät erfasste Sätze bleiben „Vorher“', () => {
    const neu: HistMachine = { id: 'n1', gymId: 'A', exerciseId: 'bp' };
    const hist = [set('h1', undefined, 1, 40), set('h2', undefined, 2, 42.5), set('today', 'n1', 3, 45)];
    const l = historyLevels({ machine: neu, exerciseId: 'bp' }, hist, [...machines, neu], 'today');
    expect(bestLevel(l)?.level).toBe('machine');
    expect(l.machine.sessions.map((x) => x.sessionId)).toEqual(['h1', 'h2']);
    // sobald das Gerät eigene Historie hat, zählt nur diese
    const l2 = historyLevels({ machine: neu, exerciseId: 'bp' }, [...hist, set('h3', 'n1', 2.5, 44)], [...machines, neu], 'today');
    expect(l2.machine.sessions.map((x) => x.sessionId)).toEqual(['h3']);
  });
});
