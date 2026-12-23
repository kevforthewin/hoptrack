import { tr, trName } from '../../i18n';
/** Eine Übung im Fortschritt: gesteigert oder nicht, Verlauf mit PRs, was als Nächstes ansteht, letzte Trainings. */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Trophy } from 'lucide-react';
import { Button, Card, PageHeader } from '../../components/ui';
import { splitName } from '../../components/ExerciseName';
import { sideGap, type Lift } from '../../domain/lifts';
import { fmtDate, fmtShortDate } from '../../domain/units';
import type { Exercise } from '../../model/types';
import { ExerciseDetailInfo } from './infoTexts';
import { changeText, deviceLabel, FilterPill, headline, LiftCurve, setsLine, setText, useNextTargets, type NextTarget } from './liftParts';
import { ALL_GYMS, type ProgressData } from './progressData';

/** Trainings in der Liste, bevor „Alle anzeigen“ kommt */
const SHOW = 5;

export function ExerciseView({ exercise, data, gym, range, back }: { exercise: Exercise; data: ProgressData; gym: string; range: React.ReactNode; back: () => void }) {
  const lifts = data.liftsOf.get(exercise.id) ?? [];
  const [pick, setPick] = useState<string>();
  // Gym-Filter aus dem Überblick: dessen Gerät vorauswählen
  const lift = lifts.find((l) => l.key === pick) ?? (gym === ALL_GYMS ? undefined : lifts.find((l) => l.all.some((p) => p.gymId === gym))) ?? lifts[0];
  const next = useNextTargets(lift ? [lift] : [], data.exercises)?.get(exercise.id);
  const name = splitName(trName(exercise.name));
  const label = lift && deviceLabel(data, lift, lifts);
  const muscle = exercise.muscleGroup && trName(exercise.muscleGroup);
  return (
    <>
      <PageHeader title={name.title} subtitle={[...name.tags, muscle, lifts.length === 1 && label].filter(Boolean).join(' · ')} back={back} />
      {!lift ? (
        <Card>
          <p className="text-[19px] font-bold">{tr('Noch nicht trainiert')}</p>
        </Card>
      ) : (
        <>
          <div className="mb-3 flex gap-2">
            {range}
            {lifts.length > 1 && (
              <FilterPill label={tr('Gerät')} value={label!} selected={lift.key} onChange={setPick}>
                {lifts.map((l) => (
                  <option key={l.key} value={l.key}>
                    {deviceLabel(data, l, lifts)}
                  </option>
                ))}
              </FilterPill>
            )}
          </div>
          <div className="space-y-3">
            <Progress lift={lift} type={exercise.type} />
            <Facts lift={lift} type={exercise.type} next={next} />
            <Sides lift={lift} type={exercise.type} />
            <Recent key={lift.key} lift={lift} type={exercise.type} />
          </div>
        </>
      )}
    </>
  );
}

function Progress({ lift, type }: { lift: Lift; type: Exercise['type'] }) {
  const { pts } = lift;
  const change = changeText(lift);
  const since = pts[0] && tr('seit {0}', [fmtShortDate(pts[0].ts)]);
  const [label, sub] = {
    up: () => [tr('Progress'), [change, since].filter(Boolean).join(' ')],
    stall: () => [tr('Stagnation'), change],
    down: () => [tr('Stagnation'), change && tr('{0} seit dem besten Set', [change])],
    flat: () => [tr('Unverändert'), since],
    single: () => [
      tr('Letztes Training'),
      !lift.comparable
        ? tr('An fremden Geräten ohne Vergleich')
        : lift.all.length > 1
          ? tr('Zu wenig Trainings im Zeitraum für einen Vergleich')
          : tr('Vergleich ab dem zweiten Training'),
    ],
  }[lift.state]();
  return (
    <Card>
      <div className="-mt-1 flex min-h-7 items-center justify-between gap-2">
        <p className={`text-[15px] font-semibold ${lift.state === 'up' ? 'text-goal' : 'text-slate-400'}`} data-testid="lift-state">
          {label}
        </p>
        <ExerciseDetailInfo />
      </div>
      <p className="text-[28px] font-bold leading-tight tabular-nums" data-testid="lift-title">
        {setText(type, headline(lift))}
      </p>
      {sub && <p className="mt-0.5 text-[14px] text-slate-400">{sub}</p>}
      {lift.state !== 'single' && (
        <>
          <LiftCurve lift={lift} type={type} />
          {pts.some((p) => p.pr) && (
            <p className="mt-1 flex items-center gap-1.5 text-[12px] text-slate-500">
              <span className="h-2 w-2 rounded-full bg-best" />
              PR
            </p>
          )}
        </>
      )}
    </Card>
  );
}

/** Nächstes Ziel und bestes Set, je eine Zeile – das beste Set nur, wenn es nicht schon oben steht */
function Facts({ lift, type, next }: { lift: Lift; type: Exercise['type']; next?: NextTarget }) {
  const best = lift.all.reduce((a, b) => (b.v > a.v + 1e-9 ? b : a));
  const showBest = setText(type, best.top) !== setText(type, headline(lift));
  if (!next && !showBest) return null;
  const row = (label: string, sub: string | undefined, value: string, color = '') => (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <dt className="text-[15px]">
        {label}
        {sub && <span className="block text-[13px] text-slate-500">{sub}</span>}
      </dt>
      <dd className={`whitespace-pre-line text-right text-[18px] font-bold tabular-nums ${color}`}>{value}</dd>
    </div>
  );
  return (
    <Card className="!py-1.5">
      <dl className="divide-y divide-slate-800">
        {next && row(tr('Nächstes Ziel'), next.lighter ? tr('bewusst leichter') : undefined, next.text, 'text-goal')}
        {showBest && row(tr('Bestes Set'), fmtDate(best.ts), setText(type, best.top))}
      </dl>
    </Card>
  );
}

/** Nur wenn eine Seite wirklich hinterherhinkt – sonst steht hier nichts */
function Sides({ lift, type }: { lift: Lift; type: Exercise['type'] }) {
  const gap = sideGap(lift);
  if (!gap) return null;
  return (
    <Card>
      <p className="text-[15px] font-bold">{gap.weak === 'links' ? tr('Links schwächer') : tr('Rechts schwächer')}</p>
      <dl className="mt-2 grid grid-cols-2 gap-3">
        {(['links', 'rechts'] as const).map((side) => (
          <div key={side}>
            <dt className="text-[13px] text-slate-500">{side === 'links' ? tr('Links') : tr('Rechts')}</dt>
            <dd className={`text-[17px] font-bold tabular-nums ${gap.weak === side ? 'text-slate-400' : ''}`}>{setText(type, gap[side])}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function Recent({ lift, type }: { lift: Lift; type: Exercise['type'] }) {
  const [all, setAll] = useState(false);
  const list = [...lift.all].reverse();
  return (
    <section aria-label={tr('Letzte Trainings')}>
      <h2 className="label mt-5">{tr('Letzte Trainings')}</h2>
      <ul className="divide-y divide-slate-800 rounded-card bg-slate-900">
        {(all ? list : list.slice(0, SHOW)).map((p) => (
          <li key={p.sessionId}>
            <Link to={`/session/${p.sessionId}/summary`} state={{ from: 'history' }} className="flex items-center gap-3 px-4 py-3 active:bg-slate-800">
              <span className="min-w-0 flex-1">
                <span className="block whitespace-pre-line text-[15px] font-semibold tabular-nums">{setsLine(type, p.sets)}</span>
                <span className="block text-[13px] text-slate-500">{[fmtDate(p.ts), p.deload && 'Deload'].filter(Boolean).join(' · ')}</span>
              </span>
              {p.pr && (
                <span className="chip gap-1 bg-best/15 text-best">
                  <Trophy size={12} /> PR
                </span>
              )}
              <ChevronRight size={18} className="shrink-0 text-slate-600" />
            </Link>
          </li>
        ))}
      </ul>
      {!all && list.length > SHOW && (
        <Button variant="secondary" className="mt-2 w-full" onClick={() => setAll(true)}>
          {tr('Alle {0} anzeigen', [list.length])}
        </Button>
      )}
    </section>
  );
}
