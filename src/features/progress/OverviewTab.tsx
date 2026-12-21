import { LOCALE, tn, tr, trName } from '../../i18n';
/** Fortschritt → Überblick: Konsistenz, Kraft (12 Wochen), Muskel-Balance; Körpergewicht eingeklappt. */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Card, EmptyState } from '../../components/ui';
import { ExerciseName } from '../../components/ExerciseName';
import { BodyTab } from './BodyTab';
import { BalanceInfo, ConsistencyInfo, StrengthInfo } from './infoTexts';
import { isTravel } from '../../domain/travel';
import { consistency, STALL_SESSIONS, TREND_WEEKS, type DayCell, type ExerciseTrend, type TrendStatus } from '../../domain/dashboard';
import { addWeeks, isoWeek, weekStart } from '../../domain/insights';
import { isMinor, MUSCLE_ORDER, rangeOf } from '../../domain/planVolume';
import { fmtNumber } from '../../domain/units';
import { fmtTrendPct, TREND_COLOR, type ProgressData } from './progressData';
import { COLOR, LABEL } from '../profile/PlanVolumeCard';
import { dayBackground } from '../../domain/palette';

export function OverviewTab({ data, onOpen }: { data: ProgressData; onOpen: (exerciseId: string) => void }) {
  if (!data.sessions.length) return <EmptyState title={tr('Noch keine Trainings – starte dein erstes auf „Training“.')} />;
  return (
    <div className="space-y-4">
      <ConsistencyCard data={data} />
      <StrengthCard data={data} onOpen={onOpen} />
      <BalanceCard data={data} />
      <More data={data} />
    </div>
  );
}

/** Körpergewicht – eingeklappt */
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
        {tr('Körpergewicht')} <ChevronDown size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <BodyTab data={data} />}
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
        <div className="flex items-center gap-0.5">
          <h2 className="text-lg font-bold">{tr('Konsistenz')}</h2>
          <ConsistencyInfo />
        </div>
        <Link to="/plan" className="text-xs text-slate-400">
          {tr('Ziel')} <span className="font-bold text-white">{c.goal}</span> {tr('/ Woche')}
        </Link>
      </div>
      {/* eine Aussage statt drei Kennzahlen: Serie, sonst der Schnitt der letzten 4 Wochen (ab 4 Wochen Daten) */}
      <p className="mt-2 text-[17px] font-semibold leading-snug">
        {streak ? (
          <>
            <span className="text-emerald-400">{tn(c.inGoalWeeks, '{0} Woche', '{0} Wochen')}</span> {tr('in Folge dein Ziel geschafft')}
          </>
        ) : fresh ? (
          tr('Diese Woche {0} von {1} Trainings', [thisWeek, c.goal])
        ) : (
          <>
            <span className={c.avg4w >= c.goal ? 'text-emerald-400' : undefined}>{tr('Ø {0}', [fmtNumber(c.avg4w, 1)])}</span> {tr('Trainings pro Woche')}
          </>
        )}
      </p>
      {(streak || !fresh) && (
        <p className="text-sm text-slate-500">
          {!streak && `${tr('letzte 4 Wochen')} · `}
          {tr(streak ? 'Diese Woche {0} von {1} Trainings' : 'diese Woche {0} von {1}', [thisWeek, c.goal])}
        </p>
      )}

      <div className="mt-4 grid gap-1" style={{ gridTemplateColumns: '2.6rem repeat(7, minmax(0, 1fr)) 1.8rem' }}>
        <span />
        {WEEKDAYS.map((d) => (
          <span key={d} className="text-center text-[11px] text-slate-500">
            {d}
          </span>
        ))}
        <span />
        {weeks.map((w) => (
          <Row key={w.start}>
            <span className={`flex items-center text-[11px] ${w.current ? 'font-semibold text-slate-200' : 'text-slate-500'}`}>KW {isoWeek(w.start)}</span>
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
                  className={`relative h-8 rounded-lg text-xs tabular-nums transition-transform active:scale-90 ${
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

function Sparkline({ t, color }: { t: ExerciseTrend; color: (gymId: string) => string }) {
  const pts = t.series.flatMap((s) => s.points);
  const t0 = Math.min(...pts.map((p) => p.ts));
  const t1 = Math.max(...pts.map((p) => p.ts));
  let v0 = Math.min(...pts.map((p) => p.v));
  let v1 = Math.max(...pts.map((p) => p.v));
  if (v1 - v0 < 1) ((v0 -= 1), (v1 += 1));
  const x = (ts: number) => PAD + ((ts - t0) / Math.max(1, t1 - t0)) * (W - 2 * PAD);
  const y = (v: number) => H - PAD - ((v - v0) / (v1 - v0)) * (H - 2 * PAD);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-11 w-full" preserveAspectRatio="none" aria-hidden>
      {t.series.map((s) => {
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

const STATUS_LABEL: Record<TrendStatus, string> = { up: 'stärker', flat: 'gleich', down: 'schwächer' };
const STATUSES: TrendStatus[] = ['up', 'flat', 'down'];

/** Kraft: wie viele Übungen in 12 Wochen stärker geworden sind, die meisttrainierten als Mini-Verlauf, auf Wunsch alle. */
function StrengthCard({ data, onOpen }: { data: ProgressData; onOpen: (exerciseId: string) => void }) {
  const [all, setAll] = useState(false);
  const trend = data.trend;
  const count = (st: TrendStatus) => trend.filter((t) => t.status === st).length;
  const up = count('up');
  // die 6 meisttrainierten, größter Fortschritt zuerst
  const tiles = [...trend.slice(0, 6)].sort((a, b) => b.pct - a.pct);
  const gymsShown = [...new Set(tiles.flatMap((t) => t.series.map((s) => s.gymId)))];
  const multiGym = gymsShown.length > 1;
  const unit = (t: ExerciseTrend) => (t.unit === 'kg' ? 'kg' : tr('Reps'));
  const travel = isTravel(data.filter);

  return (
    <Card id="strength-card">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-0.5">
          <h2 className="text-lg font-bold">{tr('Kraft')}</h2>
          <StrengthInfo />
        </div>
        <span className="text-xs text-slate-500">{tr('letzte {0} Wochen', [TREND_WEEKS])}</span>
      </div>
      {trend.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500">
          {travel
            ? tr('Unterwegs noch kein Vergleich: fremde Maschinen sind nicht vergleichbar, Free Weights zählen ab zwei Trainings.')
            : tr('Ab zwei Trainings pro Übung in den letzten 12 Wochen siehst du hier deine Entwicklung.')}
        </p>
      ) : (
        <>
          <p className="mt-2 text-[17px] font-semibold leading-snug">
            <span className="text-emerald-400">{tr('{0} von {1}', [up, trend.length])}</span> {tn(trend.length, 'Übung stärker geworden', 'Übungen stärker geworden')}
          </p>
          {/* Anteil stärker / gleich / schwächer */}
          <div className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>
            {STATUSES.map((st) => count(st) > 0 && <span key={st} style={{ flexGrow: count(st), background: TREND_COLOR[st] }} />)}
          </div>
          <p className="mt-1.5 flex flex-wrap gap-x-3 text-xs text-slate-400">
            {STATUSES.map((st) => (
              <span key={st} className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full" style={{ background: TREND_COLOR[st] }} />
                {count(st)} {tr(STATUS_LABEL[st])}
              </span>
            ))}
          </p>

          <Attention data={data} onOpen={onOpen} />

          {multiGym && (
            <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-400" aria-label={tr('Linien je Gym')}>
              {gymsShown.map((g) => (
                <li key={g} className="flex items-center gap-1">
                  <span className="h-0.5 w-3 rounded" style={{ background: data.gymColor(g) }} />
                  {data.gymLabel(g)}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2">
            {tiles.map((t) => {
              const main = [...t.series].sort((a, b) => b.points.at(-1)!.ts - a.points.at(-1)!.ts)[0];
              return (
                <button key={t.exerciseId} type="button" onClick={() => onOpen(t.exerciseId)} className="rounded-2xl bg-slate-800/60 p-3 text-left active:bg-slate-800">
                  <ExerciseName name={t.name} className="h-10 text-sm font-semibold leading-5" />
                  <Sparkline t={t} color={data.gymColor} />
                  <p className="mt-1 text-lg font-bold tabular-nums" style={{ color: TREND_COLOR[t.status] }}>
                    {fmtTrendPct(t)}
                  </p>
                  {/* in echten Zahlen: schwerster Satz im ersten → letzten Training */}
                  <p className="flex items-center gap-1 text-xs tabular-nums text-slate-400">
                    {multiGym && <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: data.gymColor(main.gymId) }} />}
                    {main.firstTop === main.lastTop ? `${fmtNumber(main.lastTop)} ${unit(t)}` : `${fmtNumber(main.firstTop)} → ${fmtNumber(main.lastTop)} ${unit(t)}`}
                  </p>
                </button>
              );
            })}
          </div>

          {trend.length > tiles.length && (
            <button
              type="button"
              className="mt-3 flex w-full items-center justify-center gap-1.5 py-1 text-sm font-semibold text-slate-300"
              onClick={() => setAll(!all)}
              aria-expanded={all}
            >
              {all ? tr('Weniger anzeigen') : tr('Alle {0} Übungen', [trend.length])}
              <ChevronDown size={16} className={`transition-transform ${all ? 'rotate-180' : ''}`} />
            </button>
          )}
          {all &&
            STATUSES.map((st) => {
              const list = trend.filter((t) => t.status === st).sort((a, b) => (st === 'down' ? a.pct - b.pct : b.pct - a.pct));
              if (!list.length) return null;
              return (
                <section key={st} className="mt-2">
                  <h3 className="label">{tr(STATUS_LABEL[st])}</h3>
                  <ul className="divide-y divide-slate-800">
                    {list.map((t) => (
                      <li key={t.exerciseId}>
                        <button type="button" onClick={() => onOpen(t.exerciseId)} className="flex w-full items-center gap-2 py-2 text-left text-sm">
                          <ExerciseName name={t.name} className="min-w-0 flex-1 truncate" />
                          <span className="font-semibold tabular-nums" style={{ color: TREND_COLOR[t.status] }}>
                            {fmtTrendPct(t)}
                          </span>
                          <ChevronRight size={16} className="text-slate-600" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
        </>
      )}
    </Card>
  );
}

/** Was Aufmerksamkeit braucht: schwächer gewordene und stagnierende Übungen, direkt antippbar. */
function Attention({ data, onOpen }: { data: ProgressData; onOpen: (exerciseId: string) => void }) {
  const weaker = data.trend.filter((t) => t.status === 'down').sort((a, b) => a.pct - b.pct);
  // stagniert: mehrere Trainings ohne neuen Bestwert – nur, was gerade noch trainiert wird
  const recent = Date.now() - 28 * 86400000;
  const stalled = data.trend.filter((t) => t.status !== 'down' && t.sinceBest >= STALL_SESSIONS && t.lastTs >= recent).sort((a, b) => b.sinceBest - a.sinceBest);
  if (!weaker.length && !stalled.length) return null;
  const MAX = 3;
  const names = (list: ExerciseTrend[], extra?: (t: ExerciseTrend) => string) => (
    <>
      {list.slice(0, MAX).map((t, i) => (
        <span key={t.exerciseId}>
          {i > 0 && ', '}
          <button type="button" onClick={() => onOpen(t.exerciseId)} className="font-semibold text-white underline decoration-slate-600 underline-offset-4">
            {trName(t.name)}
          </button>
          {extra && <span className="whitespace-nowrap text-slate-500"> {extra(t)}</span>}
        </span>
      ))}
      {list.length > MAX && <span className="text-slate-500"> {tr('+{0} weitere', [list.length - MAX])}</span>}
    </>
  );
  return (
    <div className="mt-3 space-y-1.5 rounded-2xl bg-slate-800/60 px-3 py-2.5 text-sm leading-6">
      {weaker.length > 0 && (
        <p>
          <span style={{ color: TREND_COLOR.down }}>{tr('Schwächer:')}</span> {names(weaker, (t) => fmtTrendPct(t))}
        </p>
      )}
      {stalled.length > 0 && (
        <p>
          <span className="text-slate-400">{tr('Kein neuer Bestwert:')}</span> {names(stalled, (t) => tr('seit {0} Trainings', [t.sinceBest]))}
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

const BLOCKS = 6;
const SCALE_MAX = 24;

/**
 * Muskel-Balance: Working Sets je Muskel in einer ganzen Kalenderwoche gegen den Zielbereich.
 * Gezeigt wird die letzte abgeschlossene Woche – die laufende erst, wenn das Wochenziel erreicht ist,
 * sonst stünde z. B. montags alles auf „zu wenig“.
 */
function BalanceCard({ data }: { data: ProgressData }) {
  const [selected, setSelected] = useState<string>();
  const thisWeek = weekStart(Date.now());
  const sessionsIn = (w: number) => data.sessions.filter((s) => s.startedAt >= w && s.startedAt < addWeeks(w, 1)).length;
  // Filter „Unterwegs“: die Woche des letzten Trainings dort (meist einzelne Tage)
  const lastTravel = isTravel(data.filter) ? weekStart(Math.max(0, ...data.sessions.map((s) => s.startedAt))) : undefined;
  const current = lastTravel === undefined ? sessionsIn(thisWeek) >= data.goal : lastTravel === thisWeek;
  const shown = lastTravel ?? (current ? thisWeek : addWeeks(thisWeek, -1));
  // Block 0 = gezeigte Woche, dann rückwärts
  const weeks = Array.from({ length: BLOCKS }, (_, i) => addWeeks(shown, -i));
  const val = (m: string, i = 0) => Math.round(data.volume.get(weeks[i])?.get(m) ?? 0);
  // unterwegs: einzelne Tage – nicht gegen das Wochenziel bewerten, nur zeigen, was trainiert wurde
  const neutral = lastTravel !== undefined;
  const tone = (m: string, v: number) => {
    const { min, max } = rangeOf(m);
    return v === 0 ? 'none' : v < min ? 'low' : v > max ? 'high' : 'ok';
  };
  const colorOf = (m: string, v: number) => (neutral && v ? '#c7c7cc' : COLOR[tone(m, v)]);
  const muscles = MUSCLE_ORDER.filter((m) => weeks.some((_, i) => val(m, i) > 0));
  if (!muscles.length) return null;
  const trained = sessionsIn(shown);
  // zu wenig: unter dem Zielbereich – kleine Muskeln ohne Sätze nicht anmahnen (bekommen bei Grundübungen viel mit)
  const low = muscles.filter((m) => val(m) < rangeOf(m).min && !(val(m) === 0 && isMinor(m)));
  const pct = (x: number) => `${Math.min(100, (x / SCALE_MAX) * 100)}%`;

  return (
    <Card id="balance-card">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-0.5">
          <h2 className="text-lg font-bold">{tr('Muskel-Balance')}</h2>
          <BalanceInfo />
        </div>
        <span className="text-xs text-slate-500">
          {current ? tr('diese Woche') : shown === addWeeks(thisWeek, -1) ? tr('letzte Woche · KW {0}', [isoWeek(shown)]) : tr('KW {0}', [isoWeek(shown)])}
        </span>
      </div>
      <p className="mt-2 text-[17px] font-semibold leading-snug">
        {neutral ? (
          tr('Unterwegs trainiert')
        ) : trained === 0 ? (
          tr('Kein Training in dieser Woche')
        ) : low.length ? (
          <>
            {tr('Zu wenig:')}{' '}
            <span style={{ color: COLOR.low }}>
              {low
                .slice(0, 3)
                .map((x) => trName(x))
                .join(', ')}
            </span>
            {low.length > 3 && <span className="text-slate-400"> {tr('+{0} weitere', [low.length - 3])}</span>}
          </>
        ) : (
          <span className="text-emerald-400">{tr('Alle Muskeln im Zielbereich')}</span>
        )}
      </p>

      <ul className="mt-3 space-y-1.5">
        {muscles.map((m) => {
          const v = val(m);
          const { min, max } = rangeOf(m);
          const open = m === selected;
          return (
            <li key={m}>
              <button
                type="button"
                onClick={() => setSelected(open ? undefined : m)}
                aria-expanded={open}
                className="grid w-full grid-cols-[7.5rem_1fr_1.75rem] items-center gap-2 text-left text-sm"
              >
                <span className={`truncate ${open ? 'font-semibold text-white' : 'text-slate-300'}`}>{trName(m)}</span>
                <span className="relative h-2.5 rounded-full bg-slate-800">
                  {!neutral && <span className="absolute inset-y-0 rounded-full bg-slate-700" style={{ left: pct(min), width: `calc(${pct(max)} - ${pct(min)})` }} />}
                  <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: pct(v), background: colorOf(m, v) }} />
                </span>
                <span className="text-right tabular-nums">{v || '–'}</span>
              </button>
              {open && (
                <div className="mt-2 rounded-2xl bg-slate-800/60 px-3 py-2">
                  <p className="text-sm">
                    <span className="font-semibold tabular-nums" style={{ color: colorOf(m, v) }}>
                      {tn(v, '{0} Set', '{0} Sets')}
                      {!neutral && ` · ${tr(LABEL[tone(m, v)])}`}
                    </span>
                    {!neutral && <span className="text-slate-400"> {tr('· Ziel {0}–{1} pro Woche', [min, max])}</span>}
                  </p>
                  {/* Verlauf: 6 × 7 Tage, älteste links */}
                  <div className="mt-2 flex h-14 items-end gap-1.5">
                    {Array.from({ length: BLOCKS }, (_, k) => BLOCKS - 1 - k).map((i) => {
                      const b = val(m, i);
                      return (
                        <div key={i} className="flex h-full flex-1 flex-col justify-end text-center">
                          <div className="rounded-t" style={{ height: pct(b), minHeight: b ? 3 : 0, background: colorOf(m, b), opacity: i === 0 ? 1 : 0.55 }} />
                          <span className="mt-0.5 text-[10px] tabular-nums text-slate-500">KW{isoWeek(weeks[i])}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
