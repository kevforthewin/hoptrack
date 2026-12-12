import { LOCALE, tn, tr } from '../../i18n';
/** Fortschritt → Überblick: Konsistenz und Kraft-Highlights; Körpergewicht und Volumen eingeklappt. */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Card, EmptyState } from '../../components/ui';
import { ExerciseName } from '../../components/ExerciseName';
import { BodyTab } from './BodyTab';
import { VolumeTab } from './VolumeTab';
import { consistency, strengthHighlights, type DayCell, type Highlight } from '../../domain/dashboard';
import { isoWeek } from '../../domain/insights';
import { fmtNumber } from '../../domain/units';
import { CARDIO_COLOR, type ProgressData } from './progressData';
import { dayBackground, TRAINED } from '../../domain/palette';

export function OverviewTab({ data, onOpen }: { data: ProgressData; onOpen: (exerciseId: string) => void }) {
  if (!data.sessions.length) return <EmptyState title={tr('Noch keine Trainings – starte dein erstes auf „Training“.')} />;
  return (
    <div className="space-y-4">
      <ConsistencyCard data={data} />
      <HighlightsCard data={data} onOpen={onOpen} />
      <More data={data} />
    </div>
  );
}

/** Körpergewicht und Sätze je Muskel – für Fortgeschrittene, eingeklappt */
function More({ data }: { data: ProgressData }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button
        type="button"
        className="flex w-full items-center justify-center gap-1.5 py-2 text-sm font-semibold text-slate-400"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        {tr('Mehr: Körpergewicht, Sätze je Muskel')} <ChevronDown size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="space-y-4">
          <BodyTab data={data} />
          <VolumeTab data={data} />
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

const WEEKS = 6;
// Wochentage in der App-Sprache (5. Jan. 2026 war ein Montag)
const WEEKDAYS = Array.from({ length: 7 }, (_, i) =>
  new Intl.DateTimeFormat(LOCALE, { weekday: 'short' })
    .format(new Date(2026, 0, 5 + i))
    .replace('.', '')
    .slice(0, 2),
);
const DATE_FMT = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

function ConsistencyCard({ data }: { data: ProgressData }) {
  const c = useMemo(() => consistency(data.sessions, data.cardio, data.goal, WEEKS), [data]);
  const [sel, setSel] = useState<DayCell | null>(null);
  const anyCardio = c.weeks.some((w) => w.days.some((d) => d.cardioMin > 0));
  const today = new Date().toDateString();
  // Neu dabei (< 4 Wochen): keine leeren Wochen vor dem ersten Training
  const first = Math.min(...data.sessions.map((s) => s.startedAt), ...data.cardio.map((x) => new Date(x.date).getTime()));
  const fresh = !Number.isFinite(first) || first > Date.now() - 28 * 86400000;
  const weeks = fresh ? c.weeks.filter((w) => w.current || w.days.at(-1)!.ts + 86400000 > first) : c.weeks;
  const thisWeek = c.weeks.at(-1)?.sessions ?? 0;
  const streak = c.inGoalWeeks >= 2;

  return (
    <Card>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">{tr('Konsistenz')}</h2>
        <Link to="/plan" className="text-xs text-slate-400">
          {tr('Ziel')} <span className="font-bold text-white">{c.goal}</span> {tr('/ Woche')}
        </Link>
      </div>
      {/* eine Aussage statt drei Kennzahlen */}
      <p className="mt-2 text-[17px] font-semibold leading-snug">
        {streak ? (
          <>
            <span className="text-emerald-400">{tn(c.inGoalWeeks, '{0} Woche', '{0} Wochen')}</span> {tr('in Folge dein Ziel geschafft')}
          </>
        ) : (
          tr('Diese Woche {0} von {1} Trainings', [thisWeek, c.goal])
        )}
      </p>
      {streak && <p className="text-sm text-slate-500">{tr('Diese Woche {0} von {1} Trainings', [thisWeek, c.goal])}</p>}

      <div className="mt-4 grid gap-1" style={{ gridTemplateColumns: '2.6rem repeat(7, minmax(0, 1fr)) 1.8rem' }}>
        <span />
        {WEEKDAYS.map((d) => (
          <span key={d} className="text-center text-[10px] text-slate-500">
            {d}
          </span>
        ))}
        <span />
        {weeks.map((w) => (
          <Row key={w.start}>
            <span className={`flex items-center text-[10px] ${w.current ? 'font-semibold text-slate-200' : 'text-slate-500'}`}>KW {isoWeek(w.start)}</span>
            {w.days.map((cell) => {
              const trained = cell.splits.length > 0;
              const isSel = sel?.date === cell.date;
              const isToday = new Date(cell.ts).toDateString() === today;
              return (
                <button
                  key={cell.date}
                  type="button"
                  disabled={cell.future}
                  onClick={() => setSel(isSel ? null : cell)}
                  aria-label={`${DATE_FMT.format(cell.ts)}${trained ? `: ${tr('Training')}` : ''}${cell.cardioMin ? ', Cardio' : ''}`}
                  className={`relative h-8 rounded-lg text-[11px] tabular-nums transition-transform active:scale-90 ${
                    trained && cell.cardioMin
                      ? 'font-bold text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.8)]'
                      : trained
                        ? 'font-semibold text-black'
                        : cell.cardioMin
                          ? 'font-semibold text-white'
                          : cell.future
                            ? 'text-slate-700'
                            : 'bg-slate-800/70 text-slate-500'
                  } ${isSel ? 'ring-2 ring-white' : ''}`}
                  style={{ background: dayBackground(trained, cell.cardioMin > 0) }}
                >
                  {new Date(cell.ts).getDate()}
                  {isToday && <span className={`absolute bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full ${trained && !cell.cardioMin ? 'bg-black' : 'bg-white'}`} />}
                </button>
              );
            })}
            <span className={`flex items-center justify-end text-xs tabular-nums ${w.goalMet ? 'font-bold text-emerald-400' : 'text-slate-500'}`}>{w.sessions || ''}</span>
          </Row>
        ))}
      </div>

      {sel && (
        <div className="mt-3 rounded-2xl bg-slate-800/60 px-3 py-2 text-sm">
          <p className="font-semibold">{DATE_FMT.format(sel.ts)}</p>
          {sel.sessionIds.length === 0 && !sel.cardioMin && <p className="text-slate-500">{tr('Kein Training')}</p>}
          {sel.sessionIds.map((id) => {
            const info = data.sessionInfo.get(id);
            return (
              <Link key={id} to={`/session/${id}/summary`} className="flex items-center justify-between py-0.5 text-slate-200">
                {info?.dayName} · {info?.gymName}
                <ChevronRight size={16} className="text-slate-500" />
              </Link>
            );
          })}
          {sel.cardioMin > 0 && <p className="text-slate-400">{tr('Cardio {0} min', [fmtNumber(sel.cardioMin, 0)])}</p>}
        </div>
      )}

      {anyCardio && (
        <p className="mt-3 flex items-center gap-1 text-[11px] text-slate-400">
          <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: TRAINED }} />
          <span className="mr-2">{tr('Kraft')}</span>
          <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: CARDIO_COLOR }} />
          {tr('Cardio')}
        </p>
      )}
    </Card>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

// ---------------------------------------------------------------------------

const W = 140;
const H = 44;
const PAD = 4;

function Sparkline({ h, color }: { h: Highlight; color: (gymId: string) => string }) {
  const pts = h.series.flatMap((s) => s.points);
  const t0 = Math.min(...pts.map((p) => p.ts));
  const t1 = Math.max(...pts.map((p) => p.ts));
  let v0 = Math.min(...pts.map((p) => p.v));
  let v1 = Math.max(...pts.map((p) => p.v));
  if (v1 - v0 < 1) ((v0 -= 1), (v1 += 1));
  const x = (t: number) => PAD + ((t - t0) / Math.max(1, t1 - t0)) * (W - 2 * PAD);
  const y = (v: number) => H - PAD - ((v - v0) / (v1 - v0)) * (H - 2 * PAD);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-11 w-full" preserveAspectRatio="none" aria-hidden>
      {h.series.map((s) => {
        const d = s.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.ts).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
        const last = s.points[s.points.length - 1];
        return (
          <g key={s.stationId}>
            <path d={d} fill="none" stroke={color(s.gymId)} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            <circle cx={x(last.ts)} cy={y(last.v)} r={3} fill={color(s.gymId)} vectorEffect="non-scaling-stroke" />
          </g>
        );
      })}
    </svg>
  );
}

function HighlightsCard({ data, onOpen }: { data: ProgressData; onOpen: (exerciseId: string) => void }) {
  const items = useMemo(() => strengthHighlights(data.sessions, data.sets, data.stations, data.exercises, () => true), [data]);
  const shown = [...new Set(items.flatMap((h) => h.series.map((s) => s.gymId)))];
  return (
    <Card>
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-bold">{tr('Kraft-Highlights')}</h2>
        <span className="text-xs text-slate-500">{tr('12 Wochen')}</span>
      </div>
      {shown.length > 1 && (
        <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-400">
          {shown.map((g) => (
            <li key={g} className="flex items-center gap-1">
              <span className="h-0.5 w-3 rounded" style={{ background: data.gymColor(g) }} />
              {data.gymLabel(g)}
            </li>
          ))}
        </ul>
      )}
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500">{tr('Ab zwei Trainings pro Übung in den letzten 12 Wochen siehst du hier deine Entwicklung.')}</p>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {items.map((h) => {
            const main = [...h.series].sort((a, b) => b.points.at(-1)!.ts - a.points.at(-1)!.ts)[0];
            return (
              <button key={h.exerciseId} type="button" onClick={() => onOpen(h.exerciseId)} className="rounded-2xl bg-slate-800/60 p-3 text-left active:bg-slate-800">
                <ExerciseName name={h.name} className="h-10 text-sm font-semibold leading-5" />
                <Sparkline h={h} color={data.gymColor} />
                {/* in echten Zahlen: schwerster Satz damals → heute */}
                <p className={`mt-1 text-sm font-bold tabular-nums ${main.lastTop > main.firstTop ? 'text-emerald-400' : 'text-slate-400'}`}>
                  {main.firstTop === main.lastTop
                    ? h.unit === 'kg'
                      ? tr('{0} kg gehalten', [fmtNumber(main.lastTop)])
                      : tr('{0} Wdh. gehalten', [main.lastTop])
                    : `${fmtNumber(main.firstTop)} → ${fmtNumber(main.lastTop)} ${h.unit === 'kg' ? 'kg' : tr('Wdh.')}`}
                </p>
              </button>
            );
          })}
        </div>
      )}
      <p className="mt-2 text-[11px] text-slate-500">{tr('Deine meisttrainierten Übungen · schwerster Satz vor 12 Wochen → heute.')}</p>
    </Card>
  );
}
