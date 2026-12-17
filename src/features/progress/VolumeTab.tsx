import { tr } from '../../i18n';
/**
 * Fortschritt → Volumen: tatsächlich trainierte Arbeitssätze pro Muskel und Woche.
 * Körperkarte für die gewählte Woche, darunter Balken und der Verlauf der letzten 6 Wochen.
 */
import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { BodyMap } from '../../components/MuscleIcon';
import { Card, EmptyState } from '../../components/ui';
import { addWeeks, isoWeek, weekStart } from '../../domain/insights';
import { MUSCLE_ORDER, rangeOf } from '../../domain/planVolume';
import { fmtNumber, fmtShortDate } from '../../domain/units';
import { COLOR, LABEL } from '../profile/PlanVolumeCard';
import type { ProgressData } from './progressData';

const WEEKS = 6;
const SCALE_MAX = 24;
const DAY = 86400000;

const toneOf = (muscle: string, v: number) => {
  const { min, max } = rangeOf(muscle);
  return v === 0 ? 'none' : v < min ? 'low' : v > max ? 'high' : 'ok';
};

export function VolumeTab({ data }: { data: ProgressData }) {
  const thisWeek = weekStart(Date.now());
  /**
   * Zeitraum: „Woche“ = Kalenderwoche (zum Blättern durch KWs).
   * 14/21/28 Tage = rollierend bis heute, angezeigt als Ø Sätze pro 7 Tage – so bleibt der Wert mit der
   * Empfehlung (pro Woche) vergleichbar, ist immer aktuell und springt nicht am Wochenanfang.
   */
  const [span, setSpan] = useState<number>(() => {
    try {
      return Number(sessionStorage.getItem('volumeSpan')) || 1;
    } catch {
      return 1;
    }
  });
  const rolling = span > 1;
  const days = span * 7;
  // Kalenderwoche: Wochenanfang ohne Training → letzte Woche zeigen
  // Start: aktuelle Woche, falls dort schon trainiert wurde – sonst die letzte Woche mit Sätzen
  const [weekOffset, setWeekOffset] = useState(() => {
    if (data.volume.get(thisWeek)?.size) return 0;
    for (let i = 1; i <= 52; i++) if (data.volume.get(addWeeks(thisWeek, -i))?.size) return i;
    return 0;
  });
  // rollierend: wie viele Zeiträume zurück
  const [back, setBack] = useState(0);
  const [selected, setSelected] = useState<string>();
  const todayEnd = useMemo(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
  }, []);
  const to = rolling ? todayEnd - back * days * DAY : addWeeks(thisWeek, -weekOffset + 1);
  const from = rolling ? to - days * DAY : addWeeks(thisWeek, -weekOffset);
  const lastWeek = weekStart(to - 1);
  const weeks = useMemo(() => Array.from({ length: WEEKS }, (_, i) => addWeeks(lastWeek, -(WEEKS - 1 - i))), [lastWeek]);
  const chooseSpan = (n: number) => {
    setSpan(n);
    setBack(0);
    try {
      sessionStorage.setItem('volumeSpan', String(n));
    } catch {
      /* egal */
    }
  };

  const inWindow = useMemo(() => data.volumeEntries.filter((e) => e.ts >= from && e.ts < to), [data, from, to]);
  if (!data.volume.size) return <EmptyState title={tr('Noch keine Trainingsdaten.')} />;
  const round = (x: number) => Math.round(x * 2) / 2;
  const valWeek = (m: string, w: number) => round(data.volume.get(w)?.get(m) ?? 0);
  const perWeek = rolling ? span : 1;
  /** Sätze im Zeitraum – bei rollierenden Zeiträumen als Ø pro 7 Tage */
  const val = (m: string) => round(inWindow.reduce((a, e) => a + (e.muscle === m ? e.v : 0), 0) / perWeek);
  const total = inWindow.reduce((a, e) => a + e.v, 0);
  const sessionsIn = data.sessions.filter((x) => x.startedAt >= from && x.startedAt < to).length;
  const muscles = MUSCLE_ORDER.filter((m) => weeks.some((w) => valWeek(m, w) > 0) || val(m) > 0);
  /** KW überschneidet sich mit dem Zeitraum */
  const inRange = (w: number) => w < to && addWeeks(w, 1) > from;
  const pct = (x: number) => `${Math.min(100, (x / SCALE_MAX) * 100)}%`;

  return (
    <div className="space-y-4">
      <Card>
        <div className="mb-3 flex gap-1 rounded-full bg-slate-800/70 p-1" role="group" aria-label={tr('Zeitraum')}>
          {[1, 2, 3, 4].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={span === n}
              onClick={() => chooseSpan(n)}
              className={`flex-1 rounded-full py-1.5 text-sm font-semibold ${span === n ? 'bg-slate-600 text-white' : 'text-slate-400'}`}
            >
              {n === 1 ? tr('Woche') : tr('{0} Tage', [n * 7])}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between">
          <button
            type="button"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-800"
            onClick={() => (rolling ? setBack(back + 1) : setWeekOffset(weekOffset + 1))}
            aria-label={tr('Früherer Zeitraum')}
          >
            <ChevronLeft size={18} />
          </button>
          <div className="text-center">
            <h2 className="font-bold">
              {rolling ? (back === 0 ? tr('Letzte {0} Tage', [days]) : tr('{0} Tage bis {1}', [days, fmtShortDate(to - 1)])) : tr('KW {0}', [isoWeek(from)])}
              {!rolling && weekOffset === 0 && <span className="font-normal text-slate-500"> {tr('· aktuell')}</span>}
            </h2>
            <p className="text-xs text-slate-500">
              {fmtShortDate(from)} – {fmtShortDate(to - 1)} · {rolling ? tr('Ø {0} Sätze pro Woche', [fmtNumber(total / span, 1)]) : tr('{0} Sätze', [fmtNumber(total, 1)])}
            </p>
            {rolling && (
              <p className={`text-xs ${sessionsIn ? 'text-slate-500' : 'text-amber-300/80'}`}>
                {sessionsIn ? tr(sessionsIn === 1 ? '{0} Training im Zeitraum' : '{0} Trainings im Zeitraum', [sessionsIn]) : tr('kein Training im Zeitraum')}
              </p>
            )}
          </div>
          <button
            type="button"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-800 disabled:opacity-30"
            disabled={rolling ? back === 0 : weekOffset === 0}
            onClick={() => (rolling ? setBack(back - 1) : setWeekOffset(weekOffset - 1))}
            aria-label={tr('Späterer Zeitraum')}
          >
            <ChevronRight size={18} />
          </button>
        </div>

        <div className="mt-4">
          <BodyMap colorOf={(m) => COLOR[toneOf(m, val(m))]} selected={selected} onSelect={(m) => setSelected(m === selected ? undefined : m)} />
        </div>
        <ul className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-slate-400">
          {(['none', 'low', 'ok', 'high'] as const).map((k) => (
            <li key={k} className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLOR[k] }} />
              {LABEL[k]}
            </li>
          ))}
        </ul>

        {selected && (
          <div className="mt-3 rounded-2xl bg-slate-800/60 px-3 py-2">
            <div className="flex items-baseline justify-between">
              <h3 className="font-bold">{selected}</h3>
              <span className="text-sm">
                <span className="font-semibold tabular-nums" style={{ color: COLOR[toneOf(selected, val(selected))] }}>
                  {tr('{0} Sätze{1}', [fmtNumber(val(selected), 1), rolling && tr(' Ø/Woche')])}
                </span>
                <span className="text-slate-400"> {tr('· empfohlen {0}–{1}', [rangeOf(selected).min, rangeOf(selected).max])}</span>
              </span>
            </div>
            {/* Mini-Verlauf 6 Wochen */}
            <div className="mt-2 flex h-14 items-end gap-1.5">
              {weeks.map((w) => {
                const v = valWeek(selected, w);
                return (
                  <div key={w} className="flex h-full flex-1 flex-col justify-end text-center">
                    <div
                      className="rounded-t"
                      style={{ height: `${Math.min(100, (v / SCALE_MAX) * 100)}%`, minHeight: v ? 3 : 0, background: COLOR[toneOf(selected, v)], opacity: inRange(w) ? 1 : 0.4 }}
                    />
                    <span className="mt-0.5 text-[10px] text-slate-500">KW{isoWeek(w)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <ul className="mt-4 space-y-1.5">
          {muscles.map((m) => {
            const v = val(m);
            const { min, max } = rangeOf(m);
            return (
              <li key={m}>
                <button type="button" onClick={() => setSelected(m)} className="grid w-full grid-cols-[7.5rem_1fr_2.5rem] items-center gap-2 text-left text-sm">
                  <span className={`truncate ${m === selected ? 'font-semibold text-white' : 'text-slate-300'}`}>{m}</span>
                  <span className="relative h-2.5 rounded-full bg-slate-800">
                    <span className="absolute inset-y-0 rounded-full bg-slate-700" style={{ left: pct(min), width: `calc(${pct(max)} - ${pct(min)})` }} />
                    <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: pct(v), background: COLOR[toneOf(m, v)] }} />
                  </span>
                  <span className="text-right tabular-nums">{v ? fmtNumber(v, 1) : '–'}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-xs text-slate-500">
          {tr('{0}Arbeitssätze ohne Aufwärmen. Mittrainierte Muskeln zählen halb, links/rechts je Seite halb. Grauer Bereich: Empfehlung.', [
            rolling ? tr('Rollierend: Ø pro 7 Tage über {0} Tage bis heute – Tage ohne Training zählen mit. ', [days]) : '',
          ])}
        </p>
      </Card>

      <Card>
        <h2 className="mb-2 text-lg font-bold">{tr('Verlauf · {0} Wochen', [weeks.length])}</h2>
        <div className="grid items-center gap-1 text-xs" style={{ gridTemplateColumns: `6.5rem repeat(${weeks.length}, minmax(0, 1fr))` }}>
          <span />
          {weeks.map((w) => (
            <span key={w} className={`rounded text-center text-[11px] ${inRange(w) ? 'bg-slate-700/70 font-semibold text-white' : 'text-slate-500'}`}>
              KW{isoWeek(w)}
            </span>
          ))}
          {muscles.map((m) => (
            <Fragment key={m}>
              <span className="truncate text-slate-300">{m}</span>
              {weeks.map((w) => {
                const v = valWeek(m, w);
                const t = toneOf(m, v);
                return (
                  <span
                    key={w}
                    className="rounded-md py-1 text-center tabular-nums"
                    style={{ background: v ? `${COLOR[t]}${t === 'ok' ? '55' : '33'}` : 'rgba(255,255,255,0.03)', color: v ? '#fff' : '#48484a' }}
                  >
                    {v ? fmtNumber(v, 0) : '·'}
                  </span>
                );
              })}
            </Fragment>
          ))}
        </div>
      </Card>
    </div>
  );
}

function Fragment({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
