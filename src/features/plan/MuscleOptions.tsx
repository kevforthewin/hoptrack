import { tr, trName } from '../../i18n';
import { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { ExerciseName } from '../../components/ExerciseName';
import { MuscleTile } from '../../components/MuscleIcon';
import { splitSide } from '../../domain/exerciseDefaults';
import { compareExercises } from '../../domain/exerciseOrder';
import { canonMuscle } from '../../domain/planVolume';
import { defaultReps } from '../../domain/slots';
import { save } from '../../local/db';
import type { Exercise, PlanDay, PlanDayExercise } from '../../model/types';

/** Übungen mit diesem Hauptmuskel, mit einem Tipp in einen Trainingstag – auch im Fortschritt bei „kommt zu kurz“ */
export function MuscleOptions({ muscle, days, pdes, exercises }: { muscle: string; days: PlanDay[]; pdes: PlanDayExercise[]; exercises: Map<string, Exercise> }) {
  const [pick, setPick] = useState<string>();
  const [added, setAdded] = useState<string[]>([]);
  const dayName = new Map(days.map((d) => [d.id, d.name]));
  const inPlan = new Map<string, string[]>();
  for (const p of pdes) {
    if (!dayName.has(p.planDayId)) continue;
    inPlan.set(p.exerciseId, [...(inPlan.get(p.exerciseId) ?? []), dayName.get(p.planDayId)!]);
  }
  // Übungen mit diesem Hauptmuskel; eigene zuerst, je Seite (links/rechts) nur einmal
  const seen = new Set<string>();
  const options = [...exercises.values()]
    .filter((e) => !e.deletedAt && e.type !== 'time_distance' && e.muscleGroup && canonMuscle(e.muscleGroup) === muscle)
    .sort((a, b) => Number(!inPlan.has(a.id)) - Number(!inPlan.has(b.id)) || compareExercises(a, b))
    .filter((e) => {
      const key = splitSide(e.name).base.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 10);

  const add = async (exerciseId: string, dayId: string) => {
    const count = pdes.filter((p) => p.planDayId === dayId).length;
    await save('planDayExercises', { planDayId: dayId, exerciseId, order: count, ...defaultReps(exerciseId) });
    setAdded((a) => [...a, exerciseId]);
    setPick(undefined);
  };

  return (
    <>
      <p className="label mt-3">{tr('Übungen für {0}', [trName(muscle)])}</p>
      <ul className="divide-y divide-slate-700/60">
        {options.map((e) => {
          const plannedOn = inPlan.get(e.id);
          const justAdded = added.includes(e.id);
          return (
            <li key={e.id} className="py-2">
              <div className="flex items-center gap-2">
                <MuscleTile muscle={e.muscleGroup} exerciseId={e.id} className="h-9 w-9" />
                <div className="min-w-0 flex-1">
                  <ExerciseName name={e.name} className="text-sm font-medium" />
                  {plannedOn && <p className="text-xs text-slate-500">{tr('im Plan: {0}', [[...new Set(plannedOn)].join(', ')])}</p>}
                </div>
                {justAdded ? (
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-goal text-black" aria-label={tr('Hinzugefügt')}>
                    <Check size={18} strokeWidth={3} />
                  </span>
                ) : (
                  <button
                    type="button"
                    aria-label={tr('{0} zum Plan hinzufügen', [e.name])}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-700 active:bg-slate-500"
                    onClick={() => (days.length === 1 ? add(e.id, days[0].id) : setPick(pick === e.id ? undefined : e.id))}
                  >
                    <Plus size={18} />
                  </button>
                )}
              </div>
              {pick === e.id && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-11">
                  <span className="text-xs text-slate-400">{tr('Zu Tag:')}</span>
                  {days.map((d) => (
                    <button key={d.id} type="button" className="chip bg-white px-3 py-1 text-sm text-black" onClick={() => add(e.id, d.id)}>
                      {d.name}
                    </button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
        {options.length === 0 && <li className="py-2 text-sm text-slate-500">{tr('Keine passenden Übungen gefunden.')}</li>}
      </ul>
    </>
  );
}
