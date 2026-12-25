/**
 * Bewegungsqualität aller 3D-Übungen:
 *  - kein Gelenk springt (Lage-Beschleunigung, Drehung je Schritt), auch nicht bei fast gestreckten Gelenken
 *  - Ferse und Zehen bleiben über dem Boden
 *  - Ober-/Unterarm drehen nicht sichtbar um die eigene Längsachse ein (z. B. kurz vor dem Durchstrecken)
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { TECHNIK_KEYS } from '../domain/technik';
import { loadHuman } from './human3d';
import { spec3D } from './library3d';
import { applyP3, sampleP3 } from './rig';

const buf = (f: string) => {
  const b = readFileSync(f);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};

/** größte erlaubte Längsdrehung eines Armknochens innerhalb von 15 % der Bewegung (Grad) */
const MAX_ROLL = 50;

describe('3D-Bewegungen laufen ruhig und bleiben über dem Boden', () => {
  it('alle Übungen', async () => {
    const b = await loadHuman(buf('src/assets/human.bin'), buf('src/assets/muscles.bin'));
    const problems: string[] = [];
    // Ferse im System des Sprunggelenks, Ballen und Zehenspitze im System des Zehengelenks (an der Figur gemessen)
    const HEEL = new THREE.Vector3(0, -0.07, -0.05);
    const FOREFOOT = [new THREE.Vector3(0, -0.02, 0), new THREE.Vector3(0.03, -0.018, 0.09)];
    for (const id of TECHNIK_KEYS) {
      const spec = spec3D(id)!;
      // gleiche Echtzeit je Schritt (~18 ms): längere, mehrstufige Abläufe bekommen entsprechend mehr Schritte
      const N = Math.max(96, Math.round((spec.loop ? (spec.cfg.period ?? 0) : (spec.cfg.period ?? 3400) / 2) / 17.7));
      const P: Record<string, THREE.Vector3[]> = {};
      const Q: Record<string, THREE.Quaternion[]> = {};
      let low = 0;
      for (let s = 0; s <= N; s++) {
        applyP3(b, sampleP3(spec.frames, s / N));
        for (const [n, j] of Object.entries(b.joints)) {
          (P[n] ??= []).push(j.getWorldPosition(new THREE.Vector3()));
          (Q[n] ??= []).push(j.getWorldQuaternion(new THREE.Quaternion()));
        }
        for (const S of ['R', 'L'] as const) {
          // Hilfsgelenk der Schultermuskeln: klappte bei Armen über Kopf um, obwohl alle Gelenke ruhig liefen
          (P[`Schultermuskel${S}`] ??= []).push(b.delt![S].getWorldPosition(new THREE.Vector3()));
          (Q[`Schultermuskel${S}`] ??= []).push(b.delt![S].getWorldQuaternion(new THREE.Quaternion()));
          low = Math.min(low, b.joints[`ankle${S}`].localToWorld(HEEL.clone()).y);
          for (const f of FOREFOOT) low = Math.min(low, b.toes![S].localToWorld(f.clone()).y);
        }
      }
      for (const n of Object.keys(P)) {
        for (let s = 1; s < N; s++) {
          const acc = P[n][s + 1]
            .clone()
            .sub(P[n][s].clone().multiplyScalar(2))
            .add(P[n][s - 1])
            .length();
          const rot = THREE.MathUtils.radToDeg(Q[n][s].angleTo(Q[n][s + 1]));
          if (acc > 0.025 || rot > 15) {
            problems.push(`${id}: ${n} springt bei k=${(s / N).toFixed(2)} (${(acc * 100).toFixed(1)} cm, ${rot.toFixed(0)}°)`);
            break;
          }
        }
      }
      // Längsdrehung der Armknochen: Gesamtdrehung minus Schwenk der Knochenrichtung, summiert über 15 % der Bewegung
      const tip: Record<string, string> = { shoulderR: 'elbowR', elbowR: 'wristR', shoulderL: 'elbowL', elbowL: 'wristL' };
      for (const [n, t] of Object.entries(tip)) {
        const roll: number[] = [];
        for (let s = 1; s <= N; s++) {
          const u0 = P[t][s - 1]
            .clone()
            .sub(P[n][s - 1])
            .normalize();
          const u1 = P[t][s].clone().sub(P[n][s]).normalize();
          const tw = new THREE.Quaternion()
            .setFromUnitVectors(u0, u1)
            .invert()
            .multiply(Q[n][s].clone().multiply(Q[n][s - 1].clone().invert()));
          roll.push(THREE.MathUtils.radToDeg(2 * Math.acos(Math.min(1, Math.abs(tw.w)))));
        }
        const W = Math.round(96 * 0.15);
        for (let s = 0; s + W <= roll.length; s++) {
          const sum = roll.slice(s, s + W).reduce((x, y) => x + y, 0);
          if (sum > MAX_ROLL) {
            problems.push(`${id}: ${n} dreht bei k=${(s / N).toFixed(2)} um ${sum.toFixed(0)}° ein`);
            break;
          }
        }
      }
      if (low < -0.025) problems.push(`${id}: Fuß ${(-low * 100).toFixed(1)} cm im Boden`);
    }
    console.log('QUALITÄT\n' + (problems.join('\n') || 'ok'));
    expect(problems).toEqual([]);
  }, 600_000);
});
