/**
 * Gelenkwinkel der 3D-Übungen gegen Sollbereiche aus Studien und Technikbeschreibungen (Quellen: docs/biomechanik.md).
 * Winkel in Grad: Beugung 0 = gestreckt; `rumpf` = Neigung zur Senkrechten.
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadHuman, type Body3D, type JointName } from './human3d';
import { spec3D } from './library3d';
import { measure, type PoseMetrics } from './metrics';
import { applyP3, sampleP3 } from './rig';

const buf = (f: string) => {
  const b = readFileSync(f);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};
let b: Body3D;
beforeAll(async () => {
  b = await loadHuman(buf('src/assets/human.bin'), buf('src/assets/muscles.bin'));
});
const pose = (id: string, k: number) => applyP3(b, sampleP3(spec3D(id)!.frames, k));
const at = (n: JointName) => b.joints[n].getWorldPosition(new THREE.Vector3());
const grip = (s: 'R' | 'L' = 'R') => b.grip[s].getWorldPosition(new THREE.Vector3());

type Range = [number, number];
type Goal = Partial<Record<'knie' | 'huefte' | 'rumpf' | 'ellbogen' | 'oberarm' | 'unterarm', Range>>;
const KEY: Record<keyof Goal, keyof PoseMetrics> = {
  knie: 'kneeFlex',
  huefte: 'hipFlex',
  rumpf: 'torsoFromVertical',
  ellbogen: 'elbowFlex',
  oberarm: 'armToTorso',
  unterarm: 'forearmFromVertical',
};
/** Übung → Sollbereiche am Anfang (k = 0) und am Ende (k = 1) der gezeigten Bewegung */
const GOALS: Record<string, { start?: Goal; end?: Goal }> = {
  squat: { end: { knie: [105, 130], huefte: [105, 130], rumpf: [25, 45] } },
  'front-squat': { end: { knie: [110, 135], rumpf: [10, 28] } },
  'goblet-squat': { end: { knie: [110, 135], rumpf: [10, 30] } },
  'hack-squat': { end: { knie: [90, 125], huefte: [45, 95] } },
  'leg-press': { start: { knie: [80, 110] }, end: { knie: [5, 20] } },
  deadlift: { start: { knie: [60, 97], rumpf: [55, 72], ellbogen: [0, 12] }, end: { knie: [0, 10], rumpf: [0, 6] } },
  'sumo-deadlift': { start: { knie: [55, 90], rumpf: [42, 62], ellbogen: [0, 20] } },
  'trap-bar-deadlift': { start: { knie: [70, 100], rumpf: [35, 58], ellbogen: [0, 12] } },
  'rack-pull': { start: { knie: [15, 45], rumpf: [30, 50], ellbogen: [0, 12] } },
  rdl: { end: { knie: [15, 40], huefte: [70, 105], ellbogen: [0, 12] } },
  'db-rdl': { end: { knie: [15, 40], huefte: [70, 105], ellbogen: [0, 12] } },
  'hip-thrust': { start: { knie: [92, 116], huefte: [67, 99] }, end: { knie: [75, 100], huefte: [-5, 18], rumpf: [82, 95] } },
  lunge: { end: { knie: [85, 110], huefte: [80, 110], rumpf: [0, 15] } },
  'bulgarian-split-squat': { end: { knie: [85, 110], huefte: [80, 100], rumpf: [8, 20] } },
  'barbell-row': { start: { rumpf: [40, 60], ellbogen: [0, 12] }, end: { ellbogen: [95, 135] } },
  't-bar-row': { start: { rumpf: [40, 60], ellbogen: [0, 12] }, end: { ellbogen: [90, 135] } },
  'pendlay-row': { start: { rumpf: [72, 95], ellbogen: [0, 12] }, end: { rumpf: [72, 95] } },
  'db-row': { start: { ellbogen: [0, 12] }, end: { ellbogen: [80, 120] } },
  pulldown: { start: { ellbogen: [0, 20], rumpf: [0, 30] }, end: { rumpf: [0, 30], oberarm: [10, 50], unterarm: [0, 32] } },
  'triceps-kickback': { start: { ellbogen: [70, 100], oberarm: [0, 25] }, end: { ellbogen: [0, 20], oberarm: [0, 25] } },
  'close-grip-pulldown': { end: { rumpf: [0, 30], oberarm: [0, 45] } },
  bench: { start: { oberarm: [45, 75], unterarm: [0, 20] }, end: { ellbogen: [0, 15] } },
  'close-grip-bench': { start: { unterarm: [0, 20] }, end: { ellbogen: [0, 25] } },
  'smith-bench-press': { start: { oberarm: [45, 75], unterarm: [0, 20] }, end: { ellbogen: [0, 15] } },
  'smith-incline-press': { start: { unterarm: [0, 25] }, end: { ellbogen: [0, 20] } },
  'knee-push-up': { start: { ellbogen: [0, 20] }, end: { ellbogen: [80, 135] } },
  'db-bent-over-row': { start: { rumpf: [40, 80], ellbogen: [0, 12] }, end: { ellbogen: [80, 135] } },
  'pendulum-squat': { end: { knie: [90, 130], huefte: [60, 110] } },
  'reverse-lunge': { end: { knie: [80, 115], huefte: [70, 110], rumpf: [0, 15] } },
  'curtsy-lunge': { end: { knie: [75, 125], rumpf: [0, 30] } },
  'cossack-squat': { end: { knie: [105, 145] } },
  'wall-sit': { end: { knie: [80, 100], huefte: [80, 100], rumpf: [0, 8] } },
  'pistol-squat': { end: { knie: [115, 150], huefte: [100, 150] } },
  'sumo-squat': { end: { knie: [90, 130], rumpf: [0, 25] } },
  'hip-thrust-machine': { start: { knie: [85, 125], huefte: [50, 100] }, end: { knie: [70, 100], huefte: [-8, 18], rumpf: [80, 95] } },
  'kettlebell-deadlift': { start: { rumpf: [35, 72], ellbogen: [0, 20] }, end: { knie: [0, 10], rumpf: [0, 8] } },
  'ball-leg-curl': { start: { knie: [0, 15], huefte: [-10, 15] }, end: { knie: [70, 125], huefte: [-10, 25] } },
  'donkey-calf-raise': { start: { knie: [0, 12], huefte: [70, 100] }, end: { knie: [0, 12] } },
  'push-up': { start: { ellbogen: [0, 15] }, end: { ellbogen: [85, 135], oberarm: [30, 65] } },
  plank: { start: { knie: [0, 10], huefte: [0, 10], ellbogen: [80, 100] } },
  pushdown: { start: { ellbogen: [85, 115] }, end: { ellbogen: [0, 15] } },
  'db-overhead-triceps': { end: { ellbogen: [0, 15], rumpf: [0, 8] } },
  'leg-curl-lying': { end: { knie: [95, 125] } },
  rower: { start: { knie: [100, 130], rumpf: [18, 32], ellbogen: [0, 15] } },
  'kettlebell-swing': { start: { knie: [20, 55], rumpf: [50, 75], ellbogen: [0, 15] }, end: { rumpf: [0, 6], ellbogen: [0, 15] } }, // moreMovements.ts – gleiche Bereiche wie die verwandten Übungen oben
  'bodyweight-squat': { end: { knie: [105, 135], rumpf: [15, 45] } },
  'box-squat': { end: { knie: [85, 115], rumpf: [25, 50] } },
  'zercher-squat': { end: { knie: [100, 135], rumpf: [10, 40] } },
  'db-split-squat': { end: { knie: [85, 110], huefte: [80, 110], rumpf: [0, 15] } },
  'smith-split-squat': { end: { knie: [85, 110], huefte: [80, 105], rumpf: [0, 20] } },
  'smith-lunge': { end: { knie: [80, 110], rumpf: [0, 15] } },
  'stiff-leg-deadlift': { end: { knie: [0, 20], huefte: [65, 105], ellbogen: [0, 12] } },
  'smith-rdl': { end: { knie: [15, 40], huefte: [65, 105], ellbogen: [0, 12] } },
  'deficit-deadlift': { start: { knie: [60, 105], rumpf: [50, 75], ellbogen: [0, 12] }, end: { knie: [0, 10], rumpf: [0, 6] } },
  'single-leg-rdl': { end: { knie: [5, 35], rumpf: [65, 95] } },
  'pull-through': { start: { rumpf: [0, 10] }, end: { knie: [10, 45], rumpf: [40, 80], ellbogen: [0, 20] } },
  'single-leg-hip-thrust': { end: { knie: [75, 105], huefte: [-5, 18], rumpf: [80, 100] } },
  'smith-hip-thrust': { end: { knie: [75, 100], huefte: [-5, 18], rumpf: [82, 95] } },
  'nordic-curl': { start: { knie: [80, 100], huefte: [-5, 15] }, end: { huefte: [-5, 20] } },
  'chest-supported-row': { start: { ellbogen: [0, 20] }, end: { ellbogen: [80, 130] } },
  'underhand-barbell-row': { start: { rumpf: [40, 60], ellbogen: [0, 15] }, end: { ellbogen: [80, 135] } },
  'smith-row': { start: { rumpf: [40, 60], ellbogen: [0, 12] }, end: { ellbogen: [80, 135] } },
  'wide-cable-row': { start: { ellbogen: [0, 25], rumpf: [0, 20] }, end: { ellbogen: [75, 125], rumpf: [0, 15] } },
  'inverted-row': { start: { ellbogen: [0, 20], huefte: [-5, 12] }, end: { huefte: [-5, 12], ellbogen: [80, 140] } },
  'neutral-pulldown': { start: { ellbogen: [0, 30] }, end: { rumpf: [0, 30], oberarm: [0, 45] } },
  'floor-press': { end: { ellbogen: [0, 15] } },
  'close-grip-push-up': { start: { ellbogen: [0, 20] }, end: { ellbogen: [85, 140], oberarm: [0, 35] } },
  'feet-elevated-push-up': { start: { ellbogen: [0, 15] }, end: { ellbogen: [85, 135] } },
  'bench-dips': { start: { ellbogen: [0, 20] }, end: { ellbogen: [80, 110] } },
  'rope-pushdown': { start: { ellbogen: [85, 115] }, end: { ellbogen: [0, 15] } },
  'cable-triceps-kickback': { start: { ellbogen: [70, 100], oberarm: [0, 25] }, end: { ellbogen: [0, 20], oberarm: [0, 25] } },
  'spider-curl': { start: { ellbogen: [0, 25] }, end: { ellbogen: [120, 150] } },
  'single-leg-press': { start: { knie: [80, 110] }, end: { knie: [5, 25] } },
};

describe('Biomechanik: Gelenkwinkel im Sollbereich', () => {
  for (const [id, g] of Object.entries(GOALS))
    it(id, () => {
      const off: string[] = [];
      for (const [k, goal] of [
        [0, g.start],
        [1, g.end],
      ] as const) {
        if (!goal) continue;
        pose(id, k);
        const m = measure(b);
        for (const [name, [lo, hi]] of Object.entries(goal) as [keyof Goal, Range][]) {
          const v = m[KEY[name]] as number;
          if (v < lo || v > hi) off.push(`k=${k} ${name} ${v}° (Soll ${lo}–${hi}°)`);
        }
      }
      expect(off).toEqual([]);
    });
});

/** größte Entfernung eines Punktes von seiner Startlage über die ganze Bewegung (m) */
function drift(id: string, f: () => THREE.Vector3): number {
  pose(id, 0);
  const p0 = f();
  let d = 0;
  for (let i = 1; i <= 20; i++) {
    pose(id, i / 20);
    d = Math.max(d, f().distanceTo(p0));
  }
  return d;
}

describe('Biomechanik: was stehen muss, steht', () => {
  const FEET = [
    'squat',
    'front-squat',
    'goblet-squat',
    'belt-squat',
    'hack-squat',
    'deadlift',
    'sumo-deadlift',
    'rdl',
    'hip-thrust',
    'glute-bridge',
    'lunge',
    'bulgarian-split-squat',
    'kettlebell-swing',
  ];
  for (const id of FEET)
    it(`${id}: vorderer Fuß bleibt flach am selben Ort`, () => {
      expect(drift(id, () => at('ankleR'))).toBeLessThan(0.01);
    });
  it('Ausfallschritt: hinterer Fußballen bleibt am Boden', () => {
    const ball = () => b.toes!.L.getWorldPosition(new THREE.Vector3());
    expect(drift('lunge', ball)).toBeLessThan(0.02);
    expect(ball().y).toBeLessThan(0.04);
  });
  it('Bulgarian Split Squat: hinterer Fuß bleibt auf der Bank', () => {
    expect(drift('bulgarian-split-squat', () => at('ankleL'))).toBeLessThan(0.01);
  });
  for (const id of ['push-up', 'plank', 'belt-squat', 'glute-bridge'])
    it(`${id}: Hände bleiben, wo sie sind`, () => {
      expect(drift(id, () => grip('R'))).toBeLessThan(0.03);
      expect(drift(id, () => grip('L'))).toBeLessThan(0.03);
    });
  for (const id of ['hip-thrust', 'glute-bridge'])
    it(`${id}: Schultern bleiben auf der Unterlage`, () => {
      expect(drift(id, () => at('shoulderR'))).toBeLessThan(0.03);
    });
  it('Kreuzheben: Stange läuft senkrecht über dem Mittelfuß und startet auf Scheibenhöhe', () => {
    pose('deadlift', 0);
    const start = grip();
    const mid = at('ankleR').z + 0.1;
    expect(Math.abs(start.z - mid)).toBeLessThan(0.05);
    expect(start.y).toBeGreaterThan(0.17);
    expect(start.y).toBeLessThan(0.3);
    for (let i = 1; i <= 20; i++) {
      pose('deadlift', i / 20);
      expect(Math.abs(grip().z - start.z), `k=${i / 20}`).toBeLessThan(0.05);
    }
  });
  it('Rudergerät: erst Beine, dann Arme – und umgekehrt zurück', () => {
    let pull = 0;
    for (let i = 0; i <= 40; i++) {
      pose('rower', i / 40);
      const m = measure(b);
      // solange die Knie deutlich gebeugt sind, bleiben die Arme lang
      if (m.kneeFlex > 65) expect(m.elbowFlex, `k=${i / 40}, Knie ${m.kneeFlex}°`).toBeLessThan(30);
      pull = Math.max(pull, m.elbowFlex);
    }
    expect(pull).toBeGreaterThan(100);
  });
  it('Crunch: Becken bleibt liegen, die Schultern kommen hoch', () => {
    expect(drift('crunch-floor', () => at('hipR'))).toBeLessThan(0.01);
    pose('crunch-floor', 0);
    const y0 = at('shoulderR').y;
    pose('crunch-floor', 1);
    expect(at('shoulderR').y - y0).toBeGreaterThan(0.08);
  });
});
