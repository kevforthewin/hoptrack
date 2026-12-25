import { tn, tr } from '../../i18n';
/** Fortschritt → Alle Übungen: suchen oder nach Muskel, je Übung das letzte beste Set und ob sie steigt oder hängt. */
import { useMemo, useState } from 'react';
import type { ExerciseType } from '../../model/types';
import { matchesExercise } from '../../domain/exerciseSearch';
import { compareExercises } from '../../domain/exerciseOrder';
import { ChevronRight } from 'lucide-react';
import { TechnikTile } from '../../components/Technik';
import { SPLIT_LABEL } from '../../domain/dashboard';
import { canonMuscle, MUSCLE_ORDER } from '../../domain/planVolume';
import { MuscleAccordion, SearchField } from '../../components/MuscleAccordion';
import type { Lift } from '../../domain/lifts';
import { LiftResult, NameLines } from './liftParts';
import type { ProgressData } from './progressData';

interface Row {
  id: string;
  name: string;
  muscle?: string;
  split: keyof typeof SPLIT_LABEL;
  type: ExerciseType;
  sessions: number;
  /** meisttrainiertes Gerät */
  lift: Lift;
  lastTs: number;
}

export function ExercisesTab({ data, onOpen }: { data: ProgressData; onOpen: (exerciseId: string) => void }) {
  const [q, setQ] = useState('');
  const rows = useMemo(() => {
    const out: Row[] = [];
    for (const [id, lifts] of data.liftsOf) {
      const ex = data.exercises.get(id);
      if (!ex || ex.type === 'time_distance') continue;
      out.push({
        id,
        name: ex.name,
        muscle: ex.muscleGroup,
        split: ex.split,
        type: ex.type,
        sessions: lifts.reduce((a, l) => a + l.all.length, 0),
        lift: lifts[0],
        lastTs: Math.max(...lifts.map((l) => l.all.at(-1)!.ts)),
      });
    }
    return out;
  }, [data]);

  const t = q.trim().toLowerCase();
  const filtered = rows.filter((r) => matchesExercise(r, t));
  const byName = (a: Row, b: Row) => compareExercises({ id: a.id, name: a.name, muscleGroup: a.muscle }, { id: b.id, name: b.name, muscleGroup: b.muscle });
  // die letzten 5 trainierten Übungen oben – der Rest eingeklappt nach Muskel
  const recent = [...rows].sort((a, b) => b.lastTs - a.lastTs).slice(0, 5);
  const row = (r: Row) => (
    <li key={r.id} className="flex items-center gap-3 pl-3">
      <TechnikTile exercise={{ id: r.id, name: r.name, muscleGroup: r.muscle }} />
      <button type="button" className="flex min-w-0 flex-1 items-center gap-3 py-2.5 pr-3 text-left" onClick={() => onOpen(r.id)}>
        <NameLines name={r.name} extra={tn(r.sessions, '{0} Training', '{0} Trainings')} />
        <LiftResult lift={r.lift} type={r.type} />
        <ChevronRight size={16} className="shrink-0 text-slate-600" />
      </button>
    </li>
  );

  return (
    <>
      <SearchField value={q} onChange={setQ} placeholder={tr('Übung suchen')} />
      {t ? (
        filtered.length ? (
          <ul className="divide-y divide-slate-800 rounded-card bg-slate-900">{[...filtered].sort(byName).map(row)}</ul>
        ) : (
          <p className="text-sm text-slate-500">{tr('Nichts gefunden.')}</p>
        )
      ) : (
        <>
          {recent.length > 0 && (
            <section className="mb-4">
              <h3 className="label">{tr('Zuletzt trainiert')}</h3>
              <ul className="divide-y divide-slate-800 rounded-card bg-slate-900">{recent.map(row)}</ul>
            </section>
          )}
          <MuscleAccordion
            sections={MUSCLE_ORDER.map((m) => ({
              m,
              list: rows.filter((r) => canonMuscle(r.muscle ?? '') === m).sort(byName),
            }))
              .concat([
                {
                  m: 'Sonstiges',
                  list: rows.filter((r) => !MUSCLE_ORDER.includes(canonMuscle(r.muscle ?? ''))).sort(byName),
                },
              ])
              .filter((x) => x.list.length)
              .map(({ m, list }) => ({
                muscle: m,
                split: list[0].split,
                count: list.length,
                body: <ul className="divide-y divide-slate-800">{list.map(row)}</ul>,
              }))}
          />
        </>
      )}
    </>
  );
}
