/**
 * Prüft für alle Übungen, ob Geräteteile oder Kabel sichtbar in den Körper ragen – und ob Körperteile ineinander stecken.
 * Körper als Kapseln (Rumpf, Kopf, Arme, Beine); Kontakt mit Polstern bis 3 cm ist erlaubt,
 * alles in Griffnähe (Hände halten es) wird ignoriert.
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js';
import { describe, expect, it } from 'vitest';
import { ALL_MOVEMENTS } from '../domain/exerciseLibrary';
import { buildGear } from './gear3d';
import { loadHuman, type Body3D, type JointName } from './human3d';
import { spec3D } from './library3d';
import { applyP3, sampleP3 } from './rig';

const buf = (f: string) => {
  const b = readFileSync(f);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};
const W = (b: Body3D, n: JointName) => b.joints[n].getWorldPosition(new THREE.Vector3());
type Cap = { name: string; side?: 'R' | 'L'; a: THREE.Vector3; c: THREE.Vector3; r: number };

function capsules(b: Body3D): Cap[] {
  const hipC = W(b, 'hipR').add(W(b, 'hipL')).multiplyScalar(0.5);
  const neck = W(b, 'neck');
  const q = b.joints.chest.getWorldQuaternion(new THREE.Quaternion());
  const side = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  const up = neck.clone().sub(hipC).normalize();
  const caps: Cap[] = [];
  // Rumpf am Modell vermessen: vorne +13 cm, hinten −7 cm zur Gelenklinie, halbe Breite 13–16 cm
  for (const s of [-1, 1])
    caps.push({
      name: 'Rumpf',
      a: hipC
        .clone()
        .addScaledVector(side, s * 0.06)
        .addScaledVector(fwd, 0.03)
        .addScaledVector(up, 0.04),
      c: neck
        .clone()
        .addScaledVector(side, s * 0.06)
        .addScaledVector(fwd, 0.03)
        .addScaledVector(up, -0.08),
      r: 0.1,
    });
  const head = W(b, 'head').addScaledVector(up, 0.08);
  caps.push({ name: 'Kopf', a: head, c: head.clone(), r: 0.1 });
  for (const S of ['R', 'L'] as const) {
    caps.push({ name: 'Oberarm', side: S, a: W(b, `shoulder${S}`), c: W(b, `elbow${S}`), r: 0.05 });
    caps.push({ name: 'Unterarm', side: S, a: W(b, `elbow${S}`), c: W(b, `wrist${S}`), r: 0.04 });
    caps.push({ name: 'Oberschenkel', side: S, a: W(b, `hip${S}`), c: W(b, `knee${S}`), r: 0.075 });
    // Unterschenkel ohne Knöchel/Fuß (dort ist Bodenkontakt gewollt)
    caps.push({ name: 'Unterschenkel', side: S, a: W(b, `knee${S}`), c: W(b, `ankle${S}`).lerp(W(b, `knee${S}`), 0.15), r: 0.05 });
  }
  return caps;
}
/** kürzester Abstand zweier Strecken p1–q1 und p2–q2 */
function segSegDist(p1: THREE.Vector3, q1: THREE.Vector3, p2: THREE.Vector3, q2: THREE.Vector3) {
  const d1 = q1.clone().sub(p1);
  const d2 = q2.clone().sub(p2);
  const r = p1.clone().sub(p2);
  const a = d1.dot(d1);
  const e = d2.dot(d2);
  const f = d2.dot(r);
  let s = 0;
  let t = 0;
  if (a < 1e-9 && e < 1e-9) return p1.distanceTo(p2);
  if (a < 1e-9) t = THREE.MathUtils.clamp(f / e, 0, 1);
  else {
    const c = d1.dot(r);
    if (e < 1e-9) s = THREE.MathUtils.clamp(-c / a, 0, 1);
    else {
      const bb = d1.dot(d2);
      const den = a * e - bb * bb;
      s = den > 1e-12 ? THREE.MathUtils.clamp((bb * f - c * e) / den, 0, 1) : 0;
      t = (bb * s + f) / e;
      if (t < 0) {
        t = 0;
        s = THREE.MathUtils.clamp(-c / a, 0, 1);
      } else if (t > 1) {
        t = 1;
        s = THREE.MathUtils.clamp((bb - c) / a, 0, 1);
      }
    }
  }
  return p1.clone().addScaledVector(d1, s).distanceTo(p2.clone().addScaledVector(d2, t));
}

const HAND_AUF_HUEFTE = new Set(['copenhagen-plank', 'cable-abduction', 'cable-adduction', 'single-leg-calf-raise', 'side-plank']);
/** Gewicht hängt mittig vor dem Becken: die Unterarme liegen am Bauch an, dort ist der Rumpf schmaler als die Kapsel (im Bild geprüft) */
const ARME_VOR_BECKEN = new Set(['kettlebell-deadlift', 'sumo-squat']);
/** Paare, die an einem Gelenk zusammenhängen bzw. sich dort natürlich berühren (nicht geprüft) */
function adjacent(x: Cap, y: Cap) {
  const pair = (u: string, v: string) => (x.name === u && y.name === v) || (x.name === v && y.name === u);
  const same = x.side === y.side;
  return (
    (x.name === y.name && x.name === 'Rumpf') ||
    pair('Rumpf', 'Oberarm') ||
    pair('Rumpf', 'Oberschenkel') ||
    pair('Rumpf', 'Kopf') ||
    (same && pair('Oberarm', 'Unterarm')) ||
    (same && pair('Oberschenkel', 'Unterschenkel')) ||
    (same && pair('Unterarm', 'Hand'))
  );
}

const segDist = (p: THREE.Vector3, a: THREE.Vector3, c: THREE.Vector3) => {
  const ac = c.clone().sub(a);
  const t = ac.lengthSq() < 1e-9 ? 0 : THREE.MathUtils.clamp(p.clone().sub(a).dot(ac) / ac.lengthSq(), 0, 1);
  return p.distanceTo(a.clone().addScaledVector(ac, t));
};

describe('3D-Geräte ragen nicht in den Körper', () => {
  it('alle Übungen, alle Phasen', async () => {
    const b = await loadHuman(buf('src/assets/human.bin'), buf('src/assets/muscles.bin'));
    const problems: string[] = [];
    for (const m of ALL_MOVEMENTS) {
      const spec = spec3D(m.id)!;
      const group = new THREE.Group();
      const pose = (k: number) => applyP3(b, sampleP3(spec.frames, k));
      // frische Griffe (vorige Übung hat evtl. Hanteln angehängt)
      for (const S of ['R', 'L'] as const) b.grip[S].clear();
      const gear = buildGear({ scene: group as unknown as THREE.Scene, b, spec, pose });
      const worst = new Map<string, { depth: number; k: number; cap: string; at?: string }>();
      for (const k of [0, 0.25, 0.5, 0.75, 1]) {
        pose(k);
        gear.update(k);
        group.updateMatrixWorld(true);
        const caps = capsules(b);
        const grips = [b.grip.R.getWorldPosition(new THREE.Vector3()), b.grip.L.getWorldPosition(new THREE.Vector3())];
        const pts: { p: THREE.Vector3; kind: string }[] = [];
        group.traverse((o) => {
          const kind = (o.userData.kind as string) ?? o.parent?.userData.kind ?? '?';
          if ((o as THREE.Line).isLine && !(o as THREE.Mesh).isMesh) {
            const pos = (o as THREE.Line).geometry.attributes.position;
            const a = new THREE.Vector3().fromBufferAttribute(pos, 0).applyMatrix4(o.matrixWorld);
            const c = new THREE.Vector3().fromBufferAttribute(pos, 1).applyMatrix4(o.matrixWorld);
            for (let i = 0; i <= 30; i++) pts.push({ p: a.clone().lerp(c, i / 30), kind: kind + ' (Kabel)' });
          } else if ((o as THREE.Mesh).isMesh) {
            // deterministische Stichprobe (gleiches Ergebnis bei jedem Lauf)
            let seed = 12345;
            const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
            const base = new MeshSurfaceSampler(o as THREE.Mesh) as unknown as { setRandomGenerator(f: () => number): MeshSurfaceSampler };
            const sampler = base.setRandomGenerator(rnd).build();
            const p = new THREE.Vector3();
            const geo = ((o as THREE.Mesh).geometry as THREE.BufferGeometry).type.replace('Geometry', '');
            for (let i = 0; i < 300; i++) {
              sampler.sample(p);
              pts.push({ p: p.clone().applyMatrix4(o.matrixWorld), kind: `${kind} [${geo}]` });
            }
          }
        });
        for (const { p, kind } of pts) {
          if (grips.some((g) => g.distanceTo(p) < 0.05)) continue;
          for (const cap of caps) {
            const depth = cap.r - segDist(p, cap.a, cap.c);
            const key = kind;
            if (depth > 0.03 && depth > (worst.get(key)?.depth ?? 0))
              worst.set(key, {
                depth,
                k,
                cap: cap.name,
                at:
                  p
                    .toArray()
                    .map((x) => x.toFixed(2))
                    .join('/') +
                  ' grip ' +
                  grips[0]
                    .toArray()
                    .map((x) => x.toFixed(2))
                    .join('/'),
              });
          }
        }
      }
      for (const [kind, w] of worst) problems.push(`${m.id}: ${kind} steckt ${(w.depth * 100).toFixed(0)} cm im ${w.cap} (Phase ${w.k}) bei ${w.at}`);
    }
    console.log('KOLLISIONEN\n' + (problems.join('\n') || 'keine'));
    expect(problems).toEqual([]);
  }, 300000);
});

describe('3D-Körperteile stecken nicht ineinander', () => {
  it('alle Übungen, alle Phasen', async () => {
    const b = await loadHuman(buf('src/assets/human.bin'), buf('src/assets/muscles.bin'));
    const problems: string[] = [];
    for (const m of ALL_MOVEMENTS) {
      const spec = spec3D(m.id)!;
      const worst = new Map<string, { depth: number; k: number }>();
      for (const k of [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1]) {
        applyP3(b, sampleP3(spec.frames, k));
        const caps = capsules(b);
        // Faust als Kugel
        for (const S of ['R', 'L'] as const) {
          const g = b.grip[S].getWorldPosition(new THREE.Vector3());
          caps.push({ name: 'Hand', side: S, a: g, c: g.clone(), r: 0.045 });
        }
        for (let i = 0; i < caps.length; i++)
          for (let j = i + 1; j < caps.length; j++) {
            const x = caps[i];
            const y = caps[j];
            if (adjacent(x, y)) continue;
            const depth = x.r + y.r - segSegDist(x.a, x.c, y.a, y.c);
            const key = [`${x.name}${x.side ? ' ' + x.side : ''}`, `${y.name}${y.side ? ' ' + y.side : ''}`].sort().join(' ↔ ');
            // Hände in die Hüfte gestützt: dort ist der Rumpf schmaler als die Kapsel, die Hand liegt im Bild nur auf
            const ok =
              HAND_AUF_HUEFTE.has(m.id) && (x.name === 'Rumpf') !== (y.name === 'Rumpf') && [x.name, y.name].includes('Hand')
                ? 0.065
                : ARME_VOR_BECKEN.has(m.id) && [x.name, y.name].includes('Unterarm') && [x.name, y.name].includes('Rumpf')
                  ? 0.085
                  : 0.03;
            if (depth > ok && depth > (worst.get(key)?.depth ?? 0)) worst.set(key, { depth, k });
          }
      }
      for (const [key, w] of worst) problems.push(`${m.id}: ${key} ${(w.depth * 100).toFixed(0)} cm (Phase ${w.k})`);
    }
    console.log('KÖRPER\n' + (problems.join('\n') || 'keine'));
    expect(problems).toEqual([]);
  }, 300000);
});

const DIRS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
].map((d) => new THREE.Vector3(...d));
/** Gewichte, die mit den Händen bewegt werden (Hanteln hängen direkt an der Hand, der Rest steht in der Szene) */
const HELD = new Set(['barbell', 'trapBar', 'kettlebell', 'goblet', 'plateHeld', 'medball']);

describe('Gewichte in der Hand gehen nicht durch Körper oder Bank', () => {
  it('alle Übungen, alle Phasen', async () => {
    const b = await loadHuman(buf('src/assets/human.bin'), buf('src/assets/muscles.bin'));
    const problems: string[] = [];
    const ray = new THREE.Raycaster();
    const ids = process.env.IDS?.split(',');
    for (const m of ALL_MOVEMENTS) {
      if (ids && !ids.includes(m.id)) continue;
      const spec = spec3D(m.id)!;
      const group = new THREE.Group();
      const pose = (k: number) => applyP3(b, sampleP3(spec.frames, k));
      for (const S of ['R', 'L'] as const) b.grip[S].clear();
      const gear = buildGear({ scene: group as unknown as THREE.Scene, b, spec, pose });
      const held: { mesh: THREE.Mesh; pts: THREE.Vector3[]; name: string }[] = [];
      const still: { mesh: THREE.Mesh; kind: string; box: THREE.Box3 }[] = [];
      const addHeld = (o: THREE.Object3D, name: string) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        let seed = 12345;
        const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        const sampler = (new MeshSurfaceSampler(mesh) as unknown as { setRandomGenerator(f: () => number): MeshSurfaceSampler }).setRandomGenerator(rnd).build();
        const pts = Array.from({ length: 80 }, () => new THREE.Vector3());
        for (const q of pts) sampler.sample(q);
        held.push({ mesh, name, pts });
      };
      if (m.gear.some((g) => g.k.startsWith('dumbbell'))) for (const S of ['R', 'L'] as const) b.grip[S].traverse((o) => addHeld(o, 'Hantel'));
      group.traverse((o) => {
        const kind = (o.userData.kind as string) ?? o.parent?.userData.kind ?? '?';
        // Heberplattform gehört zur Langhantel, wird aber nicht bewegt
        if ((o as THREE.Mesh).geometry?.type === 'BoxGeometry' && kind === 'barbell') return;
        if (HELD.has(kind)) addHeld(o, kind);
        else if ((o as THREE.Mesh).isMesh) {
          const mesh = o as THREE.Mesh;
          // von innen gesehen sonst unsichtbar für den Strahl
          for (const mat of [mesh.material].flat()) mat.side = THREE.DoubleSide;
          still.push({ mesh, kind, box: new THREE.Box3() });
        }
      });
      const worst = new Map<string, { depth: number; k: number }>();
      const p = new THREE.Vector3();
      for (const k of held.length ? [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1] : []) {
        pose(k);
        gear.update(k);
        group.updateMatrixWorld(true);
        for (const S of ['R', 'L'] as const) b.grip[S].updateWorldMatrix(true, true);
        for (const s of still) s.box.setFromObject(s.mesh);
        const caps = capsules(b);
        for (const h of held)
          for (const q of h.pts) {
            p.copy(q).applyMatrix4(h.mesh.matrixWorld);
            for (const cap of caps) {
              if (cap.name === 'Unterarm') continue;
              const depth = cap.r - segDist(p, cap.a, cap.c);
              const key = `${h.name} im ${cap.name}`;
              if (depth > 0.03 && depth > (worst.get(key)?.depth ?? 0)) worst.set(key, { depth, k });
            }
            for (const s of still) {
              if (!s.box.containsPoint(p)) continue;
              // Tiefe: kürzester Weg nach draußen in sechs Richtungen; innen nur, wenn jede Richtung auf eine Wand trifft
              let depth = Infinity;
              for (const d of DIRS) {
                ray.set(p, d);
                const hit = ray.intersectObject(s.mesh, false)[0];
                depth = Math.min(depth, hit ? hit.distance : 0);
              }
              const key = `${h.name} in ${s.kind}`;
              if (depth > 0.01 && depth > (worst.get(key)?.depth ?? 0)) worst.set(key, { depth, k });
            }
          }
      }
      for (const [key, w] of worst) problems.push(`${m.id}: ${key} ${(w.depth * 100).toFixed(1)} cm (Phase ${w.k})`);
    }
    console.log('GEWICHTE\n' + (problems.join('\n') || 'keine'));
    expect(problems).toEqual([]);
  }, 300000);
});
