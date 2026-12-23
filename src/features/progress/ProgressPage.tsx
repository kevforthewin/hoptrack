import { tr } from '../../i18n';
/** Fortschritt: Überblick und Trainings; dahinter die Liste aller Übungen (?tab=exercises) und eine einzelne Übung (?ex=…). */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader, Segmented } from '../../components/ui';
import { isTravel, TRAVEL_GYM, travelName } from '../../domain/travel';
import { shortGymName } from '../../domain/gymName';
import { HistoryPage } from '../history/HistoryPage';
import { ExercisesTab } from './ExercisesTab';
import { ExerciseView } from './ExerciseView';
import { FilterPill } from './liftParts';
import { OverviewTab } from './OverviewTab';
import { ALL_GYMS, useProgressData } from './progressData';

/** Wert, der für die Sitzung gemerkt wird (Zeitraum, Gym, Reiter) */
function useSessionValue(key: string, initial: string): [string, (v: string) => void] {
  const [value, set] = useState(() => {
    try {
      return sessionStorage.getItem(key) ?? initial;
    } catch {
      return initial;
    }
  });
  return [
    value,
    (v) => {
      set(v);
      try {
        sessionStorage.setItem(key, v);
      } catch {
        /* egal */
      }
    },
  ];
}

/** Zeiträume in Wochen; 0 = gesamter Verlauf */
const RANGES = [
  { weeks: 4, label: tr('4 Wochen') },
  { weeks: 12, label: tr('12 Wochen') },
  { weeks: 26, label: tr('6 Monate') },
  { weeks: 0, label: tr('Gesamt') },
];

export default function ProgressPage() {
  const [params, setParams] = useSearchParams();
  const exId = params.get('ex');
  const tab = params.get('tab');
  const [gym, setGym] = useSessionValue('progressGym', ALL_GYMS);
  const [weeksRaw, setWeeks] = useSessionValue('progressWeeks', '12');
  const range = RANGES.find((r) => String(r.weeks) === weeksRaw) ?? RANGES[1];
  const data = useProgressData(gym, range.weeks || undefined);
  // in einer Übung immer alle Geräte zeigen – das Gym wählt nur vor
  const everywhere = useProgressData(ALL_GYMS, range.weeks || undefined);
  // Gym ohne Trainings (gelöscht, andere Daten) → wieder alle
  useEffect(() => {
    if (data && gym !== ALL_GYMS && !data.trainedGyms.some((g) => g.id === gym) && !(isTravel(gym) && data.travelTrained)) setGym(ALL_GYMS);
  }, [data, gym, setGym]);
  // Übung oder Liste öffnet oben; zurück geht es an die Stelle, von der man kam
  const page = exId ? 'exercise' : tab === 'exercises' ? 'list' : 'home';
  const scroll = useRef<Record<string, number>>({});
  const before = useRef(page);
  const leave = (to: Record<string, string>) => {
    scroll.current[page] = window.scrollY;
    setParams(to);
  };
  useLayoutEffect(() => {
    if (before.current === page) return;
    const back = page === 'home' || (page === 'list' && before.current === 'exercise');
    before.current = page;
    window.scrollTo(0, back ? (scroll.current[page] ?? 0) : 0);
  }, [page]);
  // zuletzt offener Reiter
  const [saved, setSaved] = useSessionValue('progressTab', 'overview');
  const view = tab === 'history' || (!tab && saved === 'history') ? 'history' : 'overview';
  useEffect(() => {
    if (tab === 'history' && saved !== 'history') setSaved('history');
  }, [tab, saved, setSaved]);

  const rangePill = (
    <FilterPill fixed label={tr('Zeitraum')} value={range.label} selected={String(range.weeks)} onChange={setWeeks}>
      {RANGES.map((r) => (
        <option key={r.weeks} value={r.weeks}>
          {r.label}
        </option>
      ))}
    </FilterPill>
  );
  const exercise = exId ? everywhere?.exercises.get(exId) : undefined;
  if (exId && (exercise || !everywhere))
    return exercise ? (
      <ExerciseView
        key={exId}
        exercise={exercise}
        data={everywhere!}
        gym={gym}
        range={rangePill}
        back={() => setParams(params.get('from') === 'list' ? { tab: 'exercises' } : {}, { replace: true })}
      />
    ) : null;

  const gyms = [
    ...(data?.trainedGyms ?? []).map((g) => ({ id: g.id, label: shortGymName(g) })),
    // „Unterwegs“ hat kein eigenes Gym
    ...(data?.travelTrained ? [{ id: TRAVEL_GYM, label: travelName() }] : []),
  ];
  const gymPill = gyms.length > 1 && (
    <FilterPill label={tr('Gym')} value={gyms.find((g) => g.id === gym)?.label ?? tr('Alle Gyms')} selected={gym} onChange={setGym}>
      <option value={ALL_GYMS}>{tr('Alle Gyms')}</option>
      {gyms.map((g) => (
        <option key={g.id} value={g.id}>
          {g.label}
        </option>
      ))}
    </FilterPill>
  );

  if (tab === 'exercises')
    return (
      <>
        <PageHeader title={tr('Alle Übungen')} back={() => setParams({}, { replace: true })} />
        {gymPill && <div className="mb-3 flex gap-2">{gymPill}</div>}
        {data && <ExercisesTab data={data} onOpen={(id) => leave({ ex: id, from: 'list' })} />}
      </>
    );

  return (
    <>
      <PageHeader title={tr('Fortschritt')} profile />
      <div className="mb-3">
        <Segmented
          value={view}
          onChange={(t) => {
            setSaved(t);
            if (tab) setParams({}, { replace: true });
          }}
          options={[
            { value: 'overview', label: tr('Überblick') },
            { value: 'history', label: tr('Trainings') },
          ]}
        />
      </div>
      {view === 'history' ? (
        <HistoryPage embedded />
      ) : (
        data && (
          <>
            {(data.lifts.length > 0 || gyms.length > 1) && (
              <div className="mb-3 flex gap-2">
                {rangePill}
                {gymPill}
              </div>
            )}
            <OverviewTab data={data} weeks={range.weeks || undefined} onOpen={(id) => leave({ ex: id })} onList={() => leave({ tab: 'exercises' })} />
          </>
        )
      )}
    </>
  );
}
