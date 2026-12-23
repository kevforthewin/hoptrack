import { tr } from '../../i18n';
import { isTravel, TRAVEL_GYM, travelName } from '../../domain/travel';
import { LOCALE } from '../../i18n';
import { HealthNotice } from '../legal/HealthNotice';
import { BackupReminder } from './BackupReminder';
import { useEffect, useState } from 'react';
import { Footprints, HeartPulse, MapPin, Plane } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Card, EmptyState, PageHeader, PickerBox } from '../../components/ui';
import { all, getMeta, save, setMeta } from '../../local/db';
import { applyMatches, matchCandidates, myGyms, travelBaseGym, type MatchCandidate } from '../../local/queries';
import { weekStart } from '../../domain/insights';
import { isoOf } from '../../domain/dashboard';
import { CardioSheet } from '../cardio/CardioSheet';
import { deloadState, sessionsWithWork, setDeloadThisWeek, suggestNextDay } from '../../local/plans';
import { DemoBanner, Tour, useFirstRunTour } from '../../demo/Tour';
import { hasDemo } from '../../demo/demoData';
import { SyncBadge } from '../profile/SyncBadge';
import { DayPreview } from './DayPreview';
import { AddGymModal } from '../gyms/AddGymModal';
import { DayIcon } from '../../components/DayIcon';
import { dayBackground } from '../../domain/palette';
import { shortGymName } from '../../domain/gymName';
import type { Gym } from '../../model/types';
import { planDayForGym, sessionMappingFor } from '../../local/dayPlan';
import { MachineMatchSheet } from './MachineMatchSheet';

export function HomePage() {
  const nav = useNavigate();
  const gyms = useLiveQuery(myGyms, []);
  const days = useLiveQuery(async () => {
    const [plans, days] = await Promise.all([all('plans'), all('planDays')]);
    const pm = new Map(plans.map((p) => [p.id, p]));
    return days
      .filter((d) => pm.has(d.planId))
      .sort((a, b) => pm.get(a.planId)!.order - pm.get(b.planId)!.order || a.order - b.order)
      .map((d) => ({ ...d, planName: pm.get(d.planId)!.name }));
  }, []);
  const sessions = useLiveQuery(async () => (await all('sessions')).sort((a, b) => b.startedAt - a.startedAt), []);
  const cardio = useLiveQuery(() => all('cardio'), []);
  const worked = useLiveQuery(sessionsWithWork, []);
  const deload = useLiveQuery(() => deloadState(), []);
  const [cardioOpen, setCardioOpen] = useState(false);
  const [addingGym, setAddingGym] = useState(false);
  const names = useLiveQuery(async () => {
    const [g, d] = await Promise.all([all('gyms'), all('planDays')]);
    return { gym: new Map(g.map((x) => [x.id, x.name])), day: new Map(d.map((x) => [x.id, x.name])) };
  }, []);

  const firstRun = useFirstRunTour();
  const [tourDone, setTourDone] = useState(false);
  const [gymId, setGymId] = useState('');
  const [dayId, setDayId] = useState('');
  const [nextDayId, setNextDayId] = useState<string | undefined>();
  // neu vorschlagen, sobald Pläne dazukommen (z. B. Beispieldaten nach der Tour) – eine gültige Auswahl bleibt
  const dayKey = days?.map((d) => d.id).join();
  useEffect(() => {
    if (dayKey === undefined) return;
    (async () => {
      const v = await getMeta<{ gymId: string; dayId: string }>('lastStart');
      const next = await suggestNextDay();
      const ids = dayKey.split(',');
      setNextDayId(next);
      setDayId((cur) => (cur && ids.includes(cur) ? cur : (next ?? (v?.dayId && ids.includes(v.dayId) ? v.dayId : ''))));
    })();
  }, [dayKey]);

  // Auswahl der Einheit: alle Tage, bei mehreren Plänen nach Plan gruppiert
  const plans = [...new Map((days ?? []).map((d) => [d.planId, d.planName])).entries()];
  // „heute dran“: nächster Tag des aktiven Plans
  const dueId = nextDayId;
  const dayName = (id: string) => days?.find((d) => d.id === id)?.name ?? '';

  const active = sessions?.find((s) => !s.finishedAt && Date.now() - s.startedAt < 6 * 3600_000);
  // vorausgewählt: Gym des letzten Trainings (bis du selbst eins wählst)
  const lastGym = sessions?.find((x) => gyms?.some((g) => g.id === x.gymId))?.gymId;
  // „Unterwegs“ nur auf ausdrückliche Wahl – danach ist wieder das letzte echte Gym vorausgewählt
  const validGym = isTravel(gymId) || gyms?.some((g) => g.id === gymId) ? gymId : (lastGym ?? gyms?.[0]?.id ?? '');
  const travel = isTravel(validGym);

  // Machine Matching: erstes Training in diesem Gym mit Übungen, die man woanders schon an Geräten gemacht hat → einmal gesammelt fragen
  const [matching, setMatching] = useState<MatchCandidate[] | null>(null);
  const start = async () => {
    if (dayId && validGym && !travel && !(await getMeta<Record<string, boolean>>('matchLater'))?.[validGym]) {
      const items = (await planDayForGym(dayId, validGym)).filter((i) => !i.skipped);
      const c = await matchCandidates(
        validGym,
        items.map((i) => i.exerciseId),
      );
      if (c.length) return setMatching(c);
    }
    await go(dayId);
  };
  const go = async (dayId: string) => {
    setMatching(null);
    const deload = (await deloadState()).active;
    // Vorschlag aus der Vorschau übernehmen: Übung je Bewegungsplatz und Gerät je Übung
    // unterwegs: Plan wie im zuletzt besuchten Gym (Übungen und Ersatz), aber ohne dessen Geräte
    const base = travel ? await travelBaseGym() : '';
    const mapping = !dayId ? {} : travel ? (base ? { exerciseFor: (await sessionMappingFor(dayId, base)).exerciseFor } : {}) : await sessionMappingFor(dayId, validGym);
    const s = await save('sessions', { gymId: validGym, planDayId: dayId || undefined, startedAt: Date.now(), deload: deload || undefined, ...mapping });
    // unterwegs: nicht als Standard-Gym merken
    await setMeta('lastStart', { gymId: travel ? ((await getMeta<{ gymId: string }>('lastStart'))?.gymId ?? '') : validGym, dayId });
    nav(`/session/${s.id}`);
  };

  // Neues Gym (woanders schon trainiert, hier noch nie): Geräte unbekannt → frei starten, der Plan-Tag entsteht beim Trainieren.
  // Das allererste Gym nicht: dafür ist der Plan aus der Einrichtung gerade erst passend gebaut.
  const newGym = !!validGym && !travel && !!sessions && !!worked && sessions.some((x) => worked.has(x.id)) && !sessions.some((x) => x.gymId === validGym && worked.has(x.id));
  const gymObj = gyms?.find((g) => g.id === validGym);

  if (firstRun && !tourDone && gyms?.length === 0) return <Tour onDone={() => setTourDone(true)} />;

  const ws = weekStart(Date.now());
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(ws);
    d.setDate(d.getDate() + i);
    const from = d.getTime();
    const to = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
    const iso = isoOf(from);
    const done = sessions?.filter((x) => worked?.has(x.id) && x.startedAt >= from && x.startedAt < to) ?? [];
    return {
      d,
      trained: done.length > 0,
      // Art des Trainings (bei zwei an einem Tag: das erste)
      dayName: done.length ? names?.day.get(done[done.length - 1].planDayId ?? '') : undefined,
      cardio: !!cardio?.some((c) => c.date === iso),
      today: d.toDateString() === new Date().toDateString(),
    };
  });
  const weekStartIso = isoOf(ws);
  const thisWeek = sessions?.filter((x) => worked?.has(x.id) && x.startedAt >= ws).length ?? 0;
  const cardioWeek = cardio?.filter((c) => c.date >= weekStartIso) ?? [];
  const cardioMin = Math.round(cardioWeek.reduce((a, c) => a + c.durationMin, 0));

  return (
    <>
      <PageHeader title={tr('Training')} subtitle={new Date().toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' })} right={<SyncBadge />} profile />
      <OneNotice />
      {deload?.active && (
        <div className="mb-4 flex items-center gap-3 rounded-card bg-slate-900 px-4 py-3 text-sm">
          <span className="flex-1 text-slate-400">
            <span className="block font-semibold text-white">{tr('Deload-Woche')}</span>
            {tr('Diese Woche leichter trainieren: weniger Sets, etwa 10 % weniger Gewicht.')}
          </span>
          <button type="button" className="shrink-0 font-semibold text-white" onClick={() => setDeloadThisWeek(false)}>
            {tr('Normal trainieren')}
          </button>
        </div>
      )}
      {active && (
        <Link to={`/session/${active.id}`} className="mb-4 block rounded-card bg-goal p-4 font-semibold text-black">
          {tr('▶ Laufendes Training fortsetzen · {0}', [names?.day.get(active.planDayId ?? '') ?? tr('Freies Training')])}
        </Link>
      )}

      {gyms && gyms.length === 0 && days?.length ? (
        <Card className="text-center">
          <h2 className="text-lg font-bold">{tr('Wo trainierst du?')}</h2>
          <p className="mx-auto mt-1 max-w-xs text-sm text-slate-400">{tr('Dein Plan steht. Füge noch dein Gym hinzu, dann kannst du loslegen.')}</p>
          <Button className="mt-4 w-full" onClick={() => setAddingGym(true)}>
            {tr('Gym hinzufügen')}
          </Button>
        </Card>
      ) : gyms && gyms.length === 0 ? (
        <EmptyState title={tr('Willkommen!')}>
          <p className="mb-3 text-sm">{tr('Drei kurze Fragen – dann steht dein Plan, passend zu deinem Gym.')}</p>
          <Button onClick={() => nav('/setup')}>{tr('Plan einrichten')}</Button>
        </EmptyState>
      ) : (
        <>
          <Card className="space-y-4">
            {/* auch mit nur einem Gym: „Unterwegs (einmalig)“ für Urlaub & Co. */}
            {gyms && gyms.length > 0 && (
              <div>
                <span className="label">{tr('Wo trainierst du heute?')}</span>
                <GymPicker gyms={gyms} lastVisit={new Map([...(sessions ?? [])].reverse().map((x) => [x.gymId, x.startedAt]))} value={validGym} onChange={setGymId} />
              </div>
            )}
            {/* Einheit: gleicher Kasten wie das Gym – „heute dran“ markiert, antippen öffnet die Auswahl */}
            {!!days?.length && (
              <div>
                <span className="label">{tr('Was trainierst du heute?')}</span>
                <PickerBox
                  heading
                  icon={<DayIcon name={dayId ? dayName(dayId) : undefined} size={18} />}
                  value={dayId ? dayName(dayId) || tr('Freies Training') : tr('Freies Training')}
                  badge={dayId && dayId === dueId ? <span className="chip shrink-0 bg-goal/15 text-goal-light">{tr('heute dran')}</span> : undefined}
                  label={tr('Einheit wählen')}
                  selected={dayId}
                  onChange={setDayId}
                >
                  {plans.map(([pid, pname]) => {
                    const opts = days
                      .filter((d) => d.planId === pid)
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.id === dueId ? tr('{0} – heute dran', [d.name]) : d.name}
                        </option>
                      ));
                    return plans.length > 1 ? (
                      <optgroup key={pid} label={pname}>
                        {opts}
                      </optgroup>
                    ) : (
                      opts
                    );
                  })}
                  <option value="">{tr('Freies Training')}</option>
                </PickerBox>
              </div>
            )}
            {travel && (
              <p data-testid="travel-hint" className="-mt-2 text-sm text-slate-400">
                {tr('Kein Gym nötig. Free Weights zählen wie immer, Geräte unterwegs nur zur Orientierung – deine Steigerung zuhause bleibt sauber.')}
              </p>
            )}
            {dayId && validGym && !travel && days?.some((d) => d.id === dayId) && <DayPreview dayId={dayId} gymId={validGym} />}
            {/* läuft schon ein Training, ist „fortsetzen“ oben die Hauptaktion */}
            <Button variant={active ? 'secondary' : 'primary'} className="w-full" disabled={!validGym} onClick={start}>
              {tr('Training starten')}
            </Button>
            {newGym && !!dayId && (
              <div data-testid="free-start" className="-mt-1 rounded-2xl bg-slate-800/60 p-3">
                <p className="text-sm text-slate-400">
                  <span className="font-semibold text-white">{tr('Neu im {0}?', [gymObj ? shortGymName(gymObj) : ''])}</span>{' '}
                  {tr('Du kennst die Geräte noch nicht? Starte frei und füge Übungen hinzu, wenn du sie siehst – danach speicherst du alles als Trainingstag.')}
                </p>
                <Button variant="secondary" className="mt-2 w-full" onClick={() => go('')}>
                  {tr('Frei starten')}
                </Button>
              </div>
            )}
            {days && !days.length && (
              <Link to="/setup" className="block rounded-2xl bg-goal/10 px-4 py-3 text-sm text-goal-light">
                <span className="block font-semibold text-white">{tr('Noch kein Plan?')}</span>
                {tr('Drei Fragen, dann steht er – passend zu deinem Gym ›')}
              </Link>
            )}
          </Card>
          <button type="button" className="mt-3 flex w-full items-center justify-center gap-2 py-2 text-sm font-semibold text-slate-400" onClick={() => setCardioOpen(true)}>
            <HeartPulse size={16} strokeWidth={2} /> {tr('Cardio-Einheit erfassen')}
          </button>
        </>
      )}

      <section className="mt-4 rounded-card bg-slate-900 p-4">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-lg font-bold">{tr('Diese Woche')}</h2>
          <span className="text-sm text-slate-500">
            {thisWeek} {thisWeek === 1 ? tr('Training') : tr('Trainings')}
            {cardioWeek.length > 0 && ` · ${cardioMin} min Cardio`}
          </span>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {week.map(({ d, trained, dayName, cardio: c, today }) => (
            <div key={d.toISOString()} className="py-1.5" aria-current={today ? 'date' : undefined}>
              <p className={`text-[11px] font-semibold uppercase ${today ? 'text-white' : 'text-slate-500'}`}>{d.toLocaleDateString(LOCALE, { weekday: 'short' }).slice(0, 2)}</p>
              <p className={`text-base font-bold tabular-nums ${today ? 'text-white' : 'text-slate-300'}`}>{d.getDate()}</p>
              <span
                title={[trained && (dayName ?? tr('Freies Training')), c && tr('Cardio')].filter(Boolean).join(' + ') || undefined}
                className={`mx-auto mt-1 flex h-7 w-7 items-center justify-center rounded-full text-xs ${trained && c ? 'text-white [filter:drop-shadow(0_1px_1px_rgb(0_0_0/0.7))]' : trained ? 'text-black' : c ? 'text-white' : ''}`}
                style={{ background: dayBackground(trained, c) }}
              >
                {trained ? <DayIcon name={dayName} size={18} mono /> : c ? <Footprints size={14} strokeWidth={2.2} /> : <span className="h-1.5 w-1.5 rounded-full bg-slate-700" />}
              </span>
              {/* heute: Punkt statt Rahmen */}
              <span className={`mx-auto mt-1 block h-1 w-1 rounded-full ${today ? 'bg-goal' : 'bg-transparent'}`} />
            </div>
          ))}
        </div>
      </section>

      <CardioSheet open={cardioOpen} onClose={() => setCardioOpen(false)} />
      <AddGymModal open={addingGym} onClose={() => setAddingGym(false)} stay />
      <MachineMatchSheet
        gymName={(() => {
          const g = gyms?.find((x) => x.id === validGym);
          return g ? shortGymName(g) : '';
        })()}
        candidates={matching}
        onClose={() => setMatching(null)}
        onDone={async (d) => {
          await applyMatches(validGym, d);
          await go(dayId);
        }}
        onLater={async () => {
          await setMeta('matchLater', { ...((await getMeta<Record<string, boolean>>('matchLater')) ?? {}), [validGym]: true });
          await go(dayId);
        }}
      />
    </>
  );
}

/** Höchstens ein Hinweis gleichzeitig, damit das Training oben bleibt: Beispieldaten > Gesundheit > Sicherung */
function OneNotice() {
  const state = useLiveQuery(async () => ({ demo: await hasDemo(), ack: (await getMeta<boolean>('healthAck')) ?? false }), []);
  if (!state) return null;
  if (state.demo) return <DemoBanner />;
  if (!state.ack) return <HealthNotice />;
  return <BackupReminder />;
}

/** Gym-Auswahl als Dropdown (native Auswahl), sortiert nach letztem Besuch, vorausgewählt: zuletzt genutztes Gym */
function GymPicker({ gyms, lastVisit, value, onChange }: { gyms: Gym[]; lastVisit: Map<string, number>; value: string; onChange: (id: string) => void }) {
  const current = gyms.find((g) => g.id === value);
  // zuletzt besuchte Gyms zuerst, nie besuchte alphabetisch dahinter
  const sorted = [...gyms].sort((a, b) => (lastVisit.get(b.id) ?? 0) - (lastVisit.get(a.id) ?? 0) || a.name.localeCompare(b.name, 'de'));
  return (
    <PickerBox
      icon={isTravel(value) ? <Plane size={18} /> : <MapPin size={18} />}
      value={isTravel(value) ? travelName() : current ? shortGymName(current) : tr('Gym wählen')}
      label={tr('Gym wählen')}
      selected={value}
      onChange={onChange}
    >
      {sorted.map((g) => (
        <option key={g.id} value={g.id}>
          {g.name}
        </option>
      ))}
      <option value={TRAVEL_GYM}>{tr('Unterwegs (einmalig)')}</option>
    </PickerBox>
  );
}
