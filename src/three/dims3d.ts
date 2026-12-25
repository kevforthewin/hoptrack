/** Körpermaße der 3D-Figur (Meter, aus dem Modell) und kleine Rechenhelfer für die Posen. */
import meta from '../assets/human.json';
import type { P3, V3 } from './rig';

type J = { name: string; pos: number[] };
export const JP = Object.fromEntries((meta as unknown as { joints: J[] }).joints.map((j) => [j.name, j.pos]));
export const dist = (a: string, b: string) => Math.hypot(...JP[a].map((x: number, i: number) => x - JP[b][i]));
const GRIP_OFF = 0.104;
/** Schultergelenk im Brustkorb-System (y, z) */
export const SH_IN_CHEST: [number, number] = [JP.shoulderR[1] - JP.chest[1], JP.shoulderR[2] - JP.chest[2]];
export const L = {
  upperArm: dist('shoulderR', 'elbowR'),
  foreGrip: dist('elbowR', 'wristR') + GRIP_OFF,
  thigh: dist('hipR', 'kneeR'),
  shin: dist('kneeR', 'ankleR'),
  // Griffpunkt liegt ~10,5 cm hinter dem Handgelenk (am Modell gemessen: Schulter→Griff gestreckt 63,5 cm)
  arm: dist('shoulderR', 'elbowR') + dist('elbowR', 'wristR') + GRIP_OFF,
  shoulderX: Math.abs(JP.shoulderR[0]),
  hipX: Math.abs(JP.hipR[0]),
};
export const ANKLE_Y = JP.ankleR[1];
/** Becken-Knochen relativ zur Hüftgelenk-Mitte (Bindpose) */
const PELVIS_OFF: [number, number] = [JP.pelvis[1] - JP.hipR[1], JP.pelvis[2] - JP.hipR[2]];

export const rad = (a: number) => (a * Math.PI) / 180;
export const deg = (a: number) => (a * 180) / Math.PI;
export const unit = (x: number, y: number, z: number): V3 => {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};
/** [y, z] um die Querachse drehen (+ = nach vorne kippen) */
export const tilt = ([y, z]: [number, number], a: number): [number, number] => {
  const c = Math.cos(rad(a));
  const s = Math.sin(rad(a));
  return [y * c - z * s, y * s + z * c];
};
export function pelvisPos(hip: [number, number], pitch: number): V3 {
  const o = tilt(PELVIS_OFF, pitch);
  return [0, hip[0] + o[0], hip[1] + o[1]];
}
const seg = (a: string, b: string): [number, number] => [JP[b][1] - JP[a][1], JP[b][2] - JP[a][2]];
/** Hüftgelenk-Mitte und Schultergelenk (ruhende Schulter) einer Pose, jeweils [y, z] */
export function trunk(p: Pick<P3, 'pelvis' | 'pitch' | 'spine' | 'curl'>): { hip: [number, number]; shoulder: [number, number] } {
  const o = tilt(PELVIS_OFF, p.pitch);
  const low = 1 - (p.curl ?? 0.5);
  const parts: [[number, number], number][] = [
    [seg('pelvis', 'spine'), p.pitch],
    [seg('spine', 'chest'), p.pitch + p.spine * low],
    [SH_IN_CHEST, p.pitch + p.spine],
  ];
  const sh = parts.reduce<[number, number]>(
    (a, [v, ang]) => {
      const t = tilt(v, ang);
      return [a[0] + t[0], a[1] + t[1]];
    },
    [p.pelvis[1], p.pelvis[2]],
  );
  return { hip: [p.pelvis[1] - o[0], p.pelvis[2] - o[1]], shoulder: sh };
}

/** Ballen (Fußsohle unter den Zehengrundgelenken) relativ zum Sprunggelenk bei Fußneigung `pitch` */
export const ballOffset = (pitch: number): [number, number] => tilt([-ANKLE_Y, 0.13], pitch);

/**
 * Griff mit Handflächen zueinander, wenn man liegt oder die Arme über Kopf sind: Daumen zeigen zum Kopf bzw. zum Gesicht.
 * `neutral` (Daumen nach vorne) gilt nur für hängende oder nach vorne gestreckte Arme – sonst schauen die Handflächen nach außen.
 */
export const THUMB_BACK: V3 = [0, 0, -1];
