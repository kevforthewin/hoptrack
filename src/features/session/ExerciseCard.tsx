import { tr, trName } from '../../i18n';
import { freeLabel } from '../../domain/labels';
import { shortGymName } from '../../domain/gymName';
import { askConfirm } from '../../components/confirm';
import { useLayoutEffect, useRef, useState } from 'react';
import { ExerciseName } from '../../components/ExerciseName';
import { applyDeload } from '../../domain/deload';
import { ArrowLeftRight, Check, ChevronDown, ChevronRight, EyeOff, LineChart, Link2, MoreHorizontal, Rotate3d } from 'lucide-react';
import { useTechnik } from '../../components/Technik';
import { MuscleShot } from '../../components/MuscleShot';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { Button, Modal } from '../../components/ui';
import { db } from '../../local/db';
import { exerciseNoteId, saveStep } from '../../local/notes';
import { linkMachines, targetFor, unlinkMachine } from '../../local/queries';
import { LEVEL_LABEL } from '../../domain/history';
import { nextAfterTest, type Prescription } from '../../domain/progression';
import { isAssisted } from '../../domain/strength';
import { fmtDate, fmtKg, fmtNumber, fmtShortDate } from '../../domain/units';
import type { Exercise, GymMachine, SetEntry } from '../../model/types';
import { fmtSet } from './format';
import { SetBoard, type Saved } from './SetBoard';
import { SetTable } from './SetTable';
import { NoteRow } from './NoteRow';
import { StepField } from './StepField';
import { MatchField } from '../gyms/MatchField';
import { scoreOf } from './setFormat';

interface Props {
  sessionId: string;
  gymId: string;
  exercise: Exercise;
  /** Überschrift; Links/Rechts-Paar: Name ohne Seite */
  title?: string;
  machine?: GymMachine;
  alternatives: GymMachine[];
  prescription: Prescription;
  /** Deload-Woche: Ziel leichter */
  deload?: boolean;
  /** Sets dieser Übung (bei einseitigen: der gewählten Seite) */
  sets: SetEntry[];
  /** Kacheln insgesamt: gespeicherte und offene Sets */
  rows: number;
  /** einseitige Übung bzw. Links/Rechts-Paar: Seite wählen (Sets, Ziel und Verlauf je Seite) */
  sides?: { active: 'links' | 'rechts'; count: Record<'links' | 'rechts', string>; onPick: (s: 'links' | 'rechts') => void };
  /** Seite, unter der die Sets gespeichert sind (nur einseitige Übung) */
  side?: 'links' | 'rechts';
  superset?: boolean;
  saved?: Saved;
  locked?: boolean;
  onSave: (v: Partial<SetEntry>, logged?: SetEntry, info?: { pr: boolean; label: string }) => Promise<unknown>;
  onAddRow: () => void;
  /** fertige Übung zum Ändern geöffnet */
  onClose?: () => void;
  onPickMachine: () => void;
  /** Gerät in diesem Gym anlegen, falls noch keins da ist (Gerät entsteht beim Trainieren) */
  ensureMachine?: () => Promise<GymMachine>;
  /** Links/Rechts-Paar: Gerät bzw. Übung der anderen Seite – beide teilen sich eine Notiz */
  pairNoteId?: string;
  /** Links/Rechts-Paar: Machine Matching gilt für beide Seiten (ohne Gym: Match lösen) */
  matchAlso?: (otherGymId: string | undefined) => Promise<void>;
  /** Plan-Übung durch eine andere ersetzen (gibt's hier nicht / nur heute) */
  onReplace?: () => void;
  /** Übung beenden: angefangen → offene Sets entfallen, sonst heute weglassen */
  onEnd?: { started: boolean; run: () => void };
  /** Plan dauerhaft anpassen (nicht nur dieses Training) */
  plan?: { gymName: string; dayName: string; onExcludeGym?: () => void; onRemove?: () => void; onAdd?: () => void };
  /** Training aus dem Verlauf oder nachgetragen: Vergleich nur mit Trainings davor */
  before?: number;
  /** Training „Unterwegs“: kein Gerät wählbar, Geräteübungen ohne Vergleich */
  travel?: boolean;
}

/** Aktuelle Übung im Training: Kopf mit Muskelbild und Gerät, darunter die Sets */
export function ExerciseCard({
  sessionId,
  gymId,
  exercise,
  title,
  machine,
  alternatives,
  prescription,
  deload,
  sets,
  rows,
  sides,
  side,
  superset,
  saved,
  locked,
  onSave,
  onAddRow,
  onClose,
  onPickMachine,
  ensureMachine,
  pairNoteId,
  matchAlso,
  onReplace,
  onEnd,
  plan,
  before,
  travel,
}: Props) {
  const nav = useNavigate();
  const technik = useTechnik(exercise);
  const needsMachine = !machine && !exercise.freeWeight && alternatives.length > 0;
  const info = useLiveQuery(
    () => targetFor({ exercise, machine, prescription, excludeSessionId: sessionId, side, travel, before }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [exercise.id, machine?.id, machine?.weightStepKg, JSON.stringify(prescription), sessionId, side, travel, before],
  );
  const [menu, setMenu] = useState(false);
  const [removing, setRemoving] = useState(false);
  const close = () => {
    setMenu(false);
    setRemoving(false);
  };

  const step = info?.step ?? (() => 2.5);
  const target = info && (deload ? applyDeload(info.target, step, info.steps, isAssisted(exercise)) : info.target);
  const used = info?.used;
  // neues Gerät oder lange Pause: Das erste Set ist ein Test, danach richtet sich das Gewicht nach dem, was gerade ging
  const testing = !!info?.test && !deload;
  const tested = testing ? sets.filter((s) => !s.isWarmup && s.setType !== 'drop' && !s.excluded).at(-1) : undefined;
  const after = tested && nextAfterTest(tested, prescription, step, info?.steps, info?.before);
  // Vorschlag 52,5 kg, gemacht 50 oder 55: Hat das Gerät nur 5-kg-Stufen? Ein Tipp, und ab dann passen Vorschläge und −/+
  const top = target?.sets[0]?.weightKg ?? 0;
  const done = sets.filter((s) => !s.isWarmup && s.weightKg).map((s) => s.weightKg!);
  const onlyFives =
    !!machine &&
    !info?.fixedStep &&
    !machine.weightSteps?.length &&
    step(top) === 2.5 &&
    top % 5 !== 0 &&
    done.length > 0 &&
    [...done, ...(used?.sessions.flatMap((s) => s.sets.map((x) => x.weightKg ?? 0)) ?? [])].every((w) => w % 5 === 0) &&
    Math.abs(done[0] - top) <= 2.5;
  // eigene Gewichtsstufe: gilt sofort und in kommenden Trainings, beim Links/Rechts-Paar für beide Seiten
  const ownIds = [...(exercise.freeWeight ? [exerciseNoteId(exercise.id)] : []), ...(machine ? [machine.id] : [])];
  const setStep = async (kg: number) => {
    const ids = ownIds.length ? ownIds : ensureMachine ? [(await ensureMachine()).id] : [];
    if (!ids.length) return;
    await saveStep(ids, kg);
    if (pairNoteId) await saveStep([pairNoteId], kg);
  };
  const previous = used?.sessions.at(-1)?.sets ?? [];
  const bestBefore = Math.max(0, ...(used?.sessions.flatMap((s) => s.sets.map((x) => scoreOf(exercise.type, x))) ?? []));
  // verknüpftes Gerät: Gym, aus dem die Werte stammen
  const linkedGymId = used?.level === 'model' ? used.sessions.at(-1)?.gymId : undefined;
  const linkedGym = useLiveQuery(async () => {
    const g = linkedGymId ? await db.gyms.get(linkedGymId) : undefined;
    return g && shortGymName(g);
  }, [linkedGymId]);
  // Vergleichsbasis in den Details – nur wenn die Gerätezeile sie nicht schon nennt
  const levelText = used?.level === 'free' ? LEVEL_LABEL.free : info?.levels.exercise.sessions.length ? tr('Neues Gerät') : tr('Erstes Mal');
  // unterwegs: Orientierung nur aus deinem Gym (Sätze an einem Gerät), nicht von früheren Reisen
  const orientation = !used ? (travel && !exercise.freeWeight ? info?.levels.exercise.sessions.filter((s) => s.machineId) : info?.levels.exercise.sessions)?.at(-1) : undefined;
  const match = async (other?: { id: string; gymId: string }) => {
    const m = machine ?? (ensureMachine ? await ensureMachine() : undefined);
    if (!m) return;
    await (other ? linkMachines(m.id, other.id) : unlinkMachine(m.id));
    await matchAlso?.(other?.gymId);
  };

  // Machine Matching: woher die Zahlen stammen – dieses Gerät, das baugleiche in einem anderen Gym, oder nur Orientierung
  const travelMachine = !!travel && !exercise.freeWeight;
  const orientationKg = orientation ? Math.max(0, ...orientation.sets.map((x) => x.weightKg ?? 0)) : 0;
  const origin = travelMachine
    ? undefined
    : used?.level === 'machine'
      ? { kind: 'same' as const, text: tr('Dieses Gerät · {0}', [fmtShortDate(used.sessions.at(-1)!.date)]) }
      : used?.level === 'model'
        ? { kind: 'match' as const, text: tr('Matched · {0}', [linkedGym ?? tr('anderes Gym')]) }
        : !exercise.freeWeight && orientation
          ? { kind: 'new' as const, text: orientationKg && !info?.test ? tr('Neues Gerät · Orientierung {0}', [fmtKg(orientationKg)]) : tr('Neues Gerät') }
          : undefined;
  // eine Zeile ohne Doppelungen: heißt das Gerät wie die Übung, reicht die Herkunft
  const sameName = !!machine && exercise.name.trim().toLowerCase().includes(machine.label.trim().toLowerCase());
  const machineText = machine
    ? sameName
      ? origin
        ? ''
        : tr('Gerät ändern')
      : machine.label
    : exercise.freeWeight
      ? freeLabel(exercise)
      : travel
        ? tr('Gerät unterwegs – zählt nicht für zuhause')
        : origin && !needsMachine
          ? ''
          : tr('Gerät wählen');
  const machineLine = (
    <span className={needsMachine ? 'font-semibold text-goal' : ''}>
      {superset && (
        <span className="font-semibold text-slate-200">
          <Link2 size={13} strokeWidth={2.4} className="mr-1 inline align-[-2px]" aria-hidden />
          {tr('Superset')}
          {(machineText || origin) && ' · '}
        </span>
      )}
      {machineText}
      {machineText && origin && ' · '}
      {origin && (
        <span data-testid="origin" data-kind={origin.kind} className={origin.kind === 'match' ? 'text-goal-light' : origin.kind === 'new' ? 'text-slate-200' : ''}>
          {origin.kind === 'match' && <Link2 size={13} strokeWidth={2.4} className="mr-1 inline align-[-2px]" aria-hidden />}
          {origin.text}
        </span>
      )}
    </span>
  );

  // kurzer Hinweis nur, wenn heute etwas anders ist als sonst
  const hintText = !target
    ? ''
    : target.reason === 'increase' || target.reason === 'carry' || target.reason === 'reps' || (target.reason === 'pause' && !testing) || (target.reason === 'deload' && !deload)
      ? target.message
      : testing
        ? after
          ? after.weightKg !== tested.weightKg
            ? tr('{0} Reps geschafft, weiter mit {1}.', [tested.reps ?? 0, fmtKg(after.weightKg!)])
            : ''
          : target.reason === 'pause'
            ? target.message
            : tr('So viele saubere Reps, wie du schaffst')
        : info?.estimate && !used
          ? tr('Gewicht geschätzt aus {0}', [trName(info.estimate.fromName)])
          : target.reason === 'first' && travelMachine
            ? [tr('Gewicht nach Gefühl'), orientationKg ? tr('zuhause zuletzt {0}', [fmtKg(orientationKg)]) : ''].filter(Boolean).join(' · ')
            : '';
  const hint = onlyFives ? (
    <button type="button" className="py-1" onClick={() => setStep(5)}>
      {tr('Geht hier nur in 5-kg-Stufen?')} <span className="font-semibold text-slate-50 underline underline-offset-4">{tr('Ja')}</span>
    </button>
  ) : (
    hintText
  );
  // Beispiel im Menü („Nach 50 kg kommt 55 kg“): letztes Gewicht heute, sonst vom letzten Mal, sonst das vorgeschlagene
  const stepFrom = sets.filter((s) => !s.isWarmup).at(-1)?.weightKg ?? (Math.max(0, ...previous.map((s) => s.weightKg ?? 0)) || top);
  const details = target && (
    <div className="mb-3 space-y-1.5 text-sm leading-snug text-slate-400">
      {!testing && (
        <>
          <p>
            <span className="text-slate-200">{tr('Ziel:')}</span> {target.sets.map((x) => fmtSet(exercise.type, x)).join(' · ')}
          </p>
          {target.message !== hintText && <p>{target.message}</p>}
        </>
      )}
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
    </div>
  );
  // „einseitig“ sagt schon die Seitenwahl
  const name = sides ? (title ?? exercise.name).replace(/\s*\(einseitig\)/i, '') : (title ?? exercise.name);
  const heading = useRef<HTMLHeadingElement>(null);
  const [wraps, setWraps] = useState(false);
  // zweizeiliger Name: Gerätezeile einzeilig, damit der Kopf nicht wächst
  useLayoutEffect(() => setWraps((heading.current?.offsetHeight ?? 0) > 32));
  const clamp = sides || wraps ? 'line-clamp-1' : 'line-clamp-2';
  const shot = <MuscleShot exercise={exercise} live size="lg" />;

  return (
    <section className="rounded-card bg-slate-900 px-4 pb-5 pt-4">
      {/* Kopf immer gleich hoch und nichts dazwischen: Gewicht und Reps liegen bei jeder Übung an derselben Stelle */}
      <div className="flex h-[84px] items-center gap-3.5">
        {technik.available ? (
          <button type="button" className="shrink-0 rounded-2xl active:scale-95" onClick={technik.open} aria-label={tr('Technik: {0}', [trName(exercise.name)])}>
            {shot}
          </button>
        ) : (
          shot
        )}
        <div className="min-w-0 flex-1">
          <h3 ref={heading} className={`font-bold leading-[1.15] tracking-tight ${name.length > (sides ? 16 : 32) ? 'text-[17px]' : 'text-[clamp(17px,5.4vw,21px)]'}`}>
            <ExerciseName name={name} className={sides ? '!line-clamp-1 !hyphens-none' : ''} />
          </h3>
          {travel ? (
            <span className={`mt-1 text-sm leading-snug text-slate-400 ${clamp}`}>{machineLine}</span>
          ) : (
            <button
              type="button"
              onClick={onPickMachine}
              className={`flex ${wraps && !sides ? 'w-max max-w-[calc(100%+50px)]' : 'max-w-full'} items-center gap-1 text-left text-sm leading-snug text-slate-400 ${
                sides ? "relative after:absolute after:-top-2 after:bottom-[-2px] after:left-0 after:w-full after:content-['']" : 'mt-0.5 py-1'
              }`}
            >
              <span className={`min-w-0 ${clamp}`}>{machineLine}</span>
              <ChevronDown size={14} className="shrink-0" />
            </button>
          )}
          {/* reicht unter „…“ bis zum Kartenrand */}
          {sides && (
            <div role="tablist" aria-label={tr('Seite')} className="-mr-[50px] mt-1 grid grid-cols-2 gap-0.5 rounded-xl bg-black/50 p-0.5">
              {(['links', 'rechts'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  role="tab"
                  aria-selected={sides.active === s}
                  onClick={() => sides.onPick(s)}
                  className={`h-8 whitespace-nowrap rounded-[10px] text-sm font-semibold tabular-nums ${sides.active === s ? 'bg-slate-700 text-slate-50' : 'text-slate-400'}`}
                >
                  {s === 'links' ? tr('Links') : tr('Rechts')} <span className="font-medium text-slate-400">{sides.count[s]}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          type="button"
          aria-label={tr('Optionen')}
          onClick={() => setMenu(true)}
          className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center self-start rounded-full text-slate-300 active:bg-slate-800"
        >
          <MoreHorizontal size={22} strokeWidth={2.2} />
        </button>
      </div>

      {target && (
        <div className={`mt-4 ${needsMachine ? 'pointer-events-none opacity-40' : ''}`}>
          {exercise.type === 'time_distance' ? (
            <>
              <SetTable sets={sets} target={target.sets} previous={previous} rows={rows} onSave={onSave} onAddRow={onAddRow} />
              {hint && <p className="mt-3 text-center text-sm leading-snug text-slate-400">{hint}</p>}
            </>
          ) : (
            <SetBoard
              key={side}
              exercise={exercise}
              step={step}
              steps={info?.steps}
              sets={sets}
              target={target.sets}
              test={testing}
              after={after}
              previous={previous}
              bestBefore={bestBefore}
              rows={rows}
              hint={hint}
              saved={saved}
              locked={locked}
              onSave={onSave}
              onAddRow={onAddRow}
            />
          )}
        </div>
      )}
      {/* erst, wenn klar ist, wozu die Notiz gehört: Gerät gewählt oder beim Speichern angelegt */}
      {target && !needsMachine && (machine || exercise.freeWeight || ensureMachine) && (
        <NoteRow ids={[...ownIds, ...(pairNoteId ? [pairNoteId] : [])]} free={exercise.freeWeight} ensureId={ensureMachine && (async () => (await ensureMachine()).id)} />
      )}

      {/* Gerät hier noch unbekannt: Ersatz direkt anbieten statt versteckt im Menü – unter den Sets, damit beim ersten Speichern nichts springt */}
      {onReplace && !machine && !exercise.freeWeight && sets.length === 0 && (
        <button
          type="button"
          onClick={onReplace}
          data-testid="replace-box"
          className="mt-4 flex w-full items-center gap-3 rounded-2xl bg-slate-800 px-3.5 py-2.5 text-left active:opacity-70"
        >
          <ArrowLeftRight size={18} strokeWidth={2.2} className="shrink-0 text-slate-400" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">{tr('Gibt’s hier nicht? Ersatz wählen')}</span>
            <span className="block text-[13px] text-slate-400">{travel ? tr('Passende Übung, nur für heute.') : tr('Passende Übung, auf Wunsch fürs Gym merken.')}</span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-slate-500" />
        </button>
      )}
      {onClose && (
        <button type="button" className="mt-3 w-full py-2 text-sm font-semibold text-slate-400 active:opacity-60" onClick={onClose}>
          {tr('Schließen')}
        </button>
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
            {details}
            {target && exercise.type !== 'time_distance' && !needsMachine && (machine || exercise.freeWeight || ensureMachine) && (
              <div className="pb-2">
                <StepField value={step(stepFrom)} from={stepFrom} free={exercise.freeWeight} onChange={setStep} />
              </div>
            )}
            {!exercise.freeWeight && !travel && (
              <div className="pb-2">
                <MatchField exerciseId={exercise.id} gymId={gymId} machineId={machine?.id} onChange={match} />
              </div>
            )}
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
            {technik.available && (
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => {
                  close();
                  technik.open();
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
            {onEnd && (
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => {
                  close();
                  onEnd.run();
                }}
              >
                {onEnd.started ? <Check size={18} /> : <EyeOff size={18} />} {onEnd.started ? tr('Übung beenden') : tr('Heute weglassen')}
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
      {technik.modal}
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
