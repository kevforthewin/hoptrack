import { tr, trName } from '../../i18n';
import { LOCALE } from '../../i18n';
import { SERIES, TOOLTIP_STYLE } from '../../domain/palette';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { OverviewTab } from './OverviewTab';
import { ExercisesTab } from './ExercisesTab';
import { HistoryPage } from '../history/HistoryPage';
import { useProgressData } from './progressData';
import { useLiveQuery } from 'dexie-react-hooks';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, PageHeader, Segmented } from '../../components/ui';
import { all, db } from '../../local/db';
import { deviceKeys, exerciseHistSets, machineViews } from '../../local/queries';
import { SPLIT_LABEL } from '../../domain/dashboard';
import { e1rm } from '../../domain/metrics';
import { fmtNumber, fmtShortDate } from '../../domain/units';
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
        <PageHeader title={trName(ex.name)} subtitle={SPLIT_LABEL[ex.split]} back={() => setParams({})} />
        <ExerciseProgress exercise={ex} />
      </>
    );

  return <ProgressHome onOpen={(id) => setParams({ ex: id })} />;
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
  const data = useProgressData();
  return (
    <>
      <PageHeader title={tr('Fortschritt')} />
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
      {data && tab === 'overview' && <OverviewTab data={data} onOpen={onOpen} />}
      {data && tab === 'exercises' && <ExercisesTab data={data} onOpen={onOpen} />}
      {tab === 'history' && <HistoryPage embedded />}
    </>
  );
}

interface Series {
  key: string;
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
    const gyms = new Map((await all('gyms')).map((g) => [g.id, g.name]));
    const keys = await deviceKeys();
    const score = (list: typeof sets) =>
      exercise.type === 'time_distance'
        ? Math.max(...list.map((s) => (s.distanceM ? s.distanceM / 1000 : (s.durationSec ?? 0) / 60)))
        : exercise.type === 'bodyweight' && list.every((s) => !s.weightKg)
          ? Math.max(...list.map((s) => s.reps ?? 0))
          : Math.max(...list.map((s) => e1rm(s.weightKg ?? 0, s.reps ?? 0)));
    const bySeries = new Map<string, typeof sets>();
    for (const s of sets) {
      const k = exercise.freeWeight ? 'free' : (s.machineId ?? 'free');
      bySeries.set(k, [...(bySeries.get(k) ?? []), s]);
    }
    const series: Series[] = [...bySeries].map(([k, list]) => {
      const m = machines.find((x) => x.id === k);
      const bySession = new Map<string, typeof sets>();
      for (const s of list) bySession.set(s.sessionId, [...(bySession.get(s.sessionId) ?? []), s]);
      return {
        key: k,
        label: m ? `${gyms.get(m.gymId) ?? ''} · ${m.label}` : tr('Freihantel · alle Gyms'),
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
    return series.sort((a, b) => (b.points.at(-1)?.date ?? 0) - (a.points.at(-1)?.date ?? 0));
  }, [exercise.id]);

  const [focus, setFocus] = useState<string>('all');
  const unit = exercise.type === 'time_distance' ? '' : exercise.type === 'bodyweight' ? tr('Wdh.') : 'kg';
  const metric =
    exercise.type === 'time_distance' ? tr('Bestwert (km bzw. min)') : exercise.type === 'bodyweight' ? tr('Max. Wiederholungen') : tr('Geschätztes Maximalgewicht (kg)');

  const visible = useMemo(() => {
    if (!data) return [];
    if (focus === 'all') return data;
    const f = data.find((s) => s.key === focus);
    return data.filter((s) => s.key === focus || (f?.modelId && s.modelId === f.modelId));
  }, [data, focus]);

  if (!data) return null;
  const color = (k: string) => COLORS[data.findIndex((s) => s.key === k) % COLORS.length];

  return (
    <Card>
      <h2 className="mb-1 text-sm font-semibold">{metric}</h2>
      <div className="h-64 w-full">
        <ResponsiveContainer>
          <LineChart margin={{ top: 10, right: 12, bottom: 0, left: -8 }}>
            <CartesianGrid stroke="currentColor" strokeOpacity={0.1} vertical={false} />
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
        {data.length > 1 && (
          <li>
            <button type="button" className={`w-full rounded-md px-2 py-1.5 text-left ${focus === 'all' ? 'bg-slate-700' : ''}`} onClick={() => setFocus('all')}>
              {tr('Alle Geräte')}
            </button>
          </li>
        )}
        {data.map((s) => (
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
      {focus !== 'all' && visible.length > 1 && <p className="mt-2 text-xs text-slate-500">{tr('Gestrichelt: dieselbe Maschine in anderen Gyms.')}</p>}
    </Card>
  );
}
