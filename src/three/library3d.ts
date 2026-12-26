/**
 * 3D-Fassung aller Übungs-Animationen.
 *
 * Grundlage sind die geprüften 2D-Posen (exerciseLibrary.ts). Die 2D-Figur ist nahezu maßstabsgetreu
 * (≈ 1 cm pro px: Oberschenkel 42 px ≈ 0,43 m, Rumpf 54 px ≈ 0,57 m), daher lassen sich Gelenk- und
 * Gerätepositionen direkt in die 3D-Welt übertragen: z = vorne, y = oben, Boden bei y = 0.
 * Was 2D nicht kennt – Griffbreite, Ellenbogen nach außen, Fußstellung, Griffart – kommt pro Übung dazu,
 * bei Übungen mit Front-/Rückansicht aus deren Posen.
 */
import { ALL_MOVEMENTS } from '../domain/exerciseLibrary';
import { isFront, joints, leftPoseAt, poseAt, type Highlight, type Movement, type Pose } from '../domain/movement';
import { frontJoints, lerpFront, type FrontMovement, type FrontPose } from '../domain/movementFront';
import { SAME_AS } from '../domain/technik';
import { ballTwist, bodyLine, chain, handOnThigh, handsFixed, hangingBar, kickback, pelvisStays, rearFoot, rowTo, shoulderPivot, sled } from './contacts3d';
import { ANKLE_Y, ballOffset, dist, L, pelvisPos, rad, SH_IN_CHEST, unit, THUMB_BACK } from './dims3d';
import { moreCfg, MOVES3D } from './moves3d';
import { studioCfg, STUDIO3D } from './studio3d';
import type { Arm3, Leg3, P3, V3 } from './rig';

// ---------------- Maßstab 2D → 3D ----------------
export const K = 0.0101; // m pro px
const GROUND = 189.2; // 2D-y des Bodens
const X0 = 96; // 2D-x, das auf z = 0 fällt (Standposition)
type P2 = [number, number];
/** 2D-Punkt → [y, z] in Metern */
export const yz = (p: P2): [number, number] => [(GROUND - p[1]) * K, (p[0] - X0) * K];

/** nötige Höhe des Sprunggelenks bei Fußneigung f (Grad, + = Zehen nach unten), damit Ferse und Zehen über dem Boden bleiben */
function footFloor(f: number, toes = false) {
  // aufgestellte Zehen: der Fuß steht auf dem Ballen
  if (toes && f > 0) return -ballOffset(f)[0] + 0.005;
  const c = Math.cos(rad(f));
  const sn = Math.sin(rad(f));
  // Ferse (hinten unten) und Zehenspitze (vorne unten) relativ zum Sprunggelenk, um die Querachse gedreht
  // am Modell gemessen: Zehenspitze 27 cm vor und 9 cm unter dem Sprunggelenk, Ferse 6 cm dahinter
  const heel = -ANKLE_Y * c + 0.06 * sn;
  const toe = -0.09 * c - 0.27 * sn;
  return Math.max(ANKLE_Y, -Math.min(heel, toe) + 0.005);
}
const ARM_RATIO = L.arm / (57 * K);
const LEG_RATIO = (L.thigh + L.shin) / (82 * K);
/** Anteil von v senkrecht zur Richtung d (beides [y, z]) – Pol nur quer zur Gliedmaße */
const perp = (v: [number, number], d: [number, number]): [number, number] => {
  const l2 = d[0] * d[0] + d[1] * d[1];
  if (l2 < 1e-9) return v;
  const t = (v[0] * d[0] + v[1] * d[1]) / l2;
  return [v[0] - d[0] * t, v[1] - d[1] * t];
};
/** 2D-Richtung a → b als Einheitsvektor [y, z] (y nach oben) */
const dir2 = (a: P2, b: P2): [number, number] => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l = Math.hypot(dx, dy) || 1;
  return [-dy / l, dx / l];
};
const ang2 = (a: P2, b: P2) => (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI; // 0 = nach unten, 90 = nach vorne
const norm180 = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;
const mirrorX = (a: V3): V3 => [-a[0], a[1], a[2]];

/** Rumpf/Becken aus der 2D-Seitenansicht */
function torsoFrom(j: ReturnType<typeof joints>, share: number) {
  const lean = norm180(180 - ang2(j.pelvis, j.neck));
  return { pitch: lean * share, spine: lean * (1 - share) };
}
/**
 * Die 2D-Seitenansicht ist eine Projektion: der sagittale Anteil bleibt, der seitliche Versatz `lat` kommt dazu.
 * Nur wenn die Gliedmaße dann zu lang wäre (> maxLen), wird der sagittale Anteil gekürzt.
 */
function keepReach(rel: [number, number], maxLen: number, lat: number): [number, number] {
  const l = Math.hypot(rel[0], rel[1]);
  if (l < 1e-6 || l * l + lat * lat <= maxLen * maxLen) return rel;
  const target = Math.sqrt(Math.max(maxLen * maxLen - lat * lat, 0.0004));
  return [(rel[0] / l) * target, (rel[1] / l) * target];
}
/** Reichweite Schulter → Griff beim gestreckten Arm (Anteil der Armlänge) */
const STRAIGHT = 0.998;
const POLE: Record<string, V3> = { back: [0, 0, -1], down: [0, -1, 0], up: [0, 1, 0], front: [0, 0, 1] };

// ---------------- Konfiguration pro Übung ----------------
export type Grip = V3 | 'over' | 'under' | 'neutral' | 'hammer' | null;
export interface Cfg {
  /** Anteil des Beckens an der Rumpfneigung (Rest: Wirbelsäule) */
  share?: number;
  /** Hand: Abstand zur Körpermitte (m) */
  handX?: number;
  /** Ellenbogen nach außen (0 = gar nicht, 1 = ganz zur Seite) */
  elbowOut?: number;
  footX?: number;
  kneeOut?: number;
  grip?: Grip;
  fist?: number;
  /** Front-/Rückansicht, aus der Griffbreite und Ellenbogen übernommen werden */
  front?: string;
  /** Fuß: Neigung in Grad (Welt), 'world' = aus 2D, 'shin' = neutral zum Unterschenkel */
  foot?: number | 'world' | 'shin';
  /** Hände an einem Punkt im Brustkorb/Becken (z. B. Stange auf dem Rücken) */
  handsAt?: {
    space: 'chest' | 'pelvis';
    at: V3;
    /** Ellenbogenrichtung (x wird gespiegelt) */ pole?: V3;
    /** fester Ellenbogen im selben Raum (x gespiegelt) */ elbow?: V3;
    /** getrennte Handpositionen (nicht gespiegelt), z. B. verschränkte Arme */ cross?: { R: V3; L: V3 };
  };
  /** nur eine Seite arbeitet; die andere Hand ruht an `rest` (Schulter-relativ) */
  only?: { side: 'R'; rest: Arm3 };
  /** nur diese Körperseite arbeitet: nur sie einfärben */
  works?: 'R';
  /** Startblickwinkel */
  az?: number;
  /** Kamerahöhe in Grad (Standard 10) */
  el?: number;
  /** Schultern zusätzlich heben (+) bzw. tief halten (−), Grad am Schlüsselbein */
  shrug?: number;
  /** Schultern durchgehend auf gleicher Höhe (Grad am Schlüsselbein), z. B. Fliegende */
  clav?: number;
  /** für reine Front-/Rückansichten: Grundhaltung von der Seite */
  base?: Pose;
  /** Hände nach vorne (m) – Zahl oder 'reach' (aus Armlänge) */
  fwd?: number | 'reach';
  /** ganze Figur anheben (m), z. B. auf einer Stufe stehen oder frei hängen */
  raise?: number;
  /** Drehpunkt Fußballen (Wadenheben): Ballen bleibt liegen, Sprunggelenk und Körper heben sich */
  ballPivot?: boolean;
  /** Beine laufen voraus (Exponent < 1): erst Knie strecken, dann Hüfte – z. B. Kreuzheben */
  legLead?: number;
  /** Arme direkt vorgeben (rechte Seite, Schulter-relativ, x seitlich nach außen): Start → Ende, links gespiegelt */
  arms?: {
    start: { hand: V3; elbow: V3 };
    /** optionaler Zwischenpunkt bei k = 0,5 */ mid?: { hand: V3; elbow: V3 };
    end: { hand: V3; elbow: V3 };
    /** 'chest': Werte im Rumpfsystem (Liegen, Pressen) */ space?: 'chest';
    /** Ellenbogen fest vorgeben statt nur als Richtung (wenn die IK nahe an der Schulter keine Lösung findet) */ fixed?: boolean;
    /** Hand exakt auf der Bahn (Hände rutschen nicht auf der Stange), Ellenbogen nur als Richtung */ bar?: boolean;
  };
  /** Arme auf einem Bogen mit gleichbleibender Ellenbogenbeugung `bend` (Fliegende): Winkel zur Senkrechten von → bis, Rumpfsystem */
  arc?: { bend: number; from: number; to: number; up: number };
  /** feste Handposition seitlich (m ab Körpermitte) – bei starren Stangen (Latzug, Klimmzug) */
  fixedHandX?: number;
  /** Arme in der Schulterblattebene: Hände um diesen Winkel vor der Körperebene (Seitheben) */
  scap?: number;
  /** Ellenbogenrichtung für Front-Übungen überschreiben (x wird gespiegelt) */
  armPole?: V3;
  /** Armlänge bei Fliegenden (Anteil), < 1 = Ellenbogen gebeugt */
  reach?: number;
  /** Fliegende: wie weit vor der Schulter die Hand in der offenen Position ist (m) */
  open?: number;
  /** Dauer eines Zyklus (ms): Endlosbewegung bzw. hin und zurück (Standard 3400) */
  period?: number;
  /** Kamera auf den ganzen Ablauf ausrichten (Sprung, Aufstehen), nicht nur auf Anfang, Mitte und Ende */
  track?: boolean;
  /** zusätzlicher Platz über dem Kopf im Bild (m): Seil, fliegender Ball */
  headroom?: number;
  /** Handgelenk seitlich abknicken lassen, damit die Knöchel entlang der Stange liegen (Standard: an; false schaltet ab) */
  wristDev?: boolean;
  /** ruhender Oberarm: dreht beim Strecken nicht um die eigene Achse */
  calmArm?: boolean;
  /** Hängen: Hände bleiben an der Stange (Pose 0, um so viel m angehoben – Füße frei), der Körper bewegt sich */
  hang?: number;
  /** Arme bis auf wenige Grad gestreckt, wenn die Hand weit weg ist (Heben, Hängen) – sonst endet die Bewegung mit ~20° Beugung */
  straight?: boolean;
  /** Kopf zusätzlich nach vorne nehmen (Grad, Start → Ende): Kinn zur Brust, Blick nach vorne */
  chin?: [number, number];
  /** Fußspitzen nach außen (Grad); das Knie zeigt in dieselbe Richtung, wenn `kneeOut` fehlt */
  toeOut?: number;
  /** Zehen liegen flach auf, wenn die Ferse oben ist */
  toes?: boolean;
  /** Anteil der Wirbelsäulenbeugung im Brustkorb (Standard 0,5 – Rest in der Lende); Crunch: fast alles oben */
  curl?: number;
  /** Pose nach der Umrechnung an feste Kontaktpunkte anpassen (Boden, Bank, Stange) */
  adjust?: (p: P3, k: number) => P3;
  /** Griff dreht sich während der Bewegung (z. B. Arnold Press): Stützstellen von k = 0 bis 1, gleichmäßig verteilt */
  gripPath?: V3[];
  /** Kurzhantel-Curl: Handflächen unten zueinander, dreht zwischen diesen Phasen nach oben – so läuft die Hantel an Hüfte und Bank vorbei */
  supinate?: [number, number];
  /** Seitenansicht: Hand (Griff) um so viel nach vorne versetzen (m) – z. B. damit der Griff am Bauch endet, nicht der Unterarm im Rumpf */
  handFwd?: number;
}

// Richtung des Daumens (rechte Hand, Welt)
const GRIP_R: Record<string, V3> = { over: [1, 0, 0], under: [-1, 0, 0], neutral: [0, 0, 1] };
function gripFor(g: Grip | undefined, forearmAngle2d: number): V3 | null {
  if (g === undefined || g === null) return null;
  if (g === 'hammer') return [0, Math.sin(rad(forearmAngle2d)), Math.cos(rad(forearmAngle2d))];
  return typeof g === 'string' ? GRIP_R[g] : g;
}

function supinated([from, to]: [number, number], fore: number, k: number): V3 {
  const t = Math.min(1, Math.max(0, (k - from) / (to - from)));
  const a = (t * t * (3 - 2 * t) * Math.PI) / 2;
  const h = gripFor('hammer', fore)!;
  return [-Math.sin(a), h[1] * Math.cos(a), h[2] * Math.cos(a)];
}

/** Griffrichtung entlang mehrerer Stützstellen (normiert gemischt) */
function gripAlong(path: V3[], k: number): V3 {
  const t = Math.min(0.9999, Math.max(0, k)) * (path.length - 1);
  const i = Math.floor(t);
  const f = t - i;
  const a = path[i];
  const b = path[i + 1];
  return unit(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
}

export const SIT_STAND: Pose = { root: [96, 182], rootAt: 'ankle', torso: 180, upperArm: 0, forearm: 0, thigh: 180, shin: 180 };
export const SIT_BASE: Pose = { root: [78, 132], rootAt: 'pelvis', torso: 184, upperArm: 0, forearm: 0, thigh: 90, shin: 8 };

const CFG: Record<string, Cfg> = {
  // Brust
  press: {
    handX: 0.25,
    elbowOut: 0.55,
    grip: 'over',
    arms: { start: { elbow: [0.2, -0.17, -0.03], hand: [0.12, -0.15, 0.24] }, end: { elbow: [0.094, -0.07, 0.256], hand: [0.12, -0.157, 0.596] }, space: 'chest' },
    az: 40,
  },
  'incline-press': {
    handX: 0.25,
    elbowOut: 0.45,
    grip: 'over',
    arms: { start: { elbow: [0.2, -0.14, -0.03], hand: [0.12, -0.1, 0.24] }, end: { elbow: [0.095, 0.055, 0.258], hand: [0.12, 0.129, 0.602] }, space: 'chest' },
    az: 40,
  },
  'decline-press': {
    handX: 0.25,
    elbowOut: 0.45,
    grip: 'over',
    arms: { start: { elbow: [0.18, -0.2, -0.03], hand: [0.12, -0.2, 0.24] }, end: { elbow: [0.095, -0.151, 0.22], hand: [0.12, -0.349, 0.508] }, space: 'chest' },
    az: 40,
  },
  bench: {
    handX: 0.4,
    elbowOut: 0.6,
    grip: 'over',
    // Hand exakt auf der Bahn (rutscht nicht), Stange berührt unten fast die Brust; Ellenbogen unten ~60° abgespreizt unter der Stange
    arms: { start: { elbow: [0.24, -0.14, -0.24], hand: [0.165, -0.12, 0.14] }, end: { elbow: [0.118, -0.01, 0.255], hand: [0.165, 0, 0.62] }, space: 'chest' },
    az: 55,
    foot: 'world',
  },
  // Stange an der oberen Brust knapp unter dem Schlüsselbein (Ellenbogen per Suche ermittelt: Griff exakt, Oberarm ~53° zum Rumpf)
  'incline-bench': {
    handX: 0.38,
    elbowOut: 0.55,
    grip: 'over',
    arms: {
      start: { elbow: [0.031, -0.154, -0.205], hand: [0.19, -0.052, 0.142] },
      mid: { elbow: [0.24, -0.093, 0.019], hand: [0.19, 0.18, 0.28] },
      end: { elbow: [0.114, 0.17, 0.186], hand: [0.19, 0.412, 0.433] },
      space: 'chest',
    },
    az: 55,
    foot: 'world',
  },
  dips: { handX: 0.26, elbowOut: 0.15, grip: 'neutral', raise: 0.3, az: 35 },
  'seated-dip': { handX: 0.26, elbowOut: 0.25, grip: 'neutral', az: 40 },
  // Schultern / Trizeps
  // Ellenbogen ~40° vor der Körperebene (Schulterblattebene), etwa auf Schulterhöhe; Unterarme senkrecht,
  // Hanteln knapp außerhalb der Schultern; nach innen-oben drücken bis fast gestreckt über den Schultern
  'shoulder-press-side': {
    grip: 'over',
    az: 30,
    arms: {
      start: { elbow: [0.196, -0.04, 0.164], hand: [0.196, 0.3, 0.164] },
      end: { elbow: [0.05, 0.255, 0.03], hand: [0.07, 0.56, 0.05] },
    },
  },
  pushdown: { handX: 0.17, elbowOut: 0.1, grip: 'over', az: 100 },
  // Unterarme laufen in der Ebene des Oberarms (Hände schulterbreit, Ellenbogen nach vorne) – sonst dreht der Oberarm beim Strecken
  'overhead-triceps': { calmArm: true, handX: 0.19, elbowOut: 0, armPole: [0.1, 0.2, 1], grip: null, fist: 60, az: 60 },
  // Rücken
  // feste Griffbreite (~2× Schulterbreite): die Stange ist starr
  pulldown: { front: 'pulldown-back', grip: 'over', fixedHandX: 0.37, armPole: [0.6, -1, -0.1], az: 145, wristDev: false },
  // Neutralgriffe etwa schulterbreit, Zug zur unteren Brust, Ellenbogen ~30–45° vom Rumpf nach hinten
  'row-machine': {
    grip: [0, 1, 0],
    az: 60,
    arms: { start: { hand: [0.0, -0.12, 0.6], elbow: [0.35, -1, 0.1] }, end: { hand: [0.0, -0.2, 0.2], elbow: [0.4, -0.55, -1] }, space: 'chest' },
  },
  // Ellenbogen laufen leicht seitlich am Körper vorbei nach hinten
  'row-cable': { handX: 0.08, elbowOut: 0.4, grip: [0, 1, 0], foot: -70, az: 60, handFwd: 0.035 },
  't-bar-row': { grip: 'neutral', share: 0.85, footX: 0.16, toeOut: 12, az: 60, adjust: rowTo({ x: [0.08, 0.08], end: [-0.29, 0.22], pole: [0.5, 0.6, -1] }) },
  // Griffe vorne-oben, Ellenbogen nach hinten-unten zur Seite des Körpers ziehen
  'high-row': {
    grip: 'over',
    az: 50,
    arms: { start: { hand: [0.03, 0.4, 0.46], elbow: [0.4, 0.2, 0.6] }, end: { hand: [0.03, -0.17, 0.2], elbow: [0.5, -0.6, -0.8] }, space: 'chest' },
  },
  'db-row': {
    handX: 0.19,
    elbowOut: 0,
    grip: 'neutral',
    share: 0.9,
    az: 250,
    footX: 0.17,
    only: { side: 'R', rest: { hand: [0.22, -0.42, 0.18], pole: [0, 0, -1], grip: null } },
    adjust: rowTo({ x: [0.2, 0.22], end: [-0.32, 0.03], pole: [0.2, 0.5, -1], sides: ['R'] }),
  },
  pullup: { front: 'pullup-back', grip: 'over', fixedHandX: 0.36, raise: 0.28, az: 150, hang: 0.12 },
  pullover: { handX: 0.2, elbowOut: 0.2, grip: 'over', az: 60, wristDev: false },
  // Face Pull: Seil auf Stirnhöhe; Ellenbogen gehen auf Schulterhöhe weit nach außen-hinten,
  // am Ende drehen die Unterarme nach oben (Hände neben den Ohren, „Doppelbizeps“). Schulter-relativ, x nach außen
  'face-pull': {
    calmArm: true,
    grip: [0, 1, 0],
    fist: 75,
    az: 150,
    arms: {
      start: { elbow: [-0.04, 0.05, 0.29], hand: [-0.11, 0.08, 0.6] },
      mid: { elbow: [0.17, 0.06, 0.22], hand: [-0.05, 0.12, 0.46] },
      end: { elbow: [0.27, 0.03, -0.07], hand: [-0.03, 0.17, 0.15] },
      fixed: true,
    },
  },
  // Arme vor der Brust verschränkt (Hand an der Gegenschulter), Unterarme leicht versetzt übereinander
  'back-extension': {
    handsAt: { space: 'chest', at: [0, 0, 0], pole: [0.5, -1, 0.3], cross: { R: [0.1, 0.3, 0.215], L: [-0.12, 0.23, 0.27] } },
    grip: null,
    fist: 25,
    share: 0.85,
    foot: 'world',
    raise: 0.42,
    az: 70,
  },
  // Bizeps
  curl: { handX: 0.21, elbowOut: 0, grip: 'under', az: 35, wristDev: false },
  'cable-curl': { handX: 0.2, elbowOut: 0, grip: 'under', az: 78 },
  preacher: { calmArm: true, handX: 0.18, elbowOut: 0, grip: 'under', az: 50 },
  'hammer-curl': { handX: 0.21, elbowOut: 0, grip: 'hammer', calmArm: true, az: 35 },
  // Beine
  squat: {
    front: 'squat-front',
    handsAt: { space: 'chest', at: [0.38, 0.325, -0.068], pole: [0.8, -1, -0.7] },
    grip: 'over',
    wristDev: true,
    share: 0.8,
    footX: 0.2,
    toeOut: 20,
    az: 35,
  },
  'leg-press': { handX: 0.27, elbowOut: 0.2, grip: 'neutral', footX: 0.15, toeOut: 10, foot: -128, az: 70 },
  'hack-squat': { handX: 0.24, elbowOut: 0.2, grip: 'over', footX: 0.17, toeOut: 12, foot: -12, raise: 0.03, az: 55, adjust: sled([0.83, -0.32], 38, 0.4) },
  'belt-squat': { grip: 'over', footX: 0.21, toeOut: 18, az: 40, adjust: handsFixed([0.2, 0.98, 0.38], [0.4, -1, -0.4]) },
  'leg-extension': { handX: 0.26, grip: 'neutral', footX: 0.12, az: 60 },
  'leg-curl-seated': { handX: 0.26, grip: 'neutral', footX: 0.12, raise: 0.07, az: 60 },
  'leg-curl-lying': { handX: 0.2, elbowOut: 0.4, grip: 'neutral', footX: 0.1, az: 60 },
  rdl: { grip: 'over', share: 0.88, footX: 0.13, az: 70, adjust: hangingBar({ x: 0.24, z: 0.133, legs: true, gap: 0.04 }) },
  // Stange über dem Mittelfuß, senkrecht nach oben, dicht am Bein; Arme gestreckt
  deadlift: { grip: 'over', share: 0.88, footX: 0.13, toeOut: 10, kneeOut: 0.08, legLead: 0.55, az: 60, adjust: hangingBar({ x: 0.275, z: 0.142, legs: true, gap: 0.026 }) },
  'hip-thrust': {
    handsAt: { space: 'pelvis', at: [0.27, 0.072, 0.14] },
    grip: 'over',
    share: 1,
    footX: 0.17,
    toeOut: 12,
    chin: [0, 32],
    az: 60,
    adjust: shoulderPivot([0.52, -0.43], [-52, -90]),
  },
  'calf-raise': { handX: 0.24, elbowOut: 0.1, grip: 'neutral', fist: 35, footX: 0.12, foot: 'world', raise: 0.12, toes: true, toeOut: 5, ballPivot: true, az: 60 },
  'seated-calf': { handX: 0.22, grip: 'over', footX: 0.12, foot: 'world', toes: true, toeOut: 4, az: 60 },
  // Rumpf
  crunch: { handX: 0.12, elbowOut: 0.4, grip: 'neutral', share: 0.15, az: 60 },
  'leg-raise': { handX: 0.3, grip: 'over', raise: 0.42, az: 60 },
  // nur Front-/Rückansicht
  // Schulterblattebene: Arme ~25° vor der Körperebene
  'lateral-raise': { base: SIT_STAND, grip: 'neutral', fwd: 0.06, scap: 25, az: 45, el: 24 },
  // Ellenbogen leicht gebeugt und leicht nach unten, Schultern tief, Rücken am Polster; Kamera etwas von oben (Bogen sichtbar)
  fly: { base: { ...SIT_BASE, torso: 186 }, grip: [0, 1, 0], fwd: 'reach', reach: 0.96, clav: 3, az: 30, el: 22 },
  // Ellenbogen zeigen durchgehend nach außen, leicht nach unten/hinten (wie beim Butterfly)
  'cable-fly': { base: { ...SIT_STAND, torso: 172 }, grip: [0, 1, 0], fwd: 'reach', reach: 0.95, clav: 4, az: 30 },
  'reverse-fly': { base: { ...SIT_BASE, torso: 180 }, grip: [0, 1, 0], fwd: 'reach', reach: 0.95, clav: 3, az: 150 },
  shrug: { base: SIT_STAND, grip: 'neutral', fwd: 0.03, az: 160 },
  abductor: { base: SIT_BASE, grip: 'neutral', az: 20 },
  adductor: { base: SIT_BASE, grip: 'neutral', az: 20 },
};

// ---------------- Umrechnung ----------------
function frontArm(fp: FrontPose, seated: boolean) {
  const fj = frontJoints(fp, seated);
  const lat = (fj.hand[0] - fj.shoulder[0]) * K * ARM_RATIO; // nach außen +
  const up = (fj.shoulder[1] - fj.hand[1]) * K * ARM_RATIO;
  const eLat = (fj.elbow[0] - (fj.shoulder[0] + fj.hand[0]) / 2) * K;
  const eUp = ((fj.shoulder[1] + fj.hand[1]) / 2 - fj.elbow[1]) * K;
  return { lat, up, eLat, eUp, shrug: (fp.shrug ?? 0) * 5, spread: (fp.knee ?? 0) * K };
}

export function sideToP3(p: Pose, cfg: Cfg, fp?: FrontPose, fSeated = false, k = 0, pL?: Pose): P3 {
  const j = joints(p);
  // linke Seite: Gelenke ihrer eigenen Stellung, an das gemeinsame Becken verschoben
  const jL = pL
    ? (() => {
        const q = joints(pL);
        const dx = j.pelvis[0] - q.pelvis[0];
        const dy = j.pelvis[1] - q.pelvis[1];
        const sh = (v: [number, number]): [number, number] => [v[0] + dx, v[1] + dy];
        return Object.fromEntries(Object.entries(q).map(([key, v]) => [key, sh(v as [number, number])])) as unknown as typeof q;
      })()
    : undefined;
  const lean0 = norm180(180 - ang2(j.pelvis, j.neck));
  // Liegen (Bank, Beinbeuger): der ganze Körper kippt, nicht die Wirbelsäule
  const t = torsoFrom(j, cfg.share ?? (Math.abs(lean0) > 45 ? 1 : p.rootAt === 'ankle' ? 0.8 : 0.6));
  // Hüftgelenk-Mitte
  let hip: [number, number];
  if (p.rootAt === 'ankle') {
    const a = yz(j.ankle);
    const sh = [j.knee[0] - j.ankle[0], j.knee[1] - j.ankle[1]];
    const th = [j.pelvis[0] - j.knee[0], j.pelvis[1] - j.knee[1]];
    const ls = Math.hypot(sh[0], sh[1]);
    const lt = Math.hypot(th[0], th[1]);
    hip = [a[0] - (sh[1] / ls) * L.shin - (th[1] / lt) * L.thigh, a[1] + (sh[0] / ls) * L.shin + (th[0] / lt) * L.thigh];
    // breiter Stand: die Beine stehen schräg, das Becken liegt tiefer (sonst schweben die Füße)
    const fx = (cfg.footX ?? 0.12) + (fp ? (fp.knee ?? 0) * K * 0.5 : 0);
    const r = keepReach([hip[0] - a[0], hip[1] - a[1]], (L.thigh + L.shin) * 0.998, fx - L.hipX);
    hip = [a[0] + r[0], a[1] + r[1]];
  } else hip = yz(j.pelvis);
  // Standard-Sitz der 2D-Figur: 6 cm tiefer, damit die Füße mit den 3D-Beinlängen flach am Boden stehen
  const stdSeat = p.rootAt === 'pelvis' && p.root[0] === 78 && p.root[1] === 132;
  const lift = (cfg.raise ?? 0) - (stdSeat ? 0.06 : 0);
  hip = [hip[0] + lift, hip[1]];
  const fa = fp ? frontArm(fp, fSeated) : null;
  const side = (s: 'R' | 'L'): { arm: Arm3; leg: Leg3 } => {
    const sx = s === 'R' ? -1 : 1;
    // linke Seite mit eigener Stellung (gegengleiche Beine/Arme, Ausfallschritt)
    const own = s === 'L' && !!jL;
    const P = own ? pL! : p;
    const J = own ? jL! : j;
    // Arm
    const sh2 = yz(J.shoulder);
    let h2 = yz(J.hand);
    let e2 = yz(J.elbow);
    let rel: [number, number];
    if (P.hand) {
      // Griffbahn aus 2D: Handpunkt übernehmen (auf die 3D-Armlänge skaliert), Ellenbogen per IK
      rel = [(h2[0] - sh2[0]) * ARM_RATIO, (h2[1] - sh2[1]) * ARM_RATIO];
    } else {
      // Winkel aus 2D: Ober- und Unterarmrichtung übernehmen, mit echten 3D-Längen (Ellenbogen bleibt, wo 2D ihn hat)
      const ua = dir2(J.shoulder, J.elbow);
      const fo = dir2(J.elbow, J.hand);
      e2 = [sh2[0] + ua[0] * L.upperArm, sh2[1] + ua[1] * L.upperArm];
      h2 = [e2[0] + fo[0] * L.foreGrip, e2[1] + fo[1] * L.foreGrip];
      rel = [h2[0] - sh2[0], h2[1] - sh2[1]];
    }
    const handX = cfg.fixedHandX ?? (fa ? L.shoulderX + fa.lat : (cfg.handX ?? 0.22));
    if (cfg.straight) rel = [rel[0] * 1.03, rel[1] * 1.03];
    rel = keepReach(rel, L.arm * (cfg.straight ? STRAIGHT : 0.985), handX - L.shoulderX);
    const mid = [(sh2[0] + h2[0]) / 2, (sh2[1] + h2[1]) / 2];
    // Beugerichtung aus 2D plus kleiner Grundrichtung: bei fast gestrecktem Arm kann der 2D-Anteil sein Vorzeichen
    // wechseln – die Grundrichtung verhindert, dass der Arm dann schlagartig umklappt
    const pp = perp([e2[0] - mid[0], e2[1] - mid[1]], [h2[0] - sh2[0], h2[1] - sh2[1]]);
    // ohne Vorgabe: hängender Oberarm → Ellenbogen zeigt nach hinten, sonst nach unten
    const uad = dir2(J.shoulder, J.elbow);
    const pd = POLE[P.elbow ?? (!P.hand && Math.abs(uad[0]) > 0.7 ? 'back' : 'down')];
    let pole: V3 = [0, pp[0] + pd[1] * 0.03, pp[1] + pd[2] * 0.03];
    if (Math.hypot(pole[1], pole[2]) < 1e-4) pole = pd;
    pole = unit(pole[0], pole[1], pole[2]);
    const out = fa ? Math.max(0, fa.eLat) * 6 : (cfg.elbowOut ?? 0.15);
    pole = cfg.armPole ? unit(sx * cfg.armPole[0], cfg.armPole[1], cfg.armPole[2]) : unit(sx * out, pole[1], pole[2]);
    const fore = ang2(J.elbow, J.hand);
    let g = cfg.gripPath ? gripAlong(cfg.gripPath, k) : cfg.supinate ? supinated(cfg.supinate, fore, k) : gripFor(cfg.grip, fore);
    if (g && s === 'L') g = mirrorX(g);
    let arm: Arm3 = cfg.handsAt
      ? {
          hand: cfg.handsAt.cross ? cfg.handsAt.cross[s] : [sx * Math.abs(cfg.handsAt.at[0]), cfg.handsAt.at[1], cfg.handsAt.at[2]],
          space: cfg.handsAt.space,
          pole: cfg.handsAt.pole ? unit(sx * Math.abs(cfg.handsAt.pole[0]), cfg.handsAt.pole[1], cfg.handsAt.pole[2]) : unit(sx * 0.3, -1, -0.4),
          poleInSpace: !!cfg.handsAt.cross,
          grip: g,
          elbow: cfg.handsAt.elbow ? [sx * Math.abs(cfg.handsAt.elbow[0]), cfg.handsAt.elbow[1], cfg.handsAt.elbow[2]] : undefined,
        }
      : {
          hand: [sx * handX, rel[0], rel[1] + (cfg.handFwd ?? 0)],
          pole,
          grip: g,
          // winkelbasiert: Ellenbogen fest an der 2D-Position (Oberarm bleibt z. B. beim Trizeps neben dem Kopf)
          elbow: P.hand ? undefined : [sx * (L.shoulderX + (handX - L.shoulderX) * 0.4 + out * 0.08), e2[0] - sh2[0], e2[1] - sh2[1]],
        };
    if (cfg.arms) {
      const mix2 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      const mixA = (a: V3, b: V3): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
      const A = cfg.arms;
      const seg = (f: 'hand' | 'elbow') => (!A.mid ? mixA(A.start[f], A.end[f]) : k < 0.5 ? mix2(A.start[f], A.mid[f], k * 2) : mix2(A.mid[f], A.end[f], k * 2 - 1));
      const h = seg('hand');
      const e = seg('elbow');
      const o = cfg.arms.space === 'chest' ? SH_IN_CHEST : [0, 0];
      arm =
        cfg.arms.space === 'chest' && !cfg.arms.fixed
          ? // Rumpfsystem: Hand exakt per IK, Ellenbogen-Vorgabe nur als Richtung (Ebene der Beugung)
            { hand: [sx * (L.shoulderX + h[0]), h[1] + o[0], h[2] + o[1]], space: 'chest', pole: unit(sx * e[0], e[1], e[2]), poleInSpace: true, grip: g }
          : {
              hand: [sx * (L.shoulderX + h[0]), h[1] + o[0], h[2] + o[1]],
              elbow: [sx * (L.shoulderX + e[0]), e[1] + o[0], e[2] + o[1]],
              space: cfg.arms.space,
              pole: unit(sx, 0, 0.4),
              grip: g,
            };
      if (A.bar) arm = { hand: arm.hand, pole: unit(sx * (e[0] - h[0] * 0.3), e[1], e[2]), grip: g };
    }
    if (cfg.arc) {
      const A = cfg.arc;
      const f = rad(A.from + (A.to - A.from) * k);
      const reach = Math.sqrt(L.upperArm ** 2 + L.foreGrip ** 2 + 2 * L.upperArm * L.foreGrip * Math.cos(rad(A.bend)));
      arm = {
        hand: [sx * (L.shoulderX + Math.sin(f) * reach), SH_IN_CHEST[0] + A.up, SH_IN_CHEST[1] + Math.cos(f) * reach],
        space: 'chest',
        pole: unit(sx * Math.cos(f), -0.2, -Math.sin(f)),
        poleInSpace: true,
        grip: g,
      };
    }
    if (cfg.only && s !== cfg.only.side) {
      const r = cfg.only.rest;
      arm = { hand: [sx * r.hand[0], r.hand[1], r.hand[2]], pole: r.pole, grip: r.grip ?? [0, 0, 1] };
    }
    // Bein
    const footX = (cfg.footX ?? 0.12) + (fa ? fa.spread * 0.5 : 0);
    // Fußneigung (Welt) vorab: Sprunggelenk so hoch, dass weder Ferse noch Zehen unter dem Boden liegen
    const footMode0 = cfg.foot ?? (P.rootAt === 'ankle' || P.footAngle !== undefined ? 'world' : 'shin');
    const foot0 = typeof footMode0 === 'number' ? footMode0 : footMode0 === 'world' ? 90 - (P.footAngle ?? 90) : 0;
    const ankleMin = footFloor(foot0, cfg.toes);
    let ankle: V3;
    if (own && (P.rootAt === 'ankle' || !P.foot)) {
      // eigene Beinstellung: vom Hüftgelenk aus mit 3D-Längen, Fuß nicht unter den Boden
      const th = dir2(J.pelvis, J.knee);
      const sh = dir2(J.knee, J.ankle);
      let r: [number, number] = [th[0] * L.thigh + sh[0] * L.shin, th[1] * L.thigh + sh[1] * L.shin];
      r = keepReach(r, (L.thigh + L.shin) * 0.995, footX - L.hipX);
      ankle = [sx * footX, Math.max(ankleMin, hip[0] + r[0]), hip[1] + r[1]];
    } else if (P.rootAt === 'ankle') {
      const a = yz(J.ankle);
      ankle = [sx * footX, a[0] + lift, a[1]];
    } else {
      const a = yz(J.ankle);
      let r: [number, number] = [(a[0] + lift - hip[0]) * LEG_RATIO, (a[1] - hip[1]) * LEG_RATIO];
      if (!P.foot) {
        // Winkel aus 2D mit echten 3D-Längen (Knie bleibt, wo 2D es hat)
        const th = dir2(J.pelvis, J.knee);
        const sh = dir2(J.knee, J.ankle);
        r = [th[0] * L.thigh + sh[0] * L.shin, th[1] * L.thigh + sh[1] * L.shin];
      }
      r = keepReach(r, (L.thigh + L.shin) * 0.995, footX - L.hipX);
      ankle = [sx * footX, Math.max(ankleMin, hip[0] + r[0]), hip[1] + r[1]];
    }
    const k2 = yz(J.knee);
    const a2 = yz(J.ankle);
    const p2 = yz(J.pelvis);
    // Knie zeigt zur Vorderseite des Oberschenkels (im Stehen nach vorne, in Bauchlage zum Boden); die 2D-Beugung
    // kommt dazu. So kippt das Knie bei fast gestrecktem Bein nicht plötzlich auf die andere Seite.
    const kp = perp([k2[0] - (a2[0] + p2[0]) / 2, k2[1] - (a2[1] + p2[1]) / 2], [a2[0] - p2[0], a2[1] - p2[1]]);
    const thd = dir2(J.pelvis, J.knee);
    const kd: V3 = P.knee ? POLE[P.knee] : [0, thd[1], -thd[0]];
    // überstrecktes Knie (2D-Beugung gegen die Kniescheibe) gibt es nicht – dann als gestreckt behandeln
    const kpOk = kp[0] * kd[1] + kp[1] * kd[2] >= 0 ? kp : [0, 0];
    let kpole: V3 = [0, kpOk[0] + kd[1] * 0.03, kpOk[1] + kd[2] * 0.03];
    if (Math.hypot(kpole[1], kpole[2]) < 1e-4) kpole = kd;
    kpole = unit(kpole[0], kpole[1], kpole[2]);
    const kOut = (cfg.kneeOut ?? (cfg.toeOut !== undefined ? Math.tan(rad(cfg.toeOut)) : 0.1)) + (fa ? fa.spread * 5 : 0);
    kpole = unit(sx * kOut, kpole[1], kpole[2]);
    const footMode = cfg.foot ?? (P.rootAt === 'ankle' || P.footAngle !== undefined ? 'world' : 'shin');
    const foot = typeof footMode === 'number' ? footMode : footMode === 'world' ? 90 - (P.footAngle ?? 90) : null;
    return { arm, leg: { ankle, pole: kpole, foot, yaw: foot === null ? 0 : (cfg.toeOut ?? 8), toe: cfg.toes && foot ? Math.min(65, Math.max(0, foot)) : 0 } };
  };
  return {
    pelvis: pelvisPos(hip, t.pitch),
    pitch: t.pitch,
    spine: t.spine,
    twist: p.twist ?? 0,
    curl: cfg.curl,
    chin: cfg.chin && cfg.chin[0] + (cfg.chin[1] - cfg.chin[0]) * k,
    shrug: fa ? fa.shrug : 0,
    fist: cfg.fist ?? 80,
    R: side('R'),
    L: side('L'),
  };
}

/** reine Front-/Rückansicht: Arme aus der Frontpose, Körper aus der Grundhaltung */
function frontToP3(fm: FrontMovement, fp: FrontPose, cfg: Cfg, k = 0): P3 {
  const base = sideToP3(cfg.base ?? (fm.seated ? SIT_BASE : SIT_STAND), { ...cfg, grip: null }, undefined);
  const fa = frontArm(fp, fm.seated);
  // Fliegende: Hand auf einem Bogen um die Schulter – gleicher Abstand (Ellenbogenbeugung bleibt fest) und gleichmäßiger Winkel.
  // Geradlinig von außen nach innen schwenkte der Arm aus der offenen Position ruckartig los.
  const sweep = (): { hand: V3; pole: V3 } => {
    const r = L.arm * (cfg.reach ?? 0.9);
    const at = (p: FrontPose): V3 => {
      const a = frontArm(p, fm.seated);
      return unit(a.lat, a.up, Math.sqrt(Math.max((cfg.open ?? 0.09) ** 2, r * r - a.lat * a.lat - a.up * a.up)));
    };
    const [a, b] = [at(fm.start), at(fm.end)];
    const w = Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
    const [u, v] = [Math.sin((1 - k) * w) / Math.sin(w), Math.sin(k * w) / Math.sin(w)];
    const d = [0, 1, 2].map((i) => a[i] * u + b[i] * v) as V3;
    // Ellenbogen zeigt nach hinten-außen und etwas nach unten, immer quer zum Arm
    return { hand: [d[0] * r, d[1] * r, d[2] * r], pole: unit(d[2], -0.35, -d[0]) };
  };
  const arm = (s: 'R' | 'L'): Arm3 => {
    const sx = s === 'R' ? -1 : 1;
    const handX = L.shoulderX + fa.lat;
    let fwd = typeof cfg.fwd === 'number' ? cfg.fwd : 0;
    if (cfg.scap) fwd = Math.max(fwd, Math.max(0, fa.lat) * Math.tan(rad(cfg.scap)));
    let g = gripFor(cfg.grip, 0);
    if (g && s === 'L') g = mirrorX(g);
    if (cfg.fwd === 'reach') {
      const { hand, pole } = sweep();
      return { hand: [sx * (L.shoulderX + hand[0]), hand[1], hand[2]], pole: [sx * pole[0], pole[1], pole[2]], grip: g };
    }
    // Arme direkt vorgegeben (Schulter-relativ, x nach außen), fester Ellenbogen
    if (cfg.arms) {
      const A = cfg.arms;
      const mixA = (a: V3, b: V3): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
      const h = mixA(A.start.hand, A.end.hand);
      const e = mixA(A.start.elbow, A.end.elbow);
      return { hand: [sx * (L.shoulderX + h[0]), h[1], h[2]], elbow: [sx * (L.shoulderX + e[0]), e[1], e[2]], pole: unit(sx, -0.3, 0), grip: g };
    }
    // einseitig (z. B. Kabel-Seitheben): die andere Hand ruht
    if (cfg.only && s !== cfg.only.side) {
      const r = cfg.only.rest;
      return {
        hand: [sx * Math.abs(r.hand[0]), r.hand[1], r.hand[2]],
        pole: unit(sx * Math.abs(r.pole[0]), r.pole[1], r.pole[2]),
        grip: r.grip ?? [0, 0, 1],
        elbow: r.elbow ? [sx * Math.abs(r.elbow[0]), r.elbow[1], r.elbow[2]] : undefined,
        space: r.space,
      };
    }
    if (cfg.armPole) return { hand: [sx * handX, fa.up, fwd], pole: unit(sx * Math.abs(cfg.armPole[0]), cfg.armPole[1], cfg.armPole[2]), grip: g };
    // Ellenbogen: in der Frontansicht seitlich/oben – nach hinten-außen, bei gestrecktem Arm nach unten
    const pole = unit(sx * Math.max(0.2, fa.eLat * 8), fa.eUp * 8 - 0.3, -0.6);
    return { hand: [sx * handX, fa.up, fwd], pole, grip: g };
  };
  // Beine: Knie nach außen (Abduktoren/Adduktoren)
  const legs = (s: 'R' | 'L') => {
    const sx = s === 'R' ? -1 : 1;
    const leg = base[s].leg;
    if (!fa.spread) return leg;
    // Knie um die Achse Hüfte–Fuß nach außen kippen: Winkel aus dem seitlichen Knieversatz der Frontansicht
    const theta = Math.atan2(fa.spread, L.thigh) * 1.2;
    const c = Math.cos(theta);
    return { ...leg, ankle: [sx * (L.hipX + fa.spread * 0.45), leg.ankle[1], leg.ankle[2]] as V3, pole: unit(sx * Math.sin(theta), leg.pole[1] * c, leg.pole[2] * c) };
  };
  return { ...base, shrug: fa.shrug + (cfg.shrug ?? 0), clav: cfg.clav, fist: cfg.fist ?? 80, R: { arm: arm('R'), leg: legs('R') }, L: { arm: arm('L'), leg: legs('L') } };
}

/**
 * Seitheben als echter Kreisbogen: Abduktion θ (0 = Arm hängt, 90 = waagerecht) in der Schulterblattebene
 * (φ vor der Körperebene). 'straight': Arm fast gestreckt, Ellenbogen minimal gebeugt und führt;
 * 'bent': Ellenbogen 90°, Unterarm zeigt nach vorne (Maschine mit Polstern an den Oberarmen).
 */
export function raiseArm(sx: number, theta: number, o: { phi: number; mode: 'straight' | 'bent'; fwd0?: number; bend?: number; grip: V3 | null }): Arm3 {
  const t = rad(theta);
  const ph = rad(o.phi);
  // Richtung des Oberarms (x nach außen, y hoch, z vorne); bei θ < 0 (Hand vor dem Körper) bleibt der Arm vorne
  // Start vor dem Körper (fwd0): |sin| ohne Knick bei θ = 0, sonst kippt dort die Beugerichtung und der Oberarm dreht ein
  const fwdOf = (tt: number) => (o.fwd0 === undefined ? Math.abs(Math.sin(tt)) : Math.hypot(Math.sin(tt), 0.12) - 0.12);
  const dir = (tt: number): V3 => [Math.sin(tt) * Math.cos(ph), -Math.cos(tt), fwdOf(tt) * Math.sin(ph) + (o.fwd0 ?? 0)];
  const ua = L.upperArm;
  const fore = L.arm - ua;
  const d = dir(t);
  const n = Math.hypot(...d);
  const u: V3 = [d[0] / n, d[1] / n, d[2] / n];
  if (o.mode === 'bent') {
    const e: V3 = [u[0] * ua, u[1] * ua, u[2] * ua];
    return { hand: [sx * (L.shoulderX + e[0]), e[1] + 0.02, e[2] + fore * 0.98], elbow: [sx * (L.shoulderX + e[0]), e[1], e[2]], pole: unit(sx, -0.3, 0), grip: o.grip };
  }
  // fast gestreckt: Ellenbogen zeigt nach hinten (oben leicht nach oben) – zeigte er zur Seite, verdrehte sich der ganze Oberarm um 90°
  const h = rad(o.bend ?? 12) / 2;
  const reach = L.arm * Math.cos(h);
  const pole = unit(sx * 0.35, 0.45 * Math.max(0, Math.sin(t)), -1);
  const w: V3 = [sx * u[0], u[1], u[2]];
  const along = pole[0] * w[0] + pole[1] * w[1] + pole[2] * w[2];
  const q = unit(pole[0] - along * w[0], pole[1] - along * w[1], pole[2] - along * w[2]);
  const at = (i: number) => ua * (Math.cos(h) * w[i] + Math.sin(h) * q[i]);
  return {
    hand: [sx * L.shoulderX + w[0] * reach, w[1] * reach, w[2] * reach],
    elbow: [sx * L.shoulderX + at(0), at(1), at(2)],
    pole,
    grip: o.grip,
  };
}
/** Seitheben-Varianten: Frames aus Winkeln statt aus 2D-Punkten (gleichmäßiger Bogen) */
const RAISES: Record<string, (k: number) => P3> = {
  'lateral-raise': (k) => {
    const base = sideToP3(SIT_STAND, { grip: null, handX: 0.24 });
    const th = 15 + 73 * k;
    const g: V3 = [0, 0.3, 1];
    return {
      ...base,
      shrug: 0,
      fist: 80,
      R: { ...base.R, arm: raiseArm(-1, th, { phi: 25, mode: 'straight', grip: g }) },
      L: { ...base.L, arm: raiseArm(1, th, { phi: 25, mode: 'straight', grip: mirrorX(g) }) },
    };
  },
  'lateral-raise-machine': (k) => {
    const base = sideToP3(SIT_BASE, { grip: null });
    const th = 6 + 80 * k;
    const g: V3 = [0, 0, 1];
    return {
      ...base,
      shrug: 0,
      fist: 80,
      R: { ...base.R, arm: raiseArm(-1, th, { phi: 10, mode: 'bent', grip: g }) },
      L: { ...base.L, arm: raiseArm(1, th, { phi: 10, mode: 'bent', grip: mirrorX(g) }) },
    };
  },
  'cable-lateral-raise': (k) => {
    const base = sideToP3(SIT_STAND, { grip: null, handX: 0.24 });
    // Start: Hand vor der Hüfte (Kabel kommt von der Gegenseite), Ende: knapp über waagerecht
    const th = -12 + 100 * k;
    const R = raiseArm(-1, th, { phi: 25, mode: 'straight', fwd0: 0.36, bend: 10, grip: [0, 0.3, 1] });
    const rest: Arm3 = { hand: [0.24, -0.5, 0.06], pole: unit(0.4, 0, -1), grip: null };
    return { ...base, shrug: 0, fist: 80, R: { ...base.R, arm: R }, L: { ...base.L, arm: rest } };
  },
};

/** Außenrotation: Ellenbogen am Körper, Unterarm schwenkt waagerecht nach außen (einseitig, rechts) */
export function extRotation(k: number): P3 {
  const base = sideToP3(SIT_STAND, { grip: null, handX: 0.27 });
  // Start: Hand vor dem Bauch (nicht dahinter), Ellenbogen am Körper leicht vorne
  const phi = rad(-40 + 110 * k); // 0 = nach vorne, + = nach außen
  const fore = L.arm - dist('shoulderR', 'elbowR');
  const ua = dist('shoulderR', 'elbowR');
  const ex = L.shoulderX - 0.01;
  const ez = 0.08;
  const R: Arm3 = {
    hand: [-(ex + Math.sin(phi) * fore), -ua + 0.1, ez + Math.cos(phi) * fore],
    elbow: [-ex, -ua + 0.03, ez],
    pole: [0, -1, 0.2],
    grip: [0, 1, 0],
  };
  return { ...base, R: { ...base.R, arm: R } };
}

// ---------------- Ergebnis ----------------
// Varianten übernehmen Haltung und Kamera der Grundbewegung
CFG['db-bench'] = { ...CFG.bench };
// einarmig rechts mit Einzelgriff; linke Hand an der Hüfte. Kamera von rechts (Arbeitsarm vorne)
CFG['pushdown-single'] = {
  ...CFG.pushdown,
  grip: 'over',
  az: -100,
  only: { side: 'R', rest: { hand: [0.24, -0.5, 0.06], pole: [0.4, 0, -1], grip: null } },
};
CFG['shoulder-press-machine'] = { ...CFG['shoulder-press-side'], az: 40 };
CFG['smith-squat'] = { ...CFG.squat, az: 40 };
CFG['shrug-machine'] = { ...CFG.shrug };
// Cardio: Endlosbewegungen
CFG.treadmill = { handX: 0.21, elbowOut: 0.05, grip: null, fist: 65, footX: 0.11, foot: 'world', raise: 0.2, az: 70, period: 1200 };
CFG.bike = { handX: 0.23, grip: 'over', footX: 0.13, foot: 'world', az: 65, period: 1000 };
CFG['cross-trainer'] = { handX: 0.26, grip: [0, 1, 0.15], footX: 0.13, foot: 'world', az: 60, period: 1300 };
CFG.rower = { straight: true, armPole: [0.35, -1, -0.5], handX: 0.26, grip: 'over', footX: 0.12, kneeOut: 0.05, foot: 'world', az: 70, period: 2600 };
CFG['stair-climber'] = { handX: 0.27, grip: 'neutral', footX: 0.12, foot: 'world', raise: 0.12, az: 60, period: 1300 };
CFG['assisted-pullup'] = { grip: 'over', fixedHandX: 0.34, raise: 0.15, az: 125, hang: 0 };
// Arbeitsbein rechts: Kamera von rechts
CFG['glute-kickback'] = { handX: 0.2, grip: 'neutral', footX: 0.11, foot: 'world', az: -65 };
CFG.lunge = { handX: 0.23, elbowOut: 0, grip: 'neutral', footX: 0.12, toeOut: 5, az: 70, adjust: rearFoot({ ball: -0.42, pitch: [42, 62], x: 0.12 }) };
// Hände umfassen das Brustpolster (Rumpfsystem: drehen mit)
CFG['rotary-torso'] = { handsAt: { space: 'chest', at: [0.13, 0.24, 0.3], pole: [0.7, -1, -0.3], elbow: [0.24, 0.1, 0.12] }, grip: [0, 1, 0], fist: 50, az: 20 };
CFG.plank = {
  grip: [0, 1, 0],
  fist: 70,
  az: 70,
  adjust: chain(bodyLine({ ball: -0.72, shoulder: [0.3, 0.306], x: 0.1 }), handsFixed([0.12, 0.05, 1.04], [0.3, 0, -1], { elbow: [0.2, 0.045, 0.67] })),
};
// Ellenbogen 90° gebeugt, Unterarme nach vorne; die Oberarme heben sich seitlich bis knapp unter die Waagerechte
CFG['lateral-raise-machine'] = {
  grip: 'neutral',
  az: 20,
  arms: { start: { elbow: [0.03, -0.29, 0.02], hand: [0.05, -0.28, 0.36] }, end: { elbow: [0.28, -0.05, 0.03], hand: [0.3, -0.03, 0.38] } },
};
CFG['cable-lateral-raise'] = {
  calmArm: true,
  base: SIT_STAND,
  grip: 'neutral',
  fwd: 0.14,
  scap: 15,
  az: 200,
  el: 16,
  only: { side: 'R', rest: { hand: [0.24, -0.48, 0.06], pole: [0.4, 0, -1], grip: null } },
};
CFG['db-incline-bench'] = { ...CFG['incline-bench'] };
/** Kurzhanteln drehen beim Curl mit (Stangen nicht) */
const DB_CURL: Partial<Cfg> = { handX: 0.25, supinate: [0.3, 0.85], calmArm: true };
CFG['ez-curl'] = { ...CFG.curl };
// die Stange startet vor den Oberschenkeln, nicht darin
const barInFront = (p: P3, k: number): P3 => {
  const dz = 0.04 * Math.max(0, 1 - k / 0.3);
  const f = (s: P3['R']): P3['R'] => ({ ...s, arm: { ...s.arm, hand: [s.arm.hand[0], s.arm.hand[1], s.arm.hand[2] + dz] } });
  return { ...p, R: f(p.R), L: f(p.L) };
};
CFG['barbell-curl'] = { ...CFG.curl, adjust: barInFront };
CFG['barbell-row'] = { ...CFG['t-bar-row'], grip: 'over', adjust: rowTo({ x: [0.26, 0.26], end: [-0.27, 0.15], pole: [0.35, 0.6, -1] }) };
CFG['db-rdl'] = { ...CFG.rdl, grip: [1, 0, 0.35], adjust: hangingBar({ x: 0.2, z: 0.1, legs: true, gap: 0.05 }) };
CFG['chin-up'] = { ...CFG.pullup, grip: 'under', fixedHandX: 0.22 };
CFG['preacher-curl'] = { ...CFG.preacher };
CFG['decline-bench'] = { ...CFG.bench, foot: 'shin' };
CFG['incline-db-curl'] = { ...CFG.curl, ...DB_CURL, handX: 0.28, az: 50 };
// Fliegende: Ellenbogenwinkel bleibt gleich (~25°), nur das Schultergelenk bewegt sich – weiter Bogen
CFG['db-fly'] = { ...CFG.bench, grip: THUMB_BACK, arms: undefined, arc: { bend: 25, from: 84, to: -5, up: -0.03 } };
// Hantel vor der Brust: Hände dicht beieinander unter dem Kinn
CFG['goblet-squat'] = { ...CFG.squat, handsAt: { space: 'chest', at: [0.06, 0.32, 0.24], pole: [0.3, -1, 0.3] }, grip: THUMB_BACK, wristDev: false, toeOut: 25, footX: 0.23 };
CFG['db-overhead-triceps'] = { ...CFG['overhead-triceps'], az: 40 };
// Sumo: Füße weit, Zehen nach außen, Hände schulterbreit innerhalb der Knie
CFG['sumo-deadlift'] = { ...CFG.deadlift, footX: 0.4, toeOut: 38, kneeOut: 0.9, adjust: hangingBar({ x: 0.16, z: 0.1, legs: true }) };
// eng: Hände gut schulterbreit, Ellenbogen am Körper, Stange unten an der unteren Brust, oben über der Schulter
CFG['close-grip-bench'] = {
  ...CFG.bench,
  arms: { start: { elbow: [0.35, -0.3, -1], hand: [0.06, -0.15, 0.134] }, end: { elbow: [0.6, -0.6, -0.4], hand: [0.06, -0.01, 0.622] }, space: 'chest' },
};

// ---------------- Erweiterung 2026-12 ----------------
CFG['smith-shoulder-press'] = {
  grip: 'over',
  az: 40,
  arms: {
    bar: true,
    start: { elbow: [0.196, -0.04, 0.164], hand: [0.18, 0.3, 0.164] },
    end: { elbow: [0.19, 0.2, 0.1], hand: [0.18, 0.56, 0.05] },
  },
};
// Stange vorne auf den Schultern → senkrecht über den Kopf; Mitte vor dem Gesicht (Kopf weicht aus)
CFG['overhead-press'] = {
  grip: 'over',
  footX: 0.14,
  az: 30,
  arms: {
    start: { elbow: [0.06, -0.22, 0.13], hand: [0.06, 0.1, 0.22] },
    mid: { elbow: [0.1, 0.03, 0.22], hand: [0.07, 0.38, 0.2] },
    end: { elbow: [0.05, 0.255, 0.03], hand: [0.06, 0.58, 0.04] },
  },
};
// Ellenbogen vorne, Handflächen zu dir → seitlich öffnen und drehen → Handflächen nach vorne
CFG['arnold-press'] = {
  gripPath: [
    [-1, 0, -0.2],
    [0, 0, -1],
    [1, 0, -0.2],
  ],
  az: 30,
  arms: {
    start: { elbow: [0.04, -0.18, 0.18], hand: [-0.02, 0.16, 0.2] },
    mid: { elbow: [0.2, -0.05, 0.12], hand: [0.18, 0.3, 0.12] },
    end: { elbow: [0.05, 0.255, 0.03], hand: [0.07, 0.56, 0.05] },
  },
};
// Stange liegt auf den vorderen Schultern (Stelle im Rumpfsystem auch in gear3d.ts), Arme davor gekreuzt, Ellenbogen auf Schulterhöhe.
// Der Gewichtheber-Griff verlangt mehr Überstreckung im Handgelenk, als die Figur sauber zeigen kann.
export const FRONT_RACK: V3 = [0, 0.3, 0.15];
CFG['front-squat'] = {
  ...CFG.squat,
  front: undefined,
  handsAt: { space: 'chest', at: [0, 0, 0], pole: [0.35, 0.1, 1], cross: { R: [0.13, 0.355, 0.17], L: [-0.13, 0.325, 0.185] } },
  grip: null,
  fist: 35,
  wristDev: false,
  share: 0.85,
  az: 35,
};
CFG['trap-bar-deadlift'] = { ...CFG.deadlift, grip: 'neutral', toeOut: 8, adjust: hangingBar({ x: 0.29, z: 0.06 }) };
CFG['front-raise'] = { handX: 0.2, elbowOut: 0, grip: 'over', az: 60 };
CFG['cable-front-raise'] = { handX: 0.2, elbowOut: 0, grip: 'over', az: 60 };
CFG['straight-arm-pulldown'] = { handX: 0.21, elbowOut: 0.05, grip: 'over', az: 70 };
CFG['triceps-kickback'] = {
  ...CFG['db-row'],
  adjust: kickback('R'),
  grip: 'hammer',
  elbowOut: 0,
  handX: 0.25,
  only: { side: 'R', rest: { hand: [0.22, -0.42, 0.18], pole: [0, 0, -1], grip: [0, 0, 1] } },
};
CFG['pendlay-row'] = { ...CFG['barbell-row'], share: 0.9, az: 60, adjust: rowTo({ x: [0.27, 0.27], end: [-0.2, 0.15], pole: [0.5, 0.6, -1] }) };
CFG['rack-pull'] = { ...CFG.deadlift, legLead: undefined, az: 28 };
CFG['good-morning'] = { ...CFG.squat, front: undefined, share: 0.9, az: 70 };
CFG['close-grip-pulldown'] = { grip: 'under', fixedHandX: 0.2, armPole: [0.25, -1, -0.1], az: 145, wristDev: false };
CFG['rope-hammer-curl'] = { handX: 0.15, elbowOut: 0, grip: 'hammer', az: 78 };
CFG['reverse-curl'] = { ...CFG.curl, grip: 'over' };
CFG['lying-leg-raise'] = { handX: 0.26, grip: 'over', fist: 30, share: 1, foot: 'shin', az: 60 };
CFG['crunch-floor'] = {
  handsAt: { space: 'chest', at: [0.11, 0.4, 0.05], pole: [1, 0.2, 0.2] },
  grip: null,
  fist: 30,
  footX: 0.14,
  foot: 'world',
  curl: 0.75,
  chin: [0, 22],
  az: 60,
  adjust: pelvisStays([0.105, 0.14], -90, [0, 34]),
};
CFG['glute-bridge'] = {
  grip: 'over',
  fist: 20,
  footX: 0.15,
  foot: 'world',
  az: 60,
  chin: [0, 26],
  adjust: chain(shoulderPivot([0.1, -0.52], [-90, -116]), handsFixed([0.3, 0.04, 0.09], [0.7, -0.7, 0])),
};
CFG['upright-row'] = {
  grip: 'over',
  az: 30,
  arms: {
    bar: true,
    start: { elbow: [0.1, -0.25, 0.02], hand: [-0.01, -0.58, 0.14] },
    end: { elbow: [0.25, -0.04, -0.03], hand: [-0.01, -0.14, 0.17] },
  },
};
CFG['skullcrusher'] = { handX: 0.14, elbowOut: 0.1, calmArm: true, grip: 'over', share: 1, az: 40 };
// Ellenbogen innen am rechten Oberschenkel, linke Hand stützt sich auf dem linken Knie ab
CFG['concentration-curl'] = {
  calmArm: true,
  handX: 0.05,
  elbowOut: 0,
  grip: 'under',
  footX: 0.24,
  kneeOut: 0.5,
  az: 40,
  only: { side: 'R', rest: { hand: [0.22, -0.32, 0.3], pole: [1, -0.4, -0.3], grip: null } },
  adjust: handOnThigh('L'),
};
CFG['kettlebell-swing'] = { handX: 0.05, elbowOut: 0, grip: 'over', share: 0.88, footX: 0.25, toeOut: 20, az: 70, period: 2400 };

CFG['push-up'] = {
  grip: 'over',
  fist: 10,
  az: 60,
  adjust: chain(bodyLine({ ball: -0.7, shoulder: [0.55, 0.2], x: 0.1 }), handsFixed([0.27, 0.03, 0.72], [0.75, 0.4, -0.8], { wristExt: 105 })),
};
CFG['captains-chair'] = { ...CFG.dips, raise: 0.5, az: 50 };
CFG['cable-crunch'] = { handsAt: { space: 'chest', at: [0.07, 0.5, 0.25], pole: [0.3, -1, 0.6] }, grip: [0, 1, 0], fist: 70, share: 0.4, footX: 0.12, az: 70 };
CFG['bulgarian-split-squat'] = { ...CFG.lunge, az: 60, adjust: rearFoot({ ankle: [0.47, -0.5], pitch: [165, 165], x: 0.1 }) };
CFG['russian-twist'] = { grip: null, fist: 30, share: 1, footX: 0.12, az: 30, wristDev: false, adjust: (p, k) => ({ ...ballTwist(p, k), clav: 8 }) };
CFG['face-pull-seated'] = { ...CFG['face-pull'], footX: 0.16 };
CFG['curl-seated'] = { ...CFG.curl, ...DB_CURL, handX: 0.3, footX: 0.14 };
CFG.curl = { ...CFG.curl, ...DB_CURL };
CFG['hammer-curl-seated'] = { ...CFG['hammer-curl'], handX: 0.25, footX: 0.14 };

Object.assign(CFG, moreCfg(CFG));
Object.assign(CFG, studioCfg(CFG));

export interface Spec3D {
  id: string;
  title: string;
  frames: P3[];
  highlight: Highlight[];
  secondary: Highlight[];
  /** 2D-Bewegung (für Geräte) */
  src: Movement | FrontMovement;
  /** passende 2D-Seitenpose zu jedem Frame (für Geräte), falls vorhanden */
  side2d?: Pose[];
  /** Endlosbewegung: k läuft 0 → 1 und springt nahtlos zurück */
  loop?: boolean;
  front2d?: FrontPose[];
  cfg: Cfg;
}

/** Wadenheben: Sprunggelenk so setzen, dass der Ballen am Startpunkt bleibt; Becken hebt sich mit */
function pivotOnBall(frames: P3[]): P3[] {
  const b0 = ballOffset(frames[0].R.leg.foot ?? 0);
  const ball: [number, number] = [frames[0].R.leg.ankle[1] + b0[0], frames[0].R.leg.ankle[2] + b0[1]];
  return frames.map((f) => {
    const o = ballOffset(f.R.leg.foot ?? 0);
    const dy = ball[0] - o[0] - f.R.leg.ankle[1];
    const dz = ball[1] - o[1] - f.R.leg.ankle[2];
    const move = (a: V3): V3 => [a[0], a[1] + dy, a[2] + dz];
    return { ...f, pelvis: move(f.pelvis), R: { ...f.R, leg: { ...f.R.leg, ankle: move(f.R.leg.ankle) } }, L: { ...f.L, leg: { ...f.L.leg, ankle: move(f.L.leg.ankle) } } };
  });
}

/**
 * Ellenbogenrichtung über die Bewegung glätten: Bilder mit deutlich gebeugtem Arm bestimmen die Richtung, fast
 * gestreckte übernehmen sie. Sonst ist die Richtung kurz vor dem Durchstrecken fast unbestimmt, schwenkt um und der
 * Oberarm dreht sichtbar ein (Bankdrücken, Latzug, Trizeps über Kopf …). Nur für Hände relativ zur Schulter ohne festen Ellenbogen.
 */
function steadyElbows(frames: P3[], loop = false): P3[] {
  const n = frames.length;
  if (n < 3) return frames;
  let out = frames;
  for (const s of ['R', 'L'] as const) {
    const arms = frames.map((f) => f[s].arm);
    if (arms.some((a) => a.space && a.space !== 'shoulder')) continue;
    const shX = (s === 'R' ? -1 : 1) * L.shoulderX;
    const rel = (a: V3): V3 => [a[0] - shX, a[1], a[2]];
    // Richtung + Gewicht je Bild: 1 = deutlich gebeugt, ~0 = fast gestreckt
    const src = arms.map((a): { pole: V3; w: number } => {
      const h = rel(a.hand);
      if (!a.elbow) return { pole: a.pole, w: Math.min(1, Math.max(0.02, (1 - Math.hypot(...h) / L.arm) / 0.2)) };
      // fester Ellenbogen: Richtung = Lage des Ellenbogens neben der Linie Schulter → Hand (statt der groben Vorgabe)
      const e = rel(a.elbow);
      const d = unit(...h);
      const t = e[0] * d[0] + e[1] * d[1] + e[2] * d[2];
      const p: V3 = [e[0] - d[0] * t, e[1] - d[1] * t, e[2] - d[2] * t];
      const off = Math.hypot(...p);
      return off < 1e-4 ? { pole: a.pole, w: 0.02 } : { pole: unit(...p), w: Math.min(1, Math.max(0.02, off / 0.08)) };
    });
    // Arm bleibt die ganze Zeit fast gestreckt (z. B. Kettlebell Swing): keine verlässliche Beugerichtung – unverändert lassen
    if (Math.max(...src.map((x) => x.w)) < 0.3) continue;
    // Ellenbogen weicht durchgehend zur selben Seite aus: dann gilt genau diese Richtung. Die grobe Vorgabe (zur Seite) zöge den
    // Oberarm sonst beim Beugen erst hin und dann zurück (Zittern beim Cross Body Hammer Curl)
    const bent = src.filter((x) => x.w > 0.1);
    const mean = unit(...([0, 1, 2].map((c) => bent.reduce((a, x) => a + x.pole[c], 0)) as V3));
    const sure = bent.every((x) => x.pole[0] * mean[0] + x.pole[1] * mean[1] + x.pole[2] * mean[2] > 0.5);
    const poles = arms.map((_, i) => {
      const acc: V3 = [0, 0, 0];
      let sum = 0;
      for (let j = 0; j < n; j++) {
        let dk = Math.abs(i - j) / (n - 1);
        if (loop) dk = Math.min(dk, 1 - dk);
        const g = src[j].w * Math.exp(-((dk / 0.22) ** 2));
        for (let c = 0; c < 3; c++) acc[c] += src[j].pole[c] * g;
        sum += g;
      }
      // Richtungen heben sich weitgehend auf: dann lieber die ursprüngliche behalten
      if (Math.hypot(...acc) < 0.3 * sum) return src[i].pole;
      // gebeugte Bilder behalten ihre eigene Richtung (gewollte Wechsel, z. B. Aufrechtes Rudern), fast gestreckte übernehmen die Umgebung
      const sm = unit(...acc);
      const own = src[i].w;
      return unit(...([0, 1, 2].map((c) => own * (sure ? src[i] : arms[i]).pole[c] + (1 - own) * sm[c]) as V3));
    });
    out = out.map((f, i) => ({ ...f, [s]: { ...f[s], arm: { ...f[s].arm, pole: poles[i] } } }));
  }
  return out;
}

/**
 * Startblickwinkel [Grad um die Figur, Kamerahöhe], wo der Zielmuskel sonst verdeckt wäre: Rücken, Gesäß und Beinbeuger schräg von
 * hinten, Brust auf der Bank vom Kopfende, vordere/seitliche Schulter beim Drücken von der Seite. Ausgezählt an der sichtbaren
 * orangen Fläche je Winkel, dann im Bild entschieden.
 */
const VIEW: Record<string, [number, number?]> = {
  // Brust auf der Bank
  bench: [148, 16],
  'db-bench': [148, 16],
  'decline-bench': [148, 16],
  'db-decline-press': [148, 16],
  'smith-bench-press': [165, 16],
  'smith-incline-press': [20, 16],
  'kettlebell-deadlift': [115, 10],
  superman: [125, 24],
  'back-extension-machine': [112, 12],
  'assisted-dip': [62, 10],
  'db-fly': [148, 16],
  'cable-bench-fly': [148, 16],
  'floor-press': [145, 18],
  // Schulterdrücken
  'shoulder-press-side': [70, 18],
  'arnold-press': [70, 18],
  'db-standing-shoulder-press': [110, 12],
  'overhead-press': [120, 12],
  'push-press': [120, 12],
  'seated-overhead-press': [130, 12],
  'smith-shoulder-press': [130, 12],
  'shoulder-press-machine': [75, 20],
  'lateral-raise-machine': [110, 15],
  // Heben und Hüftstrecken
  deadlift: [125],
  'deficit-deadlift': [125],
  'sumo-deadlift': [125],
  'rack-pull': [110],
  rdl: [122],
  'stiff-leg-deadlift': [122],
  'db-rdl': [122],
  'single-leg-rdl': [-120],
  'smith-rdl': [150],
  'good-morning': [150],
  'pull-through': [122],
  'kettlebell-swing': [120],
  'power-clean': [115],
  'nordic-curl': [112],
  'glute-ham-raise': [112],
  'back-extension': [120, 18],
  'cable-kickback': [-115],
  'glute-kickback': [-125],
  abductor: [125],
  // Rudern und Ziehen
  'barbell-row': [128, 12],
  'underhand-barbell-row': [128, 12],
  'pendlay-row': [128, 14],
  't-bar-row': [128, 12],
  'chest-supported-t-bar-row': [138, 14],
  'chest-supported-row': [138, 14],
  'smith-row': [150, 12],
  'row-machine': [137],
  'high-row': [137],
  'row-cable': [128],
  'single-arm-cable-row': [-128, 12],
  'meadows-row': [-122, 12],
  'straight-arm-pulldown': [126],
  // hintere Schulter
  'ext-rotation': [200],
  'rear-delt-fly-db': [152, 22],
  'cable-reverse-fly': [160, 12],
  // Übriges
  'seated-dip': [88],
  'cross-body-hammer-curl': [-45, 12],
  'drag-curl': [-12, 12],
  'triceps-kickback': [-75, 14],
  adductor: [10, 25],
  'single-leg-hip-thrust': [-60, 7],
  'single-leg-curl': [-85, 5],
  'smith-lunge': [20],
  'smith-split-squat': [20],
  'calf-raise': [132, 8],
  'smith-calf-raise': [150, 8],
  'single-leg-calf-raise': [-135, 8],
};
/** Übungen, bei denen die rechte Seite arbeitet, obwohl beide Arme/Beine beschrieben sind (`only` zählt automatisch dazu) */
const RIGHT = new Set(
  (
    'glute-kickback cable-kickback cable-adduction cable-abduction standing-leg-curl single-leg-extension single-leg-curl single-leg-hip-thrust single-leg-press single-leg-rdl ' +
    'single-leg-calf-raise step-up lunge db-split-squat bulgarian-split-squat smith-split-squat smith-lunge db-incline-lateral-raise internal-rotation ext-rotation cable-lateral-raise ' +
    'landmine-press pushdown-single single-leg-glute-bridge donkey-kick fire-hydrant pistol-squat reverse-lunge curtsy-lunge'
  ).split(' '),
);
/** beide Hände fest an einer Stange, die am Körper liegt: Griff besonders genau rechnen, sonst wandern sie auf der Stange */
const EXACT = new Set(['squat', 'smith-squat', 'box-squat', 'good-morning', 'upright-row', 'row-cable', 'thruster', 'push-press']);
/**
 * Drückübungen: Das Gewicht liegt auf dem Handballen über dem Unterarm, die Hand ist dafür nach hinten geneigt (Grad).
 * Mit geradem Handgelenk hinge es vor den Fingern – so ließe es sich nicht drücken.
 */
const PRESS: Record<string, number> = {
  ...Object.fromEntries(
    (
      'overhead-press push-press thruster seated-overhead-press smith-shoulder-press shoulder-press-side db-standing-shoulder-press shoulder-press-machine arnold-press ' +
      'bench incline-bench decline-bench close-grip-bench floor-press db-bench db-incline-bench db-decline-press press incline-press decline-press cable-chest-press turkish-get-up ' +
      'dips seated-dip assisted-dip smith-bench-press smith-incline-press db-squeeze-press single-arm-db-press'
    )
      .split(' ')
      .map((id) => [id, 32]),
  ),
};
const BOTH = new Set(['turkish-get-up', 'db-side-bend', 'renegade-row', 'suitcase-carry']);

const N = 9;
const BY_ID = new Map(ALL_MOVEMENTS.map((m) => [m.id, m]));
const cache = new Map<string, Spec3D>();

/** Front-/Rückansichten mit Seiten-Gegenstück: in 3D ist es dieselbe Bewegung */
export function spec3D(id: string): Spec3D | undefined {
  if (SAME_AS[id]) return spec3D(SAME_AS[id]);
  if (cache.has(id)) return cache.get(id);
  const m = BY_ID.get(id);
  if (!m) return undefined;
  const view = VIEW[id];
  const cfg: Cfg = { ...CFG[id], ...(view && { az: view[0], el: view[1] ?? 10 }) };
  if (!BOTH.has(id) && (cfg.only || RIGHT.has(id))) cfg.works = 'R';
  // Endlosbewegungen und Fliegende brauchen mehr Stützstellen (Kreisbahnen, sonst wird der Arm im Takt schneller und langsamer), k = 1 ist wieder die Startstellung
  const loop = !isFront(m) && !!m.loop;
  const direct = (MOVES3D[id] ?? STUDIO3D[id]) as ((k: number) => P3) | undefined;
  // lange, mehrstufige Abläufe (Turkish Get-up, Burpee …) feiner auflösen
  const n = direct && (cfg.period ?? 0) > 4000 ? 193 : loop || cfg.fwd === 'reach' || cfg.arc ? 49 : id in RAISES || direct ? 17 : N;
  const ks = Array.from({ length: n }, (_, i) => i / (n - 1));
  let spec: Spec3D;
  if (direct) {
    // direkt in 3D beschrieben (moves3d.ts), ohne Umweg über eine 2D-Haltung
    spec = {
      id,
      title: m.title,
      frames: steadyElbows(
        ks.map((k) => ({ calmArm: cfg.calmArm, ...direct(k) })),
        loop,
      ),
      highlight: m.highlight,
      secondary: m.secondary ?? [],
      src: m,
      cfg,
      loop,
    };
  } else if (!isFront(m)) {
    const fm = cfg.front ? (BY_ID.get(cfg.front) as FrontMovement | undefined) : undefined;
    const side2d = ks.map((k) => {
      const p = poseAt(m, k);
      if (!cfg.legLead) return p;
      // Beine (Schienbein/Oberschenkel) eilen voraus, Rumpf und Hände folgen linear
      const legs = poseAt(m, Math.pow(k, cfg.legLead));
      return { ...p, thigh: legs.thigh, shin: legs.shin };
    });
    const left2d = ks.map((k) => leftPoseAt(m, k));
    const front2d = fm ? ks.map((k) => lerpFront(fm.start, fm.end, k)) : undefined;
    spec = {
      id,
      title: m.title,
      frames: ((fr: P3[]) =>
        steadyElbows(cfg.hang !== undefined ? fr.map((f) => ({ ...f, anchor: { pose: fr[0], lift: cfg.hang! } })) : cfg.ballPivot ? pivotOnBall(fr) : fr, loop))(
        side2d
          .map((p, i) => ({ ...sideToP3(p, cfg, front2d?.[i], fm?.seated, ks[i], left2d[i]), wristDev: cfg.wristDev !== false, calmArm: cfg.calmArm }))
          .map((f, i) => (cfg.adjust ? cfg.adjust(f, ks[i]) : f)),
      ),
      highlight: m.highlight,
      secondary: m.secondary ?? [],
      src: m,
      side2d,
      front2d,
      cfg,
      loop,
    };
  } else {
    const front2d = ks.map((k) => lerpFront(m.start, m.end, k));
    spec = {
      id,
      title: m.title,
      frames: steadyElbows(
        id === 'ext-rotation'
          ? ks.map(extRotation)
          : RAISES[id]
            ? ks.map(RAISES[id]).map((f) => ({ ...f, calmArm: cfg.calmArm }))
            : front2d.map((fp, i) => frontToP3(m, fp, cfg, ks[i])),
      ),
      highlight: m.highlight,
      secondary: m.secondary ?? [],
      src: m,
      front2d,
      cfg,
    };
  }
  const ext = PRESS[id];
  if (ext)
    spec.frames = spec.frames.map((f) => {
      const tip = (s: 'R' | 'L') => (cfg.only && s !== cfg.only.side ? f[s] : { ...f[s], arm: { ...f[s].arm, wristExt: ext } });
      return { ...f, R: tip('R'), L: tip('L') };
    });
  if (EXACT.has(id)) spec.frames = spec.frames.map((f) => ({ ...f, exactGrip: true }));
  cache.set(id, spec);
  return spec;
}

/** Zeitpunkte, die ins Bild passen müssen: bei langen Abläufen und Sprüngen auch die Zwischenstellungen */
export const framingKs = (spec: Spec3D) => (spec.cfg.track || (spec.cfg.period ?? 0) > 4000 ? [0, 0.12, 0.25, 0.37, 0.5, 0.62, 0.75, 0.87, 1] : [0, 0.5, 1]);

/** Erste Ansicht mit 3D-Fassung; Seitenansicht bevorzugt (dort steckt die meiste Bewegung) */
export function spec3DFor(ids: string[]): Spec3D | undefined {
  const sideFirst = [...ids].sort((a, b) => Number(isFront(BY_ID.get(a)!)) - Number(isFront(BY_ID.get(b)!)));
  for (const id of sideFirst) {
    const s = spec3D(id);
    if (s) return s;
  }
  return undefined;
}
