/** Kabel, Griffe und Hebel laufen ruhig mit: kein Teil springt zwischen zwei Bildern weiter als Hände und Füße es erklären. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { ALL_MOVEMENTS } from '../domain/exerciseLibrary';
import { buildGear } from './gear3d';
import { loadHuman } from './human3d';
import { spec3D } from './library3d';
import { applyP3, sampleP3 } from './rig';

const buf = (f: string) => {
  const b = readFileSync(f);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};
/** hier bewegt sich etwas ohne die Hand: laufendes Band, geworfener Ball */
const ALONE = new Set(['treadmill', 'medball-slam', 'wall-ball']);

it('Geräteteile springen nicht', async () => {
  const b = await loadHuman(buf('src/assets/human.bin'), buf('src/assets/muscles.bin'));
  const jumps: string[] = [];
  const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
  for (const m of ALL_MOVEMENTS) {
    if (ALONE.has(m.id)) continue;
    const spec = spec3D(m.id)!;
    const group = new THREE.Group();
    const pose = (k: number) => applyP3(b, sampleP3(spec.frames, k));
    for (const S of ['R', 'L'] as const) b.grip[S].clear();
    const gear = buildGear({ scene: group as unknown as THREE.Scene, b, spec, pose });
    const body = [b.grip.R, b.grip.L, ...(['ankleR', 'ankleL', 'kneeR', 'kneeL', 'elbowR', 'elbowL', 'shoulderR', 'hipR'] as const).map((j) => b.joints[j])];
    let prev: { parts: THREE.Vector3[]; body: THREE.Vector3[] } | null = null;
    let worst = 0;
    let when = 0;
    for (let i = 0; i <= 60; i++) {
      const k = i / 60;
      pose(k);
      gear.update(k);
      const now = { parts: group.children.map((c) => c.position.clone()), body: body.map(at) };
      if (prev) {
        const p = prev;
        const moved = Math.max(...now.body.map((v, j) => v.distanceTo(p.body[j])));
        now.parts.forEach((v, j) => {
          const d = v.distanceTo(p.parts[j]) - 2.5 * moved;
          if (d > worst) [worst, when] = [d, k];
        });
      }
      prev = now;
    }
    if (worst > 0.015) jumps.push(`${m.id}: ${(worst * 100).toFixed(1)} cm bei Phase ${when.toFixed(2)}`);
  }
  expect(jumps).toEqual([]);
}, 120000);
