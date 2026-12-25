import { tr, trName } from '../../i18n';
import { gymDisplayName, isTravel } from '../../domain/travel';
import { useToggle } from '../../local/settings';
import { useWakeLock } from '../../local/wakeLock';
import { splitOfDayName } from '../../domain/exerciseGroups';
import { CleanupHint } from '../exercises/ExerciseCleanupPage';
import { askConfirm } from '../../components/confirm';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { compareExercises } from '../../domain/exerciseOrder';
import { ExerciseName, splitName } from '../../components/ExerciseName';
import { Check, ChevronLeft, ChevronRight, HeartPulse, Link2, List, Plus } from 'lucide-react';
import { fmtNumber, fmtShortDate } from '../../domain/units';
import { hiddenUnits, REASON_TEXT } from '../../domain/sessionVisibility';
import { splitSide } from '../../domain/exerciseDefaults';
import { MuscleShot } from '../../components/MuscleShot';
import { deloadSets } from '../../domain/deload';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useParams } from 'react-router-dom';
import { Button, EmptyState, Modal, PageHeader } from '../../components/ui';
import { alive, all, db, getMeta, patch, remove, save, setMeta } from '../../local/db';
import { SwipeToDelete } from '../../components/SwipeToDelete';
import { ExerciseBrowser } from '../../components/ExerciseBrowser';
import { canGoBack, deleteSession } from '../../local/sessions';
import { isLate } from '../../local/startSession';
import { reducedMotion, useFlip } from '../../components/motion';
import { createPortal } from 'react-dom';
import { lastMachineFor, matchInGym, myGyms, prescriptionOf, travelBaseGym } from '../../local/queries';
import { exerciseNoteId } from '../../local/notes';
import { addToDay, dayInGym, removeFromDay } from '../../local/gymPlan';
import { planDayForGym } from '../../local/dayPlan';
import { alternativesFor, isCompound } from '../../domain/slots';
import { ReplaceExerciseModal } from './ReplaceExerciseModal';
import { isCardioExercise, type CardioEntry, type Exercise, type GymMachine, type PlanDayExercise, type SetEntry, type Split } from '../../model/types';
import { CardioRow, CardioSheet } from '../cardio/CardioSheet';
import { ExerciseCard, PickMachineModal } from './ExerciseCard';
import { RestTimer } from './RestTimer';
import { Effort, SavedLine, type Saved } from './SetBoard';
import { scoreOf, shortSet } from './setFormat';

interface Unit {
  key: string;
  exercise: Exercise;
  pde?: PlanDayExercise;
}

type Side = 'links' | 'rechts';

/** nach dem Speichern kurz gesperrt: ein Doppeltipp speichert nicht zwei Sets */
const LOCK_MS = 650;
const SAVED_NOTE_MS = 7000;

const exOfKey = (k: string) => k.split(':')[1];

export function ActiveSessionPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  // optional: Bildschirm im Training anlassen (Profil → Einstellungen)
  useWakeLock(!!useToggle('keepAwake'));
  const data = useLiveQuery(async () => {
    const session = await db.sessions.get(id);
    if (!alive(session)) return null;
    const [gym, day, pdes, sets, machines, exercises, cardio] = await Promise.all([
      db.gyms.get(session.gymId),
      session.planDayId ? db.planDays.get(session.planDayId) : undefined,
      session.planDayId ? db.planDayExercises.where('planDayId').equals(session.planDayId).toArray() : [],
      db.sets.where('sessionId').equals(id).toArray(),
      db.gymMachines.where('gymId').equals(session.gymId).toArray(),
      all('exercises'),
      all('cardio'),
    ]);
    return {
      session,
      gym,
      day,
      pdes: pdes.filter(alive).sort((a, b) => a.order - b.order),
      sets: sets.filter(alive).sort((a, b) => a.createdAt - b.createdAt),
      machines: machines.filter(alive),
      exercises: new Map(exercises.map((e) => [e.id, e])),
      cardio: cardio.filter((c) => c.sessionId === id).sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0)),
    };
  }, [id]);

  // unterwegs: der Plan folgt dem zuletzt besuchten eigenen Gym (welche Übungen dort weggelassen bzw. ersetzt sind)
  const travelSession = isTravel(data?.session.gymId);
  const baseGym = useLiveQuery(async () => (travelSession && data ? travelBaseGym(data.session.startedAt) : ''), [travelSession, data?.session.startedAt]);
  const planGym = travelSession ? baseGym : data?.session.gymId;
  /** Übungen dieses Tages in diesem Gym: Plan-Eintrag → Übung dort */
  const dayId = data?.session.planDayId;
  const here = useLiveQuery(
    async () => (planGym === undefined ? undefined : new Map((dayId ? await dayInGym(dayId, planGym) : []).map((p) => [p.id, p.exerciseId]))),
    [dayId, planGym],
  );
  // erst zeigen, wenn klar ist, welche Übungen weggelassen sind (sonst blitzen kurz alle auf) – danach nie wieder ausblenden
  const planReady = useRef(false);
  if (here) planReady.current = true;
  const [picking, setPicking] = useState<Unit | null>(null);
  // „In Gym X weglassen“ ergibt nur Sinn, wenn du in mehr als einem Gym trainierst
  const gymCount = useLiveQuery(async () => (await myGyms()).length, []);
  /** „Andere Übung“: Plan-Übung in diesem Gym ersetzen */
  const [replacing, setReplacing] = useState<Unit | null>(null);
  const [addingExercise, setAddingExercise] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const listRoot = useRef<HTMLDivElement>(null);
  useFlip(listRoot);
  /** aktuelle Übung; ohne Wahl die erste, die noch nicht fertig ist. `wasDone`: fertige Übung zum Ändern geöffnet */
  const [focus, setFocus] = useState<{ key: string; wasDone: boolean } | null>(null);
  /** einseitige Übungen: von Hand gewählte Seite – sonst abwechselnd (die mit weniger Sets) */
  const [sidePick, setSidePick] = useState<{ key: string; side: Side } | null>(null);
  /** „+“ an den Sets: so viele Working Sets sollen es werden (je Übung und Seite) */
  const [more, setMore] = useState<Record<string, number>>({});
  const [listOpen, setListOpen] = useState(false);
  const [saved, setSaved] = useState<{ set: SetEntry; label: string; pr: boolean; key: string; side?: Side; fresh: boolean } | null>(null);
  const [locked, setLocked] = useState(false);
  useEffect(() => {
    if (!locked) return;
    const t = setTimeout(() => setLocked(false), LOCK_MS);
    return () => clearTimeout(t);
  }, [locked]);
  useEffect(() => {
    if (!saved?.fresh) return;
    const t = setTimeout(() => setSaved((x) => x && { ...x, fresh: false }), SAVED_NOTE_MS);
    return () => clearTimeout(t);
  }, [saved]);
  /** zuletzt weggewischte Übung – kurz „Rückgängig“ anbieten */
  const [undo, setUndo] = useState<{ text: string; run: () => Promise<unknown> } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 5000);
    return () => clearTimeout(t);
  }, [undo]);
  /** Wisch-Geste einmal vorführen, bis sie einmal gesehen wurde */
  const swipeHintSeen = useLiveQuery(async () => !!(await getMeta<boolean>('swipeHintSeen')), []);
  const [cardioSheet, setCardioSheet] = useState<{ entry?: CardioEntry } | null>(null);

  const units: Unit[] = useMemo(() => {
    if (!data) return [];
    const { session, pdes, sets, exercises } = data;
    // Ersatz (im Gym gemerkt oder nur heute) steht in exerciseFor
    const used = new Set([...Object.keys(session.exerciseFor ?? {}), ...(session.shown ?? []), ...(session.skipped ?? [])]);
    const done = new Set(sets.map((s) => s.exerciseId));
    const planUnits = pdes
      .map((p) => ({ key: p.id, exercise: exercises.get(session.exerciseFor?.[p.id] || here?.get(p.id) || p.exerciseId)!, pde: p }))
      // Übungen, die nur in anderen Gyms drankommen, gehören nicht zu diesem Training – außer sie wurden hier schon gemacht
      .filter((u) => u.exercise && (!here || here.has(u.key) || used.has(u.key) || done.has(u.exercise.id)));
    const extraKeys = (session.order ?? []).filter((k) => k.startsWith('ex:'));
    const extras = extraKeys.map((k) => ({ key: k, exercise: exercises.get(exOfKey(k))! })).filter((u) => u.exercise);
    // Sätze ohne passende Einheit (z. B. importiert) als eigene Einheiten zeigen
    const covered = new Set([...planUnits, ...extras].map((u) => u.exercise.id));
    const orphans = [...new Set(sets.filter((s) => !covered.has(s.exerciseId)).map((s) => s.exerciseId))]
      .map((ex) => ({ key: `ex:${ex}:imp`, exercise: exercises.get(ex)! }))
      .filter((u) => u.exercise);
    const list = [...planUnits, ...extras, ...orphans];
    const order = session.order ?? [];
    const rank = (k: string) => {
      const i = order.indexOf(k);
      return i === -1 ? 1000 : i;
    };
    return list
      .map((u, i) => ({ u, i }))
      .sort((a, b) => rank(a.u.key) - rank(b.u.key) || a.i - b.i)
      .map((x) => x.u);
  }, [data, here]);

  // Ersatz pro Gym übernehmen (falls das Training nicht über die Vorschau gestartet wurde) und Geräte zuordnen
  // (zuletzt in diesem Gym genutztes Gerät der Übung)
  useEffect(() => {
    if (!data || !here || planGym === undefined) return;
    const ef = data.session.exerciseFor ?? {};
    const mf = data.session.machineFor ?? {};
    const gymId = planGym;
    const insteadMissing = units.filter((u) => u.pde && here.has(u.key) && here.get(u.key) !== u.pde.exerciseId && !(u.key in ef));
    const machineMissing = units.filter((u) => !(u.key in mf) && !insteadMissing.includes(u));
    if (!insteadMissing.length && !machineMissing.length) return;
    (async () => {
      const nextEf = { ...ef };
      for (const u of insteadMissing) nextEf[u.key] = here.get(u.key)!;
      const planned = data.session.planDayId ? await planDayForGym(data.session.planDayId, gymId) : [];
      const nextMf = { ...mf };
      for (const u of machineMissing) {
        const p = travelSession ? undefined : planned.find((x) => x.id === u.key && x.exerciseId === u.exercise.id && x.machineId);
        const m = travelSession ? undefined : (p?.machineId ?? (await lastMachineFor(data.session.gymId, u.exercise.id)));
        if (m) nextMf[u.key] = m;
        else if (u.exercise.freeWeight) nextMf[u.key] = '';
      }
      const changed = Object.keys(nextEf).length !== Object.keys(ef).length || Object.keys(nextMf).length !== Object.keys(mf).length;
      if (changed) await patch('sessions', data.session.id, { exerciseFor: nextEf, machineFor: nextMf });
    })();
  }, [data, units, here, planGym, travelSession]);

  // Supersatz: nach einem Satz direkt zur nächsten Übung des Supersatzes springen (abwechselnd)
  const newest = data?.sets.reduce<SetEntry | undefined>((a, x) => (!a || x.createdAt > a.createdAt ? x : a), undefined);
  const seenNewest = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!data) return;
    const before = seenNewest.current;
    seenNewest.current = newest?.id ?? '';
    if (before === undefined || !newest || newest.id === before || newest.isWarmup || (!data.session.finishedAt && Date.now() - newest.createdAt > 15_000)) return;
    const idx = units.findIndex((u) => u.pde && u.exercise.id === newest.exerciseId);
    if (idx < 0) return;
    let a = idx;
    while (a > 0 && units[a].pde?.supersetWithPrev) a--;
    let b = idx;
    while (b < units.length - 1 && units[b + 1].pde?.supersetWithPrev) b++;
    if (a === b) return;
    const chain = units.slice(a, b + 1);
    const skipped = new Set(data.session.skipped ?? []);
    const work = (u: Unit) => data.sets.filter((x) => x.exerciseId === u.exercise.id && !x.isWarmup).length;
    for (let k = 1; k <= chain.length; k++) {
      const u = chain[(idx - a + k) % chain.length];
      if (!skipped.has(u.key) && work(u) < prescriptionOf(u.pde).sets * (u.exercise.unilateral ? 2 : 1)) {
        setFocus({ key: u.key, wasDone: false });
        setSidePick(null);
        return;
      }
    }
  }, [!!data, newest?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (data === undefined || !planReady.current) return null;
  if (data === null)
    return (
      <>
        <PageHeader title={tr('Training')} back={() => nav('/')} />
        <EmptyState title={tr('Training nicht gefunden.')} />
      </>
    );

  const { session, gym, day, sets, machines } = data;
  // „Unterwegs“: kein Gym-Eintrag, keine Geräte anlegen, nichts fürs Gym merken
  const travel = isTravel(session.gymId);
  const late = isLate(session);
  const gymLabel = gymDisplayName(session.gymId, gym?.name);
  const mf = session.machineFor ?? {};
  const machineOf = (u: Unit) => machines.find((m) => m.id === mf[u.key]);
  const setsOf = (u: Unit): SetEntry[] => {
    const sameEx = units.filter((x) => x.exercise.id === u.exercise.id);
    const mine = sets.filter((s) => s.exerciseId === u.exercise.id);
    if (sameEx.length <= 1) return mine;
    return mine.filter((s) => (s.machineId ?? '') === (mf[u.key] ?? ''));
  };

  const endedEarly = (u: Unit) => !!session.endedEarly?.includes(u.key);
  const workOf = (list: SetEntry[]) => list.filter((s) => !s.isWarmup).length;
  const sideSets = (u: Unit, side?: Side) => (side ? setsOf(u).filter((x) => (x.side ?? 'links') === side) : setsOf(u));
  /** Working Sets, die es werden sollen – bei einseitigen Übungen je Seite */
  const plannedSide = (u: Unit, side?: Side) => {
    const n = prescriptionOf(u.pde).sets;
    return Math.max(workOf(sideSets(u, side)), endedEarly(u) ? 0 : session.deload ? deloadSets(n) : n, more[`${u.key}${side ?? ''}`] ?? 0);
  };
  const plannedOf = (u: Unit) => (u.exercise.unilateral ? plannedSide(u, 'links') + plannedSide(u, 'rechts') : plannedSide(u));
  /** Übung vorzeitig beenden: offene Sätze entfallen, die nächste Übung ist dran */
  const endGroup = (g: Unit[]) => {
    setMore((m) => Object.fromEntries(Object.entries(m).filter(([k]) => !g.some((u) => k.startsWith(u.key)))));
    return patch('sessions', session.id, { endedEarly: [...(session.endedEarly ?? []).filter((k) => !g.some((u) => u.key === k)), ...g.map((u) => u.key)] });
  };
  /** Übung beenden (Knopf oder Karte wegwischen): angefangen → offene Sätze entfallen, ohne Satz → heute weglassen. Mit Rückgängig. */
  const dismissGroup = async (g: Unit[]) => {
    const before = { skipped: session.skipped ?? [], endedEarly: session.endedEarly ?? [], order: session.order };
    const started = g.some((u) => setsOf(u).some((s) => !s.isWarmup));
    const name = trName(g[0].exercise.name);
    if (started) await endGroup(g);
    else if (g.every((u) => !u.pde)) {
      // selbst hinzugefügt und noch leer: ganz entfernen statt „weggelassen“-Liste
      await setOrder(units.filter((x) => !g.some((u) => u.key === x.key)).map((x) => x.key));
    } else {
      await patch('sessions', session.id, { skipped: [...before.skipped.filter((k) => !g.some((u) => u.key === k)), ...g.map((u) => u.key)] });
    }
    setUndo({ text: started ? tr('{0} beendet', [name]) : tr('{0} heute weggelassen', [name]), run: () => patch('sessions', session.id, before) });
  };
  const setOrder = (keys: string[]) => patch('sessions', session.id, { order: keys });
  /** Plan-Übung in diesem Training ersetzen; `remember` merkt den Ersatz für dieses Gym (null = Ersatz im Gym aufheben) */
  const swapExercise = async (u: Unit, exerciseId: string, remember: boolean | null) => {
    const nextMf = { ...mf };
    delete nextMf[u.key];
    await patch('sessions', session.id, { exerciseFor: { ...(session.exerciseFor ?? {}), [u.key]: exerciseId }, machineFor: nextMf });
    if (!u.pde || remember === false) return;
    const insteadIn = { ...(u.pde.insteadIn ?? {}) };
    if (remember && exerciseId !== u.pde.exerciseId) insteadIn[session.gymId] = exerciseId;
    else delete insteadIn[session.gymId];
    await patch('planDayExercises', u.pde.id, { insteadIn: Object.keys(insteadIn).length ? insteadIn : undefined });
  };
  /** Gerät entsteht beim Trainieren: beim ersten Satz bzw. per Stichwort („Matrix“) in diesem Gym anlegen */
  const createMachine = async (u: Unit, label?: string) => {
    const name = label ? `${splitName(u.exercise.name).title} ${label}` : u.exercise.name;
    const m = await save('gymMachines', { gymId: session.gymId, exerciseId: u.exercise.id, label: name, weightStepKg: 2.5 });
    const cur = (await db.sessions.get(session.id))?.machineFor ?? {};
    await patch('sessions', session.id, { machineFor: { ...cur, [u.key]: m.id } });
    return m;
  };
  const pickMachine = async (u: Unit, machineId: string | undefined) => {
    await patch('sessions', session.id, { machineFor: { ...mf, [u.key]: machineId ?? '' } });
    setPicking(null);
  };
  const addExercise = async (exerciseId: string, machineId?: string) => {
    const key = `ex:${exerciseId}:${Math.random().toString(36).slice(2, 7)}`;
    await patch('sessions', session.id, {
      order: [...units.map((u) => u.key), key],
      machineFor: { ...mf, [key]: machineId ?? '' },
    });
    setFocus({ key, wasDone: false });
    setAddingExercise(false);
    scrollTop();
  };
  // „Training beenden“: direkt zur Zusammenfassung (offene Sätze: dort „Weiter trainieren“ als Rückweg); nur ganz ohne Eintrag kurz nachfragen
  const finish = async () => {
    // direkt in der Datenbank nachsehen: ein eben gespeicherter Satz ist evtl. noch nicht in der Live-Abfrage
    const stored = (await db.sets.where('sessionId').equals(session.id).toArray()).filter((x) => alive(x) && !x.isWarmup).length;
    if ((!session.finishedAt || late) && !sets.length && !data.cardio.length && !stored) return setFinishing(true);
    await complete(session.finishedAt ? 0 : Math.max(0, plannedSets - Math.max(doneSets, stored)));
  };
  const toHistory = () => (canGoBack() ? nav(-1) : nav('/progress?tab=history', { replace: true }));
  const complete = async (open = 0) => {
    setFinishing(false);
    // ganz ohne Eintrag: nichts speichern, zählt nicht als Training
    if (
      (!session.finishedAt || late) &&
      !sets.length &&
      !data.cardio.length &&
      !(await db.sets
        .where('sessionId')
        .equals(session.id)
        .filter((x) => alive(x))
        .count())
    ) {
      await remove('sessions', session.id);
      return late ? toHistory() : nav('/', { replace: true });
    }
    if (!session.finishedAt) await patch('sessions', session.id, { finishedAt: Date.now() });
    nav(`/session/${session.id}/summary`, { replace: true, state: open ? { open } : late ? { late } : undefined });
  };
  /** Training löschen (laufend oder aus dem Verlauf bearbeitet). Ohne Eintrag ohne Rückfrage. */
  const discard = async () => {
    const empty = !sets.length && !data.cardio.length;
    if (
      !empty &&
      !(await askConfirm(session.finishedAt ? tr('Das Training und alle Sets werden gelöscht.') : tr('Alle Sets dieses Trainings werden gelöscht.'), {
        ok: tr('Löschen'),
      }))
    )
      return;
    await deleteSession(session.id);
    nav(session.finishedAt ? '/progress?tab=history' : '/', { replace: true });
  };

  const hidden = hiddenUnits(
    units.map((u) => ({
      key: u.key,
      exerciseId: u.exercise.id,
      name: u.exercise.name,
      freeWeight: u.exercise.freeWeight,
      hasMachineInGym: machines.some((m) => m.exerciseId === u.exercise.id),
      workSets: setsOf(u).filter((s) => !s.isWarmup).length,
      side: splitSide(u.exercise.name).side,
      gymExcluded: !!u.pde && !!here && !here.has(u.key),
    })),
    session.skipped,
    session.shown,
  );
  // dieselbe Übung am selben Gerät doppelt (z. B. fest im Plan und noch einmal über einen Bewegungsplatz):
  // nur einmal zeigen – sonst zeigen beide Karten dieselben Sätze und die geplanten Sätze zählen doppelt
  const dupKey = (u: Unit) => `${u.exercise.id}|${mf[u.key] ?? ''}`;
  const firstOf = new Map<string, string>();
  for (const u of units) if (!hidden.has(u.key) && !firstOf.has(dupKey(u))) firstOf.set(dupKey(u), u.key);
  const visible = units.filter((u) => !hidden.has(u.key) && firstOf.get(dupKey(u)) === u.key);
  const hiddenList = units.filter((u) => hidden.has(u.key));
  const restore = (u: Unit) =>
    patch('sessions', session.id, {
      skipped: (session.skipped ?? []).filter((k) => k !== u.key),
      shown: [...(session.shown ?? []).filter((k) => k !== u.key), u.key],
    });

  // Plan dauerhaft anpassen
  const excludeInGym = async (u: Unit) => {
    if (!u.pde) return;
    await removeFromDay(u.pde.id, session.gymId);
    const { [u.key]: _, ...exerciseFor } = session.exerciseFor ?? {};
    await patch('sessions', session.id, { shown: (session.shown ?? []).filter((k) => k !== u.key), exerciseFor });
  };
  const removeFromPlan = (u: Unit) => u.pde && remove('planDayExercises', u.pde.id);
  const addToPlan = async (u: Unit) => {
    if (!day) return;
    const rowId = await addToDay(day.id, planGym ?? session.gymId, u.exercise.id);
    const nextMf = { ...mf, [rowId]: mf[u.key] ?? '' };
    delete nextMf[u.key];
    await patch('sessions', session.id, { order: units.map((x) => (x.key === u.key ? rowId : x.key)), machineFor: nextMf });
  };

  const work = sets.filter((s) => !s.isWarmup);
  const doneSets = work.length;
  const plannedSets = Math.max(
    doneSets,
    visible.reduce((n, u) => n + Math.max(plannedOf(u), setsOf(u).filter((s) => !s.isWarmup).length), 0),
  );
  const lastSet = work.reduce<(typeof work)[number] | undefined>((b, s) => (!b || s.createdAt > b.createdAt ? s : b), undefined);
  const lastSetAt = lastSet?.createdAt;

  const machinesFor = (u?: Unit): GymMachine[] => (u ? machines.filter((m) => m.exerciseId === u.exercise.id) : []);

  // Links/Rechts derselben Übung als eine Kachel (nur wenn beide sichtbar sind)
  const groups: Unit[][] = [];
  const paired = new Set<string>();
  for (const u of visible) {
    if (paired.has(u.key)) continue;
    const { base, side } = splitSide(u.exercise.name);
    const partner = side
      ? visible.find((x) => {
          const o = splitSide(x.exercise.name);
          return x.key !== u.key && !paired.has(x.key) && o.side && o.side !== side && o.base.toLowerCase() === base.toLowerCase();
        })
      : undefined;
    if (partner) {
      const pairUnits = side === 'links' ? [u, partner] : [partner, u];
      pairUnits.forEach((x) => paired.add(x.key));
      groups.push(pairUnits);
    } else groups.push([u]);
  }
  const groupWork = (g: Unit[]) => g.reduce((n, u) => n + workOf(setsOf(u)), 0);
  const groupPlanned = (g: Unit[]) => g.reduce((n, u) => n + plannedOf(u), 0);
  const groupDone = (g: Unit[]) => groupWork(g) >= groupPlanned(g);
  // nach dem letzten Set ist die nächste Übung dran; eine fertige zum Ändern bleibt offen, bis sie geschlossen wird
  const focusGroup = focus ? groups.find((g) => g[0].key === focus.key) : undefined;
  const current = focusGroup && (focus!.wasDone || !groupDone(focusGroup)) ? focusGroup : groups.find((g) => !groupDone(g));
  const openGroups = groups.filter((g) => g !== current && !groupDone(g));
  const doneGroups = groups.filter((g) => g !== current && groupDone(g));
  const allDone = groups.length > 0 && !openGroups.length && (!current || groupDone(current));
  /** Übung wählen (aus „Danach“ oder der Liste) */
  const choose = (g: Unit[]) => {
    setFocus({ key: g[0].key, wasDone: groupDone(g) });
    setSidePick(null);
    setListOpen(false);
    scrollTop();
  };
  const closeCard = () => {
    setFocus(null);
    setSidePick(null);
  };
  // Supersatz: Übungen hängen über „supersetWithPrev“ an der Übung darüber
  const inSuperset = (g: Unit[]) => {
    const linked = (x?: Unit[]) => !!x && x.length === 1 && !!x[0].pde?.supersetWithPrev;
    const i = groups.indexOf(g);
    return (linked(g) && i > 0) || linked(groups[i + 1]);
  };
  const titleOf = (g: Unit[]) => (g.length === 2 ? splitSide(g[0].exercise.name).base : g[0].exercise.name);

  /** Set speichern bzw. ändern; `info`: mit Bestätigung (Reps angetippt) */
  const saveSet = async (g: Unit[], u: Unit, side: Side | undefined, v: Partial<SetEntry>, logged?: SetEntry, info?: { pr: boolean; label: string }) => {
    if (logged) {
      await patch('sets', logged.id, v);
      // fertige Übung geändert: zurück zur nächsten offenen
      if (info) {
        setSaved(null);
        setLocked(true);
        if (focus?.wasDone) closeCard();
      }
      return;
    }
    setLocked(true);
    const machine = machineOf(u) ?? (u.exercise.freeWeight || travel ? undefined : await createMachine(u));
    const set = await save('sets', {
      sessionId: session.id,
      machineId: machine?.id,
      exerciseId: u.exercise.id,
      side: u.exercise.unilateral ? side : undefined,
      setIndex: sideSets(u, u.exercise.unilateral ? side : undefined).length + 1,
      isWarmup: false,
      // nachgetragen: Zeitpunkt am Trainingstag, sonst gälte das Gerät von damals als zuletzt benutztes
      createdAt: session.finishedAt ? Math.max(session.startedAt, ...sets.map((x) => x.createdAt)) + 1000 : Date.now(),
      ...v,
    });
    // nächstes Set: wieder automatisch die Seite, die dran ist
    setSidePick(null);
    if (info) setSaved({ set, ...info, key: g[0].key, side, fresh: true });
  };
  const savedFor = (g?: Unit[]): Saved | undefined => {
    if (!saved) return undefined;
    const from = groups.find((x) => x[0].key === saved.key);
    const ex = data.exercises.get(saved.set.exerciseId);
    const text = shortSet(ex?.type ?? 'weight_reps', saved.set);
    const where = [
      from && from !== g ? trName(splitName(titleOf(from)).title) : '',
      saved.side ? (saved.side === 'links' ? tr('Links') : tr('Rechts')) : '',
      from && from !== g ? '' : saved.label,
    ]
      .filter(Boolean)
      .join(' · ');
    return {
      set: saved.set,
      fresh: saved.fresh,
      text: saved.pr ? tr('{0}: {1} – neuer PR', [where, text]) : `${where}: ${text}`,
      undo: async () => {
        const back = saved;
        setSaved(null);
        await remove('sets', back.set.id);
        setFocus({ key: back.key, wasDone: false });
        setSidePick(back.side ? { key: back.key, side: back.side } : null);
      },
      setRir: (rir) => void patch('sets', saved.set.id, { rir }),
    };
  };

  const renderCurrent = (g: Unit[]) => {
    const twoSided = g.length === 2 || !!g[0].exercise.unilateral;
    const unitFor = (side: Side) => (g.length === 2 && side === 'rechts' ? g[1] : g[0]);
    /** einseitige Übung: Seite steht am Set; Links/Rechts-Paar: zwei Übungen */
    const own = (side: Side) => (g.length === 2 ? undefined : side);
    const count = (side: Side) => ({ work: workOf(sideSets(unitFor(side), own(side))), planned: plannedSide(unitFor(side), own(side)) });
    const auto = (): Side => {
      const [l, ri] = [count('links'), count('rechts')];
      return l.work >= l.planned && ri.work < ri.planned ? 'rechts' : ri.work >= ri.planned ? 'links' : ri.work < l.work ? 'rechts' : 'links';
    };
    const active = twoSided ? (sidePick?.key === g[0].key ? sidePick.side : auto()) : undefined;
    const u = active ? unitFor(active) : g[0];
    const side = active && own(active);
    const other = g.length === 2 ? (u === g[0] ? g[1] : g[0]) : undefined;
    const mine = sideSets(u, side);
    const planned = plannedSide(u, side);
    const label = (x: Side) => `${count(x).work}/${count(x).planned}`;
    const started = groupWork(g) > 0;
    return (
      <ExerciseCard
        key={g[0].key}
        sessionId={session.id}
        gymId={session.gymId}
        exercise={u.exercise}
        title={titleOf(g)}
        machine={machineOf(u)}
        alternatives={machinesFor(u)}
        prescription={prescriptionOf(u.pde)}
        travel={travel}
        before={session.finishedAt ? session.startedAt : undefined}
        deload={session.deload}
        sets={mine}
        rows={mine.length + planned - workOf(mine)}
        side={side}
        sides={active ? { active, count: { links: label('links'), rechts: label('rechts') }, onPick: (x) => setSidePick({ key: g[0].key, side: x }) } : undefined}
        superset={inSuperset(g)}
        saved={savedFor(g)}
        locked={locked}
        onSave={(v, logged, info) => saveSet(g, u, active, v, logged, info)}
        onAddRow={() => {
          setMore((m) => ({ ...m, [`${u.key}${side ?? ''}`]: planned + 1 }));
          if (active) setSidePick({ key: g[0].key, side: active });
          // fertige Übung bekommt ein Set dazu: sie ist wieder die aktuelle
          setFocus({ key: g[0].key, wasDone: false });
        }}
        onClose={focus?.wasDone && groupDone(g) ? closeCard : undefined}
        onPickMachine={() => !travel && setPicking(u)}
        ensureMachine={u.exercise.freeWeight || travel ? undefined : () => createMachine(u)}
        pairNoteId={other && (other.exercise.freeWeight ? exerciseNoteId(other.exercise.id) : machineOf(other)?.id)}
        matchAlso={
          g.length === 2 && !travel
            ? async (otherGymId) => {
                const o = u === g[0] ? g[1] : g[0];
                if (!o.exercise.freeWeight) await matchInGym(o.exercise.id, machineOf(o) ?? (await createMachine(o)), otherGymId);
              }
            : undefined
        }
        onReplace={u.pde && g.length === 1 && setsOf(u).length === 0 ? () => setReplacing(u) : undefined}
        onEnd={session.finishedAt || (started && groupDone(g)) ? undefined : { started, run: () => dismissGroup(g) }}
        plan={
          day
            ? {
                gymName: gym?.name ?? tr('diesem Gym'),
                dayName: day.name,
                onExcludeGym: u.pde && !travel && (gymCount ?? 0) > 1 ? () => g.forEach((x) => excludeInGym(x)) : undefined,
                onRemove: u.pde ? () => g.forEach((x) => removeFromPlan(x)) : undefined,
                onAdd: u.pde ? undefined : () => g.forEach((x) => addToPlan(x)),
              }
            : undefined
        }
      />
    );
  };
  const rowOf = (g: Unit[], sheet?: boolean) => (
    <GroupRow
      exercise={g[0].exercise}
      title={titleOf(g)}
      sides={g.length === 2 || !!g[0].exercise.unilateral}
      superset={inSuperset(g)}
      now={sheet && g === current}
      sheet={sheet}
      work={groupWork(g)}
      planned={groupPlanned(g)}
      sets={g.flatMap((u) => setsOf(u))}
      prescription={{ ...prescriptionOf(g[0].pde), sets: plannedSide(g[0], g[0].exercise.unilateral ? 'links' : undefined) }}
      onOpen={() => choose(g)}
    />
  );
  const savedDone = !current && !session.finishedAt ? savedFor() : undefined;

  return (
    <>
      <SessionHeader
        title={day?.name ?? tr('Freies Training')}
        onBack={() => (session.finishedAt && canGoBack() ? nav(-1) : nav('/'))}
        gymName={session.finishedAt ? [fmtShortDate(session.startedAt), gymLabel].filter(Boolean).join(' · ') : gymLabel}
        done={doneSets}
        planned={plannedSets}
        onList={groups.length || hiddenList.length ? () => setListOpen(true) : undefined}
      >
        {/* Pause nach jedem Set, außer nach dem letzten geplanten */}
        <RestTimer lastSetAt={lastSetAt} compound={!!lastSet && isCompound(lastSet.exerciseId)} enabled={!session.finishedAt && doneSets < plannedSets} />
      </SessionHeader>
      {session.deload && (
        <div className="mb-3 flex items-center gap-3 rounded-card bg-slate-900 px-4 py-3 text-sm text-slate-300">
          <span className="flex-1">{tr('Deload-Woche: weniger Sets, etwa 10 % leichter. Zählt nicht für die Steigerung.')}</span>
          <button type="button" className="shrink-0 font-semibold text-white" onClick={() => patch('sessions', session.id, { deload: false })}>
            {tr('Normal')}
          </button>
        </div>
      )}

      <ScrollToCurrent id={current?.[0].key} />
      {/* alles unter dem Kopf gleitet bei Änderungen (wegwischen, hinzufügen) an den neuen Platz */}
      <div ref={listRoot}>
        {current && (
          <div key={current[0].key} data-testid="current" className="animate-fade-in">
            {renderCurrent(current)}
          </div>
        )}
        {!current && allDone && !session.finishedAt && (
          <div data-testid="all-done" className="animate-fade-in rounded-card bg-slate-900 px-4 py-5 text-center">
            <p className="text-lg font-bold">{tr('Alle Sets geschafft')}</p>
            {savedDone?.fresh && (
              <p className="mt-1 flex items-center justify-center gap-x-2 text-[15px] font-semibold text-slate-400">
                <SavedLine saved={savedDone} />
              </p>
            )}
            {savedDone && <Effort saved={savedDone} />}
          </div>
        )}

        {openGroups.length > 0 && (
          <>
            {current && <h2 className="mb-2 mt-6 px-1 text-[17px] font-bold">{groupDone(current) ? tr('Noch offen') : tr('Danach')}</h2>}
            <div className="space-y-2">
              {openGroups.map((g, gi) => (
                <div key={g[0].key} data-flip={g[0].key}>
                  {/* nach links wischen: ohne Set heute weglassen, angefangen → Übung beenden (mit Rückgängig) */}
                  <SwipeToDelete
                    rounded="rounded-[1.25rem]"
                    label={groupWork(g) ? tr('Beenden') : tr('Heute weglassen')}
                    peek={!session.finishedAt && gi === 0 && swipeHintSeen === false ? () => void setMeta('swipeHintSeen', true) : undefined}
                    onDelete={session.finishedAt ? undefined : () => dismissGroup(g)}
                  >
                    {rowOf(g)}
                  </SwipeToDelete>
                </div>
              ))}
            </div>
          </>
        )}

        {/* alles geschafft oder Training aus dem Verlauf: fertige Übungen zum Ändern direkt hier */}
        {!openGroups.length && doneGroups.length > 0 && (!current || focus?.wasDone) && (
          <>
            <h2 className={`mb-2 px-1 text-[17px] font-bold ${current || !session.finishedAt ? 'mt-6' : ''}`}>{tr('Erledigt')}</h2>
            <div className="space-y-2">
              {doneGroups.map((g) => (
                <div key={g[0].key} data-flip={g[0].key}>
                  {rowOf(g)}
                </div>
              ))}
            </div>
          </>
        )}

        {data.cardio.length > 0 && (
          <div data-flip="cardio" className="mt-3 space-y-2">
            {data.cardio.map((c) => (
              <CardioRow key={c.id} entry={c} onClick={() => setCardioSheet({ entry: c })} />
            ))}
          </div>
        )}

        <div data-flip="add" className="pt-4">
          {units.length === 0 && (
            <p data-testid="free-empty" className="mb-3 px-2 text-center text-sm text-slate-400">
              <span className="block font-semibold text-white">{tr('Welche Geräte gibt’s hier?')}</span>
              {tr('Füge eine Übung hinzu, sobald du ein Gerät siehst. Am Ende speicherst du alles als Trainingstag.')}
            </p>
          )}
          <Button variant={units.length ? 'secondary' : 'primary'} className="w-full" onClick={() => setAddingExercise(true)}>
            {tr('+ Übung')}
          </Button>
          {/* grau, solange noch Sets offen sind – weiß, wenn alles geschafft ist (eine Hauptaktion pro Bildschirm) */}
          <Button variant={session.finishedAt || allDone ? 'primary' : 'secondary'} className="mt-2.5 w-full" onClick={finish}>
            {session.finishedAt ? tr('Fertig') : tr('Training beenden')}
          </Button>
          <button type="button" className="mt-4 w-full py-3 text-sm font-semibold text-red-400 active:opacity-60" onClick={discard}>
            {tr('Training löschen')}
          </button>
        </div>
      </div>
      <Modal tall open={listOpen} onClose={() => setListOpen(false)} title={tr('Alle Übungen')}>
        <div className="space-y-2">
          {groups.map((g) => (
            <div key={g[0].key}>{rowOf(g, true)}</div>
          ))}
        </div>
        {hiddenList.length > 0 && (
          <>
            <h3 className="mb-2 mt-6 text-sm font-semibold text-slate-400">{tr('Ausgeblendet')}</h3>
            <ul className="space-y-2">
              {hiddenList.map((u) => (
                <li key={u.key} className="flex items-center gap-3 rounded-[1.25rem] bg-slate-800/50 py-2 pl-2 pr-4">
                  <MuscleShot exercise={u.exercise} />
                  <span className="min-w-0 flex-1">
                    <ExerciseName name={u.exercise.name} className="block font-semibold leading-snug" />
                    <span className="block text-[13px] text-slate-400">{REASON_TEXT(hidden.get(u.key)!)}</span>
                  </span>
                  <button type="button" className="shrink-0 py-2 text-sm font-semibold text-white" onClick={() => restore(u)}>
                    {tr('Zurückholen')}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Modal>
      <CardioSheet open={!!cardioSheet} onClose={() => setCardioSheet(null)} entry={cardioSheet?.entry} sessionId={session.id} gymId={session.gymId} />
      <Modal open={finishing} onClose={() => setFinishing(false)} title={tr('Noch nichts gespeichert')}>
        <p className="mb-5 text-[15px] leading-relaxed text-slate-300">{tr('Ohne gespeichertes Set wird das Training nicht gezählt.')}</p>
        <div className="space-y-2">
          <Button className="w-full" onClick={() => complete()}>
            {tr('Beenden')}
          </Button>
          <Button variant="secondary" className="w-full" onClick={() => setFinishing(false)}>
            {late ? tr('Sets eintragen') : tr('Weiter trainieren')}
          </Button>
        </div>
      </Modal>

      <PickMachineModal
        open={!!picking}
        onClose={() => setPicking(null)}
        exercise={picking?.exercise}
        machines={machinesFor(picking ?? undefined)}
        onPick={(mid) => picking && pickMachine(picking, mid)}
        onReplace={
          picking?.pde && setsOf(picking).length === 0 && !groups.some((g) => g.length > 1 && g.includes(picking))
            ? () => {
                setReplacing(picking);
                setPicking(null);
              }
            : undefined
        }
        onAddNew={async (label) => {
          if (picking) await createMachine(picking, label);
          setPicking(null);
        }}
      />
      <AddExerciseModal
        open={addingExercise}
        onClose={() => setAddingExercise(false)}
        machines={machines}
        exercises={data.exercises}
        prefer={splitOfDayName(day?.name ?? '')}
        onAdd={addExercise}
        onCardio={() => {
          setAddingExercise(false);
          setCardioSheet({});
        }}
      />
      {replacing?.pde && (
        <ReplaceExerciseModal
          planned={data.exercises.get(replacing.pde.exerciseId) ?? replacing.exercise}
          current={replacing.exercise}
          gymName={gym?.name ?? tr('diesem Gym')}
          noRemember={travel}
          options={alternativesFor(replacing.pde.exerciseId)
            .map((id) => data.exercises.get(id))
            .filter((e): e is Exercise => !!e)
            .map((e) => ({ exercise: e, note: machines.some((m) => m.exerciseId === e.id) ? tr('Gerät hier') : e.freeWeight ? tr('Free Weights') : undefined }))}
          all={[...data.exercises.values()]}
          taken={new Set(visible.filter((x) => x.key !== replacing.key).map((x) => x.exercise.id))}
          onPick={(id, remember) => swapExercise(replacing, id, remember)}
          onReset={() => swapExercise(replacing, replacing.pde!.exerciseId, null)}
          onClose={() => setReplacing(null)}
        />
      )}
      {undo &&
        createPortal(
          <div className="vv-fix fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 px-3">
            <div className="mx-auto flex max-w-md animate-slide-up items-center justify-between gap-3 rounded-2xl bg-slate-100 px-4 py-3 text-sm text-black shadow-2xl">
              <span className="min-w-0 truncate font-medium">{undo.text}</span>
              <button
                type="button"
                className="shrink-0 font-bold text-goal-deep"
                onClick={async () => {
                  await undo.run();
                  setUndo(null);
                }}
              >
                {tr('Rückgängig')}
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

/** Übung als Zeile („Danach“, „Alle Übungen“): Muskelbild, Name, Stand der Sets – antippen macht sie zur aktuellen */
function GroupRow({
  exercise: ex,
  title,
  sides,
  superset,
  now,
  sheet,
  work,
  planned,
  sets,
  prescription,
  onOpen,
}: {
  exercise: Exercise;
  title: string;
  sides?: boolean;
  superset?: boolean;
  /** ist gerade dran */
  now?: boolean;
  /** in „Alle Übungen“ (hellerer Grund) */
  sheet?: boolean;
  work: number;
  planned: number;
  sets: SetEntry[];
  prescription: { sets: number; repMin: number; repMax: number };
  onOpen: () => void;
}) {
  const done = work >= planned && work > 0;
  const scoreInRow = (s: SetEntry) => (ex.type === 'time_distance' ? scoreOf(ex.type, s) : (s.weightKg ?? 0) * 100 + (s.reps ?? 0));
  const best = sets.filter((s) => !s.isWarmup).reduce<SetEntry | undefined>((b, s) => (!b || scoreInRow(s) > scoreInRow(b) ? s : b), undefined);
  const sub = work
    ? tr('{0}/{1} Sets{2}', [
        work,
        planned,
        best && ex.type === 'time_distance' ? ` · ${shortSet(ex.type, best)}` : best ? ` · ${best.weightKg ? `${fmtNumber(best.weightKg)} kg × ` : ''}${best.reps ?? ''}` : '',
      ])
    : ex.type === 'time_distance'
      ? `${planned} ${planned === 1 ? 'Durchgang' : tr('Durchgänge')}`
      : tr(sides ? '{0} × {1}–{2} Reps je Seite' : '{0} × {1}–{2} Reps', [prescription.sets, prescription.repMin, prescription.repMax]);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-current={now || undefined}
      className={`flex w-full items-center gap-3 rounded-[1.25rem] py-2 pl-2 pr-4 text-left active:bg-slate-700 ${sheet ? 'bg-slate-800/60' : 'bg-slate-900'}`}
    >
      <MuscleShot exercise={ex} />
      <span className="min-w-0 flex-1">
        <span data-testid="row-name">
          <ExerciseName name={title} className="block font-semibold leading-snug" />
        </span>
        <span className="flex items-center gap-1 text-[13px] text-slate-400">
          {superset && <Link2 size={13} className="shrink-0 text-slate-400" aria-label="Superset" />}
          {sub}
        </span>
      </span>
      {now ? (
        <span className="chip bg-slate-50 text-black">{tr('Jetzt')}</span>
      ) : done ? (
        <Check size={20} strokeWidth={3} className="shrink-0 text-goal" aria-label={tr('Fertig')} />
      ) : (
        <ChevronRight size={18} className="shrink-0 text-slate-500" />
      )}
    </button>
  );
}

const scrollTop = () => window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });

/** Nächste Übung dran, aber nach unten gescrollt: sanft zur Karte zurück */
function ScrollToCurrent({ id }: { id?: string }) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (id && window.scrollY > 0) scrollTop();
  }, [id]);
  return null;
}

/** Kopf im Training, läuft mit: Zurück, Tag, Gym + Fortschritt, Pause, alle Übungen */
function SessionHeader({
  title,
  gymName,
  done,
  planned,
  onBack,
  onList,
  children,
}: {
  title: string;
  gymName: string;
  done: number;
  planned: number;
  onBack: () => void;
  onList?: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="sticky top-0 z-10 -mx-4 mb-3 flex items-center gap-1 bg-black px-4 pb-2 pt-[calc(env(safe-area-inset-top)+0.5rem)]">
      <button
        type="button"
        aria-label={tr('Zurück')}
        onClick={onBack}
        className="-ml-2 flex h-11 w-10 shrink-0 items-center justify-center rounded-full text-slate-200 active:bg-slate-800"
      >
        <ChevronLeft size={24} strokeWidth={2} />
      </button>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[17px] font-bold leading-tight">{title}</span>
        <span className="flex text-[13px] tabular-nums text-slate-400">
          {gymName && <span className="min-w-0 truncate">{gymName}</span>}
          <span className="shrink-0 whitespace-pre" aria-label={tr('{0} von {1} Sets', [done, planned])}>
            {gymName && ' · '}
            {tr('{0}/{1} Sets', [done, planned])}
          </span>
        </span>
      </span>
      {children}
      {onList && (
        <button
          type="button"
          aria-label={tr('Alle Übungen')}
          onClick={onList}
          className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-200 active:bg-slate-800"
        >
          <List size={23} strokeWidth={2.2} />
        </button>
      )}
    </div>
  );
}

/**
 * Übung im Training ergänzen: nach Muskelgruppe gegliedert (passend zum Tag oben), je Übung die Geräte dieses Gyms als Chips –
 * eine Zeile statt einer Zeile pro Gerät. Freihantel/Körpergewicht direkt antippen.
 */
/** Gerätename ohne den Übungsnamen davor: „Latzug Matrix“ unter „Latzug“ → „Matrix“ */
function chipLabel(label: string, exerciseName: string) {
  const title = splitName(exerciseName).title;
  const rest = label.toLowerCase().startsWith(title.toLowerCase()) ? label.slice(title.length).trim() : '';
  return rest || label;
}

function AddExerciseModal({
  open,
  onClose,
  machines,
  exercises,
  prefer,
  onAdd,
  onCardio,
}: {
  open: boolean;
  onClose: () => void;
  machines: GymMachine[];
  exercises: Map<string, Exercise>;
  prefer?: Split;
  onAdd: (exerciseId: string, machineId?: string) => void;
  onCardio: () => void;
}) {
  /** dieselbe Übung an mehreren Geräten im Gym: danach fragen */
  const [choose, setChoose] = useState<Exercise | null>(null);
  useEffect(() => {
    if (!open) setChoose(null);
  }, [open]);
  const byEx = new Map<string, GymMachine[]>();
  for (const m of machines) if (!isCardioExercise(exercises.get(m.exerciseId) ?? {})) byEx.set(m.exerciseId, [...(byEx.get(m.exerciseId) ?? []), m]);
  for (const list of byEx.values()) list.sort((a, b) => a.label.localeCompare(b.label, 'de'));
  const available = [...exercises.values()].filter((e) => !isCardioExercise(e)).sort(compareExercises);
  const pick = (id: string) => {
    const ms = byEx.get(id) ?? [];
    if (ms.length > 1) return setChoose(exercises.get(id) ?? null);
    onAdd(id, ms[0]?.id);
  };
  // Untertitel: Gerät im Gym (wenn es mehr sagt als der Übungsname), sonst Freihantel/Körpergewicht
  const subtitle = (e: Exercise) => {
    const ms = byEx.get(e.id) ?? [];
    if (ms.length > 1) return tr('{0} Geräte', [ms.length]);
    if (ms.length === 1) return ms[0].label.trim().toLowerCase() === e.name.trim().toLowerCase() ? undefined : ms[0].label;
    return undefined;
  };
  return (
    <Modal tall open={open} onClose={onClose} title={choose ? tr('Welches Gerät?') : tr('Übung hinzufügen')}>
      {choose ? (
        <div className="animate-fade-in">
          <p className="mb-3 text-sm text-slate-400">{tr('{0} gibt es hier an mehreren Geräten.', [trName(choose.name)])}</p>
          <div className="space-y-2">
            {(byEx.get(choose.id) ?? []).map((m) => (
              <button
                key={m.id}
                type="button"
                className="flex w-full items-center gap-3 rounded-2xl bg-slate-800 px-4 py-3 text-left font-semibold active:scale-[0.98]"
                onClick={() => onAdd(choose.id, m.id)}
              >
                <span className="min-w-0 flex-1 truncate">{chipLabel(m.label, choose.name)}</span>
                <Plus size={18} className="shrink-0 text-slate-500" />
              </button>
            ))}
          </div>
          <button type="button" className="mt-4 w-full py-2 text-sm font-semibold text-slate-400" onClick={() => setChoose(null)}>
            {tr('Andere Übung wählen')}
          </button>
        </div>
      ) : (
        <>
          <CleanupHint />
          <ExerciseBrowser
            exercises={available}
            prefer={prefer}
            multi={false}
            create
            isOn={() => false}
            onToggle={pick}
            subtitle={subtitle}
            searchText={(e) => (byEx.get(e.id) ?? []).map((m) => m.label).join(' ')}
            placeholder={tr('Übung oder Gerät suchen')}
            extraTile={{ label: tr('Cardio'), icon: <HeartPulse size={30} />, onClick: onCardio }}
          />
        </>
      )}
    </Modal>
  );
}
