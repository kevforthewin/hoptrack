import { tr, trName } from '../../i18n';
import { ExerciseBrowser } from '../../components/ExerciseBrowser';
import { CleanupHint } from '../exercises/ExerciseCleanupPage';
import { useEffect, useState } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Field, Modal } from '../../components/ui';
import { MuscleTile } from '../../components/MuscleIcon';
import { ExerciseName } from '../../components/ExerciseName';
import { all, db, save } from '../../local/db';
import { SPLIT_LABEL } from '../../domain/dashboard';
import { isCardioExercise, type Exercise, type GymMachine, type Split } from '../../model/types';

const splitTitle = (s: Split) => (s === 'other' ? tr('Rumpf & Sonstiges') : SPLIT_LABEL[s]);

/**
 * Gerät zu einem Gym vorab anlegen (optional – Geräte entstehen sonst beim Training): Übung wählen, Name, Gewichtssprung.
 */
export function AddMachineModal({
  gymId,
  open,
  onClose,
  exerciseId: presetExercise,
  onCreated,
  split,
}: {
  gymId: string;
  open: boolean;
  onClose: () => void;
  /** Vorauswahl, z. B. wenn im Training ein Gerät fehlt */
  exerciseId?: string;
  onCreated?: (m: GymMachine) => void;
  /** nur Übungen dieses Bereichs anzeigen */
  split?: Split;
}) {
  const quick = !onCreated;
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [label, setLabel] = useState('');
  const [step, setStep] = useState('2.5');
  const [added, setAdded] = useState<string[]>([]);
  const exercises = useLiveQuery(() => all('exercises'), []);

  useEffect(() => {
    if (!open) {
      setExercise(null);
      setAdded([]);
    }
  }, [open]);
  // aus dem Training: Übung steht fest → direkt zur Marke
  useEffect(() => {
    if (open && presetExercise && exercises && !exercise) choose(exercises.find((e) => e.id === presetExercise) ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, presetExercise, exercises]);

  const choose = (e: Exercise | null) => {
    setExercise(e);
    setLabel(e?.name ?? '');
    setStep('2.5');
  };

  // kein zweites Gerät anlegen, wenn es im Gym schon dasselbe gibt (gleiche Übung + gleicher Name)
  const store = async (exerciseId: string, name: string, stepKg: number): Promise<GymMachine> => {
    const n = (x: string) => x.trim().toLowerCase();
    const existing = (await all('gymMachines')).find((m) => m.gymId === gymId && m.exerciseId === exerciseId && n(m.label) === n(name));
    return (
      existing ??
      save('gymMachines', {
        gymId,
        exerciseId,
        label: name.trim(),
        weightStepKg: stepKg,
      })
    );
  };

  const stepKg = Number(step.replace(',', '.'));
  const create = async () => {
    if (!exercise) return;
    const m = await store(exercise.id, label, stepKg);
    if (quick) {
      setAdded((a) => [...a, label.trim() || exercise.name]);
      setExercise(null);
      return;
    }
    onCreated?.(m);
    onClose();
  };

  const title = exercise ? trName(exercise.name) : split ? tr('Gerät hinzufügen · {0}', [splitTitle(split)]) : tr('Gerät hinzufügen');
  return (
    <Modal open={open} onClose={onClose} title={title}>
      {!exercise ? (
        <>
          {added.length > 0 && (
            <p className="mb-3 flex items-center gap-1.5 rounded-xl bg-goal/10 px-3 py-2 text-sm text-goal-light">
              <Check size={16} /> {tr('Hinzugefügt:')} {added[added.length - 1]}
              {added.length > 1 && <span className="text-goal/70"> (+{added.length - 1})</span>}
            </p>
          )}
          <ExercisePicker gymId={gymId} split={split} preferId={presetExercise} onPick={choose} />
          {quick && added.length > 0 && (
            <div className="sticky bottom-0 -mx-5 mt-3 border-t border-slate-800 bg-slate-900 px-5 pb-1 pt-3">
              <Button className="w-full" onClick={onClose}>
                {tr('Fertig')}
              </Button>
            </div>
          )}
        </>
      ) : (
        <div className="space-y-4">
          <Field label={tr('Name im Gym')}>
            <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} />
          </Field>
          <Field label={tr('Kleinster Gewichtssprung (kg)')}>
            <input className="input" inputMode="decimal" value={step} onChange={(e) => setStep(e.target.value)} />
          </Field>
          <div className="flex gap-2">
            {!presetExercise && (
              <Button variant="secondary" className="flex-1" onClick={() => setExercise(null)}>
                {tr('Zurück')}
              </Button>
            )}
            <Button className="flex-1" disabled={!label.trim() || !(stepKg > 0)} onClick={create}>
              {tr('Hinzufügen')}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

/** Übung wählen: nach Bereich gruppiert, mit Suche; was es im Gym schon gibt, ist markiert */
function ExercisePicker({ gymId, split, preferId, onPick }: { gymId: string; split?: Split; preferId?: string; onPick: (e: Exercise) => void }) {
  const data = useLiveQuery(async () => {
    const [exercises, machines] = await Promise.all([all('exercises'), all('gymMachines')]);
    const inGym = new Map<string, number>();
    for (const m of machines) if (m.gymId === gymId) inGym.set(m.exerciseId, (inGym.get(m.exerciseId) ?? 0) + 1);
    return { exercises: exercises.filter((e) => !isCardioExercise(e)), inGym };
  }, [gymId]);
  if (!data) return null;
  const row = (e: Exercise) => (
    <li key={e.id}>
      <button type="button" className="flex w-full items-center gap-3 px-3 py-2.5 text-left" onClick={() => onPick(e)}>
        <MuscleTile muscle={e.muscleGroup} exerciseId={e.id} />
        <span className="min-w-0 flex-1">
          <ExerciseName name={e.name} className="block font-medium leading-snug" />
          <span className="block text-xs text-slate-500">
            {trName(e.muscleGroup)}
            {data.inGym.get(e.id) ? ` · schon ${data.inGym.get(e.id)}× hier` : ''}
          </span>
        </span>
        <ChevronRight size={16} className="shrink-0 text-slate-600" />
      </button>
    </li>
  );
  const prefer = preferId ? data.exercises.filter((e) => e.id === preferId) : [];
  return (
    <div className="space-y-3">
      <CleanupHint />
      {prefer.length > 0 && <Group title={tr('Passend')}>{prefer.map(row)}</Group>}
      <ExerciseBrowser
        exercises={data.exercises.filter((e) => !split || e.split === split)}
        prefer={split}
        multi={false}
        isOn={() => false}
        onToggle={async (id) => {
          // frisch angelegte Übung ist evtl. noch nicht in der Liste
          const e = data.exercises.find((x) => x.id === id) ?? (await db.exercises.get(id));
          if (e) onPick(e);
        }}
        note={(id) => (data.inGym.get(id) ? `schon ${data.inGym.get(id)}× hier` : undefined)}
        create
      />
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="label">{title}</h3>
      <ul className="divide-y divide-slate-800 rounded-2xl bg-slate-800/50">{children}</ul>
    </section>
  );
}
