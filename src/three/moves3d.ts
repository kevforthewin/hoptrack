/**
 * 3D-Haltungen der Katalog-Erweiterung (2026-12).
 *  - `moreCfg`: Einstellungen für Fassungen vorhandener Bewegungen (Griff, Kamera, Kontaktpunkte)
 *  - `MOVES3D`: Bewegungen, die direkt in 3D beschrieben sind (Meter: y hoch, z vorne; rechte Körperseite = −x)
 */
import type { Pose } from '../domain/movement';
import { bodyLine, chain, handOnThigh, handsFixed, hangingBar, kickback, kneeOf, rearFoot, rowTo, shoulderPivot, type Adjust } from './contacts3d';
import { ANKLE_Y, L, pelvisPos, rad, SH_IN_CHEST, THUMB_BACK, tilt, trunk, unit } from './dims3d';
import { extRotation, raiseArm, sideToP3, SIT_BASE, SIT_STAND, type Cfg } from './library3d';
import type { Arm3, Leg3, P3, V3 } from './rig';

type YZ = [number, number];
type S = 'R' | 'L';
export const sg = (s: S) => (s === 'R' ? -1 : 1);
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};
/** Teilabschnitt a…b der Bewegung als 0…1 mit weichem Anfang und Ende */
export const part = (k: number, a: number, b: number) => smooth((k - a) / (b - a));
/** x spiegeln: rechte Seite negativ */
export const at = (s: S, a: V3): V3 => [sg(s) * a[0], a[1], a[2]];
const both = <T>(f: (s: S) => T) => ({ R: f('R'), L: f('L') });

/** Grundgerüst: Hüfte [y, z], Neigung, Beugung; Arme hängen, Beine stehen – wird überschrieben */
export function body(o: { hip: YZ; pitch: number; spine?: number; arm: (s: S) => Arm3; leg: (s: S) => Leg3; fist?: number; more?: Partial<P3> }): P3 {
  return {
    pelvis: pelvisPos(o.hip, o.pitch),
    pitch: o.pitch,
    spine: o.spine ?? 0,
    shrug: 0,
    fist: o.fist ?? 80,
    wristDev: true,
    ...both((s) => ({ arm: o.arm(s), leg: o.leg(s) })),
    ...o.more,
  };
}
/** Fuß flach am Boden */
export const flat = (s: S, x: number, z: number, toeOut = 8, pole: V3 = [0.1, 0, 1]): Leg3 => ({ ankle: [sg(s) * x, ANKLE_Y + 0.003, z], pole: at(s, pole), foot: 0, yaw: toeOut });
/** auf dem Zehenballen */
export const onToes = (s: S, x: number, z: number, foot: number, pole: V3 = [0.05, 0, 1]): Leg3 => {
  const b = tilt([-ANKLE_Y, 0.13], foot);
  return { ankle: [sg(s) * x, 0.004 - b[0], z - b[1]], pole: at(s, pole), foot, yaw: 0, toe: Math.min(65, foot) };
};
/** Stelle im Rumpfsystem (ab Schultergelenk: [oben, vorne]) in Weltkoordinaten [y, z] */
const fromTrunk = (p: Pick<P3, 'pelvis' | 'pitch' | 'spine' | 'curl'>, v: YZ): YZ => {
  const t = tilt(v, p.pitch + p.spine);
  const { shoulder } = trunk(p);
  return [shoulder[0] + t[0], shoulder[1] + t[1]];
};

/** Bauchlage auf der Schrägbank, Zehen am Boden */
const PRONE_HIP: YZ = [0.74, -0.2];
export function prone(pitch: number, arm: (s: S, p: P3) => Arm3, hip: YZ = PRONE_HIP): P3 {
  const p = body({
    hip,
    pitch,
    arm: (s) => ({ hand: at(s, [0.2, 0.4, 0.2]), space: 'world', pole: [0, 0, -1], grip: null }),
    leg: (s) => onToes(s, 0.14, hip[1] - 0.47, 38, [0.1, -0.4, 1]),
  });
  return { ...p, R: { ...p.R, arm: arm('R', p) }, L: { ...p.L, arm: arm('L', p) } };
}

/** aufrecht stehen; Hände an der Hüfte bzw. Arme frei */
export const HIP_Y = 0.945;
export const HAND_ON_HIP = (s: S): Arm3 => ({ hand: [sg(s) * 0.152, 0.072, 0.075], space: 'pelvis', pole: at(s, [1, 0, -0.8]), grip: at(s, [-0.4, 1, 0.3]) });
/** Arme vor der Brust verschränkt (wie beim Rückenstrecker) */
export const CROSSED = (s: S): Arm3 => ({ hand: s === 'R' ? [0.1, 0.3, 0.215] : [-0.12, 0.23, 0.27], space: 'chest', pole: at(s, [0.5, -1, 0.3]), poleInSpace: true, grip: null });
/** Hantel hängt senkrecht unter der Schulter */
export const hang = (s: S, p: Pick<P3, 'pelvis' | 'pitch' | 'spine' | 'curl'>, x = 0.23, dz = 0): Arm3 => {
  const { shoulder } = trunk(p);
  const r = L.arm * 0.99;
  return { hand: [sg(s) * x, shoulder[0] - Math.sqrt(r * r - (x - L.shoulderX) ** 2 - dz * dz), shoulder[1] + dz], space: 'world', pole: at(s, [0.2, 0, -1]), grip: [0, 0, 1] };
};
/** Stange im Nacken (wie Kniebeuge) */
export const BAR_BACK = (s: S): Arm3 => ({ hand: [sg(s) * 0.38, 0.325, -0.068], space: 'chest', pole: at(s, [0.8, -1, -0.7]), grip: at(s, [-1, 0, 0]) });
/** Punkt ab `o` in Richtung Winkel a (0 = unten, 90 = vorne, 180 = oben), Länge r → [y, z] */
export const go = (o: YZ, a: number, r: number): YZ => [o[0] - Math.cos(rad(a)) * r, o[1] + Math.sin(rad(a)) * r];
/** Bein aus Winkeln: Oberschenkel `th`, Unterschenkel `sh` (0 = unten, 90 = vorne, 180 = oben), Fuß `plantar` gestreckt */
export function legAt(s: S, hip: YZ, th: number, sh: number, x = 0.1, plantar = 25): Leg3 {
  const an = go(go(hip, th, L.thigh), sh, L.shin);
  const m = rad((th + sh) / 2);
  return { ankle: [sg(s) * x, an[0], an[1]], pole: [0, Math.sin(m), Math.cos(m)], foot: plantar - sh, yaw: 0 };
}
/** Arm in Weltwinkeln ab Schulter, fast gestreckt */
export const armAt = (s: S, p: Pick<P3, 'pelvis' | 'pitch' | 'spine' | 'curl'>, a: number, x = 0.2, r = 0.994): Arm3 => {
  const h = go(trunk(p).shoulder, a, L.arm * r);
  const e = rad(a - 90);
  return { hand: [sg(s) * x, h[0], h[1]], space: 'world', pole: [sg(s), -Math.cos(e) * 0.25, Math.sin(e) * 0.25], grip: null };
};
export const withArms = (p: P3, f: (s: S, p: P3) => Arm3): P3 => ({ ...p, R: { ...p.R, arm: f('R', p) }, L: { ...p.L, arm: f('L', p) } });
/** Rückenlage auf der Matte */
export const LYING: YZ = [0.105, 0.14];
export const noArm = (): Arm3 => ({ hand: [0, 0, 0], pole: [0, 0, -1], grip: null });
/** Füße flach auf der Matte, Knie gebeugt */
export const crookLeg = (s: S): Leg3 => ({ ankle: [sg(s) * 0.12, ANKLE_Y + 0.02, 0.6], pole: [0, 1, 0.2], foot: 0, yaw: 4 });
/** Hände seitlich am Kopf (Crunch) */
export const AT_HEAD = (s: S): Arm3 => ({
  hand: [sg(s) * (L.shoulderX + 0.11 - L.shoulderX), 0.4, 0.05],
  space: 'chest',
  pole: at(s, [1, 0.2, 0.2]),
  poleInSpace: true,
  grip: null,
});

/** Zwei Posen mischen: Zahlen linear, alles andere vom näheren Ende */
function blend<T>(a: T, b: T, k: number): T {
  if (typeof a === 'number' && typeof b === 'number') return mix(a, b, k) as T;
  if (Array.isArray(a) && Array.isArray(b)) return a.map((x, i) => blend(x, b[i], k)) as T;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const out: Record<string, unknown> = {};
    const [A, B] = [a as Record<string, unknown>, b as Record<string, unknown>];
    for (const key of new Set([...Object.keys(A), ...Object.keys(B)])) {
      if (key in A && key in B && A[key] !== undefined && B[key] !== undefined) out[key] = blend(A[key], B[key], k);
      else if (['toe', 'wristExt', 'chin', 'yaw', 'roll', 'twist', 'side'].includes(key)) out[key] = blend((A[key] as number) ?? 0, (B[key] as number) ?? 0, k);
      else out[key] = k < 0.5 ? A[key] : B[key];
    }
    return out as T;
  }
  return k < 0.5 ? a : b;
}
/** Arm relativ zur (ruhenden) Schulter – so lassen sich feste Hände und freie Arme mischen */
const toShoulder = (p: P3, a: Arm3): Arm3 => {
  if (a.space !== 'world') return a;
  const { shoulder } = trunk(p);
  const f = (v: V3): V3 => [v[0], v[1] - shoulder[0], v[2] - shoulder[1]];
  return { ...a, space: undefined, hand: f(a.hand), elbow: a.elbow && f(a.elbow) };
};
/** Arm in Weltkoordinaten – für Abläufe, in denen die Hände den Boden berühren */
export const toWorld = (p: P3): P3 => {
  const { shoulder } = trunk(p);
  const f = (a: Arm3): Arm3 => (a.space === 'world' ? a : { ...a, space: 'world', hand: [a.hand[0], a.hand[1] + shoulder[0], a.hand[2] + shoulder[1]] });
  return { ...p, R: { ...p.R, arm: f(p.R.arm) }, L: { ...p.L, arm: f(p.L.arm) } };
};
function blendPose(a: P3, b: P3, k: number): P3 {
  const m = blend(a, b, k);
  const arm = (s: S) => {
    const [x, y] = [a[s].arm, b[s].arm];
    return (x.space === 'world') === (y.space === 'world') ? blend(x, y, k) : blend(toShoulder(a, x), toShoulder(b, y), k);
  };
  return { ...m, R: { ...m.R, arm: arm('R') }, L: { ...m.L, arm: arm('L') } };
}
/** Ablauf aus mehreren Stellungen mit Zeitpunkten 0…1 */
export function phases(k: number, ks: [number, P3][]): P3 {
  let i = 0;
  while (i < ks.length - 2 && k > ks[i + 1][0]) i++;
  const t = Math.min(1, Math.max(0, (k - ks[i][0]) / (ks[i + 1][0] - ks[i][0])));
  return { ...blendPose(ks[i][1], ks[i + 1][1], mix(t, smooth(t), 0.75)), wristDev: false };
}
/**
 * Wie `phases`, aber in einem Zug: läuft mit Schwung durch die Stellungen, statt an jeder abzubremsen (Sprünge, Burpee).
 * Je Zahl eine monotone Kurve, also kein Überschwingen (Füße bleiben am Boden). Arme aller Stellungen im selben System angeben.
 */
export function flow(k: number, ks: [number, P3][]): P3 {
  const T = ks.map((x) => x[0]);
  const near = T.reduce((n, t, i) => (Math.abs(t - k) < Math.abs(T[n] - k) ? i : n), 0);
  const run = (vs: unknown[], key = ''): unknown => {
    if (['toe', 'wristExt'].includes(key)) vs = vs.map((x) => x ?? 0);
    if (vs.every((x) => typeof x === 'number')) return curve(k, T, vs as number[]);
    const v = vs[near];
    if (!v || typeof v !== 'object' || vs.some((x) => !x || typeof x !== 'object')) return v;
    if (Array.isArray(v)) return v.map((_, c) => run(vs.map((x) => (x as unknown[])[c])));
    const keys = new Set(vs.flatMap((x) => Object.keys(x as object)));
    return Object.fromEntries(
      [...keys].map((c) => [
        c,
        run(
          vs.map((x) => (x as Record<string, unknown>)[c]),
          c,
        ),
      ]),
    );
  };
  return { ...(run(ks.map((x) => x[1])) as P3), wristDev: false };
}
/** monotone Kurve (PCHIP) durch die Werte y zu den Zeiten T, Anfang und Ende in Ruhe */
function curve(k: number, T: number[], y: number[]): number {
  let i = 0;
  while (i < T.length - 2 && k > T[i + 1]) i++;
  const h = T[i + 1] - T[i];
  const t = Math.min(1, Math.max(0, (k - T[i]) / h));
  const slope = (j: number) => {
    if (j === 0 || j === y.length - 1) return 0;
    const [ha, hb] = [T[j] - T[j - 1], T[j + 1] - T[j]];
    const [a, b] = [(y[j] - y[j - 1]) / ha, (y[j + 1] - y[j]) / hb];
    return a * b <= 0 ? 0 : (3 * (ha + hb)) / ((2 * hb + ha) / a + (hb + 2 * ha) / b);
  };
  const [t2, t3] = [t * t, t * t * t];
  return (2 * t3 - 3 * t2 + 1) * y[i] + (t3 - 2 * t2 + t) * h * slope(i) + (3 * t2 - 2 * t3) * y[i + 1] + (t3 - t2) * h * slope(i + 1);
}
/** Beinwinkel [Oberschenkel, Unterschenkel] einer Pose (0 = unten, 90 = vorne), Knie nach vorn */
function legAngles(p: P3, s: S): [number, number] {
  const { hip } = trunk(p);
  const [dy, dz] = [p[s].leg.ankle[1] - hip[0], p[s].leg.ankle[2] - hip[1]];
  const d = Math.min(Math.hypot(dy, dz), (L.thigh + L.shin) * 0.9999);
  const th = (Math.atan2(dz, -dy) + Math.acos((L.thigh ** 2 + d * d - L.shin ** 2) / (2 * L.thigh * d))) * (180 / Math.PI);
  const kn = go(hip, th, L.thigh);
  return [th, Math.atan2(p[s].leg.ankle[2] - kn[1], kn[0] - p[s].leg.ankle[1]) * (180 / Math.PI)];
}
/** Beine in der Luft: Knie und Hüfte strecken sich gleichmäßig über ihre Winkel (über die Fußlage schnappt das Knie beim Durchstrecken).
 *  from, to: nur zwischen diesen Phasen, davor und danach führt der Fuß (Abdruck und Landung) */
function swingLegs(p: P3, k: number, ks: [number, P3][], from = -1, to = 2): P3 {
  if (k <= ks[0][0] || k >= ks[ks.length - 1][0]) return p;
  const T = ks.map((x) => x[0]);
  const { hip } = trunk(p);
  const leg = (s: S): Leg3 => {
    const a = ks.map((x) => legAngles(x[1], s));
    const [th, sh] = [0, 1].map((c) =>
      curve(
        k,
        T,
        a.map((x) => x[c]),
      ),
    );
    const an = go(go(hip, th, L.thigh), sh, L.shin);
    const w = smooth(Math.min(1, Math.max(0, Math.min(k - from, to - k) / 0.03)));
    const [x, y, z] = p[s].leg.ankle;
    return { ...p[s].leg, ankle: [x, mix(y, an[0], w), mix(z, an[1], w)] };
  };
  return { ...p, R: { ...p.R, leg: leg('R') }, L: { ...p.L, leg: leg('L') } };
}
/** freier Arm relativ zur Schulter, Ellenbogen über die Beugerichtung */
export const freeArm = (s: S, hand: V3, pole: V3, grip: V3 = [0, 0, 1]): Arm3 => ({ hand: [sg(s) * (L.shoulderX + hand[0]), hand[1], hand[2]], pole: at(s, pole), grip });
/** Hände am Boden (Liegestütz) */
export const palm = (s: S, x: number, z: number, pole: V3 = [0.75, 0.4, -0.8]): Arm3 => ({
  hand: [sg(s) * x, 0.03, z],
  space: 'world',
  pole: at(s, pole),
  grip: at(s, [-1, 0, 0]),
  wristExt: 105,
});
/** Liegestützhaltung, Ballen bei z = ball, Schulterhöhe y */
export const plankPose = (ball: number, y: number): P3 =>
  bodyLine({ ball, shoulder: [y, y], x: 0.1 })(body({ hip: [0.4, 0], pitch: 80, fist: 10, arm: noArm, leg: (s) => flat(s, 0.1, 0) }), 0);
/** Standhaltung aus Beinwinkeln (2D: Rumpf, Oberschenkel, Unterschenkel), Füße flach bei z */
export const stance = (torso: number, thigh: number, shin: number, footX = 0.14, toeOut = 10): P3 =>
  sideToP3({ ...SIT_STAND, torso, thigh, shin }, { grip: null, footX, toeOut, share: 0.85 });
/** ganze Pose verschieben (y, z) – Schulter-/Brustarme wandern von selbst mit, Weltarme auch */
export function shift(p: P3, dy: number, dz: number): P3 {
  const m = (a: V3): V3 => [a[0], a[1] + dy, a[2] + dz];
  const side = (s: S) => ({ arm: p[s].arm.space === 'world' ? { ...p[s].arm, hand: m(p[s].arm.hand) } : p[s].arm, leg: { ...p[s].leg, ankle: m(p[s].leg.ankle) } });
  return { ...p, pelvis: m(p.pelvis), R: side('R'), L: side('L') };
}
/** beide Hände fest an der Stange: Griffbreite bleibt, der Ellenbogen folgt der Richtung `elbow` (nach außen, oben, vorne) */
const CLEAN_GRIP = 0.118;
const barArm = (s: S, y: number, z: number, elbow: V3, wristExt = 0): Arm3 => ({
  hand: [sg(s) * (L.shoulderX + CLEAN_GRIP), y, z],
  pole: at(s, elbow),
  grip: at(s, [-1, 0, 0]),
  wristExt,
});
/** Stange liegt vorne auf den Schultern, Handgelenke nach hinten geklappt, Ellenbogen darunter */
const RACK = (s: S) => barArm(s, 0.06, 0.15, [0.5, -1, 0.5], 70);
/** Umsetzen: Ellenbogen drehen außen um die Stange herum nach unten, die Stange läuft dabei etwas weiter vorne */
const TURN = (s: S) => barArm(s, -0.04, 0.25, [1, -0.3, 0.4], 40);

/** Sitzen auf der Flachbank, Unterarme auf den Oberschenkeln, nur die Handgelenke bewegen sich */
function wristCurl(k: number, palmUp: boolean): P3 {
  const base = sideToP3({ ...SIT_BASE, torso: 146 }, { grip: null, footX: 0.15, kneeOut: 0.05, share: 0.75 });
  const f = mix(palmUp ? -48 : -50, palmUp ? 52 : 44, k); // + = Hand geht nach oben
  const d: YZ = unit2([-0.13, 1]);
  const arm = (s: S): Arm3 => {
    const kn = kneeOf(base, s);
    const wrist: YZ = [kn[1] + (palmUp ? 0.105 : 0.12), kn[2] + (palmUp ? 0.05 : 0.09)];
    const fore = L.foreGrip - 0.104;
    const c = Math.cos(rad(f));
    const n = Math.sin(rad(f));
    const u: YZ = [d[1], -d[0]]; // senkrecht zum Unterarm nach oben
    const up = palmUp ? 1 : -1;
    const g = (i: 0 | 1) => wrist[i] + 0.1 * (d[i] * c + u[i] * n) + up * 0.028 * (u[i] * c - d[i] * n);
    return {
      hand: [sg(s) * 0.17, g(0), g(1)],
      elbow: [sg(s) * 0.215, wrist[0] - d[0] * fore, wrist[1] - d[1] * fore],
      space: 'world',
      pole: at(s, [0.3, 0, -1]),
      grip: at(s, [palmUp ? 1 : -1, 0, 0]),
      wristExt: palmUp ? -f : f,
    };
  };
  return { ...base, wristDev: false, R: { ...base.R, arm: arm('R') }, L: { ...base.L, arm: arm('L') } };
}
const unit2 = (a: YZ): YZ => {
  const l = Math.hypot(a[0], a[1]);
  return [a[0] / l, a[1] / l];
};
/** Kniend/hängend an den Knien: Oberschenkel und Rumpf als gerade Linie, `a` = Neigung nach vorne (0 aufrecht, 90 waagerecht) */
export function fromKnee(knee: YZ, a: number, ankle: YZ, foot: number, arm: (s: S) => Arm3): P3 {
  const hip: YZ = [knee[0] + Math.cos(rad(a)) * L.thigh, knee[1] + Math.sin(rad(a)) * L.thigh];
  return body({ hip, pitch: a, arm, fist: 30, leg: (s) => ({ ankle: [sg(s) * 0.1, ankle[0], ankle[1]], pole: [0, -1, 0.6], foot }) });
}

export const MOVES3D: Record<string, (k: number) => P3> = {
  'chest-supported-row': (k) =>
    rowTo({ x: [0.2, 0.21], end: [-0.33, 0.03], pole: [0.25, 0.6, -1] })(
      prone(52, (s) => ({ hand: at(s, [0.2, 0, 0]), space: 'world', pole: [0, 0, -1], grip: [0, 0, 1] })),
      k,
    ),
  'chest-supported-t-bar-row': (k) =>
    rowTo({ x: [0.24, 0.24], end: [-0.25, 0.1], pole: [0.5, 0.6, -1] })(
      prone(48, (s) => ({ hand: at(s, [0.24, 0, 0]), space: 'world', pole: [0, 0, -1], grip: at(s, [-1, 0, 0]) })),
      k,
    ),
  'inverted-row': (k) => {
    const a = mix(13, 28.5, k);
    const leg = (L.thigh + L.shin) * 0.998;
    const ankle: YZ = [0.075, 0.55];
    const hip: YZ = [ankle[0] + Math.sin(rad(a)) * leg, ankle[1] - Math.cos(rad(a)) * leg];
    return body({
      hip,
      pitch: -(90 - a),
      arm: (s) => ({ hand: at(s, [0.37, 0.89, -0.48]), space: 'world', pole: at(s, [0.9, -0.8, 0.5]), grip: at(s, [-1, 0, 0]) }),
      leg: (s) => ({ ankle: [sg(s) * 0.1, ankle[0], ankle[1]], pole: [0, 1, 0.2], foot: -(78 - a), yaw: 5 }),
    });
  },
  'db-seated-lateral-raise': (k) => {
    const base = sideToP3(SIT_BASE, { grip: null, footX: 0.16 });
    const g: V3 = [0, 0.3, 1];
    const arm = (s: S) => raiseArm(sg(s), 16 + 72 * k, { phi: 25, mode: 'straight', grip: s === 'R' ? g : [0, 0.3, 1] });
    return { ...base, shrug: 0, fist: 80, R: { ...base.R, arm: arm('R') }, L: { ...base.L, arm: arm('L') } };
  },
  'db-incline-lateral-raise': (k) => {
    const th = rad(mix(4, 82, k));
    const r = L.arm * 0.985;
    return {
      ...body({
        hip: [0.62, 0],
        pitch: 0,
        arm: () => ({ hand: [0, 0, 0], pole: [0, 0, -1], grip: null }),
        leg: (s) => (s === 'R' ? flat('R', 0.62, 0.12, 0, [0.4, 0.3, 1]) : flat('R', 0.42, -0.02, 0, [0.4, 0.3, 1])),
      }),
      roll: -42,
      R: {
        arm: {
          hand: [-(L.shoulderX + Math.sin(th) * r), SH_IN_CHEST[0] - Math.cos(th) * r, SH_IN_CHEST[1] + 0.1],
          space: 'chest',
          pole: [0.1, 0, -1],
          poleInSpace: true,
          grip: [0, 0.1, 1],
        },
        leg: flat('R', 0.62, 0.12, 0, [0.4, 0.3, 1]),
      },
      L: {
        arm: { hand: [0.04, SH_IN_CHEST[0] - 0.12, 0.27], space: 'chest', pole: [0.35, -0.5, 1], poleInSpace: true, grip: null },
        leg: flat('R', 0.42, -0.02, 0, [0.4, 0.3, 1]),
      },
    };
  },
  'y-raise': (k) =>
    prone(46, (s) => {
      // Rumpfsystem: hängend → Verlängerung des Rumpfs, etwas nach außen
      const f = rad(mix(48, 172, k));
      const r = L.arm * 0.97;
      const out = mix(0.0, 0.3, k);
      const c = Math.cos(Math.asin(out / r));
      return {
        hand: [sg(s) * (L.shoulderX + out), SH_IN_CHEST[0] - Math.cos(f) * r * c, SH_IN_CHEST[1] + Math.sin(f) * r * c],
        space: 'chest',
        pole: at(s, [1, 0.1, -0.5]),
        poleInSpace: true,
        // Daumen bleiben vorne/oben: hängend nach vorne, im Y nach oben
        grip: [0, Math.sin(f) * Math.cos(rad(46)) - Math.cos(f) * Math.sin(rad(46)), Math.sin(f) * Math.sin(rad(46)) + Math.cos(f) * Math.cos(rad(46))],
      };
    }),
  'push-press': (k) => {
    const dip = part(k, 0, 0.22) * (1 - part(k, 0.22, 0.45));
    const up = part(k, 0.3, 1);
    const pose: Pose = { ...SIT_STAND, torso: 180, thigh: 180 + 32 * dip, shin: 180 - 24 * dip };
    return sideToP3(pose, { ...OHP, fixedHandX: 0.253 }, undefined, false, up);
  },
  'internal-rotation': (k) => extRotation(0.92 - 0.9 * k),
  'rear-delt-fly-db': (k) => {
    const p = sideToP3({ ...SIT_STAND, torso: 104, thigh: 204, shin: 176 }, { grip: null, share: 0.92, footX: 0.14 });
    const f = rad(mix(6, 84, k));
    const r = L.arm * 0.96;
    const arm = (s: S): Arm3 => ({
      hand: [sg(s) * (L.shoulderX + Math.sin(f) * r), SH_IN_CHEST[0] - 0.02, SH_IN_CHEST[1] + Math.cos(f) * r],
      space: 'chest',
      pole: unit(sg(s) * Math.cos(f), -0.25, -Math.sin(f)),
      poleInSpace: true,
      grip: [0, 0, 1],
    });
    return { ...p, R: { ...p.R, arm: arm('R') }, L: { ...p.L, arm: arm('L') } };
  },

  // ---------------- Arme ----------------
  'cross-body-hammer-curl': (k) =>
    sideToP3(
      SIT_STAND,
      {
        grip: null,
        footX: 0.12,
        ...only(),
        gripPath: [
          [0, 0, 1],
          [0, 1, 0.1],
          [-0.1, 0.6, -0.8],
        ],
        arms: {
          start: { elbow: [0.02, -0.256, 0.015], hand: [0.03, -0.625, 0.07] },
          mid: { elbow: [0.018, -0.255, 0.025], hand: [-0.07, -0.28, 0.395] },
          end: { elbow: [0.015, -0.254, 0.035], hand: [-0.2, 0.0, 0.22] },
        },
      },
      undefined,
      false,
      k,
    ),
  'high-cable-curl': (k) =>
    sideToP3(
      SIT_STAND,
      {
        grip: [0, 0, -1],
        footX: 0.14,
        arms: {
          start: { elbow: [0.255, -0.02, 0.03], hand: [0.62, 0.02, 0.1] },
          mid: { elbow: [0.255, -0.015, 0.03], hand: [0.36, 0.335, 0.1] },
          end: { elbow: [0.255, -0.01, 0.03], hand: [0.0, 0.245, 0.1] },
        },
      },
      undefined,
      false,
      k,
    ),
  'db-zottman-curl': (k) => {
    // hoch mit Handflächen nach oben, oben drehen, runter mit Handflächen nach unten, unten zurückdrehen
    const up = part(k, 0, 0.32) * (1 - part(k, 0.52, 0.82));
    const turn = part(k, 0.3, 0.53) * (1 - part(k, 0.78, 1));
    const fore = 14 + 138 * up;
    const a = Math.PI * turn;
    const n: V3 = [0, Math.sin(rad(fore)), Math.cos(rad(fore))];
    return sideToP3({ ...SIT_STAND, upperArm: 4 + 5 * up, forearm: fore }, { handX: 0.23, elbowOut: 0, footX: 0.13, grip: [-Math.cos(a), n[1] * Math.sin(a), n[2] * Math.sin(a)] });
  },
  'drag-curl': (k) =>
    sideToP3(
      SIT_STAND,
      {
        grip: 'under',
        footX: 0.13,
        arms: {
          start: { elbow: [0.03, -0.255, -0.01], hand: [0.03, -0.613, 0.115] },
          mid: { elbow: [0.045, -0.235, -0.1], hand: [0.03, -0.34, 0.175] },
          end: { elbow: [0.05, -0.19, -0.165], hand: [0.03, -0.09, 0.185] },
        },
      },
      undefined,
      false,
      k,
    ),
  'bayesian-curl': (k) =>
    sideToP3(
      { ...SIT_STAND, torso: 178 },
      {
        grip: 'under',
        footX: 0.13,
        ...only(),
        arms: {
          start: { elbow: [0.03, -0.235, -0.105], hand: [0.05, -0.6, -0.19] },
          mid: { elbow: [0.03, -0.238, -0.095], hand: [0.06, -0.25, 0.28] },
          end: { elbow: [0.03, -0.242, -0.08], hand: [0.065, 0.035, 0.17] },
        },
      },
      undefined,
      false,
      k,
    ),
  'spider-curl': (k) =>
    prone(50, (s, p) => {
      const { shoulder } = trunk(p);
      const e: YZ = [shoulder[0] - 0.257, shoulder[1] + 0.02];
      const h = go(e, mix(12, 138, k), L.foreGrip);
      return { hand: [sg(s) * 0.21, h[0], h[1]], elbow: [sg(s) * 0.215, e[0], e[1]], space: 'world', pole: [0, 0, -1], grip: at(s, [1, 0, 0]) };
    }),
  'bench-dips': (k) => {
    const y = mix(1.14, 0.845, k);
    const pitch = mix(-3, 6, k);
    const hz = -0.33;
    // Schulter bleibt fast über den Händen, Hüfte dicht vor der Bank
    const sh0 = trunk({ pelvis: pelvisPos([0, 0], pitch), pitch, spine: 0 }).shoulder;
    const hip: YZ = [y - sh0[0], mix(-0.21, -0.17, k)];
    return body({
      hip,
      pitch,
      fist: 45,
      arm: (s) => ({ hand: [sg(s) * 0.23, 0.485, hz], space: 'world', pole: at(s, [0.15, 0.1, -1]), grip: at(s, [-1, 0, 0]) }),
      leg: (s) => ({ ankle: [sg(s) * 0.1, 0.082, 0.5], pole: [0, 1, 0.3], foot: -28, yaw: 4 }),
    });
  },
  'wrist-curl': (k) => wristCurl(k, true),
  'reverse-wrist-curl': (k) => wristCurl(k, false),

  // ---------------- Beine ----------------
  'zercher-squat': (k) => {
    const p = sideToP3({ ...SIT_STAND, torso: mix(180, 154, k), thigh: mix(180, 268, k), shin: mix(180, 144, k) }, { grip: null, footX: 0.23, toeOut: 24, share: 0.85 });
    const arm = (s: S): Arm3 => ({
      hand: [sg(s) * 0.13, SH_IN_CHEST[0] + 0.0, SH_IN_CHEST[1] + 0.3],
      elbow: [sg(s) * 0.2, SH_IN_CHEST[0] - 0.225, SH_IN_CHEST[1] + 0.12],
      space: 'chest',
      pole: [0, -1, 0],
      poleInSpace: true,
      grip: [0, 1, 0],
    });
    return { ...p, fist: 80, R: { ...p.R, arm: arm('R') }, L: { ...p.L, arm: arm('L') } };
  },
  'smith-lunge': (k) => {
    const step = part(k, 0, 0.62);
    const low = part(k, 0.12, 1);
    const hip: YZ = [mix(HIP_Y - 0.035, 0.56, low), mix(-0.02, -0.05, low)];
    const zF = 0.2;
    const foot = mix(0, 62, part(k, 0.05, 0.6));
    const b = tilt([-ANKLE_Y, 0.13], foot);
    const ball: YZ = [0.004 + Math.sin(Math.PI * step) * 0.07, mix(zF + 0.13, -0.42, step)];
    return body({
      hip,
      pitch: mix(3, 6, low),
      arm: BAR_BACK,
      leg: (s) => (s === 'R' ? flat('R', 0.12, zF, 5) : { ankle: [0.12, ball[0] - b[0], ball[1] - b[1]], pole: [0.05, -0.3, 1], foot, yaw: 0, toe: Math.min(60, foot) }),
    });
  },
  'lateral-lunge': (k) => {
    const step = part(k, 0, 0.6);
    const low = part(k, 0.15, 1);
    const p = body({
      hip: [mix(HIP_Y, 0.56, low), mix(0, -0.27, low)],
      pitch: mix(0, 35, low),
      arm: (s) => ({ hand: [sg(s) * 0.06, 0.33, 0.27], space: 'chest', pole: at(s, [0.3, -1, 0.3]), grip: THUMB_BACK }),
      leg: (s) =>
        s === 'R'
          ? { ankle: [-mix(0.12, 0.72, step), ANKLE_Y + 0.003 + Math.sin(Math.PI * step) * 0.08, 0], pole: [-0.25, 0, 1], foot: 0, yaw: mix(6, 14, step) }
          : flat('L', 0.12, 0, 6, [0.05, 0, 1]),
      more: { wristDev: false },
    });
    return { ...p, pelvis: [-mix(0, 0.44, low), p.pelvis[1], p.pelvis[2]] };
  },
  'glute-ham-raise': (k) => fromKnee([0.86, 0], mix(91, 12, k), [0.86, -L.shin], 82, CROSSED),
  'nordic-curl': (k) =>
    fromKnee([0.075, 0.02], mix(3, 58, k), [0.07, 0.02 - L.shin], 170, (s) => ({
      hand: [sg(s) * 0.2, 0.16, 0.33],
      space: 'chest',
      pole: at(s, [0.4, -1, 0]),
      poleInSpace: true,
      grip: null,
    })),
  'cable-adduction': (k) => {
    const p = body({
      hip: [HIP_Y - 0.004, 0],
      pitch: 0,
      fist: 10,
      arm: HAND_ON_HIP,
      leg: (s) =>
        s === 'L'
          ? flat('L', 0.06, 0, 6)
          : { ankle: [mix(-0.5, 0.1, k), mix(0.2, 0.125, k) + Math.sin(Math.PI * k) * -0.03, mix(0.06, 0.2, part(k, 0.2, 1))], pole: [-0.05, 0, 1], foot: 6, yaw: 0 },
    });
    return { ...p, pelvis: [0.035, p.pelvis[1], p.pelvis[2]] };
  },
  'cable-abduction': (k) => {
    const p = body({
      hip: [HIP_Y - 0.004, 0],
      pitch: 0,
      fist: 10,
      arm: HAND_ON_HIP,
      leg: (s) => (s === 'L' ? flat('L', 0.06, 0, 6) : { ankle: [mix(-0.03, -0.62, k), mix(0.105, 0.26, k * k), mix(0.13, 0.03, k)], pole: [-0.05, 0, 1], foot: 4, yaw: 0 }),
    });
    return { ...p, pelvis: [0.035, p.pelvis[1], p.pelvis[2]] };
  },
  'cable-kickback': (k) => {
    const pitch = 24;
    const hip: YZ = [HIP_Y - 0.012, -0.06];
    const a = mix(18, -34, k);
    const an = go(hip, a, (L.thigh + L.shin) * 0.952);
    return body({
      hip,
      pitch,
      arm: (s) => ({ hand: [sg(s) * 0.12, 1.2, 0.745], space: 'world', pole: at(s, [0.5, -1, 0]), grip: at(s, [-1, 0, 0]) }),
      leg: (s) => (s === 'L' ? flat('L', 0.1, 0.02, 5) : { ankle: [-0.11, Math.max(0.1, an[0]), an[1]], pole: [0, 0, 1], foot: mix(-6, 46, part(k, 0.35, 1)), yaw: 0 }),
    });
  },
  'single-leg-calf-raise': (k) => {
    const foot = mix(-20, 42, k);
    const b = tilt([-ANKLE_Y, 0.13], foot);
    const ankle: YZ = [0.137 - b[0], 0.13 - b[1]];
    const hip: YZ = [ankle[0] + (L.thigh + L.shin) * 0.996, ankle[1] + 0.015];
    return body({
      hip,
      pitch: 2,
      fist: 10,
      arm: HAND_ON_HIP,
      leg: (s) =>
        s === 'R'
          ? { ankle: [-0.09, ankle[0], ankle[1]], pole: [-0.05, 0, 1], foot, yaw: 3, toe: Math.max(0, foot) }
          : { ankle: [0.1, hip[0] - 0.63, hip[1] - 0.3], pole: [0.05, 0, 1], foot: 62, yaw: 0 },
    });
  },
  'step-up': (k) => {
    const up = part(k, 0.08, 0.95);
    const top = 0.4;
    const hip: YZ = [mix(HIP_Y - 0.01, HIP_Y + top - 0.004, up), mix(-0.1, 0.34, part(k, 0, 0.8))];
    const lift = part(k, 0.12, 0.9);
    // linker Fuß: Ballen erst senkrecht hoch, dann über die Kante nach vorne
    const lz = mix(-0.14, 0.33, part(k, 0.4, 0.95));
    const lf = 44 * Math.sin(Math.PI * part(k, 0.02, 0.85));
    const lb = tilt([-ANKLE_Y, 0.13], lf);
    const ly = 0.003 + top * lift + Math.sin(Math.PI * part(k, 0.3, 1)) * 0.1 - lb[0];
    const p = body({
      hip,
      pitch: mix(16, 1, part(k, 0.2, 1)),
      arm: (s) => ({ hand: [0, 0, 0], pole: at(s, [0.2, 0, -1]), grip: null }),
      leg: (s) =>
        s === 'R'
          ? { ...flat('R', 0.12, 0.33, 4), ankle: [-0.12, ANKLE_Y + 0.003 + top, 0.33] }
          : { ankle: [0.12, ly, lz + 0.13 - lb[1]], pole: [0.05, 0, 1], foot: lf, yaw: 4, toe: lf * 0.8 },
    });
    return { ...p, R: { ...p.R, arm: hang('R', p, 0.26) }, L: { ...p.L, arm: hang('L', p, 0.26) } };
  },
  'reverse-hyper': (k) => {
    const hip: YZ = [1.05, 0];
    const a = mix(6, -80, k);
    return body({
      hip,
      pitch: 90,
      arm: (s) => ({ hand: [sg(s) * 0.32, 0.7, 0.6], space: 'world', pole: at(s, [1, 0.1, -0.4]), grip: at(s, [-1, 0, 0]) }),
      leg: (s) => legAt(s, hip, a + 3, a - 5, 0.1, 25),
      more: { chin: -20 },
    });
  },
  'standing-leg-curl': (k) => {
    const hip: YZ = [HIP_Y + 0.046, 0];
    const kn = go(hip, 3, L.thigh);
    const an = go(kn, mix(-6, -108, k), L.shin);
    return body({
      hip,
      pitch: 14,
      arm: (s) => ({ hand: [sg(s) * 0.2, 1.11, 0.42], space: 'world', pole: at(s, [0.5, -1, -0.3]), grip: at(s, [-1, 0, 0]) }),
      leg: (s) =>
        s === 'L'
          ? { ...flat('L', 0.11, 0, 4), ankle: [0.11, ANKLE_Y + 0.053, 0] }
          : { ankle: [-0.11, Math.max(0.1, an[0]), an[1]], pole: [0, 0.4, 1], foot: mix(0, 104, Math.pow(k, 1.4)), yaw: 0 },
    });
  },
  'leg-press-calf-raise': (k) => {
    const p = sideToP3(
      { root: [82, 150], rootAt: 'pelvis', torso: 236, upperArm: 0, forearm: 0, thigh: 0, shin: 0, hand: [44, 30], elbow: 'down', foot: [53.5, -56], knee: 'up' },
      {
        handX: 0.27,
        elbowOut: 0.2,
        grip: 'neutral',
        footX: 0.12,
        toeOut: 4,
        foot: -128,
      },
    );
    // Ballen drückt die Platte weg: Bein bleibt fast gestreckt, nur das Sprunggelenk bewegt sich
    const foot = mix(-150, -96, k);
    return { ...p, R: { ...p.R, leg: { ...p.R.leg, foot } }, L: { ...p.L, leg: { ...p.L.leg, foot } } };
  },
  'sissy-squat': (k) => {
    const foot = mix(12, 52, k);
    const b = tilt([-ANKLE_Y, 0.13], foot);
    const ankle: YZ = [0.004 - b[0], 0.13 - b[1]];
    const shin = mix(4, 68, k);
    const lean = mix(1, 38, k);
    const kn: YZ = [ankle[0] + Math.cos(rad(shin)) * L.shin, ankle[1] + Math.sin(rad(shin)) * L.shin];
    const hip: YZ = [kn[0] + Math.cos(rad(lean)) * L.thigh, kn[1] - Math.sin(rad(lean)) * L.thigh];
    return body({
      hip,
      pitch: -lean,
      fist: 25,
      arm: CROSSED,
      leg: (s) => ({ ankle: [sg(s) * 0.11, ankle[0], ankle[1]], pole: [0, 0.2, 1], foot, yaw: 0, toe: Math.min(65, foot) }),
      more: { chin: mix(0, 18, k) },
    });
  },
  'single-leg-rdl': (k) => {
    const pitch = mix(4, 82, k);
    const hip: YZ = [mix(HIP_Y - 0.004, 0.902, k), mix(0, -0.13, k)];
    // freies Bein in Verlängerung des Rumpfs
    const an = go(hip, mix(-4, -84, k), (L.thigh + L.shin) * 0.968);
    const p = body({
      hip,
      pitch,
      arm: (s) => ({ hand: [0, 0, 0], pole: at(s, [0.2, 0, -1]), grip: null }),
      leg: (s) =>
        s === 'R' ? flat('R', 0.09, 0, 4) : { ankle: [0.11, Math.max(0.09, an[0]), an[1]], pole: [0, -Math.sin(rad(pitch)), 1], foot: mix(0, 88, Math.pow(k, 1.35)), yaw: 0 },
    });
    return { ...p, R: { ...p.R, arm: hang('R', p, 0.22, mix(0.09, 0.02, k)) }, L: { ...p.L, arm: hang('L', p, 0.22, mix(0.09, 0.02, k)) } };
  },

  // ---------------- Bauch ----------------
  'ab-wheel': (k) => {
    const a = mix(8, 56, k);
    const knee: YZ = [0.085, 0];
    const hip: YZ = [knee[0] + Math.cos(rad(a)) * L.thigh, knee[1] + Math.sin(rad(a)) * L.thigh];
    const p = body({
      hip,
      pitch: mix(60, 86, k),
      spine: mix(26, 6, k),
      arm: noArm,
      leg: (s) => ({ ankle: [sg(s) * 0.1, 0.07, -L.shin], pole: [0, -1, 0.6], foot: 170 }),
      more: { wristDev: false },
    });
    const { shoulder } = trunk(p);
    const y = 0.1;
    const r = L.arm * 0.985;
    const z = shoulder[1] + Math.sqrt(Math.max(0.0001, r * r - (shoulder[0] - y) ** 2 - 0.06 ** 2));
    return withArms(p, (s) => ({ hand: [sg(s) * 0.13, y, z], space: 'world', pole: at(s, [0.6, 0.6, -0.4]), grip: at(s, [-1, 0, 0]) }));
  },
  'side-plank': (k) => {
    // links unten auf dem Unterarm; die Schulterlinie steht senkrecht, der Ellenbogen unter der Schulter
    const hy = mix(0.2, 0.37, k);
    const shY = 0.475;
    const ex = 0.45;
    const t = Math.sqrt(0.47 ** 2 - (shY - hy) ** 2);
    const hx = ex - t;
    const roll = -(90 - (Math.atan2(shY - hy, t) * 180) / Math.PI);
    const o = pelvisPos([0, 0], 0);
    const c = rad(roll);
    const leg = (L.thigh + L.shin) * 0.99;
    const ax = hx - Math.sqrt(leg * leg - (hy - 0.11) ** 2);
    const p = body({
      hip: [hy, 0],
      pitch: 0,
      fist: 10,
      arm: noArm,
      leg: (s) => ({ ankle: [ax, s === 'L' ? 0.06 : 0.155, s === 'L' ? 0.02 : -0.02], pole: [0, 0, 1], foot: null }),
    });
    return {
      ...p,
      pelvis: [hx - Math.sin(c) * o[1], hy + Math.cos(c) * o[1], o[2]],
      roll,
      L: { ...p.L, arm: { hand: [ex + 0.05, 0.05, 0.36], elbow: [ex, 0.045, 0.02], space: 'world', pole: [0.2, 0, -1], grip: null } },
      R: { ...p.R, arm: HAND_ON_HIP('R') },
    };
  },
  'pallof-press': (k) => {
    const p = body({ hip: [0.925, 0], pitch: 2, fist: 75, arm: noArm, leg: (s) => flat(s, 0.18, 0, 10), more: { wristDev: false } });
    return withArms(p, (s) => ({
      hand: [sg(s) * 0.033, SH_IN_CHEST[0] - 0.13, SH_IN_CHEST[1] + mix(0.23, 0.58, k)],
      space: 'chest',
      pole: at(s, [1, -0.8, -0.2]),
      poleInSpace: true,
      grip: [0, 1, 0],
    }));
  },
  woodchopper: (k) => {
    const p = body({
      hip: [mix(0.925, 0.86, k), mix(0, -0.06, k)],
      pitch: mix(0, 18, k),
      fist: 75,
      arm: noArm,
      leg: (s) => flat(s, 0.22, 0, 16),
      more: { twist: mix(-42, 42, k), wristDev: false },
    });
    const a = rad(mix(128, 48, k));
    return withArms(p, (s) => ({
      hand: [sg(s) * 0.033, SH_IN_CHEST[0] - Math.cos(a) * 0.575, SH_IN_CHEST[1] + Math.sin(a) * 0.575],
      space: 'chest',
      pole: at(s, [1, -0.8, -0.2]),
      poleInSpace: true,
      grip: [0, 1, 0],
    }));
  },
  'dead-bug': (k) => {
    const p = body({
      hip: LYING,
      pitch: -90,
      fist: 20,
      arm: noArm,
      leg: (s) => (s === 'R' ? legAt('R', LYING, 180, 92, 0.11, 0) : legAt('L', LYING, mix(180, 99, k), mix(92, 95, k), 0.11, mix(0, 15, k))),
    });
    return withArms(p, (s, q) => armAt(s, q, s === 'L' ? 180 : mix(180, 258, k), 0.2));
  },
  'mountain-climber': (k) => {
    const p0 = plankPose(-0.7, 0.55);
    // Hüfte eine Spur höher: Knie nicht ganz durchgestreckt
    const p: P3 = { ...p0, pelvis: [0, p0.pelvis[1] + 0.02, p0.pelvis[2]] };
    const { hip } = trunk(p);
    const up = (s: S) => {
      const t = (k + (s === 'R' ? 0 : 0.5)) % 1;
      return t < 0.5 ? Math.sin(Math.PI * t * 2) ** 2 : 0;
    };
    const leg = (s: S): Leg3 => {
      const u = up(s);
      const l = p[s].leg;
      // angezogen: Knie unter dem Bauch, Fuß knapp über dem Boden
      return {
        ankle: [sg(s) * mix(0.1, 0.075, u), mix(l.ankle[1], 0.215, u) + Math.sin(Math.PI * u) * 0.05, mix(l.ankle[2], hip[1] - 0.07, u)],
        pole: [-sg(s) * 0.06 * u, mix(-1, -0.35, u), mix(0.3, 1, u)],
        foot: mix(l.foot!, 62, u),
        yaw: 0,
        toe: (l.toe ?? 0) * (1 - u),
      };
    };
    return { ...p, R: { arm: palm('R', 0.26, 0.7), leg: leg('R') }, L: { arm: palm('L', 0.26, 0.7), leg: leg('L') } };
  },
  'decline-situp': (k) => {
    const hip: YZ = [0.6, 0];
    const roll = part(k, 0, 0.55);
    return body({
      hip,
      pitch: mix(-108, -34, part(k, 0.15, 1)),
      spine: 34 * roll,
      fist: 25,
      arm: CROSSED,
      leg: (s) => legAt(s, hip, 106, 6, 0.11, 12),
      more: { curl: 0.55, chin: mix(0, 12, roll) },
    });
  },
  'sit-up': (k) => {
    const roll = part(k, 0, 0.5);
    return body({ hip: LYING, pitch: mix(-90, -44, part(k, 0.18, 1)), spine: 34 * roll, fist: 25, arm: CROSSED, leg: crookLeg, more: { curl: 0.55, chin: mix(0, 14, roll) } });
  },
  'reverse-crunch': (k) => {
    const bend = mix(0, 36, k);
    const base = { pitch: -90 - bend, spine: bend, curl: 0.12 };
    const sh = trunk({ ...base, pelvis: [0, 0, 0] }).shoulder;
    const pelvis: V3 = [0, 0.131 - sh[0], -0.331 - sh[1]];
    const { hip } = trunk({ ...base, pelvis });
    const p = body({ hip, pitch: base.pitch, spine: bend, fist: 15, arm: noArm, leg: (s) => legAt(s, hip, mix(168, 226, k), mix(76, 112, k), 0.09, 20), more: { curl: 0.12 } });
    return withArms(p, (s) => ({ hand: [sg(s) * 0.33, 0.045, 0.24], space: 'world', pole: at(s, [0.7, -0.7, 0]), grip: null }));
  },
  'bicycle-crunch': (k) => {
    const c = Math.cos(2 * Math.PI * k); // +1: rechtes Knie angezogen
    return body({
      hip: LYING,
      pitch: -90,
      spine: 30,
      fist: 30,
      arm: AT_HEAD,
      leg: (s) => {
        const u = (1 + (s === 'R' ? c : -c)) / 2;
        return legAt(s, LYING, mix(108, 196, u), mix(102, 84, u), 0.1, 20);
      },
      more: { curl: 0.7, chin: 12, twist: -30 * c },
    });
  },
  'v-up': (k) => {
    const p = body({
      hip: LYING,
      pitch: mix(-90, -52, k),
      spine: 26 * part(k, 0, 0.6),
      fist: 15,
      arm: noArm,
      leg: (s) => legAt(s, LYING, mix(92, 140, k), mix(91, 138, k), 0.08, 35),
      more: { curl: 0.5, chin: mix(0, 8, k) },
    });
    return withArms(p, (s, q) => armAt(s, q, mix(266, 104, k), 0.19));
  },
  'db-side-bend': (k) => {
    const side = mix(24, -10, k);
    const p = body({ hip: [HIP_Y, 0], pitch: 0, arm: HAND_ON_HIP, leg: (s) => flat(s, 0.13, 0, 8), more: { side } });
    // der Arm hängt immer senkrecht unter der Schulter, die mit dem Rumpf zur Seite wandert
    const dx = Math.sin(rad(side)) * 0.33;
    return {
      ...p,
      R: { ...p.R, arm: { hand: [-(0.245 + Math.max(0, dx)), -L.arm * 0.985, 0.03], pole: [-0.2, 0, -1], grip: [0, 0, 1] } },
      L: { ...p.L, arm: { hand: [0.205, 0.06, 0.05], space: 'pelvis', pole: [1, 0.3, -0.6], grip: null } },
    };
  },
  'hollow-hold': (k) => {
    const p = body({
      hip: LYING,
      pitch: -90,
      spine: mix(2, 27, k),
      fist: 15,
      arm: noArm,
      leg: (s) => legAt(s, LYING, mix(92, 108, k), mix(91, 106, k), 0.08, 35),
      more: { curl: 0.55, chin: mix(0, 10, k) },
    });
    return withArms(p, (s, q) => armAt(s, q, mix(266, 246, k), 0.17));
  },
  'bird-dog': (k) => {
    const hip: YZ = [0.5, 0];
    const p = body({
      hip,
      pitch: 79,
      fist: 10,
      arm: noArm,
      leg: (s) => {
        const u = s === 'L' ? k : 0;
        return legAt(s, hip, mix(0, -84, u), mix(-90, -86, u), 0.1, mix(80, 35, u));
      },
      more: { chin: -14 },
    });
    const { shoulder } = trunk(p);
    const out = go(shoulder, 100, L.arm * 0.985);
    const down = palm('R', 0.2, shoulder[1] + 0.02, [0.3, 0, -1]);
    return {
      ...p,
      L: { ...p.L, arm: palm('L', 0.2, shoulder[1] + 0.02, [0.3, 0, -1]) },
      R: {
        ...p.R,
        arm: {
          ...down,
          hand: [-0.2, mix(0.03, out[0], k), mix(shoulder[1] + 0.02, out[1], Math.sin((Math.PI / 2) * k))],
          wristExt: mix(105, 0, part(k, 0, 0.6)),
          pole: [-0.5, -0.6 * k, -1 + 0.6 * k],
        },
      },
    };
  },
  'landmine-rotation': (k) => {
    const t = 1 - 2 * k; // +1 rechts … −1 links
    const u = smooth((1 + t) / 2) * 2 - 1;
    const p = body({
      hip: [mix(0.93, 0.9, Math.abs(u)), -0.02],
      pitch: mix(4, 10, Math.abs(u)),
      fist: 70,
      arm: noArm,
      leg: (s) => flat(s, 0.24, 0, 18),
      more: { twist: -34 * u, wristDev: false },
    });
    // Stangenende läuft auf einer Kugel um den Anker
    const y = 1.52 - 0.5 * u * u;
    const x = -0.44 * u;
    const z = 1.95 - Math.sqrt(Math.max(0.1, 2.02 ** 2 - (y - 0.05) ** 2 - x * x));
    return withArms(p, (s) => ({ hand: [x + sg(s) * 0.035, y, z], space: 'world', pole: at(s, [1, -0.8, -0.3]), grip: at(s, [-0.4, 0.8, 0.3]) }));
  },

  // ---------------- Ganzkörper ----------------
  'power-clean': (k) => {
    // Arme hängen lang, Stange dicht am Bein – als Schulter-Werte, damit sie in den Zug übergehen
    const hung = (p: P3, z: number): P3 => {
      const { shoulder } = trunk(p);
      const dz = z - shoulder[1];
      const y = -Math.sqrt((L.arm * 0.995) ** 2 - dz * dz - CLEAN_GRIP ** 2);
      return withArms(p, (s) => barArm(s, y, dz, [0.6, 0, -1]));
    };
    const tall = stance(186, 180, 180);
    const heels: P3 = { ...shift(tall, 0.075, 0.02), shrug: 10 };
    for (const s of ['R', 'L'] as const) heels[s] = { ...heels[s], leg: onToes(s, 0.14, 0.13, 38) };
    const fly = shift(stance(178, 196, 172), 0.02, 0);
    for (const s of ['R', 'L'] as const) fly[s] = { ...fly[s], leg: onToes(s, 0.16, 0.13, 14) };
    return flow(k, [
      [0, hung(stance(114, 249, 164), 0.13)],
      [0.16, hung(stance(128, 208, 174), 0.15)],
      [0.25, { ...hung(heels, 0.165), shrug: 12 }],
      [0.35, withArms(fly, (s) => barArm(s, -0.17, 0.17, [1, 0.1, 0]))],
      [0.43, withArms(stance(175, 208, 164, 0.17, 14), TURN)],
      [0.51, withArms(stance(170, 226, 152, 0.17, 14), RACK)],
      [0.61, withArms(stance(180, 180, 180), RACK)],
      [0.64, withArms(stance(180, 180, 180), RACK)],
      [0.73, withArms(stance(180, 182, 179), TURN)],
      [0.82, withArms(stance(180, 184, 178), (s) => barArm(s, -0.17, 0.17, [1, 0.1, 0]))],
      [0.89, hung(stance(180, 180, 180), 0.16)],
      [0.94, hung(stance(128, 208, 174), 0.15)],
      [1, hung(stance(114, 249, 164), 0.13)],
    ]);
  },
  thruster: (k) => {
    const up = part(k, 0, 0.6);
    const pose: Pose = { ...SIT_STAND, torso: mix(161, 180, up), thigh: mix(266, 180, up), shin: mix(142, 180, up) };
    return sideToP3(pose, { ...OHP, footX: 0.2, toeOut: 18, share: 0.85 }, undefined, false, part(k, 0.42, 1));
  },
  'turkish-get-up': (k) => {
    const up = (s: S, x = 0.2): Arm3 => ({ hand: [sg(s) * x, L.arm * 0.985, 0], pole: at(s, [0.5, 0, -1]), grip: THUMB_BACK });
    const lay = body({ hip: LYING, pitch: -90, arm: up, leg: (s) => (s === 'R' ? crookLeg('R') : legAt('L', LYING, 91, 91, 0.2, 10)) });
    lay.L.arm = { hand: [0.58, 0.05, 0.02], space: 'world', pole: [0.4, 0.2, -1], grip: null };
    const sit = body({ hip: LYING, pitch: -38, arm: up, leg: (s) => (s === 'R' ? crookLeg('R') : legAt('L', LYING, 91, 91, 0.2, 10)), more: { twist: 12 } });
    sit.L.arm = { hand: [0.5, 0.05, -0.36], space: 'world', pole: [0.4, 0, -1], grip: null };
    const lift = body({
      hip: [0.4, 0.12],
      pitch: -14,
      arm: up,
      leg: (s) => (s === 'R' ? crookLeg('R') : { ankle: [0.18, 0.15, 0.42], pole: [0.3, 0.2, 1], foot: 20, yaw: 0 }),
      more: { roll: -20 },
    });
    lift.L.arm = { hand: [0.5, 0.05, -0.2], space: 'world', pole: [0.4, 0, -1], grip: null };
    const kneel = body({
      hip: [0.51, 0.14],
      pitch: 0,
      arm: up,
      leg: (s) => (s === 'R' ? crookLeg('R') : { ankle: [0.12, 0.15, -0.3], pole: [0, -1, 0.7], foot: 72, yaw: 0, toe: 66 }),
    });
    kneel.L.arm = { hand: [0.33, -0.56, 0.1], pole: [0.4, 0, -1], grip: null };
    const step = body({
      hip: [0.74, 0.44],
      pitch: 16,
      arm: up,
      leg: (s) => (s === 'R' ? crookLeg('R') : { ankle: [0.12, 0.24, 0.18], pole: [0, -0.2, 1], foot: 40, yaw: 0, toe: 20 }),
    });
    step.L.arm = { hand: [0.33, -0.57, 0.1], pole: [0.4, 0, -1], grip: null };
    const tall = body({ hip: [HIP_Y + 0.017, 0.6], pitch: 0, arm: up, leg: (s) => ({ ...crookLeg(s), pole: [0, 0, 1] }) });
    tall.L.arm = { hand: [0.29, -0.6, 0.06], pole: [0.4, 0, -1], grip: null };
    // linker Arm durchgehend in Weltkoordinaten (stützt erst am Boden, hängt dann)
    const left = (p: P3): P3 => ({ ...p, L: { ...p.L, arm: toWorld(p).L.arm } });
    return phases(k, [
      [0, lay],
      [0.24, sit],
      [0.4, lift],
      [0.58, left(kneel)],
      [0.8, left(step)],
      [1, left(tall)],
    ]);
  },
  burpee: (k) => {
    const back: V3 = [0.6, 0.2, -1];
    const low = (p: P3): P3 => ({ ...withArms(p, (s) => palm(s, 0.28, 0.44, back)), fist: 10 });
    const free =
      (h: V3, pole: V3, grip: V3 = [0, 0, 1]) =>
      (p: P3) =>
        toWorld({ ...withArms(p, (s) => freeArm(s, h, pole, grip)), fist: 15 });
    const tall = free([0.05, -0.61, 0.08], back)(stance(180, 180, 180, 0.115));
    // Hocke: Hände kurz vor den Füßen, Knie an der Brust. Hierhin springen die Füße auch zurück
    const crouch = low(body({ hip: [0.54, -0.13], pitch: 80, spine: 8, arm: noArm, leg: (s) => onToes(s, 0.115, 0.13, 24, [0, 0, 1]) }));
    const plank = (y: number) => {
      const p = shift(plankPose(-0.7, y), 0, -0.24);
      return low({ ...p, pelvis: [0, p.pelvis[1] + 0.055, p.pelvis[2] + 0.035] });
    };
    // beide Füße in der Luft, Hüfte oben, Hände tragen; Beine fast gestreckt, sonst sieht es nach Krabbeln aus
    const flight = (hip: YZ, pitch: number, y: number, z: number, foot: number) =>
      low(body({ hip, pitch, spine: 6, arm: noArm, leg: (s) => ({ ankle: [sg(s) * 0.11, y, z], pole: [0, 0, 1], foot, yaw: 0, toe: 20 }) }));
    const kick = flight([0.74, -0.12], 106, 0.2, -0.74, 50);
    const tuck = flight([0.8, -0.05], 114, 0.2, -0.33, 34);
    const rise = free([0.06, -0.5, 0.32], back)(stance(146, 246, 146, 0.115));
    // Hände drehen beim Abheben erst halb, sonst schnappt der Unterarm um
    for (const s of ['R', 'L'] as const) rise[s] = { ...rise[s], arm: { ...rise[s].arm, grip: at(s, [-0.7, 0, 0.7]) } };
    const toes = (p: P3, y: number, foot: number): P3 => {
      const q = shift(p, y, 0);
      const leg = (s: S): Leg3 => ({ ...q[s].leg, ...onToes(s, 0.115, 0.13, foot), yaw: q[s].leg.yaw });
      return { ...q, R: { ...q.R, leg: leg('R') }, L: { ...q.L, leg: leg('L') } };
    };
    const off = free([0.06, 0.3, 0.46], [0.8, -0.6, -0.3], [0, 0.6, -0.8])(toes(stance(170, 194, 173, 0.115), 0.075, 42));
    const air = free([0.05, 0.57, 0.18], [0.9, 0, 0.3], [0, 0, -1])(shift(stance(180, 180, 180, 0.115), 0.24, 0));
    for (const s of ['R', 'L'] as const) air[s] = { ...air[s], leg: { ...air[s].leg, foot: 50, ankle: [sg(s) * 0.115, 0.33, -0.01] } };
    const land = free([0.07, 0.2, 0.5], [0.8, -0.4, 0.1], [0, 0.6, -0.8])(toes(stance(174, 192, 174, 0.115), 0.06, 34));
    const soft = free([0.09, -0.3, 0.42], [0.8, -0.4, 0], [0, 1, 0])(stance(160, 218, 160, 0.115));
    const ks: [number, P3][] = [
      [0, tall],
      [0.14, crouch],
      [0.195, kick],
      [0.24, plank(0.5)],
      [0.335, plank(0.2)],
      [0.425, plank(0.5)],
      [0.485, tuck],
      [0.54, crouch],
      [0.602, rise],
      [0.685, off],
      [0.725, air],
      [0.77, land],
      [0.825, soft],
      [0.91, tall],
      [1, tall],
    ];
    // in der Luft: Sprung nach hinten, wieder nach vorn und nach oben
    const p = swingLegs(swingLegs(flow(k, ks), k, ks.slice(1, 4), 0.175), k, ks.slice(5, 8));
    return swingLegs(p, k, ks.slice(8, 13), 0.668, 0.785);
  },
  'box-jump': (k) => {
    const free = (h: V3, pole: V3, grip?: V3) => (p: P3) => ({ ...withArms(p, (s) => freeArm(s, h, pole, grip)), fist: 25 });
    const top = 0.45;
    const zb = 0.58;
    const down: V3 = [0.05, -0.61, 0.08];
    const back: V3 = [0.3, 0, -1];
    const fwd: V3 = [0.5, -1, 0];
    const tall = free(down, back)(stance(180, 180, 180, 0.13));
    const dip = free([0.08, -0.54, -0.25], back)(stance(142, 238, 154, 0.13));
    const off = free([0.05, -0.12, 0.58], fwd, [0, 1, 0])(shift(stance(172, 186, 176, 0.13), 0.075, 0.06));
    for (const s of ['R', 'L'] as const) off[s] = { ...off[s], leg: onToes(s, 0.13, 0.13, 43) };
    // Flug: Knie angezogen, Füße gehen über die Kante
    const fly = free(
      [0.05, 0.0, 0.6],
      fwd,
      [0, 1, 0],
    )(body({ hip: [1.22, 0.24], pitch: 26, arm: noArm, leg: (s) => ({ ankle: [sg(s) * 0.13, 0.66, 0.2], pole: [sg(s) * 0.1, 0.3, 1], foot: 14, yaw: 4 }) }));
    const land = free([0.05, -0.2, 0.55], fwd, [0, 1, 0])(shift(stance(146, 240, 152, 0.14), top, zb));
    const end = shift(tall, top, zb);
    // herunter steigen: erst das linke, dann das rechte Bein
    const hangs = free(down, back);
    const onBox = (s: S): Leg3 => ({ ...flat(s, 0.13, zb, 8), ankle: [sg(s) * 0.13, ANKLE_Y + 0.003 + top, zb] });
    const reach = hangs(body({ hip: [1.12, 0.28], pitch: 22, arm: noArm, leg: (s) => (s === 'R' ? onBox('R') : { ankle: [0.13, 0.6, 0.1], pole: [0, 0, 1], foot: 30, yaw: 4 }) }));
    const half = hangs(body({ hip: [0.86, 0.1], pitch: 24, arm: noArm, leg: (s) => (s === 'R' ? onBox('R') : onToes('L', 0.13, 0.06, 26)) }));
    const lift = hangs(
      body({ hip: [0.93, 0.0], pitch: 8, arm: noArm, leg: (s) => (s === 'L' ? flat('L', 0.13, 0, 8) : { ankle: [-0.13, 0.6, 0.12], pole: [0, 0, 1], foot: 20, yaw: 6 }) }),
    );
    return flow(k, [
      [0, tall],
      [0.12, dip],
      [0.2, off],
      [0.29, fly],
      [0.38, land],
      [0.52, end],
      [0.64, reach],
      [0.78, half],
      [0.89, lift],
      [1, tall],
    ]);
  },
  'sled-push': (k) => {
    const hip: YZ = [0.83, -0.1];
    const pitch = 52;
    const p = body({
      hip,
      pitch,
      arm: noArm,
      leg: (s) => {
        const t = (k + (s === 'R' ? 0 : 0.5)) % 1;
        // 0…0,6 Abdruck: Fuß wandert nach hinten; 0,6…1 Schwung nach vorne
        const push = t < 0.6;
        const u = push ? t / 0.6 : (t - 0.6) / 0.4;
        const z = push ? mix(0.16, -0.62, u) : mix(-0.62, 0.16, smooth(u));
        const y = push ? 0 : Math.sin(Math.PI * u) * 0.15;
        const foot = push ? mix(16, 52, u) : mix(52, 16, u);
        const b = tilt([-ANKLE_Y, 0.13], foot);
        return { ankle: [sg(s) * 0.11, 0.004 + y - b[0], z - b[1] + 0.06], pole: [0, -0.1, 1], foot, yaw: 0, toe: push ? Math.min(60, foot) : mix(Math.min(60, 52), 16, u) };
      },
      more: { chin: -18 },
    });
    const { shoulder } = trunk(p);
    return withArms(p, (s) => ({ hand: [sg(s) * 0.24, 0.98, shoulder[1] + 0.58], space: 'world', pole: at(s, [0.6, -1, 0]), grip: [0, 1, 0] }));
  },
};

/** Armbahn beim Schulterdrücken mit der Langhantel (wie `overhead-press` in library3d.ts) */
export const OHP: Cfg = {
  grip: 'over',
  footX: 0.14,
  toeOut: 12,
  az: 30,
  arms: {
    start: { elbow: [0.06, -0.22, 0.13], hand: [0.06, 0.1, 0.22] },
    mid: { elbow: [0.1, 0.03, 0.22], hand: [0.07, 0.38, 0.2] },
    end: { elbow: [0.05, 0.255, 0.03], hand: [0.06, 0.58, 0.04] },
  },
};
/** nur der rechte Arm arbeitet, die linke Hand liegt auf dem Oberschenkel */
const REST: Arm3 = { hand: [0.24, -0.5, 0.06], pole: [0.4, 0, -1], grip: null };
export const only = (rest: Arm3 = REST): Pick<Cfg, 'only'> => ({ only: { side: 'R', rest } });

/** Rudern mit senkrechter Stange (Multipresse): z bleibt gleich */
const rowStraight =
  (x: number, end: YZ, pole: V3): Adjust =>
  (p, k) => {
    const [y1, z] = fromTrunk(p, end);
    const { shoulder } = trunk(p);
    const y0 = shoulder[0] - Math.sqrt((L.arm * 0.995) ** 2 - (x - L.shoulderX) ** 2 - (z - shoulder[1]) ** 2);
    const arm = (s: S): Arm3 => ({ ...p[s].arm, elbow: undefined, poleInSpace: undefined, space: 'world', hand: [sg(s) * x, mix(y0, y1, k), z], pole: at(s, pole) });
    return { ...p, R: { ...p.R, arm: arm('R') }, L: { ...p.L, arm: arm('L') } };
  };

/** Stange auf dem Rücken läuft senkrecht (Multipresse): Becken so verschieben, dass die Schultern auf `z` bleiben */
export const barColumn =
  (z: number): Adjust =>
  (p) => ({ ...p, pelvis: [p.pelvis[0], p.pelvis[1], p.pelvis[2] + z - trunk(p).shoulder[1]] });
/** Pull Through: Hände vor dem Becken → zwischen den Beinen hindurch nach hinten, Arme lang */
const throughLegs: Adjust = (p, k) => {
  const { shoulder, hip } = trunk(p);
  const r = L.arm * 0.985;
  const goal: YZ = [mix(hip[0] - 0.13, hip[0] - 0.4, k), mix(hip[1] + 0.25, hip[1] + 0.13, k)];
  const d = Math.hypot(goal[0] - shoulder[0], goal[1] - shoulder[1]);
  const c = Math.min(1, Math.sqrt(r * r - 0.15 ** 2) / d);
  const arm = (s: S): Arm3 => ({
    hand: [sg(s) * 0.052, shoulder[0] + (goal[0] - shoulder[0]) * c, shoulder[1] + (goal[1] - shoulder[1]) * c],
    space: 'world',
    pole: at(s, [0.6, 0, -1]),
    grip: [0, 0.5, 1],
  });
  return { ...p, R: { ...p.R, arm: arm('R') }, L: { ...p.L, arm: arm('L') } };
};

export function moreCfg(C: Record<string, Cfg>): Record<string, Cfg> {
  const pushUp = (feet: number, sh: YZ, hand: V3, pole: V3): Pick<Cfg, 'adjust'> => ({
    adjust: chain(bodyLine({ ball: -0.7, shoulder: sh, x: 0.1, up: feet }), handsFixed(hand, pole, { wristExt: 105 })),
  });
  return {
    // Brust
    'db-incline-fly': { ...C['incline-bench'], grip: [0, 0.6, -0.8], arms: undefined, arc: { bend: 25, from: 80, to: -5, up: 0.02 } },
    'db-decline-press': { ...C['decline-bench'] },
    'floor-press': {
      ...C.bench,
      arms: { start: { elbow: [0.19, -0.16, -0.075], hand: [0.2, -0.15, 0.295] }, end: { elbow: [0.118, -0.01, 0.255], hand: [0.2, 0, 0.595] }, space: 'chest' },
      footX: 0.14,
      foot: 'world',
      az: 55,
    },
    'cable-bench-fly': { ...C['db-fly'] },
    'high-cable-fly': { ...C['cable-fly'] },
    'low-cable-fly': { ...C['cable-fly'] },
    'cable-chest-press': { ...C.press, footX: 0.15, az: 40 },
    'feet-elevated-push-up': { ...C['push-up'], ...pushUp(0.4, [0.55, 0.2], [0.27, 0.03, 0.7], [0.75, 0.4, -0.8]) },
    'hands-elevated-push-up': { ...C['push-up'], ...pushUp(0, [0.94, 0.61], [0.27, 0.45, 0.5], [0.75, 0.4, -0.8]) },
    'close-grip-push-up': { ...C['push-up'], ...pushUp(0, [0.55, 0.2], [0.15, 0.03, 0.66], [0.2, 0.4, -1]) },
    'db-pullover': {
      handX: 0.06,
      elbowOut: 0.35,
      share: 1,
      gripPath: [
        [0, 0, -1],
        [0, -1, -0.1],
      ],
      // Ellenbogen zeigen immer nach außen und von den Daumen weg (oben zu den Füßen, unten zur Decke)
      adjust: (p) => {
        const arm = (s: S): Arm3 => ({ ...p[s].arm, elbow: undefined, pole: at(s, [0.6, -p[s].arm.hand[2], p[s].arm.hand[1]]) });
        return { ...p, R: { ...p.R, arm: arm('R') }, L: { ...p.L, arm: arm('L') } };
      },
      fist: 45,
      az: 132,
    },
    // Rücken
    'neutral-pulldown': {
      ...C['close-grip-pulldown'],
      gripPath: [
        [0, 0, -1],
        [0, 0.7, -0.72],
      ],
      fixedHandX: 0.14,
    },
    'single-arm-pulldown': { ...C['close-grip-pulldown'], grip: THUMB_BACK, fixedHandX: 0.2, ...only(), adjust: handOnThigh('L'), az: 215 },
    'neutral-pullup': { ...C.pullup, grip: THUMB_BACK, fixedHandX: 0.24 },
    'band-pullup': { ...C.pullup, hang: 0.26 },
    'underhand-barbell-row': { ...C['barbell-row'], grip: 'under', adjust: rowTo({ x: [0.23, 0.23], end: [-0.32, 0.15], pole: [0.12, 0.6, -1] }) },
    'smith-row': { ...C['barbell-row'], az: 45, adjust: rowStraight(0.26, [-0.27, 0.15], [0.35, 0.6, -1]) },
    'meadows-row': {
      ...C['db-row'],
      grip: 'over',
      footX: 0.14,
      foot: 'world',
      az: -60,
      adjust: chain(rowTo({ x: [0.22, 0.26], end: [-0.28, 0.02], pole: [0.6, 0.5, -1], sides: ['R'] }), handOnThigh('L')),
    },
    'single-arm-cable-row': { ...C['row-cable'], handX: 0.12, elbowOut: 0.2, ...only(), adjust: handOnThigh('L'), az: -60 },
    'wide-cable-row': {
      ...C['row-cable'],
      grip: 'over',
      handX: undefined,
      elbowOut: undefined,
      handFwd: undefined,
      az: 150,
      // zur unteren Brust, Ellenbogen nach außen
      arms: { start: { hand: [0.17, -0.12, 0.58], elbow: [0.5, -0.25, 0.7] }, end: { hand: [0.17, -0.17, 0.205], elbow: [0.75, -0.45, -0.45] }, space: 'chest' },
    },
    'inverted-row': { az: 60 },
    // Schultern
    'db-seated-lateral-raise': { az: 45, el: 24 },
    'db-incline-lateral-raise': { az: 10 },
    'seated-overhead-press': { ...OHP },
    'db-standing-shoulder-press': { ...C['shoulder-press-side'], footX: 0.14 },
    'plate-front-raise': { handX: 0.13, elbowOut: 0.2, grip: 'hammer', az: 55 },
    'cable-upright-row': { ...C['upright-row'], az: 45 },
    'cable-y-raise': {
      grip: null,
      gripPath: [
        [0, 0.2, 1],
        [0, 1, 0.1],
        [0, 0.5, -1],
      ],
      az: 215,
      arms: {
        start: { elbow: [0.03, -0.25, 0.04], hand: [0.03, -0.6, 0.16] },
        mid: { elbow: [0.1, -0.06, 0.23], hand: [0.19, -0.05, 0.59] },
        end: { elbow: [0.13, 0.2, 0.09], hand: [0.27, 0.52, 0.22] },
      },
    },
    'y-raise': { az: 60 },
    'push-press': { az: 40 },
    'internal-rotation': { az: 20 },
    'landmine-press': {
      grip: [0.2, 1, 0.2],
      footX: 0.14,
      az: -50,
      ...only(),
      arms: { start: { elbow: [0.05, -0.23, 0.06], hand: [0.0, -0.01, 0.27] }, end: { elbow: [0.02, 0.09, 0.24], hand: [0.0, 0.36, 0.5] } },
    },
    'rear-delt-fly-db': { az: 35 },
    'cable-reverse-fly': { ...C['reverse-fly'], base: SIT_STAND, az: 30 },
    // Arme
    'cross-body-hammer-curl': { ...only(), az: 15, calmArm: true },
    'db-preacher-curl': { ...C['preacher-curl'], az: -45, ...only(), adjust: handOnThigh('L') },
    'cable-preacher-curl': { ...C['preacher-curl'], az: 60 },
    'single-arm-cable-curl': { ...C['cable-curl'], ...only(), az: -65 },
    'high-cable-curl': { az: 15 },
    'incline-hammer-curl': { ...C['incline-db-curl'], supinate: undefined, grip: 'hammer' },
    'db-zottman-curl': { az: 30, period: 7000, calmArm: true },
    'drag-curl': { az: 55 },
    'bayesian-curl': { ...only(), az: -70 },
    'spider-curl': { az: 65, calmArm: true },
    'rope-pushdown': { ...C.pushdown, handX: 0.12, grip: 'hammer' },
    'reverse-grip-pushdown': { ...C.pushdown, grip: 'under' },
    'ez-overhead-triceps': { ...C['overhead-triceps'], handX: 0.17, grip: 'over', az: 50 },
    'single-arm-overhead-triceps': { ...C['overhead-triceps'], ...only(), az: -60 },
    'cable-triceps-kickback': { ...C['triceps-kickback'], ...only(), az: -80, adjust: chain(kickback('R'), handOnThigh('L')) },
    'db-skullcrusher': { ...C.skullcrusher, handX: 0.18, grip: 'hammer' },
    'jm-press': {
      ...C.bench,
      arms: { start: { elbow: [0.07, -0.19, 0.155], hand: [0.035, 0.15, 0.29] }, end: { elbow: [0.06, -0.01, 0.25], hand: [0.035, 0, 0.625] }, space: 'chest' },
    },
    'bench-dips': { az: 60 },
    'wrist-curl': { az: 50 },
    'reverse-wrist-curl': { az: 50 },
    'farmers-walk': { handX: 0.27, elbowOut: 0.1, grip: 'neutral', footX: 0.11, foot: 'world', az: 45, period: 1150 },
    'dead-hang': { ...C.pullup, fixedHandX: 0.24 },
    // Beine
    'bodyweight-squat': { grip: null, fist: 20, handX: 0.19, elbowOut: 0, share: 0.8, footX: 0.2, toeOut: 20, az: 45 },
    'box-squat': { ...C.squat, az: 60 },
    'zercher-squat': { az: 35 },
    'db-split-squat': { ...C.lunge },
    'smith-split-squat': {
      ...C['bulgarian-split-squat'],
      handsAt: C.squat.handsAt,
      grip: 'over',
      adjust: chain(rearFoot({ ankle: [0.47, -0.5], pitch: [165, 165], x: 0.1 }), barColumn(0.03)),
    },
    'smith-lunge': { az: 60 },
    'lateral-lunge': { az: 15 },
    'single-leg-extension': { ...C['leg-extension'], az: -50 },
    'single-leg-curl': { ...C['leg-curl-seated'], az: -50 },
    'stiff-leg-deadlift': { ...C.rdl },
    'smith-rdl': { ...C.rdl, az: 40, adjust: hangingBar({ x: 0.24, z: 0.165 }) },
    'deficit-deadlift': { ...C.deadlift, raise: 0.06, adjust: hangingBar({ x: 0.275, z: 0.142, legs: true, gap: 0.026 }) },
    'glute-ham-raise': { az: 60 },
    'nordic-curl': { az: 60 },
    'single-leg-hip-thrust': {
      ...C['hip-thrust'],
      handsAt: undefined,
      grip: null,
      fist: 25,
      adjust: chain(shoulderPivot([0.52, -0.43], [-52, -90]), handsFixed([0.76, 0.5, -0.43], [0, 0.2, -1]), (p) => {
        const { hip } = trunk(p);
        const kn = go(hip, 118, L.thigh);
        const an = go(kn, 40, L.shin);
        return { ...p, L: { ...p.L, leg: { ankle: [0.12, an[0], an[1]], pole: [0, 1, 0.3], foot: -30, yaw: 0 } } };
      }),
    },
    'smith-hip-thrust': { ...C['hip-thrust'], az: 38 },
    'cable-adduction': { az: 12 },
    'cable-abduction': { az: 12 },
    'smith-calf-raise': { ...C['calf-raise'], az: 42, handsAt: C.squat.handsAt, grip: 'over', fist: 80 },
    'single-leg-calf-raise': { az: -65 },
    'step-up': { az: 60 },
    'cable-kickback': { az: -70 },
    'reverse-hyper': { az: 65 },
    'standing-leg-curl': { az: -110 },
    'single-leg-press': {
      ...C['leg-press'],
      az: -48,
      adjust: (p) => ({ ...p, L: { ...p.L, leg: { ankle: [0.44, ANKLE_Y + 0.003, 0.42], pole: [0.25, 1, 0.4], foot: 0, yaw: 6 } } }),
    },
    'leg-press-calf-raise': { ...C['leg-press'], az: 112 },
    'sissy-squat': { az: 65 },
    'pull-through': { ...C.rdl, footX: 0.31, toeOut: 18, kneeOut: 0.3, grip: [0, 1, 0], adjust: throughLegs },
    'single-leg-rdl': { az: 70 },
    // Bauch
    'ab-wheel': { az: 65 },
    'side-plank': { az: 20 },
    'pallof-press': { az: 30 },
    woodchopper: { az: 20 },
    'dead-bug': { az: -65 },
    'mountain-climber': { az: 65, period: 1100 },
    'decline-situp': { az: 65 },
    'sit-up': { az: 60 },
    'reverse-crunch': { az: 60 },
    'bicycle-crunch': { az: 60, period: 2400 },
    'hanging-knee-raise': { ...C['leg-raise'], hang: 0 },
    'toes-to-bar': { ...C['leg-raise'], hang: 0, az: 70, period: 4000 },
    'v-up': { az: 70 },
    'db-side-bend': { ...only(), az: 10 },
    'hollow-hold': { az: 70 },
    'bird-dog': { az: -70 },
    'landmine-rotation': { az: 40, el: 14 },
    // Ganzkörper
    'power-clean': { az: 55, period: 5000 },
    thruster: { az: 40 },
    'turkish-get-up': { ...only(), az: 60, period: 16000 },
    burpee: { az: 65, period: 4850 },
    'box-jump': { az: 65, period: 4800 },
    'sled-push': { az: 115, period: 1100 },
  };
}
