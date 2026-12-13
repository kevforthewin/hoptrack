/**
 * Haltung der 3D-Figur aus Zielpunkten (wie die 2D-Figur): Becken + Rumpfneigung,
 * Hände/Füße per Zwei-Gelenk-IK mit Pol (wohin Ellenbogen/Knie zeigen), Griffart über die Fingerknöchel-Achse.
 *
 * Konvention „gerader Rahmen“ eines Segments: das Segment zeigt nach −y, die Beugeachse ist x.
 * Bone-Weltrotation = gerader Rahmen · rest(Segment) (rest = A-Pose → hängend, siehe human3d.ts).
 */
import * as THREE from 'three';
import type { Body3D, JointName, Side } from './human3d';

export type V3 = [number, number, number];

export interface Arm3 {
  /** Hand (Griffpunkt): bei space 'shoulder' x absolut (Welt), y/z relativ zur Schulter; sonst lokal im Becken/Brustkorb */
  hand: V3;
  space?: 'shoulder' | 'chest' | 'pelvis';
  /** Richtung, in die der Ellenbogen ausweicht (Welt; bei poleInSpace im Raum von `space`) */
  pole: V3;
  poleInSpace?: boolean;
  /** gewünschte Achse der Fingergrundgelenke (kleiner Finger → Zeigefinger), Welt; null = egal */
  grip: V3 | null;
  /** optional fester Ellenbogen (gleicher Raum wie `hand`): Oberarm zielt dorthin, Unterarm zur Hand – stabil auch bei stark gebeugtem Arm */
  elbow?: V3;
}
export interface Leg3 {
  /** Sprunggelenk (Welt) */
  ankle: V3;
  /** Richtung, in die das Knie zeigt */
  pole: V3;
  /** Fuß-Neigung in Grad in Weltkoordinaten (0 = flach, + = Zehen nach unten); null = neutral zum Unterschenkel */
  foot: number | null;
}
export interface P3 {
  pelvis: V3;
  /** Neigung des Beckens nach vorne (Grad); −90 = Rückenlage, 90 = Bauchlage */
  pitch: number;
  /** zusätzliche Beugung der Wirbelsäule (Grad, + = einrollen) */
  spine: number;
  /** Drehung des Oberkörpers um die Längsachse (Grad) */
  twist?: number;
  /** Schultern hochziehen (Grad) */
  shrug: number;
  /** Fingerbeugung (Grad) */
  fist: number;
  R: { arm: Arm3; leg: Leg3 };
  L: { arm: Arm3; leg: Leg3 };
}

const v = (a: V3) => new THREE.Vector3(a[0], a[1], a[2]);
const mixN = (a: number, b: number, k: number) => a + (b - a) * k;
const mixV = (a: V3, b: V3, k: number): V3 => [mixN(a[0], b[0], k), mixN(a[1], b[1], k), mixN(a[2], b[2], k)];
const mixF = (a: number | null, b: number | null, k: number) => (a === null || b === null ? (k < 0.5 ? a : b) : mixN(a, b, k));
const mixG = (a: V3 | null, b: V3 | null, k: number) => (a && b ? mixV(a, b, k) : k < 0.5 ? a : b);

export function lerpP3(a: P3, b: P3, k: number): P3 {
  const side = (s: 'R' | 'L') => ({
    arm: {
      hand: mixV(a[s].arm.hand, b[s].arm.hand, k),
      space: a[s].arm.space,
      pole: mixV(a[s].arm.pole, b[s].arm.pole, k),
      grip: mixG(a[s].arm.grip, b[s].arm.grip, k),
      poleInSpace: a[s].arm.poleInSpace,
      elbow: a[s].arm.elbow && b[s].arm.elbow ? mixV(a[s].arm.elbow, b[s].arm.elbow, k) : undefined,
    },
    leg: { ankle: mixV(a[s].leg.ankle, b[s].leg.ankle, k), pole: mixV(a[s].leg.pole, b[s].leg.pole, k), foot: mixF(a[s].leg.foot, b[s].leg.foot, k) },
  });
  return {
    pelvis: mixV(a.pelvis, b.pelvis, k),
    pitch: mixN(a.pitch, b.pitch, k),
    spine: mixN(a.spine, b.spine, k),
    twist: mixN(a.twist ?? 0, b.twist ?? 0, k),
    shrug: mixN(a.shrug, b.shrug, k),
    fist: mixN(a.fist, b.fist, k),
    R: side('R'),
    L: side('L'),
  };
}

/** Pose aus mehreren Stützstellen (gleichmäßig über 0…1 verteilt) */
export function sampleP3(frames: P3[], k: number): P3 {
  if (frames.length === 1) return frames[0];
  const x = Math.min(0.99999, Math.max(0, k)) * (frames.length - 1);
  const i = Math.floor(x);
  return lerpP3(frames[i], frames[i + 1], x - i);
}

const R = THREE.MathUtils.degToRad;
const qA = new THREE.Quaternion();
const qB = new THREE.Quaternion();
const mBasis = new THREE.Matrix4();
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);

/** Weltrotation eines Knochens setzen (Eltern müssen aktuell sein) */
function setWorldQuat(bone: THREE.Object3D, world: THREE.Quaternion) {
  bone.parent!.getWorldQuaternion(qA);
  bone.quaternion.copy(qA.invert().multiply(world));
  bone.updateMatrixWorld(true);
}

/** gerader Rahmen eines Segments: zeigt entlang `dir`, Beugeachse `axis` */
function straightFrame(dir: THREE.Vector3, axis: THREE.Vector3, out: THREE.Quaternion) {
  const y = dir.clone().negate().normalize();
  const x = axis
    .clone()
    .sub(y.clone().multiplyScalar(axis.dot(y)))
    .normalize();
  const z = new THREE.Vector3().crossVectors(x, y);
  mBasis.makeBasis(x, y, z);
  return out.setFromRotationMatrix(mBasis);
}

interface Chain {
  root: JointName;
  mid: JointName;
  end: JointName;
  /** +1: Gelenk beugt um −x (Ellenbogen), −1: um +x (Knie) */
  bend: 1 | -1;
}

/** Zwei-Gelenk-IK: Wurzel/Mitte so drehen, dass `end` auf `target` liegt; Mitte weicht zum Pol aus */
function solveChain(b: Body3D, c: Chain, target: THREE.Vector3, pole: THREE.Vector3) {
  const J = b.joints;
  const s = J[c.root].getWorldPosition(new THREE.Vector3());
  const la = b.length[c.root]!;
  const lb = b.length[c.mid]!;
  const d = target.clone().sub(s);
  const dist = THREE.MathUtils.clamp(d.length(), Math.abs(la - lb) + 1e-3, la + lb - 1e-3);
  d.normalize();
  // Pol senkrecht zur Achse Wurzel → Ziel
  const p = pole.clone().sub(d.clone().multiplyScalar(pole.dot(d)));
  if (p.lengthSq() < 1e-8) p.set(0, 0, c.bend === 1 ? -1 : 1).sub(d.clone().multiplyScalar(d.z * (c.bend === 1 ? -1 : 1)));
  p.normalize();
  const cosA = (la * la + dist * dist - lb * lb) / (2 * la * dist);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const mid = s
    .clone()
    .add(d.clone().multiplyScalar(la * cosA))
    .add(p.clone().multiplyScalar(la * sinA));
  const end = s.clone().add(d.clone().multiplyScalar(dist));
  const u = mid.clone().sub(s).normalize();
  const f = end.clone().sub(mid).normalize();
  // Beugeachse (stabil auch bei gestrecktem Gelenk): k = p × d
  const k = new THREE.Vector3().crossVectors(p, d).normalize();
  const axis = k.multiplyScalar(-c.bend);
  setWorldQuat(J[c.root], straightFrame(u, axis, qB).multiply(b.rest[c.root] ?? qA.identity()));
  setWorldQuat(J[c.mid], straightFrame(f, axis, qB).multiply(b.rest[c.mid] ?? qA.identity()));
}

/** Oberarm/Oberschenkel auf `midTarget` richten, Unterarm/Unterschenkel auf `aim` (feste Gelenkposition statt IK) */
function aimChain(b: Body3D, c: Chain, midTarget: THREE.Vector3, aim: THREE.Vector3, pole: THREE.Vector3) {
  const J = b.joints;
  const s = J[c.root].getWorldPosition(new THREE.Vector3());
  const u = midTarget.clone().sub(s).normalize();
  const mid = s.clone().addScaledVector(u, b.length[c.root]!);
  const f = aim.clone().sub(mid).normalize();
  // Beugeachse aus Ober- und Unterarm; die Pol-Richtung fließt immer leicht mit ein, damit die Achse bei fast
  // gestrecktem Gelenk nicht hin- und herspringt (sonst dreht sich der Oberarm schlagartig um bis zu 180°)
  const p = pole.clone().sub(u.clone().multiplyScalar(pole.dot(u)));
  const kp = p.lengthSq() > 1e-8 ? new THREE.Vector3().crossVectors(p.normalize(), u) : new THREE.Vector3();
  let k = new THREE.Vector3().crossVectors(u, f).addScaledVector(kp, 0.15);
  if (k.lengthSq() < 1e-8) k = kp.lengthSq() > 1e-8 ? kp : new THREE.Vector3(1, 0, 0);
  const axis = k.normalize().multiplyScalar(-c.bend);
  setWorldQuat(J[c.root], straightFrame(u, axis, qB).multiply(b.rest[c.root] ?? qA.identity()));
  setWorldQuat(J[c.mid], straightFrame(f, axis, qB).multiply(b.rest[c.mid] ?? qA.identity()));
}

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();

/** Unterarm so um die eigene Achse drehen, dass die Knöchelachse möglichst `grip` folgt (verteilt Ellenbogen/Handgelenk) */
function twistForGrip(b: Body3D, side: Side, grip: THREE.Vector3) {
  const elbow = b.joints[`elbow${side}`];
  const wrist = b.joints[`wrist${side}`];
  const a = wrist.getWorldPosition(tmp).sub(elbow.getWorldPosition(tmp2)).normalize();
  wrist.getWorldQuaternion(qA);
  const k = b.knuckleAxis[side].clone().applyQuaternion(qA);
  const kp = k.sub(a.clone().multiplyScalar(k.dot(a)));
  const gp = grip.clone().sub(a.clone().multiplyScalar(grip.dot(a)));
  if (kp.lengthSq() < 1e-6 || gp.lengthSq() < 1e-6) return;
  kp.normalize();
  gp.normalize();
  const ang = Math.atan2(a.dot(new THREE.Vector3().crossVectors(kp, gp)), kp.dot(gp));
  for (const [bone, share] of [
    [elbow, 0.65],
    [wrist, 0.35],
  ] as const) {
    bone.getWorldQuaternion(qA);
    setWorldQuat(bone, qB.setFromAxisAngle(a, ang * share).multiply(qA));
  }
}

/** Arme per IK auf die Ziele der Pose stellen (Schlüsselbeine müssen schon stehen) */
function solveArms(b: Body3D, p: P3) {
  const J = b.joints;
  for (const side of ['R', 'L'] as const) {
    const arm = p[side].arm;
    const sh = J[`shoulder${side}`].getWorldPosition(new THREE.Vector3());
    const target = !arm.space || arm.space === 'shoulder' ? new THREE.Vector3(arm.hand[0], sh.y + arm.hand[1], sh.z + arm.hand[2]) : J[arm.space].localToWorld(v(arm.hand));
    const pole = v(arm.pole);
    if (arm.poleInSpace && arm.space && arm.space !== 'shoulder') pole.applyQuaternion(J[arm.space].getWorldQuaternion(new THREE.Quaternion()));
    const chain: Chain = { root: `shoulder${side}`, mid: `elbow${side}`, end: `wrist${side}`, bend: 1 };
    // Griffpunkt liegt vor dem Handgelenk: Ziel des Handgelenks iterativ nachführen
    const wristTarget = target.clone().sub(target.clone().sub(sh).normalize().multiplyScalar(0.08));
    const elbowT = !arm.elbow
      ? null
      : !arm.space || arm.space === 'shoulder'
        ? new THREE.Vector3(arm.elbow[0], sh.y + arm.elbow[1], sh.z + arm.elbow[2])
        : J[arm.space].localToWorld(v(arm.elbow));
    // Griffpunkt liegt vor dem Handgelenk: Versatz Handgelenk→Griff messen, Handgelenk auf „Ziel − Versatz“ setzen.
    // Der Versatz ändert sich von Schritt zu Schritt kaum → konvergiert auch bei gestrecktem oder stark gebeugtem Arm.
    for (let it = 0; it < 5; it++) {
      J[`wrist${side}`].quaternion.identity();
      if (elbowT) aimChain(b, chain, elbowT, wristTarget, pole);
      else solveChain(b, chain, wristTarget, pole);
      if (arm.grip) twistForGrip(b, side, v(arm.grip));
      const g = b.grip[side].getWorldPosition(new THREE.Vector3());
      const w = J[`wrist${side}`].getWorldPosition(new THREE.Vector3());
      if (g.distanceToSquared(target) < 1e-6) break;
      wristTarget.copy(target).sub(g.sub(w));
    }
    // Deltamuskel-Hilfsgelenk: halbe Drehung des Oberarms
    const h = b.delt?.[side];
    if (h) {
      h.quaternion.identity().slerp(J[`shoulder${side}`].quaternion, 0.5);
      h.updateMatrixWorld(true);
    }
  }
}

/** Pose anwenden */
export function applyP3(b: Body3D, p: P3) {
  const J = b.joints;
  b.root.position.set(0, 0, 0);
  J.pelvis.position.set(...p.pelvis);
  J.pelvis.quaternion.setFromAxisAngle(X, R(p.pitch));
  // Beugung um die Querachse, Drehung um die eigene Längsachse (je zur Hälfte auf Lenden- und Brustwirbelsäule)
  const tw = new THREE.Quaternion().setFromAxisAngle(Y, R((p.twist ?? 0) * 0.5));
  J.spine.quaternion.setFromAxisAngle(X, R(p.spine * 0.5)).multiply(tw);
  J.chest.quaternion.setFromAxisAngle(X, R(p.spine * 0.5)).multiply(tw);
  // Kopf: beim Stehen/Beugen Blick halten, im Liegen in Verlängerung des Rumpfs
  const total = p.pitch + p.spine;
  const comp = Math.abs(total) <= 70 ? -0.35 * total : -0.35 * Math.sign(total) * 70 * Math.max(0, (90 - Math.abs(total)) / 20);
  J.neck.quaternion.setFromAxisAngle(X, R(comp * 0.6));
  J.head.quaternion.setFromAxisAngle(X, R(comp * 0.4));
  // Schulterblatt dreht beim Armheben mit (Verhältnis Oberarm : Schulterblatt etwa 2 : 1 ab ~30°).
  // Maßgeblich ist die Hebung des Oberarms – nicht die Richtung zur Hand (sonst zieht z. B. der Curl die Schultern hoch).
  // Erster Durchgang schätzt aus der Hand, zweiter nimmt den tatsächlich gelösten Oberarm (höchstens die Schätzung).
  const noClav = (globalThis as { HT_NOCLAV?: boolean }).HT_NOCLAV;
  const setClav = (side: Side, elev: number) => {
    // weicher Einsatz zwischen 20° und 40° (kein Knick bei 30° → Ellenbogen läuft ruhig)
    const e = Math.max(0, elev - 20);
    const lift = e < 20 ? (0.35 * e * e) / 40 : 0.35 * (e - 10);
    const clav = (noClav ? 0 : Math.min(45, lift)) + p.shrug;
    J[`clavicle${side}`].quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), R((side === 'R' ? -1 : 1) * clav));
  };
  const guess = { R: 0, L: 0 };
  for (const side of ['R', 'L'] as const) {
    const arm = p[side].arm;
    // x ist hier absolut (Seitenlage der Hand), nur Höhe/Tiefe relativ zur Schulter
    const rel = !arm.space || arm.space === 'shoulder' ? v(arm.elbow ?? arm.hand) : new THREE.Vector3(0, -1, 0);
    guess[side] = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(-rel.clone().setX(0).normalize().y, -1, 1)));
    setClav(side, guess[side]);
    J[`wrist${side}`].quaternion.identity();
    J[`fingers${side}`].quaternion.setFromAxisAngle(b.knuckleAxis[side], R(p.fist * (side === 'R' ? 1 : -1)));
  }
  b.root.updateMatrixWorld(true);
  solveArms(b, p);
  for (const side of ['R', 'L'] as const) {
    const up = J[`elbow${side}`].getWorldPosition(new THREE.Vector3()).sub(J[`shoulder${side}`].getWorldPosition(new THREE.Vector3())).normalize();
    // nie mehr als die Schätzung: gebeugter Arm (Curl) hebt die Schulter nicht
    setClav(side, Math.min(guess[side], THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(-up.y, -1, 1)))));
  }
  b.root.updateMatrixWorld(true);
  solveArms(b, p);
  for (const side of ['R', 'L'] as const) {
    const leg = p[side].leg;
    solveChain(b, { root: `hip${side}`, mid: `knee${side}`, end: `ankle${side}`, bend: -1 }, v(leg.ankle), v(leg.pole));
    const ankle = J[`ankle${side}`];
    if (leg.foot === null) {
      // neutral zum Unterschenkel: gerader Rahmen des Unterschenkels
      J[`knee${side}`].getWorldQuaternion(qA).multiply(qB.copy(b.rest[`knee${side}`]!).invert());
      setWorldQuat(ankle, qA.clone());
    } else {
      setWorldQuat(ankle, new THREE.Quaternion().setFromAxisAngle(X, R(leg.foot)));
    }
  }
  b.root.updateMatrixWorld(true);
}
