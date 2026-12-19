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
import { Check, ChevronDown, ChevronLeft, EyeOff, HeartPulse, Link2, Plus } from 'lucide-react';
import { fmtNumber } from '../../domain/units';
import { hiddenUnits, REASON_TEXT } from '../../domain/sessionVisibility';
import { splitSide } from '../../domain/exerciseDefaults';
import { TechnikTile } from '../../components/Technik';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useParams } from 'react-router-dom';
import { Button, EmptyState, Modal, PageHeader } from '../../components/ui';
import { alive, all, db, getMeta, patch, remove, save, setMeta } from '../../local/db';
import { SwipeToDelete } from '../../components/SwipeToDelete';
import { ExerciseBrowser } from '../../components/ExerciseBrowser';
import { canGoBack, deleteSession } from '../../local/sessions';
import { reducedMotion, useFlip } from '../../components/motion';
import { createPortal } from 'react-dom';
import { decideNewHere, lastMachineFor, myGyms, prescriptionOf, travelBaseGym } from '../../local/queries';
import { planDayForGym } from '../../local/dayPlan';
import { alternativesFor, defaultReps, isCompound } from '../../domain/slots';
import { ReplaceExerciseModal } from './ReplaceExerciseModal';
import { isCardioExercise, type CardioEntry, type Exercise, type GymMachine, type PlanDayExercise, type SetEntry, type Split } from '../../model/types';
import { CardioRow, CardioSheet } from '../cardio/CardioSheet';
import { ExerciseCard, PickMachineModal } from './ExerciseCard';
import { RestTimer } from './RestTimer';

interface Unit {
  key: string;
  exercise: Exercise;
  pde?: PlanDayExercise;
}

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
  // erst zeigen, wenn klar ist, welche Übungen weggelassen sind (sonst blitzen kurz alle auf) – danach nie wieder ausblenden
  const planReady = useRef(false);
  if (planGym !== undefined) planReady.current = true;
  const [picking, setPicking] = useState<Unit | null>(null);
  // „In Gym X weglassen“ ergibt nur Sinn, wenn du in mehr als einem Gym trainierst
  const gymCount = useLiveQuery(async () => (await myGyms()).length, []);
  /** „Andere Übung“: Plan-Übung in diesem Gym ersetzen */
  const [replacing, setReplacing] = useState<Unit | null>(null);
  const [addingExercise, setAddingExercise] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const listRoot = useRef<HTMLDivElement>(null);
  useFlip(listRoot);
  /** Fokus: nur eine Übung ist aufgeklappt; ohne Wahl die erste, die noch nicht fertig ist */
  const [focus, setFocus] = useState<{ key: string; wasDone: boolean } | null>(null);
  /** zusätzlich von Hand aufgeklappte Übungen – bleiben offen, wenn du eine weitere öffnest */
  const [extraOpen, setExtraOpen] = useState<string[]>([]);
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
    const planUnits = pdes.map((p) => ({ key: p.id, exercise: exercises.get(session.exerciseFor?.[p.id] || p.exerciseId)!, pde: p })).filter((u) => u.exercise);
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
  }, [data]);

  // Ersatz pro Gym übernehmen (falls das Training nicht über die Vorschau gestartet wurde) und Geräte zuordnen
  // (zuletzt in diesem Gym genutztes Gerät der Übung)
  useEffect(() => {
    if (!data || planGym === undefined) return;
    const ef = data.session.exerciseFor ?? {};
    const mf = data.session.machineFor ?? {};
    const gymId = planGym;
    const insteadMissing = units.filter((u) => u.pde?.insteadIn?.[gymId] && !(u.key in ef));
    const machineMissing = units.filter((u) => !(u.key in mf) && !insteadMissing.includes(u));
    if (!insteadMissing.length && !machineMissing.length) return;
    (async () => {
      const nextEf = { ...ef };
      for (const u of insteadMissing) nextEf[u.key] = u.pde!.insteadIn![gymId];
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
  }, [data, units, planGym, travelSession]);

  // Supersatz: nach einem Satz direkt zur nächsten Übung des Supersatzes springen (abwechselnd)
  const newest = data?.sets.reduce<SetEntry | undefined>((a, x) => (!a || x.createdAt > a.createdAt ? x : a), undefined);
  const seenNewest = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!data) return;
    const before = seenNewest.current;
    seenNewest.current = newest?.id ?? '';
    if (before === undefined || !newest || newest.id === before || newest.isWarmup || Date.now() - newest.createdAt > 15_000) return;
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
  const gymLabel = gymDisplayName(session.gymId, gym?.name);
  const mf = session.machineFor ?? {};
  const machineOf = (u: Unit) => machines.find((m) => m.id === mf[u.key]);
  const setsOf = (u: Unit): SetEntry[] => {
    const sameEx = units.filter((x) => x.exercise.id === u.exercise.id);
    const mine = sets.filter((s) => s.exerciseId === u.exercise.id);
    if (sameEx.length <= 1) return mine;
    return mine.filter((s) => (s.machineId ?? '') === (mf[u.key] ?? ''));
  };

  /** geplante Arbeitssätze; einseitig: je Seite */
  const endedEarly = (u: Unit) => !!session.endedEarly?.includes(u.key);
  const plannedOf = (u: Unit) => {
    const work = setsOf(u).filter((s) => !s.isWarmup).length;
    if (endedEarly(u)) return work;
    const planned = prescriptionOf(u.pde).sets * (u.exercise.unilateral ? 2 : 1);
    return Math.max(work, planned);
  };
  /** Übung vorzeitig beenden: offene Sätze entfallen, die nächste Übung klappt auf */
  const endGroup = (g: Unit[]) => {
    setExtraOpen((x) => x.filter((k) => k !== g[0].key));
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
      setExtraOpen((x) => x.filter((k) => k !== g[0].key));
      await setOrder(units.filter((x) => !g.some((u) => u.key === x.key)).map((x) => x.key));
    } else {
      setExtraOpen((x) => x.filter((k) => k !== g[0].key));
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
  };
  // „Fertig“: direkt zur Zusammenfassung (offene Sätze: dort „Weiter trainieren“ als Rückweg); nur ganz ohne Eintrag kurz nachfragen
  const finish = async () => {
    // direkt in der Datenbank nachsehen: ein eben gespeicherter Satz ist evtl. noch nicht in der Live-Abfrage
    const stored = (await db.sets.where('sessionId').equals(session.id).toArray()).filter((x) => alive(x) && !x.isWarmup).length;
    if (!session.finishedAt && !sets.length && !data.cardio.length && !stored) return setFinishing(true);
    await complete(session.finishedAt ? 0 : Math.max(0, plannedSets - Math.max(doneSets, stored)));
  };
  const complete = async (open = 0) => {
    setFinishing(false);
    // ganz ohne Eintrag: nichts speichern, zählt nicht als Training
    if (
      !session.finishedAt &&
      !sets.length &&
      !data.cardio.length &&
      !(await db.sets
        .where('sessionId')
        .equals(session.id)
        .filter((x) => alive(x))
        .count())
    ) {
      await remove('sessions', session.id);
      return nav('/', { replace: true });
    }
    if (!session.finishedAt) await patch('sessions', session.id, { finishedAt: Date.now() });
    nav(`/session/${session.id}/summary`, { replace: true, state: open ? { open } : undefined });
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
      gymExcluded: !!planGym && !!u.pde?.skipGyms?.includes(planGym),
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
    await patch('planDayExercises', u.pde.id, { skipGyms: [...(u.pde.skipGyms ?? []).filter((g) => g !== session.gymId), session.gymId] });
    await patch('sessions', session.id, { shown: (session.shown ?? []).filter((k) => k !== u.key) });
  };
  const removeFromPlan = (u: Unit) => u.pde && remove('planDayExercises', u.pde.id);
  const addToPlan = async (u: Unit) => {
    if (!day) return;
    const row = await save('planDayExercises', {
      planDayId: day.id,
      exerciseId: u.exercise.id,
      order: data.pdes.length,
      ...defaultReps(u.exercise.id, u.exercise.type),
    });
    const nextMf = { ...mf, [row.id]: mf[u.key] ?? '' };
    delete nextMf[u.key];
    await patch('sessions', session.id, { order: units.map((x) => (x.key === u.key ? row.id : x.key)), machineFor: nextMf });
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
  const renderCard = (u: Unit, pair?: 'first' | 'second', group: Unit[] = [u], side?: 'links' | 'rechts') => (
    <ExerciseCard
      key={`${u.key}${side ?? ''}`}
      pair={pair}
      side={side}
      hideNewHere={pair === 'second' || travel}
      travel={travel}
      onCollapse={pair === 'second' ? undefined : () => collapse(group[0].key)}
      decideAlso={
        pair === 'first' && group[1] && !group[1].exercise.freeWeight && !travel
          ? async (same) => {
              const other = machineOf(group[1]) ?? (await createMachine(group[1]));
              await decideNewHere(group[1].exercise.id, session.gymId, other, same);
            }
          : undefined
      }
      ended={endedEarly(u)}
      onEnd={() => dismissGroup(group)}
      deload={session.deload}
      sessionId={session.id}
      gymId={session.gymId}
      exercise={u.exercise}
      machine={machineOf(u)}
      alternatives={machinesFor(u)}
      prescription={prescriptionOf(u.pde)}
      sets={side ? setsOf(u).filter((x) => (x.side ?? 'links') === side) : setsOf(u)}
      onPickMachine={() => !travel && setPicking(u)}
      ensureMachine={u.exercise.freeWeight || travel ? undefined : () => createMachine(u)}
      plan={
        day
          ? {
              gymName: gym?.name ?? tr('diesem Gym'),
              dayName: day.name,
              onExcludeGym: u.pde && !travel && (gymCount ?? 0) > 1 ? () => group.forEach((x) => excludeInGym(x)) : undefined,
              onRemove: u.pde ? () => group.forEach((x) => removeFromPlan(x)) : undefined,
              onAdd: u.pde ? undefined : () => group.forEach((x) => addToPlan(x)),
            }
          : undefined
      }
      onReplace={u.pde && group.length === 1 && setsOf(u).length === 0 ? () => setReplacing(u) : undefined}
    />
  );

  const groupWork = (g: Unit[]) => g.reduce((n, u) => n + setsOf(u).filter((s) => !s.isWarmup).length, 0);
  const groupPlanned = (g: Unit[]) => g.reduce((n, u) => n + plannedOf(u), 0);
  const groupDone = (g: Unit[]) => groupWork(g) >= groupPlanned(g);
  // eine angefangene Übung klappt nach dem letzten Satz zu und die nächste auf; eine fertige zum Nachtragen bleibt offen
  const focusGroup = focus ? groups.find((g) => g[0].key === focus.key) : undefined;
  // zugeklappt (key '') bleibt alles zu, bis eine Übung angetippt wird
  const focusKey = focus?.key === '' ? undefined : focusGroup && (focus!.wasDone || !groupDone(focusGroup)) ? focus!.key : groups.find((g) => !groupDone(g))?.[0].key;
  const isOpen = (key: string) => key === focusKey || extraOpen.includes(key);
  /** Aufklappen: ist gerade nichts offen, wird sie die aktuelle Übung (klappt nach dem letzten Satz zu); sonst bleibt die offene offen */
  const open = (g: Unit[]) => {
    const key = g[0].key;
    if (!focusKey) setFocus({ key, wasDone: groupDone(g) });
    else setExtraOpen((x) => [...x.filter((k) => k !== key), key]);
  };
  const collapse = (key: string) => {
    setExtraOpen((x) => x.filter((k) => k !== key));
    if (key === focusKey) setFocus({ key: '', wasDone: false });
  };

  return (
    <>
      {/* Kopf + „Fertig“ in der mitlaufenden Leiste – beim Scrollen immer erreichbar */}
      <ProgressBar
        title={day?.name ?? tr('Freies Training')}
        onBack={() => (session.finishedAt && canGoBack() ? nav(-1) : nav('/'))}
        gymName={gymLabel}
        done={doneSets}
        planned={plannedSets}
        action={
          // grau, solange noch Sätze offen sind – weiß, wenn alles geschafft ist (eine Hauptaktion pro Bildschirm)
          <Button
            variant={session.finishedAt || (plannedSets > 0 && doneSets >= plannedSets) ? 'primary' : 'secondary'}
            className="h-9 min-h-0 shrink-0 px-3.5 py-0 text-sm"
            onClick={finish}
          >
            {tr('Fertig')}
          </Button>
        }
      />
      {session.deload && (
        <div className="mb-3 flex items-center gap-3 rounded-card bg-slate-900 px-4 py-3 text-sm text-slate-300">
          <span className="flex-1">{tr('Deload-Woche: weniger Sets, etwa 10 % leichter. Zählt nicht für die Steigerung.')}</span>
          <button type="button" className="shrink-0 font-semibold text-white" onClick={() => patch('sessions', session.id, { deload: false })}>
            {tr('Normal')}
          </button>
        </div>
      )}

      <ScrollToFocus focusKey={focusKey} />
      {/* alles unter dem Kopf gleitet bei Änderungen (wegwischen, auf-/zuklappen, hinzufügen) an den neuen Platz */}
      <div ref={listRoot}>
        <div className="space-y-3">
          {groups.map((g, gi) => {
            // Supersatz: Übungen hängen über „supersetWithPrev“ an der Übung darüber
            const linked = (x?: Unit[]) => !!x && x.length === 1 && !!x[0].pde?.supersetWithPrev;
            const starts = !linked(g) && linked(groups[gi + 1]);
            const inChain = starts || (linked(g) && gi > 0);
            const card = !isOpen(g[0].key) ? (
              <CollapsedGroup
                key={g[0].key}
                units={g}
                work={groupWork(g)}
                planned={groupPlanned(g)}
                sets={g.flatMap((u) => setsOf(u))}
                prescription={prescriptionOf(g[0].pde)}
                onOpen={() => open(g)}
              />
            ) : g.length === 2 ? (
              <div key={g[0].key} className="rounded-card bg-slate-900">
                {renderCard(g[0], 'first', g)}
                {renderCard(g[1], 'second', g)}
              </div>
            ) : g[0].exercise.unilateral ? (
              <div key={g[0].key} className="rounded-card bg-slate-900">
                {renderCard(g[0], 'first', g, 'links')}
                {renderCard(g[0], 'second', g, 'rechts')}
              </div>
            ) : (
              renderCard(g[0])
            );
            // ganze Übungskarte nach links wischen: ohne Satz heute weglassen, angefangen → Übung beenden (mit Rückgängig)
            // ohne gespeicherten Satz immer wegwischbar (auch wenn keine Sätze mehr offen sind); angefangen → beenden, solange noch Sätze offen sind
            const swipeAction = session.finishedAt ? undefined : !groupWork(g) ? 'skip' : groupDone(g) ? undefined : 'end';
            const swipeable = (
              <SwipeToDelete
                key={g[0].key}
                rounded="rounded-card"
                label={swipeAction === 'end' ? tr('Beenden') : tr('Heute weglassen')}
                peek={swipeAction && gi === 0 && swipeHintSeen === false ? () => void setMeta('swipeHintSeen', true) : undefined}
                onDelete={swipeAction ? () => dismissGroup(g) : undefined}
              >
                {/* Wechsel zwischen zugeklappt und offen: neuer Inhalt blendet weich ein */}
                <div key={isOpen(g[0].key) ? 'open' : 'closed'} className="animate-fade-in">
                  {card}
                </div>
              </SwipeToDelete>
            );
            if (!inChain)
              return (
                <div key={g[0].key} data-flip={g[0].key}>
                  {swipeable}
                </div>
              );
            return (
              <div key={g[0].key} data-flip={g[0].key} className="border-l-2 border-amber-400 pl-2">
                {starts && (
                  <p className="mb-1.5 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-amber-300">
                    <Link2 size={12} /> {tr('Superset – abwechselnd')}
                  </p>
                )}
                {swipeable}
              </div>
            );
          })}
        </div>

        {hiddenList.length > 0 && (
          <div data-flip="hidden">
            <HiddenUnits units={hiddenList} reason={(u) => REASON_TEXT(hidden.get(u.key)!)} onRestore={restore} />
          </div>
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
          {/* immer erreichbar am Listenende – nicht nur über „Fertig“ */}
          <button type="button" className="mt-6 w-full py-3 text-sm font-semibold text-red-400 active:opacity-60" onClick={discard}>
            {tr('Training löschen')}
          </button>
        </div>
      </div>
      <CardioSheet open={!!cardioSheet} onClose={() => setCardioSheet(null)} entry={cardioSheet?.entry} sessionId={session.id} gymId={session.gymId} />
      <Modal open={finishing} onClose={() => setFinishing(false)} title={tr('Noch nichts gespeichert')}>
        <p className="mb-5 text-[15px] leading-relaxed text-slate-300">{tr('Ohne gespeichertes Set wird das Training nicht gezählt.')}</p>
        <div className="space-y-2">
          <Button className="w-full" onClick={() => complete()}>
            {tr('Beenden')}
          </Button>
          <Button variant="secondary" className="w-full" onClick={() => setFinishing(false)}>
            {tr('Weiter trainieren')}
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
      {/* Pause nach jedem Satz, außer nach dem letzten geplanten */}
      {undo &&
        createPortal(
          <div className="vv-fix fixed inset-x-0 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+6rem)] z-50 px-3">
            <div className="mx-auto flex max-w-md animate-slide-up items-center justify-between gap-3 rounded-2xl bg-slate-100 px-4 py-3 text-sm text-black shadow-2xl">
              <span className="min-w-0 truncate font-medium">{undo.text}</span>
              <button
                type="button"
                className="shrink-0 font-bold text-emerald-700"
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
      <RestTimer lastSetAt={lastSetAt} compound={!!lastSet && isCompound(lastSet.exerciseId)} enabled={!session.finishedAt && doneSets < plannedSets} />
    </>
  );
}

/** Eingeklappte Übung im Training: Name, Fortschritt der Sätze – antippen klappt sie auf */
function CollapsedGroup({
  units,
  work,
  planned,
  sets,
  prescription,
  onOpen,
}: {
  units: Unit[];
  work: number;
  planned: number;
  sets: SetEntry[];
  prescription: { sets: number; repMin: number; repMax: number };
  onOpen: () => void;
}) {
  const ex = units[0].exercise;
  const side = units.length === 2 ? splitSide(ex.name) : ex.unilateral ? { base: ex.name } : undefined;
  const done = work >= planned && work > 0;
  const best = sets
    .filter((s) => !s.isWarmup)
    .reduce<SetEntry | undefined>((b, s) => ((s.weightKg ?? 0) * 100 + (s.reps ?? 0) > (b ? (b.weightKg ?? 0) * 100 + (b.reps ?? 0) : -1) ? s : b), undefined);
  const sub = work
    ? tr('{0}/{1} Sets{2}', [work, planned, best ? ` · ${best.weightKg ? `${fmtNumber(best.weightKg)} kg × ` : ''}${best.reps ?? ''}` : ''])
    : ex.type === 'time_distance'
      ? `${planned} ${planned === 1 ? 'Durchgang' : tr('Durchgänge')}`
      : tr(side ? '{0} × {1}–{2} Reps je Seite' : '{0} × {1}–{2} Reps', [prescription.sets, prescription.repMin, prescription.repMax]);
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-card bg-slate-900 px-4 py-3 text-left">
      <TechnikTile exercise={ex} size="sm" />
      <span className="min-w-0 flex-1">
        <ExerciseName name={side ? `${side.base} (links + rechts)` : ex.name} className="block font-semibold leading-snug" />
        <span className="block text-xs text-slate-500">{sub}</span>
      </span>
      {done ? (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-black">
          <Check size={16} strokeWidth={3} />
        </span>
      ) : (
        <ChevronDown size={18} className="shrink-0 text-slate-500" />
      )}
    </button>
  );
}

/** Eingeklappte Liste der ausgeblendeten Übungen mit „Zurückholen“ */
function HiddenUnits({ units, reason, onRestore }: { units: Unit[]; reason: (u: Unit) => string; onRestore: (u: Unit) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="mt-4 rounded-card bg-slate-900">
      <button type="button" className="flex w-full items-center justify-between px-4 py-3 text-left" onClick={() => setOpen(!open)}>
        <span className="flex items-center gap-2 text-sm font-semibold text-slate-300">
          <EyeOff size={16} className="text-slate-500" /> {tr('Ausgeblendet (')}
          {units.length})
        </span>
        <ChevronDown size={18} className={`text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul className="divide-y divide-slate-800 border-t border-slate-800">
          {units.map((u) => (
            <li key={u.key} className="flex items-center gap-3 px-4 py-2.5">
              <TechnikTile exercise={u.exercise} />
              <span className="min-w-0 flex-1">
                <ExerciseName name={u.exercise.name} className="block text-sm font-medium" />
                <span className="block text-xs text-slate-500">{reason(u)}</span>
              </span>
              <button type="button" className="shrink-0 text-sm font-semibold text-white" onClick={() => onRestore(u)}>
                {tr('Zurückholen')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Fortschritt im Training: Gym, Sätze als Ring, bisheriges Volumen – bewusst ohne Uhr. */
/** Nächste Übung aufgeklappt, aber außer Sicht (oben weg oder hinter dem Pause-Timer): sanft hinscrollen, nachdem die Karten nachgerückt sind */
function ScrollToFocus({ focusKey }: { focusKey?: string }) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!focusKey) return;
    const t = setTimeout(() => {
      // nie mitten im Eintippen scrollen (iOS-Tastatur)
      const a = document.activeElement;
      if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) return;
      const el = document.querySelector<HTMLElement>(`[data-flip="${CSS.escape(focusKey)}"]`);
      if (!el) return;
      const r = el.getBoundingClientRect();
      const top = 72; // Höhe der mitlaufenden Leiste
      if (r.top < top || r.top > window.innerHeight * 0.55) window.scrollTo({ top: window.scrollY + r.top - top - 8, behavior: reducedMotion() ? 'auto' : 'smooth' });
    }, 380);
    return () => clearTimeout(t);
  }, [focusKey]);
  return null;
}

/** Kopf im Training: klein und mitlaufend – Zurück, Tag + Gym, Fortschritt, „Fertig“ */
function ProgressBar({ title, gymName, done, planned, onBack, action }: { title: string; gymName: string; done: number; planned: number; onBack: () => void; action?: ReactNode }) {
  const pct = planned ? Math.min(1, done / planned) : 0;
  const r = 13;
  const c = 2 * Math.PI * r;
  return (
    <div className="sticky top-0 z-10 -mx-4 mb-4 flex items-center gap-2 bg-black px-4 pb-2 pt-[calc(env(safe-area-inset-top)+0.5rem)]">
      <button
        type="button"
        aria-label={tr('Zurück')}
        onClick={onBack}
        className="-ml-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-200 active:bg-slate-800"
      >
        <ChevronLeft size={24} strokeWidth={2} />
      </button>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[17px] font-bold leading-tight">{title}</span>
        {gymName && <span className="block truncate text-xs text-slate-500">{gymName}</span>}
      </span>
      <span className="flex shrink-0 items-center gap-1.5" aria-label={tr('{0} von {1} Sets', [done, planned])}>
        <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden>
          <circle cx="15" cy="15" r={r} fill="none" stroke="#3a3a3c" strokeWidth="3.5" />
          <circle
            cx="15"
            cy="15"
            r={r}
            fill="none"
            stroke={pct >= 1 ? '#34d399' : '#fff'}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={`${c} ${c}`}
            strokeDashoffset={(1 - pct) * c}
            transform="rotate(-90 15 15)"
            className="transition-[stroke-dashoffset,stroke] duration-500 ease-out"
          />
        </svg>
        <span className="text-sm font-bold tabular-nums">
          {done}/{planned}
        </span>
      </span>
      {action}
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
