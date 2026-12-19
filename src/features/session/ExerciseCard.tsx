import { tr, trName } from '../../i18n';
import { freeLabel } from '../../domain/labels';
import { shortGymName } from '../../domain/gymName';
import { askConfirm } from '../../components/confirm';
import { useState } from 'react';
import { splitSide } from '../../domain/exerciseDefaults';
import { loadStep } from '../../domain/loadStep';
import { ExerciseName } from '../../components/ExerciseName';
import { applyDeload } from '../../domain/deload';
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  Link2,
  MapPin,
  Rotate3d,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Info,
  LineChart,
  MoreHorizontal,
  Sparkles,
  StickyNote,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { TechnikTile } from '../../components/Technik';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { Button, Modal } from '../../components/ui';
import { all, db } from '../../local/db';
import { decideNewHere, targetFor } from '../../local/queries';
import { LEVEL_LABEL } from '../../domain/history';
import { e1rm } from '../../domain/metrics';
import type { Prescription, WorkSet } from '../../domain/progression';
import { fmtDate, fmtKg, fmtNumber, fmtShortDate } from '../../domain/units';
import type { Exercise, GymMachine, SetEntry } from '../../model/types';
import { fmtSet } from './format';
import { SetTable } from './SetTable';
import { ExplainModal } from '../../components/ExplainModal';
import { movementViewsFor } from '../../domain/exerciseLibrary';
import { exerciseRoles } from '../../domain/muscleMap';

const SHOW_EXERCISE_DEMOS = true;

const HINT_STYLE = {
  first: 'bg-slate-800 text-slate-200',
  increase: 'bg-emerald-500/15 text-emerald-300',
  repeat: 'bg-slate-800 text-slate-200',
  deload: 'bg-amber-500/15 text-amber-300',
} as const;

interface Props {
  /** Plan-Übung durch eine andere ersetzen (gibt's hier nicht / nur heute) */
  onReplace?: () => void;
  sessionId: string;
  gymId: string;
  exercise: Exercise;
  machine?: GymMachine;
  alternatives: GymMachine[];
  prescription: Prescription;
  /** Deload-Woche: Ziel leichter */
  deload?: boolean;
  sets: SetEntry[];
  onPickMachine: () => void;
  /** Gerät in diesem Gym anlegen, falls noch keins da ist (Gerät entsteht beim Trainieren) */
  ensureMachine?: () => Promise<GymMachine>;
  /** vorzeitig beendet: offene Sätze entfallen */
  ended?: boolean;
  onEnd?: () => void;
  /** Plan dauerhaft anpassen (nicht nur dieses Training) */
  /** Links/Rechts-Paar in einer Kachel: erster Teil mit Kopf, zweiter nur mit Seitenzeile */
  pair?: 'first' | 'second';
  plan?: { gymName: string; dayName: string; onExcludeGym?: () => void; onRemove?: () => void; onAdd?: () => void };
  /** Platz aus einer Vorlage: Übung kann gegen eine Alternative getauscht werden (solange noch kein Satz gespeichert ist) */
  /** einseitige Übung: Seite dieser Kachel (Sätze, Ziel und Verlauf je Seite) */
  side?: 'links' | 'rechts';
  /** Links/Rechts-Paar: eine „Neu hier“-Entscheidung gilt für beide Seiten */
  decideAlso?: (same: boolean) => Promise<void>;
  /** Karte zuklappen (Kopf antippen oder Pfeil) */
  onCollapse?: () => void;
  hideNewHere?: boolean;
  /** Training „Unterwegs“: kein Gerät wählbar, Geräteübungen ohne Vergleich */
  travel?: boolean;
}

const scoreOf = (type: Exercise['type'], s: WorkSet) =>
  type === 'time_distance' ? (s.distanceM ?? 0) || (s.durationSec ?? 0) : type === 'bodyweight' && !s.weightKg ? (s.reps ?? 0) : e1rm(s.weightKg ?? 0, s.reps ?? 0);

export function ExerciseCard({
  sessionId,
  gymId,
  exercise,
  machine,
  alternatives,
  prescription,
  sets,
  onPickMachine,
  ensureMachine,
  onReplace,
  deload,
  ended,
  onEnd,
  plan,
  pair,
  decideAlso,
  hideNewHere,
  onCollapse,
  side,
  travel,
}: Props) {
  const nav = useNavigate();
  const needsMachine = !machine && !exercise.freeWeight && alternatives.length > 0;
  const info = useLiveQuery(
    () => targetFor({ exercise, machine, prescription, excludeSessionId: sessionId, side, travel }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [exercise.id, machine?.id, machine?.weightStepKg, JSON.stringify(prescription), sessionId, side, travel],
  );
  const noteRow = useLiveQuery(async () => (machine ? (await all('machineNotes')).find((n) => n.machineId === machine.id) : undefined), [machine?.id]);
  const note = noteRow?.note || undefined;
  const [menu, setMenu] = useState(false);
  const [removing, setRemoving] = useState(false);
  const close = () => {
    setMenu(false);
    setRemoving(false);
  };
  const [explain, setExplain] = useState(false);
  const views = SHOW_EXERCISE_DEMOS ? movementViewsFor(exercise) : [];
  const movement = views[0];

  const target = info && (deload ? applyDeload(info.target, (w) => loadStep(exercise, w, machine?.weightStepKg || 2.5), machine?.weightSteps) : info.target);
  const used = info?.used;
  const previous = used?.sessions.at(-1)?.sets ?? [];
  const bestBefore = Math.max(0, ...(used?.sessions.flatMap((s) => s.sets.map((x) => scoreOf(exercise.type, x))) ?? []));
  const workSets = sets.filter((s) => !s.isWarmup);
  // heute geplante Sätze: nach „Übung beenden“ entfallen die offenen
  const todaySets = target ? target.sets.slice(0, ended ? workSets.length : Math.max(workSets.length, target.sets.length)) : [];
  const done = !!target && workSets.length > 0 && workSets.length >= todaySets.length;
  // verknüpftes Gerät: Gym, aus dem die Werte stammen
  const linkedGymId = used?.level === 'model' ? used.sessions.at(-1)?.gymId : undefined;
  const linkedGym = useLiveQuery(async () => {
    const g = linkedGymId ? await db.gyms.get(linkedGymId) : undefined;
    return g && shortGymName(g);
  }, [linkedGymId]);
  // Vergleichsbasis in den Details – nur wenn kein Herkunfts-Badge sie schon nennt
  const levelText = used?.level === 'free' ? LEVEL_LABEL.free : info?.levels.exercise.sessions.length ? tr('Neues Gerät') : tr('Erstes Mal');
  // unterwegs: Orientierung nur aus deinem Gym (Sätze an einem Gerät), nicht von früheren Reisen
  const orientation = !used ? (travel && !exercise.freeWeight ? info?.levels.exercise.sessions.filter((s) => s.machineId) : info?.levels.exercise.sessions)?.at(-1) : undefined;
  // „Neu hier“: Übung schon in einem anderen Gym an einem Gerät gemacht, hier noch nicht entschieden
  const elsewhere =
    !hideNewHere && !travel && !exercise.freeWeight && !used && !noteRow?.linkKey
      ? info?.levels.exercise.sessions.filter((s) => s.machineId && s.gymId && s.gymId !== gymId).at(-1)
      : undefined;
  const elsewhereGym = useLiveQuery(async () => {
    const g = elsewhere?.gymId ? await db.gyms.get(elsewhere.gymId) : undefined;
    return g && shortGymName(g);
  }, [elsewhere?.gymId]);
  const decide = async (same: boolean) => {
    const m = machine ?? (ensureMachine ? await ensureMachine() : undefined);
    if (!m) return;
    await decideNewHere(exercise.id, gymId, m, same);
    await decideAlso?.(same);
  };

  const [details, setDetails] = useState(false);
  // konkreter Ziel-Chip: der erste Satz, der sich gegenüber letztem Mal ändert („Heute: 70 kg × 10“ · „letztes Mal 70 × 9“)
  const changeAt = target
    ? Math.max(
        0,
        target.sets.findIndex((x, i) => x.weightKg !== previous[i]?.weightKg || x.reps !== previous[i]?.reps),
      )
    : 0;
  const goal = target?.sets[changeAt];
  const before = previous[changeAt] ?? previous.at(-1);
  const concrete = !!goal && (goal.weightKg !== undefined || exercise.type === 'bodyweight' || exercise.type === 'time_distance') && goal.reps !== undefined;
  const travelMachine = !!travel && !exercise.freeWeight;
  const hint = !target
    ? ''
    : target.reason === 'first' && !info?.estimate
      ? travelMachine
        ? tr('Gewicht nach Gefühl')
        : orientation
          ? tr('Erstes Mal hier')
          : tr('Erstes Mal')
      : concrete
        ? tr(target.reason === 'deload' ? 'Deload: {0}' : info?.estimate && !used ? 'Heute etwa: {0}' : 'Heute: {0}', [fmtSet(exercise.type, goal!)])
        : target.reason === 'deload'
          ? tr('Deload: leichter trainieren')
          : tr('Erstes Mal');
  const travelKg = travelMachine && orientation ? Math.max(0, ...orientation.sets.map((x) => x.weightKg ?? 0)) : 0;
  const hintSub =
    target && concrete && before && used
      ? tr('letztes Mal {0}', [fmtSet(exercise.type, before).replace(' kg', '')])
      : travelKg && target?.reason === 'first'
        ? tr('zuhause zuletzt {0}', [fmtKg(travelKg)])
        : '';
  const HintIcon = !target ? Info : target.reason === 'increase' ? TrendingUp : target.reason === 'repeat' ? ArrowRight : target.reason === 'deload' ? TrendingDown : Sparkles;
  // Gerätezeile ohne Doppelungen: heißt das Gerät wie die Übung, steht dort nur „Gerät ändern“
  const sameName = !!machine && exercise.name.trim().toLowerCase().includes(machine.label.trim().toLowerCase());
  const machineText = machine
    ? sameName
      ? tr('Gerät ändern')
      : machine.label
    : exercise.freeWeight
      ? freeLabel(exercise)
      : travel
        ? tr('Gerät unterwegs – zählt nicht für zuhause')
        : tr('Gerät wählen');
  const subText = !machine && exercise.freeWeight ? tr('alle Gyms') : undefined;
  // Machine Matching: woher die Zahlen stammen – dieses Gerät, das baugleiche in einem anderen Gym, oder nur Orientierung
  const orientationKg = orientation ? Math.max(0, ...orientation.sets.map((x) => x.weightKg ?? 0)) : 0;
  const origin = travelMachine
    ? undefined
    : used?.level === 'machine'
      ? { kind: 'same' as const, text: tr('Dieses Gerät · {0}', [fmtShortDate(used.sessions.at(-1)!.date)]) }
      : used?.level === 'model'
        ? { kind: 'match' as const, text: tr('Matched · {0}', [linkedGym ?? tr('anderes Gym')]) }
        : !exercise.freeWeight && orientation
          ? { kind: 'new' as const, text: orientationKg ? tr('Neues Gerät · Orientierung {0}', [fmtKg(orientationKg)]) : tr('Neues Gerät') }
          : undefined;
  const originBadge = origin && (
    <span
      data-testid="origin"
      data-kind={origin.kind}
      className={`mt-1.5 inline-flex max-w-full items-start gap-1 rounded-xl px-2 py-0.5 leading-snug text-xs font-semibold ${ORIGIN_STYLE[origin.kind]}`}
    >
      {origin.kind === 'same' ? (
        <Check size={12} strokeWidth={2.6} className="mt-0.5 shrink-0" />
      ) : origin.kind === 'match' ? (
        <Link2 size={12} strokeWidth={2.6} className="mt-0.5 shrink-0" />
      ) : (
        <MapPin size={12} strokeWidth={2.6} className="mt-0.5 shrink-0" />
      )}
      <span>{origin.text}</span>
    </span>
  );

  // ohne Gerät: Zeile trotzdem zeigen, wenn man die Übung hier ersetzen kann (Gerät gibt's hier nicht)
  const showMachineLine = true;
  const sideSplit = side ? { base: exercise.name, side } : pair ? splitSide(exercise.name) : undefined;
  const machineButton = travel ? (
    <span className="mt-0.5 block text-sm leading-snug text-slate-400">
      {machineText}
      {subText && <span className="text-slate-500"> · {subText}</span>}
    </span>
  ) : (
    <button type="button" onClick={onPickMachine} className="mt-0.5 flex max-w-full items-start gap-0.5 text-left text-sm leading-snug text-slate-400">
      <span className={`line-clamp-2 ${needsMachine ? 'font-semibold text-amber-300' : ''}`}>
        {machineText}
        {subText && <span className="text-slate-500"> · {subText}</span>}
      </span>
      <ChevronDown size={14} className="mt-0.5 shrink-0" />
    </button>
  );
  const sideRow = sideSplit?.side && (
    <div className={`flex items-baseline gap-2 ${pair === 'first' ? 'mt-3' : ''}`}>
      <span className="shrink-0 text-xs font-bold uppercase tracking-wide text-slate-300">
        {done && <Check size={14} className="mr-0.5 inline text-emerald-400" strokeWidth={3} />}
        {sideSplit.side === 'links' ? tr('Links') : tr('Rechts')}
      </span>
      <span className="min-w-0">{machineButton}</span>
    </div>
  );

  return (
    <section className={pair ? (pair === 'second' ? 'border-t border-slate-800 px-4 pb-4 pt-3' : 'p-4 pb-3') : 'rounded-card bg-slate-900 p-4'}>
      {pair === 'second' ? (
        sideRow
      ) : (
        <>
          {/* Kopf: Muskel-Icon, Übung, Gerät (antippen = wechseln), Aktionen */}
          <div className="flex items-start gap-3">
            <TechnikTile exercise={exercise} />
            <div className="min-w-0 flex-1">
              <h3 className="text-lg font-bold leading-snug">
                <button type="button" className="text-left" onClick={onCollapse} disabled={!onCollapse}>
                  {done && !pair && <Check size={18} className="mr-1 inline text-emerald-400" strokeWidth={3} />}
                  <ExerciseName name={sideSplit ? `${sideSplit.base} (links + rechts)` : exercise.name} className="inline" />
                </button>
              </h3>
              {!pair && showMachineLine && machineButton}
              {!pair && originBadge}
            </div>
            {/* rechts nur zwei Ziele mit Abstand: Optionen und Zuklappen (gleiche Stelle wie der Pfeil im zugeklappten Zustand) */}
            <div className="-mr-2 -mt-1 flex shrink-0 items-center gap-1">
              <button
                type="button"
                aria-label={tr('Optionen')}
                onClick={() => setMenu(true)}
                className="flex h-11 w-11 items-center justify-center rounded-full text-slate-400 active:bg-slate-800"
              >
                <MoreHorizontal size={20} strokeWidth={2} />
              </button>
              {onCollapse && (
                <button
                  type="button"
                  aria-label={tr('Zuklappen')}
                  onClick={onCollapse}
                  className="flex h-11 w-11 items-center justify-center rounded-full text-slate-500 active:bg-slate-800"
                >
                  <ChevronUp size={20} strokeWidth={2} />
                </button>
              )}
            </div>
          </div>

          {sideRow}
        </>
      )}

      {/* Eine kurze Hinweiszeile – Details beim Antippen */}
      {target && !((elsewhere || (hideNewHere && !travel && !used && orientation)) && sets.length === 0) && (
        <button type="button" onClick={() => setDetails(!details)} className="mt-3 flex w-full items-center gap-2 text-left text-sm">
          <span className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium ${HINT_STYLE[target.reason]}`}>
            <HintIcon size={14} strokeWidth={2.2} /> {hint}
          </span>
          {hintSub && <span className="min-w-0 truncate text-xs text-slate-500">{hintSub}</span>}
          {note && <StickyNote size={14} className="shrink-0 text-slate-500" aria-label={tr('Notiz vorhanden')} />}
        </button>
      )}
      {/* Gerät hier noch unbekannt: Ersatz direkt anbieten statt versteckt im Menü */}
      {onReplace && !machine && !exercise.freeWeight && sets.length === 0 && pair !== 'second' && (
        <button
          type="button"
          onClick={onReplace}
          data-testid="replace-box"
          className="mt-3 flex w-full items-center gap-3 rounded-2xl bg-sky-500/10 px-3.5 py-3 text-left ring-1 ring-inset ring-sky-400/20 active:opacity-70"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-500/15 text-sky-300">
            <ArrowLeftRight size={16} strokeWidth={2.2} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-white">{tr('Gibt’s hier nicht? Ersatz wählen')}</span>
            <span className="block text-xs text-slate-400">{travel ? tr('Passende Übung, nur für heute.') : tr('Passende Übung, auf Wunsch fürs Gym merken.')}</span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-sky-300" />
        </button>
      )}
      {target && details && (
        <div className="mt-2 space-y-1 rounded-2xl bg-black/40 px-3 py-2 text-xs text-slate-400">
          <p>
            <span className="text-slate-300">{tr('Ziel:')}</span> {target.sets.map((x) => fmtSet(exercise.type, x)).join(' · ')}
          </p>
          <p>{target.message}</p>
          {!origin && <p>{tr('Vergleich: {0}', [levelText])}</p>}
          {info?.estimate && (
            <p>
              {tr('Geschätzt aus {0} (Maximalkraft ≈ {1} kg), mit Sicherheitsabschlag. Fühlt es sich zu leicht an, steigere im nächsten Set.', [
                info.estimate.fromName,
                fmtNumber(info.estimate.fromE1rm, 0),
              ])}
            </p>
          )}
          {orientation && <p>{tr('Orientierung (anderes Gerät, {0}): {1}', [fmtDate(orientation.date), orientation.sets.map((x) => fmtSet(exercise.type, x)).join(', ')])}</p>}
          {note && (
            <p className="flex items-center gap-1 italic">
              <StickyNote size={12} /> {note}
            </p>
          )}
        </div>
      )}

      {elsewhere && sets.length === 0 && (
        <div className="mt-3 rounded-2xl bg-slate-800/70 p-3 text-sm">
          <p className="text-slate-300">
            <span className="font-semibold text-white">{tr('Machine Matching: dieselbe Maschine wie in {0}?', [elsewhereGym ?? tr('deinem anderen Gym')])}</span>{' '}
            {tr('Dort zuletzt')}{' '}
            {elsewhere.sets
              .slice(0, 1)
              .map((x) => fmtSet(exercise.type, x))
              .join('')}
            .
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Button className="min-h-10 px-2 text-sm" onClick={() => decide(true)}>
              Match
            </Button>
            <Button variant="secondary" className="min-h-10 px-2 text-sm" onClick={() => decide(false)}>
              {tr('Neu')}
            </Button>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">{tr('Bei „Match“ gelten deine Gewichte von dort auch hier.')}</p>
        </div>
      )}

      {target && (
        <div className="mt-3">
          <SetTable
            ensureMachine={ensureMachine}
            sessionId={sessionId}
            exercise={exercise}
            machine={machine}
            sets={sets}
            target={todaySets}
            onEnd={!ended && (workSets.length < todaySets.length || !workSets.length) ? onEnd : undefined}
            previous={previous}
            bestBefore={bestBefore}
            disabled={needsMachine}
            side={side}
          />
        </div>
      )}

      <Modal
        open={menu}
        onClose={() => {
          setMenu(false);
          setRemoving(false);
        }}
        title={removing ? tr('{0} aus dem Plan nehmen', [trName(exercise.name)]) : trName(exercise.name)}
      >
        {removing ? (
          <div className="space-y-2">
            {plan?.onExcludeGym && (
              <Button
                variant="secondary"
                className="w-full justify-start py-3"
                onClick={() => {
                  close();
                  plan.onExcludeGym!();
                }}
              >
                <span className="flex flex-col items-start text-left">
                  <span>{tr('In {0} weglassen', [plan.gymName])}</span>
                  <span className="text-xs font-normal text-slate-400">{tr('Bleibt im Plan für deine anderen Gyms.')}</span>
                </span>
              </Button>
            )}
            {plan?.onRemove && (
              <Button
                variant="secondary"
                className="w-full justify-start py-3 text-red-400"
                onClick={async () => {
                  if (!(await askConfirm(tr('„{0}“ aus dem Plan „{1}“ entfernen – für alle Gyms?', [trName(exercise.name), plan.dayName]), { ok: tr('Entfernen') }))) return;
                  close();
                  plan.onRemove!();
                }}
              >
                <span className="flex flex-col items-start text-left">
                  <span>{tr('Aus „{0}“ löschen', [plan.dayName])}</span>
                  <span className="text-xs font-normal text-slate-400">{tr('Für alle Gyms – sie kommt nicht mehr dran.')}</span>
                </span>
              </Button>
            )}
            <Button variant="ghost" className="w-full" onClick={() => setRemoving(false)}>
              {tr('Zurück')}
            </Button>
          </div>
        ) : (
          <div className="space-y-2">
            {onReplace && (
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => {
                  close();
                  onReplace();
                }}
              >
                <ArrowLeftRight size={18} /> {tr('Andere Übung')}
              </Button>
            )}
            {movement && (
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => {
                  close();
                  setExplain(true);
                }}
              >
                <Rotate3d size={18} /> {tr('Technik')}
              </Button>
            )}
            <Button variant="secondary" className="w-full" onClick={() => nav(`/progress?ex=${exercise.id}`)}>
              <LineChart size={18} /> {tr('Verlauf')}
            </Button>
            {plan?.onAdd && (
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => {
                  close();
                  plan.onAdd!();
                }}
              >
                {tr('Zum Plan „{0}“ hinzufügen', [plan.dayName])}
              </Button>
            )}
            {(plan?.onExcludeGym || plan?.onRemove) && (
              <button type="button" className="w-full py-3 text-sm font-semibold text-red-400" onClick={() => setRemoving(true)}>
                {tr('Aus dem Plan nehmen …')}
              </button>
            )}
          </div>
        )}
      </Modal>
      {explain && movement && <ExplainModal views={views} title={exercise.name} roles={exerciseRoles(exercise)} onClose={() => setExplain(false)} />}
    </section>
  );
}

/** Gerät für eine Übung im Gym auswählen – oder ein weiteres per Stichwort anlegen („Matrix“, „hinten links“) */
export function PickMachineModal({
  open,
  onClose,
  exercise,
  machines,
  onPick,
  onAddNew,
  onReplace,
}: {
  open: boolean;
  onClose: () => void;
  exercise?: Exercise;
  machines: GymMachine[];
  onPick: (id: string | undefined) => void;
  onAddNew: (label: string) => void;
  /** Übung gibt's in diesem Gym nicht → andere wählen */
  onReplace?: () => void;
}) {
  const [label, setLabel] = useState('');
  const ids = machines.map((m) => m.id).join();
  const lastUse = useLiveQuery(async () => {
    const m = new Map<string, number>();
    for (const s of await db.sets
      .where('exerciseId')
      .equals(exercise?.id ?? '')
      .toArray())
      if (s.machineId) m.set(s.machineId, Math.max(m.get(s.machineId) ?? 0, s.createdAt));
    return m;
  }, [exercise?.id, ids]);
  if (!exercise) return null;
  return (
    <Modal open={open} onClose={onClose} title={tr('Gerät für {0}', [trName(exercise.name)])}>
      <ul className="divide-y divide-slate-800">
        {machines.map((m) => (
          <li key={m.id}>
            <button type="button" className="w-full py-2.5 text-left" onClick={() => onPick(m.id)}>
              {m.label}
              {lastUse?.get(m.id) && <span className="block text-xs text-slate-500">{tr('zuletzt {0}', [fmtDate(lastUse.get(m.id)!)])}</span>}
            </button>
          </li>
        ))}
        {exercise.freeWeight && (
          <li>
            <button type="button" className="w-full py-2.5 text-left" onClick={() => onPick(undefined)}>
              {exercise.type === 'bodyweight' ? tr('Ohne Gerät') : tr('Free Weights (ohne Gerät)')}
            </button>
          </li>
        )}
      </ul>
      <div className="mt-3 rounded-2xl bg-slate-800/60 p-3">
        <span className="label">{machines.length ? tr('Anderes Gerät hier') : tr('Gerät hier benennen (optional)')}</span>
        <div className="flex gap-2">
          <input className="input" placeholder="z. B. Matrix, hinten links" value={label} onChange={(e) => setLabel(e.target.value)} />
          <Button
            className="shrink-0"
            disabled={!label.trim()}
            onClick={() => {
              onAddNew(label.trim());
              setLabel('');
            }}
          >
            {tr('Hinzufügen')}
          </Button>
        </div>
      </div>
      {onReplace && (
        <button type="button" className="mt-3 flex w-full items-center gap-3 rounded-2xl bg-slate-800/60 px-4 py-3 text-left" onClick={onReplace}>
          <ArrowLeftRight size={18} className="shrink-0 text-slate-400" />
          <span className="flex-1 font-medium">{tr('Gibt’s hier nicht – andere Übung')}</span>
        </button>
      )}
    </Modal>
  );
}

const ORIGIN_STYLE = { same: 'bg-emerald-500/15 text-emerald-300', match: 'bg-sky-500/15 text-sky-300', new: 'bg-amber-500/15 text-amber-300' } as const;
