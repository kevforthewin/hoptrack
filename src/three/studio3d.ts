/**
 * 3D-Haltungen der Erweiterung „Studio-Klassiker" (2026-12, vierter Schwung). Gleicher Aufbau wie moves3d.ts:
 *  - `studioCfg`: Einstellungen für Fassungen vorhandener Bewegungen
 *  - `STUDIO3D`: Bewegungen, die direkt in 3D beschrieben sind (Meter: y hoch, z vorne; rechte Körperseite = −x)
 */
import { bodyLine, chain, hangingBar, MEDBALL_R, rowTo, type Adjust } from './contacts3d';
import { ANKLE_Y, L, pelvisPos, rad, SH_IN_CHEST, tilt, trunk, THUMB_BACK } from './dims3d';
import { type Cfg } from './library3d';
import {
  armAt,
  at,
  body,
  crookLeg,
  CROSSED,
  flat,
  freeArm,
  fromKnee,
  go,
  hang,
  HAND_ON_HIP,
  HIP_Y,
  legAt,
  LYING,
  mix,
  noArm,
  only,
  onToes,
  palm,
  part,
  phases,
  prone,
  sg,
  shift,
  smooth,
  stance,
  withArms,
} from './moves3d';
import type { Arm3, Leg3, P3, V3 } from './rig';

type YZ = [number, number];
type S = 'R' | 'L';

/** aufrecht stehen, Arme hängen lang an der Stange bzw. an den Griffen; nur die Schultern heben sich */
const shrugPose =
  (x: number, z: number, grip: (s: S) => V3, lean = 4) =>
  (k: number): P3 => {
    const r = L.arm * 0.992;
    return {
      ...body({
        hip: [HIP_Y - 0.004, 0],
        pitch: lean,
        arm: (s) => ({ hand: [sg(s) * x, -Math.sqrt(r * r - (x - L.shoulderX) ** 2 - z * z), z], pole: at(s, [0.3, 0, -1]), grip: grip(s) }),
        leg: (s) => flat(s, 0.13, 0, 8),
      }),
      shrug: mix(0, 36, smooth(k)),
    };
  };
const OVER = (s: S): V3 => at(s, [-1, 0, 0]);

/** Pendel-Kniebeuge: Rücken am Polster, das um eine Achse weit oben/hinten schwingt; Füße fest auf der schrägen Platte */
export const PENDULUM = { pivot: [1.62, -1.12] as YZ, radius: 1.42, from: 25.5, to: 47.5, tilt: -14 };
const pendulumSquat = (k: number): P3 => {
  const { pivot, radius, from, to, tilt: foot } = PENDULUM;
  const a = mix(from, to, k);
  // Hüfte auf dem Kreis um die Achse; der Rumpf dreht starr mit
  const hip: YZ = [pivot[0] - Math.sin(rad(a)) * radius, pivot[1] + Math.cos(rad(a)) * radius];
  const pitch = a - from - 29;
  return body({
    hip,
    pitch,
    arm: (s) => ({
      hand: at(s, [0.235, SH_IN_CHEST[0] + 0.02, SH_IN_CHEST[1] + 0.17]),
      space: 'chest',
      pole: at(s, [0.4, -1, 0.1]),
      poleInSpace: true,
      grip: at(s, [-0.3, 0.1, 1]),
    }),
    leg: (s) => ({ ankle: [sg(s) * 0.17, 0.19, 0.3], pole: at(s, [0.24, 0.2, 1]), foot, yaw: 12 }),
  });
};

/** Ausfallschritt: vorderer Fuß steht, hinterer Ballen auf der Linie z; `low` = wie tief */
const lungeLeg = (s: S, ballZ: number, ballY: number, foot: number, x = 0.12, pole: V3 = [0.05, -0.3, 1]): Leg3 => {
  const b = tilt([-ANKLE_Y, 0.13], foot);
  return { ankle: [sg(s) * x, 0.004 + ballY - b[0], ballZ - b[1]], pole: at(s, pole), foot, yaw: 0, toe: Math.min(60, foot) };
};
const withHang = (p: P3, x = 0.26): P3 => withArms(p, (s, q) => hang(s, q, x));

export const STUDIO3D: Record<string, (k: number) => P3> = {
  // ================= Brust =================
  'knee-push-up': (k) => {
    const y = mix(0.63, 0.23, Math.pow(k, 1.35));
    const knee: YZ = [0.085, 0];
    // Knie, Hüfte und Schulter bilden eine Linie
    let a = 60;
    let p = {} as P3;
    for (let i = 0; i < 12; i++) {
      p = fromKnee(knee, a, [0.09, -L.shin * 0.99], 168, noArm);
      a += ((trunk(p).shoulder[0] - y) / 0.9) * 57;
    }
    return { ...withArms(p, (s) => palm(s, 0.27, 0.8)), fist: 10 };
  },

  // ================= Rücken =================
  'renegade-row': (k) => {
    const p0 = body({ hip: [0.4, 0], pitch: 80, fist: 80, arm: noArm, leg: (s) => flat(s, 0.1, 0) });
    const p = bodyLine({ ball: -0.7, shoulder: [0.7, 0.7], x: 0.24 })(p0, 0);
    const grip: V3 = [0, 0, 1];
    const g = withArms(p, () => ({ hand: [0, 0, 0], space: 'world', pole: [0, 0, -1], grip }));
    const row = { x: [0.2, 0.22] as [number, number], end: [-0.3, 0.02] as YZ, pole: [0.15, 0.6, -1] as V3 };
    return rowTo({ ...row, sides: ['R'] })(rowTo({ ...row, sides: ['L'] })(g, 0), k);
  },
  superman: (k) => {
    const hip: YZ = [0.125, 0];
    const p = body({
      hip,
      pitch: 90,
      spine: mix(0, -26, k),
      fist: 12,
      arm: noArm,
      leg: (s) => legAt(s, hip, mix(-88, -103, k), mix(-88, -105, k), 0.12, 62),
      more: { chin: mix(-8, -14, k), curl: 0.4 },
    });
    return withArms(p, (s, q) => ({ ...armAt(s, q, mix(88, 106, k), 0.21, 0.985), grip: at(s, [-1, 0, 0]) }));
  },
  'back-extension-machine': (k) =>
    body({
      hip: [0.6, 0],
      pitch: mix(25, -20, k),
      spine: mix(8, -4, k),
      fist: 25,
      arm: CROSSED,
      leg: (s) => ({ ankle: [sg(s) * 0.12, 0.25, 0.53], pole: [0, 1, 0.4], foot: -28, yaw: 4 }),
      more: { curl: 0.35 },
    }),

  // ================= Schultern =================
  'incline-reverse-fly': (k) =>
    prone(50, (s, p) => {
      const { shoulder } = trunk(p);
      const f = rad(mix(4, 84, k));
      const r = L.arm * 0.955;
      return {
        hand: [sg(s) * (L.shoulderX + Math.sin(f) * r), shoulder[0] - Math.cos(f) * r, shoulder[1] + mix(0.02, 0.05, k)],
        space: 'world',
        pole: [sg(s) * Math.cos(f), Math.sin(f), -0.45],
        grip: [0, 0.25, 1],
      };
    }),
  'pike-push-up': (k) => {
    const e = Math.pow(k, 1.2);
    const foot = mix(38, 52, e);
    const b = tilt([-ANKLE_Y, 0.13], foot);
    const ankle: YZ = [0.004 - b[0], -0.42 - b[1]];
    const lean = mix(25, 40, e);
    const leg = (L.thigh + L.shin) * 0.992;
    const hip: YZ = [ankle[0] + Math.cos(rad(lean)) * leg, ankle[1] + Math.sin(rad(lean)) * leg];
    const pitch = mix(146, 149, e);
    const p = body({
      hip,
      pitch,
      fist: 10,
      arm: noArm,
      leg: (s) => ({ ankle: [sg(s) * 0.11, ankle[0], ankle[1]], pole: [0, 0.1, 1], foot, yaw: 0, toe: Math.min(65, foot) }),
      more: { chin: 10 },
    });
    return withArms(p, (s) => ({ ...palm(s, 0.27, 0.45, [0.8, 0.3, -0.7]), hand: [sg(s) * 0.27, 0.036, 0.45] }));
  },

  // ================= Nacken =================
  'barbell-shrug': shrugPose(0.25, 0.15, OVER),
  'smith-shrug': shrugPose(0.25, 0.15, OVER),
  'trap-bar-shrug': shrugPose(0.29, 0.03, () => [0, 0, 1], 2),

  // ================= Arme =================
  'behind-back-wrist-curl': (k) => {
    const p = body({ hip: [HIP_Y - 0.004, 0], pitch: 2, arm: noArm, leg: (s) => flat(s, 0.13, 0, 8), more: { wristDev: false } });
    const { shoulder } = trunk(p);
    const f = mix(-32, 58, k);
    const d: YZ = [-0.972, -0.235]; // Unterarm: nach unten, leicht nach hinten
    const nn: YZ = [0.235, -0.972]; // Handfläche zeigt nach hinten
    const arm = (s: S): Arm3 => {
      const e: YZ = [shoulder[0] - 0.254, shoulder[1] - 0.05];
      const fore = L.foreGrip - 0.104;
      const w: YZ = [e[0] + d[0] * fore, e[1] + d[1] * fore];
      const c = Math.cos(rad(f));
      const q = Math.sin(rad(f));
      const g = (i: 0 | 1) => w[i] + 0.1 * (d[i] * c + nn[i] * q) + 0.028 * (nn[i] * c - d[i] * q);
      return {
        hand: [sg(s) * 0.225, g(0), g(1)],
        elbow: [sg(s) * 0.215, e[0], e[1]],
        space: 'world',
        pole: at(s, [0.3, 0, -1]),
        grip: OVER(s),
        wristExt: -f,
      };
    };
    return withArms(p, arm);
  },
  'cross-cable-triceps': (k) => {
    const p = body({ hip: [HIP_Y - 0.004, -0.02], pitch: 6, arm: noArm, leg: (s) => flat(s, 0.14, 0, 8) });
    // Oberarm bleibt leicht abgespreizt stehen, der Unterarm streckt nach unten-außen
    const e: V3 = [0.255, -0.247, 0.035];
    const a = rad(mix(-122, 5, k)); // Winkel des Unterarms zur Senkrechten, in der Ebene quer vor dem Körper
    return withArms(p, (s) => ({
      hand: [sg(s) * (e[0] + Math.sin(a) * L.foreGrip * (a < 0 ? 0.6 : 1)), e[1] - Math.cos(a) * L.foreGrip, e[2] + mix(0.27, 0.09, k) - sg(s) * mix(0.06, 0, part(k, 0.45, 1))],
      elbow: at(s, e),
      pole: at(s, [0.2, -0.2, -1]),
      grip: [0, mix(0.7, 0, k), 1],
    }));
  },

  // ================= Beine =================
  'pendulum-squat': pendulumSquat,
  'reverse-lunge': (k) => {
    const step = part(k, 0, 0.62);
    const low = part(k, 0.12, 1);
    const zF = 0.2;
    const foot = mix(0, 62, part(k, 0.05, 0.6));
    const p = body({
      hip: [mix(HIP_Y - 0.012, 0.555, low), mix(0.12, -0.05, low)],
      pitch: mix(1, 8, low),
      arm: noArm,
      leg: (s) => (s === 'R' ? flat('R', 0.12, zF, 5) : lungeLeg('L', mix(zF + 0.13, -0.42, step), Math.sin(Math.PI * step) * 0.07, foot)),
    });
    return withHang(p);
  },
  'walking-lunge': (k) => {
    // Endlos auf der Stelle: Der Boden läuft nach hinten, wie auf dem Laufband. Halber Zyklus je Bein.
    const D = 0.72; // Schrittlänge
    const h = k * 2;
    const i = Math.floor(h) % 2;
    const u = h - Math.floor(h); // 0 tief → 0,5 hoch, hinteres Bein schwingt vor → 1 tief
    const front: S = i === 0 ? 'R' : 'L';
    const c = (1 + Math.cos(2 * Math.PI * u)) / 2; // 1 tief, 0 oben
    const y = mix(HIP_Y - 0.03, 0.555, Math.pow(c, 0.85));
    const dz = -D * u; // Boden wandert
    const zF = 0.31;
    const sw = part(u, 0.12, 0.9);
    const p = body({
      hip: [y, 0.05],
      pitch: mix(3, 7, c),
      arm: noArm,
      leg: (s) => {
        if (s === front) {
          // Standbein: flach, dann rollt es über den Ballen ab
          const foot = mix(0, 60, part(u, 0.5, 1));
          return { ...lungeLeg(s, zF + 0.13 + dz, 0, foot), pole: at(s, [0.08, 0, 1]) };
        }
        // bleibt noch kurz stehen (wandert mit dem Boden), schwingt dann nach vorne
        const foot = mix(60, 0, part(u, 0.3, 0.92));
        const z = mix(zF + 0.13 - D * (1 + Math.min(u, 0.2)), zF + 0.13, sw);
        return { ...lungeLeg(s, z, Math.sin(Math.PI * sw) * 0.13, foot), pole: at(s, [0.08, 0, 1]) };
      },
    });
    return withHang(p);
  },
  'curtsy-lunge': (k) => {
    const step = part(k, 0, 0.62);
    const low = part(k, 0.12, 1);
    const foot = mix(0, 60, part(k, 0.05, 0.6));
    const p = body({
      hip: [mix(HIP_Y - 0.006, 0.57, low), mix(0, -0.12, low)],
      pitch: mix(1, 16, low),
      arm: (s) => ({ hand: [sg(s) * 0.06, 0.33, 0.27], space: 'chest', pole: at(s, [0.3, -1, 0.3]), grip: THUMB_BACK }),
      leg: (s) =>
        s === 'R'
          ? flat('R', 0.11, 0, 10, [0.12, 0, 1])
          : {
              ...lungeLeg('L', mix(0.13, -0.42, step), Math.sin(Math.PI * step) * 0.06, foot),
              ankle: [mix(0.11, -0.33, step), lungeLeg('L', 0, Math.sin(Math.PI * step) * 0.06, foot).ankle[1], lungeLeg('L', mix(0.13, -0.42, step), 0, foot).ankle[2]],
              pole: [mix(0.05, 0.35, step), -0.3, 1],
            },
      more: { wristDev: false },
    });
    return { ...p, pelvis: [mix(0, -0.05, low), p.pelvis[1], p.pelvis[2]] };
  },
  'cossack-squat': (k) => {
    const low = smooth(k);
    const w = 0.56;
    const p = body({
      hip: [mix(0.8, 0.4, low), mix(0, -0.16, low)],
      pitch: mix(2, 38, low),
      fist: 40,
      arm: noArm,
      leg: (s) =>
        s === 'R'
          ? { ankle: [-w, ANKLE_Y + 0.003, 0], pole: at('R', [0.55, 0.1, 1]), foot: 0, yaw: 24 }
          : { ankle: [w, ANKLE_Y + 0.003 + mix(0, 0.004, low), 0], pole: [0.1, 0.2, 1], foot: mix(0, -52, part(k, 0.3, 1)), yaw: mix(24, 6, low) },
    });
    const q: P3 = { ...p, pelvis: [mix(0, -0.4, low), p.pelvis[1], p.pelvis[2]] };
    return withArms(q, (s) => ({
      hand: [sg(s) * 0.045, SH_IN_CHEST[0] - 0.05, SH_IN_CHEST[1] + mix(0.26, 0.36, low)],
      space: 'chest',
      pole: at(s, [1, -0.8, 0]),
      poleInSpace: true,
      grip: [0, 1, 0.2],
    }));
  },
  'wall-sit': (k) => {
    const y = mix(0.86, 0.505, k);
    const p = body({ hip: [y, 0], pitch: 0, fist: 15, arm: noArm, leg: (s) => flat(s, 0.13, L.thigh + 0.01, 5, [0.06, 0.2, 1]), more: { wristDev: false } });
    return withArms(p, (s) => freeArm(s, [0.085, -0.6, 0.06], [0.3, 0, -1], [0, 0, 1]));
  },
  'jump-squat': (k) => {
    const free = (h: V3, pole: V3, grip?: V3) => (p: P3) => ({ ...withArms(p, (s) => freeArm(s, h, pole, grip)), fist: 25 });
    const back: V3 = [0.4, 0, -1];
    const fwd: V3 = [0.5, -1, 0];
    const tall = free([0.05, -0.6, 0.06], back)(stance(180, 180, 180, 0.17, 14));
    const low = free([0.02, -0.16, 0.5], fwd, [0, 1, 0])(stance(150, 262, 146, 0.17, 14));
    const off = free([0.06, -0.52, -0.22], back)(shift(stance(176, 184, 178, 0.17, 14), 0.05, 0.03));
    for (const s of ['R', 'L'] as const) off[s] = { ...off[s], leg: onToes(s, 0.17, 0.13, 45) };
    const air = free([0.06, -0.5, -0.24], back)(shift(stance(180, 180, 180, 0.17, 14), 0.27, 0.03));
    for (const s of ['R', 'L'] as const) air[s] = { ...air[s], leg: { ...air[s].leg, foot: 52, ankle: [sg(s) * 0.17, 0.37, -0.005] } };
    const land = free([0.07, -0.54, 0.1], back)(shift(stance(172, 200, 170, 0.17, 14), 0.02, 0));
    for (const s of ['R', 'L'] as const) land[s] = { ...land[s], leg: onToes(s, 0.17, 0.13, 14) };
    return phases(k, [
      [0, tall],
      [0.28, low],
      [0.32, low],
      [0.5, off],
      [0.62, air],
      [0.74, land],
      [0.86, free([0.03, -0.3, 0.42], fwd, [0, 1, 0])(stance(162, 226, 160, 0.17, 14))],
      [1, tall],
    ]);
  },
  'pistol-squat': (k) => {
    const low = smooth(k);
    const hip: YZ = [mix(HIP_Y - 0.01, 0.34, low), mix(0, -0.17, low)];
    const lift = part(k, 0, 0.45);
    const an = go(hip, mix(mix(6, 38, lift), 85, part(k, 0.3, 1)), (L.thigh + L.shin) * 0.975);
    const p = body({
      hip,
      pitch: mix(1, 36, low),
      spine: mix(0, 14, low),
      fist: 15,
      arm: noArm,
      leg: (s) =>
        s === 'R'
          ? flat('R', mix(0.09, 0.05, low), 0, 6, [0.12, 0, 1])
          : { ankle: [0.11, Math.max(0.09, an[0]), an[1]], pole: [0, 1, mix(1, 0.2, low)], foot: mix(0, -62, part(k, 0.05, 0.8)), yaw: 0 },
      more: { wristDev: false },
    });
    const { shoulder } = trunk(p);
    return withArms(p, (s) => ({
      hand: [sg(s) * mix(0.25, 0.12, part(k, 0, 0.7)), shoulder[0] - mix(0.6, 0.0, part(k, 0, 0.7)), shoulder[1] + mix(0.08, 0.6, part(k, 0, 0.7))],
      space: 'world',
      pole: at(s, [0.6, -1, -0.2]),
      grip: [0, 0.6, 0.8],
    }));
  },
  'reverse-nordic': (k) => fromKnee([0.085, 0], mix(0, -46, k), [0.075, -L.shin], 170, CROSSED),
  // ================= Gesäß, Abduktoren, Adduktoren =================
  'donkey-kick': (k) => {
    const th = mix(0, -88, k);
    return allFours((hip) => legAt('R', hip, th, th - mix(90, 82, k), 0.1, mix(80, 20, k)), mix(0, 5, k));
  },
  'fire-hydrant': (k) => {
    const p = allFours(null);
    const o = rad(mix(0, 66, k));
    const { hip } = trunk(p);
    const kn: V3 = [-(L.hipX + Math.sin(o) * L.thigh), hip[0] - Math.cos(o) * L.thigh, hip[1]];
    return {
      ...p,
      pelvis: [mix(0, 0.035, k), p.pelvis[1], p.pelvis[2]],
      R: { ...p.R, leg: { ankle: [kn[0] + 0.035 * k, kn[1] + 0.02, kn[2] - L.shin * 0.99], pole: [-Math.sin(o), -Math.cos(o), 0], foot: 170 } },
    };
  },
  'copenhagen-plank': (k) => {
    // Seitstütz auf dem linken Unterarm; der rechte (obere) Fuß liegt auf der Bank, das linke Bein kommt von unten dazu
    const shY = 0.475;
    const ex = 0.45;
    const hy = mix(0.3, 0.475, k);
    const t = Math.sqrt(0.47 ** 2 - (shY - hy) ** 2);
    const hx = ex - t;
    const roll = -(90 - (Math.atan2(shY - hy, t) * 180) / Math.PI);
    const o = pelvisPos([0, 0], 0);
    const c = rad(roll);
    const top = COPENHAGEN.top + 0.05;
    const axR = -0.43;
    const p = body({
      hip: [hy, 0],
      pitch: 0,
      fist: 10,
      arm: noArm,
      leg: (s) => (s === 'R' ? { ankle: [axR, top, -0.01], pole: [0, 0, 1], foot: null } : { ankle: [axR, mix(0.11, top - 0.19, k), 0.03], pole: [0, 0, 1], foot: null }),
    });
    return {
      ...p,
      pelvis: [hx - Math.sin(c) * o[1], hy + Math.cos(c) * o[1], o[2]],
      roll,
      L: { ...p.L, arm: { hand: [ex + 0.05, 0.05, 0.36], elbow: [ex, 0.045, 0.02], space: 'world', pole: [0.2, 0, -1], grip: null } },
      R: { ...p.R, arm: { ...HAND_ON_HIP('R'), hand: [-0.175, 0.075, 0.07] } },
    };
  },
  'band-walk': (k) => {
    // ein Schritt nach rechts: rechtes Bein weit, linkes nachziehen
    const a = part(k, 0, 0.55);
    const c = part(k, 0.45, 1);
    const step = 0.34;
    const p = body({
      hip: [0.845, -0.1],
      pitch: 26,
      fist: 45,
      arm: (s) => ({ hand: [sg(s) * 0.05, SH_IN_CHEST[0] - 0.12, SH_IN_CHEST[1] + 0.27], space: 'chest', pole: at(s, [0.8, -1, 0]), poleInSpace: true, grip: [0, 1, 0.2] }),
      leg: (s) => {
        const u = s === 'R' ? a : c;
        return { ankle: [sg(s) * 0.15 - step * u, ANKLE_Y + 0.003 + Math.sin(Math.PI * u) * 0.05, 0], pole: at(s, [0.16, 0, 1]), foot: 0, yaw: 6 };
      },
    });
    return { ...p, pelvis: [-step * smooth(k), p.pelvis[1], p.pelvis[2]] };
  },
  'hip-thrust-machine': (k) => {
    // Schulterblätter lehnen am Polster, das Becken schwenkt darum
    const pitch = mix(-50, -90, k);
    const sh = trunk({ pelvis: [0, 0, 0], pitch, spine: 0 }).shoulder;
    const p = body({
      hip: [0, 0],
      pitch,
      arm: (s) => ({ hand: [sg(s) * 0.26, 0.05, 0.13], space: 'pelvis', pole: at(s, [0.75, 0.2, -0.6]), grip: at(s, [-1, 0, 0]) }),
      leg: (s) => ({ ankle: [sg(s) * 0.17, 0.125, 0.45], pole: at(s, [0.2, 1, 0.3]), foot: -14, yaw: 12 }),
      more: { chin: mix(0, 32, k) },
    });
    return { ...p, pelvis: [0, 0.56 - sh[0], -0.43 - sh[1]] };
  },

  // ================= Waden =================
  'donkey-calf-raise': (k) => {
    const foot = mix(-20, 40, k);
    const b = tilt([-ANKLE_Y, 0.13], foot);
    const ankle: YZ = [0.132 - b[0], 0.13 - b[1]];
    const hip: YZ = [ankle[0] + (L.thigh + L.shin) * 0.994, ankle[1] - 0.045];
    const p = body({
      hip,
      pitch: 84,
      arm: noArm,
      leg: (s) => ({ ankle: [sg(s) * 0.12, ankle[0], ankle[1]], pole: [0, 0, 1], foot, yaw: 3, toe: Math.max(0, foot) }),
      more: { chin: -16 },
    });
    // Unterarme liegen auf dem Polster: Ellenbogen bleiben dort, die Schultern heben sich nur wenig
    const { shoulder } = trunk(p);
    return withArms(p, (s) => ({
      hand: [sg(s) * 0.17, 0.79, 0.93],
      elbow: [sg(s) * 0.225, shoulder[0] - 0.24, shoulder[1] + 0.085],
      space: 'world',
      pole: at(s, [0.4, -1, -0.4]),
      grip: [0, 1, 0.2],
    }));
  },
  'jump-rope': (k) => {
    // zwei Sprünge je Runde; das Seil läuft unter den Füßen durch, wenn sie in der Luft sind
    const t = (k * 2) % 1;
    const air = Math.max(0, Math.cos(2 * Math.PI * t)); // Seil unten bei t = 0
    const dip = Math.max(0, -Math.cos(2 * Math.PI * t));
    const y = ROPE_JUMP * air;
    const foot = 16 + 16 * air;
    const b = tilt([-ANKLE_Y, 0.13], foot);
    const w = 2 * Math.PI * t;
    return body({
      hip: [HIP_Y + 0.02 + y - 0.045 * dip, 0],
      pitch: 4,
      arm: (s) => ({
        hand: [sg(s) * (0.4 + 0.0 * dip), -0.4 - Math.cos(w) * 0.022 + 0.01 * dip, 0.17 - Math.sin(w) * 0.022],
        elbow: at(s, [0.25, -0.25, -0.05]),
        pole: at(s, [0.3, 0, -1]),
        grip: at(s, [1, 0.15, 0.1]),
      }),
      leg: (s) => ({ ankle: [sg(s) * 0.09, 0.004 + y - b[0], 0.1 - b[1]], pole: [0.05 * sg(s), 0, 1], foot, yaw: 3, toe: foot * (1 - air) }),
    });
  },

  // ================= Ganzkörper und Cardio =================
  'medball-slam': (k) => {
    const hold = (h: V3, pole: V3, grip: V3) => (p: P3) => ({ ...withArms(p, (s) => freeArm(s, [BALL_X - L.shoulderX + h[0], h[1], h[2]], pole, grip)), fist: 25 });
    const over = hold([0, 0.53, 0.16], [0.9, 0, 0.7], [0, 0, -1])(shift(stance(183, 180, 180, 0.17, 12), 0.05, 0.0));
    for (const s of ['R', 'L'] as const) over[s] = { ...over[s], leg: onToes(s, 0.17, 0.13, 26) };
    const front = hold([0, 0.08, 0.56], [0.9, -0.5, 0], [0, 1, 0])(stance(168, 196, 172, 0.17, 12));
    const drop = hold([0, -0.42, 0.42], [1, -0.4, -0.2], [0, 0.6, 0.8])(stance(136, 236, 160, 0.17, 12));
    const after = hold([0, -0.55, 0.26], [1, 0, -0.5], [0, 0, 1])(stance(126, 246, 158, 0.17, 12));
    const lowBody = body({
      hip: [0.45, -0.24],
      pitch: 62,
      spine: 8,
      fist: 25,
      arm: noArm,
      leg: (s) => flat(s, 0.25, 0, 34, [1, 0.1, 0.9]),
    });
    const sl = trunk(lowBody).shoulder;
    const low = hold([0, 0.125 - sl[0], SLAM.floorZ - sl[1]], [1, 0.1, -0.5], [0, 0, 1])(lowBody);
    const chest = hold([0, -0.2, 0.3], [0.8, -1, 0], [0, 1, 0.2])(stance(174, 192, 174, 0.17, 12));
    return phases(k, [
      [0, over],
      [0.09, front],
      [SLAM.release, drop],
      [0.26, after],
      [SLAM.pick, low],
      [0.5, low],
      [0.74, chest],
      [0.93, over],
      [1, over],
    ]);
  },
  'wall-ball': (k) => {
    const hold = (h: V3, pole: V3, grip: V3) => (p: P3) => ({ ...withArms(p, (s) => freeArm(s, [BALL_X - L.shoulderX + h[0], h[1], h[2]], pole, grip)), fist: 25 });
    const chest: [V3, V3, V3] = [
      [0, -0.08, 0.27],
      [0.8, -1, 0],
      [0, 1, -0.2],
    ];
    const tall = hold(...chest)(stance(178, 184, 178, 0.18, 14));
    const low = hold(...chest)(stance(158, 264, 144, 0.18, 14));
    const up = hold([0, 0.5, 0.26], [0.9, -0.2, 0.5], [0, 0.5, -1])(shift(stance(181, 180, 180, 0.18, 14), 0.06, 0.02));
    for (const s of ['R', 'L'] as const) up[s] = { ...up[s], leg: onToes(s, 0.18, 0.13, 32) };
    const wait = hold([0.03, 0.42, 0.34], [0.9, -0.4, 0.4], [0, 0.7, -0.8])(stance(180, 180, 180, 0.18, 14));
    return phases(k, [
      [0, tall],
      [0.24, low],
      [WALL_BALL.release, up],
      [0.6, wait],
      [WALL_BALL.catch, wait],
      [1, tall],
    ]);
  },
  'jumping-jacks': (k) => {
    const c = (1 - Math.cos(2 * Math.PI * k)) / 2;
    const hop = Math.sin(2 * Math.PI * k) ** 2 * 0.06;
    const x = mix(0.09, 0.36, c);
    const leg = (L.thigh + L.shin) * mix(0.992, 0.985, c);
    const foot = 14 + 220 * hop;
    const b = tilt([-ANKLE_Y, 0.13], foot);
    const ay = 0.004 + hop - b[0];
    const hip: YZ = [ay + Math.sqrt(leg * leg - (x - L.hipX) ** 2), 0];
    const a = rad(mix(11, 163, c));
    const r = L.arm * 0.975;
    return body({
      hip,
      pitch: 3,
      fist: 12,
      arm: (s) => ({ hand: [sg(s) * (L.shoulderX + Math.sin(a) * r), -Math.cos(a) * r, 0.05], pole: at(s, [0, 0, -1]), grip: at(s, [Math.cos(a), Math.sin(a), 0.9 * (1 - c)]) }),
      leg: (s) => ({ ankle: [sg(s) * x, ay, 0.05 - b[1] + 0.05], pole: at(s, [0.15, 0, 1]), foot, yaw: mix(4, 14, c), toe: Math.min(foot, 40) * (1 - hop / 0.06) }),
    });
  },
  'high-knees': (k) => {
    const lift = (s: S) => {
      const t = (k + (s === 'R' ? 0 : 0.5)) % 1;
      return t < 0.5 ? Math.sin(2 * Math.PI * t) ** 2 : 0;
    };
    const base = onToes('R', 0.1, 0.13, 18);
    const hop = 0.03 * (1 - Math.max(lift('R'), lift('L')));
    const hip: YZ = [base.ankle[1] + (L.thigh + L.shin) * 0.988 + hop, base.ankle[2] + 0.01];
    const swing = Math.sin(2 * Math.PI * k); // + = rechtes Knie oben, linker Arm vorne
    return body({
      hip,
      pitch: 5,
      fist: 60,
      arm: (s) => {
        const a = rad((s === 'R' ? -1 : 1) * swing * 34 + 2);
        const e: YZ = [-Math.cos(a) * 0.255, Math.sin(a) * 0.255];
        const f = a + rad(92);
        return {
          hand: at(s, [L.shoulderX + 0.045, e[0] - Math.cos(f) * L.foreGrip, e[1] + Math.sin(f) * L.foreGrip]),
          elbow: at(s, [L.shoulderX + 0.055, e[0], e[1]]),
          pole: [0, 0, -1],
          grip: [0, 1, 0.4],
        };
      },
      leg: (s) => {
        const u = lift(s);
        const th = mix(4, 98, u);
        const an = go(go(hip, th, L.thigh), th - mix(9, 98, u), L.shin);
        const m = rad(th);
        return {
          ankle: [sg(s) * 0.1, Math.max(an[0], base.ankle[1] + hop), an[1]],
          pole: [0, Math.sin(m), Math.cos(m)],
          foot: mix(18 + 200 * hop, 12, u),
          yaw: 3,
          toe: Math.max(0, 18 * (1 - u * 3)),
        };
      },
    });
  },
  'battle-ropes': (k) => {
    const w = 2 * Math.PI * k;
    const bounce = 0.012 * Math.cos(2 * w);
    const p = stance(158, 236, 158, 0.21, 14);
    return {
      ...withArms({ ...p, pelvis: [0, p.pelvis[1] + bounce, p.pelvis[2]] }, (s) => {
        const q = s === 'R' ? w : w + Math.PI;
        return { hand: [sg(s) * 0.2, -0.24 + 0.17 * Math.sin(q), 0.47 - 0.05 * Math.abs(Math.sin(q))], pole: at(s, [0.5, -1, -0.5]), grip: at(s, [-0.25, 0.9, 0.2]) };
      }),
      fist: 80,
    };
  },
  'ski-erg': (k) => {
    const g = (s: S) => at(s, [-1, 0, 0]);
    const arm = (p: P3, h: V3, pole: V3): P3 => withArms(p, (s) => ({ hand: [sg(s) * h[0], h[1], h[2]], pole: at(s, pole), grip: g(s) }));
    const top = arm(shift(stance(176, 184, 178, 0.12, 6), 0.0, 0), [0.17, 0.5, 0.34], [0.7, -0.3, 0.6]);
    const mid1 = arm(stance(158, 200, 172, 0.12, 6), [0.19, 0.1, 0.4], [0.8, -0.6, 0]);
    const pull = arm(stance(142, 214, 166, 0.12, 6), [0.21, -0.26, 0.28], [0.7, -0.3, -0.8]);
    const low = arm(stance(130, 222, 164, 0.12, 6), [0.25, -0.61, -0.06], [0.4, 0, -1]);
    const back = arm(stance(156, 200, 172, 0.12, 6), [0.21, -0.2, 0.46], [0.7, -0.7, -0.3]);
    return phases(k, [
      [0, top],
      [0.14, mid1],
      [0.27, pull],
      [0.42, low],
      [0.72, back],
      [1, top],
    ]);
  },

  // ================= Bauch =================
  'flutter-kicks': (k) => {
    const c = Math.cos(2 * Math.PI * k);
    const p = body({
      hip: LYING,
      pitch: -90,
      spine: 14,
      fist: 12,
      arm: noArm,
      leg: (s) => {
        const a = 106 + (s === 'R' ? c : -c) * 11;
        return legAt(s, LYING, a + 1, a - 2, 0.1, 40);
      },
      more: { curl: 0.7, chin: 14 },
    });
    return withArms(p, (s) => ({ hand: [sg(s) * 0.27, 0.04, 0.12], space: 'world', pole: at(s, [0.7, -0.6, 0]), grip: at(s, [-1, 0, 0]) }));
  },
  'heel-taps': (k) => {
    const c = 1 - 2 * smooth(k); // +1 rechts
    const p = body({
      hip: LYING,
      pitch: -90,
      spine: 24,
      fist: 10,
      arm: noArm,
      leg: (s) => ({ ...crookLeg(s), ankle: [sg(s) * 0.16, ANKLE_Y + 0.02, 0.47] }),
      more: { curl: 0.7, chin: 14, side: 15 * c },
    });
    return withArms(p, (s) => {
      const u = (1 + (s === 'R' ? c : -c)) / 2;
      return { hand: [sg(s) * mix(0.34, 0.27, u), mix(0.16, 0.12, u), mix(0.21, 0.37, u)], space: 'world', pole: at(s, [0.8, -0.5, 0]), grip: at(s, [0, 0.8, 0.3]) };
    });
  },
  'plank-shoulder-tap': (k) => {
    const p0 = body({ hip: [0.4, 0], pitch: 80, fist: 10, arm: noArm, leg: (s) => flat(s, 0.1, 0) });
    const p = bodyLine({ ball: -0.7, shoulder: [0.57, 0.57], x: 0.23 })(p0, 0);
    const z = trunk(p).shoulder[1] + 0.03;
    const down = (s: S) => palm(s, 0.2, z, [0.3, 0.1, -1]);
    // erste Hälfte rechte Hand, zweite Hälfte linke Hand an die Gegenschulter
    const lift = (s: S) => {
      const t = s === 'R' ? k * 2 : k * 2 - 1;
      return t <= 0 || t >= 1 ? 0 : Math.sin(Math.PI * t) ** 2;
    };
    const arm = (s: S): Arm3 => {
      const u = lift(s);
      const d = down(s);
      const { shoulder } = trunk(p);
      const tap: V3 = [-sg(s) * 0.13, shoulder[0] - 0.185, shoulder[1] + 0.02];
      return {
        ...d,
        hand: [mix(d.hand[0], tap[0], u), mix(d.hand[1], tap[1], u), mix(d.hand[2], tap[2], u) - Math.sin(Math.PI * u) * 0.04],
        wristExt: mix(105, 4, u),
        pole: at(s, [mix(0.3, 0.1, u), mix(0.1, -1, u), mix(-1, -0.4, u)]),
        grip: at(s, [mix(-1, 0, u), 0, u]),
      };
    };
    // Gewicht wandert ein wenig zur stützenden Seite
    const sway = (lift('R') - lift('L')) * 0.025;
    return { ...p, pelvis: [sway, p.pelvis[1], p.pelvis[2]], R: { ...p.R, arm: arm('R') }, L: { ...p.L, arm: arm('L') } };
  },
  'bench-knee-tuck': (k) => {
    const hip: YZ = [0.56, 0.08];
    const p = body({
      hip,
      pitch: mix(-44, -22, k),
      spine: mix(8, 24, k),
      fist: 45,
      arm: noArm,
      leg: (s) => legAt(s, hip, mix(96, 146, k), mix(88, 52, k), 0.08, 30),
      more: { chin: 6 },
    });
    return withArms(p, (s) => ({ hand: [sg(s) * 0.175, 0.475, -0.2], space: 'world', pole: at(s, [0.6, 0, -1]), grip: at(s, [0, 0.2, 1]) }));
  },
  'low-woodchopper': (k) => {
    const e = smooth(k);
    const p = body({
      hip: [mix(0.84, 0.925, e), mix(-0.07, 0, e)],
      pitch: mix(20, 0, e),
      fist: 75,
      arm: noArm,
      leg: (s) => flat(s, 0.22, 0, 16),
      more: { twist: mix(-42, 42, e), wristDev: false },
    });
    const a = rad(mix(46, 126, e));
    return withArms(p, (s) => ({
      hand: [sg(s) * 0.033, SH_IN_CHEST[0] - Math.cos(a) * 0.575, SH_IN_CHEST[1] + Math.sin(a) * 0.575],
      space: 'chest',
      pole: at(s, [1, -0.8, -0.2]),
      poleInSpace: true,
      grip: [0, 1, 0],
    }));
  },
  'ball-leg-curl': (k) => {
    const theta = mix(23, 46.2, k);
    const pitch = -(90 + theta);
    const sh = trunk({ pelvis: [0, 0, 0], pitch, spine: 0 }).shoulder;
    const pelvis: V3 = [0, mix(0.137, 0.168, k) - sh[0], -0.52 - sh[1]];
    const { hip } = trunk({ pelvis, pitch, spine: 0 });
    const p = body({
      hip,
      pitch,
      fist: 12,
      arm: noArm,
      leg: (s) => ({ ankle: [sg(s) * 0.1, BALL.r * 2 + 0.082 - 0.018 * (2 * k - 1) ** 2, mix(0.73, 0.34, k)], pole: [0, 1, 0.1], foot: mix(-52, -12, k), yaw: 4 }),
      more: { chin: mix(32, 50, k) },
    });
    return withArms(p, (s) => ({ hand: [sg(s) * 0.42, 0.055, -0.06], space: 'world', pole: at(s, [0.9, -0.35, 0]), grip: at(s, [-1, 0, 0.5]) }));
  },
};

/** Hände links und rechts am Medizinball: Abstand zur Körpermitte (m) */
const BALL_X = MEDBALL_R + 0.012;
/** Medball Slam: Zeitpunkte und Stelle am Boden */
export const SLAM = { release: 0.17, floor: 0.215, pick: 0.42, floorZ: 0.4 };
/** Wall Ball: Abwurf, Fangen, Wand (z) und Zielhöhe */
export const WALL_BALL = { release: 0.42, catch: 0.86, z: 0.78, target: 2.35 };
/** Sprunghöhe beim Seilspringen (m) */
export const ROPE_JUMP = 0.06;
/** Air Bike: so weit schwingen die Griffe vor und zurück (m) */
export const AIR_BIKE = { swing: 0.13 };
/** Bankhöhe beim Copenhagen Plank (m) */
export const COPENHAGEN = { top: 0.42 };
/** Vierfüßlerstand: Hände unter den Schultern, Knie unter der Hüfte; `leg` ersetzt das rechte Bein */
function allFours(leg: ((hip: YZ) => Leg3) | null, spine = 0): P3 {
  const hip: YZ = [0.5, 0];
  const p = body({
    hip,
    pitch: 79 + spine * 0.3,
    spine: -spine,
    fist: 10,
    arm: noArm,
    leg: (s) => (s === 'R' && leg ? leg(hip) : legAt(s, hip, 0, -90, 0.1, 80)),
    more: { chin: -14 },
  });
  const z = trunk(p).shoulder[1] + 0.02;
  return withArms(p, (s) => palm(s, 0.2, z, [0.3, 0, -1]));
}

/** Gymnastikball unter den Fersen: Halbmesser und Lage bei k (rollt mit, halb so weit wie die Fersen) */
export const BALL = { r: 0.275, z: (k: number) => mix(0.62, 0.62 - 0.195, k) };

/** Hantel hängt senkrecht zwischen den Beinen (Sumo-Kniebeuge, Kreuzheben mit der Kettlebell) */
const centerHang = (z: number, gap = 0.055): Adjust => hangingBar({ x: gap, z });

/** Multipresse: die Stange läuft genau senkrecht (`y` von/bis, feste Tiefe `z`), Unterarme darunter */
const guidedPress =
  (x: number, z: number, y: YZ, pole: V3): Adjust =>
  (p, k) =>
    withArms(p, (s) => ({ hand: [sg(s) * x, mix(y[0], y[1], k), z], space: 'world', pole: at(s, pole), grip: OVER(s) }));

export function studioCfg(C: Record<string, Cfg>): Record<string, Cfg> {
  return {
    // Brust
    'smith-bench-press': { ...C.bench, adjust: guidedPress(0.36, -0.13, [0.785, 1.23], [1, -0.75, 0.6]) },
    'smith-incline-press': { ...C['incline-bench'], adjust: guidedPress(0.36, -0.04, [1.04, 1.58], [1, -0.75, 0.2]) },
    'incline-cable-fly': { ...C['db-incline-fly'] },
    'knee-push-up': { az: 60 },
    'db-squeeze-press': {
      ...C.bench,
      grip: THUMB_BACK,
      arms: { start: { elbow: [0.8, -0.6, -0.6], hand: [-0.122, -0.12, 0.2] }, end: { elbow: [0.8, -0.6, -0.4], hand: [-0.122, -0.01, 0.59] }, space: 'chest' },
    },
    // Rücken
    'db-bent-over-row': { ...C['barbell-row'], grip: 'neutral', adjust: rowTo({ x: [0.22, 0.23], end: [-0.31, 0.04], pole: [0.25, 0.6, -1] }) },
    'renegade-row': { ...only(), az: -60 },
    superman: { az: 65 },
    'back-extension-machine': { az: 65 },
    'kettlebell-deadlift': { ...C.deadlift, footX: 0.23, toeOut: 20, kneeOut: 0.35, adjust: centerHang(0.24) },
    // Schultern
    'incline-reverse-fly': { az: 150, el: 20 },
    'single-arm-db-press': { ...C['db-standing-shoulder-press'], ...only({ hand: [0.26, -0.24, 0.06], pole: [1, 0, -0.8], grip: null }) },
    'pike-push-up': { az: 65 },
    // Nacken
    'barbell-shrug': { az: 160 },
    'smith-shrug': { az: 150 },
    'trap-bar-shrug': { az: 160 },
    // Arme
    'cable-reverse-curl': { ...C['cable-curl'], grip: 'over' },
    'behind-back-wrist-curl': { az: 130 },
    'cross-cable-triceps': { az: 155, calmArm: true },
    // Beine
    'pendulum-squat': { az: 55 },
    'reverse-lunge': { az: 60 },
    'walking-lunge': { az: 60, period: 3600, track: true },
    'curtsy-lunge': { az: 25 },
    'cossack-squat': { az: 15 },
    'wall-sit': { az: 55 },
    'jump-squat': { az: 45, period: 2900, track: true },
    'sumo-squat': { ...C['goblet-squat'], handsAt: undefined, grip: THUMB_BACK, fist: 60, footX: 0.38, toeOut: 38, kneeOut: 0.85, adjust: centerHang(0.24) },
    'pistol-squat': { az: 60 },
    'reverse-nordic': { az: 65 },
    'ball-leg-curl': { az: 65 },
    // Gesäß, Abduktoren, Adduktoren
    'hip-thrust-machine': { az: 60 },
    'single-leg-glute-bridge': {
      ...C['glute-bridge'],
      adjust: chain(C['glute-bridge'].adjust!, (p) => {
        const { hip } = trunk(p);
        const an = go(go(hip, 124, L.thigh), 120, L.shin);
        return { ...p, L: { ...p.L, leg: { ankle: [0.12, an[0], an[1]], pole: [0, 1, 0.5], foot: -60, yaw: 0 } } };
      }),
    },
    'donkey-kick': { az: -70 },
    'fire-hydrant': { az: -150, el: 20 },
    'copenhagen-plank': { az: 20 },
    'band-walk': { az: 20 },
    // Waden
    'donkey-calf-raise': { az: 120 },
    'db-calf-raise': { ...C['calf-raise'], handX: 0.25, elbowOut: 0, grip: 'neutral', fist: 80, az: 132 },
    'jump-rope': { az: 40, period: 1000, track: true, headroom: 0.2 },
    // Bauch
    'flutter-kicks': { az: 60, period: 900 },
    'heel-taps': { az: 50, el: 28 },
    'plank-shoulder-tap': { az: 55, period: 4600, track: true },
    'bench-knee-tuck': { az: 60 },
    'low-woodchopper': { az: 20 },
    // Ganzkörper und Cardio
    'assisted-dip': { ...C.dips, raise: 0.42 },
    'medball-slam': { az: 50, period: 4000, track: true },
    'wall-ball': { az: 125, period: 2700, track: true, headroom: 0.35 },
    'jumping-jacks': { az: 20, period: 1000, track: true },
    'high-knees': { az: 55, period: 700, track: true },
    'battle-ropes': { az: 50, period: 620 },
    'ski-erg': { az: 65, period: 2400, track: true },
    'air-bike': {
      ...C.bike,
      grip: [0, 1, 0.1],
      adjust: (p, k) => {
        // Hebel schwingen gegengleich zu den Pedalen
        const w = Math.sin(2 * Math.PI * k + 0.6) * AIR_BIKE.swing;
        const { shoulder } = trunk(p);
        return withArms(p, (s) => ({
          hand: [sg(s) * 0.25, shoulder[0] - 0.2, shoulder[1] + 0.43 + (s === 'R' ? -w : w)],
          space: 'world',
          pole: at(s, [0.6, -1, -0.3]),
          grip: [0, 1, 0.1],
        }));
      },
    },
    'suitcase-carry': { ...C['farmers-walk'], ...only({ hand: [0.26, -0.6, 0.05], pole: [0.3, 0, -1], grip: null }) },
  };
}
