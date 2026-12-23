import { tr } from '../../i18n';
/** Bausteine für die Entwicklung einer Übung: echte Sets als Text, Mini-Verlauf, Kurve, nächstes Ziel. */
import { useId, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { all, db } from '../../local/db';
import { activePlan } from '../../local/plans';
import { prescriptionOf, targetFor } from '../../local/queries';
import { defaultReps } from '../../domain/slots';
import { isStuck, type Lift, type LiftPoint, type LiftSet } from '../../domain/lifts';
import { BEST, BRAND, LIGHT_GREY } from '../../domain/palette';
import { fmtNumber, fmtShortDate } from '../../domain/units';
import { fmtSet } from '../session/format';
import type { Exercise, ExerciseType } from '../../model/types';
import type { ProgressData } from './progressData';

/** „52,5 kg × 9“, „+10 kg × 6“, „12 Reps“ – so, wie es am Gerät steht */
export function setText(type: ExerciseType, s: LiftSet): string {
  if (type === 'time_distance') return fmtSet(type, s);
  const reps = fmtNumber(s.reps ?? 0, 1);
  if (!s.weightKg) return tr('{0} Reps', [reps]);
  // geschützte Leerzeichen: ein Set bricht nie mitten im Gewicht um
  return `${type === 'bodyweight' ? '+' : ''}${fmtNumber(s.weightKg)}\u00a0kg\u00a0×\u00a0${reps}`;
}
/** „45 × 7 → 52,5 kg × 9“ (Einheit nur einmal) */
export function stepText(type: ExerciseType, a: LiftSet, b: LiftSet): string {
  const from = setText(type, a);
  return `${type === 'time_distance' ? from : a.weightKg ? from.replace('\u00a0kg', '') : fmtNumber(a.reps ?? 0, 1)} → ${setText(type, b)}`;
}
/** Sets eines Trainings kurz: gleiches Gewicht nur einmal („42,5 kg × 13 · 13 · 12“), einseitige je Seite eine Zeile */
export function setsLine(type: ExerciseType, sets: LiftSet[]): string {
  if (sets.some((s) => s.side))
    return (['links', 'rechts', undefined] as const)
      .map((side) => ({ side, list: sets.filter((s) => s.side === side) }))
      .filter((x) => x.list.length)
      .map(
        ({ side, list }) =>
          `${side ? `${side === 'links' ? 'L' : 'R'} ` : ''}${setsLine(
            type,
            list.map((x) => ({ ...x, side: undefined })),
          )}`,
      )
      .join('\n');
  const same = type !== 'time_distance' && sets.length > 1 && sets.every((x) => (x.weightKg ?? 0) === (sets[0].weightKg ?? 0));
  if (!same) return sets.map((x) => setText(type, x)).join(' · ');
  const reps = sets.map((x) => fmtNumber(x.reps ?? 0, 1)).join(' · ');
  return sets[0].weightKg ? setText(type, sets[0]).replace(/[^\u00a0]+$/, reps) : tr('{0} Reps', [reps]);
}

const line = (pts: { x: number; y: number }[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
/** Kurvenpunkte im Kasten; ohne Unterschied eine gerade Linie auf halber Höhe */
function place(pts: LiftPoint[], box: { x0: number; x1: number; y0: number; y1: number }) {
  const lo = Math.min(...pts.map((p) => p.v));
  const hi = Math.max(...pts.map((p) => p.v));
  const t0 = pts[0].ts;
  const span = Math.max(1, pts.at(-1)!.ts - t0);
  // kleine Schwankungen nicht zu Bergen aufblasen
  const range = Math.max(hi - lo, hi * 0.06);
  const top = hi - lo < 1e-9 ? hi + range / 2 : hi;
  return pts.map((p) => ({ x: box.x0 + ((p.ts - t0) / span) * (box.x1 - box.x0), y: box.y0 + ((top - p.v) / range) * (box.y1 - box.y0), pr: p.pr }));
}

export function Spark({ lift }: { lift: Lift }) {
  const q = place(lift.pts, { x0: 3, x1: 54, y0: 4, y1: 24 });
  const c = isStuck(lift) || lift.state === 'flat' ? LIGHT_GREY : BRAND;
  return (
    <svg viewBox="0 0 58 28" className="h-7 w-[58px] shrink-0" aria-hidden>
      <path d={line(q)} fill="none" stroke={c} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={q.at(-1)!.x} cy={q.at(-1)!.y} r="2.8" fill={c} />
    </svg>
  );
}

/** Verlauf einer Übung: beschriftet mit echten Sets (Anfang und Ende), PRs als gelbe Punkte */
export function LiftCurve({ lift, type }: { lift: Lift; type: ExerciseType }) {
  const id = useId();
  const pts = lift.pts;
  const W = 326;
  const BASE = 142;
  // fällt die Kurve zum Ende, steht die Beschriftung darunter – sonst läge sie auf der Linie
  const end = pts.at(-1)!;
  const near = end.ts - (end.ts - pts[0].ts) * 0.35;
  const falling = pts.some((p) => p.ts >= near && p.v > end.v + 1e-9);
  const q = place(pts, { x0: 6, x1: W - 7, y0: 28, y1: falling ? BASE - 26 : BASE - 6 });
  const e = q.at(-1)!;
  const first = setText(type, pts[0].top);
  const last = setText(type, pts.at(-1)!.top);
  return (
    <svg viewBox={`0 0 ${W} ${BASE + 22}`} className="mt-3 w-full" role="img" aria-label={tr('Verlauf von {0} bis {1}', [first, last])} data-testid="lift-curve">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={BRAND} stopOpacity=".32" />
          <stop offset="1" stopColor={BRAND} stopOpacity="0" />
        </linearGradient>
      </defs>
      <line x1="0" x2={W} y1={BASE} y2={BASE} stroke="#3a3a3c" strokeDasharray="3 4" />
      <path d={`${line(q)} L${e.x},${BASE} L${q[0].x},${BASE} Z`} fill={`url(#${id})`} />
      <path d={line(q)} fill="none" stroke={BRAND} strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
      {!e.pr && <circle cx={e.x} cy={e.y} r="4.6" fill={BRAND} stroke="#1c1c1e" strokeWidth="2" />}
      {q.map((p, i) => p.pr && <circle key={pts[i].sessionId} cx={p.x} cy={p.y} r="3.8" fill={BEST} stroke="#1c1c1e" strokeWidth="1.5" />)}
      <text x={W - 2} y={falling ? e.y + 19 : Math.max(13, e.y - 12)} fontSize="13" fontWeight="700" fill="#fff" textAnchor="end">
        {last}
      </text>
      <text x="2" y={BASE + 16} fontSize="12" fill="#8e8e93">
        <tspan fill="#e5e5ea" fontWeight="600">
          {first}
        </tspan>{' '}
        · {fmtShortDate(pts[0].ts)}
      </text>
      <text x={W - 2} y={BASE + 16} fontSize="12" fill="#8e8e93" textAnchor="end">
        {fmtShortDate(pts.at(-1)!.ts)}
      </text>
    </svg>
  );
}

export interface NextTarget {
  /** bei unterschiedlichen Seiten zwei Zeilen (L, R) */
  text: string;
  /** Neuaufbau mit weniger Gewicht */
  lighter: boolean;
  more: boolean;
}

/** Dasselbe Ziel, das beim nächsten Training auf der Übungskarte steht (gleicher Plan, gleiches Gerät) */
export function useNextTargets(lifts: Lift[], exercises: Map<string, Exercise>): Map<string, NextTarget> | undefined {
  return useLiveQuery(
    async () => {
      const plan = await activePlan();
      const days = new Set((await all('planDays')).filter((d) => d.planId === plan?.id).map((d) => d.id));
      const pdes = (await all('planDayExercises')).filter((p) => days.has(p.planDayId));
      const out = new Map<string, NextTarget>();
      for (const l of lifts) {
        const ex = exercises.get(l.exerciseId);
        if (!ex || !l.comparable || ex.type === 'time_distance') continue;
        const pde = pdes.find((p) => p.exerciseId === ex.id);
        const prescription = pde ? prescriptionOf(pde) : defaultReps(ex.id, ex.type);
        const machine = await db.gymMachines.get(l.all.at(-1)!.stationId);
        const sides = ex.unilateral ? (['links', 'rechts'] as const) : [undefined];
        const targets = await Promise.all(sides.map((side) => targetFor({ exercise: ex, machine, prescription, side })));
        const texts = targets.map((t) => setText(ex.type, t.target.sets[0]));
        out.set(ex.id, {
          text: new Set(texts).size > 1 ? `L\u00a0${texts[0]}\nR\u00a0${texts[1]}` : texts[0],
          lighter: targets.some((t) => t.target.reason === 'deload'),
          more: targets.every((t) => t.target.reason === 'increase'),
        });
      }
      return out;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lifts.map((l) => `${l.exerciseId}|${l.key}|${l.all.at(-1)!.sessionId}|${l.all.at(-1)!.v}`).join()],
  );
}

/** Geräte-Name für die Auswahl: Gym(s), bei mehreren Geräten im selben Gym mit Gerätename */
export function deviceLabel(data: ProgressData, lift: Lift, others: Lift[]): string {
  const st = new Map(data.stations.map((s) => [s.id, s]));
  const gymsOf = (l: Lift) =>
    !l.comparable ? data.gymLabel('unterwegs') : [...new Set(l.all.map((p) => data.gymLabel(st.get(p.stationId)?.gymId ?? p.gymId)))].filter(Boolean).join(' + ');
  const gyms = gymsOf(lift);
  const twin = others.some((o) => o.key !== lift.key && gymsOf(o) === gyms);
  return twin ? `${gyms} · ${st.get(lift.all.at(-1)!.stationId)?.name ?? ''}` : gyms;
}

/** Kleiner Filter oben im Fortschritt: sieht aus wie ein Chip, öffnet die native Auswahl */
export function FilterPill({
  fixed,
  label,
  value,
  selected,
  onChange,
  children,
}: {
  /** nie kürzen */ fixed?: boolean;
  label: string;
  value: string;
  selected: string;
  onChange: (v: string) => void;
  children: ReactNode;
}) {
  return (
    <label
      className={`${fixed ? 'shrink-0' : ''} relative flex min-w-0 cursor-pointer items-center gap-1 rounded-full bg-slate-900 px-3.5 py-2 text-[13px] font-semibold text-slate-200 active:bg-slate-800`}
    >
      <span className="truncate">{value}</span>
      <ChevronDown size={14} className="shrink-0 text-slate-500" />
      <select aria-label={label} className="absolute inset-0 cursor-pointer opacity-0" value={selected} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
    </label>
  );
}
