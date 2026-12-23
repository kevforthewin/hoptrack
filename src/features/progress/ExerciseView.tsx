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
import { deviceLabel, FilterPill, LiftCurve, setsLine, setText, useNextTargets } from './liftParts';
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
          <p className="text-[19px] font-bold">{tr('Noch nicht trainiert.')}</p>
          <p className="mt-1 text-[15px] text-slate-400">{tr('Nach dem ersten Training siehst du hier deine Sets.')}</p>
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
            <div className="grid grid-cols-2 gap-3">
              <BestSet lift={lift} type={exercise.type} wide={!next} />
              {next && (
                <Card>
                  <p className="text-[13px] text-slate-500">{tr('Nächstes Mal')}</p>
                  <p
                    className={`mt-0.5 whitespace-pre-line font-bold leading-tight tabular-nums text-goal ${next.text.includes('\n') ? 'text-[16px]' : 'text-[17px] min-[360px]:text-[20px]'}`}
                  >
                    {next.text}
                  </p>
                  <p className="text-[13px] text-slate-500">{next.lighter ? tr('leichter, dann neu aufbauen') : next.more ? tr('mehr Gewicht') : tr('1. Set')}</p>
                </Card>
              )}
            </div>
            <Sides lift={lift} type={exercise.type} />
            <Recent key={lift.key} lift={lift} type={exercise.type} />
          </div>
        </>
      )}
    </>
  );
}

function Progress({ lift, type }: { lift: Lift; type: Exercise['type'] }) {
  const { pts, peak } = lift;
  const last = lift.all.at(-1)!;
  const strong = (s: string) => <span className="whitespace-nowrap text-goal">{s}</span>;
  // „Gesteigert auf {0}“ mit hervorgehobenem Set
  const around = (text: string, value: string) => {
    const [a, b] = text.split('{0}');
    return (
      <>
        {a}
        {strong(value)}
        {b}
      </>
    );
  };
  const start = pts[0] && tr('Am {0}: {1}', [fmtShortDate(pts[0].ts), setText(type, pts[0].top)]);
  const [title, sub] =
    lift.state === 'up'
      ? [around(tr('Gesteigert auf {0}'), setText(type, peak!.top)), start]
      : lift.state === 'stall'
        ? [tr('Seit {0} Trainings nicht gesteigert.', [lift.since]), tr('Stand: {0}', [setText(type, peak!.top)])]
        : lift.state === 'down'
          ? [tr('Zuletzt schwächer.'), tr('{0}, vorher schon {1}', [setText(type, pts.at(-1)!.top), setText(type, peak!.top)])]
          : lift.state === 'flat'
            ? [tr('Gleich geblieben: {0}', [setText(type, peak!.top)]), start]
            : [
                tr('Zuletzt {0}', [setText(type, last.top)]),
                !lift.comparable
                  ? tr('Unterwegs an fremden Geräten, deshalb ohne Vergleich.')
                  : lift.all.length > 1
                    ? tr('In diesem Zeitraum gibt es noch nichts zu vergleichen.')
                    : tr('Ab dem zweiten Training siehst du hier deine Entwicklung.'),
              ];
  return (
    <Card>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[24px] font-bold leading-tight" data-testid="lift-title">
          {title}
        </p>
        <ExerciseDetailInfo />
      </div>
      <p className="mt-1 text-[15px] leading-snug text-slate-400">{sub}</p>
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

function BestSet({ lift, type, wide }: { lift: Lift; type: Exercise['type']; wide: boolean }) {
  const best = lift.all.reduce((a, b) => (b.v > a.v + 1e-9 ? b : a));
  return (
    <Card className={wide ? 'col-span-2' : ''}>
      <p className="text-[13px] text-slate-500">{tr('Bestes Set')}</p>
      <p className="mt-0.5 text-[17px] font-bold leading-tight tabular-nums min-[360px]:text-[20px]">{setText(type, best.top)}</p>
      <p className="text-[13px] text-slate-500">{fmtDate(best.ts)}</p>
    </Card>
  );
}

/** Nur wenn eine Seite wirklich hinterherhinkt – sonst steht hier nichts */
function Sides({ lift, type }: { lift: Lift; type: Exercise['type'] }) {
  const gap = sideGap(lift);
  if (!gap) return null;
  return (
    <Card>
      <p className="text-[15px] font-bold">{gap.weak === 'links' ? tr('Links ist schwächer als rechts.') : tr('Rechts ist schwächer als links.')}</p>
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
