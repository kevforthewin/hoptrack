/**
 * Bewegungs-Animationen für Übungserklärungen: eine 2D-Figur (Seitenansicht, Blick nach rechts),
 * deren Gelenkwinkel zwischen Start- und Endposition interpoliert werden.
 *
 * Winkel in Grad, Richtung eines Segments = (sin a, cos a) im SVG-Koordinatensystem:
 *   0 = nach unten, 90 = nach vorne (rechts), 180 = nach oben, 270 = nach hinten (links).
 */

import type { FrontMovement } from './movementFront';

export const LEN = { torso: 54, neck: 6, head: 10, upperArm: 30, forearm: 27, thigh: 42, shin: 40, foot: 13 };

export interface Pose {
  /** Wurzelpunkt: Becken (sitzend) oder Knöchel (stehend) */
  root: [number, number];
  rootAt: 'pelvis' | 'ankle';
  torso: number;
  upperArm: number;
  forearm: number;
  thigh: number;
  shin: number;
  /** Hand relativ zur Schulter (Griff-Bahn) – dann wird der Ellenbogen berechnet (inverse Kinematik) */
  hand?: [number, number];
  /** wohin der Ellenbogen ausweicht */
  elbow?: 'back' | 'down' | 'up' | 'front';
  /** Knöchel relativ zum Becken (Fußplatte/Polster-Bahn) – Knie wird berechnet; nur bei rootAt 'pelvis' */
  foot?: [number, number];
  knee?: 'back' | 'down' | 'up' | 'front';
  /** Fußwinkel (90 = flach nach vorne, kleiner = Ferse hoch) */
  footAngle?: number;
  /** Rumpfdrehung um die Längsachse (Grad, + = nach links); nur 3D */
  twist?: number;
}

export interface Joints {
  pelvis: [number, number];
  neck: [number, number];
  head: [number, number];
  shoulder: [number, number];
  elbow: [number, number];
  hand: [number, number];
  knee: [number, number];
  ankle: [number, number];
  toe: [number, number];
}

const rad = (a: number) => (a * Math.PI) / 180;
const step = (p: [number, number], a: number, l: number): [number, number] => [p[0] + Math.sin(rad(a)) * l, p[1] + Math.cos(rad(a)) * l];

export function joints(p: Pose): Joints {
  let pelvis: [number, number];
  let knee: [number, number];
  let ankle: [number, number];
  if (p.rootAt === 'pelvis') {
    pelvis = p.root;
    if (p.foot) {
      ankle = [pelvis[0] + p.foot[0], pelvis[1] + p.foot[1]];
      knee = solveTwo(pelvis, ankle, LEN.thigh, LEN.shin, p.knee ?? 'up');
    } else {
      knee = step(pelvis, p.thigh, LEN.thigh);
      ankle = step(knee, p.shin, LEN.shin);
    }
  } else {
    // stehend: Kette vom Knöchel nach oben (Winkel zeigen dann vom Knöchel zum Knie bzw. Knie zur Hüfte)
    ankle = p.root;
    knee = step(ankle, p.shin, LEN.shin);
    pelvis = step(knee, p.thigh, LEN.thigh);
  }
  const neck = step(pelvis, p.torso, LEN.torso);
  const head = step(neck, p.torso, LEN.neck + LEN.head);
  const shoulder = step(pelvis, p.torso, LEN.torso - 4);
  let elbow: [number, number];
  let hand: [number, number];
  if (p.hand) {
    hand = [shoulder[0] + p.hand[0], shoulder[1] + p.hand[1]];
    elbow = solveTwo(shoulder, hand, LEN.upperArm, LEN.forearm, p.elbow ?? 'down');
  } else {
    elbow = step(shoulder, p.upperArm, LEN.upperArm);
    hand = step(elbow, p.forearm, LEN.forearm);
  }
  const toe = step(ankle, p.footAngle ?? 90, LEN.foot);
  return { pelvis, neck, head, shoulder, elbow, hand, knee, ankle, toe };
}

/** Zwei-Glieder-IK: mittleres Gelenk (Ellenbogen/Knie) so, dass beide Glieder Start und Ziel verbinden */
export function solveTwo(s: [number, number], h: [number, number], a: number, b: number, pref: 'back' | 'down' | 'up' | 'front'): [number, number] {
  const dx = h[0] - s[0];
  const dy = h[1] - s[1];
  const d = Math.min(a + b - 0.01, Math.max(Math.abs(a - b) + 0.01, Math.hypot(dx, dy)));
  const base = Math.atan2(dy, dx);
  const alpha = Math.acos((a * a + d * d - b * b) / (2 * a * d));
  const cands: [number, number][] = [base + alpha, base - alpha].map((t) => [s[0] + Math.cos(t) * a, s[1] + Math.sin(t) * a]);
  const score = (e: [number, number]) => (pref === 'back' ? -e[0] : pref === 'front' ? e[0] : pref === 'up' ? -e[1] : e[1]);
  return score(cands[0]) >= score(cands[1]) ? cands[0] : cands[1];
}

/** sanftes Hin und Her: 0 → 1 → 0 über einen Zyklus, mit kurzen Pausen an den Umkehrpunkten */
export function cycle(t: number): number {
  const x = t % 1;
  const ease = (u: number) => 0.5 - Math.cos(Math.PI * u) / 2;
  if (x < 0.1) return 0;
  if (x < 0.45) return ease((x - 0.1) / 0.35);
  if (x < 0.55) return 1;
  if (x < 0.95) return 1 - ease((x - 0.55) / 0.4); // nachgeben etwas langsamer (exzentrisch)
  return 0;
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** Winkel auf kürzestem Weg mischen */
const mixAngle = (a: number, b: number, k: number) => a + (((((b - a) % 360) + 540) % 360) - 180) * k;
export function lerpPose(a: Pose, b: Pose, k: number): Pose {
  return {
    root: [mix(a.root[0], b.root[0], k), mix(a.root[1], b.root[1], k)],
    rootAt: a.rootAt,
    torso: mixAngle(a.torso, b.torso, k),
    upperArm: mixAngle(a.upperArm, b.upperArm, k),
    forearm: mixAngle(a.forearm, b.forearm, k),
    thigh: mixAngle(a.thigh, b.thigh, k),
    shin: mixAngle(a.shin, b.shin, k),
    hand: a.hand && b.hand ? [mix(a.hand[0], b.hand[0], k), mix(a.hand[1], b.hand[1], k)] : undefined,
    elbow: a.elbow,
    foot: a.foot && b.foot ? [mix(a.foot[0], b.foot[0], k), mix(a.foot[1], b.foot[1], k)] : undefined,
    knee: a.knee,
    footAngle: a.footAngle !== undefined || b.footAngle !== undefined ? mix(a.footAngle ?? 90, b.footAngle ?? 90, k) : undefined,
    twist: a.twist !== undefined || b.twist !== undefined ? mix(a.twist ?? 0, b.twist ?? 0, k) : undefined,
  };
}

/** Stellung bei k: Start → Zwischenstellungen → Ende (bei Endlosbewegungen zurück zum Start) */
export function poseAt(m: Movement, k: number): Pose {
  const seq = [m.start, ...(m.keys ?? []), m.end, ...(m.loop ? [m.start] : [])];
  const u = m.loop ? ((k % 1) + 1) % 1 : Math.min(1, Math.max(0, k));
  const x = u * (seq.length - 1);
  const i = Math.min(seq.length - 2, Math.floor(x));
  if (seq.length <= 2) return lerpPose(seq[i], seq[i + 1], x - i);
  // mit Zwischenstellungen: weiche Kurve (Catmull-Rom) durch alle Stellungen statt Knicke an jeder Stellung
  const n = seq.length - 1;
  const at = (j: number) => (m.loop ? seq[((j % n) + n) % n] : seq[Math.min(n, Math.max(0, j))]);
  return splinePose(at(i - 1), at(i), at(i + 1), at(i + 2), x - i);
}

const cr = (p0: number, p1: number, p2: number, p3: number, t: number) =>
  0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
/** Winkel relativ zu a auf den kürzesten Weg bringen */
const near = (a: number, b: number) => a + (((((b - a) % 360) + 540) % 360) - 180);
function splinePose(p0: Pose, p1: Pose, p2: Pose, p3: Pose, t: number): Pose {
  const base = lerpPose(p1, p2, t);
  const ang = (f: 'torso' | 'upperArm' | 'forearm' | 'thigh' | 'shin') => {
    const b1 = p1[f];
    const b2 = near(b1, p2[f]);
    return cr(near(b1, p0[f]), b1, b2, near(b2, p3[f]), t);
  };
  const vec = (a?: [number, number], b?: [number, number], c?: [number, number], d?: [number, number]): [number, number] | undefined =>
    b && c ? [cr((a ?? b)[0], b[0], c[0], (d ?? c)[0], t), cr((a ?? b)[1], b[1], c[1], (d ?? c)[1], t)] : undefined;
  const num = (a: number | undefined, b: number | undefined, c: number | undefined, d: number | undefined, dflt: number) =>
    b === undefined && c === undefined ? undefined : cr(a ?? b ?? dflt, b ?? dflt, c ?? dflt, d ?? c ?? dflt, t);
  return {
    ...base,
    root: vec(p0.root, p1.root, p2.root, p3.root)!,
    torso: ang('torso'),
    upperArm: ang('upperArm'),
    forearm: ang('forearm'),
    thigh: ang('thigh'),
    shin: ang('shin'),
    hand: vec(p0.hand, p1.hand, p2.hand, p3.hand) ?? base.hand,
    foot: vec(p0.foot, p1.foot, p2.foot, p3.foot) ?? base.foot,
    footAngle: num(p0.footAngle, p1.footAngle, p2.footAngle, p3.footAngle, 90),
    twist: num(p0.twist, p1.twist, p2.twist, p3.twist, 0),
  };
}

/** Stellung der linken Seite (Arm und Bein), wenn sie von der rechten abweicht */
export function leftPoseAt(m: Movement, k: number): Pose | undefined {
  if (m.phaseL) return poseAt(m, k + m.phaseL);
  if (m.left) {
    const p = poseAt(m, k);
    return lerpPose({ ...p, ...m.left.start }, { ...p, ...m.left.end }, Math.min(1, Math.max(0, k)));
  }
  return undefined;
}

export type Highlight =
  | 'chest'
  | 'lats'
  | 'quads'
  | 'biceps'
  | 'glutes'
  | 'triceps'
  | 'frontDelt'
  | 'rearDelt'
  | 'hamstrings'
  | 'calves'
  | 'abs'
  | 'lowerBack'
  | 'forearm'
  | 'traps'
  | 'sideDelt'
  | 'abductors'
  | 'adductors';
/** Geräteteile für die Seitenansicht – werden aus Gelenkpositionen gezeichnet */
export type Gear =
  | { k: 'seat' }
  | { k: 'backrest' }
  | { k: 'bench' }
  | { k: 'handle' }
  | { k: 'barbell'; /** SZ-Stange: kurz, kleine Scheiben */ ez?: boolean; /** Zercher: in den Armbeugen */ at?: 'elbows' }
  | { k: 'barBack' }
  | { k: 'dumbbell'; /** einarmig ohne Abstützbank */ free?: boolean; /** nur diese Hand (Standard: beide bzw. der Arbeitsarm) */ hand?: 'R' | 'L' | 'both' }
  /** eine Kurzhantel senkrecht vor der Brust, in beiden Händen */
  | { k: 'goblet' }
  /** Medizinball zwischen beiden Händen */
  | { k: 'medball' }
  | {
      k: 'cable';
      from: [number, number];
      bar?: boolean;
      /** V-Griff (zwei parallele Griffe) */ v?: boolean;
      /** Breite der Stange */ wide?: boolean;
      rope?: boolean;
      tower?: boolean;
      /** einarmig mit Einzelgriff */ single?: boolean;
    }
  | { k: 'kneePad' }
  | { k: 'anklePad' }
  | { k: 'shinPadBack' }
  | { k: 'thighPad' }
  | { k: 'footPlate'; dir?: [number, number] }
  | { k: 'pullupBar'; /** Parallelgriffe */ neutral?: boolean; /** schlichtes Reck statt Kraftstation: freier Blick auf den Rücken */ free?: boolean }
  | { k: 'dipBars' }
  | { k: 'step' }
  | { k: 'armPad' }
  | { k: 'backPad' }
  | { k: 'hipPad' }
  | { k: 'chestPad' }
  | { k: 'beltWeight' }
  | { k: 'lever' }
  | { k: 'barHip' }
  | { k: 'shoulderBench' }
  | { k: 'smith'; at?: 'back' | 'hands' | 'hip' }
  | { k: 'assistPad' }
  | { k: 'kickback' }
  | { k: 'rotary' }
  | { k: 'mat'; /** quer (Seitlage) */ across?: boolean }
  | { k: 'trapBar' }
  | { k: 'kettlebell' }
  | { k: 'rearBench' }
  | { k: 'treadmill' }
  | { k: 'bike' }
  | { k: 'crossTrainer' }
  | { k: 'rower' }
  | { k: 'stepper' }
  // Zusatzteile (gearMore.ts), Maße in Metern: x seitlich, y hoch, z vorne
  | { k: 'pulley'; at: [number, number, number]; to: 'R' | 'L' | 'both' | 'ankleR'; end?: 'grip' | 'bar' | 'rope' | 'cuff' }
  | { k: 'chestBench' }
  | { k: 'sideBench' }
  | { k: 'box'; h: number; z: [number, number]; x?: number; w?: number; soft?: boolean }
  | { k: 'flatBench'; h: number; z: [number, number]; x?: number }
  | { k: 'crossBench'; h: number; z: number }
  | { k: 'plateHeld' }
  | { k: 'landmine'; anchor: [number, number, number]; plateAt?: number }
  | { k: 'band' }
  | { k: 'wheel' }
  | { k: 'rackBar' }
  | { k: 'tBarMachine' }
  | { k: 'sled' }
  | { k: 'ghd' }
  | { k: 'reverseHyper' }
  | { k: 'legRoller' }
  | { k: 'standCurl' }
  | { k: 'slantBoard' }
  | { k: 'footRoll'; at: [number, number, number]; stand?: boolean }
  // gearStudio.ts
  | { k: 'lowerBackMachine' }
  | { k: 'pendulum' }
  | { k: 'gymBall' }
  | { k: 'wall'; /** Vorderseite (z) */ z: number; /** Zielkreis für Wall Balls */ target?: number }
  | { k: 'hipThrustMachine' }
  | { k: 'donkeyCalf' }
  | { k: 'miniBand' }
  | { k: 'jumpRope' }
  | { k: 'battleRopes' }
  | { k: 'skiErg' }
  | { k: 'airBike' }
  | { k: 'slamBall'; /** Flugbahn: k → Mittelpunkt; sonst in den Händen */ path: 'slam' | 'wall' };

export interface Movement {
  id: string;
  view?: 'side';
  title: string;
  start: Pose;
  end: Pose;
  /** Zwischenstellungen, gleichmäßig zwischen Start und Ende verteilt */
  keys?: Pose[];
  /** Endlosbewegung (Cardio): Start → Zwischenstellungen → Ende → Start statt hin und zurück */
  loop?: boolean;
  /** linke Seite (Arm und Bein) läuft um diesen Anteil versetzt (0,5 = gegengleich, z. B. Laufen) */
  phaseL?: number;
  /** linke Seite weicht ab (z. B. hinteres Bein beim Ausfallschritt): Felder überschreiben Start bzw. Ende */
  left?: { start: Partial<Pose>; end: Partial<Pose> };
  highlight: Highlight[];
  /** mitarbeitende Muskeln (gedämpft) */
  secondary?: Highlight[];
  gear: Gear[];
  /** kurze Anleitung */
  setup: string;
  steps: string[];
  mistake: string;
}

/** Seiten- oder Front-/Rückansicht */
export type AnyMovement = Movement | FrontMovement;
export const isFront = (m: AnyMovement): m is FrontMovement => m.view === 'front' || m.view === 'back';
