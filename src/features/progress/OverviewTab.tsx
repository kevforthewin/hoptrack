import { LOCALE, tn, tr, trName } from '../../i18n';
/**
 * Fortschritt → Überblick: oben drei gezählte Antworten (gesteigert, Wochen im Ziel, Muskeln versorgt), darunter je eine Karte dazu.
 * Keine Prozente und kein Gesamtwert über Übungen. Mit gewähltem Gym nur, was sich dort sinnvoll sagen lässt.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { Card, EmptyState } from '../../components/ui';
import { MuscleShot } from '../../components/MuscleShot';
import { MuscleMap } from '../../components/MuscleMap';
import { isTravel } from '../../domain/travel';
import { isStuck, lastGain, type Lift } from '../../domain/lifts';
import { lacking, muscleSupply, weeksInGoal, weekStats, type MuscleSupply, type WeekStat } from '../../domain/weeks';
import { BRAND, CARDIO, LOW } from '../../domain/palette';
import { BodyRows } from './BodyRows';
import { LiftsInfo, MusclesInfo, WeeksInfo } from './infoTexts';
import { LiftResult, NameLines } from './liftParts';
import { MuscleSheet } from './MuscleSheet';
import { ALL_GYMS, type ProgressData } from './progressData';

const SHOW = 3;

export function OverviewTab({ data, weeks, onOpen, onList }: { data: ProgressData; weeks?: number; onOpen: (exerciseId: string) => void; onList: () => void }) {
  const everywhere = data.filter === ALL_GYMS;
  const first = Math.min(...data.sessions.map((s) => s.startedAt));
  const stats = useMemo(
    () =>
      weekStats(
        data.sessions.map((s) => s.startedAt),
        data.cardio.map((c) => c.date),
        { weeks },
      ),
    [data, weeks],
  );
  // Wochenziel und Sets je Muskel gelten für alles, was du trainierst – für ein einzelnes Gym wäre die Bewertung falsch
  const supply = useMemo(() => (everywhere && data.sessions.length ? muscleSupply(data.volume, first) : undefined), [data, everywhere, first]);
  if (!data.sessions.length) return <EmptyState title={tr('Noch keine Trainings – starte dein erstes auf „Training“.')} />;
  const goal = everywhere ? weeksInGoal(stats, data.goal, first) : undefined;
  const up = data.lifts.filter((l) => l.state === 'up').length;
  const enough = supply?.muscles.filter((m) => m.enough).length ?? 0;
  const rows = [
    data.lifts.length > 0 && { id: 'lifts-card', n: up, of: data.lifts.length, title: tr('Übungen mit Progress') },
    goal && goal.of > 0 && { id: 'weeks-card', n: goal.hit, of: goal.of, title: tr('Wochen mit {0}+ Trainings', [data.goal]) },
    supply && { id: 'muscles-card', n: enough, of: supply.muscles.length, title: tr('Muskeln genug trainiert') },
  ].filter((x) => !!x);
  return (
    <div className="space-y-3">
      {data.lifts.length === 0 && everywhere ? <FirstSteps data={data} thisWeek={stats.at(-1)!.sessions} /> : rows.length > 0 && <Answers rows={rows} />}
      <LiftsCard data={data} onOpen={onOpen} onList={onList} />
      {(data.lifts.length > 0 || !everywhere) && <WeeksCard stats={stats} goal={everywhere ? data.goal : undefined} />}
      {supply && <MusclesCard data={data} supply={supply} onOpen={onOpen} />}
      {everywhere ? <BodyRows data={data} /> : <p className="px-1 text-[13px] text-slate-500">{tr('Wochenziel und Muskeln siehst du unter „Alle Gyms“.')}</p>}
    </div>
  );
}

/** Kopf jeder Karte: kleine Überschrift, ⓘ, rechts „mehr“ */
function Head({ title, info, children }: { title: string; info?: ReactNode; children?: ReactNode }) {
  return (
    <div className="-mt-1 flex min-h-7 items-center justify-between">
      <div className="flex items-center gap-0.5">
        <h2 className="text-[13px] font-semibold uppercase tracking-wide text-slate-500">{title}</h2>
        {info}
      </div>
      {children}
    </div>
  );
}
const MORE = 'flex items-center gap-0.5 py-1 text-[13px] font-semibold text-slate-400';

/** Noch nichts zu vergleichen: sagen, wann es losgeht – kein leeres Diagramm */
function FirstSteps({ data, thisWeek }: { data: ProgressData; thisWeek: number }) {
  const n = data.sessions.length;
  return (
    <Card>
      <p className="text-[24px] font-bold leading-tight">{n === 1 ? tr('Erstes Training geschafft.') : tr('{0} Trainings geschafft.', [n])}</p>
      <p className="mt-1.5 text-[15px] leading-snug text-slate-400">{tr('Ab dem zweiten Training einer Übung siehst du hier, ob du stärker wirst.')}</p>
      <Pips n={Math.min(thisWeek, data.goal)} of={data.goal} className="mt-4" />
      <p className="mt-2 text-[13px] text-slate-500">{tr('Diese Woche {0} von {1}', [thisWeek, data.goal])}</p>
    </Card>
  );
}

function Pips({ n, of, className = '' }: { n: number; of: number; className?: string }) {
  return (
    <span className={`flex gap-[2px] ${className}`} aria-hidden>
      {Array.from({ length: of }, (_, k) => (
        <span key={k} className={`h-1.5 flex-1 rounded-full ${k < n ? 'bg-goal' : 'bg-slate-700'}`} />
      ))}
    </span>
  );
}

/** Die Antworten auf einen Blick; antippen springt zur Karte mit den Details */
function Answers({ rows }: { rows: { id: string; n: number; of: number; title: string }[] }) {
  return (
    <Card className="!py-1">
      <ul className="divide-y divide-slate-800" data-testid="answers">
        {rows.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              className="flex w-full items-center gap-4 py-3 text-left"
              aria-label={tr('{0} von {1} {2}', [r.n, r.of, r.title])}
              onClick={() => document.getElementById(r.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            >
              <span className="w-[4.6rem] shrink-0 whitespace-nowrap tabular-nums">
                <span className="text-[30px] font-bold leading-none text-goal">{r.n}</span>
                <span className="text-[15px] font-semibold text-slate-500"> / {r.of}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-semibold leading-tight">{r.title}</span>
                <Pips n={r.n} of={r.of} className="mt-2" />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function LiftsCard({ data, onOpen, onList }: { data: ProgressData; onOpen: (exerciseId: string) => void; onList: () => void }) {
  const stuck = data.lifts.filter(isStuck).sort((a, b) => Number(b.state === 'down') - Number(a.state === 'down') || b.since - a.since);
  const gained = data.lifts.filter((l) => l.state === 'up').sort((a, b) => lastGain(b) - lastGain(a));
  const count = [...data.liftsOf.values()].filter((l) => data.exercises.get(l[0].exerciseId)?.type !== 'time_distance').length;
  if (!count) return null;
  const list = (title: string, items: Lift[], more?: boolean) =>
    items.length > 0 && (
      <section className="mt-3 border-t border-slate-800 pt-3 first-of-type:mt-1 first-of-type:border-0 first-of-type:pt-0" aria-label={title}>
        <h3 className="text-[15px] font-bold">{title}</h3>
        <ul>
          {items.slice(0, SHOW).map((l) => (
            <li key={l.exerciseId}>
              <LiftRow lift={l} data={data} onOpen={onOpen} />
            </li>
          ))}
        </ul>
        {more && items.length > SHOW && (
          <button type="button" onClick={onList} className="py-1 text-[13px] font-semibold text-slate-400">
            {tr('+{0} weitere', [items.length - SHOW])}
          </button>
        )}
      </section>
    );
  return (
    <Card id="lifts-card" className="scroll-mt-3">
      <Head title={tr('Übungen')} info={<LiftsInfo />}>
        <button type="button" onClick={onList} className={MORE}>
          {tr('Alle {0}', [count])}
          <ChevronRight size={15} />
        </button>
      </Head>
      {data.lifts.length === 0 && (
        <p className="mt-1 text-[14px] leading-snug text-slate-400">
          {isTravel(data.filter) ? tr('Unterwegs werden nur Free Weights verglichen.') : tr('Vergleich ab dem zweiten Training am selben Gerät.')}
        </p>
      )}
      {list(tr('Progress'), gained)}
      {list(tr('Stagnation'), stuck, true)}
      {data.lifts.length > 0 && !gained.length && !stuck.length && <p className="mt-1 text-[14px] text-slate-400">{tr('Alle Übungen unverändert')}</p>}
    </Card>
  );
}

function LiftRow({ lift, data, onOpen }: { lift: Lift; data: ProgressData; onOpen: (id: string) => void }) {
  const ex = data.exercises.get(lift.exerciseId)!;
  return (
    <button type="button" onClick={() => onOpen(ex.id)} className="flex w-full items-center gap-3 py-2 text-left">
      <MuscleShot exercise={ex} />
      <NameLines name={ex.name} />
      <LiftResult lift={lift} type={ex.type} />
    </button>
  );
}

const MONTH = new Intl.DateTimeFormat(LOCALE, { month: 'short' });
const monthOf = (w: WeekStat) => MONTH.format(w.start).replace('.', '');

/** Eine Säule je Woche, ein Block je Training. `goal` leer = einzelnes Gym: nur zählen, nicht bewerten */
function WeeksCard({ stats, goal }: { stats: WeekStat[]; goal?: number }) {
  const cols = stats.slice(-26);
  const now = stats.at(-1)!;
  const rows = Math.max(goal ?? 1, ...cols.map((w) => w.sessions));
  const total = stats.reduce((a, w) => a + w.sessions, 0);
  return (
    <Card id="weeks-card" className="scroll-mt-3">
      <Head title={goal ? tr('Wochenziel') : tr('Trainings')} info={<WeeksInfo />}>
        <Link to="/progress?tab=history" className={MORE}>
          {tr('Alle Trainings')}
          <ChevronRight size={15} />
        </Link>
      </Head>
      <p className="mt-1 text-[19px] font-bold leading-snug">
        {goal
          ? now.sessions >= goal
            ? tr('Diese Woche geschafft')
            : tn(goal - now.sessions, 'Diese Woche noch {0} Training', 'Diese Woche noch {0} Trainings')
          : tn(total, '{0} Training', '{0} Trainings')}
      </p>
      <div className={`mt-4 flex ${cols.length > 16 ? 'gap-[3px]' : 'gap-1.5'}`} data-testid="weeks" aria-hidden>
        {cols.map((w, i) => {
          const label = i === 0 ? !cols[2] || monthOf(cols[2]) === monthOf(w) : monthOf(cols[i - 1]) !== monthOf(w);
          return (
            <div key={w.start} className="flex min-w-0 max-w-12 flex-1 flex-col justify-end gap-1">
              {Array.from({ length: rows }, (_, k) => rows - 1 - k).map((k) => (
                <span
                  key={k}
                  className={`h-[13px] rounded-[4px] ${
                    k < w.sessions
                      ? 'bg-goal'
                      : goal && k < goal
                        ? w.before
                          ? 'bg-slate-800/50'
                          : w.current
                            ? 'border-[1.5px] border-dashed border-slate-600'
                            : 'bg-slate-800'
                        : ''
                  }`}
                />
              ))}
              <span className="mt-0.5 h-[5px] rounded-full" style={{ background: w.cardio ? CARDIO : undefined }} />
              <span className="mt-1 h-3 whitespace-nowrap text-[12px] leading-3 text-slate-500">{label ? monthOf(w) : ''}</span>
            </div>
          );
        })}
      </div>
      <p className="mt-2 flex gap-4 text-[12px] text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-3 rounded-[3px] bg-goal" />
          {tr('1 Training')}
        </span>
        {cols.some((w) => w.cardio) && (
          <span className="flex items-center gap-1.5">
            <span className="h-[5px] w-3 rounded-full bg-cardio" />
            Cardio
          </span>
        )}
      </p>
    </Card>
  );
}

/** Figur zeigt, was genug bekommt; daneben steht nur, was fehlt. Muskel antippen → woher die Sets kommen und was passt */
function MusclesCard({ data, supply, onOpen }: { data: ProgressData; supply: { muscles: MuscleSupply[]; weeks: number }; onOpen: (exerciseId: string) => void }) {
  const [all, setAll] = useState(false);
  const [sel, setSel] = useState<string>();
  const low = lacking(supply.muscles);
  const side = low.length ? low.slice(0, SHOW) : supply.muscles.slice(0, SHOW);
  const rest = supply.muscles.filter((m) => !side.includes(m));
  const roles = useMemo(
    () => ({ primary: supply.muscles.filter((m) => m.enough).map((m) => m.muscle), secondary: [], low: supply.muscles.filter((m) => !m.enough).map((m) => m.muscle) }),
    [supply],
  );
  const names = low.slice(0, 2).map((m) => trName(m.muscle));
  const bar = (m: MuscleSupply) => (
    <li key={m.muscle}>
      <button type="button" onClick={() => setSel(m.muscle)} className="flex w-full items-center gap-1.5 py-1.5 text-left">
        <span className="min-w-0 flex-1">
          <SupplyBar m={m} label={trName(m.muscle)} />
        </span>
        <ChevronRight size={16} className="shrink-0 text-slate-600 max-[359px]:hidden" />
      </button>
    </li>
  );
  return (
    <Card id="muscles-card" className="scroll-mt-3">
      <Head title={tr('Muskeln')} info={<MusclesInfo />}>
        {rest.length > 0 && (
          <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className={MORE}>
            {all ? tr('Weniger') : tr('Alle {0}', [supply.muscles.length])}
            <ChevronRight size={15} className={`transition-transform ${all ? 'rotate-90' : ''}`} />
          </button>
        )}
      </Head>
      <p className="mt-1 text-[19px] font-bold leading-snug">
        {low.length === 0
          ? tr('Alle Muskeln genug trainiert')
          : low.length === 1
            ? tr('{0} zu wenig trainiert', names)
            : low.length === 2
              ? tr('{0} und {1} zu wenig trainiert', names)
              : tr('{0} Muskeln zu wenig trainiert', [low.length])}
      </p>
      <div className="mt-3 flex items-center gap-4">
        <div className="w-[42%] shrink-0">
          <MuscleMap roles={roles} />
        </div>
        <div className="min-w-0 flex-1">
          <ul className="space-y-1">{side.map(bar)}</ul>
          <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-slate-400">
            {[tr('genug'), ...(low.length ? [tr('zu wenig')] : [])].map((t, i) => (
              <span key={t} className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: i ? LOW : BRAND }} />
                {t}
              </span>
            ))}
          </p>
        </div>
      </div>
      {all && <ul className="mt-3 space-y-1 border-t border-slate-800 pt-3">{rest.map(bar)}</ul>}
      <p className="mt-3 text-[12px] text-slate-500">
        {supply.weeks === 1 ? tr('Sets in der letzten Woche') : tr('Sets pro Woche, Schnitt der letzten {0} Wochen', [supply.weeks])}
      </p>
      <MuscleSheet
        muscle={supply.muscles.find((m) => m.muscle === sel)}
        data={data}
        onClose={() => setSel(undefined)}
        onOpen={(id) => {
          setSel(undefined);
          onOpen(id);
        }}
      />
    </Card>
  );
}

export function SupplyBar({ m, label }: { m: MuscleSupply; label: string }) {
  return (
    <>
      <span className="flex items-baseline justify-between gap-2 text-[14px]">
        <span className="truncate font-semibold">{label}</span>
        <span className="shrink-0 tabular-nums text-slate-400">
          <b className="text-white">{m.sets}</b> / {m.min}
        </span>
      </span>
      <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-slate-800">
        <span className="block h-full rounded-full" style={{ width: `${Math.min(100, (m.sets / m.min) * 100)}%`, background: m.enough ? BRAND : LOW }} />
      </span>
    </>
  );
}
