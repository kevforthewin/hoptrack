import { tn, tr, trName } from '../../i18n';
/** Muskel im Fortschritt angetippt: wie viele Sets er bekommt, woher sie kommen und was sich in den Plan übernehmen lässt. */
import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Modal } from '../../components/ui';
import { ExerciseName } from '../../components/ExerciseName';
import { all } from '../../local/db';
import { daysInGym, planGym } from '../../local/gymPlan';
import { activePlan } from '../../local/plans';
import { canonMuscle } from '../../domain/planVolume';
import { fmtNumber } from '../../domain/units';
import type { MuscleSupply } from '../../domain/weeks';
import { MuscleOptions } from '../plan/MuscleOptions';
import { SupplyBar } from '../../components/SupplyBar';
import type { ProgressData } from './progressData';

export function MuscleSheet({ muscle, data, onClose, onOpen }: { muscle?: MuscleSupply; data: ProgressData; onClose: () => void; onOpen: (exerciseId: string) => void }) {
  // Inhalt beim Zuklappen stehen lassen
  const [m, setM] = useState(muscle);
  useEffect(() => {
    if (muscle) setM(muscle);
  }, [muscle]);
  const plan = useLiveQuery(async () => {
    const p = await activePlan();
    const days = (await all('planDays')).filter((d) => d.planId === p?.id).sort((a, b) => a.order - b.order);
    const gymId = await planGym();
    return {
      days,
      gymId,
      pdes: await daysInGym(
        days.map((d) => d.id),
        gymId,
      ),
    };
  }, []);
  return (
    <Modal open={!!muscle} onClose={onClose} title={m ? trName(m.muscle) : ''}>
      {m && (
        <div className="pb-2">
          <SupplyBar m={m} label={tr('Sets pro Woche')} />
          <p className="mt-2 text-[13px] text-slate-400">{m.enough ? tr('genug trainiert') : tn(m.min - m.sets, 'Es fehlt {0} Set pro Woche.', 'Es fehlen {0} Sets pro Woche.')}</p>
          {m.from.length > 0 && (
            <>
              <h3 className="label mt-5">{tr('Deine Übungen')}</h3>
              <ul className="divide-y divide-slate-800">
                {m.from.slice(0, 6).map((f) => {
                  const ex = data.exercises.get(f.exerciseId);
                  if (!ex) return null;
                  const direct = canonMuscle(ex.muscleGroup ?? '') === m.muscle;
                  return (
                    <li key={f.exerciseId}>
                      <button type="button" onClick={() => onOpen(ex.id)} className="flex w-full items-center gap-2 py-2.5 text-left">
                        <span className="min-w-0 flex-1">
                          <ExerciseName name={ex.name} className="text-[15px] font-semibold" />
                          {!direct && <span className="block text-[13px] text-slate-500">{tr('indirekt trainiert')}</span>}
                        </span>
                        <span className="text-[14px] tabular-nums text-slate-400">{fmtNumber(f.sets, 1)}</span>
                        <ChevronRight size={16} className="shrink-0 text-slate-600" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {!!plan?.days.length && <MuscleOptions key={m.muscle} muscle={m.muscle} gymId={plan.gymId} days={plan.days} pdes={plan.pdes} exercises={data.exercises} />}
        </div>
      )}
    </Modal>
  );
}
