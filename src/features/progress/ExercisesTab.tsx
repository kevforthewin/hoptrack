import { tr } from '../../i18n';
/** Fortschritt → Übungen: angeheftete Charts und alle trainierten Übungen mit Entwicklung. */
import { useMemo, useState } from 'react';
import { compareExercises } from '../../domain/exerciseOrder';
import { ChevronRight } from 'lucide-react';
import { TechnikTile } from '../../components/Technik';
import { ExerciseName } from '../../components/ExerciseName';
import { SPLIT_LABEL } from '../../domain/dashboard';
import { canonMuscle, MUSCLE_ORDER } from '../../domain/planVolume';
import { MuscleAccordion, SearchField } from '../../components/MuscleAccordion';
import { e1rm } from '../../domain/metrics';
import { fmtNumber, fmtShortDate } from '../../domain/units';
import { ProgressCards } from './ProgressCards';
import { fmtTrendPct, TREND_COLOR, type ProgressData } from './progressData';
import type { ExerciseTrend } from '../../domain/dashboard';
import { isTravel } from '../../domain/travel';

interface Row {
  id: string;
  name: string;
  muscle?: string;
  split: keyof typeof SPLIT_LABEL;
  sessions: number;
  last: number;
  /** bester Satz im letzten Training – angezeigt wird der echte Satz, nicht das geschätzte Maximalgewicht */
  lastSet: { w?: number; r?: number };
  lastTs: number;
  /** Kraft-Veränderung in 12 Wochen – dieselbe Zahl wie im Überblick */
  trend?: ExerciseTrend;
  unit: string;
}

export function ExercisesTab({ data, onOpen, gymId }: { data: ProgressData; onOpen: (exerciseId: string) => void; gymId?: string }) {
  const [q, setQ] = useState('');
  const travel = isTravel(data.filter);
  const rows = useMemo(() => {
    const started = new Map(data.sessions.map((s) => [s.id, s.startedAt]));
    const exOfStation = new Map(data.stations.map((s) => [s.id, s.exerciseId]));
    const byEx = new Map<string, Map<string, { w?: number; r?: number }[]>>();
    for (const s of data.sets) {
      // fremde Geräte unterwegs nur im Filter „Unterwegs“ (dort ohne Prozent) – sonst verfälschen sie „zuletzt“
      if (s.isWarmup || s.excluded || (s.noCompare && !travel)) continue;
      const ex = exOfStation.get(s.stationId)!;
      const m = byEx.get(ex) ?? new Map();
      m.set(s.sessionId, [...(m.get(s.sessionId) ?? []), { w: s.weightKg, r: s.reps }]);
      byEx.set(ex, m);
    }
    const out: Row[] = [];
    for (const [id, bySess] of byEx) {
      const ex = data.exercises.get(id);
      if (!ex || ex.type === 'time_distance') continue;
      const bw = ex.type === 'bodyweight' && [...bySess.values()].flat().every((x) => !x.w);
      const pts = [...bySess]
        .map(([sid, l]) => {
          const val = (x: { w?: number; r?: number }) => (bw ? (x.r ?? 0) : e1rm(x.w ?? 0, x.r ?? 0));
          const best = l.reduce((a, b) => (val(b) > val(a) ? b : a));
          return { ts: started.get(sid) ?? 0, v: val(best), set: best };
        })
        .filter((p) => p.v > 0)
        .sort((a, b) => a.ts - b.ts);
      if (!pts.length) continue;
      const last = pts.at(-1)!;
      out.push({
        id,
        name: ex.name,
        muscle: ex.muscleGroup,
        split: ex.split,
        sessions: pts.length,
        last: last.v,
        lastSet: last.set,
        lastTs: last.ts,
        trend: data.trendOf.get(id),
        unit: bw ? tr('Reps') : 'kg',
      });
    }
    return out;
  }, [data]);

  const t = q.trim().toLowerCase();
  const filtered = rows.filter((r) => !t || r.name.toLowerCase().includes(t));
  const byName = (a: Row, b: Row) => compareExercises({ id: a.id, name: a.name, muscleGroup: a.muscle }, { id: b.id, name: b.name, muscleGroup: b.muscle });
  // die letzten 5 trainierten Übungen oben – der Rest eingeklappt nach Muskel
  const recent = [...rows].sort((a, b) => b.lastTs - a.lastTs).slice(0, 5);
  const row = (r: Row) => (
    <li key={r.id} className="flex items-center gap-3 pl-3">
      <TechnikTile exercise={{ id: r.id, name: r.name, muscleGroup: r.muscle }} />
      <button type="button" className="flex min-w-0 flex-1 items-center gap-3 py-2.5 pr-3 text-left" onClick={() => onOpen(r.id)}>
        <span className="min-w-0 flex-1">
          <ExerciseName name={r.name} className="text-sm font-semibold" />
          <span className="block text-xs text-slate-500">
            {tr(r.sessions === 1 ? '{0} Training · zuletzt {1}' : '{0} Trainings · zuletzt {1}', [r.sessions, fmtShortDate(r.lastTs)])}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-sm font-bold tabular-nums">
            {r.unit === 'kg' ? (
              <>
                {fmtNumber(r.lastSet.w ?? 0)} <span className="text-xs font-normal text-slate-500">kg ×</span> {r.lastSet.r ?? 0}
              </>
            ) : (
              <>
                {fmtNumber(r.last, 0)} <span className="text-xs font-normal text-slate-500">{r.unit}</span>
              </>
            )}
          </span>
          {r.trend && (
            <span className="block text-xs tabular-nums" style={{ color: TREND_COLOR[r.trend.status] }}>
              {fmtTrendPct(r.trend)}
            </span>
          )}
        </span>
        <ChevronRight size={16} className="shrink-0 text-slate-600" />
      </button>
    </li>
  );

  return (
    <>
      {!travel && <ProgressCards onOpen={onOpen} gymId={gymId} trendOf={data.trendOf} />}

      <div className={`mb-2 flex items-center justify-between ${travel ? '' : 'mt-6'}`}>
        <h2 className="text-xl font-bold">{tr('Alle Übungen')}</h2>
        <span className="text-xs text-slate-500">{rows.length}</span>
      </div>
      <SearchField value={q} onChange={setQ} placeholder={tr('Übung suchen')} />
      {t ? (
        filtered.length ? (
          <ul className="divide-y divide-slate-800 rounded-card bg-slate-900">{[...filtered].sort(byName).map(row)}</ul>
        ) : (
          <p className="text-sm text-slate-500">{tr('Nichts gefunden.')}</p>
        )
      ) : (
        <>
          {recent.length > 0 && (
            <section className="mb-4">
              <h3 className="label">{tr('Zuletzt trainiert')}</h3>
              <ul className="divide-y divide-slate-800 rounded-card bg-slate-900">{recent.map(row)}</ul>
            </section>
          )}
          <MuscleAccordion
            sections={MUSCLE_ORDER.map((m) => ({
              m,
              list: rows.filter((r) => canonMuscle(r.muscle ?? '') === m).sort(byName),
            }))
              .concat([
                {
                  m: 'Sonstiges',
                  list: rows.filter((r) => !MUSCLE_ORDER.includes(canonMuscle(r.muscle ?? ''))).sort(byName),
                },
              ])
              .filter((x) => x.list.length)
              .map(({ m, list }) => ({
                muscle: m,
                split: list[0].split,
                count: list.length,
                body: <ul className="divide-y divide-slate-800">{list.map(row)}</ul>,
              }))}
          />
        </>
      )}
      <p className="mt-3 text-xs text-slate-500">
        {travel
          ? tr('Top-Set im letzten Training · Prozent nur bei Free Weights – fremde Maschinen sind nicht vergleichbar.')
          : tr('Top-Set im letzten Training · Prozent: Kraft-Veränderung in den letzten 12 Wochen, wie im Überblick.')}
      </p>
    </>
  );
}
