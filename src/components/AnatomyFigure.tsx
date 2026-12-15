/**
 * Anatomische Figur (Seitenansicht, Blick nach rechts) aus Gelenkpositionen:
 * Gliedmaßen als verjüngte Körperformen, Muskeln als eigene Bäuche mit Kontur und Faserlinien.
 * Zielmuskel kräftig orange, mitarbeitende Muskeln gedämpft, abgewandte Körperseite dunkler (Tiefe).
 */
import type { Highlight, Joints } from '../domain/movement';

export type P = [number, number];

export const SKIN = { near: '#c7c7cc', nearShade: '#a1a1a8', far: '#5e5e64', line: '#2c2c2e' };
const MUSCLE = { far: '#55555b' };
export const ACCENT = { primary: '#d9594a', primaryLight: '#e98a7c', secondary: '#6b86d8' };

const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]];
const len = (v: P) => Math.hypot(v[0], v[1]) || 1;
const at = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** Einheitsnormale; front=+1 zeigt auf die anatomische Vorderseite */
const normal = (a: P, b: P, front: 1 | -1): P => {
  const d = sub(b, a);
  const l = len(d);
  return [(-d[1] / l) * -front, (d[0] / l) * -front];
};
const off = (p: P, n: P, k: number): P => [p[0] + n[0] * k, p[1] + n[1] * k];
export const path = (pts: P[]) => `M${pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('L')}Z`;

/** Breitenprofil: Start-, Mitte-, Endbreite mit weicher Wölbung bei `peak` */
export type Profile = { w0: number; wm: number; w1: number; peak?: number };
const width = (pr: Profile, t: number) => {
  const pk = pr.peak ?? 0.4;
  if (t <= pk) return pr.w0 + (pr.wm - pr.w0) * Math.sin(((t / pk) * Math.PI) / 2);
  return pr.wm + (pr.w1 - pr.wm) * (1 - Math.cos((((t - pk) / (1 - pk)) * Math.PI) / 2));
};

/** Umriss eines Segments: Vorder- und Rückseite können unterschiedlich gewölbt sein */
export function segment(a: P, b: P, front: 1 | -1, frontPr: Profile, backPr: Profile, steps = 14): P[] {
  const n = normal(a, b, front);
  const fs: P[] = [];
  const bs: P[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const c = at(a, b, t);
    fs.push(off(c, n, width(frontPr, t)));
    bs.push(off(c, n, -width(backPr, t)));
  }
  return [...fs, ...bs.reverse()];
}

/** Muskelbauch zwischen t1 und t2 auf einer Seite des Segments (zwischen Kontur und Innenlinie) */
function belly(a: P, b: P, front: 1 | -1, side: 1 | -1, pr: Profile, t1: number, t2: number, depth: number, steps = 12): { shape: P[]; fibers: [P, P][] } {
  const n = normal(a, b, front);
  const outer: P[] = [];
  const inner: P[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const t = t1 + (t2 - t1) * u;
    const c = at(a, b, t);
    const w = width(pr, t) - 0.8;
    const bulge = Math.sin(Math.PI * u);
    outer.push(off(c, n, side * (w + bulge * 1.2)));
    inner.push(off(c, n, side * (w - depth * Math.pow(bulge, 0.7))));
  }
  // Faserlinien in Längsrichtung
  const fibers: [P, P][] = [];
  for (const f of [0.35, 0.65]) {
    const p1 = at(a, b, t1 + (t2 - t1) * 0.2);
    const p2 = at(a, b, t1 + (t2 - t1) * 0.8);
    const w1 = width(pr, t1 + (t2 - t1) * 0.2) - depth * f * 0.8;
    const w2 = width(pr, t1 + (t2 - t1) * 0.8) - depth * f * 0.8;
    fibers.push([off(p1, n, side * w1), off(p2, n, side * w2)]);
  }
  return { shape: [...outer, ...inner.reverse()], fibers };
}

function Muscle({ m, role, far }: { m: { shape: P[]; fibers: [P, P][] }; role: 'primary' | 'secondary' | 'none'; far?: boolean }) {
  // nicht beteiligte Muskeln nur als feine Kontur – so bleibt der Blick beim arbeitenden Muskel
  if (role === 'none') return <path d={path(m.shape)} fill="none" stroke="rgba(0,0,0,0.16)" strokeWidth={0.6} strokeLinejoin="round" />;
  const fill = far ? MUSCLE.far : role === 'primary' ? 'url(#hl-primary)' : ACCENT.secondary;
  return (
    <g>
      <path
        d={path(m.shape)}
        fill={fill}
        stroke={role === 'primary' ? '#b33f10' : SKIN.line}
        strokeWidth={0.7}
        strokeLinejoin="round"
        filter={role === 'primary' ? 'url(#glow)' : undefined}
      />
      {!far && m.fibers.map(([p, q], i) => <line key={i} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke="rgba(80,20,0,0.35)" strokeWidth={0.6} strokeLinecap="round" />)}
    </g>
  );
}

// Breitenprofile (halbe Breiten, Vorder-/Rückseite)
const UPPER_ARM_F: Profile = { w0: 5.2, wm: 5.6, w1: 3.6, peak: 0.45 };
const UPPER_ARM_B: Profile = { w0: 5.4, wm: 5.4, w1: 3.8, peak: 0.35 };
const FOREARM_F: Profile = { w0: 4.2, wm: 4.6, w1: 2.6, peak: 0.25 };
const FOREARM_B: Profile = { w0: 4, wm: 4.2, w1: 2.5, peak: 0.2 };
const THIGH_F: Profile = { w0: 8.4, wm: 8.6, w1: 5.2, peak: 0.35 };
const THIGH_B: Profile = { w0: 8.8, wm: 7.6, w1: 5.4, peak: 0.2 };
const SHIN_F: Profile = { w0: 4.6, wm: 4, w1: 2.8, peak: 0.2 };
const SHIN_B: Profile = { w0: 5.2, wm: 6.4, w1: 2.8, peak: 0.3 };
// Rumpf von Becken (t=0) zu Hals (t=1)
const TORSO_F: Profile = { w0: 9, wm: 11.5, w1: 7.5, peak: 0.72 };
const TORSO_B: Profile = { w0: 11, wm: 11.5, w1: 7, peak: 0.6 };

export function AnatomyFigure({ j, primary, secondary = [], ghost }: { j: Joints; primary: Highlight[]; secondary?: Highlight[]; ghost?: boolean }) {
  const role = (h: Highlight): 'primary' | 'secondary' | 'none' => (ghost ? 'none' : primary.includes(h) ? 'primary' : secondary.includes(h) ? 'secondary' : 'none');
  const skin = ghost ? SKIN.far : SKIN.near;
  const lineW = ghost ? 0 : 0.9;

  // Hinterer Arm/Bein: leicht versetzt, dunkler
  const shiftP = (p: P): P => [p[0] - 3, p[1] - 1.5];
  const farArm = (
    <g opacity={ghost ? 0 : 1}>
      <path d={path(segment(shiftP(j.shoulder), shiftP(j.elbow), 1, UPPER_ARM_F, UPPER_ARM_B))} fill={SKIN.far} />
      <path d={path(segment(shiftP(j.elbow), shiftP(j.hand), 1, FOREARM_F, FOREARM_B))} fill={SKIN.far} />
    </g>
  );
  const farLeg = (
    <g opacity={ghost ? 0 : 1}>
      <path d={path(segment(shiftP(j.pelvis), shiftP(j.knee), 1, THIGH_F, THIGH_B))} fill={SKIN.far} />
      <path d={path(segment(shiftP(j.knee), shiftP(j.ankle), 1, SHIN_F, SHIN_B))} fill={SKIN.far} />
    </g>
  );

  const torso = segment(j.pelvis, j.neck, -1, TORSO_F, TORSO_B, 18);
  const thigh = segment(j.pelvis, j.knee, 1, THIGH_F, THIGH_B);
  const shin = segment(j.knee, j.ankle, 1, SHIN_F, SHIN_B);
  const upper = segment(j.shoulder, j.elbow, 1, UPPER_ARM_F, UPPER_ARM_B);
  const fore = segment(j.elbow, j.hand, 1, FOREARM_F, FOREARM_B);

  // Fuß: Keil von Ferse zu Zehen
  const footN = normal(j.ankle, j.toe, 1);
  const foot: P[] = [off(j.ankle, footN, -3), off(at(j.ankle, j.toe, 1.05), footN, -1), off(j.toe, footN, 1.6), off(j.ankle, footN, 3.2), [j.ankle[0] - 4, j.ankle[1] + 1]];

  // Kopf + Hals
  const torsoDir = sub(j.neck, j.pelvis);
  const tl = len(torsoDir);
  const up: P = [torsoDir[0] / tl, torsoDir[1] / tl];
  const neckTop: P = [j.neck[0] + up[0] * 6, j.neck[1] + up[1] * 6];
  const headC: P = off([j.neck[0] + up[0] * 14, j.neck[1] + up[1] * 14], normal(j.pelvis, j.neck, -1), 1.5);

  return (
    <g strokeLinejoin="round">
      <defs>
        <linearGradient id="hl-primary" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={ACCENT.primaryLight} />
          <stop offset="1" stopColor={ACCENT.primary} />
        </linearGradient>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur in="SourceAlpha" stdDeviation="1.6" result="b" />
          <feFlood floodColor="#ff6a2c" floodOpacity="0.55" />
          <feComposite in2="b" operator="in" />
          <feMerge>
            <feMergeNode />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <linearGradient id="skin" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={SKIN.nearShade} />
          <stop offset="0.6" stopColor={SKIN.near} />
        </linearGradient>
      </defs>
      {!ghost && farLeg}
      {!ghost && farArm}

      {/* Bein */}
      <path d={path(thigh)} fill={ghost ? skin : 'url(#skin)'} stroke={SKIN.line} strokeWidth={lineW} />
      <path d={path(shin)} fill={ghost ? skin : 'url(#skin)'} stroke={SKIN.line} strokeWidth={lineW} />
      <path d={path(foot)} fill={skin} stroke={SKIN.line} strokeWidth={lineW} />
      <circle cx={j.knee[0]} cy={j.knee[1]} r={5.3} fill={skin} />
      {!ghost && (
        <>
          <Muscle m={belly(j.pelvis, j.knee, 1, 1, THIGH_F, 0.12, 0.92, 7)} role={role('quads')} />
          <Muscle m={belly(j.pelvis, j.knee, 1, -1, THIGH_B, 0.15, 0.88, 6)} role={role('hamstrings')} />
          <Muscle m={belly(j.knee, j.ankle, 1, -1, SHIN_B, 0.08, 0.62, 5.5)} role={role('calves')} />
        </>
      )}

      {/* Rumpf */}
      <path d={path(torso)} fill={ghost ? skin : 'url(#skin)'} stroke={SKIN.line} strokeWidth={lineW} />
      {!ghost && (
        <>
          {/* Gesäß hinten am Becken, Brust vorne oben, Bauch vorne, Latissimus/unterer Rücken hinten */}
          <Muscle m={belly(j.pelvis, j.neck, -1, -1, TORSO_B, -0.06, 0.26, 7.5)} role={role('glutes')} />
          <Muscle m={belly(j.pelvis, j.neck, -1, -1, TORSO_B, 0.26, 0.5, 4)} role={role('lowerBack')} />
          <Muscle m={belly(j.pelvis, j.neck, -1, -1, TORSO_B, 0.44, 0.86, 6)} role={role('lats')} />
          <Muscle m={belly(j.pelvis, j.neck, -1, -1, TORSO_B, 0.84, 1.02, 3.5)} role={role('traps')} />
          <Muscle m={belly(j.pelvis, j.neck, -1, 1, TORSO_F, 0.66, 0.95, 6.5)} role={role('chest')} />
          <Muscle m={belly(j.pelvis, j.neck, -1, 1, TORSO_F, 0.14, 0.62, 3.5)} role={role('abs')} />
          {/* Bauch-Segmente */}
          {[0.27, 0.38, 0.49].map((t) => {
            const n = normal(j.pelvis, j.neck, -1);
            const c = at(j.pelvis, j.neck, t);
            const p1 = off(c, n, width(TORSO_F, t) - 3.2);
            const p2 = off(c, n, width(TORSO_F, t) + 0.6);
            return <line key={t} x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} stroke={SKIN.line} strokeWidth={0.6} opacity={0.6} />;
          })}
        </>
      )}

      {/* Hals + Kopf */}
      <path d={path(segment(j.neck, neckTop, -1, { w0: 3.6, wm: 3.4, w1: 3.4 }, { w0: 4, wm: 3.6, w1: 3.4 }, 4))} fill={skin} stroke={SKIN.line} strokeWidth={lineW} />
      <ellipse cx={headC[0]} cy={headC[1]} rx={8.6} ry={10} fill={skin} stroke={SKIN.line} strokeWidth={lineW} />
      {!ghost &&
        (() => {
          // Nase zeigt zur Vorderseite des Körpers – auch im Liegen
          const f = normal(j.pelvis, j.neck, -1);
          const b0 = off(headC, f, 7.8);
          const tip = off(off(b0, f, 2.6), up, -1.6);
          const b1 = off(b0, up, -3.2);
          return (
            <path
              d={`M${b0[0].toFixed(1)},${b0[1].toFixed(1)} L${tip[0].toFixed(1)},${tip[1].toFixed(1)} L${b1[0].toFixed(1)},${b1[1].toFixed(1)}`}
              fill={skin}
              stroke={SKIN.line}
              strokeWidth={0.7}
            />
          );
        })()}

      {/* Arm */}
      <path d={path(upper)} fill={ghost ? skin : 'url(#skin)'} stroke={SKIN.line} strokeWidth={lineW} />
      <path d={path(fore)} fill={ghost ? skin : 'url(#skin)'} stroke={SKIN.line} strokeWidth={lineW} />
      <circle cx={j.elbow[0]} cy={j.elbow[1]} r={3.8} fill={skin} />
      <ellipse cx={j.hand[0]} cy={j.hand[1]} rx={3.6} ry={3.2} fill={skin} stroke={SKIN.line} strokeWidth={lineW} />
      {!ghost && (
        <>
          <Muscle m={belly(j.shoulder, j.elbow, 1, 1, UPPER_ARM_F, 0.22, 0.88, 4.4)} role={role('biceps')} />
          <Muscle m={belly(j.shoulder, j.elbow, 1, -1, UPPER_ARM_B, 0.16, 0.86, 4.6)} role={role('triceps')} />
          <Muscle m={belly(j.elbow, j.hand, 1, 1, FOREARM_F, 0.05, 0.6, 3.4)} role={role('forearm')} />
          {/* Schulter (Deltamuskel): vorderer und hinterer Anteil */}
          <Muscle m={belly(j.shoulder, j.elbow, 1, 1, { w0: 7, wm: 6.6, w1: 5 }, -0.18, 0.34, 6)} role={role('frontDelt')} />
          <Muscle m={belly(j.shoulder, j.elbow, 1, -1, { w0: 7, wm: 6.6, w1: 5 }, -0.18, 0.3, 5.5)} role={role('rearDelt')} />
        </>
      )}
    </g>
  );
}
