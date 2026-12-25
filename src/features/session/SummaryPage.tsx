import { tn, tr, trName } from '../../i18n';
import { gymDisplayName, isTravel, travelName } from '../../domain/travel';
import { addToDay, assignSession, dayInGym, startsGymList } from '../../local/gymPlan';
import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookmarkPlus, Check, Equal, MapPin, Share, Sparkles, TrendingDown, TrendingUp, Trophy } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Button, Card, EmptyState, Modal, PageHeader } from '../../components/ui';
import { alive, all, db, patch, save } from '../../local/db';
import { activePlan, setActivePlan, suggestNextDay } from '../../local/plans';
import { dayFromSession, matchDay } from '../../domain/sessionToDay';
import { allHistMachines, counted, exerciseHistSets, travelBaseGym } from '../../local/queries';
import { bestLevel, historyLevels } from '../../domain/history';
import { summarizeSession, type ExerciseSummary } from '../../domain/summary';
import { fmtDate, fmtMinutes } from '../../domain/units';
import { isCardioExercise, type SetEntry } from '../../model/types';
import { CardioRow } from '../cardio/CardioSheet';
import { importedTitle } from '../progress/progressData';
import { askConfirm } from '../../components/confirm';
import { canGoBack, deleteSession } from '../../local/sessions';
import { isLate } from '../../local/startSession';
import { workoutRoles } from '../../domain/muscleMap';
import { splitSide } from '../../domain/exerciseDefaults';
import { MuscleLegend, MuscleMap, MuscleMapInfo } from '../../components/MuscleMap';
import { LOCALE } from '../../i18n';
import { shortGymName } from '../../domain/gymName';
import { canvasBlob, renderShareCard, shareImage, type ShareCardInput } from './shareCard';

const toWork = ({ weightKg, reps, durationSec, distanceM }: SetEntry) => ({ weightKg, reps, durationSec, distanceM });

export function SummaryPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const navState = useLocation().state as { from?: string; open?: number; late?: boolean } | null;
  const fromHistory = navState?.from === 'history';
  const data = useLiveQuery(async () => {
    const session = await db.sessions.get(id);
    if (!alive(session)) return null;
    const [sets, gym, day, machines] = await Promise.all([
      db.sets.where('sessionId').equals(id).toArray(),
      db.gyms.get(session.gymId),
      session.planDayId ? db.planDays.get(session.planDayId) : undefined,
      allHistMachines(),
    ]);
    const groups = new Map<string, SetEntry[]>();
    for (const s of sets.filter(counted).sort((a, b) => a.createdAt - b.createdAt)) {
      const k = `${s.exerciseId}|${s.machineId ?? ''}`;
      groups.set(k, [...(groups.get(k) ?? []), s]);
    }
    const items = await Promise.all(
      [...groups.values()].map(async (list) => {
        const first = list[0];
        const exercise = await db.exercises.get(first.exerciseId);
        const machine = first.machineId ? await db.gymMachines.get(first.machineId) : undefined;
        const hist = await exerciseHistSets(first.exerciseId);
        const travel = isTravel(session.gymId);
        const free = !!exercise?.freeWeight || (!machine && !travel);
        const levels = historyLevels(
          { machine, exerciseId: first.exerciseId, freeWeight: free },
          hist.filter((h) => h.date < session.startedAt),
          machines,
          id,
        );
        const used = bestLevel(levels, free);
        return {
          exercise:
            exercise && !isCardioExercise(exercise) && !list.every((x) => x.isWarmup)
              ? // Arbeitssätze wie im Fortschritt: einseitige Übungen (links/rechts getrennt) je Seite halb
                {
                  id: exercise.id,
                  muscleGroup: exercise.muscleGroup,
                  sets: list.filter((x) => !x.isWarmup).reduce((a, x) => a + (x.side || splitSide(exercise.name).side ? 0.5 : 1), 0),
                }
              : undefined,
          stationId: `${first.exerciseId}|${first.machineId ?? ''}`,
          label:
            // Gerätename nur zeigen, wenn er mehr sagt als der Übungsname (nicht „Bankdrücken (Langhantel) · Bankdrücken“)
            machine && !(exercise?.name ?? '').toLowerCase().includes(machine.label.trim().toLowerCase())
              ? `${trName(exercise?.name)} · ${machine.label}`
              : trName(exercise?.name ?? '?'),
          type: exercise?.type ?? 'weight_reps',
          sets: list.sort((a, b) => a.setIndex - b.setIndex).map(toWork),
          history: used?.sessions.map((s) => s.sets) ?? [],
          noCompare: travel && !exercise?.freeWeight,
        } as const;
      }),
    );
    const cardio = (await db.cardio.toArray()).filter((c) => c.sessionId === id && !c.deletedAt);
    // im Training dazugenommene Übungen, die (noch) nicht im Plan-Tag stehen
    const extras: { exerciseId: string; name: string; sets: number }[] = [];
    const planGymId = isTravel(session.gymId) ? await travelBaseGym(session.startedAt) : session.gymId;
    if (day) {
      const pdes = await dayInGym(day.id, planGymId);
      // im Plan = Übung in diesem Gym, ihre Vorlage und was im Training dafür gewählt/getauscht wurde
      const inPlan = new Set([...pdes.flatMap((p) => [p.exerciseId, p.rowExerciseId]), ...Object.values(session.exerciseFor ?? {})]);
      const work = sets.filter(counted).filter((x) => !x.isWarmup && !inPlan.has(x.exerciseId));
      for (const exId of new Set(work.map((x) => x.exerciseId))) {
        const ex = await db.exercises.get(exId);
        if (!ex || isCardioExercise(ex)) continue;
        const n = work.filter((x) => x.exerciseId === exId).length;
        extras.push({ exerciseId: exId, name: ex.name, sets: Math.min(5, Math.max(2, ex.unilateral ? Math.round(n / 2) : n)) });
      }
    }
    return {
      extras,
      planDayId: day?.id,
      planGymId,
      session,
      gymName: gymDisplayName(session.gymId, gym?.name),
      gymShort: isTravel(session.gymId) ? travelName() : gym ? shortGymName(gym) : '',
      dayName: day?.name ?? importedTitle(session) ?? tr('Freies Training'),
      summary: summarizeSession(items),
      roles: workoutRoles(items.flatMap((i) => (i.exercise ? [i.exercise] : []))),
      cardio,
    };
  }, [id]);

  // frei trainiert: die Karte bleibt nach dem Speichern als Bestätigung stehen
  const free = useRef<boolean | undefined>(undefined);
  if (data && free.current === undefined) free.current = !data.session.planDayId;
  if (data === undefined) return null;
  if (data === null)
    return (
      <>
        <PageHeader title={tr('Zusammenfassung')} back={() => nav('/')} />
        <EmptyState title={tr('Training nicht gefunden.')} />
      </>
    );
  const s = data.summary;
  // aus dem Verlauf geöffnet → zurück in den Verlauf; direkt nach dem Training → Startseite
  const back = () => ((fromHistory || navState?.late) && canGoBack() ? nav(-1) : nav('/', { replace: true }));
  const del = async () => {
    if (!(await askConfirm(tr('Das Training und alle Sets werden gelöscht.'), { ok: tr('Löschen') }))) return;
    await deleteSession(data.session.id);
    back();
  };
  const { startedAt, finishedAt } = data.session;
  const duration = finishedAt && finishedAt > startedAt && finishedAt - startedAt < 5 * 3600000 ? Math.max(1, Math.round((finishedAt - startedAt) / 60000)) : 0;
  return (
    <>
      {/* offene Sets: noch nicht „geschafft“ – neutraler Titel */}
      <PageHeader
        title={
          fromHistory
            ? data.dayName
            : navState?.late
              ? tr('Nachgetragen')
              : navState?.open
                ? tr('Zusammenfassung')
                : s.prs.length
                  ? tr('Starkes Training')
                  : tr('Geschafft, gut gemacht!')
        }
        back={back}
      />
      {/* direkt nach „Fertig“ mit offenen Sätzen: Rückweg ins laufende Training statt Rückfrage vorher */}
      {!!navState?.open && !fromHistory && (
        <div className="mb-4 flex items-center gap-3 rounded-card bg-slate-900 px-4 py-3 text-sm" data-testid="open-sets">
          <span className="flex-1 text-slate-400">{tn(navState.open, 'Noch {0} Set offen.', 'Noch {0} Sets offen.')}</span>
          <button
            type="button"
            className="shrink-0 font-semibold text-white"
            onClick={async () => {
              await patch('sessions', data.session.id, { finishedAt: undefined });
              nav(`/session/${data.session.id}`, { replace: true });
            }}
          >
            {tr('Weiter trainieren')}
          </button>
        </div>
      )}
      <p className="-mt-2 mb-4 text-sm text-slate-500">{[!fromHistory && data.dayName, data.gymName, fmtDate(data.session.startedAt)].filter(Boolean).join(' · ')}</p>
      <div className="space-y-4">
        {/* nachgetragen: Dauer unbekannt */}
        <dl className={`grid gap-2 text-center ${isLate(data.session) ? 'grid-cols-2' : 'grid-cols-3'}`}>
          {!isLate(data.session) && <Tile label={tr('Dauer')} value={duration ? fmtMinutes(duration) : '–'} />}
          <Tile label={tr('Sets')} value={String(s.workSets)} />
          <Tile label={tr('PRs')} value={String(s.prs.length)} highlight={s.prs.length > 0} />
        </dl>
        {data.roles.primary.length > 0 && (
          <section className="flex items-center gap-4 rounded-2xl bg-slate-900 p-3" aria-label={tr('Trainierte Muskeln')}>
            <MuscleMap roles={data.roles} className="w-40 shrink-0" />
            <div className="min-w-0 space-y-2">
              <div className="-my-1 flex items-center gap-0.5">
                <h2 className="text-sm font-semibold">{tr('Trainierte Muskeln')}</h2>
                <MuscleMapInfo />
              </div>
              <MuscleLegend roles={data.roles} />
            </div>
          </section>
        )}
        {data.cardio.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-sm font-semibold">{tr('Cardio')}</h2>
            {data.cardio.map((c) => (
              <CardioRow key={c.id} entry={c} />
            ))}
          </section>
        )}
        <Group icon={<Trophy size={16} className="text-best" />} title={tr('Neue PRs')} items={s.prs} accent="text-best" />
        <Group icon={<TrendingUp size={16} className="text-goal" />} title={tr('Gesteigert')} items={s.up} accent="text-goal" />
        <Group icon={<Equal size={16} className="text-slate-500" />} title={tr('Wie letztes Mal')} items={s.same} accent="text-slate-500" />
        <Group icon={<TrendingDown size={16} className="text-slate-300" />} title={tr('Weniger als letztes Mal')} items={s.down} accent="text-slate-300" />
        <Group icon={<Sparkles size={16} className="text-slate-400" />} title={tr('Zum ersten Mal')} items={s.first} accent="text-slate-500" />
        <Group icon={<MapPin size={16} className="text-slate-400" />} title={tr('Unterwegs an Geräten – ohne Vergleich')} items={s.other} accent="text-slate-500" />
        {data.planDayId && data.extras.length > 0 && <AddToPlan planDayId={data.planDayId} gymId={data.planGymId} dayName={data.dayName} extras={data.extras} />}
        {free.current && s.exercises > 0 && <SaveAsDay sessionId={data.session.id} gymId={data.session.gymId} gymName={data.gymShort} />}
        {/* nur wenn es etwas zu vergleichen gab – nach dem allerersten Training ist alles „Zum ersten Mal“ */}
        {s.prs.length + s.up.length + s.same.length + s.down.length > 0 && (
          <p className="text-xs text-slate-500">{tr('Verglichen mit deinem letzten Training an diesem Gerät.')}</p>
        )}
        {s.workSets + data.cardio.length > 0 && (
          <ShareButton
            card={{
              dayName: data.dayName,
              gymName: data.gymShort,
              date: new Date(startedAt).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
              duration: duration ? fmtMinutes(duration) : '–',
              summary: s,
              roles: data.roles,
            }}
          />
        )}
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => nav(`/session/${data.session.id}`)}>
            {tr('Bearbeiten')}
          </Button>
          {!fromHistory && (
            <Button className="flex-1" onClick={back}>
              {tr('Fertig')}
            </Button>
          )}
        </div>
        <button type="button" className="w-full py-3 text-sm font-semibold text-red-400 active:opacity-60" onClick={del}>
          {tr('Training löschen')}
        </button>
      </div>
    </>
  );
}

/** Teilen ohne Feed: Story-Bild als Vorschau, dann übers Teilen-Menü des Handys (sonst als Bild speichern) */
function ShareButton({ card }: { card: ShareCardInput }) {
  const [open, setOpen] = useState(false);
  const [img, setImg] = useState<{ blob: Blob; url: string } | null>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    if (!open) return;
    let live = true;
    let url = '';
    setMsg('');
    renderShareCard(card)
      .then(canvasBlob)
      .then((blob) => {
        url = URL.createObjectURL(blob);
        if (live) setImg({ blob, url });
      })
      .catch(() => live && setMsg(tr('Bild konnte nicht erstellt werden.')));
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
      setImg(null);
    };
    // card wird beim Öffnen gelesen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const canShareFiles = typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [new File([''], 'x.png', { type: 'image/png' })] });
  return (
    <>
      <Button variant="secondary" className="w-full" onClick={() => setOpen(true)}>
        <Share size={18} /> {tr('Training teilen')}
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title={tr('Training teilen')}>
        <div className="space-y-3">
          <div className="mx-auto aspect-[9/16] max-h-[55vh] overflow-hidden rounded-2xl bg-slate-900">
            {img && <img src={img.url} alt={tr('Vorschau des Bildes')} className="h-full w-full object-contain" data-testid="share-preview" />}
          </div>
          <p className="text-center text-xs text-slate-500">{tr('Nur ein Bild – kein Konto, kein Feed nötig.')}</p>
          {msg && <p className="text-center text-sm text-slate-400">{msg}</p>}
          <Button
            className="w-full"
            disabled={!img}
            onClick={async () => {
              if (!img) return;
              const r = await shareImage(img.blob, `hoptrack-${card.dayName.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}.png`, card.dayName);
              if (r === 'saved') setMsg(tr('Bild gespeichert.'));
              else if (r === 'shared') setOpen(false);
            }}
          >
            {canShareFiles ? tr('Teilen') : tr('Bild speichern')}
          </Button>
        </div>
      </Modal>
    </>
  );
}

function Tile({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="rounded-2xl bg-slate-900 py-3">
      <dd className={`text-lg font-bold tabular-nums ${highlight ? 'text-best' : ''}`}>{value}</dd>
      <dt className="text-xs text-slate-500">{label}</dt>
    </div>
  );
}

function Group({ icon, title, items, accent }: { icon: React.ReactNode; title: string; items: ExerciseSummary[]; accent: string }) {
  if (!items.length) return null;
  return (
    <section>
      <h2 className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold">
        {icon}
        {title} <span className="font-normal text-slate-500">· {items.length}</span>
      </h2>
      <Card className="divide-y divide-slate-800 p-0">
        {items.map((it) => (
          <div key={it.stationId} className="flex items-baseline justify-between gap-2 px-4 py-2 text-sm">
            <span>{it.label}</span>
            <span className="shrink-0 text-right">
              <span className="tabular-nums">{it.best}</span>
              <span className={`ml-2 text-xs ${accent}`}>{it.detail}</span>
            </span>
          </div>
        ))}
      </Card>
    </section>
  );
}

/**
 * Freies Training als Trainingstag speichern: Übungen, Reihenfolge, Sätze und Wiederholungen werden übernommen.
 * Ziel: aktiver Plan, ein anderer Plan oder ein neuer Plan.
 */
function SaveAsDay({ sessionId, gymId, gymName }: { sessionId: string; gymId: string; gymName: string }) {
  const data = useLiveQuery(async () => {
    const [sets, exercises, plans, days, pdes, active, next] = await Promise.all([
      db.sets.where('sessionId').equals(sessionId).toArray(),
      all('exercises'),
      all('plans'),
      all('planDays'),
      all('planDayExercises'),
      activePlan(),
      suggestNextDay(),
    ]);
    const ex = new Map(exercises.map((e) => [e.id, e]));
    const items = dayFromSession(sets, ex).items;
    const mine = days.filter((d) => d.planId === active?.id).sort((a, b) => a.order - b.order);
    const match = matchDay(
      items.map((x) => x.exerciseId),
      mine.map((d) => ({ id: d.id, exerciseIds: pdes.filter((p) => p.planDayId === d.id).map((p) => p.exerciseId) })),
      ex,
      next,
    );
    const starts = new Set<string>();
    for (const d of mine) if (await startsGymList(d.id, gymId, items.length)) starts.add(d.id);
    return { sets, exercises: ex, plans: [...plans].sort((a, b) => a.order - b.order), days, active, mine, match, starts };
  }, [sessionId, gymId]);
  const [dayPick, setDayPick] = useState<string | null>(null);
  const [planId, setPlanId] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ to: string; title: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  if (saved)
    return (
      <Card className="flex items-center gap-3 bg-goal/10">
        <Check size={20} className="shrink-0 text-goal" />
        <span className="min-w-0 flex-1 text-sm">
          <span className="block font-semibold">{saved.title}</span>
          <span className="text-slate-400">{saved.text}</span>
        </span>
        <Link to={saved.to} className="shrink-0 text-sm font-semibold text-white underline underline-offset-2">
          {tr('Ansehen')}
        </Link>
      </Card>
    );
  if (!data) return null;
  const { mine } = data;
  const target = planId ?? data.active?.id ?? '';
  const taken = data.days.filter((d) => d.planId === target).map((d) => d.name);
  const draft = dayFromSession(data.sets, data.exercises, taken);
  const dayName = name ?? draft.name;
  /** gewählter Plantag; '' = neuer Tag */
  const picked = dayPick ?? data.match ?? '';
  const day = mine.find((d) => d.id === picked);
  const newList = !!day && data.starts.has(day.id);

  const store = async () => {
    setBusy(true);
    if (day) {
      await assignSession(sessionId, day.id, draft.items);
      return setSaved({
        to: `/plan/${day.planId}?day=${day.id}`,
        title: newList ? tr('Dein {0} im {1} steht', [day.name, gymName]) : tr('Als {0} gespeichert', [day.name]),
        text: newList ? tr('Beim nächsten Mal hier stehen diese Übungen bereit.') : tr('Danach geht es mit dem nächsten Tag weiter.'),
      });
    }
    let pid = target;
    let pname = data.plans.find((p) => p.id === pid)?.name;
    if (!pid) {
      const plan = await save('plans', { name: tr('Mein Plan'), order: data.plans.length });
      pid = plan.id;
      pname = plan.name;
      await setActivePlan(plan.id);
    }
    const order = data.days.filter((d) => d.planId === pid).length;
    const created = await save('planDays', { planId: pid, name: dayName.trim() || draft.name, order });
    for (const [k, it] of draft.items.entries())
      await save('planDayExercises', { planDayId: created.id, exerciseId: it.exerciseId, order: k, sets: it.sets, repMin: it.repMin, repMax: it.repMax });
    await assignSession(sessionId, created.id, draft.items);
    setSaved({
      to: `/plan/${pid}`,
      title: tr('„{0}“ gespeichert', [created.name]),
      text: tr('im Plan „{0}“ – nächstes Mal schlagen wir dir die Gewichte vor.', [pname ?? tr('Mein Plan')]),
    });
  };
  const count = tn(draft.items.length, '{0} Übung', '{0} Übungen');

  return (
    <Card className="space-y-3">
      <div className="flex items-start gap-3">
        <BookmarkPlus size={20} className="mt-0.5 shrink-0 text-goal" />
        <div>
          <h2 className="text-lg font-bold">{mine.length ? tr('Welches Training war das?') : tr('Als Trainingstag speichern?')}</h2>
          <p className="text-sm text-slate-400">
            {newList
              ? tr('Das wird dein {0} im {1}: {2}. Deine anderen Gyms bleiben, wie sie sind.', [day!.name, gymName, count])
              : day
                ? tr('Zählt als dein {0}. Dein Plan bleibt, wie er ist.', [day.name])
                : tr('{0} {1} in dieser Reihenfolge, mit deinen Sets und Reps – nächstes Mal schlagen wir dir die Gewichte vor.', [
                    draft.items.length,
                    draft.items.length === 1 ? tr('Übung') : tr('Übungen'),
                  ])}
          </p>
        </div>
      </div>
      {mine.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={tr('Welches Training war das?')}>
          {[...mine, { id: '', name: tr('Neuer Tag') }].map((d) => (
            <button
              key={d.id}
              type="button"
              role="radio"
              aria-checked={picked === d.id}
              className={`chip px-3.5 py-2 text-sm ${picked === d.id ? 'bg-white text-black' : 'bg-slate-800 text-slate-300'}`}
              onClick={() => setDayPick(d.id)}
            >
              {d.name}
            </button>
          ))}
        </div>
      )}
      {!day && (
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="label">{tr('Name')}</span>
            <input className="input" value={dayName} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="block">
            <span className="label">{tr('Plan')}</span>
            <select className="input" value={target} onChange={(e) => setPlanId(e.target.value)}>
              {data.plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
              <option value="">{tr('Neuer Plan')}</option>
            </select>
          </label>
        </div>
      )}
      <Button variant="secondary" className="w-full" disabled={busy} onClick={store}>
        {tr('Speichern')}
      </Button>
    </Card>
  );
}

/** Im Gym neu entdeckt → einmal fragen, ob die Übung künftig zum Plan-Tag gehört */
function AddToPlan({ planDayId, gymId, dayName, extras }: { planDayId: string; gymId: string; dayName: string; extras: { exerciseId: string; name: string; sets: number }[] }) {
  const [no, setNo] = useState<string[]>([]);
  const open = extras.filter((e) => !no.includes(e.exerciseId));
  if (!open.length) return null;
  return (
    <Card className="space-y-3">
      {open.map((e) => (
        <div key={e.exerciseId}>
          <p className="text-sm">
            <span className="font-semibold">{trName(e.name)}</span> {tr('in den Plan „')}
            {dayName}
            {tr('“ aufnehmen?')}
          </p>
          <div className="mt-2 flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => addToDay(planDayId, gymId, e.exerciseId, { sets: e.sets })}>
              Ja
            </Button>
            <Button variant="secondary" className="flex-1" onClick={() => setNo([...no, e.exerciseId])}>
              {tr('Nein')}
            </Button>
          </div>
        </div>
      ))}
    </Card>
  );
}
