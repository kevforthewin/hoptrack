/**
 * Kontaktpunkte: Bei vielen Übungen steht fest, was sich NICHT bewegt – die Hände am Boden, die Schultern auf der Bank,
 * der hintere Fuß beim Ausfallschritt, die Stange über dem Mittelfuß. Diese Helfer setzen die Pose nach der
 * 2D-Umrechnung genau auf solche Punkte (Meter, y = oben, z = vorne, Boden y = 0). Sollwerte: docs/biomechanik.md
 */
import { ballOffset, L, pelvisPos, rad, tilt, trunk } from './dims3d';
import type { Arm3, P3, V3 } from './rig';

export type Adjust = (p: P3, k: number) => P3;
type YZ = [number, number];
type S = 'R' | 'L';
const SIDES: S[] = ['R', 'L'];
const sgn = (s: S) => (s === 'R' ? -1 : 1);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** Schulter → Griff bei fast gestrecktem Arm (~5° Restbeugung) */
const REACH = L.arm * 0.997;

export const chain =
  (...fs: Adjust[]): Adjust =>
  (p, k) =>
    fs.reduce((q, f) => f(q, k), p);

const withArm = (p: P3, s: S, arm: Partial<Arm3>): P3 => ({ ...p, [s]: { ...p[s], arm: { ...p[s].arm, elbow: undefined, poleInSpace: undefined, space: 'world', ...arm } } });

/** Kniegelenk aus Hüfte, Sprunggelenk und Beugerichtung (gleiche Rechnung wie das Bein-IK in rig.ts) */
export function kneeOf(p: P3, s: S): V3 {
  const { hip } = trunk(p);
  const h: V3 = [sgn(s) * L.hipX, hip[0], hip[1]];
  const { ankle, pole } = p[s].leg;
  const d = ankle.map((a, i) => a - h[i]) as V3;
  const len = Math.min(L.thigh + L.shin - 1e-3, Math.hypot(...d));
  const u = d.map((x) => x / Math.hypot(...d)) as V3;
  const dot = pole[0] * u[0] + pole[1] * u[1] + pole[2] * u[2];
  const q = pole.map((x, i) => x - u[i] * dot) as V3;
  const ql = Math.hypot(...q) || 1;
  const c = (L.thigh ** 2 + len ** 2 - L.shin ** 2) / (2 * L.thigh * len);
  const n = Math.sqrt(Math.max(0, 1 - c * c));
  return h.map((x, i) => x + u[i] * L.thigh * c + (q[i] / ql) * L.thigh * n) as V3;
}

/** vorderste Stelle der Beine auf Höhe y (Schienbein ~5 cm, Oberschenkel bis ~9 cm dick) */
function legFront(p: P3, y: number): number {
  const { hip } = trunk(p);
  let z = -9;
  for (const s of SIDES) {
    const kn = kneeOf(p, s);
    const an = p[s].leg.ankle;
    const probe = (py: number, pz: number, r: number) => {
      const h = Math.abs(y - py);
      if (h < r) z = Math.max(z, pz + Math.sqrt(r * r - h * h));
    };
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      probe(mix(an[1], kn[1], t), mix(an[2], kn[2], t), mix(0.04, 0.055, t));
      probe(mix(kn[1], hip[0], t), mix(kn[2], hip[1], t), mix(0.06, 0.09, t));
    }
  }
  return z;
}

/** Heben mit gestreckten Armen: die Hände hängen auf einer senkrechten Linie `z`; mit `legs` gleitet die Stange dicht am Bein */
export const hangingBar =
  (o: { x: number; z: number; legs?: boolean; gap?: number }): Adjust =>
  (p) => {
    const { shoulder } = trunk(p);
    const lat = o.x - L.shoulderX;
    let z = o.z;
    let y = 0;
    for (let i = 0; i < 6; i++) {
      const dz = z - shoulder[1];
      y = shoulder[0] - Math.sqrt(Math.max(0.01, REACH ** 2 - lat ** 2 - dz ** 2));
      if (o.legs) z = Math.max(o.z, legFront(p, y) + (o.gap ?? 0.02));
    }
    return SIDES.reduce((q, s) => withArm(q, s, { hand: [sgn(s) * o.x, y, z], pole: [sgn(s) * 0.25, 0, -1] }), p);
  };

/** Rudern: Arme hängen gestreckt senkrecht → Griff an den Rumpf (`end` = [oben, vorne] im Rumpfsystem ab Schultergelenk) */
export const rowTo =
  (o: { x: [number, number]; end: YZ; pole: V3; sides?: S[]; startZ?: number }): Adjust =>
  (p, k) => {
    const { shoulder } = trunk(p);
    const lat = o.x[0] - L.shoulderX;
    const dz = o.startZ ?? 0;
    const a: YZ = [-Math.sqrt(REACH ** 2 - lat ** 2 - dz ** 2), dz];
    const e = tilt(o.end, p.pitch + p.spine);
    return (o.sides ?? SIDES).reduce(
      (q, s) =>
        withArm(q, s, {
          hand: [sgn(s) * mix(o.x[0], o.x[1], k), shoulder[0] + mix(a[0], e[0], k), shoulder[1] + mix(a[1], e[1], k)],
          pole: [sgn(s) * o.pole[0], o.pole[1], o.pole[2]],
        }),
      p,
    );
  };

/** Hände bleiben an festen Stellen im Raum (Boden, Haltegriff); x wird gespiegelt */
export const handsFixed =
  (hand: V3, pole: V3, more: Pick<Arm3, 'elbow' | 'wristExt'> = {}): Adjust =>
  (p) =>
    SIDES.reduce((q, s) => {
      const m = (a: V3): V3 => [sgn(s) * a[0], a[1], a[2]];
      return withArm(q, s, { hand: m(hand), pole: m(pole), wristExt: more.wristExt, elbow: more.elbow && m(more.elbow) });
    }, p);

/** Schultern liegen auf (Bank, Boden), das Becken schwenkt um sie: Hip Thrust, Glute Bridge */
export const shoulderPivot =
  (at: YZ, pitch: [number, number]): Adjust =>
  (p, k) => {
    const q: P3 = { ...p, pitch: mix(pitch[0], pitch[1], k), spine: 0, pelvis: [0, 0, 0] };
    const { shoulder } = trunk(q);
    return { ...q, pelvis: [0, at[0] - shoulder[0], at[1] - shoulder[1]] };
  };

/** Becken bleibt liegen, nur die Wirbelsäule rollt ein (Crunch) */
export const pelvisStays =
  (hip: YZ, pitch: number, curl: [number, number]): Adjust =>
  (p, k) => ({ ...p, pitch, spine: mix(curl[0], curl[1], k), pelvis: pelvisPos(hip, pitch) });

/** Hinterer (linker) Fuß bleibt stehen: auf dem Ballen am Boden (`ball` = z) oder mit dem Spann auf der Bank (`ankle` = [y, z]) */
export const rearFoot =
  (o: { ball?: number; ankle?: YZ; pitch: [number, number]; x: number }): Adjust =>
  (p, k) => {
    const foot = mix(o.pitch[0], o.pitch[1], k);
    const b = ballOffset(foot);
    const ankle: V3 = o.ankle ? [o.x, o.ankle[0], o.ankle[1]] : [o.x, 0.004 - b[0], o.ball! - b[1]];
    return { ...p, L: { ...p.L, leg: { ankle, pole: [0.05, -0.6, 1], foot, yaw: 0, toe: o.ankle ? 0 : Math.min(65, foot) } } };
  };

/**
 * Körper als gerade Linie auf den Zehenballen (Plank, Liegestütz): `shoulder` = Höhe der Schultergelenke Start → Ende.
 */
export const bodyLine =
  (o: { ball: number; shoulder: [number, number]; x: number; /** Füße erhöht (m) */ up?: number }): Adjust =>
  (p, k) => {
    // sanfter Beginn: aus dem gestreckten Arm knickt der Ellenbogen sonst ruckartig ein
    const y = mix(o.shoulder[0], o.shoulder[1], Math.pow(k, 1.35));
    const leg = (L.thigh + L.shin) * 0.998;
    let a = 15; // Winkel der Körperlinie zum Boden
    let hip: YZ = [0, 0];
    let ankle: YZ = [0, 0];
    let q = p;
    for (let i = 0; i < 12; i++) {
      const foot = 88 - a;
      const b = ballOffset(foot);
      ankle = [0.004 + (o.up ?? 0) - b[0], o.ball - b[1]];
      hip = [ankle[0] + Math.sin(rad(a)) * leg, ankle[1] + Math.cos(rad(a)) * leg];
      const pitch = 90 - a;
      q = { ...p, pitch, spine: 0, pelvis: pelvisPos(hip, pitch) };
      const err = y - trunk(q).shoulder[0];
      a += (err / 1.3) * 57;
    }
    const foot = 88 - a;
    for (const s of SIDES) q = { ...q, [s]: { ...q[s], leg: { ankle: [sgn(s) * o.x, ankle[0], ankle[1]], pole: [0, -1, 0.3], foot, yaw: 0, toe: Math.min(86, foot) } } };
    return q;
  };

/** Schlitten (Hackenschmidt): Hüfte fährt geradlinig entlang der Rückenlinie, der Rumpfwinkel bleibt */
export const sled =
  (hip: YZ, back: number, travel: number): Adjust =>
  (p, k) => {
    const h: YZ = [hip[0] - Math.cos(rad(back)) * travel * k, hip[1] + Math.sin(rad(back)) * travel * k];
    return { ...p, pitch: -back, spine: 0, pelvis: pelvisPos(h, -back) };
  };

/** freie Hand liegt auf dem Oberschenkel kurz über dem Knie */
export const handOnThigh =
  (s: S): Adjust =>
  (p) => {
    const kn = kneeOf(p, s);
    const { hip } = trunk(p);
    const t = 0.2;
    // auf der Vorderseite des Oberschenkels: senkrecht zum Knochen nach vorne-oben (im Sitzen: nach oben)
    const d = [kn[1] - hip[0], kn[2] - hip[1]];
    const l = Math.hypot(d[0], d[1]) || 1;
    const hand: V3 = [mix(kn[0], sgn(s) * L.hipX, t), mix(kn[1], hip[0], t) + (d[1] / l) * 0.1, mix(kn[2], hip[1], t) - (d[0] / l) * 0.1];
    return withArm(p, s, { hand, pole: [sgn(s), -0.3, -0.4] });
  };

/** Kickback: Oberarm steht fest parallel zum Rumpf, nur der Ellenbogen streckt (`flex` = Beugung in Grad von … bis) */
export const kickback =
  (s: S, flex: [number, number] = [92, 8]): Adjust =>
  (p, k) => {
    const { shoulder } = trunk(p);
    const lean = p.pitch + p.spine;
    // Richtung im Rumpfsystem: 0° = am Rumpf entlang Richtung Becken, plus = nach hinten/oben
    const dir = (deg: number): YZ => tilt([-Math.cos((deg * Math.PI) / 180), -Math.sin((deg * Math.PI) / 180)], lean);
    const u = dir(8);
    const f = dir(8 - mix(flex[0], flex[1], k));
    const x = L.shoulderX + 0.045;
    const hand: V3 = [sgn(s) * x, shoulder[0] + u[0] * L.upperArm + f[0] * L.foreGrip, shoulder[1] + u[1] * L.upperArm + f[1] * L.foreGrip];
    // Ellenbogen als fester Punkt (nicht nur als Richtung), sonst wandert er beim Strecken
    const elbow: V3 = [sgn(s) * x, shoulder[0] + u[0] * L.upperArm, shoulder[1] + u[1] * L.upperArm];
    return withArm(p, s, { hand, elbow, pole: [sgn(s) * 0.02, u[0] - f[0], u[1] - f[1]] });
  };

/** Halbmesser des Medizinballs (m) */
export const MEDBALL_R = 0.105;
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => a.map((x) => x / (Math.hypot(...a) || 1)) as V3;

/**
 * Russian Twist: Ball läuft im Bogen über die Oberschenkel und tippt links und rechts neben der Hüfte fast auf den Boden.
 * Der Oberkörper dreht mit, die Hände liegen links und rechts am Ball (Daumen oben).
 */
export const ballTwist: Adjust = (p, k) => {
  const { shoulder, hip } = trunk(p);
  const u = 1 - 2 * k; // 1 = linke Seite, −1 = rechte Seite
  const c = Math.sqrt(Math.max(0, 1 - u * u * 0.98));
  const low = MEDBALL_R + 0.03;
  const ball: V3 = [u * 0.4, mix(low, shoulder[0] - 0.02, c), mix(hip[1] + 0.12, shoulder[1] + 0.47, c)];
  // Ballachse (rechte → linke Hand) dreht mit dem Oberkörper
  const a = rad(62 * u);
  const axis: V3 = norm([Math.cos(a), -0.25 * u, -Math.sin(a)]);
  const reach = norm([ball[0], ball[1] - shoulder[0], ball[2] - shoulder[1]]);
  const thumb = norm(cross(reach, axis));
  const out: P3 = { ...p, twist: 46 * u };
  return SIDES.reduce<P3>((q, s) => {
    const r = sgn(s) * (MEDBALL_R + 0.012);
    return withArm(q, s, { hand: [ball[0] + axis[0] * r, ball[1] + axis[1] * r, ball[2] + axis[2] * r], pole: [sgn(s) * 0.8, -1, -0.2], grip: thumb });
  }, out);
};
