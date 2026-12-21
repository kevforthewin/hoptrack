/**
 * Ellenbogen-Audit (nur mit TWIST=1): wie stark dreht der Ellenbogen um die Achse Schulter→Handgelenk
 * („Swivel“) innerhalb eines kurzen Abschnitts der Bewegung? Große Werte = Arm dreht sichtbar ein/aus.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { it } from 'vitest';
import { TECHNIK_KEYS } from '../domain/technik';
import { buildGear } from './gear3d';
import { loadHuman } from './human3d';
import { spec3D } from './library3d';
import { applyP3, sampleP3 } from './rig';

const buf = (f: string) => {
  const b = readFileSync(f);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};

it.skipIf(!process.env.TWIST)(
  'Ellenbogen-Audit',
  async () => {
    const b = await loadHuman(buf('src/assets/human.bin'), buf('src/assets/muscles.bin'));
    const N = 80;
    const W = 12; // Fenster ≈ 15 % der Bewegung
    const out: Record<string, { side: string; deg: number; k: number }> = {};
    const J = b.joints as Record<string, THREE.Object3D>;
    for (const id of process.env.IDS?.split(',') ?? TECHNIK_KEYS) {
      const spec = spec3D(id);
      if (!spec) continue;
      for (const S of ['R', 'L'] as const) b.grip[S].clear();
      const group = new THREE.Group();
      const pose = (k: number) => applyP3(b, sampleP3(spec.frames, k));
      buildGear({ scene: group as unknown as THREE.Scene, b, spec, pose });
      // Längsdrehung je Knochen pro Schritt: Gesamtdrehung minus der kürzesten Schwenkbewegung der Knochenrichtung
      const bones = ['shoulderR', 'elbowR', 'shoulderL', 'elbowL'];
      const tip: Record<string, string> = { shoulderR: 'elbowR', elbowR: 'wristR', shoulderL: 'elbowL', elbowL: 'wristL' };
      const roll: Record<string, number[]> = Object.fromEntries(bones.map((n) => [n, []]));
      let prev: { q: THREE.Quaternion; u: THREE.Vector3 }[] | null = null;
      for (let i = 0; i <= N; i++) {
        pose(i / N);
        b.root.updateMatrixWorld(true);
        const cur = bones.map((n) => ({
          q: J[n].getWorldQuaternion(new THREE.Quaternion()),
          u: J[tip[n]].getWorldPosition(new THREE.Vector3()).sub(J[n].getWorldPosition(new THREE.Vector3())).normalize(),
        }));
        if (prev)
          cur.forEach((c, j) => {
            const qd = c.q.clone().multiply(prev![j].q.clone().invert());
            const swing = new THREE.Quaternion().setFromUnitVectors(prev![j].u, c.u);
            const tw = swing.invert().multiply(qd);
            roll[bones[j]].push(THREE.MathUtils.radToDeg(2 * Math.acos(Math.min(1, Math.abs(tw.w)))));
          });
        prev = cur;
      }
      let worst = { side: '', deg: 0, k: 0 };
      for (const n of bones)
        for (let i = 0; i + W <= N; i++) {
          const sum = roll[n].slice(i, i + W).reduce((x, y) => x + y, 0);
          if (sum > worst.deg) worst = { side: n, deg: +sum.toFixed(1), k: +(i / N).toFixed(2) };
        }
      out[id] = worst;
    }
    writeFileSync(process.env.TWIST_OUT ?? '/tmp/twist.json', JSON.stringify(out, null, 1));
  },
  600000,
);
