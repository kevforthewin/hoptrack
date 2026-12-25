/**
 * Bewegungen in Front- bzw. Rückansicht (symmetrisch). Winkel wie in der Seitenansicht:
 * 0 = nach unten, 90 = nach außen, 180 = nach oben – für die rechte Bildseite, die linke wird gespiegelt.
 */
import type { Highlight } from './movement';
import { solveTwo } from './movement';

export type FP = [number, number];
export interface FrontPose {
  arm: number;
  forearm: number;
  /** Hand relativ zur Schulter (Griffbahn) – Ellenbogen wird berechnet */
  hand?: FP;
  elbow?: 'down' | 'up' | 'back' | 'front';
  /** ganzer Körper nach oben (Klimmzug) */
  lift?: number;
  /** 0–1: in die Hocke (Kniebeuge von vorne) */
  squat?: number;
  /** Knie zusätzlich nach außen (Abduktoren) */
  knee?: number;
  /** Schultern hochziehen (Shrugs) */
  shrug?: number;
}

export type FrontGear =
  | { k: 'dumbbells' }
  | { k: 'bench' }
  | { k: 'seat' }
  | { k: 'pulldownBar' }
  | { k: 'pullupBar' }
  | { k: 'barBack' }
  | { k: 'cablesSide'; high?: boolean; /** Höhe der Rollen (m) */ y?: number; /** Lage der Türme vor (+) / hinter dem Körper (m) */ z?: number }
  | { k: 'pecDeck' }
  | { k: 'kneePads' }
  | { k: 'cableFront' }
  | { k: 'ropeFront' }
  | { k: 'lateralPads' }
  | { k: 'cableLow' }
  | { k: 'shrugMachine' };

export interface FrontMovement {
  id: string;
  view: 'front' | 'back';
  title: string;
  seated: boolean;
  start: FrontPose;
  end: FrontPose;
  highlight: Highlight[];
  secondary?: Highlight[];
  gear: FrontGear[];
  setup: string;
  steps: string[];
  mistake: string;
}

export const FLEN = { upperArm: 30, forearm: 27 };
const CX = 100;
const rad = (a: number) => (a * Math.PI) / 180;
const step = (p: FP, a: number, l: number): FP => [p[0] + Math.sin(rad(a)) * l, p[1] + Math.cos(rad(a)) * l];
const mirror = (p: FP): FP => [2 * CX - p[0], p[1]];

export interface FrontJoints {
  head: FP;
  neck: FP;
  pelvis: FP;
  /** rechts im Bild; links = gespiegelt */
  shoulder: FP;
  elbow: FP;
  hand: FP;
  hip: FP;
  knee: FP;
  ankle: FP;
  /** vertikaler Versatz von Rumpf/Kopf gegenüber der Grundhaltung */
  dy: number;
  mirror: (p: FP) => FP;
}

export function frontJoints(p: FrontPose, seated: boolean): FrontJoints {
  const sq = p.squat ?? 0;
  const dy = -(p.lift ?? 0) + sq * 30;
  const shoulder: FP = [CX + 25, 62 + dy - (p.shrug ?? 0)];
  let elbow: FP;
  let hand: FP;
  if (p.hand) {
    hand = [shoulder[0] + p.hand[0], shoulder[1] + p.hand[1]];
    elbow = solveTwo(shoulder, hand, FLEN.upperArm, FLEN.forearm, p.elbow ?? 'down');
  } else {
    elbow = step(shoulder, p.arm, FLEN.upperArm);
    hand = step(elbow, p.forearm, FLEN.forearm);
  }
  const hip: FP = [CX + 13 + sq * 2, 122 + dy];
  const spread = p.knee ?? 0;
  const knee: FP = seated ? [CX + 19 + spread, 132 + dy] : [CX + 13 + sq * 7, 160 + sq * 7.5 - (p.lift ?? 0)];
  const ankle: FP = seated ? [CX + 20 + spread * 0.5, 184] : [CX + 12 + sq * 3, 194 - (p.lift ?? 0)];
  return { head: [CX, 36 + dy], neck: [CX, 52 + dy], pelvis: [CX, 120 + dy], shoulder, elbow, hand, hip, knee, ankle, dy, mirror };
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const mixOpt = (a: number | undefined, b: number | undefined, k: number) => (a === undefined && b === undefined ? undefined : mix(a ?? 0, b ?? 0, k));
export const lerpFront = (a: FrontPose, b: FrontPose, k: number): FrontPose => ({
  arm: mix(a.arm, b.arm, k),
  forearm: mix(a.forearm, b.forearm, k),
  hand: a.hand && b.hand ? [mix(a.hand[0], b.hand[0], k), mix(a.hand[1], b.hand[1], k)] : undefined,
  elbow: a.elbow,
  lift: mixOpt(a.lift, b.lift, k),
  squat: mixOpt(a.squat, b.squat, k),
  knee: mixOpt(a.knee, b.knee, k),
  shrug: mixOpt(a.shrug, b.shrug, k),
});
