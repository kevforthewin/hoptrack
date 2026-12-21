import { tr, trName } from '../../i18n';
import { isTravel, TRAVEL_GYM, travelName } from '../../domain/travel';
import { LOCALE } from '../../i18n';
import { SERIES, TOOLTIP_STYLE } from '../../domain/palette';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, Plane, Trophy } from 'lucide-react';
import { OverviewTab } from './OverviewTab';
import { ExercisesTab } from './ExercisesTab';
import { HistoryPage } from '../history/HistoryPage';
import { ALL_GYMS, fmtTrendPct, TREND_COLOR, useProgressData } from './progressData';
import { ExerciseDetailInfo } from './infoTexts';
import { STALL_SESSIONS, TREND_WEEKS } from '../../domain/dashboard';
import { shortGymName } from '../../domain/gymName';
import { useLiveQuery } from 'dexie-react-hooks';
import { CartesianGrid, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button, Card, PageHeader, Segmented } from '../../components/ui';
import { all, db } from '../../local/db';
import { deviceKeys, exerciseHistSets, machineViews } from '../../local/queries';
import { e1rm } from '../../domain/metrics';
import { fmtDate, fmtNumber, fmtShortDate } from '../../domain/units';
import { fmtSet } from '../session/format';
import type { HistSet } from '../../domain/history';
import type { Exercise } from '../../model/types';

/** Kategorische Farben (für dunklen Hintergrund geprüft) */
const COLORS = SERIES;

export default function ProgressPage() {
  const [params, setParams] = useSearchParams();
  const exId = params.get('ex');
  const ex = useLiveQuery(async () => (exId ? await db.exercises.get(exId) : undefined), [exId]);

  if (exId && ex)
    return (
      <>
        <PageHeader title={trName(ex.name)} subtitle={ex.muscleGroup ? trName(ex.muscleGroup) : undefined} back={() => setParams({})} />
        <ExerciseProgress exercise={ex} />
      </>
    );

  return <ProgressHome onOpen={(id) => setParams({ ex: id })} />;
}

/** Gewählter Gym-Filter im Fortschritt (bleibt für die Sitzung, gilt auch für die Detailansicht einer Übung) */
function useGymFilter(): [string, (g: string) => void] {
  const [gym, setGym] = useState<string>(() => {
    try {
      return sessionStorage.getItem('progressGym') ?? ALL_GYMS;
    } catch {
      return ALL_GYMS;
    }
  });
  const choose = (g: string) => {
    setGym(g);
    try {
      sessionStorage.setItem('progressGym', g);
    } catch {
      /* egal */
    }
  };
  return [gym, choose];
}

type Tab = 'overview' | 'exercises' | 'history';
const TABS: Tab[] = ['overview', 'exercises', 'history'];

function ProgressHome({ onOpen }: { onOpen: (exerciseId: string) => void }) {
  const [params, setParams] = useSearchParams();
  const fromUrl = params.get('tab') as Tab | null;
  const [tab, setTab] = useState<Tab>(() => {
    if (fromUrl && TABS.includes(fromUrl)) return fromUrl;
    try {
      const t = sessionStorage.getItem('progressTab') as Tab;
      return TABS.includes(t) ? t : 'overview';
    } catch {
      return 'overview';
    }
  });
  // Link auf einen Tab (z. B. „/history“), während Fortschritt schon offen ist
  useEffect(() => {
    if (fromUrl && TABS.includes(fromUrl)) setTab(fromUrl);
  }, [fromUrl]);
  const choose = (t: Tab) => {
    setTab(t);
    if (fromUrl) setParams({}, { replace: true });
    try {
      sessionStorage.setItem('progressTab', t);
    } catch {
      /* egal */
    }
  };
  const [gym, setGym] = useGymFilter();
  const data = useProgressData(gym);
  // Gym ohne Trainings (gelöscht, andere Daten) → wieder alle
  useEffect(() => {
    if (data && gym !== ALL_GYMS && !data.trainedGyms.some((g) => g.id === gym) && !(isTravel(gym) && data.travelTrained)) setGym(ALL_GYMS);
  }, [data, gym, setGym]);
  const gymsTrained = data?.trainedGyms ?? [];
  // Filter: alle, je Gym, „Unterwegs“ (ohne eigenes Gym)
  const chips = [
    { id: ALL_GYMS, label: tr('Alle Gyms') },
    ...gymsTrained.map((g) => ({ id: g.id, label: shortGymName(g) })),
    ...(data?.travelTrained ? [{ id: TRAVEL_GYM, label: travelName() }] : []),
  ];
  return (
    <>
      <PageHeader title={tr('Fortschritt')} profile />
      <div className="mb-4">
        <Segmented
          value={tab}
          onChange={choose}
          options={[
            { value: 'overview', label: tr('Überblick') },
            { value: 'exercises', label: tr('Übungen') },
            { value: 'history', label: tr('Verlauf') },
          ]}
        />
      </div>
      {tab !== 'history' && chips.length > 2 && (
        <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-0.5" role="group" aria-label={tr('Gym')}>
          {chips.map((o) => (
            <button
              key={o.id}
              type="button"
              aria-pressed={gym === o.id}
              onClick={() => setGym(o.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold ${gym === o.id ? 'bg-white text-black' : 'bg-slate-800 text-slate-300'}`}
            >
              {isTravel(o.id) && <Plane size={14} aria-hidden />}
              {o.label}
            </button>
          ))}
        </div>
      )}
      {data && tab === 'overview' && <OverviewTab data={data} onOpen={onOpen} />}
      {data && tab === 'exercises' && <ExercisesTab data={data} onOpen={onOpen} gymId={gym === ALL_GYMS ? undefined : gym} />}
      {tab === 'history' && <HistoryPage embedded />}
    </>
  );
}

/** Sets eines Trainings kurz: gleiches Gewicht nur einmal („42,5 kg × 13 · 13 · 12“) */
function setsLine(type: Exercise['type'], sets: HistSet[]): string {
  const w = sets[0]?.weightKg;
  if (type === 'weight_reps' && w !== undefined && sets.every((x) => x.weightKg === w && !x.side && x.reps !== undefined))
    return `${fmtNumber(w)} kg × ${sets.map((x) => fmtNumber(x.reps!, 1)).join(' · ')}`;
  return sets.map((x) => (x.side ? `${x.side === 'links' ? 'L' : 'R'} ` : '') + fmtSet(type, x)).join(' · ');
}

interface RecentSession {
  id: string;
  key: string;
  date: number;
  gym: string;
  sets: HistSet[];
  pr: boolean;
}

interface Series {
  key: string;
  gymId?: string;
  label: string;
  sub: string;
  modelId?: string;
  points: { date: number; value: number }[];
}

function ExerciseProgress({ exercise }: { exercise: Exercise }) {
  const data = useLiveQuery(async () => {
    const sets = await exerciseHistSets(exercise.id);
    const machineIds = [...new Set(sets.map((s) => s.machineId).filter(Boolean))] as string[];
    const machines = await machineViews((await db.gymMachines.bulkGet(machineIds)).filter((m) => !!m));
    const gymRows = await all('gyms');
    const gyms = new Map(gymRows.map((g) => [g.id, g.name]));
    const gymShort = new Map(gymRows.map((g) => [g.id, shortGymName(g)]));
    const sessionGym = new Map((await db.sessions.bulkGet([...new Set(sets.map((s) => s.sessionId))])).filter((x) => !!x).map((x) => [x.id, x.gymId]));
    const keys = await deviceKeys();
    const score = (list: typeof sets) =>
      exercise.type === 'time_distance'
        ? Math.max(...list.map((s) => (s.distanceM ? s.distanceM / 1000 : (s.durationSec ?? 0) / 60)))
        : exercise.type === 'bodyweight' && list.every((s) => !s.weightKg)
          ? Math.max(...list.map((s) => s.reps ?? 0))
          : Math.max(...list.map((s) => e1rm(s.weightKg ?? 0, s.reps ?? 0)));
    const bySeries = new Map<string, typeof sets>();
    for (const s of sets) {
      // unterwegs an fremden Geräten: eigene Kurve, nicht mit Free Weights oder dem Gerät zuhause vermischt
      const k = exercise.freeWeight ? 'free' : (s.machineId ?? (s.travel ? 'travel' : 'free'));
      bySeries.set(k, [...(bySeries.get(k) ?? []), s]);
    }
    const recent: RecentSession[] = [];
    const series: Series[] = [...bySeries].map(([k, list]) => {
      const m = machines.find((x) => x.id === k);
      const bySession = new Map<string, typeof sets>();
      for (const s of list) bySession.set(s.sessionId, [...(bySession.get(s.sessionId) ?? []), s]);
      // letzte Trainings dieser Kurve: PR = besser als alle früheren an diesem Gerät
      let best = -Infinity;
      for (const [id, l] of [...bySession].sort((a, b) => a[1][0].date - b[1][0].date)) {
        const v = score(l);
        recent.push({
          id,
          key: k,
          date: l[0].date,
          gym: isTravel(sessionGym.get(id)) ? travelName() : (gymShort.get(sessionGym.get(id) ?? '') ?? ''),
          sets: [...l].sort((a, b) => a.setIndex - b.setIndex || (a.side ?? '').localeCompare(b.side ?? '')),
          pr: best > -Infinity && v > best + 1e-9,
        });
        best = Math.max(best, v);
      }
      return {
        key: k,
        gymId: m?.gymId,
        label: m ? `${gyms.get(m.gymId) ?? ''} · ${m.label}` : k === 'travel' ? tr('Unterwegs · andere Geräte') : tr('Free Weights · alle Gyms'),
        sub: m && m.exercise && m.exercise.name.toLowerCase() !== m.label.toLowerCase() ? trName(m.exercise.name) : '',
        modelId: m ? keys.get(m.id) : undefined,
        points: [...bySession.values()]
          .map((l) => ({
            date: Math.min(...l.map((s) => s.date)),
            value: score(l),
          }))
          .sort((a, b) => a.date - b.date),
      };
    });
    return { series: series.sort((a, b) => (b.points.at(-1)?.date ?? 0) - (a.points.at(-1)?.date ?? 0)), recent: recent.sort((a, b) => b.date - a.date) };
  }, [exercise.id]);
  const [showAll, setShowAll] = useState(false);

  const series = data?.series;
  const [focusPick, setFocus] = useState<string | null>(null);
  // Gym-Filter aus dem Fortschritt: dessen Gerät vorauswählen (gematchte Geräte anderer Gyms erscheinen gestrichelt)
  const [gym] = useGymFilter();
  // dieselbe 12-Wochen-Zahl wie in der Kachel „Kraft“ und der Übungsliste (gleicher Gym-Filter)
  const progress = useProgressData(gym);
  const trend = progress?.trendOf.get(exercise.id);
  const windowFrom = useMemo(() => Date.now() - TREND_WEEKS * 7 * 86400000, []);
  const focus = focusPick ?? (series?.length && series.length > 1 ? (series.find((s) => s.gymId === gym)?.key ?? 'all') : 'all');
  const unit = exercise.type === 'time_distance' ? '' : exercise.type === 'bodyweight' ? tr('Reps') : 'kg';
  const metric = exercise.type === 'time_distance' ? tr('PR (km bzw. min)') : exercise.type === 'bodyweight' ? tr('Max. Reps') : tr('Geschätztes Maximalgewicht (kg)');

  const visible = useMemo(() => {
    if (!series) return [];
    if (focus === 'all') return series;
    const f = series.find((s) => s.key === focus);
    return series.filter((s) => s.key === focus || (f?.modelId && s.modelId === f.modelId));
  }, [series, focus]);

  if (!series || !data) return null;
  const keys = new Set(visible.map((x) => x.key));
  const recent = data.recent.filter((r) => keys.has(r.key));
  const shown = showAll ? recent : recent.slice(0, 6);
  const color = (k: string) => COLORS[series.findIndex((s) => s.key === k) % COLORS.length];
  const dates = visible.flatMap((s) => s.points.map((p) => p.date));
  // 12-Wochen-Fenster markieren, wenn die Kurve weiter zurückreicht
  const showWindow = dates.length > 1 && Math.min(...dates) < windowFrom && Math.max(...dates) > windowFrom;

  return (
    <>
      <Card>
        <div className="flex items-center gap-0.5">
          <h2 className="text-sm font-semibold">{metric}</h2>
          <ExerciseDetailInfo bodyweight={exercise.type === 'bodyweight'} />
        </div>
        {trend && (
          <>
            <p className="text-[17px] font-semibold leading-snug">
              <span style={{ color: TREND_COLOR[trend.status] }}>{fmtTrendPct(trend)}</span> {tr('in {0} Wochen', [TREND_WEEKS])}
            </p>
            {trend.sinceBest >= STALL_SESSIONS && <p className="text-sm text-slate-500">{tr('seit {0} Trainings kein neuer Bestwert', [trend.sinceBest])}</p>}
          </>
        )}
        <div className="h-64 w-full">
          <ResponsiveContainer>
            <LineChart margin={{ top: 10, right: 12, bottom: 0, left: -8 }}>
              <CartesianGrid stroke="currentColor" strokeOpacity={0.1} vertical={false} />
              {showWindow && (
                <ReferenceArea
                  x1={windowFrom}
                  x2={Math.max(...dates)}
                  fill="currentColor"
                  fillOpacity={0.07}
                  ifOverflow="extendDomain"
                  label={{ value: tr('{0} Wochen', [TREND_WEEKS]), position: 'insideTopLeft', fontSize: 11, fill: 'currentColor', opacity: 0.6 }}
                />
              )}
              <XAxis
                dataKey="date"
                type="number"
                scale="time"
                domain={['dataMin', 'dataMax']}
                allowDuplicatedCategory={false}
                tickFormatter={fmtShortDate}
                tick={{ fontSize: 11, fill: 'currentColor', opacity: 0.6 }}
                stroke="currentColor"
                strokeOpacity={0.2}
                minTickGap={24}
              />
              <YAxis
                tickFormatter={(v: number) => fmtNumber(v, 0)}
                allowDecimals={false}
                tick={{ fontSize: 11, fill: 'currentColor', opacity: 0.6 }}
                stroke="currentColor"
                strokeOpacity={0.2}
                width={44}
                domain={['auto', 'auto']}
              />
              <Tooltip
                labelFormatter={(d: number) => new Date(d).toLocaleDateString(LOCALE)}
                formatter={(v: number, name: string) => [`${fmtNumber(v, 1)} ${unit}`, name]}
                contentStyle={TOOLTIP_STYLE}
              />
              {visible.map((s) => (
                <Line
                  key={s.key}
                  data={s.points}
                  dataKey="value"
                  name={s.label}
                  stroke={color(s.key)}
                  strokeWidth={2}
                  strokeDasharray={focus !== 'all' && s.key !== focus ? '5 4' : undefined}
                  dot={{ r: 3, fill: color(s.key), strokeWidth: 0 }}
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
        <ul className="mt-3 space-y-1 text-sm">
          {series.length > 1 && (
            <li>
              <button type="button" className={`w-full rounded-md px-2 py-1.5 text-left ${focus === 'all' ? 'bg-slate-700' : ''}`} onClick={() => setFocus('all')}>
                {tr('Alle Geräte')}
              </button>
            </li>
          )}
          {series.map((s) => (
            <li key={s.key}>
              <button
                type="button"
                className={`flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left ${focus === s.key ? 'bg-slate-700' : ''}`}
                onClick={() => setFocus(s.key)}
              >
                <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color(s.key) }} />
                <span className="flex-1">
                  {s.label}
                  {s.sub && <span className="block text-xs text-slate-500">{s.sub}</span>}
                </span>
                <span className="tabular-nums text-slate-400">
                  {fmtNumber(s.points.at(-1)?.value ?? 0, 1)} {unit}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Card>
      {recent.length > 0 && (
        <section className="mt-4" aria-label={tr('Letzte Trainings')}>
          <h3 className="label">{tr('Letzte Trainings')}</h3>
          <ul className="divide-y divide-slate-800 rounded-card bg-slate-900">
            {shown.map((r) => (
              <li key={`${r.key}-${r.id}`}>
                <Link to={`/session/${r.id}/summary`} state={{ from: 'history' }} className="flex items-start gap-3 px-4 py-3 active:bg-slate-800">
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      {fmtDate(r.date)}
                      {r.pr && (
                        <span className="chip gap-1 bg-best/15 text-best">
                          <Trophy size={12} /> PR
                        </span>
                      )}
                    </span>
                    <span className="block text-sm tabular-nums text-slate-300">{setsLine(exercise.type, r.sets)}</span>
                    {r.gym && <span className="block text-xs text-slate-500">{r.gym}</span>}
                  </span>
                  <ChevronRight size={18} className="mt-0.5 shrink-0 text-slate-600" />
                </Link>
              </li>
            ))}
          </ul>
          {recent.length > shown.length && (
            <Button variant="secondary" className="mt-2 w-full" onClick={() => setShowAll(true)}>
              {tr('Alle {0} anzeigen', [recent.length])}
            </Button>
          )}
        </section>
      )}
    </>
  );
}
