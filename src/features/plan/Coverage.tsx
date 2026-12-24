import { tr, trName } from '../../i18n';
/** Muskelfigur zum Plan: welche Muskeln pro Woche genug Sets bekommen – in der Einrichtung und im Plan-Tab gleich */
import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { MuscleMap } from '../../components/MuscleMap';
import { Modal } from '../../components/ui';
import { planVolume, shortMuscles, type MuscleVolume } from '../../domain/planVolume';
import { splitSide } from '../../domain/exerciseDefaults';
import { fmtNumber } from '../../domain/units';
import { matchCatalog } from '../../import/legacyBackup';
import { MuscleOptions } from './MuscleOptions';
import { SupplyBar } from '../../components/SupplyBar';
import type { Exercise, PlanDay, PlanDayExercise } from '../../model/types';

/** Sets pro Woche je Muskel für einen gespeicherten Plan */
export const volumeOfPlan = (days: PlanDay[], pdes: PlanDayExercise[], exercises: Map<string, Exercise>, perWeek: number) =>
  planVolume({
    perWeek,
    days: days.map((d) => ({
      items: pdes
        .filter((p) => p.planDayId === d.id)
        .map((p) => {
          const e = exercises.get(p.exerciseId);
          return {
            // eigene Übungen: Nebenmuskeln über die passende Katalog-Übung
            exerciseId: (e?.createdBy && matchCatalog(e.name)) || p.exerciseId,
            muscle: e?.muscleGroup,
            // links/rechts getrennt erfasst = eine Übung → zählt je Seite halb
            sets: e && splitSide(e.name).side ? p.sets / 2 : p.sets,
          };
        }),
    })),
  });

export function Coverage({ volume, more }: { volume: MuscleVolume[]; more?: boolean }) {
  const low = shortMuscles(volume);
  return (
    <div className="flex items-center gap-4 text-left">
      <div className="w-[34%] shrink-0 rounded-xl bg-black p-1">
        <MuscleMap roles={{ primary: volume.filter((v) => v.sets >= v.min).map((v) => v.muscle), secondary: [], low }} />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="font-bold leading-snug">
          {low.length === 0 ? tr('Alle großen Muskeln dabei') : low.length < 3 ? tr('Fast alle großen Muskeln dabei') : tr('{0} große Muskeln kommen zu kurz', [low.length])}
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          {low.length ? tr('Etwas wenig Sets: {0}', [low.map((m) => trName(m)).join(', ')]) : tr('Jeder bekommt pro Woche genug Sets für Progress.')}
        </p>
      </div>
      {more && <ChevronRight size={18} className="shrink-0 text-slate-600" />}
    </div>
  );
}

/** Figur antippen: Sets pro Woche je Muskel (wenig zuerst), Muskel antippen: passende Übung in einen Tag übernehmen */
export function PlanMuscles({
  volume,
  gymId,
  days,
  pdes,
  exercises,
}: {
  volume: MuscleVolume[];
  gymId: string;
  days: PlanDay[];
  pdes: PlanDayExercise[];
  exercises: Map<string, Exercise>;
}) {
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState<string>();
  const supply = volume.map((v) => ({ muscle: v.muscle, sets: Number(v.sets.toFixed(1)), min: v.min, enough: v.sets >= v.min, minor: v.minor, from: [] }));
  // große Muskeln, dann kleine; darin was fehlt zuerst
  const list = [...supply].sort((a, b) => Number(a.minor) - Number(b.minor) || Number(a.enough) - Number(b.enough));
  const m = supply.find((x) => x.muscle === sel);
  return (
    <>
      <button type="button" className="block w-full" onClick={() => setOpen(true)}>
        <Coverage volume={volume} more />
      </button>
      <Modal open={open} onClose={() => (setOpen(false), setSel(undefined))} title={m ? trName(m.muscle) : tr('Muskeln in deinem Plan')}>
        {m ? (
          <>
            <SupplyBar m={m} label={tr('Sets pro Woche')} />
            <MuscleOptions key={m.muscle} muscle={m.muscle} gymId={gymId} days={days} pdes={pdes} exercises={exercises} />
            <button type="button" className="mt-3 w-full py-2 text-sm font-semibold text-slate-400" onClick={() => setSel(undefined)}>
              {tr('Alle Muskeln')}
            </button>
          </>
        ) : (
          <>
            <p className="mb-2 text-sm text-slate-400">{tr('Sets pro Woche mit diesem Plan. Tippe auf einen Muskel für passende Übungen.')}</p>
            <ul>
              {list.map((x) => (
                <li key={x.muscle}>
                  <button
                    type="button"
                    onClick={() => setSel(x.muscle)}
                    className="flex w-full items-center gap-1.5 py-2 text-left"
                    aria-label={`${trName(x.muscle)} ${fmtNumber(x.sets, 1)}`}
                  >
                    <span className="min-w-0 flex-1">
                      <SupplyBar m={x} label={trName(x.muscle)} />
                    </span>
                    <ChevronRight size={16} className="shrink-0 text-slate-600" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Modal>
    </>
  );
}
