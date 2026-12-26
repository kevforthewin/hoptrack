/**
 * Haltung der 3D-Figur aus Zielpunkten (wie die 2D-Figur): Becken + Rumpfneigung,
 * Hände/Füße per Zwei-Gelenk-IK mit Pol (wohin Ellenbogen/Knie zeigen), Griffart über die Fingerknöchel-Achse.
 *
 * Konvention „gerader Rahmen“ eines Segments: das Segment zeigt nach −y, die Beugeachse ist x.
 * Bone-Weltrotation = gerader Rahmen · rest(Segment) (rest = A-Pose → hängend, siehe human3d.ts).
 */
import * as THREE from 'three';
import { ARM_ROLL, type Body3D, type JointName, type Side } from './human3d';

export type V3 = [number, number, number];

export interface Arm3 {
  /** Hand (Griffpunkt): bei space 'shoulder' x absolut (Welt), y/z relativ zur Schulter; sonst lokal im Becken/Brustkorb */
  hand: V3;
  /** 'world': feste Stelle im Raum (Boden, Bank, starrer Griff) */
  space?: 'shoulder' | 'chest' | 'pelvis' | 'world';
  /** Richtung, in die der Ellenbogen ausweicht (Welt; bei poleInSpace im Raum von `space`) */
  pole: V3;
  poleInSpace?: boolean;
  /** gewünschte Achse der Fingergrundgelenke (kleiner Finger → Zeigefinger), Welt; null = egal */
  grip: V3 | null;
  /** optional fester Ellenbogen (gleicher Raum wie `hand`): Oberarm zielt dorthin, Unterarm zur Hand – stabil auch bei stark gebeugtem Arm */
  elbow?: V3;
  /** Handgelenk überstrecken (Grad): Hand flach auf dem Boden, Stange auf den vorderen Schultern */
  wristExt?: number;
}
export interface Leg3 {
  /** Sprunggelenk (Welt) */
  ankle: V3;
  /** Richtung, in die das Knie zeigt */
  pole: V3;
  /** Fuß-Neigung in Grad in Weltkoordinaten (0 = flach, + = Zehen nach unten); null = neutral zum Unterschenkel */
  foot: number | null;
  /** Fußspitze nach außen (Grad, um die Sohlennormale) */
  yaw?: number;
  /** Zehen gegen den Vorfuß aufgestellt (Grad): gleich der Fußneigung = Zehen liegen flach auf */
  toe?: number;
}
export interface P3 {
  pelvis: V3;
  /** Neigung des Beckens nach vorne (Grad); −90 = Rückenlage, 90 = Bauchlage */
  pitch: number;
  /** zusätzliche Beugung der Wirbelsäule (Grad, + = einrollen) */
  spine: number;
  /** Anteil dieser Beugung im Brustkorb (Standard 0,5; Rest in der Lendenwirbelsäule) */
  curl?: number;
  /** Kopf zusätzlich nach vorne (Grad) */
  chin?: number;
  /** Drehung des Oberkörpers um die Längsachse (Grad) */
  twist?: number;
  /** ganzer Körper zur Seite gekippt (Grad, + = Kopf zur rechten Körperseite) – z. B. Seitstütz */
  roll?: number;
  /** ganzer Körper um die Senkrechte gedreht (Grad, + = nach links) */
  yaw?: number;
  /** Wirbelsäule zur Seite geneigt (Grad, + = nach rechts) */
  side?: number;
  /** Schultern hochziehen (Grad) */
  shrug: number;
  /** Schlüsselbein fest auf diesem Winkel halten (Fliegende: Schultern bleiben durchgehend gleich hoch) statt mit dem Arm mitzugehen */
  clav?: number;
  /** Fingerbeugung (Grad) */
  fist: number;
  R: { arm: Arm3; leg: Leg3 };
  L: { arm: Arm3; leg: Leg3 };
  /** Handgelenk darf seitlich abknicken, damit die Knöchellinie dem Griff folgt (Stange im Nacken) */
  wristDev?: boolean;
  /** Griff besonders genau auf das Ziel rechnen (feste Hände an einer Stange im Nacken o. ä.) */
  exactGrip?: boolean;
  /** Oberarm ruht (Curls, Trizeps, Seitheben): bei fast gestrecktem Arm gilt die Ellenbogen-Vorgabe statt der seitlichen Handlage */
  calmArm?: boolean;
  /** Hängen (Klimmzug): Griffe bleiben, wo sie in `pose` sind (plus `lift` nach oben) – der ganze Körper wird verschoben */
  anchor?: { pose: P3; lift: number };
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
      wristExt: a[s].arm.wristExt !== undefined || b[s].arm.wristExt !== undefined ? mixN(a[s].arm.wristExt ?? 0, b[s].arm.wristExt ?? 0, k) : undefined,
    },
    leg: {
      ankle: mixV(a[s].leg.ankle, b[s].leg.ankle, k),
      pole: mixV(a[s].leg.pole, b[s].leg.pole, k),
      foot: mixF(a[s].leg.foot, b[s].leg.foot, k),
      yaw: mixN(a[s].leg.yaw ?? 0, b[s].leg.yaw ?? 0, k),
      toe: mixN(a[s].leg.toe ?? 0, b[s].leg.toe ?? 0, k),
    },
  });
  return {
    pelvis: mixV(a.pelvis, b.pelvis, k),
    pitch: mixN(a.pitch, b.pitch, k),
    spine: mixN(a.spine, b.spine, k),
    curl: a.curl,
    chin: a.chin === undefined ? undefined : mixN(a.chin, b.chin ?? 0, k),
    twist: mixN(a.twist ?? 0, b.twist ?? 0, k),
    roll: mixN(a.roll ?? 0, b.roll ?? 0, k),
    yaw: mixN(a.yaw ?? 0, b.yaw ?? 0, k),
    side: mixN(a.side ?? 0, b.side ?? 0, k),
    shrug: mixN(a.shrug, b.shrug, k),
    clav: a.clav,
    fist: mixN(a.fist, b.fist, k),
    R: side('R'),
    L: side('L'),
    anchor: a.anchor,
    wristDev: a.wristDev,
    exactGrip: a.exactGrip,
    calmArm: a.calmArm,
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
/** Der Fuß der Figur zeigt in der Bindpose einige Grad nach innen – ausgleichen, damit 0° wirklich geradeaus ist */
const FOOT_BIND = 4;
const qA = new THREE.Quaternion();
const qB = new THREE.Quaternion();
const mBasis = new THREE.Matrix4();
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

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
function aimChain(b: Body3D, c: Chain, midTarget: THREE.Vector3, aim: THREE.Vector3, pole: THREE.Vector3, calm = false) {
  const J = b.joints;
  const s = J[c.root].getWorldPosition(new THREE.Vector3());
  const u = midTarget.clone().sub(s).normalize();
  const mid = s.clone().addScaledVector(u, b.length[c.root]!);
  const f = aim.clone().sub(mid).normalize();
  // Beugeachse aus Ober- und Unterarm; die Pol-Richtung fließt immer leicht mit ein, damit die Achse bei fast
  // gestrecktem Gelenk nicht hin- und herspringt (sonst dreht sich der Oberarm schlagartig um bis zu 180°)
  const p = pole.clone().sub(u.clone().multiplyScalar(pole.dot(u)));
  const kp = p.lengthSq() > 1e-8 ? new THREE.Vector3().crossVectors(p.normalize(), u) : new THREE.Vector3();
  let k = new THREE.Vector3().crossVectors(u, f);
  k.addScaledVector(kp, 0.15 + (calm ? 0.85 : 0) * (1 - THREE.MathUtils.smoothstep(k.length(), 0.1, 0.7)));
  if (k.lengthSq() < 1e-8) k = kp.lengthSq() > 1e-8 ? kp : new THREE.Vector3(1, 0, 0);
  const axis = k.normalize().multiplyScalar(-c.bend);
  setWorldQuat(J[c.root], straightFrame(u, axis, qB).multiply(b.rest[c.root] ?? qA.identity()));
  setWorldQuat(J[c.mid], straightFrame(f, axis, qB).multiply(b.rest[c.mid] ?? qA.identity()));
}

/**
 * Finger beugen: `fist` (Grad) war bisher der Winkel im Fingergrundgelenk der ganzen Hand. Echte Finger verteilen das
 * Umgreifen auf drei Gelenke (Grund-, Mittel-, Endgelenk ~ 0,8 : 1,15 : 0,75, an den anatomischen Grenzen gekappt);
 * der Daumen legt sich halb so weit an. Ohne Fingerglieder (alte Testdaten) bleibt alles beim Alten.
 */
const CURL = [
  [0.8, 90],
  [1.15, 105],
  [0.75, 75],
] as const;
const THUMB = [
  [0.6, 55],
  [0.35, 35],
  [0.5, 45],
] as const;
const gripRest: Partial<Record<Side, THREE.Vector3>> = {};
function curlFingers(b: Body3D, side: Side, fist: number) {
  const ph = b.phalanges?.[side];
  if (!ph?.length) return;
  // Greifen (Faust ≥ ~60°): Finger umschließen eine Stange, die in der Handfläche liegt; darunter einfache Beugung
  const s = THREE.MathUtils.smoothstep(fist, 45, 75);
  const wrap = s > 0 ? wrapFor(b, side) : null;
  for (const p of ph) {
    const [f, max] = (p.finger === 1 ? THUMB : CURL)[p.k - 1];
    const plain = R(Math.min(max, Math.max(0, fist) * f));
    const ang = wrap && p.finger > 1 ? plain + (wrap.angles[p.finger][p.k - 1] - plain) * s : plain;
    p.bone.quaternion.setFromAxisAngle(p.axis, ang);
    // beim Greifen Finger zusammenführen (Ruhehaltung ist gespreizt)
    if (wrap && p.k === 1 && p.finger > 1) p.bone.quaternion.premultiply(qA.identity().slerp(wrap.adduct[p.finger], s));
  }
  // Griffpunkt (Achse von Stange/Griff) = Mitte der umgriffenen Stange
  const grip = b.grip[side];
  const wrist = b.joints[`wrist${side}`];
  gripRest[side] ??= grip.position.clone();
  wrist.updateMatrixWorld(true);
  if (wrap) {
    const c = b.joints[`fingers${side}`].worldToLocal(wrist.localToWorld(wrap.center.clone()));
    grip.position.copy(gripRest[side]!).lerp(c, s);
  } else grip.position.copy(gripRest[side]!);
  wrist.updateMatrixWorld(true);
  poseThumb(b, side, fist);
}

/**
 * Umgriff: Stange (Radius BAR_R) liegt quer in der Handfläche vor den Fingergrundgelenken; jeder Finger wird so gebeugt,
 * dass seine Innenseite (am Modell gemessene Polsterdicke je Glied) auf der Stange aufliegt, ohne einzudringen.
 * Die Knochen liegen nah am Handrücken – daher der große Abstand der Stangenachse zu den Knöcheln.
 * Einmal je Hand gelöst (im Handgelenk-Raum, unabhängig von Haltung und Faustwinkel).
 */
const BAR_R = 0.015;
const PAD = [0.019, 0.0165, 0.014];
const PALM = 0.028;
const ADDUCT = 1.25;
const wrapCache = new Map<string, { angles: Record<number, number[]>; adduct: Record<number, THREE.Quaternion>; center: THREE.Vector3 }>();
function wrapFor(b: Body3D, side: Side) {
  let w = wrapCache.get(side);
  if (!w) wrapCache.set(side, (w = solveWrap(b, side)));
  return w;
}
function solveWrap(b: Body3D, side: Side) {
  const ph = b.phalanges![side];
  const bone = (f: number, k: number) => ph.find((p) => p.finger === f && p.k === k)!;
  const fingers = [2, 3, 4, 5];
  // Handfläche: Normale (Beugerichtung der Grundglieder), Mitte der Grundgelenke, Handrichtung
  const n = new THREE.Vector3();
  const mid = new THREE.Vector3();
  for (const f of fingers) {
    const p1 = bone(f, 1);
    n.add(new THREE.Vector3().crossVectors(p1.axis, bone(f, 2).bone.position.clone().normalize()));
    mid.add(p1.bone.position);
  }
  n.normalize();
  mid.multiplyScalar(1 / fingers.length);
  const u = mid.clone().normalize();
  const kdir = b.knuckleAxis[side].clone();
  kdir.sub(n.clone().multiplyScalar(kdir.dot(n))).normalize();
  const center = mid
    .clone()
    .addScaledVector(n, PALM + BAR_R)
    .addScaledVector(u, -0.004);
  const radial = (p: THREE.Vector3) => {
    const d = p.clone().sub(center);
    return d.sub(kdir.clone().multiplyScalar(d.dot(kdir))).length();
  };
  const angles: Record<number, number[]> = {};
  // Zusammenführen: Grundglied in der Handebene parallel zum Mittelfinger drehen
  const adduct: Record<number, THREE.Quaternion> = {};
  const inPalm = (v: THREE.Vector3) =>
    v
      .clone()
      .sub(n.clone().multiplyScalar(v.dot(n)))
      .normalize();
  const mDir = inPalm(bone(3, 2).bone.position);
  for (const f of fingers) {
    const d = inPalm(bone(f, 2).bone.position);
    adduct[f] = new THREE.Quaternion().setFromAxisAngle(n, Math.atan2(n.dot(new THREE.Vector3().crossVectors(d, mDir)), d.dot(mDir)) * ADDUCT);
  }
  const q1 = new THREE.Quaternion(),
    q2 = new THREE.Quaternion(),
    q3 = new THREE.Quaternion(),
    qa = new THREE.Quaternion();
  for (const f of fingers) {
    const [b1, b2, b3] = [1, 2, 3].map((k) => bone(f, k));
    const p1 = b1.bone.position.clone();
    const d12 = b2.bone.position.clone();
    const d23 = b3.bone.position.clone();
    const dTip = d23.clone().multiplyScalar(0.85);
    const p2 = new THREE.Vector3(),
      p3 = new THREE.Vector3(),
      tip = new THREE.Vector3(),
      c = new THREE.Vector3();
    const cost = (x: number[]) => {
      if (x[0] < 0 || x[0] > R(95) || x[1] < 0 || x[1] > R(110) || x[2] < 0 || x[2] > R(85)) return 1e9;
      q1.setFromAxisAngle(b1.axis, x[0]).premultiply(adduct[f]);
      q2.copy(q1).multiply(qa.setFromAxisAngle(b2.axis, x[1]));
      q3.copy(q2).multiply(qa.setFromAxisAngle(b3.axis, x[2]));
      p2.copy(d12).applyQuaternion(q1).add(p1);
      p3.copy(d23).applyQuaternion(q2).add(p2);
      tip.copy(dTip).applyQuaternion(q3).add(p3);
      let e = 0;
      const segs: [THREE.Vector3, THREE.Vector3, number][] = [
        [p1, p2, BAR_R + PAD[0]],
        [p2, p3, BAR_R + PAD[1]],
        [p3, tip, BAR_R + PAD[2]],
      ];
      segs.forEach(([a, z, r0], k) => {
        for (const t of k === 0 ? [0.5, 0.75, 1] : [0.25, 0.5, 0.75, 1]) {
          const r = radial(c.copy(a).lerp(z, t));
          const d = r - r0;
          // anliegen (leicht gewichtet), nie eindringen (stark)
          e += d * d * (d < 0 ? 400 : 1);
        }
      });
      return e;
    };
    let best = [R(60), R(80), R(50)];
    let bestE = cost(best);
    for (let a1 = 0; a1 <= 95; a1 += 5)
      for (let a2 = 0; a2 <= 110; a2 += 5)
        for (let a3 = 0; a3 <= 80; a3 += 10) {
          const x = [R(a1), R(a2), R(a3)];
          const e = cost(x);
          if (e < bestE) {
            bestE = e;
            best = x;
          }
        }
    for (let step = R(4); step > R(0.2); step *= 0.5)
      for (let it = 0, moved = true; moved && it < 30; it++) {
        moved = false;
        for (let i = 0; i < 3; i++)
          for (const d of [step, -step]) {
            best[i] += d;
            const e = cost(best);
            if (e < bestE) {
              bestE = e;
              moved = true;
            } else best[i] -= d;
          }
      }
    angles[f] = best;
  }
  return { angles, adduct, center };
}
/**
 * Daumen: legt sich beim Greifen um den Griff und mit der Kuppe auf das Mittelglied von Zeige-/Mittelfinger – ohne Stange
 * oder Finger zu durchdringen. Gelöst wird einmal je Hand und Faustwinkel (im Handgelenk-Raum, also unabhängig von der
 * Armhaltung) mit einer kleinen Suche über Sattelgelenk (3 Achsen), Grund- und Endgelenk.
 */
const thumbCache = new Map<string, THREE.Quaternion[]>();
function poseThumb(b: Body3D, side: Side, fist: number) {
  const ph = b.phalanges![side];
  const th = [1, 2, 3].map((k) => ph.find((p) => p.finger === 1 && p.k === k)!);
  const key = `${side}${Math.round(fist / 5) * 5}`;
  let qs = thumbCache.get(key);
  if (!qs) {
    qs = solveThumb(b, side, Math.round(fist / 5) * 5, th);
    thumbCache.set(key, qs);
  }
  th.forEach((p, i) => p.bone.quaternion.copy(qs[i]));
}
function solveThumb(b: Body3D, side: Side, fist: number, th: NonNullable<Body3D['phalanges']>[Side]) {
  const wrist = b.joints[`wrist${side}`];
  const ph = b.phalanges![side];
  const L = (o: THREE.Object3D) => wrist.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
  const bone = (f: number, k: number) => ph.find((p) => p.finger === f && p.k === k)!.bone;
  const relaxed = [new THREE.Quaternion(), new THREE.Quaternion().setFromAxisAngle(th[1].axis, R(15)), new THREE.Quaternion().setFromAxisAngle(th[2].axis, R(15))];
  const s = THREE.MathUtils.smoothstep(fist, 40, 70);
  if (s === 0) return relaxed;
  // Fingerkette (bereits gebeugt) als Segmente im Handgelenk-Raum
  const segs: [THREE.Vector3, THREE.Vector3][] = [];
  for (const f of [2, 3, 4, 5]) {
    const pts = [1, 2, 3].map((k) => L(bone(f, k)));
    const m3 = bone(f, 3);
    pts.push(wrist.worldToLocal(m3.localToWorld(m3.position.clone().multiplyScalar(0.85))));
    for (let i = 0; i < 3; i++) segs.push([pts[i], pts[i + 1]]);
  }
  const gripC = L(b.grip[side]);
  const barDir = b.knuckleAxis[side].clone().normalize();
  // Ziel: außen auf den Mittelgliedern von Zeige- und Mittelfinger (wie beim echten Kraftgriff)
  const target = L(bone(2, 2))
    .lerp(L(bone(2, 3)), THUMB_T)
    .lerp(L(bone(3, 2)).lerp(L(bone(3, 3)), THUMB_T), 0.35);
  const out = target.clone().sub(gripC);
  out.addScaledVector(barDir, -out.dot(barDir)).normalize();
  target.addScaledVector(out, THUMB_ON_FINGER);
  const p1 = th[0].bone.position.clone();
  const d12 = th[1].bone.position.clone();
  const d23 = th[2].bone.position.clone();
  const dTip = d23.clone().multiplyScalar(0.85);
  const q1 = new THREE.Quaternion(),
    qa = new THREE.Quaternion(),
    q2 = new THREE.Quaternion(),
    q3 = new THREE.Quaternion();
  const rv = new THREE.Vector3();
  const x2 = new THREE.Vector3(),
    x3 = new THREE.Vector3(),
    tip = new THREE.Vector3(),
    t = new THREE.Vector3(),
    c = new THREE.Vector3();
  const set = (x: number[]) => {
    rv.set(x[0], x[1], x[2]);
    const a = rv.length();
    q1.setFromAxisAngle(a > 1e-9 ? rv.clone().divideScalar(a) : X, a);
    q2.copy(q1).multiply(qa.setFromAxisAngle(th[1].axis, x[3]));
    q3.copy(q2).multiply(qa.setFromAxisAngle(th[2].axis, x[4]));
    x2.copy(d12).applyQuaternion(q1).add(p1);
    x3.copy(d23).applyQuaternion(q2).add(x2);
    tip.copy(dTip).applyQuaternion(q3).add(x3);
  };
  const distSeg = (p: THREE.Vector3, a: THREE.Vector3, e: THREE.Vector3) => {
    t.subVectors(e, a);
    const u = THREE.MathUtils.clamp(c.subVectors(p, a).dot(t) / t.lengthSq(), 0, 1);
    return c.copy(a).addScaledVector(t, u).distanceTo(p);
  };
  const cost = (x: number[]) => {
    if (Math.hypot(x[0], x[1], x[2]) > R(100) || x[3] < 0 || x[3] > R(60) || x[4] < R(-10) || x[4] > R(80)) return 1e9;
    set(x);
    let e = tip.distanceToSquared(target) * 1e4;
    const chain: [THREE.Vector3, THREE.Vector3][] = [
      [p1, x2],
      [x2, x3],
      [x3, tip],
    ];
    for (let ci = 0; ci < 3; ci++) {
      const [a, z] = chain[ci];
      for (let k = ci === 0 ? 0.5 : 0; k <= 1.001; k += 0.25) {
        const p = a.clone().lerp(z, k);
        // Abstand zur Griffachse: mindestens Stangenradius plus Daumenpolster
        const r = c.subVectors(p, gripC).addScaledVector(barDir, -c.dot(barDir)).length();
        const pen = THUMB_BAR - r;
        if (pen > 0 && fist >= 45) e += pen * pen * 4e5;
        // nicht in die Finger (Kuppe darf aufliegen)
        const minF = ci === 2 && k > 0.7 ? THUMB_TIP_GAP : THUMB_GAP;
        for (const [sa, sb] of segs) {
          const dd = minF - distSeg(p, sa, sb);
          if (dd > 0) e += dd * dd * 4e5;
        }
      }
    }
    // möglichst natürlich: kleine Gelenkwinkel bevorzugen
    return e + 0.02 * (x[0] * x[0] + x[1] * x[1] + x[2] * x[2]) + 0.01 * (x[3] * x[3] + x[4] * x[4]);
  };
  // grobe Zufallssuche (fester Startwert → immer dasselbe Ergebnis), dann Koordinatenabstieg ab den besten Kandidaten
  let seed = 12345;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const cands: { x: number[]; e: number }[] = [];
  for (let i = 0; i < 2500; i++) {
    const x = [rnd() * 1.4, rnd() * 1.4, rnd() * 1.4, (rnd() * 0.5 + 0.5) * R(60), (rnd() * 0.5 + 0.5) * R(85) - R(5)];
    const e = cost(x);
    if (e < 1e9) cands.push({ x, e });
  }
  cands.sort((p, q) => p.e - q.e);
  let best: number[] = [0, 0, 0, R(30), R(30)];
  let bestE = cost(best);
  for (const { x: x0 } of cands.slice(0, 6)) {
    const x = [...x0];
    let e = cost(x);
    for (let step = 0.15; step > 0.003; step *= 0.6) {
      for (let it = 0, moved = true; moved && it < 40; it++) {
        moved = false;
        for (let i = 0; i < 5; i++)
          for (const d of [step, -step]) {
            x[i] += d;
            const n = cost(x);
            if (n < e) {
              e = n;
              moved = true;
            } else x[i] -= d;
          }
      }
    }
    if (e < bestE) {
      bestE = e;
      best = x;
    }
  }
  set(best);
  return [q1.clone(), new THREE.Quaternion().setFromAxisAngle(th[1].axis, best[3]), new THREE.Quaternion().setFromAxisAngle(th[2].axis, best[4])].map((q, i) =>
    relaxed[i].clone().slerp(q, s),
  );
}
// Daumen: Polsterdicken wie bei den Fingern (Knochen nah am Rücken), Abstand zur Stangenachse und zu den Fingern
const THUMB_BAR = BAR_R + 0.016;
const THUMB_GAP = 0.0152;
const THUMB_TIP_GAP = 0.0128;
const THUMB_ON_FINGER = 0.016;
const THUMB_T = 0.3;

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();

/** so weit ist die Hand der Figur in Ruhe eingedreht (Grad), siehe ARM_ROLL */
const SUPINE = ARM_ROLL;
/** Unterarm so um die eigene Achse drehen, dass die Knöchelachse möglichst `grip` folgt (verteilt Ellenbogen/Handgelenk) */
function twistForGrip(b: Body3D, side: Side, grip: THREE.Vector3 | null) {
  const elbow = b.joints[`elbow${side}`];
  const wrist = b.joints[`wrist${side}`];
  const a = wrist.getWorldPosition(tmp).sub(elbow.getWorldPosition(tmp2)).normalize();
  // Ruhelage ist die leicht eingedrehte Hand; von dort dreht der Unterarm weit nach außen (Handfläche oben), kaum weiter nach innen
  const out = R(side === 'L' ? -SUPINE : SUPINE);
  let ang = out;
  if (grip) {
    wrist.getWorldQuaternion(qA);
    const k = b.knuckleAxis[side].clone().applyQuaternion(qA).applyAxisAngle(a, out);
    const kp = k.sub(a.clone().multiplyScalar(k.dot(a)));
    const gp = grip.clone().sub(a.clone().multiplyScalar(grip.dot(a)));
    if (kp.lengthSq() > 1e-6 && gp.lengthSq() > 1e-6) {
      // Griffachse fast parallel zum Unterarm: Drehung ist dann unbestimmt und sprang zwischen ±180° – weich ausblenden
      const clear = THREE.MathUtils.smoothstep(Math.sqrt(gp.lengthSq() / Math.max(grip.lengthSq(), 1e-9)), 0.2, 0.45);
      kp.normalize();
      gp.normalize();
      ang += Math.atan2(a.dot(new THREE.Vector3().crossVectors(kp, gp)), kp.dot(gp)) * clear;
    }
  }
  for (const [bone, share] of [
    [elbow, 0.65],
    [wrist, 0.35],
  ] as const) {
    bone.getWorldQuaternion(qA);
    setWorldQuat(bone, qB.setFromAxisAngle(a, ang * share).multiply(qA));
  }
}

/**
 * Handgelenk seitlich abknicken (Speichen-/Ellenseite, je ±25°), bis die Knöchellinie dem Griff folgt – sonst läuft
 * z. B. bei der Kniebeuge die Stange schräg durch die Faust, weil der Unterarm nicht genau senkrecht zur Stange steht.
 */
const DEVIATE = R(25);
function deviateWrist(b: Body3D, side: Side, grip: THREE.Vector3) {
  const wrist = b.joints[`wrist${side}`];
  const a = wrist.getWorldPosition(tmp).sub(b.joints[`elbow${side}`].getWorldPosition(tmp2)).normalize();
  wrist.getWorldQuaternion(qA);
  const k = b.knuckleAxis[side].clone().applyQuaternion(qA);
  const n = new THREE.Vector3().crossVectors(a, k);
  if (n.lengthSq() < 1e-6) return;
  n.normalize();
  const g = grip.clone().normalize();
  const gp = g.sub(n.clone().multiplyScalar(g.dot(n)));
  if (gp.lengthSq() < 0.04) return;
  gp.normalize();
  const raw = Math.atan2(n.dot(new THREE.Vector3().crossVectors(k, gp)), k.dot(gp));
  // Griff fast quer dazu: Richtung unbestimmt (würde zwischen ±25° springen) – weich ausblenden
  const ang = THREE.MathUtils.clamp(raw, -DEVIATE, DEVIATE) * (1 - THREE.MathUtils.smoothstep(Math.abs(raw), R(50), R(80)));
  setWorldQuat(wrist, qB.setFromAxisAngle(n, ang).multiply(qA));
}

/**
 * Halbe Drehung des Oberarms. Über Kopf ist der Arm insgesamt um mehr als 180° gedreht; der kürzere Weg läge dann auf der
 * anderen Seite und die Schulter klappte schlagartig um. ROLL_MAX: ab dieser Drehung ist es die Fortsetzung der Gegenrichtung.
 */
const ROLL_MAX = R(168);
function halfTurn(q: THREE.Quaternion, armDir: THREE.Vector3, side: Side, out: THREE.Quaternion) {
  const s = q.w < 0 ? -1 : 1;
  const along = (s * (q.x * armDir.x + q.y * armDir.y + q.z * armDir.z)) / armDir.length();
  const roll = 2 * Math.atan2(along, s * q.w) * (side === 'R' ? 1 : -1);
  const f = roll > ROLL_MAX ? -s : s;
  // halber Winkel = Mittel aus Ruhelage und Drehung; bei fast 360° kämen beide zur Deckung, so weit dreht kein Arm
  return out.set(q.x * f, q.y * f, q.z * f, q.w * f + 1).normalize();
}

/** Halbe Hebung des Oberarms auf dem kürzesten Weg, also seitlich hoch und ohne Eindrehen */
function sideways(q: THREE.Quaternion, armDir: THREE.Vector3, out: THREE.Quaternion) {
  const from = armDir.clone().normalize();
  const to = from.clone().applyQuaternion(q);
  return out.setFromUnitVectors(from, to.add(from).normalize());
}
const half = new THREE.Quaternion();

/** Arm über Kopf: 0 = höchstens waagerecht zum Brustkorb, 1 = klar darüber */
export function overhead(chest: THREE.Object3D, shoulder: THREE.Object3D, elbow: THREE.Object3D) {
  const arm = elbowAt.setFromMatrixPosition(elbow.matrixWorld).sub(shoulderAt.setFromMatrixPosition(shoulder.matrixWorld)).normalize();
  const down = shoulderAt.set(0, -1, 0).transformDirection(chest.matrixWorld);
  return THREE.MathUtils.smoothstep(THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(arm.dot(down), -1, 1))), 90, 140);
}
const elbowAt = new THREE.Vector3();
const shoulderAt = new THREE.Vector3();

/** Arme per IK auf die Ziele der Pose stellen (Schlüsselbeine müssen schon stehen) */
function solveArms(b: Body3D, p: P3) {
  const J = b.joints;
  for (const side of ['R', 'L'] as const) {
    const arm = p[side].arm;
    const sh = J[`shoulder${side}`].getWorldPosition(new THREE.Vector3());
    const place = (a: V3) =>
      !arm.space || arm.space === 'shoulder' ? new THREE.Vector3(a[0], sh.y + a[1], sh.z + a[2]) : arm.space === 'world' ? v(a) : J[arm.space].localToWorld(v(a));
    const target = place(arm.hand);
    const pole = v(arm.pole);
    if (arm.poleInSpace && arm.space && arm.space !== 'shoulder' && arm.space !== 'world') pole.applyQuaternion(J[arm.space].getWorldQuaternion(new THREE.Quaternion()));
    const chain: Chain = { root: `shoulder${side}`, mid: `elbow${side}`, end: `wrist${side}`, bend: 1 };
    // Griffpunkt liegt vor dem Handgelenk: Ziel des Handgelenks iterativ nachführen
    const wristTarget = target.clone().sub(target.clone().sub(sh).normalize().multiplyScalar(0.08));
    const elbowT = arm.elbow ? place(arm.elbow) : null;
    // Griffpunkt liegt vor dem Handgelenk: Versatz Handgelenk→Griff messen, Handgelenk auf „Ziel − Versatz“ setzen.
    // Der Versatz ändert sich von Schritt zu Schritt kaum → konvergiert auch bei gestrecktem oder stark gebeugtem Arm.
    // Abgestützte Hand (stark überstrecktes Handgelenk) pendelt sonst: dort länger und gedämpft nachführen.
    const steps = arm.wristExt ? 25 : p.exactGrip ? 14 : 5;
    for (let it = 0; it < steps; it++) {
      J[`wrist${side}`].quaternion.identity();
      if (elbowT) aimChain(b, chain, elbowT, wristTarget, pole, p.calmArm);
      else solveChain(b, chain, wristTarget, pole);
      twistForGrip(b, side, arm.grip ? v(arm.grip) : null);
      if (arm.grip && p.wristDev) deviateWrist(b, side, v(arm.grip));
      if (arm.wristExt) {
        J[`wrist${side}`].quaternion.multiply(qB.setFromAxisAngle(b.knuckleAxis[side], R(-arm.wristExt) * (side === 'R' ? 1 : -1)));
        J[`wrist${side}`].updateMatrixWorld(true);
      }
      const g = b.grip[side].getWorldPosition(new THREE.Vector3());
      const w = J[`wrist${side}`].getWorldPosition(new THREE.Vector3());
      if (g.distanceToSquared(target) < 1e-6) break;
      const next = target.clone().sub(g.sub(w));
      if (it < 5) wristTarget.copy(next);
      else wristTarget.lerp(next, 0.4);
    }
    // Deltamuskel-Hilfsgelenk: halbe Drehung des Oberarms
    const h = b.delt?.[side];
    if (h) {
      halfTurn(J[`shoulder${side}`].quaternion, J[`elbow${side}`].position, side, h.quaternion);
      // über Kopf: seitlich hoch statt nach vorn durch, und die gestreckte Schulter liegt enger an
      const up = overhead(J.chest, J[`shoulder${side}`], J[`elbow${side}`]);
      sideways(J[`shoulder${side}`].quaternion, J[`elbow${side}`].position, half);
      h.quaternion.slerp(half, up);
      h.scale.setScalar(1 - 0.35 * up);
      h.updateMatrixWorld(true);
    }
  }
}

/** Pose anwenden */
const anchorGrip = new WeakMap<Body3D, WeakMap<P3, THREE.Vector3>>();
const gripMid = (b: Body3D) => b.grip.R.getWorldPosition(new THREE.Vector3()).add(b.grip.L.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5);
export function applyP3(b: Body3D, p: P3) {
  if (p.anchor) {
    const cache = anchorGrip.get(b) ?? anchorGrip.set(b, new WeakMap()).get(b)!;
    let g0 = cache.get(p.anchor.pose);
    if (!g0) {
      applyP3(b, { ...p.anchor.pose, anchor: undefined });
      cache.set(p.anchor.pose, (g0 = gripMid(b).add(new THREE.Vector3(0, p.anchor.lift, 0))));
    }
    applyP3(b, { ...p, anchor: undefined });
    b.root.position.add(g0.clone().sub(gripMid(b)));
    b.root.updateMatrixWorld(true);
    return;
  }
  const J = b.joints;
  b.root.position.set(0, 0, 0);
  J.pelvis.position.set(...p.pelvis);
  J.pelvis.quaternion.setFromAxisAngle(X, R(p.pitch));
  if (p.roll) J.pelvis.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(Z, R(p.roll)));
  if (p.yaw) J.pelvis.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(Y, R(p.yaw)));
  // Beugung um die Querachse, Drehung um die eigene Längsachse (je zur Hälfte auf Lenden- und Brustwirbelsäule)
  const tw = new THREE.Quaternion().setFromAxisAngle(Y, R((p.twist ?? 0) * 0.5));
  if (p.side) tw.multiply(new THREE.Quaternion().setFromAxisAngle(Z, R(p.side * 0.5)));
  J.spine.quaternion.setFromAxisAngle(X, R(p.spine * (1 - (p.curl ?? 0.5)))).multiply(tw);
  J.chest.quaternion.setFromAxisAngle(X, R(p.spine * (p.curl ?? 0.5))).multiply(tw);
  // Kopf: beim Stehen/Beugen Blick halten, im Liegen in Verlängerung des Rumpfs
  const total = p.pitch + p.spine;
  const comp = Math.abs(total) <= 70 ? -0.35 * total : -0.35 * Math.sign(total) * 70 * Math.max(0, (90 - Math.abs(total)) / 20);
  J.neck.quaternion.setFromAxisAngle(X, R(comp * 0.6 + (p.chin ?? 0) * 0.6));
  J.head.quaternion.setFromAxisAngle(X, R(comp * 0.4 + (p.chin ?? 0) * 0.4));
  // Schulterblatt dreht beim Armheben mit (Verhältnis Oberarm : Schulterblatt etwa 2 : 1 ab ~30°).
  // Maßgeblich ist die Hebung des Oberarms – nicht die Richtung zur Hand (sonst zieht z. B. der Curl die Schultern hoch).
  // Erster Durchgang schätzt aus der Hand, zweiter nimmt den tatsächlich gelösten Oberarm (höchstens die Schätzung).
  const noClav = (globalThis as { HT_NOCLAV?: boolean }).HT_NOCLAV;
  const setClav = (side: Side, elev: number) => {
    // weicher Einsatz zwischen 20° und 40° (kein Knick bei 30° → Ellenbogen läuft ruhig)
    const e = Math.max(0, elev - 20);
    const lift = e < 20 ? (0.35 * e * e) / 40 : 0.35 * (e - 10);
    const clav = p.clav ?? (noClav ? 0 : Math.min(45, lift)) + p.shrug;
    J[`clavicle${side}`].quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), R((side === 'R' ? -1 : 1) * clav));
  };
  const guess = { R: 0, L: 0 };
  for (const side of ['R', 'L'] as const) {
    const arm = p[side].arm;
    // x ist hier absolut (Seitenlage der Hand), nur Höhe/Tiefe relativ zur Schulter
    const rel = !arm.space || arm.space === 'shoulder' ? v(arm.elbow ?? arm.hand) : new THREE.Vector3(0, -1, 0);
    if (arm.space === 'world') {
      J[`clavicle${side}`].quaternion.identity();
      rel.copy(v(arm.elbow ?? arm.hand)).sub(J[`shoulder${side}`].getWorldPosition(new THREE.Vector3()));
    }
    // seitlich zählt ab der Schulter (Hand auf Schulterhöhe weit außen = Arm gehoben, auch wenn sie nicht vor dem Körper ist)
    const side0 = arm.space === 'world' ? rel.x : rel.x - J[`shoulder${side}`].getWorldPosition(new THREE.Vector3()).x;
    guess[side] = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(-rel.clone().setX(side0).normalize().y, -1, 1)));
    setClav(side, guess[side]);
    J[`wrist${side}`].quaternion.identity();
    J[`fingers${side}`].quaternion.setFromAxisAngle(b.knuckleAxis[side], R(p.fist * (side === 'R' ? 1 : -1)));
    curlFingers(b, side, p.fist);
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
      const yaw = (leg.yaw ?? 0) + FOOT_BIND;
      setWorldQuat(ankle, new THREE.Quaternion().setFromAxisAngle(X, R(leg.foot)).multiply(qB.setFromAxisAngle(Y, R(side === 'R' ? -yaw : yaw))));
    }
    b.toes?.[side].quaternion.setFromAxisAngle(X, R(-(leg.toe ?? 0)));
  }
  b.root.updateMatrixWorld(true);
}
