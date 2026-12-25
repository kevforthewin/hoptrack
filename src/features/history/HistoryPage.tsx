import { LOCALE, tn, tr } from '../../i18n';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Trophy } from 'lucide-react';
import { CardioIcon } from '../../components/CardioIcon';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { Button, EmptyState, IconButton, PageHeader } from '../../components/ui';
import { sessionStats, type SessionStat } from '../../local/sessionStats';
import { fmtMinutes } from '../../domain/units';
import type { CardioEntry } from '../../model/types';
import { all } from '../../local/db';
import { isoOf } from '../../domain/dashboard';
import { CardioRow, CardioSheet } from '../cardio/CardioSheet';
import { CARDIO, dayBackground } from '../../domain/palette';
import { SwipeToDelete } from '../../components/SwipeToDelete';
import { askConfirm } from '../../components/confirm';
import { deleteSession } from '../../local/sessions';
import { dropEmptyLate } from '../../local/startSession';
import { LateSession } from './LateSession';

const MONTH = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric' });
const MONTH_ONLY = new Intl.DateTimeFormat(LOCALE, { month: 'long' });
const DAY = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });

// Wochentage in der App-Sprache (5. Jan. 2026 war ein Montag)
const WEEKDAYS = Array.from({ length: 7 }, (_, i) =>
  new Intl.DateTimeFormat(LOCALE, { weekday: 'short' })
    .format(new Date(2026, 0, 5 + i))
    .replace('.', '')
    .slice(0, 2),
);

function dayLabel(ts: number) {
  const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(ts).setHours(0, 0, 0, 0)) / 86400000);
  return d === 0 ? tr('Heute') : d === 1 ? tr('Gestern') : DAY.format(ts);
}

export function HistoryPage({ embedded = false }: { embedded?: boolean }) {
  const stats = useLiveQuery(sessionStats, []);
  const cardio = useLiveQuery(() => all('cardio'), []);
  const [editCardio, setEditCardio] = useState<CardioEntry | null>(null);
  const [late, setLate] = useState(false);
  useEffect(() => void dropEmptyLate(), []);
  const now = new Date();
  const [month, setMonth] = useState({ y: now.getFullYear(), m: now.getMonth() });
  // Ist der aktuelle Monat noch leer, beim Öffnen direkt den letzten Monat mit Trainings zeigen
  const jumped = useRef(false);
  useEffect(() => {
    if (jumped.current || !stats) return;
    jumped.current = true;
    const startOf = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    if (stats.some((s) => s.startedAt >= startOf)) return;
    const last = Math.max(0, ...stats.map((s) => s.startedAt));
    if (last) setMonth({ y: new Date(last).getFullYear(), m: new Date(last).getMonth() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stats]);
  const from = new Date(month.y, month.m, 1).getTime();
  const to = new Date(month.y, month.m + 1, 1).getTime();
  const inMonth = (stats ?? []).filter((s) => s.startedAt >= from && s.startedAt < to);
  const daysInMonth = new Date(month.y, month.m + 1, 0).getDate();
  const trainedDays = new Set(inMonth.map((s) => new Date(s.startedAt).getDate()));
  const fromIso = isoOf(from);
  const toIso = isoOf(to);
  const cardioMonth = (cardio ?? []).filter((c) => c.date >= fromIso && c.date < toIso);
  const cardioDays = new Set(cardioMonth.map((c) => Number(c.date.slice(8, 10))));
  const cardioBySession = new Map<string, CardioEntry[]>();
  for (const c of cardioMonth) if (c.sessionId) cardioBySession.set(c.sessionId, [...(cardioBySession.get(c.sessionId) ?? []), c]);
  const sessionIds = new Set(inMonth.map((s) => s.id));
  // Cardio ohne (sichtbares) Krafttraining erscheint als eigener Eintrag
  const standalone = cardioMonth.filter((c) => !c.sessionId || !sessionIds.has(c.sessionId));
  const today = now.getFullYear() === month.y && now.getMonth() === month.m ? now.getDate() : 0;
  const shift = (d: number) => setMonth(({ y, m }) => ({ y: m + d < 0 ? y - 1 : m + d > 11 ? y + 1 : y, m: (m + d + 12) % 12 }));
  const isCurrent = month.y === now.getFullYear() && month.m === now.getMonth();

  type Item = { ts: number; session?: SessionStat; cardio?: CardioEntry };
  const items: Item[] = [
    ...inMonth.map((s) => ({ ts: s.startedAt, session: s })),
    ...standalone.map((c) => ({ ts: c.createdAt ?? new Date(`${c.date}T12:00:00`).getTime(), cardio: c })),
  ];
  // nach Kalendertag des Eintrags gruppieren (Cardio: Datum des Eintrags)
  const dayOf = (it: Item) => (it.cardio ? new Date(`${it.cardio.date}T12:00:00`).toDateString() : new Date(it.ts).toDateString());
  items.sort((a, b) => new Date(dayOf(b)).getTime() - new Date(dayOf(a)).getTime() || b.ts - a.ts);
  const byDay = new Map<string, Item[]>();
  for (const it of items) byDay.set(dayOf(it), [...(byDay.get(dayOf(it)) ?? []), it]);
  const del = async (id: string) => {
    if (await askConfirm(tr('Das Training und alle Sets werden gelöscht.'), { ok: tr('Löschen') })) await deleteSession(id);
  };
  const cardioMin = Math.round(cardioMonth.reduce((a, c) => a + c.durationMin, 0));
  // Vergleich mit dem Vormonat – im laufenden Monat nur bis zum selben Tag, sonst wäre der Vormonat immer vorn
  const prevFrom = new Date(month.y, month.m - 1, 1).getTime();
  const prevDays = new Date(month.y, month.m, 0).getDate();
  const prevTo = today ? Math.min(new Date(month.y, month.m - 1, today + 1).getTime(), from) : from;
  const inPrev = (stats ?? []).filter((s) => s.startedAt >= prevFrom && s.startedAt < prevTo);
  const compare = (stats ?? []).some((s) => s.startedAt < prevTo) && inMonth.length + inPrev.length > 0;
  const sum = (list: SessionStat[], f: (s: SessionStat) => number) => list.reduce((a, s) => a + f(s), 0);
  const delta = (f: (s: SessionStat) => number) => (compare ? sum(inMonth, f) - sum(inPrev, f) : undefined);
  const prevName = MONTH_ONLY.format(prevFrom);

  return (
    <>
      {!embedded && <PageHeader title={tr('Verlauf')} />}
      <div className="mb-3 flex items-center justify-between">
        <IconButton label={tr('Vorheriger Monat')} onClick={() => shift(-1)}>
          <ChevronLeft size={20} />
        </IconButton>
        <h2 className="text-lg font-bold">{MONTH.format(from)}</h2>
        <IconButton label={tr('Nächster Monat')} onClick={() => !isCurrent && shift(1)} className={isCurrent ? 'opacity-30' : ''}>
          <ChevronRight size={20} />
        </IconButton>
      </div>

      <section className="rounded-card bg-slate-900">
        <dl className="grid grid-cols-3 divide-x divide-slate-800 border-b border-slate-800">
          <Stat label={tr('Trainings')} value={String(inMonth.length)} delta={delta(() => 1)} />
          <Stat label={tr('Sets')} value={String(sum(inMonth, (s) => s.sets))} delta={delta((s) => s.sets)} />
          <Stat label={tr('PRs')} value={String(sum(inMonth, (s) => s.prs))} delta={delta((s) => s.prs)} />
        </dl>
        <div className="px-4 py-3">
          {compare && (
            <p className="mb-2 text-xs text-slate-500">
              {today && today < prevDays ? tr('Im Vergleich zu {0} (jeweils 1.–{1}.)', [prevName, today]) : tr('Im Vergleich zu {0}', [prevName])}
            </p>
          )}
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAYS.map((d) => (
              <span key={d} className="text-center text-[12px] text-slate-500" aria-hidden>
                {d}
              </span>
            ))}
            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => {
              const trained = trainedDays.has(d);
              const withCardio = cardioDays.has(d);
              const date = new Date(month.y, month.m, d);
              const look = `relative flex h-8 items-center justify-center rounded-lg text-xs tabular-nums ${
                trained && withCardio
                  ? 'font-bold text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.8)]'
                  : trained
                    ? 'font-semibold text-black'
                    : withCardio
                      ? 'font-semibold text-white'
                      : 'bg-slate-800/60 text-slate-500'
              }`;
              // Montag zuerst
              const style = { background: dayBackground(trained, withCardio), gridColumnStart: d === 1 ? ((date.getDay() + 6) % 7) + 1 : undefined };
              const inner = (
                <>
                  {d}
                  {d === today && <span className={`absolute bottom-0.5 h-1 w-1 rounded-full ${trained && !withCardio ? 'bg-black' : 'bg-white'}`} />}
                </>
              );
              return trained || withCardio ? (
                <button
                  key={d}
                  type="button"
                  className={`${look} transition-transform active:scale-90`}
                  style={style}
                  aria-label={`${DAY.format(date)}${trained ? `: ${tr('Training')}` : ''}${withCardio ? ', Cardio' : ''}`}
                  onClick={() => document.getElementById(`tag-${isoOf(date.getTime())}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                >
                  {inner}
                </button>
              ) : (
                <span key={d} className={look} style={style}>
                  {inner}
                </span>
              );
            })}
          </div>
          {cardioMonth.length > 0 && (
            <p className="mt-2 text-xs text-slate-400">
              <span className="mr-1 inline-block h-2 w-2 rounded-sm" style={{ background: CARDIO }} />
              {tr('Cardio:')} {cardioMonth.length}× · {cardioMin} {tr('min')}
            </p>
          )}
        </div>
      </section>

      <Button variant="secondary" className="mt-3 w-full" onClick={() => setLate(true)}>
        <Plus size={18} /> {tr('Training nachtragen')}
      </Button>

      {stats && items.length === 0 && (
        <div className="mt-5">
          <EmptyState title={tr('Keine Trainings in diesem Monat.')} />
        </div>
      )}

      {[...byDay].map(([k, list]) => (
        <section key={k} id={`tag-${isoOf(new Date(k).getTime())}`} className="scroll-mt-2">
          <h3 className="mb-2 mt-6 text-base font-semibold text-slate-300">{dayLabel(new Date(k).getTime())}</h3>
          <div className="space-y-2">
            {list.map(({ session: s, cardio: c }) =>
              c ? (
                <CardioRow key={c.id} entry={c} onClick={() => setEditCardio(c)} />
              ) : s ? (
                // nach links wischen → Training löschen (mit Rückfrage); antippen → Zusammenfassung mit „Bearbeiten“ und „Training löschen“
                <SwipeToDelete key={s.id} rounded="rounded-card" label={tr('Löschen')} onDelete={() => del(s.id)}>
                  <Link
                    to={`/session/${s.id}${s.finished ? '/summary' : ''}`}
                    state={{ from: 'history' }}
                    // nicht als Link ziehen / Vorschau zeigen – sonst bricht das Wischen ab
                    draggable={false}
                    style={{ WebkitTouchCallout: 'none' }}
                    className="block rounded-card bg-slate-900 p-4 transition-colors active:bg-slate-800"
                  >
                    <p className="text-lg font-bold">{s.dayName}</p>
                    <p className="text-sm text-slate-500">
                      {[s.gymName, s.durationMin ? fmtMinutes(s.durationMin) : '', tn(s.sets, '{0} Set', '{0} Sets')].filter(Boolean).join(' · ')}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 empty:hidden">
                      {s.prs > 0 && (
                        <span className="chip gap-1 bg-best/15 text-best">
                          <Trophy size={12} /> {tn(s.prs, '{0} PR', '{0} PRs')}
                        </span>
                      )}
                      {!s.finished && <span className="chip bg-goal/15 text-goal-light">{tr('läuft')}</span>}
                      {cardioBySession.get(s.id)?.map((x) => (
                        <span key={x.id} className="chip gap-1 bg-cardio/25 text-cardio-light">
                          <CardioIcon kind={x.kind} size={12} /> {Math.round(x.durationMin)} {tr('min')}
                        </span>
                      ))}
                    </div>
                  </Link>
                </SwipeToDelete>
              ) : null,
            )}
          </div>
        </section>
      ))}
      <LateSession open={late} onClose={() => setLate(false)} />
      <CardioSheet open={!!editCardio} onClose={() => setEditCardio(null)} entry={editCardio ?? undefined} />
    </>
  );
}

function Stat({ label, value, unit, delta }: { label: string; value: string; unit?: string; delta?: number }) {
  return (
    <div className="px-4 py-3">
      <dd className="text-2xl font-bold tabular-nums">
        {value}
        {unit && <span className="ml-0.5 text-sm font-normal text-slate-500">{unit}</span>}
        {delta !== undefined && (
          <span className={`ml-1.5 text-sm font-semibold ${delta > 0 ? 'text-goal' : 'text-slate-500'}`}>{delta > 0 ? `+${delta}` : delta < 0 ? `−${-delta}` : '±0'}</span>
        )}
      </dd>
      <dt className="text-xs text-slate-500">{label}</dt>
    </div>
  );
}
