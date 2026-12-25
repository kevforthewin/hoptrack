/**
 * Geräte für die 3D-Ansicht. Wie in 2D werden sie an Gelenkpositionen ausgerichtet:
 * feste Teile (Sitz, Lehne, Bank, Rahmen) an der Startpose, bewegte Teile (Griffe, Hebel, Polster, Kabel) in jedem Frame.
 * Steckgewicht-Maschinen bekommen einen Gewichtsstapel, der sich mit der Bewegung hebt;
 * Hebel laufen um einen festen Drehpunkt, der so gewählt ist, dass die Hebellänge über die Bewegung gleich bleibt.
 */
import * as THREE from 'three';
import type { Gear } from '../domain/movement';
import type { FrontGear } from '../domain/movementFront';
import type { Body3D, JointName } from './human3d';
import { MEDBALL_R } from './contacts3d';
import { FRONT_RACK, yz, type Spec3D } from './library3d';
import { moreGear } from './gearMore';
import { cushion, footRail, hub, makeMats, padBox, pipe, roller, setPipe, shadow, tube, weightStack, type Mats, type Stack } from './parts3d';

export const W = (b: Body3D, n: JointName) => b.joints[n].getWorldPosition(new THREE.Vector3());
export const mid = (a: THREE.Vector3, c: THREE.Vector3) => a.clone().add(c).multiplyScalar(0.5);
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const XAX = V(1, 0, 0);
export const gripPos = (b: Body3D, S: 'R' | 'L') => b.grip[S].getWorldPosition(new THREE.Vector3());
/** Objekt mit y-Achse von a nach c, x quer (Weltachse x) */
const alignY = (o: THREE.Object3D, a: THREE.Vector3, c: THREE.Vector3) => {
  const y = c.clone().sub(a).normalize();
  o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(XAX, y, XAX.clone().cross(y)));
  o.position.copy(mid(a, c));
};

/** Langhantel entlang x */
export function barbell(mats: Mats, length = 1.9, plateR = 0.2) {
  const g = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, length, 16), mats.chrome);
  bar.rotation.z = Math.PI / 2;
  g.add(bar);
  for (const s of [-1, 1]) {
    // Hülse, Scheiben (mit Rand), Verschluss
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 16), mats.chrome);
    sleeve.rotation.z = Math.PI / 2;
    sleeve.position.x = s * (length / 2 - 0.21);
    g.add(sleeve);
    for (const [i, r] of [plateR, plateR * 0.8].entries()) {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.045, 48), mats.plate);
      plate.rotation.z = Math.PI / 2;
      plate.position.x = s * (length / 2 - 0.12 - i * 0.05);
      g.add(plate);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(r - 0.012, 0.012, 8, 48), mats.plate);
      rim.rotation.y = Math.PI / 2;
      rim.position.x = plate.position.x;
      g.add(rim);
    }
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.04, 16), mats.accent);
    collar.rotation.z = Math.PI / 2;
    collar.position.x = s * (length / 2 - 0.2);
    g.add(collar);
  }
  return shadow(g);
}
/** Kurzhantel entlang z (Griffachse): Sechskant-Köpfe mit Gummi */
export function dumbbell(mats: Mats) {
  const g = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.16, 14), mats.chrome);
  handle.rotation.x = Math.PI / 2;
  g.add(handle);
  for (const s of [-1, 1]) {
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.065, 6), mats.pad);
    head.rotation.x = Math.PI / 2;
    head.position.z = s * 0.1;
    g.add(head);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.07, 12), mats.chrome);
    cap.rotation.x = Math.PI / 2;
    cap.position.z = s * 0.1;
    g.add(cap);
  }
  return shadow(g);
}
/** Trap Bar (Sechseck-Stange): Rahmen um die Füße, Griffe entlang z, Hülsen mit Scheiben außen (Mitte = Griffmitte) */
function trapBar(mats: Mats, gripX: number) {
  const g = new THREE.Group();
  const hx = gripX + 0.07;
  const zf = 0.42;
  const zm = 0.2;
  const pts = [V(0, 0, zf), V(hx, 0, zm), V(hx, 0, -zm), V(0, 0, -zf), V(-hx, 0, -zm), V(-hx, 0, zm)];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const c = pts[(i + 1) % pts.length];
    const p = pipe(0.016, mats.chrome);
    setPipe(p, a, c);
    g.add(p);
  }
  for (const s of [-1, 1]) {
    // Griff innen, quer verbunden mit dem Rahmen
    const grip = pipe(0.017, mats.pad);
    setPipe(grip, V(s * gripX, 0, -0.1), V(s * gripX, 0, 0.1));
    g.add(grip);
    for (const z of [-0.1, 0.1]) {
      const r = pipe(0.014, mats.chrome);
      setPipe(r, V(s * gripX, 0, z), V(s * hx, 0, z * 1.6));
      g.add(r);
    }
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.38, 16), mats.chrome);
    sleeve.rotation.z = Math.PI / 2;
    sleeve.position.x = s * (hx + 0.19);
    g.add(sleeve);
    for (const [i, r] of [0.225, 0.18].entries()) {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.045, 48), mats.plate);
      plate.rotation.z = Math.PI / 2;
      plate.position.x = s * (hx + 0.09 + i * 0.05);
      g.add(plate);
    }
  }
  return shadow(g);
}
/** Kettlebell: Kugel mit Bügel; Ursprung = Mitte des Bügels, Kugel hängt in -y */
function kettlebell(mats: Mats) {
  const g = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.085, 32, 20), mats.pad);
  ball.position.y = -0.12;
  ball.scale.y = 0.92;
  g.add(ball);
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 10, 32, Math.PI), mats.pad);
  bow.position.y = -0.055;
  g.add(bow);
  return shadow(g);
}
/** Griff am Gerät: gummierter Zylinder entlang der Griffachse (Kind des Griffpunkts) */
export function handleGrip(mats: Mats) {
  const h = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.14, 16), mats.pad);
  h.rotation.x = Math.PI / 2;
  return shadow(h);
}

interface Ctx {
  scene: THREE.Scene;
  b: Body3D;
  spec: Spec3D;
  /** Pose der Figur bei k setzen (für Startpositionen fester Teile) */
  pose: (k: number) => void;
}
type Updater = () => void;

/** Bezugspunkte der Figur in der aktuellen Pose */
export function snap(b: Body3D) {
  const hipC = mid(W(b, 'hipR'), W(b, 'hipL'));
  const neck = W(b, 'neck');
  const shC = mid(W(b, 'shoulderR'), W(b, 'shoulderL'));
  const kneeC = mid(W(b, 'kneeR'), W(b, 'kneeL'));
  const ankleC = mid(W(b, 'ankleR'), W(b, 'ankleL'));
  const grips = { R: gripPos(b, 'R'), L: gripPos(b, 'L') };
  const up = neck.clone().sub(hipC).normalize();
  // Rückseite des Rumpfs (in der Sagittalebene senkrecht zur Rumpfachse, nach hinten)
  const back = new THREE.Vector3(0, up.z, -up.y).normalize();
  return { hipC, neck, shC, kneeC, ankleC, grips, up, back, head: W(b, 'head') };
}
type Snap = ReturnType<typeof snap>;

/** Positionen über die Bewegung abtasten (k = 0 … 1), danach wieder Startpose */
function sampleK<T>(ctx: Ctx, f: () => T, ks = [0, 0.25, 0.5, 0.75, 1]): T[] {
  const out = ks.map((k) => (ctx.pose(k), f()));
  ctx.pose(0);
  return out;
}

/** Mittelpunkt (x/z) des Kreises durch die Punkte (Ausgleichskreis) – Drehachse eines waagerecht schwenkenden Hebels */
function circleCenterXZ(pts: THREE.Vector3[]): THREE.Vector3 | null {
  // x² + z² = 2·cx·x + 2·cz·z + c0 im Sinne kleinster Quadrate
  const A = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const r = [0, 0, 0];
  for (const p of pts) {
    const row = [2 * p.x, 2 * p.z, 1];
    const rhs = p.x * p.x + p.z * p.z;
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) A[i][j] += row[i] * row[j];
      r[i] += row[i] * rhs;
    }
  }
  const m = new THREE.Matrix3().set(A[0][0], A[0][1], A[0][2], A[1][0], A[1][1], A[1][2], A[2][0], A[2][1], A[2][2]);
  if (Math.abs(m.determinant()) < 1e-9) return null;
  const v = new THREE.Vector3(...r).applyMatrix3(m.invert());
  const y = pts.reduce((a, p) => a + p.y, 0) / pts.length;
  return new THREE.Vector3(v.x, y, v.y);
}

/**
 * Drehpunkt eines Hebels: im erlaubten Bereich (y/z) der Punkt mit möglichst gleichem Abstand
 * zu allen Griffpositionen – dann bleibt der Hebel starr und beschreibt eine echte Kreisbahn.
 */
export function bestPivot(pts: THREE.Vector3[], y: [number, number], z: [number, number], prefer?: THREE.Vector3) {
  let best = V(pts[0].x, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2);
  let bestScore = Infinity;
  for (let py = y[0]; py <= y[1] + 1e-9; py += 0.015)
    for (let pz = z[0]; pz <= z[1] + 1e-9; pz += 0.015) {
      const ds = pts.map((p) => Math.hypot(p.y - py, p.z - pz));
      const m = ds.reduce((a, c) => a + c, 0) / ds.length;
      const sd = Math.sqrt(ds.reduce((a, c) => a + (c - m) ** 2, 0) / ds.length);
      const score = sd + (prefer ? 0.02 * Math.hypot(prefer.y - py, prefer.z - pz) : 0);
      if (score < bestScore) {
        bestScore = score;
        best = V(pts[0].x, py, pz);
      }
    }
  return best;
}

/** Bereich (y, z) für den Drehpunkt der Griffhebel je Maschine */
function leverRegion(id: string, s: Snap, g0: THREE.Vector3): { y: [number, number]; z: [number, number]; prefer?: THREE.Vector3 } | null {
  const sh = s.shC;
  switch (id) {
    case 'press':
    case 'incline-press':
    case 'decline-press':
      // Drehpunkt über und hinter der Schulter: Hebel kommen über die Schultern nach vorne
      return { y: [sh.y + 0.3, sh.y + 0.6], z: [sh.z - 0.45, sh.z + 0.05], prefer: V(0, sh.y + 0.4, sh.z - 0.2) };
    case 'seated-dip':
      return { y: [s.hipC.y - 0.15, sh.y], z: [s.hipC.z - 0.9, s.hipC.z - 0.25] };
    case 'shoulder-press-machine':
      // Drehpunkt hinter der Lehne: Hebel kommen von hinten über die Schultern
      return { y: [sh.y - 0.35, sh.y + 0.15], z: [sh.z - 0.95, sh.z - 0.4], prefer: V(0, sh.y - 0.1, sh.z - 0.6) };
    case 'shrug-machine':
      // Drehpunkt vor dem Körper auf Griffhöhe (Hebel neben den Beinen)
      return { y: [g0.y - 0.25, g0.y + 0.1], z: [s.hipC.z + 0.45, s.hipC.z + 0.9] };
    case 'row-machine':
    case 'high-row':
      return { y: [sh.y + 0.15, sh.y + 0.9], z: [g0.z - 0.1, g0.z + 0.6], prefer: V(0, sh.y + 0.45, g0.z + 0.25) };
    case 'pullover':
      return { y: [sh.y - 0.12, sh.y + 0.15], z: [sh.z - 0.15, sh.z + 0.15] };
    case 'crunch':
      return { y: [s.hipC.y - 0.05, s.hipC.y + 0.35], z: [s.hipC.z - 0.25, s.hipC.z + 0.2] };
    default:
      return null;
  }
}

/** Maschinen mit Gewichtsstapel (Kabeltürme bekommen ihren Stapel im Kabel-Teil) */
const STACK_MACHINES = new Set([
  'press',
  'incline-press',
  'decline-press',
  'seated-dip',
  'row-machine',
  'high-row',
  'pullover',
  'preacher',
  'crunch',
  'leg-extension',
  'leg-curl-seated',
  'leg-curl-lying',
  'fly',
  'reverse-fly',
  'abductor',
  'adductor',
  'shoulder-press-machine',
  'lateral-raise-machine',
]);

export function buildGear(ctx: Ctx): { update: Updater } {
  const { scene, b, spec } = ctx;
  const ups: Updater[] = [];
  const kinds: (Gear | FrontGear)[] = spec.src.gear;
  const mats = makeMats();
  ctx.pose(0);
  const s0 = snap(b);
  let current = '';
  /** Teil hinzufügen; `kind` markiert, zu welchem Geräteteil es gehört (für die Kollisionsprüfung) */
  const add = <T extends THREE.Object3D>(o: T) => ((o.userData.kind = current), scene.add(o), o);
  const has = (k: string) => kinds.some((g) => g.k === k);
  /** Antrieb für den Gewichtsstapel: aktuelle Auslenkung in Metern */
  let driver: (() => number) | null = null;
  const stacks: { st: Stack; drive: () => number }[] = [];
  const placeStack = (pos: THREE.Vector3, face: THREE.Vector3, h = 2.0, drive?: () => number) => {
    const st = weightStack(pos, face, mats, h);
    add(st.group);
    stacks.push({ st, drive: drive ?? (() => (driver ? driver() * 0.6 : 0)) });
    return st;
  };
  /** Auslenkung eines Punkts gegenüber der Startpose */
  const displacement = (f: () => THREE.Vector3) => {
    const p0 = f().clone();
    return () => f().distanceTo(p0);
  };

  /** Sitz mit Polster, Sitzrohr und Fußgestell */
  /** Power-Rack: vier Säulen um die Figur, Sicherheitsablagen auf Höhe `restY`; gibt die z-Lagen der Säulen zurück */
  const powerRack = (restY: number) => {
    const zs = [s0.hipC.z - 0.45, s0.hipC.z + 0.55];
    for (const x of [-0.62, 0.62]) {
      for (const z of zs) add(tube(V(x, 0.04, z), V(x, 2.3, z), mats, 0.07));
      add(tube(V(x, 2.3, zs[0]), V(x, 2.3, zs[1]), mats, 0.065));
      add(footRail(V(x, 0, zs[0] - 0.05), V(x, 0, zs[1] + 0.05), mats));
      add(tube(V(x, restY, zs[0] - 0.04), V(x, restY, zs[1] + 0.04), mats, 0.045, mats.chrome));
    }
    for (const z of zs) add(tube(V(-0.62, 2.3, z), V(0.62, 2.3, z), mats, 0.065));
    return zs;
  };
  const seatTop = s0.hipC.y - 0.105;
  const addSeat = () => {
    const zc = s0.hipC.z + 0.06;
    add(padBox(0.42, 0.08, 0.44, V(0, seatTop - 0.04, zc), mats));
    add(tube(V(0, seatTop - 0.085, zc - 0.03), V(0, 0.04, zc - 0.03), mats, 0.07));
    add(footRail(V(-0.26, 0, zc - 0.03), V(0.26, 0, zc - 0.03), mats));
    add(footRail(V(0, 0, zc - 0.4), V(0, 0, zc + 0.3), mats));
  };

  for (const g of kinds) {
    current = g.k;
    switch (g.k) {
      case 'seat': {
        addSeat();
        if (spec.id === 'leg-press')
          // Haltegriffe neben dem Sitz (Hände greifen etwas, statt eine Faust in der Luft zu machen)
          for (const S of ['R', 'L'] as const) {
            b.grip[S].add(handleGrip(mats));
            // Stütze am vorderen Griffende senkrecht nach unten (nicht durch die Finger)
            const ax = V(0, 0, 1).applyQuaternion(b.grip[S].getWorldQuaternion(new THREE.Quaternion()));
            const end = s0.grips[S].clone().addScaledVector(ax, ax.z >= 0 ? 0.07 : -0.07);
            add(tube(end, V(end.x, Math.min(end.y - 0.05, s0.hipC.y - 0.12), end.z), mats, 0.03));
          }
        break;
      }
      case 'backrest':
      case 'bench': {
        if (spec.src.view === 'front' || spec.src.view === 'back') {
          // Frontansicht „bench“ = Sitz mit Lehne (Schulterdrücken mit Kurzhanteln)
          if (!has('seat')) addSeat();
          const a = s0.hipC.clone().addScaledVector(s0.back, 0.13);
          const c = s0.neck.clone().addScaledVector(s0.back, 0.13).addScaledVector(s0.up, 0.08);
          add(cushion(a, c, 0.36, 0.08, mats));
          const behind = mid(a, c).addScaledVector(s0.back, 0.06);
          add(tube(behind, behind.clone().addScaledVector(s0.back, 0.15).setY(0.04), mats, 0.06));
          break;
        }
        const lying = Math.abs(s0.up.y) < 0.75;
        // Lehne hinter bzw. Bank unter dem Rumpf. Der Rumpf reicht vorne ~13 cm, hinten ~7 cm über die Gelenklinie:
        // in Bauchlage liegt das Polster daher tiefer als in Rückenlage
        const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(b.joints.chest.getWorldQuaternion(new THREE.Quaternion()));
        // Schrägbank (Rumpf deutlich geneigt): Polster senkrecht hinter dem Rücken statt senkrecht darunter
        // Negativbank (Kopf tiefer): Polster folgt ebenfalls dem Rumpf
        const inclined = g.k === 'bench' && lying && (Math.abs(s0.up.y) > 0.3 || s0.up.y < -0.15);
        const n = g.k === 'bench' && lying && !inclined ? V(0, -1, 0) : s0.back;
        const prone = lying && fwd.y < -0.5;
        // Schrägbank: Oberkörper liegt angelehnt, Polster etwas weiter hinten
        const off = (prone ? 0.135 : 0.08) + 0.04 + (inclined || (g.k === 'bench' && !lying) ? 0.025 : 0);
        const decline = g.k === 'bench' && s0.up.y < -0.15;
        // Rückenlage: Bank endet am Gesäß (Beine gehen zum Boden), Bauchlage: Polster bis zu den Knien
        const a = s0.hipC
          .clone()
          .addScaledVector(n, off)
          .addScaledVector(s0.up, g.k === 'bench' && lying ? (prone ? -0.5 : decline ? -0.38 : -0.1) : -0.04);
        const c = s0.neck.clone().addScaledVector(n, off).addScaledVector(s0.up, 0.12);
        const w = spec.id === 'seated-dip' ? 0.22 : g.k === 'bench' ? 0.28 : 0.34;
        add(cushion(a, c, w, 0.085, mats));
        if (g.k === 'bench' && lying) {
          // Hantelbank: Längsrohr unter dem Polster, T-Füße an beiden Enden
          const under = (p: THREE.Vector3) => p.clone().addScaledVector(n, 0.07);
          add(tube(under(a), under(c), mats, 0.06));
          if (decline) {
            // Negativbank: Fußrolle vor den Sprunggelenken, sonst rutscht man kopfwärts ab
            const r = s0.ankleC.clone().add(V(0, 0.07, 0.115));
            add(roller(r, 0.46, 0.05, mats));
            const post = V(0, under(a).y - 0.04, r.z + 0.03);
            add(tube(under(a), post, mats, 0.05));
            add(tube(post, r, mats, 0.05));
          }
          for (const p of [a, c]) {
            const top = under(p);
            add(tube(top, top.clone().setY(0.04), mats, 0.06));
            add(footRail(top.clone().setX(-0.24), top.clone().setX(0.24), mats));
          }
        } else if (g.k === 'bench') {
          // Schrägbank: Sitz vor der Lehne, Stütze hinten, Fußgestell
          if (!has('seat')) add(padBox(0.3, 0.075, 0.34, V(0, seatTop - 0.04, s0.hipC.z + 0.1), mats));
          const low = a.y < c.y ? a : c;
          const high = a.y < c.y ? c : a;
          const brace = mid(low, high).addScaledVector(s0.back, 0.07);
          const braceFoot = brace.clone().addScaledVector(s0.back, 0.25).setY(0.04);
          add(tube(brace, braceFoot, mats, 0.055));
          const lowBack = low.clone().addScaledVector(s0.back, 0.06);
          add(tube(lowBack, lowBack.clone().setY(0.04), mats, 0.06));
          const zs = [lowBack.z, braceFoot.z];
          add(footRail(V(0, 0, Math.min(...zs) - 0.05), V(0, 0, Math.max(...zs) + 0.3), mats));
          for (const z of zs) add(footRail(V(-0.24, 0, z), V(0.24, 0, z), mats));
        } else {
          // Lehne einer Maschine: Rahmenrohr hinter dem Polster bis zum Boden
          const low = a.y < c.y ? a : c;
          const back = mid(a, c).addScaledVector(s0.back, 0.06);
          const lowBack = low.clone().addScaledVector(s0.back, 0.06);
          add(tube(back, lowBack, mats, 0.06));
          add(tube(lowBack, lowBack.clone().setY(0.04), mats, 0.06));
        }
        break;
      }
      case 'backPad': {
        // Hackenschmidt-Maschine: Schlitten auf zwei Schienen im Winkel des Rückens, mit Schulterpolstern und Griffen
        const pad = add(cushion(V(0, 0, 0), V(0, 0.62, 0), 0.34, 0.085, mats));
        const hips = sampleK(ctx, () => snap(b).hipC);
        const path = hips[hips.length - 1].clone().sub(hips[0]);
        const dir = path.lengthSq() > 1e-4 ? path.clone().normalize() : V(0, -0.7, -0.7).normalize();
        if (dir.y > 0) dir.negate();
        const p0 = s0.hipC.clone().addScaledVector(s0.back, 0.125 + 0.1);
        // Schienen: von knapp über dem Boden bis über die Schultern
        // Schienen enden auf Kniehöhe (darunter laufen sonst die Beine durch), Stütze von dort zum Boden
        const lowEnd = p0.clone().addScaledVector(dir, (p0.y - 0.42) / -dir.y);
        const highEnd = p0.clone().addScaledVector(dir, -1.15);
        const plateZ = s0.ankleC.z + 0.06;
        for (const x of [-0.27, 0.27]) {
          add(tube(lowEnd.clone().setX(x), highEnd.clone().setX(x), mats, 0.065));
          add(tube(lowEnd.clone().setX(x), lowEnd.clone().setX(x).setY(0.04), mats, 0.06));
          add(tube(highEnd.clone().setX(x), highEnd.clone().setX(x).setY(0.04), mats, 0.06));
          add(footRail(V(x * 1.1, 0, plateZ + 0.25), highEnd.clone().setX(x * 1.1), mats));
        }
        add(tube(highEnd.clone().setX(-0.3), highEnd.clone().setX(0.3), mats, 0.06));
        add(tube(lowEnd.clone().setX(-0.3), lowEnd.clone().setX(0.3), mats, 0.055));
        // Schlitten (Querrohr hinter dem Polster), Schulterpolster und Plattenhorn fahren mit
        const carriage = add(tube(V(-0.3, 0, 0), V(0.3, 0, 0), mats, 0.06));
        const shPads = [0, 1].map(() => add(cushion(V(0, 0, 0), V(0, 0.2, 0), 0.09, 0.075, mats)));
        const shArms = [0, 1].map(() => add(pipe(0.02, mats.frame)));
        const horn = add(pipe(0.025, mats.chrome));
        const plate = add(shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.045, 48), mats.plate)));
        ups.push(() => {
          const s = snap(b);
          const a = s.hipC.clone().addScaledVector(s.back, 0.125);
          const c = s.neck.clone().addScaledVector(s.back, 0.125).addScaledVector(s.up, 0.1);
          alignY(pad, a, c);
          const cm = mid(a, c).addScaledVector(s.back, 0.1);
          carriage.position.copy(cm);
          for (const [i, S] of (['R', 'L'] as const).entries()) {
            const sh = W(b, `shoulder${S}`);
            // Polster liegt auf der Schulter, von hinten nach vorne
            const top = sh
              .clone()
              .setX(sh.x * 0.7)
              .addScaledVector(s.up, 0.14);
            const rear = top.clone().addScaledVector(s.back, 0.1);
            const front = top.clone().addScaledVector(s.back, -0.1);
            alignY(shPads[i], rear, front);
            setPipe(
              shArms[i],
              rear.clone().addScaledVector(s.back, 0.02),
              c
                .clone()
                .setX(sh.x * 0.6)
                .addScaledVector(s.back, 0.05),
            );
          }
          // Horn auf der vom Betrachter abgewandten Seite
          const hornA = cm.clone().setX(-0.3);
          setPipe(horn, hornA, hornA.clone().setX(-0.52));
          plate.position.copy(hornA.clone().setX(-0.42));
          plate.rotation.set(0, 0, Math.PI / 2);
        });
        for (const S of ['R', 'L'] as const) b.grip[S].add(handleGrip(mats));
        break;
      }
      case 'chestPad': {
        const c = s0.hipC.clone().lerp(s0.neck, 0.58).addScaledVector(s0.back, -0.16);
        add(padBox(0.3, 0.3, 0.075, c, mats));
        const arm = c.clone().add(V(0, 0, 0.32));
        add(tube(c.clone().add(V(0, 0, 0.05)), arm, mats, 0.05));
        add(tube(arm, arm.clone().setY(0.04), mats, 0.065));
        add(footRail(arm.clone().setX(-0.25), arm.clone().setX(0.25), mats));
        break;
      }
      case 'hipPad': {
        // 45°-Hyperextension: zwei Hüftpolster, Fersenrolle, Fußplatte, Rahmen schräg zum Boden
        const thigh = s0.kneeC.clone().sub(s0.hipC).normalize();
        const kp = new THREE.Vector3(...spec.frames[0].R.leg.pole).setX(0);
        const front = kp.sub(thigh.clone().multiplyScalar(kp.dot(thigh))).normalize();
        const c = s0.hipC
          .clone()
          .addScaledVector(thigh, 0.2)
          .addScaledVector(front, 0.075 + 0.075);
        // Polster etwas unterhalb der Hüftbeuge, damit der Rumpf frei nach vorne kippen kann
        for (const x of [-0.12, 0.12])
          add(
            cushion(
              c.clone().setX(x).addScaledVector(thigh, -0.03).addScaledVector(front, 0.03),
              c.clone().setX(x).addScaledVector(thigh, 0.17).addScaledVector(front, 0.03),
              0.2,
              0.09,
              mats,
            ),
          );
        const ak = s0.ankleC.clone().add(V(0, 0.08, -0.08));
        add(roller(ak, 0.4, 0.045, mats));
        const foot = s0.ankleC.clone().add(V(0, -0.085, 0.04));
        add(shadow(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.035, 0.3), mats.base))).position.copy(foot);
        const padBase = c.clone().addScaledVector(front, 0.12);
        // Hauptrahmen: von der Fußplatte schräg hoch zum Polster, Stütze zum Boden
        add(tube(foot.clone().add(V(0, -0.03, 0)), padBase, mats, 0.07));
        add(tube(ak.clone().add(V(0, -0.02, -0.03)), ak.clone().add(V(0, -0.1, 0.06)), mats, 0.045));
        const legFoot = padBase
          .clone()
          .setY(0.04)
          .add(V(0, 0, 0.15));
        add(tube(padBase, legFoot, mats, 0.065));
        add(footRail(V(0, 0, Math.min(foot.z, legFoot.z) - 0.1), V(0, 0, Math.max(foot.z, legFoot.z) + 0.1), mats));
        add(footRail(V(-0.3, 0, legFoot.z), V(0.3, 0, legFoot.z), mats));
        add(footRail(V(-0.3, 0, foot.z), V(0.3, 0, foot.z), mats));
        break;
      }
      case 'step': {
        if (spec.id === 'hack-squat') {
          // Fußplatte der Hackenschmidt-Maschine, leicht geneigt
          const plate = add(shadow(new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.035, 0.55), mats.base)));
          const tiltX = THREE.MathUtils.degToRad(spec.frames[0].R.leg.foot ?? 0);
          plate.rotation.x = tiltX;
          plate.position.copy(s0.ankleC).add(V(0, -0.093, 0.08).applyAxisAngle(V(1, 0, 0), tiltX));
          break;
        }
        // Stufe unter dem Vorfuß (Gummi oben), Fersen hängen nach hinten frei
        const h = (spec.cfg.raise ?? 0.12) + 0.012;
        // Vorderkante kurz hinter den Zehen: oben auf dem Ballen kippen die Zehen sonst in die Stufe
        const z0 = s0.ankleC.z + 0.1;
        const z1 = s0.ankleC.z + 0.2;
        const z = (z0 + z1) / 2;
        add(shadow(new THREE.Mesh(new THREE.BoxGeometry(0.7, h - 0.012, z1 - z0), mats.base))).position.set(0, (h - 0.012) / 2, z);
        add(shadow(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.012, z1 - z0), mats.pad))).position.set(0, h - 0.006, z);
        break;
      }
      case 'armPad': {
        const sR = W(b, 'shoulderR');
        const eR = W(b, 'elbowR');
        const dir = eR.clone().sub(sR).normalize();
        const down = new THREE.Vector3(0, -dir.z, dir.y).normalize();
        if (down.y > 0) down.negate();
        // Polster unter den Oberarmen, oberer Rand vor der Brust (Brust lehnt sich an)
        const a = sR.clone().addScaledVector(dir, 0.21).addScaledVector(down, 0.085).setX(0);
        const c = eR.clone().addScaledVector(dir, 0.03).addScaledVector(down, 0.085).setX(0);
        add(cushion(a, c, 0.6, 0.07, mats));
        const under = mid(a, c).addScaledVector(down, 0.06);
        add(tube(under, under.clone().setY(0.04), mats, 0.07));
        add(footRail(V(0, 0, under.z - 0.3), V(0, 0, under.z + 0.3), mats));
        break;
      }
      case 'shoulderBench': {
        // Flachbank quer hinter den Schultern
        const top = s0.shC.y - 0.19;
        const z = s0.shC.z - 0.16;
        add(cushion(V(-0.6, top - 0.04, z), V(0.6, top - 0.04, z), 0.3, 0.08, mats, V(0, 0, 1)));
        for (const x of [-0.45, 0.45]) {
          add(tube(V(x, top - 0.09, z), V(x, 0.04, z), mats, 0.06));
          add(footRail(V(x, 0, z - 0.22), V(x, 0, z + 0.22), mats));
        }
        add(tube(V(-0.45, top - 0.12, z), V(0.45, top - 0.12, z), mats, 0.055));
        break;
      }
      case 'dipBars':
      case 'pullupBar': {
        const pull = g.k === 'pullupBar';
        const gm = mid(s0.grips.R, s0.grips.L);
        if (pull && spec.src.view === 'back') {
          // Rückansicht: Stange mit Rahmen
          const y = gm.y;
          const bar = add(pipe(0.016, mats.chrome));
          setPipe(bar, V(-0.7, y, gm.z), V(0.7, y, gm.z));
          for (const x of [-0.7, 0.7]) add(tube(V(x, y + 0.2, gm.z - 0.1), V(x, 0.04, gm.z - 0.1), mats, 0.07));
          add(tube(V(-0.7, y + 0.2, gm.z - 0.1), V(0.7, y + 0.2, gm.z - 0.1), mats, 0.06));
          break;
        }
        if ('free' in g && g.free) {
          // Reck: Stange zwischen zwei Säulen seitlich, Rücken bleibt frei sichtbar
          const y = gm.y;
          const z = gm.z + (g.neutral ? 0.17 : 0);
          setPipe(add(pipe(0.016, mats.chrome)), V(-0.74, y, z), V(0.74, y, z));
          if (g.neutral) for (const S of ['R', 'L'] as const) setPipe(add(pipe(0.018, mats.pad)), V(s0.grips[S].x, y, z), V(s0.grips[S].x, y, gm.z - 0.08));
          for (const x of [-0.74, 0.74]) {
            add(tube(V(x, 0.04, z), V(x, y + 0.08, z), mats, 0.07));
            add(footRail(V(x, 0, z - 0.45), V(x, 0, z + 0.45), mats));
          }
          break;
        }
        // Kraftstation: zwei Säulen hinten, Klimmzugstange oben, Dipgriffe nach vorne, Rückenpolster
        const barY = pull ? gm.y : 2.25;
        // Parallelgriffe: kurze Griffe quer unter der Stange
        const neutral = 'neutral' in g && !!g.neutral;
        const barZ = pull ? gm.z - (neutral ? 0.1 : 0) : s0.hipC.z - 0.1;
        const postZ = pull ? barZ - 0.38 : s0.hipC.z - 0.5;
        const H = Math.max(barY + 0.12, 2.2);
        for (const x of [-0.42, 0.42]) {
          add(tube(V(x, 0.04, postZ), V(x, H, postZ), mats, 0.075));
          // Ausleger zur Stange
          add(tube(V(x, barY + 0.06, postZ), V(x, barY + 0.06, barZ), mats, 0.06));
          add(footRail(V(x, 0, postZ - 0.35), V(x, 0, postZ + 0.75), mats));
        }
        add(tube(V(-0.45, H, postZ), V(0.45, H, postZ), mats, 0.07));
        const bar = add(pipe(0.016, mats.chrome));
        setPipe(bar, V(-0.62, barY, barZ), V(0.62, barY, barZ));
        if (neutral) for (const S of ['R', 'L'] as const) setPipe(add(pipe(0.018, mats.pad)), V(s0.grips[S].x, barY, barZ), V(s0.grips[S].x, barY, barZ + 0.2));
        if (pull) {
          add(cushion(V(0, barY - 1.05, postZ + 0.06), V(0, barY - 0.55, postZ + 0.06), 0.28, 0.07, mats));
        } else {
          // Dipgriffe: von den Säulen nach vorne
          for (const S of ['R', 'L'] as const) {
            const g0 = s0.grips[S];
            const sx = Math.sign(g0.x) || (S === 'R' ? -1 : 1);
            // Griff liegt in der Faust (Griffpunkt = Mitte der gebeugten Finger)
            const rear = g0.clone().add(V(0, 0, -0.12));
            const tip = add(pipe(0.02, mats.pad));
            setPipe(tip, rear, g0.clone().add(V(0, 0, 0.2)));
            add(tube(V(sx * 0.42, g0.y, postZ), rear, mats, 0.05));
          }
          add(cushion(V(0, s0.hipC.y + 0.05, postZ + 0.07), V(0, s0.hipC.y + 0.5, postZ + 0.07), 0.28, 0.07, mats));
        }
        break;
      }
      case 'handle': {
        const region = leverRegion(spec.id, s0, mid(s0.grips.R, s0.grips.L));
        if (spec.id === 'preacher' || spec.id === 'pullover') {
          // Bizeps-/Pullover-Maschine: durchgehende Griffstange zwischen den Händen, Hebel auf beiden Seiten
          const bar = add(pipe(0.016, mats.chrome));
          const elbows = sampleK(ctx, () => mid(W(b, 'elbowR'), W(b, 'elbowL')));
          const gms = sampleK(ctx, () => mid(gripPos(b, 'R'), gripPos(b, 'L')));
          const reg = region ?? { y: [elbows[0].y - 0.12, elbows[0].y + 0.12] as [number, number], z: [elbows[0].z - 0.12, elbows[0].z + 0.12] as [number, number] };
          const pv = bestPivot(gms, reg.y, reg.z, reg.prefer);
          const xo = 0.34;
          const levers = [0, 1].map(() => add(pipe(0.022, mats.frame)));
          for (const sx of [-1, 1]) {
            add(hub(pv.clone().setX(sx * xo), mats));
            // Lagerbock: Rohr vom Drehpunkt zum Boden
            add(tube(pv.clone().setX(sx * (xo + 0.05)), V(sx * (xo + 0.05), 0.04, pv.z), mats, 0.06));
          }
          add(footRail(V(-0.42, 0, pv.z), V(0.42, 0, pv.z), mats));
          ups.push(() => {
            const gm = mid(gripPos(b, 'R'), gripPos(b, 'L'));
            setPipe(bar, gm.clone().setX(-xo), gm.clone().setX(xo));
            for (const [i, sx] of [-1, 1].entries()) setPipe(levers[i], gm.clone().setX(sx * xo), pv.clone().setX(sx * xo));
          });
          driver = displacement(() => mid(gripPos(b, 'R'), gripPos(b, 'L')));
          break;
        }
        // Zwei Griffe: kurzer Arm nach außen, Hebel zum Drehpunkt (starr, Kreisbahn)
        const sides = (['R', 'L'] as const).filter((S) => !(spec.cfg.only && spec.cfg.only.side !== S));
        const pivots: THREE.Vector3[] = [];
        for (const S of sides) {
          b.grip[S].add(handleGrip(mats));
          const out = S === 'R' ? -1 : 1;
          const xo = Math.max(Math.abs(s0.grips[S].x) + 0.08, 0.32) * out;
          const pts = sampleK(ctx, () => gripPos(b, S));
          const reg = region ?? { y: [s0.shC.y, s0.shC.y + 0.6] as [number, number], z: [s0.shC.z - 0.4, s0.shC.z + 0.4] as [number, number] };
          const pv = bestPivot(pts, reg.y, reg.z, reg.prefer).setX(xo);
          pivots.push(pv);
          add(hub(pv, mats, 0.05, 0.08));
          const stub = add(pipe(0.02, mats.frame));
          const lever = add(pipe(0.026, mats.frame));
          ups.push(() => {
            const gp = gripPos(b, S);
            const end = gp.clone().setX(xo);
            setPipe(stub, gp.clone().add(V(out * 0.06, 0, 0)), end);
            setPipe(lever, end, pv);
          });
          // Lagerbock: Rohr vom Drehpunkt zum Boden (außen am Hebel)
          const foot = pv.clone().setX(xo + out * 0.06);
          add(tube(foot, foot.clone().setY(0.04), mats, 0.065));
        }
        if (pivots.length === 2) {
          // Querträger zwischen den Lagerböcken, wenn er nicht durch Kopf oder Rumpf geht
          const [pa, pb] = pivots;
          const y = Math.max(pa.y, pb.y) + 0.06;
          const clearHead = Math.hypot(s0.head.y - y, s0.head.z - pa.z) > 0.22;
          const clearBody = y > s0.neck.y + 0.25 || y < s0.hipC.y - 0.2 || Math.abs(pa.z - s0.hipC.z) > 0.45;
          if (clearHead && clearBody) add(tube(V(pa.x + Math.sign(pa.x) * 0.06, y, pa.z), V(pb.x + Math.sign(pb.x) * 0.06, y, pb.z), mats, 0.06));
          add(footRail(V(pa.x * 1.25, 0, pa.z), V(pb.x * 1.25, 0, pb.z), mats));
        }
        driver = displacement(() => mid(gripPos(b, 'R'), gripPos(b, 'L')));
        break;
      }
      case 'barbell':
      case 'barHip': {
        if (spec.id === 't-bar-row') {
          // Landmine: Stange vom Bodenanker zu den Händen, Scheiben am Ende
          // Anker weit hinten: Stange läuft flach zwischen den Beinen unter dem Körper durch
          const anchor = V(0, 0.03, s0.hipC.z - 1.8);
          add(shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.06, 20), mats.frame))).position.copy(anchor);
          const bar = add(pipe(0.016, mats.chrome));
          const plate = add(shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.07, 48), mats.plate)));
          const handle = add(pipe(0.016, mats.chrome));
          ups.push(() => {
            const gm = mid(gripPos(b, 'R'), gripPos(b, 'L'));
            // Griff hängt unter der Stange; Stangenende mit Scheibe vor den Händen
            const onBar = gm.clone().add(V(0, 0.035, 0));
            const dir = onBar.clone().sub(anchor).normalize();
            const end = onBar.clone().addScaledVector(dir, 0.3);
            setPipe(bar, anchor, end);
            plate.position.copy(end.clone().addScaledVector(dir, -0.04));
            plate.quaternion.setFromUnitVectors(UP, dir);
            setPipe(handle, gm.clone().setX(-0.09), gm.clone().setX(0.09));
          });
          break;
        }
        const floorLift = ['deadlift', 'sumo-deadlift', 'rdl', 'hip-thrust', 'pendlay-row', 'stiff-leg-deadlift', 'deficit-deadlift', 'power-clean'].includes(spec.id);
        // SZ-Curl: kurze Stange mit kleinen Scheiben
        const bb = add(
          g.k === 'barbell' && (g.ez || ['ez-curl', 'preacher-curl', 'skullcrusher'].includes(spec.id))
            ? barbell(mats, 1.2, 0.12)
            : barbell(mats, floorLift ? 2.0 : 1.9, floorLift ? 0.225 : 0.2),
        );
        ups.push(() => {
          if (g.k === 'barbell' && g.at === 'elbows') {
            // Zercher: Stange liegt in den Armbeugen
            const e = mid(W(b, 'elbowR'), W(b, 'elbowL'));
            const s = mid(W(b, 'shoulderR'), W(b, 'shoulderL')).sub(e).normalize();
            const w = mid(W(b, 'wristR'), W(b, 'wristL')).sub(e).normalize();
            bb.position.copy(e).addScaledVector(s.add(w).normalize(), 0.074);
          } else if (spec.id === 'front-squat') bb.position.copy(b.joints.chest.localToWorld(V(...FRONT_RACK)));
          else bb.position.copy(mid(gripPos(b, 'R'), gripPos(b, 'L')));
        });
        // Rack Pull: Stange startet auf den Ablagen
        if (spec.id === 'rack-pull') powerRack(gripPos(b, 'R').y - 0.037);
        if (floorLift && spec.id !== 'hip-thrust') {
          // Heberplattform: Gummi außen, Holz in der Mitte
          add(shadow(new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.02, 2.0), mats.base))).position.set(0, 0.01, s0.ankleC.z);
          add(new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.022, 2.0), new THREE.MeshStandardMaterial({ color: 0x3f3226, roughness: 0.75 }))).position.set(0, 0.011, s0.ankleC.z);
        }
        if (has('bench') && spec.id !== 'skullcrusher') {
          // Bankdrücken: Ablage mit zwei Ständern am Kopfende, Haken knapp unter der Endposition
          const gms = sampleK(ctx, () => mid(gripPos(b, 'R'), gripPos(b, 'L')));
          const topBar = gms.reduce((a, c) => (c.y > a.y ? c : a));
          const hookY = topBar.y - 0.03;
          const z = topBar.z - 0.07;
          for (const x of [-0.58, 0.58]) {
            add(tube(V(x, 0.04, z), V(x, hookY + 0.12, z), mats, 0.065));
            // J-Haken
            add(tube(V(x, hookY - 0.02, z), V(x, hookY - 0.02, z + 0.07), mats, 0.04));
            add(tube(V(x, hookY - 0.02, z + 0.07), V(x, hookY + 0.03, z + 0.07), mats, 0.035));
            add(footRail(V(x, 0, z - 0.25), V(x, 0, z + 0.25), mats));
          }
          add(footRail(V(-0.6, 0, z - 0.2), V(0.6, 0, z - 0.2), mats));
        }
        break;
      }
      case 'barBack': {
        const barAt = () => b.joints.chest.localToWorld(b.joints.neck.position.clone().add(V(0, -0.035, -0.08)));
        const bb = add(barbell(mats, 2.0, 0.22));
        ups.push(() => {
          bb.position.copy(barAt());
        });
        // Power-Rack: vier Säulen um die Figur, Haken auf Stangenhöhe, Sicherheitsablagen unter der tiefsten Position
        const bars = sampleK(ctx, barAt);
        const top = bars[0];
        const low = bars.reduce((a, c) => (c.y < a.y ? c : a));
        const zs = powerRack(low.y - 0.12);
        for (const x of [-0.62, 0.62]) add(tube(V(x, top.y - 0.04, zs[1]), V(x, top.y - 0.04, zs[1] - 0.08), mats, 0.04));
        break;
      }
      case 'goblet': {
        // eine Kurzhantel senkrecht zwischen beiden Händen
        const db = add(dumbbell(mats));
        ups.push(() => {
          // Hände halten die obere Hantelscheibe
          db.position.copy(mid(gripPos(b, 'R'), gripPos(b, 'L'))).addScaledVector(UP, -0.09);
          db.quaternion.setFromUnitVectors(V(0, 0, 1), UP);
        });
        break;
      }
      case 'medball': {
        const ball = add(shadow(new THREE.Mesh(new THREE.SphereGeometry(MEDBALL_R, 40, 28), mats.pad)));
        ups.push(() => ball.position.copy(mid(gripPos(b, 'R'), gripPos(b, 'L'))));
        break;
      }
      case 'dumbbell':
      case 'dumbbells': {
        for (const S of ['R', 'L'] as const) {
          if (g.k === 'dumbbell' && g.hand ? g.hand !== 'both' && g.hand !== S : spec.cfg.only && spec.cfg.only.side !== S) continue;
          b.grip[S].add(dumbbell(mats));
        }
        if (spec.cfg.only && !has('seat') && !(g.k === 'dumbbell' && g.free)) {
          // Abstützen auf einer Flachbank
          const rest = W(b, spec.cfg.only.side === 'R' ? 'wristL' : 'wristR');
          const top = Math.max(0.1, rest.y - 0.05);
          const x = rest.x + 0.02;
          add(cushion(V(x, top - 0.04, rest.z - 0.4), V(x, top - 0.04, rest.z + 0.16), 0.3, 0.08, mats));
          add(tube(V(x, top - 0.09, rest.z - 0.32), V(x, top - 0.09, rest.z + 0.08), mats, 0.06));
          for (const dz of [-0.32, 0.08]) {
            add(tube(V(x, top - 0.09, rest.z + dz), V(x, 0.04, rest.z + dz), mats, 0.06));
            add(footRail(V(x - 0.22, 0, rest.z + dz), V(x + 0.22, 0, rest.z + dz), mats));
          }
        }
        break;
      }
      case 'cable': {
        const [py, pz] = yz(g.from);
        const pulley = V(0, py, pz);
        // Turm steht auf der vom Körper abgewandten Seite der Rolle
        const away = Math.sign(pz - s0.hipC.z) || 1;
        const wheel = add(shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.035, 24), mats.chrome)));
        wheel.rotation.z = Math.PI / 2;
        wheel.position.copy(pulley);
        // einarmig: Kabel endet am rechten Einzelgriff
        const gripMid = () => (g.single ? gripPos(b, 'R') : mid(gripPos(b, 'R'), gripPos(b, 'L')));
        if (g.single) b.grip.R.add(handleGrip(mats));
        const len0 = pulley.distanceTo(gripMid());
        // Seilweg geht über eine lose Rolle: Stapel hebt sich um den halben Weg
        const pull = () => (pulley.distanceTo(gripMid()) - len0) * 0.5;
        if (g.tower !== false) {
          // Kabelturm: Gewichtsstapel mit Rollenschlitten in Rollenhöhe
          const tz = pz + away * 0.16;
          placeStack(V(0, 0, tz), V(0, 0, -away), Math.max(py + 0.2, 2.1), pull);
          add(padBox(0.12, 0.14, 0.08, V(0, py, pz + away * 0.06), mats)).material = mats.frame;
        } else {
          // Latzug: Turm mit Stapel vor der Figur, Ausleger zur Rolle über dem Kopf
          const tz = s0.kneeC.z + 0.5;
          const st = placeStack(V(0, 0, tz), V(0, 0, -1), 2.4, pull);
          add(tube(V(0, st.top.y, tz - 0.02), V(0, py + 0.07, tz - 0.02), mats, 0.08));
          add(tube(V(0, py + 0.07, tz), V(0, py + 0.07, pz - 0.05), mats, 0.08));
          add(footRail(V(0, 0, s0.hipC.z), V(0, 0, tz), mats));
        }
        const cableGeo = new THREE.BufferGeometry().setFromPoints([pulley, pulley]);
        add(new THREE.Line(cableGeo, new THREE.LineBasicMaterial({ color: 0xb0b0b8 })));
        let bar: THREE.Object3D | null = null;
        // Kabelrudern: V-Griff mit zwei parallelen Handgriffen statt gerader Stange
        const vgrip = spec.id === 'row-cable' || !!g.v;
        const vRods = vgrip ? [add(pipe(0.014, mats.chrome)), add(pipe(0.014, mats.chrome))] : [];
        if (vgrip) for (const S of ['R', 'L'] as const) b.grip[S].add(handleGrip(mats));
        if (g.bar && !vgrip) {
          const wide = spec.id === 'pulldown' || !!g.wide;
          bar = add(new THREE.Group());
          const straight = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, wide ? 0.9 : 0.54, 14), mats.chrome);
          straight.rotation.z = Math.PI / 2;
          bar.add(straight);
          if (wide) {
            for (const s of [-1, 1]) {
              const end = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.28, 12), mats.chrome);
              end.rotation.z = Math.PI / 2 + s * 0.35;
              end.position.set(s * 0.55, -0.045, 0);
              bar.add(end);
            }
          }
          shadow(bar);
        }
        const ropeMat = new THREE.MeshStandardMaterial({ color: 0x2b2b2f, roughness: 0.9 });
        const ropes = g.rope ? [add(pipe(0.012, ropeMat)), add(pipe(0.012, ropeMat))] : [];
        ups.push(() => {
          const gR = gripPos(b, 'R');
          const gL = gripPos(b, 'L');
          const gm = gripMid();
          let end = gm;
          if (bar) bar.position.copy(gm);
          if (vRods.length) {
            end = gm.clone().addScaledVector(pulley.clone().sub(gm).normalize(), 0.11);
            setPipe(vRods[0], end, gR);
            setPipe(vRods[1], end, gL);
          }
          if (ropes.length) {
            end = gm.clone().addScaledVector(pulley.clone().sub(gm).normalize(), 0.12);
            setPipe(ropes[0], end, gR);
            setPipe(ropes[1], end, gL);
          }
          cableGeo.setFromPoints([pulley, end]);
        });
        break;
      }
      case 'kneePad':
      case 'kneePads': {
        if (g.k === 'kneePads') {
          // Abduktoren: Polster außen, Adduktoren: innen – auf Schwenkarmen mit senkrechter Achse unter dem Sitz
          const outside = spec.id === 'abductor';
          for (const S of ['R', 'L'] as const) {
            const p = add(padBox(0.06, 0.18, 0.22, V(0, 0, 0), mats));
            const post = add(pipe(0.022, mats.frame));
            const arm = add(pipe(0.022, mats.frame));
            const sx = S === 'R' ? -1 : 1;
            const axis = V(sx * 0.07, seatTop - 0.14, s0.hipC.z + 0.02);
            add(shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.06, 16), mats.frame))).position.copy(axis);
            ups.push(() => {
              const k = W(b, `knee${S}`);
              const t = k
                .clone()
                .sub(W(b, `hip${S}`))
                .setY(0)
                .normalize();
              const out = V(sx, 0, 0);
              const n = out
                .sub(t.clone().multiplyScalar(out.dot(t)))
                .normalize()
                .multiplyScalar(outside ? 1 : -1);
              p.position.copy(k).addScaledVector(t, -0.07).addScaledVector(n, 0.115);
              p.quaternion.setFromUnitVectors(V(0, 0, 1), t);
              const foot = p.position.clone().addScaledVector(n, 0.045);
              const low = foot.clone().setY(axis.y);
              setPipe(post, foot, low);
              setPipe(arm, low, axis);
            });
          }
          driver = displacement(() => W(b, 'kneeL'));
          break;
        }
        // Oberschenkel-/Kniepolster (Latzug, Wadenmaschine sitzend)
        const roll = add(roller(V(0, 0, 0), 0.5, 0.055, mats));
        const calf = spec.id === 'seated-calf';
        const pivot = V(0, 0.3, s0.kneeC.z + 0.55);
        const lever = calf ? [add(pipe(0.028, mats.frame)), add(pipe(0.028, mats.frame))] : [];
        const plate = calf ? add(shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.045, 48), mats.plate))) : null;
        if (calf) {
          // Wadenmaschine: Hebel mit Drehpunkt vorne unten, Scheibe auf dem Horn, Fußplatte
          for (const sx of [-1, 1]) {
            add(hub(pivot.clone().setX(sx * 0.3), mats));
            add(tube(V(sx * 0.35, 0.3, pivot.z), V(sx * 0.35, 0.04, pivot.z), mats, 0.06));
          }
          add(footRail(V(0, 0, s0.hipC.z - 0.2), V(0, 0, pivot.z + 0.1), mats));
          add(footRail(V(-0.38, 0, pivot.z), V(0.38, 0, pivot.z), mats));
          add(shadow(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.18), mats.base))).position.set(0, 0.03, s0.ankleC.z + 0.12);
        } else {
          // Latzug: Polsterhalter vom Turm
          const st = s0.kneeC.clone().add(V(0, 0.16, 0));
          add(tube(st.clone().add(V(0, 0, 0.08)), V(0, st.y, s0.kneeC.z + 0.5), mats, 0.05));
        }
        ups.push(() => {
          const s = snap(b);
          const t = s.kneeC.clone().sub(s.hipC).normalize();
          let n = new THREE.Vector3(0, t.z, -t.y).normalize();
          if (n.y < 0) n = n.negate();
          const c = s.kneeC
            .clone()
            .addScaledVector(t, -0.05)
            .addScaledVector(n, 0.075 + 0.06);
          roll.position.copy(c);
          if (calf && plate) {
            for (const [i, sx] of [-1, 1].entries()) setPipe(lever[i], c.clone().setX(sx * 0.3), pivot.clone().setX(sx * 0.3));
            plate.position.copy(c.clone().setX(-0.4));
            plate.rotation.set(0, 0, Math.PI / 2);
          }
        });
        break;
      }
      case 'anklePad':
      case 'shinPadBack': {
        const r = add(roller(V(0, 0, 0), 0.44, 0.055, mats));
        // Hebel vom Kniegelenk (Drehachse außen) zur Rolle
        const kneeAxis = V(-0.29, s0.kneeC.y, s0.kneeC.z);
        add(hub(kneeAxis, mats, 0.05, 0.06));
        const lever = add(pipe(0.024, mats.frame));
        const roll = () => {
          const a = mid(W(b, 'ankleR'), W(b, 'ankleL'));
          const k = mid(W(b, 'kneeR'), W(b, 'kneeL'));
          const shin = k.clone().sub(a).normalize();
          // Schienbein-Vorderseite: senkrecht zum Unterschenkel, zur Fußspitze hin
          const toe = b.joints.ankleR
            .localToWorld(V(0, 0, 0.1))
            .sub(W(b, 'ankleR'))
            .normalize();
          let front = toe
            .clone()
            .sub(shin.clone().multiplyScalar(toe.dot(shin)))
            .normalize();
          if (g.k === 'shinPadBack') front = front.negate();
          return a
            .clone()
            .addScaledVector(shin, 0.06)
            .addScaledVector(front, g.k === 'shinPadBack' ? 0.13 : 0.1);
        };
        ups.push(() => {
          const c = roll();
          r.position.copy(c);
          setPipe(lever, kneeAxis, c.clone().setX(-0.27));
        });
        // Lagerbock zur Knieachse
        add(tube(kneeAxis.clone().add(V(-0.04, 0, 0)), V(-0.33, 0.04, s0.kneeC.z), mats, 0.06));
        driver = displacement(roll);
        break;
      }
      case 'thighPad': {
        const kR = W(b, 'kneeR');
        const hR = W(b, 'hipR');
        const a = hR
          .clone()
          .lerp(kR, 0.55)
          .add(V(0, 0.12, 0))
          .setX(0);
        const c = kR
          .clone()
          .add(V(0, 0.1, 0))
          .setX(0);
        add(cushion(a, c, 0.42, 0.07, mats));
        add(tube(c.clone().add(V(-0.22, 0, 0)), c.clone().add(V(-0.3, 0, 0)), mats, 0.05));
        break;
      }
      case 'footPlate': {
        const d = g.dir ? new THREE.Vector3(0, -g.dir[1], g.dir[0]).normalize() : s0.ankleC.clone().sub(s0.hipC).normalize();
        const plate = add(shadow(new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.58, 0.04), mats.base)));
        plate.quaternion.setFromUnitVectors(V(0, 0, 1), d);
        const moving = ['leg-press', 'single-leg-press', 'leg-press-calf-raise'].includes(spec.id);
        const one = spec.id === 'single-leg-press';
        const place = () => {
          const a = one ? W(b, 'ankleR').setX(0) : mid(W(b, 'ankleR'), W(b, 'ankleL'));
          // Wadenheben: die Platte liegt am Ballen an, das Sprunggelenk bewegt sich
          if (spec.id === 'leg-press-calf-raise')
            a.copy(mid(b.joints.ankleR.localToWorld(V(0, -0.073, 0.13)), b.joints.ankleL.localToWorld(V(0, -0.073, 0.13))))
              .addScaledVector(d, -0.073)
              .addScaledVector(V(0, d.z, -d.y), -0.13);
          // Fußsohle: ca. 8 cm vom Sprunggelenk in Richtung Platte; Plattenmitte etwas Richtung Zehen
          const toes = V(0, d.z, -d.y);
          if (toes.y < 0) toes.negate();
          plate.position.copy(a).addScaledVector(d, 0.095).addScaledVector(toes, 0.08);
        };
        place();
        if (moving) {
          // 45°-Beinpresse: Schlitten mit Plattenhörnern auf zwei Schienen, Rahmen bis zum Sitz
          const sled = add(new THREE.Group());
          const back = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.62, 0.05), mats.frame);
          back.position.z = 0.05;
          sled.add(back);
          for (const sx of [-1, 1]) {
            const hornM = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.3, 14), mats.chrome);
            hornM.rotation.z = Math.PI / 2;
            hornM.position.set(sx * 0.5, -0.15, 0.1);
            sled.add(hornM);
            // je Seite eine Scheibe (kleiner, damit sie die Füße nicht verdeckt)
            const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.045, 48), mats.plate);
            pl.rotation.z = Math.PI / 2;
            pl.position.set(sx * 0.44, -0.15, 0.1);
            sled.add(pl);
          }
          shadow(sled);
          sled.quaternion.copy(plate.quaternion);
          ups.push(() => {
            place();
            sled.position.copy(plate.position);
          });
          const a0 = plate.position.clone();
          const r0 = a0.clone().addScaledVector(d, -0.25);
          const r1 = a0.clone().addScaledVector(d, 0.85);
          for (const x of [-0.38, 0.38]) {
            add(tube(r0.clone().setX(x).addScaledVector(d, 0.1), r1.clone().setX(x).addScaledVector(d, 0.1), mats, 0.07));
            add(tube(r1.clone().setX(x).addScaledVector(d, 0.1), r1.clone().setX(x).setY(0.04), mats, 0.07));
            add(footRail(V(x, 0, s0.hipC.z - 0.3), V(x, 0, r1.z), mats));
          }
          add(footRail(V(-0.4, 0, s0.hipC.z - 0.3), V(0.4, 0, s0.hipC.z - 0.3), mats));
        } else {
          const under = plate.position.clone().add(V(0, -0.2, 0.05));
          add(tube(plate.position.clone().add(V(0, 0, 0.04)), under, mats, 0.06));
          add(tube(under, under.clone().setY(0.04), mats, 0.06));
          add(footRail(V(0, 0, s0.hipC.z), V(0, 0, under.z + 0.15), mats));
        }
        break;
      }
      case 'beltWeight': {
        // Plattform mit Haltebügel, Kette zum Gewicht
        add(shadow(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.7), mats.base))).position.set(0, 0.02, s0.ankleC.z + 0.03);
        const gm = mid(s0.grips.R, s0.grips.L);
        const bar = add(pipe(0.018, mats.chrome));
        setPipe(bar, gm.clone().setX(-0.32), gm.clone().setX(0.32));
        for (const x of [-0.32, 0.32]) add(tube(gm.clone().setX(x), V(x, 0.05, gm.z), mats, 0.05));
        const chain = add(pipe(0.008, mats.chrome));
        const w = add(shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 40), mats.plate)));
        ups.push(() => {
          const p = s0.hipC.clone().add(V(0, 0, 0.12));
          const now = snap(b)
            .hipC.clone()
            .add(V(0, -0.05, 0.12));
          w.position.set(0, Math.max(0.09, now.y - 0.55), p.z);
          setPipe(chain, now, w.position.clone().add(V(0, 0.03, 0)));
        });
        break;
      }
      case 'pecDeck': {
        const reverse = spec.id === 'reverse-fly';
        if (!reverse) {
          // Butterfly: Sitz mit Rückenpolster, dahinter der Gewichtsstapel als Rückgrat. Je Seite eine senkrechte Drehachse
          // (Mittelpunkt der Griffbahn, hinter/über der Schulter) am Querträger, waagerechter Hebel über dem Arm, Griff hängt daran.
          const a = s0.hipC.clone().addScaledVector(s0.back, 0.13);
          const c = s0.neck.clone().addScaledVector(s0.back, 0.13).addScaledVector(s0.up, 0.08);
          // schmales Polster: in der offenen Position gehen die Oberarme seitlich daran vorbei nach hinten
          add(cushion(a, c, 0.3, 0.08, mats));
          const padMid = mid(a, c).addScaledVector(s0.back, 0.06);
          const zS = padMid.z - 0.5;
          placeStack(V(0, 0, zS), V(0, 0, 1), 2.0);
          add(tube(padMid, V(0, padMid.y, zS + 0.12), mats, 0.06));
          add(footRail(V(0, 0, zS + 0.1), V(0, 0, s0.hipC.z + 0.1), mats));
          const ks = Array.from({ length: 9 }, (_, i) => i / 8);
          const levers = (['R', 'L'] as const).map((S) => {
            b.grip[S].add(handleGrip(mats));
            const pts = sampleK(ctx, () => gripPos(b, S), ks);
            const axis =
              circleCenterXZ(pts) ??
              W(b, `shoulder${S}`)
                .clone()
                .add(V(0, 0, -0.06));
            // Hebel über dem Arm, mit Abstand zur Schulter (Deltamuskel)
            return { S, axis, armY: Math.max(Math.max(...pts.map((q) => q.y)) + 0.2, W(b, `shoulder${S}`).y + 0.16) };
          });
          const armY = Math.max(...levers.map((l) => l.armY));
          const beamY = armY + 0.3;
          for (const { S, axis } of levers) {
            // Drehachse vom Querträger bis knapp unter den Hebel
            add(tube(V(axis.x, armY - 0.02, axis.z), V(axis.x, beamY, axis.z), mats, 0.05));
            const arm = add(pipe(0.024, mats.frame));
            const drop = add(pipe(0.02, mats.frame));
            ups.push(() => {
              const gp = gripPos(b, S);
              const top = V(gp.x, armY, gp.z);
              setPipe(drop, gp, top);
              setPipe(arm, top, V(axis.x, armY, axis.z));
            });
          }
          const zA = (levers[0].axis.z + levers[1].axis.z) / 2;
          add(tube(V(levers[0].axis.x, beamY, zA), V(levers[1].axis.x, beamY, zA), mats, 0.06));
          add(tube(V(0, beamY, zA), V(0, beamY, zS + 0.05), mats, 0.06));
          driver = displacement(() => mid(gripPos(b, 'R'), gripPos(b, 'L')));
          break;
        }
        // Reverse: Rahmen vor der Figur, Arme von Drehpunkten über den Schultern
        const zf = reverse ? s0.hipC.z + 0.7 : s0.hipC.z - 0.25;
        add(tube(V(0, 0.04, zf), V(0, 2.0, zf), mats, 0.09));
        add(footRail(V(0, 0, zf), V(0, 0, s0.hipC.z + (reverse ? -0.1 : 0.3)), mats));
        for (const S of ['R', 'L'] as const) {
          b.grip[S].add(handleGrip(mats));
          // senkrechte Drehachse über/hinter dem Schultergelenk, waagerechter Arm zum Griff
          const sh = W(b, `shoulder${S}`);
          const axis = V(sh.x * 1.05, 0, sh.z + (reverse ? 0.05 : -0.06));
          add(tube(axis.clone().setY(sh.y + 0.2), axis.clone().setY(sh.y + 0.45), mats, 0.05));
          add(tube(axis.clone().setY(sh.y + 0.45), V(axis.x, sh.y + 0.45, zf), mats, 0.06));
          const arm = add(pipe(0.022, mats.frame));
          const drop = add(pipe(0.02, mats.frame));
          ups.push(() => {
            const gp = gripPos(b, S);
            // Arm über dem Oberarm führen (Griff hängt 17 cm darunter)
            const top = gp.clone().add(V(0, 0.17, 0));
            setPipe(drop, gp, top);
            setPipe(arm, top, axis.clone().setY(top.y));
          });
        }
        if (reverse)
          add(
            padBox(
              0.22,
              0.3,
              0.075,
              s0.hipC
                .clone()
                .lerp(s0.neck, 0.74)
                .add(V(0, 0, 0.17)),
              mats,
            ),
          );
        driver = displacement(() => mid(gripPos(b, 'R'), gripPos(b, 'L')));
        break;
      }
      case 'cablesSide': {
        // Kabelzug-Station: zwei Türme mit Stapel, Rollen oben, Querträger
        const hy = g.y ?? (g.high ? 2.0 : 0.25);
        const pz = s0.hipC.z + (g.z ?? -0.05);
        for (const S of ['R', 'L'] as const) {
          const sx = S === 'R' ? -1 : 1;
          const pulley = V(sx * 1.0, hy, pz);
          const len0 = pulley.distanceTo(gripPos(b, S));
          placeStack(V(sx * 1.17, 0, pulley.z), V(-sx, 0, 0), 2.25, () => (pulley.distanceTo(gripPos(b, S)) - len0) * 0.5);
          add(padBox(0.1, 0.14, 0.12, pulley.clone().setX(sx * 1.06), mats)).material = mats.frame;
          const geo = new THREE.BufferGeometry().setFromPoints([pulley, pulley]);
          add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xb0b0b8 })));
          b.grip[S].add(handleGrip(mats));
          ups.push(() => geo.setFromPoints([pulley, gripPos(b, S)]));
        }
        add(tube(V(-1.17, 2.3, pz), V(1.17, 2.3, pz), mats, 0.08));
        break;
      }
      case 'smith': {
        // Multipresse: Stange läuft in einem Schlitten an zwei senkrechten Führungen (Kniebeuge: auf dem Rücken, Drücken: in den Händen)
        const barAt = () =>
          spec.id === 'smith-shoulder-press' || g.at === 'hands' || g.at === 'hip'
            ? mid(gripPos(b, 'R'), gripPos(b, 'L'))
            : b.joints.chest.localToWorld(b.joints.neck.position.clone().add(V(0, -0.035, -0.08)));
        const bb = add(barbell(mats, 2.0, 0.2));
        const bars = sampleK(ctx, barAt);
        const zR = bars.reduce((a, c) => a + c.z, 0) / bars.length;
        const low = bars.reduce((a, c) => (c.y < a.y ? c : a));
        const blocks = [-0.66, 0.66].map((x) => {
          add(tube(V(x, 0.04, zR), V(x, 2.25, zR), mats, 0.035, mats.chrome));
          // Anschlag unter der tiefsten Position
          add(padBox(0.09, 0.05, 0.09, V(x, low.y - 0.16, zR), mats)).material = mats.accent;
          const blk = add(padBox(0.1, 0.16, 0.1, V(x, 0, zR), mats));
          blk.material = mats.frame;
          return { blk, x };
        });
        for (const x of [-0.78, 0.78]) {
          for (const z of [zR - 0.38, zR + 0.38]) add(tube(V(x, 0.04, z), V(x, 2.3, z), mats, 0.07));
          add(tube(V(x, 2.3, zR - 0.38), V(x, 2.3, zR + 0.38), mats, 0.065));
          add(footRail(V(x, 0, zR - 0.45), V(x, 0, zR + 0.45), mats));
          add(tube(V(x, 2.2, zR), V(Math.sign(x) * 0.66, 2.2, zR), mats, 0.05));
          add(tube(V(x, 0.12, zR), V(Math.sign(x) * 0.66, 0.12, zR), mats, 0.05));
        }
        for (const z of [zR - 0.38, zR + 0.38]) add(tube(V(-0.78, 2.3, z), V(0.78, 2.3, z), mats, 0.065));
        ups.push(() => {
          const p = barAt();
          bb.position.copy(p);
          for (const { blk, x } of blocks) blk.position.set(x, p.y, zR);
        });
        break;
      }
      case 'assistPad': {
        // Klimmzug-Assistent: Griffe oben, Kniepolster auf einem Hebel, der von unten mitschiebt
        const gm = mid(s0.grips.R, s0.grips.L);
        const zF = gm.z + 0.14;
        const H = gm.y + 0.2;
        for (const x of [-0.46, 0.46]) {
          add(tube(V(x, 0.04, zF), V(x, H, zF), mats, 0.075));
          add(tube(V(x, gm.y + 0.04, zF), V(Math.sign(x) * 0.5, gm.y + 0.04, gm.z), mats, 0.05));
          add(footRail(V(x, 0, zF - 0.6), V(x, 0, zF + 0.5), mats));
        }
        add(tube(V(-0.5, H, zF), V(0.5, H, zF), mats, 0.07));
        const bar = add(pipe(0.016, mats.chrome));
        setPipe(bar, V(-0.56, gm.y, gm.z), V(0.56, gm.y, gm.z));
        // Trittstufen seitlich
        for (const x of [-0.36, 0.36]) add(padBox(0.16, 0.04, 0.26, V(x, 0.42, zF - 0.32), mats)).material = mats.base;
        const padAt = () => {
          const k = mid(W(b, 'kneeR'), W(b, 'kneeL'));
          const a = mid(W(b, 'ankleR'), W(b, 'ankleL'));
          // Polster unter Knie und Schienbein
          return mid(k, a.clone().lerp(k, 0.5)).add(V(0, -0.1, 0));
        };
        const kneePad = add(padBox(0.36, 0.07, 0.34, V(0, 0, 0), mats));
        const pivot = V(0, 0.32, zF - 0.02);
        add(hub(pivot.clone().setX(0.22), mats));
        add(hub(pivot.clone().setX(-0.22), mats));
        const levers = [0, 1].map(() => add(pipe(0.024, mats.frame)));
        ups.push(() => {
          const c = padAt();
          kneePad.position.copy(c);
          for (const [i, sx] of [-1, 1].entries())
            setPipe(
              levers[i],
              c
                .clone()
                .setX(sx * 0.22)
                .add(V(0, -0.03, 0)),
              pivot.clone().setX(sx * 0.22),
            );
        });
        placeStack(V(0, 0, zF + 0.32), V(0, 0, -1), 2.2, displacement(padAt));
        break;
      }
      case 'kickback': {
        // Gesäßmaschine: Brustpolster, Griffe, Fußplatte am Hebel unter der Hüfte
        const u = s0.up;
        const front = s0.back.clone().negate();
        const a = s0.hipC.clone().addScaledVector(u, 0.22).addScaledVector(front, 0.17);
        const c = s0.neck.clone().addScaledVector(u, -0.04).addScaledVector(front, 0.17);
        add(cushion(a, c, 0.32, 0.08, mats));
        const under = mid(a, c).addScaledVector(front, 0.06);
        add(tube(under, under.clone().setY(0.04), mats, 0.07));
        const gm = mid(s0.grips.R, s0.grips.L);
        for (const S of ['R', 'L'] as const) b.grip[S].add(handleGrip(mats));
        const hz = gm.z + 0.04;
        add(tube(V(-0.3, gm.y, hz), V(0.3, gm.y, hz), mats, 0.04));
        add(tube(V(0, gm.y, hz), V(0, 0.04, hz + 0.05), mats, 0.07));
        add(footRail(V(0, 0, s0.hipC.z - 0.3), V(0, 0, hz + 0.25), mats));
        add(footRail(V(-0.3, 0, hz + 0.05), V(0.3, 0, hz + 0.05), mats));
        // Fußplatte an der Sohle des rechten Fußes
        const plateAt = () => b.joints.ankleR.localToWorld(V(0, -0.075, 0.06));
        const plate = add(padBox(0.14, 0.03, 0.24, V(0, 0, 0), mats));
        plate.material = mats.base;
        const pts = sampleK(ctx, plateAt);
        const pv = bestPivot(pts, [s0.hipC.y - 0.35, s0.hipC.y + 0.15], [s0.hipC.z - 0.25, s0.hipC.z + 0.3]).setX(-0.27);
        add(hub(pv, mats, 0.05, 0.08));
        add(tube(pv.clone().setX(-0.32), V(-0.32, 0.04, pv.z), mats, 0.065));
        add(footRail(V(-0.36, 0, pv.z - 0.3), V(-0.36, 0, pv.z + 0.3), mats));
        const lever = add(pipe(0.024, mats.frame));
        const stub = add(pipe(0.02, mats.frame));
        ups.push(() => {
          const pp = plateAt();
          plate.position.copy(pp);
          plate.quaternion.copy(b.joints.ankleR.getWorldQuaternion(new THREE.Quaternion()));
          setPipe(stub, pp, pp.clone().setX(-0.27));
          setPipe(lever, pp.clone().setX(-0.27), pv);
        });
        placeStack(V(0.7, 0, s0.hipC.z + 0.05), V(-1, 0, 0.35), 1.9, () => displacement(plateAt)() * 0.6);
        break;
      }
      case 'rotary': {
        // Rotationsmaschine: Sitz, Schienbeinpolster, drehender Bügel mit Schulter- und Brustpolster um die Körperachse
        addSeat();
        const back0 = s0.hipC.clone().addScaledVector(s0.back, 0.13);
        add(cushion(back0.clone().addScaledVector(s0.up, -0.02), back0.clone().addScaledVector(s0.up, 0.28), 0.3, 0.07, mats));
        add(roller(s0.kneeC.clone().add(V(0, -0.12, 0.09)), 0.42, 0.045, mats));
        add(tube(V(0, s0.kneeC.y - 0.12, s0.kneeC.z + 0.09), V(0, seatTop - 0.1, s0.hipC.z + 0.2), mats, 0.045));
        const chest = b.joints.chest;
        const yaw = () => {
          const f = V(0, 0, 1).applyQuaternion(chest.getWorldQuaternion(new THREE.Quaternion()));
          return Math.atan2(f.x, f.z);
        };
        const axisZ = W(b, 'chest').z;
        const top = s0.head.y + 0.36;
        const colZ = s0.hipC.z - 0.45;
        add(tube(V(0, 0.04, colZ), V(0, top, colZ), mats, 0.09));
        add(tube(V(0, top, colZ), V(0, top, axisZ), mats, 0.07));
        add(footRail(V(0, 0, colZ - 0.2), V(0, 0, s0.hipC.z + 0.2), mats));
        add(hub(V(0, top - 0.05, axisZ), mats, 0.06, 0.08)).rotation.set(0, 0, 0);
        // drehender Teil, Koordinaten relativ zur Achse
        const yoke = add(new THREE.Group());
        const shY = s0.shC.y;
        const loc = (x: number, y: number, z: number) => V(x, y - top, z);
        const parts: THREE.Object3D[] = [
          tube(loc(0, top - 0.05, 0), loc(0, s0.head.y + 0.25, 0), mats, 0.05),
          tube(loc(-0.28, s0.head.y + 0.25, 0), loc(0.28, s0.head.y + 0.25, 0), mats, 0.05),
        ];
        for (const sx of [-1, 1]) {
          parts.push(tube(loc(sx * 0.28, s0.head.y + 0.25, 0), loc(sx * 0.28, shY + 0.13, 0), mats, 0.045));
          parts.push(tube(loc(sx * 0.28, shY + 0.13, 0), loc(sx * 0.28, shY + 0.13, 0.27), mats, 0.045));
          // Schulterpolster oben auf den Schultern
          parts.push(cushion(loc(sx * 0.15, shY + 0.115, -0.08), loc(sx * 0.15, shY + 0.115, 0.1), 0.1, 0.06, mats));
          parts.push(tube(loc(sx * 0.15, shY + 0.13, 0), loc(sx * 0.28, shY + 0.13, 0), mats, 0.035));
          parts.push(tube(loc(sx * 0.28, shY + 0.13, 0.27), loc(sx * 0.1, shY - 0.05, 0.36), mats, 0.04));
        }
        // Brustpolster vor dem Brustbein, die Arme umfassen es
        parts.push(padBox(0.2, 0.24, 0.06, loc(0, shY - 0.14, 0.36), mats));
        for (const o of parts) yoke.add(o);
        yoke.position.set(0, top, axisZ);
        ups.push(() => {
          yoke.rotation.set(0, yaw(), 0);
        });
        const yaw0 = yaw();
        placeStack(V(-0.62, 0, colZ + 0.05), V(1, 0, 0.3), 1.9, () => Math.abs(yaw() - yaw0) * 0.18);
        break;
      }
      case 'trapBar': {
        const tb = add(trapBar(mats, Math.abs(gripPos(b, 'R').x)));
        ups.push(() => {
          tb.position.copy(mid(gripPos(b, 'R'), gripPos(b, 'L')));
        });
        add(shadow(new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.02, 2.0), mats.base))).position.set(0, 0.01, s0.ankleC.z);
        break;
      }
      case 'rearBench': {
        // Flachbank hinter dem Körper: hinterer (linker) Fuß liegt mit dem Spann darauf
        const a = W(b, 'ankleL');
        const top = Math.max(0.2, a.y - 0.07);
        const zc = a.z - 0.2;
        add(cushion(V(0.05, top - 0.04, zc - 0.32), V(0.05, top - 0.04, zc + 0.22), 0.3, 0.08, mats));
        add(tube(V(0.05, top - 0.09, zc - 0.25), V(0.05, top - 0.09, zc + 0.14), mats, 0.06));
        for (const dz of [-0.25, 0.14]) {
          add(tube(V(0.05, top - 0.09, zc + dz), V(0.05, 0.04, zc + dz), mats, 0.06));
          add(footRail(V(-0.17, 0, zc + dz), V(0.27, 0, zc + dz), mats));
        }
        break;
      }
      case 'kettlebell': {
        // hängt in Verlängerung der Arme (Schultermitte → Hände)
        const kb = add(kettlebell(mats));
        const sh = () => mid(W(b, 'shoulderR'), W(b, 'shoulderL'));
        ups.push(() => {
          const g = mid(gripPos(b, 'R'), gripPos(b, 'L'));
          const dir = g.clone().sub(sh()).normalize();
          kb.position.copy(g);
          kb.quaternion.setFromUnitVectors(V(0, -1, 0), dir);
        });
        break;
      }
      case 'mat': {
        // Gymnastikmatte unter dem Körper
        const zs = [W(b, 'head').z, W(b, 'ankleR').z, W(b, 'wristR').z];
        const z0 = Math.min(...zs) - 0.2;
        const z1 = Math.max(...zs) + 0.2;
        const xs = [W(b, 'head').x, W(b, 'ankleR').x];
        const m = add(
          g.k === 'mat' && g.across
            ? padBox(Math.abs(xs[0] - xs[1]) + 0.4, 0.012, 0.7, V((xs[0] + xs[1]) / 2, 0.006, 0.08), mats)
            : padBox(0.62, 0.012, z1 - z0, V(0, 0.006, (z0 + z1) / 2), mats),
        );
        m.material = new THREE.MeshStandardMaterial({ color: 0x2e3a48, roughness: 0.9 });
        break;
      }
      case 'lateralPads': {
        // Seithebe-Maschine: Lehne, Drehachsen hinter den Schultern, Polster außen an den Oberarmen
        const a = s0.hipC.clone().addScaledVector(s0.back, 0.13);
        const c = s0.neck.clone().addScaledVector(s0.back, 0.13).addScaledVector(s0.up, 0.04);
        add(cushion(a, c, 0.36, 0.08, mats));
        const behind = mid(a, c).addScaledVector(s0.back, 0.07);
        add(tube(behind, behind.clone().setY(0.04), mats, 0.07));
        for (const S of ['R', 'L'] as const) {
          const sx = S === 'R' ? -1 : 1;
          const sh = W(b, `shoulder${S}`);
          const hubAt = V(sh.x, sh.y, sh.z - 0.16);
          add(hub(hubAt, mats, 0.05, 0.06)).rotation.set(Math.PI / 2, 0, 0);
          add(tube(hubAt.clone().add(V(0, 0, -0.03)), V(0, hubAt.y, hubAt.z - 0.03).setX(0), mats, 0.05));
          const pad = add(padBox(0.06, 0.2, 0.15, V(0, 0, 0), mats));
          const lever = add(pipe(0.022, mats.frame));
          const strut = add(pipe(0.02, mats.frame));
          ups.push(() => {
            const sw = W(b, `shoulder${S}`);
            const el = W(b, `elbow${S}`);
            const ua = el.clone().sub(sw).normalize();
            // Polster außen am Oberarm kurz vor dem Ellenbogen (senkrecht zum Oberarm, nach außen/oben)
            let out = V(sx, 0, 0)
              .sub(ua.clone().multiplyScalar(ua.x * sx))
              .normalize();
            if (out.lengthSq() < 1e-6) out = V(sx, 0, 0);
            const pc = sw.clone().lerp(el, 0.8).addScaledVector(out, 0.075);
            pad.position.copy(pc);
            // dünne Seite des Polsters zeigt zum Arm (x = außen, y = Oberarm)
            const ox = out
              .clone()
              .sub(ua.clone().multiplyScalar(out.dot(ua)))
              .normalize();
            pad.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(ox, ua, ox.clone().cross(ua)));
            const behindPad = pc.clone().add(V(0, 0, hubAt.z - pc.z));
            setPipe(strut, pc, behindPad);
            setPipe(lever, behindPad, hubAt);
          });
        }
        driver = displacement(() => W(b, 'elbowL'));
        break;
      }
      case 'cableLow': {
        // einarmiges Seitheben: Turm auf der linken Seite, Rolle unten vorne
        const pulley = V(0.6, 0.16, s0.hipC.z + 0.24);
        b.grip.R.add(handleGrip(mats));
        const len0 = pulley.distanceTo(gripPos(b, 'R'));
        placeStack(V(0.86, 0, pulley.z), V(-1, 0, 0), 2.1, () => (pulley.distanceTo(gripPos(b, 'R')) - len0) * 0.5);
        add(padBox(0.12, 0.12, 0.1, pulley.clone().setX(0.68), mats)).material = mats.frame;
        const wheel = add(shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 24), mats.chrome)));
        wheel.position.copy(pulley);
        wheel.rotation.x = Math.PI / 2;
        const geo = new THREE.BufferGeometry().setFromPoints([pulley, pulley]);
        add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xb0b0b8 })));
        ups.push(() => geo.setFromPoints([pulley, gripPos(b, 'R')]));
        break;
      }
      case 'shrugMachine': {
        // Shrug-Maschine: Griffe an Hebeln mit Drehpunkt vor dem Körper, Standplattform
        add(padBox(0.9, 0.04, 0.7, V(0, 0.02, s0.ankleC.z + 0.05), mats)).material = mats.base;
        const region = leverRegion('shrug-machine', s0, mid(s0.grips.R, s0.grips.L))!;
        for (const S of ['R', 'L'] as const) {
          b.grip[S].add(handleGrip(mats));
          const out = S === 'R' ? -1 : 1;
          const xo = (Math.abs(s0.grips[S].x) + 0.08) * out;
          const pts = sampleK(ctx, () => gripPos(b, S));
          const pv = bestPivot(pts, region.y, region.z).setX(xo);
          add(hub(pv, mats, 0.05, 0.08));
          add(tube(pv.clone().setX(xo + out * 0.06), V(xo + out * 0.06, 0.04, pv.z), mats, 0.065));
          const stub = add(pipe(0.02, mats.frame));
          const lever = add(pipe(0.026, mats.frame));
          const horn = add(pipe(0.025, mats.chrome));
          const plate = add(shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.045, 48), mats.plate)));
          ups.push(() => {
            const gp = gripPos(b, S);
            const end = gp.clone().setX(xo);
            setPipe(stub, gp.clone().add(V(out * 0.06, 0, 0)), end);
            setPipe(lever, end, pv);
            // Plattenhorn hinter dem Griff (Verlängerung des Hebels)
            const d = end.clone().sub(pv).normalize();
            const hornEnd = end.clone().addScaledVector(d, 0.12);
            setPipe(horn, end.clone().setX(xo + out * 0.02), hornEnd.clone().setX(xo + out * 0.2));
            plate.position.copy(hornEnd.clone().setX(xo + out * 0.12));
            plate.rotation.set(0, 0, Math.PI / 2);
          });
        }
        break;
      }
      case 'treadmill': {
        // Laufband: Deck mit laufendem Band, Seitentrittflächen, Konsole mit Handläufen
        // Bandoberfläche unter dem tiefsten Punkt von Ferse oder Zehen
        const lowFoot = () => Math.min(...(['R', 'L'] as const).flatMap((S) => [V(0, -0.073, -0.06), V(0, -0.09, 0.27)].map((p) => b.joints[`ankle${S}`].localToWorld(p).y)));
        const soles = sampleK(
          ctx,
          lowFoot,
          Array.from({ length: 16 }, (_, i) => i / 16),
        );
        const belt = Math.min(...soles) - 0.004;
        const zc = s0.hipC.z - 0.05;
        const len = 1.7;
        add(padBox(0.8, belt - 0.02, len + 0.1, V(0, (belt - 0.02) / 2, zc), mats)).material = mats.base;
        const beltMat = new THREE.MeshStandardMaterial({ color: 0x151517, roughness: 0.95 });
        add(new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.012, len), beltMat)).position.set(0, belt - 0.006, zc);
        for (const x of [-0.34, 0.34]) add(padBox(0.12, 0.02, len, V(x, belt - 0.01, zc), mats)).material = mats.frame;
        // Querrillen auf dem Band laufen nach hinten
        const slatMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.9 });
        const slats = Array.from({ length: 12 }, () => add(new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.004, 0.012), slatMat)));
        ups.push(() => {
          const off = ((performance.now() / 1000) * 1.2) % (len / 12);
          slats.forEach((m, i) => m.position.set(0, belt + 0.001, zc + len / 2 - ((i * len) / 12 + off)));
        });
        const zF = zc + len / 2;
        add(padBox(0.8, 0.22, 0.28, V(0, 0.11, zF + 0.1), mats)).material = mats.frame;
        for (const x of [-0.37, 0.37]) {
          add(tube(V(x, 0.2, zF + 0.12), V(x, 1.28, zF - 0.02), mats, 0.06));
          add(tube(V(x, 1.02, zF - 0.02), V(x, 1.02, zF - 0.5), mats, 0.04, mats.chrome));
        }
        const con = add(padBox(0.66, 0.08, 0.3, V(0, 1.32, zF - 0.06), mats));
        con.material = mats.frame;
        con.rotation.x = -0.5;
        break;
      }
      case 'bike': {
        // Ergometer: Sattel, Lenker, Schwungrad vorne, Kurbeln an den Pedalen
        const pedalAt = (S: 'R' | 'L') => b.joints[`ankle${S}`].localToWorld(V(0, -0.06, 0.07));
        const centers = sampleK(ctx, () => mid(pedalAt('R'), pedalAt('L')));
        const c = centers
          .reduce((a, v) => a.add(v), V(0, 0, 0))
          .multiplyScalar(1 / centers.length)
          .setX(0);
        add(hub(c, mats, 0.07, 0.12));
        const cranks = (['R', 'L'] as const).map(() => add(pipe(0.014, mats.chrome)));
        const pedals = (['R', 'L'] as const).map(() => add(padBox(0.1, 0.025, 0.07, V(0, 0, 0), mats)));
        ups.push(() => {
          for (const [i, S] of (['R', 'L'] as const).entries()) {
            const pp = pedalAt(S);
            const sx = S === 'R' ? -1 : 1;
            setPipe(cranks[i], c.clone().setX(sx * 0.09), pp.clone().setX(sx * 0.09));
            pedals[i].position.copy(pp.clone().setX(pp.x + sx * 0.02));
          }
        });
        // Schwungrad-Verkleidung vorne
        const fw = c.clone().add(V(0, 0.1, 0.4));
        const wheel = add(shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.12, 48), mats.frame)));
        wheel.rotation.z = Math.PI / 2;
        wheel.position.copy(fw);
        // Sattel unter dem Becken, Sattelstütze zum Tretlager
        // Sattel unter den Sitzbeinhöckern, Nase kurz (Oberschenkel bewegen sich frei)
        const saddle = s0.hipC.clone().add(V(0, -0.16, -0.05));
        add(padBox(0.17, 0.055, 0.24, saddle, mats));
        add(tube(saddle.clone().add(V(0, -0.03, 0)), c.clone().add(V(0, 0.04, -0.06)), mats, 0.06));
        // Rahmen nach vorne zum Lenker
        const gm = mid(s0.grips.R, s0.grips.L);
        const stem = V(0, gm.y - 0.06, gm.z + 0.04);
        add(tube(c.clone().add(V(0, 0.04, 0.06)), V(0, fw.y + 0.15, fw.z - 0.05), mats, 0.07));
        add(tube(V(0, fw.y + 0.15, fw.z - 0.05), stem, mats, 0.06));
        const bar = add(pipe(0.016, mats.pad));
        setPipe(bar, gm.clone().setX(-0.3), gm.clone().setX(0.3));
        add(tube(stem, gm.clone().setX(0), mats, 0.045));
        // Fußgestell vorne und hinten
        const zr = saddle.z - 0.25;
        add(tube(V(0, 0.06, zr), V(0, 0.06, fw.z + 0.2), mats, 0.07));
        add(tube(c.clone().add(V(0, -0.04, 0)), V(0, 0.06, c.z), mats, 0.06));
        add(tube(saddle.clone().add(V(0, -0.2, -0.08)), V(0, 0.06, zr + 0.05), mats, 0.06));
        add(tube(fw, V(0, 0.06, fw.z + 0.1), mats, 0.06));
        for (const z of [zr, fw.z + 0.2]) add(footRail(V(-0.3, 0, z), V(0.3, 0, z), mats));
        break;
      }
      case 'crossTrainer': {
        // Crosstrainer: Pedale auf Schienen, Schwungrad vorne, Griffstangen schwingen gegengleich
        const pedalAt = (S: 'R' | 'L') => b.joints[`ankle${S}`].localToWorld(V(0, -0.08, 0.04));
        const zs = sampleK(ctx, () => [pedalAt('R').z, pedalAt('L').z]).flat();
        const zF = Math.max(...zs) + 0.5;
        const zB = Math.min(...zs) - 0.35;
        const fw = V(0, 0.36, zF);
        const wheel = add(shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 48), mats.frame)));
        wheel.rotation.z = Math.PI / 2;
        wheel.position.copy(fw);
        add(tube(V(0, 0.06, zB), V(0, 0.06, zF + 0.2), mats, 0.08));
        for (const z of [zB, zF + 0.15]) add(footRail(V(-0.32, 0, z), V(0.32, 0, z), mats));
        // Säule kurz vor den Griffen (Griffstangen hängen daran), Schwungrad ganz vorne
        const gz = (s0.grips.R.z + s0.grips.L.z) / 2;
        const zC = gz + 0.22;
        add(tube(V(0, 0.06, zC), V(0, 1.4, zC - 0.06), mats, 0.08));
        add(tube(V(0, 0.4, zC), fw, mats, 0.06));
        const con = add(padBox(0.36, 0.06, 0.24, V(0, 1.44, zC - 0.1), mats));
        con.material = mats.frame;
        con.rotation.x = -0.5;
        const pedals = (['R', 'L'] as const).map(() => {
          const m = add(padBox(0.14, 0.03, 0.32, V(0, 0, 0), mats));
          m.material = mats.base;
          return m;
        });
        const links = (['R', 'L'] as const).map(() => add(pipe(0.022, mats.frame)));
        const poles = (['R', 'L'] as const).map(() => add(pipe(0.022, mats.frame)));
        for (const S of ['R', 'L'] as const) b.grip[S].add(handleGrip(mats));
        ups.push(() => {
          for (const [i, S] of (['R', 'L'] as const).entries()) {
            const sx = S === 'R' ? -1 : 1;
            const pp = pedalAt(S);
            pedals[i].position.copy(pp);
            // Pedalarm von der Ferse zur Kurbel am Schwungrad
            setPipe(links[i], pp.clone().add(V(sx * 0.08, -0.01, -0.12)), fw.clone().setX(sx * 0.12));
            // Griffstange: Drehpunkt an der Säule, oben der Griff
            const pv = V(sx * 0.2, 0.98, zC - 0.04);
            const gp = gripPos(b, S);
            const d = gp.clone().sub(pv).normalize();
            setPipe(poles[i], pv.clone().addScaledVector(d, -0.5), gp.clone().addScaledVector(d, 0.07));
          }
        });
        break;
      }
      case 'rower': {
        // Rudergerät: Laufschiene, Rollsitz, Fußstützen, Schwungrad mit Zugkette
        const pel = sampleK(ctx, () => snap(b).hipC);
        const seatY = Math.min(...pel.map((p) => p.y)) - 0.095;
        const footAt = (S: 'R' | 'L') => b.joints[`ankle${S}`].localToWorld(V(0, -0.075, 0.06));
        const fR = footAt('R');
        const zF = fR.z + 0.4;
        const zB = Math.min(...pel.map((p) => p.z)) - 0.45;
        add(tube(V(0, seatY - 0.06, zB), V(0, seatY - 0.06, zF - 0.1), mats, 0.08, mats.chrome));
        add(tube(V(0, seatY - 0.1, zB + 0.05), V(0, 0.04, zB + 0.05), mats, 0.06));
        add(footRail(V(-0.25, 0, zB + 0.05), V(0.25, 0, zB + 0.05), mats));
        const seat = add(padBox(0.3, 0.06, 0.3, V(0, seatY - 0.03, 0), mats));
        ups.push(() => {
          seat.position.z = snap(b).hipC.z + 0.03;
        });
        for (const S of ['R', 'L'] as const) {
          const plate = add(padBox(0.12, 0.025, 0.28, footAt(S), mats));
          plate.material = mats.base;
          plate.quaternion.copy(b.joints[`ankle${S}`].getWorldQuaternion(new THREE.Quaternion()));
        }
        const fw = V(0, 0.48, zF);
        const wheel = add(shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.16, 48), mats.frame)));
        wheel.rotation.z = Math.PI / 2;
        wheel.position.copy(fw);
        add(tube(fw.clone().add(V(0, -0.2, 0.05)), V(0, 0.04, zF + 0.1), mats, 0.07));
        add(footRail(V(-0.28, 0, zF + 0.1), V(0.28, 0, zF + 0.1), mats));
        add(tube(V(0, fR.y - 0.05, fR.z), V(0, 0.2, zF - 0.05), mats, 0.06));
        // Monitor auf einem Arm über dem Schwungrad
        add(tube(fw.clone().add(V(0, 0.25, -0.05)), V(0, 0.95, zF - 0.3), mats, 0.035));
        add(padBox(0.2, 0.15, 0.04, V(0, 0.98, zF - 0.32), mats)).material = mats.frame;
        const handle = add(pipe(0.016, mats.pad));
        const chain = new THREE.BufferGeometry().setFromPoints([fw, fw]);
        add(new THREE.Line(chain, new THREE.LineBasicMaterial({ color: 0x9a9aa2 })));
        const exit = fw.clone().add(V(0, 0.12, -0.25));
        ups.push(() => {
          const gm = mid(gripPos(b, 'R'), gripPos(b, 'L'));
          setPipe(handle, gm.clone().setX(-0.26), gm.clone().setX(0.26));
          chain.setFromPoints([gm, exit]);
        });
        break;
      }
      case 'stepper': {
        // Stepper: Pedale an Schwingarmen mit Drehpunkt hinten, Säule mit Konsole, seitliche Haltegriffe
        const pedalAt = (S: 'R' | 'L') => b.joints[`ankle${S}`].localToWorld(V(0, -0.08, 0.04));
        const zs = sampleK(ctx, () => [pedalAt('R').z, pedalAt('L').z]).flat();
        const zF = Math.max(...zs) + 0.3;
        const zB = Math.min(...zs) - 0.45;
        add(tube(V(0, 0.06, zB), V(0, 0.06, zF + 0.1), mats, 0.08));
        for (const z of [zB, zF + 0.05]) add(footRail(V(-0.34, 0, z), V(0.34, 0, z), mats));
        add(tube(V(0, 0.06, zF), V(0, 1.38, zF - 0.06), mats, 0.09));
        const con = add(padBox(0.4, 0.06, 0.24, V(0, 1.4, zF - 0.1), mats));
        con.material = mats.frame;
        con.rotation.x = -0.5;
        const gm = mid(s0.grips.R, s0.grips.L);
        for (const S of ['R', 'L'] as const) {
          const g0 = s0.grips[S];
          add(tube(V(g0.x, g0.y - 0.01, zF - 0.05), V(g0.x, g0.y - 0.01, g0.z - 0.12), mats, 0.035, mats.chrome));
          add(tube(V(g0.x, g0.y - 0.01, zF - 0.05), V(0, g0.y - 0.01, zF - 0.05), mats, 0.04));
        }
        void gm;
        const pivotZ = zB + 0.05;
        add(hub(V(0, 0.22, pivotZ), mats, 0.06, 0.3));
        add(tube(V(0, 0.22, pivotZ), V(0, 0.06, pivotZ), mats, 0.07));
        const arms = (['R', 'L'] as const).map(() => add(pipe(0.024, mats.frame)));
        const pedals = (['R', 'L'] as const).map(() => {
          const m = add(padBox(0.16, 0.03, 0.3, V(0, 0, 0), mats));
          m.material = mats.base;
          return m;
        });
        ups.push(() => {
          for (const [i, S] of (['R', 'L'] as const).entries()) {
            const pp = pedalAt(S);
            pedals[i].position.copy(pp);
            setPipe(arms[i], V(pp.x, 0.22, pivotZ), pp.clone().add(V(0, -0.03, 0)));
          }
        });
        break;
      }
      default:
        moreGear(g, { b, spec, mats, s0, add, ups, placeStack });
        break;
    }
  }
  current = 'cable';
  if (spec.id === 'ext-rotation') {
    // Kabel von der Gegenseite auf Ellenbogenhöhe
    const pulley = V(0.75, W(b, 'elbowR').y, s0.hipC.z + 0.25);
    const len0 = pulley.distanceTo(gripPos(b, 'R'));
    placeStack(V(0.92, 0, pulley.z), V(-1, 0, 0), 2.1, () => (pulley.distanceTo(gripPos(b, 'R')) - len0) * 0.5);
    const geo = new THREE.BufferGeometry().setFromPoints([pulley, pulley]);
    add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xb0b0b8 })));
    b.grip.R.add(handleGrip(mats));
    ups.push(() => geo.setFromPoints([pulley, gripPos(b, 'R')]));
  }
  if (STACK_MACHINES.has(spec.id) && !stacks.length) {
    // Gewichtsstapel seitlich hinter der Maschine (auf der vom Betrachter abgewandten Seite), mit Fußrohr verbunden
    current = 'stack';
    const lying = Math.abs(s0.up.y) < 0.75;
    const z = lying ? s0.kneeC.z + 0.15 : s0.hipC.z - 0.32;
    placeStack(V(-0.7, 0, z), V(1, 0, 0.35), 1.9);
    add(footRail(V(-0.55, 0, z), V(0, 0, z), mats));
  }
  return {
    update: () => {
      ups.forEach((u) => u());
      for (const { st, drive } of stacks) st.lift(drive());
    },
  };
}
