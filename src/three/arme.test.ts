/**
 * Arme und Hände: was im Bild sofort falsch aussieht, aber keinen Gelenkwinkel verletzt.
 *  - Handflächen schauen in die richtige Richtung (Fliegende zueinander, nicht nach außen)
 *  - Hände rutschen nicht auf der Stange
 *  - hängende Arme sind nicht in sich verdreht (Ellenbogen zeigt nach hinten, nicht zur Seite)
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { ALL_MOVEMENTS } from '../domain/exerciseLibrary';
import { TECHNIK_KEYS } from '../domain/technik';
import { ARM_ROLL, loadHuman, type Body3D } from './human3d';
import { spec3D } from './library3d';
import { applyP3, sampleP3 } from './rig';

const buf = (f: string) => {
  const b = readFileSync(f);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};
type S = 'R' | 'L';
let b: Body3D;
beforeAll(async () => {
  b = await loadHuman(buf('src/assets/human.bin'), buf('src/assets/muscles.bin'));
});
const W = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
const pose = (id: string, k: number) => {
  applyP3(b, sampleP3(spec3D(id)!.frames, k));
  b.root.updateMatrixWorld(true);
};

/** Handfläche: [nach innen, nach oben, nach vorne] */
function palm(s: S): [number, number, number] {
  const thumb = b.knuckleAxis[s].clone().transformDirection(b.joints[`wrist${s}`].matrixWorld);
  const arm = W(b.grip[s])
    .sub(W(b.joints[`wrist${s}`]))
    .normalize();
  const n = (s === 'R' ? new THREE.Vector3().crossVectors(thumb, arm) : new THREE.Vector3().crossVectors(arm, thumb)).normalize();
  return [n.x * (s === 'R' ? 1 : -1), n.y, n.z];
}

describe('Handflächen', () => {
  // Übung → Achse (0 innen, 1 oben, 2 vorne), Vorzeichen; geprüft bei den genannten Zeitpunkten
  const INNEN = [0, 1] as const;
  const cases: [string, number[], readonly [number, number], number?][] = [
    // Fliegende: unten offen zur Decke, oben zueinander
    ['db-fly', [0], [1, 1]],
    ['db-fly', [1], INNEN],
    ['db-incline-fly', [0], [1, 1]],
    ['db-incline-fly', [1], INNEN],
    ['cable-bench-fly', [0], [1, 1]],
    ['cable-bench-fly', [1], INNEN],
    ['db-pullover', [0, 0.5, 1], INNEN],
    // zueinander
    ['neutral-pulldown', [0, 0.5, 1], INNEN],
    ['neutral-pullup', [0, 0.5, 1], INNEN],
    ['single-arm-pulldown', [0, 0.5, 1], INNEN],
    ['goblet-squat', [0, 0.5, 1], INNEN, 0.35],
    ['lateral-lunge', [0, 0.5, 1], INNEN, 0.35],
    ['russian-twist', [0, 0.5, 1], INNEN, 0.35],
    ['hammer-curl', [0, 0.5, 1], INNEN],
    ['hammer-curl-seated', [0, 0.5, 1], INNEN],
    ['db-row', [0, 1], INNEN],
    ['turkish-get-up', [0, 0.5, 1], INNEN],
    // (0.35: Hände halten schräg unter der Hantel bzw. seitlich am Ball)
    // Arnold Press: unten zum Gesicht, in der Mitte zueinander, oben nach vorne
    ['arnold-press', [0], [2, -1]],
    ['arnold-press', [0.5], INNEN],
    ['arnold-press', [1], [2, 1]],
    // Obergriff beim Drücken: Handflächen zu den Füßen bzw. nach vorne
    ['bench', [0, 1], [2, 1]],
    ['overhead-press', [0.5, 1], [2, 1]],
    ['pullup', [0, 1], [2, 1]],
    ['chin-up', [0, 1], [2, -1]],
    // Y-Heben: Daumen nach oben, Handflächen zueinander
    ['y-raise', [0, 0.5, 1], INNEN],
    // liegend: Hände flach am Boden
    ['lying-leg-raise', [0, 1], [1, -1]],
    ['reverse-crunch', [0, 1], [1, -1]],
  ];
  it.each(cases)('%s bei %j', (id, ks, [axis, sign], min = 0.6) => {
    for (const k of ks) {
      pose(id, k);
      expect(palm('R')[axis] * sign, `${id} k=${k}: ${palm('R').map((x) => x.toFixed(2))}`).toBeGreaterThan(min);
    }
  });
});

it('Hände rutschen nicht auf der Stange', () => {
  const slips: string[] = [];
  for (const id of TECHNIK_KEYS) {
    const gear = ALL_MOVEMENTS.find((m) => m.id === id)?.gear ?? [];
    const bar = gear.some((g) => ['barbell', 'barBack', 'smith', 'trapBar'].includes(g.k) || (g.k === 'cable' && 'bar' in g && g.bar));
    if (!bar || spec3D(id)?.cfg.only) continue;
    const d: number[] = [];
    for (let i = 0; i <= 80; i++) {
      pose(id, i / 80);
      d.push(W(b.grip.R).distanceTo(W(b.grip.L)));
    }
    const slip = Math.max(...d) - Math.min(...d);
    if (slip > 0.016) slips.push(`${id}: ${(slip * 100).toFixed(1)} cm`);
  }
  expect(slips).toEqual([]);
});

it('hängende Arme sind nicht in sich verdreht', () => {
  const bad: string[] = [];
  const q = new THREE.Quaternion();
  for (const id of TECHNIK_KEYS) {
    for (const k of [0, 0.25, 0.5, 0.75, 1]) {
      pose(id, k);
      const chest = b.joints.chest.getWorldQuaternion(q).clone().invert();
      for (const s of ['R', 'L'] as const) {
        const sh = b.joints[`shoulder${s}`];
        const el = b.joints[`elbow${s}`];
        const down = W(el).sub(W(sh)).normalize().applyQuaternion(chest);
        if (down.y > -0.5) continue; // Arm mehr als 60° angehoben: dort gehört eine kräftige Drehung dazu
        const a = el.position.clone().normalize();
        const r = sh.quaternion;
        let t = THREE.MathUtils.radToDeg(2 * Math.atan2(r.x * a.x + r.y * a.y + r.z * a.z, r.w));
        // 0 = Arm wie in der Originalhaltung der Muskelfigur, plus = nach innen gedreht
        t = t * (s === 'R' ? -1 : 1) - ARM_ROLL;
        if (t > 180) t -= 360;
        if (t < -180) t += 360;
        // nach innen dreht ein hängender Arm höchstens ~80°, nach außen mehr (Stange im Nacken)
        if (t > 80 || t < -135) bad.push(`${id} ${s} k=${k}: ${t.toFixed(0)}°`);
      }
    }
  }
  expect(bad).toEqual([]);
});

it('Arme zittern nicht: gleichmäßiges Tempo, ruhende Hand bleibt still', () => {
  const N = 60;
  const bad: string[] = [];
  for (const id of TECHNIK_KEYS) {
    const st = spec3D(id)!;
    // mehrstufige Abläufe wechseln absichtlich das Tempo, die Landmine-Rotation schwingt von Seite zu Seite
    if (st.loop || (st.cfg.period ?? 0) > 3400 || id === 'landmine-rotation') continue;
    const Q: Record<string, THREE.Quaternion[]> = {};
    for (let i = 0; i <= N; i++) {
      pose(id, i / N);
      for (const s of ['R', 'L'] as const)
        for (const n of ['shoulder', 'elbow', 'wrist'] as const) (Q[n + s] ??= []).push(b.joints[`${n}${s}`].getWorldQuaternion(new THREE.Quaternion()));
    }
    for (const [n, q] of Object.entries(Q)) {
      // Grad je Sekunde; einmal beschleunigen und bremsen ist normal, jedes weitere Auf und Ab zählt als Zittern
      const v = q.slice(1).map((x, i) => (THREE.MathUtils.radToDeg(x.angleTo(q[i])) * N) / 1.7);
      const change = v.slice(1).reduce((a, x, i) => a + Math.abs(x - v[i]), 0);
      const shake = change - 2 * Math.max(...v) + v[0] + v[v.length - 1];
      if (shake > 380) bad.push(`${id} ${n}: ${shake.toFixed(0)}`);
    }
    const p = st.frames;
    if (st.cfg.only && p.some((f) => JSON.stringify(f.L.arm.grip) !== JSON.stringify(p[0].L.arm.grip))) bad.push(`${id}: ruhende Hand dreht sich mit`);
  }
  expect(bad).toEqual([]);
});

it('Fliegende: Schulter bleibt durchgehend auf gleicher Höhe', () => {
  for (const id of ['fly', 'cable-fly', 'low-cable-fly', 'high-cable-fly', 'reverse-fly'].filter((x) => spec3D(x))) {
    const y: number[] = [];
    for (let i = 0; i <= 40; i++) {
      pose(id, i / 40);
      y.push(W(b.joints.shoulderR).y - W(b.joints.chest).y);
    }
    expect(Math.max(...y) - Math.min(...y), id).toBeLessThan(0.008);
  }
});

it('Fliegende: Ellenbogen bleibt gleich gebeugt, der Arm schwenkt gleichmäßig, Hände enden vor der Brust', () => {
  const N = 20;
  for (const id of ['fly', 'cable-fly', 'low-cable-fly', 'high-cable-fly', 'reverse-fly', 'cable-reverse-fly']) {
    const bend: number[] = [];
    const dir: THREE.Vector3[] = [];
    for (let i = 0; i <= N; i++) {
      pose(id, i / N);
      const [s, e, w] = [W(b.joints.shoulderL), W(b.joints.elbowL), W(b.joints.wristL)];
      bend.push(THREE.MathUtils.radToDeg(e.clone().sub(s).angleTo(w.sub(e))));
      dir.push(e.sub(s));
    }
    expect(Math.max(...bend) - Math.min(...bend), id).toBeLessThan(6);
    const v = dir.slice(1).map((d, i) => d.angleTo(dir[i]));
    expect(Math.max(...v) / Math.min(...v), id).toBeLessThan(1.5);
  }
  pose('fly', 1);
  expect(W(b.joints.shoulderL).y - W(b.grip.L).y).toBeLessThan(0.12);
});

it('Schultern ruckeln nicht: das Schlüsselbein bewegt sich gleichmäßig', () => {
  const bad: string[] = [];
  for (const id of TECHNIK_KEYS) {
    if ((spec3D(id)!.cfg.period ?? 0) > 4000) continue; // mehrstufige Abläufe (Umsetzen, Burpee …) wechseln schnell
    const h: number[] = [];
    for (let i = 0; i <= 60; i++) {
      pose(id, i / 60);
      h.push(b.joints.chest.worldToLocal(W(b.joints.shoulderR)).y);
    }
    const step = Math.max(...h.slice(1).map((v, i) => Math.abs(v - h[i])));
    // Sprünge, Würfe und Ganzkörperzüge heben und senken die Schultern in einer Runde: dort geht es doppelt so schnell
    if (step > (spec3D(id)!.cfg.track ? 0.016 : 0.008)) bad.push(`${id}: ${(step * 1000).toFixed(1)} mm je Schritt`);
  }
  expect(bad).toEqual([]);
});

it('Ausdauergeräte laufen vorwärts: der Fuß geht oben nach vorne und unten nach hinten', () => {
  const at = (k: number) => {
    pose('cross-trainer', k);
    return W(b.joints.ankleR);
  };
  // Umlaufsinn über die Fläche der Fußbahn (z nach rechts, y nach oben: im Uhrzeigersinn = vorwärts)
  let area = 0;
  for (let i = 0; i < 40; i++) {
    const p = at(i / 40);
    const q = at((i + 1) / 40);
    area += (p.z * q.y - q.z * p.y) / 2;
  }
  expect(area).toBeLessThan(-0.01);
});

it('Curls und Trizeps: der Oberarm steht still, nur der Ellenbogen arbeitet', () => {
  const bad: string[] = [];
  // Bewegungen, bei denen sich der Oberarm mitbewegen muss
  const moves = /farmers|dead-hang|dip|drag|jm-press|push-up|close-grip-bench/;
  for (const id of TECHNIK_KEYS) {
    const m = spec3D(id)!;
    if (!['biceps', 'triceps'].includes(m.highlight[0]) || moves.test(id)) continue;
    const dirs: THREE.Vector3[] = [];
    for (let i = 0; i <= 20; i++) {
      pose(id, i / 20);
      const chest = b.joints.chest.getWorldQuaternion(new THREE.Quaternion()).invert();
      dirs.push(W(b.joints.elbowR).sub(W(b.joints.shoulderR)).normalize().applyQuaternion(chest));
    }
    const max = THREE.MathUtils.radToDeg(Math.max(...dirs.map((d) => d.angleTo(dirs[0]))));
    if (max > (/kickback|pushdown|overhead/.test(id) ? 1 : 7)) bad.push(`${id}: ${max.toFixed(1)}°`);
  }
  expect(bad).toEqual([]);
});

it('Drücken: das Gewicht liegt über dem Unterarm auf dem Handballen, nicht vor den Fingern', () => {
  const bad: string[] = [];
  const press = /(^|-)(press|bench|dips|dip)(-|$)|thruster/;
  const other = /landmine|pallof|leg-press|jm-press|bench-dips|bench-fly|bench-knee/; // Handflächen seitlich, nur aufgestützt, Beine oder Unterarme schräg zum Gewicht
  for (const id of TECHNIK_KEYS) {
    if (!press.test(id) || other.test(id)) continue;
    for (const k of [0, 0.5, 1]) {
      pose(id, k);
      const wrist = W(b.joints.wristR);
      const arm = wrist.clone().sub(W(b.joints.elbowR)).normalize();
      // quer zum Griff gemessen: entlang der Stange darf die Hand versetzt sein
      const thumb = b.knuckleAxis.R.clone().transformDirection(b.joints.wristR.matrixWorld);
      const side = Math.abs(W(b.grip.R).sub(wrist).dot(new THREE.Vector3().crossVectors(thumb, arm).normalize()));
      if (side > 0.03) bad.push(`${id} k=${k}: ${(side * 100).toFixed(1)} cm neben dem Unterarm`);
    }
  }
  expect(bad).toEqual([]);
});
