import { tn, tr, trName } from '../../i18n';
/** Ein Plan auf einen Blick: Muskelabdeckung, Wochenziel und die Tage mit ihren Übungen als Bilder. Tag antippen → nur dieser Tag. */
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, Minus, MoreHorizontal, Pencil, Plus, Share2 } from 'lucide-react';
import { askConfirm } from '../../components/confirm';
import { useBrokenImage } from '../../components/imageLoading';
import { MuscleTile } from '../../components/MuscleIcon';
import { Button, Card, IconButton, Modal } from '../../components/ui';
import { encodePlan } from '../../domain/planShare';
import { technikFor } from '../../domain/technik';
import { all, getMeta, patch, remove, save, setMeta } from '../../local/db';
import { daysInGym, planGym } from '../../local/gymPlan';
import { exportPlan, planTitle, setActivePlan, suggestNextDay } from '../../local/plans';
import { publicAppUrl } from '../../platform';
import { useRestSec } from '../session/RestTimer';
import { PlanMuscles, volumeOfPlan } from './Coverage';
import { DayDialog, NameDialog } from './dialogs';
import { DeloadCard } from './DeloadCard';
import { dayFacts, pairSides } from './planRows';
import type { Exercise, Plan } from '../../model/types';

const MAX_THUMBS = 6;

export function PlanOverview({ plan, active }: { plan: Plan; active: boolean }) {
  const nav = useNavigate();
  const data = useLiveQuery(async () => {
    const [allDays, gymId, exercises, next, goal] = await Promise.all([all('planDays'), planGym(), all('exercises'), suggestNextDay(), getMeta<number>('weeklyGoal')]);
    const days = allDays.filter((d) => d.planId === plan.id).sort((a, b) => a.order - b.order);
    return {
      days,
      gymId,
      pdes: await daysInGym(
        days.map((d) => d.id),
        gymId,
      ),
      exercises: new Map(exercises.map((e) => [e.id, e])),
      next,
      goal: goal ?? 3,
    };
  }, [plan.id]);
  const restSec = useRestSec();
  const [menu, setMenu] = useState(false);
  const [adding, setAdding] = useState(false);
  if (!data) return null;
  const { days, gymId, pdes, exercises, next, goal } = data;
  const filled = days.some((d) => pdes.some((p) => p.planDayId === d.id));

  return (
    <div className="space-y-3">
      <Card>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-xl font-bold leading-tight">{planTitle(plan.name)}</h2>
            {days.length > 0 && (
              <p className="mt-0.5 text-sm text-slate-500">
                {days.length > 1 ? tr('{0} Tage im Wechsel', [days.length]) : tn(days.length, '{0} Trainingstag', '{0} Trainingstage')}
              </p>
            )}
          </div>
          <IconButton label={tr('Plan bearbeiten')} className="-mr-1 -mt-1 h-9 w-9 shrink-0" onClick={() => setMenu(true)}>
            <MoreHorizontal size={18} />
          </IconButton>
        </div>
        {filled && (
          <div className="mt-3">
            <PlanMuscles gymId={gymId} volume={volumeOfPlan(days, pdes, exercises, goal)} days={days} pdes={pdes} exercises={exercises} />
          </div>
        )}
        {active ? (
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-800 pt-3">
            <span className="text-sm text-slate-300">{tr('Wochenziel')}</span>
            <span className="flex items-center gap-1 text-sm">
              <IconButton label={tr('Wochenziel verringern')} className="h-9 w-9" onClick={() => setMeta('weeklyGoal', Math.max(1, goal - 1))}>
                <Minus size={15} />
              </IconButton>
              <span className="whitespace-nowrap px-1 text-center font-semibold tabular-nums max-[359px]:px-0">{tr('{0}× pro Woche', [goal])}</span>
              <IconButton label={tr('Wochenziel erhöhen')} className="h-9 w-9" onClick={() => setMeta('weeklyGoal', Math.min(7, goal + 1))}>
                <Plus size={15} />
              </IconButton>
            </span>
          </div>
        ) : (
          <Button className="mt-4 w-full" onClick={async () => (await setActivePlan(plan.id), nav('/plan'))}>
            {tr('Diesen Plan nutzen')}
          </Button>
        )}
      </Card>

      {days.map((d) => {
        const rows = pairSides(
          pdes.filter((p) => p.planDayId === d.id),
          exercises,
        );
        const shown = rows.length > MAX_THUMBS ? rows.slice(0, MAX_THUMBS - 1) : rows;
        return (
          <Link key={d.id} to={`/plan/${plan.id}?day=${d.id}`} className="block rounded-card bg-slate-900 p-4 transition-transform duration-150 active:scale-[0.98]">
            <span className="flex items-center gap-2">
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-lg font-bold leading-tight">
                  {d.name}
                  {active && d.id === next && <span className="chip bg-goal/15 px-2 py-0.5 text-xs text-goal-light">{tr('Nächstes Training')}</span>}
                </span>
                <span className="mt-0.5 block text-sm text-slate-500">{rows.length ? dayFacts(rows, exercises, restSec) : tr('Noch keine Übungen')}</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-slate-600" />
            </span>
            {rows.length > 0 && (
              <span className="mt-3 grid grid-cols-6 gap-1.5">
                {shown.map(({ p }) => (
                  <Thumb key={p.id} exercise={exercises.get(p.exerciseId)} />
                ))}
                {rows.length > shown.length && (
                  <span className="flex aspect-square items-center justify-center rounded-xl bg-slate-800 text-sm font-semibold text-slate-300">+{rows.length - shown.length}</span>
                )}
              </span>
            )}
          </Link>
        );
      })}
      <Button variant="secondary" className="w-full" onClick={() => setAdding(true)}>
        {tr('+ Tag')}
      </Button>
      {/* Deload nur noch für alle, die ihn schon eingeschaltet haben (zum Ausschalten) */}
      {!!plan.deloadEvery && <DeloadCard plan={plan} />}

      {menu && <PlanMenu plan={plan} gymId={gymId} onClose={() => setMenu(false)} />}
      {adding && (
        <DayDialog
          index={-1}
          count={days.length}
          onClose={() => setAdding(false)}
          onSave={async (name) => {
            const d = await save('planDays', { planId: plan.id, name, order: days.length });
            setAdding(false);
            nav(`/plan/${plan.id}?day=${d.id}&add=1`);
          }}
        />
      )}
    </div>
  );
}

/** Übung als kleines Bild (nur Anzeige – angetippt wird der ganze Tag) */
function Thumb({ exercise }: { exercise?: Exercise }) {
  const thumb = exercise && technikFor(exercise)?.thumb;
  const [broken, onError] = useBrokenImage(thumb);
  if (!exercise) return null;
  if (!thumb || broken) return <MuscleTile muscle={exercise.muscleGroup} exerciseId={exercise.id} dim="aspect-square w-full" iconSize={30} />;
  return (
    <span className="aspect-square overflow-hidden rounded-xl bg-slate-900 ring-1 ring-slate-700/60">
      <img src={thumb} alt={trName(exercise.name)} loading="lazy" onError={onError} className="h-full w-full scale-110 object-cover" />
    </span>
  );
}

/** „…“ am Plan: alles, was den ganzen Plan betrifft */
function PlanMenu({ plan, gymId, onClose }: { plan: Plan; gymId: string; onClose: () => void }) {
  const nav = useNavigate();
  const [renaming, setRenaming] = useState(false);
  const [msg, setMsg] = useState('');
  const share = async () => {
    const url = `${publicAppUrl()}#/plan-import?d=${encodePlan(await exportPlan(plan.id, gymId))}`;
    try {
      if (navigator.share) await navigator.share({ title: tr('Trainingsplan: {0}', [plan.name]), url });
      else {
        await navigator.clipboard.writeText(url);
        setMsg(tr('Link kopiert – schick ihn an wen du willst.'));
      }
    } catch {
      /* Teilen abgebrochen */
    }
  };
  if (renaming)
    return (
      <NameDialog
        title={tr('Plan umbenennen')}
        initial={plan.name}
        onClose={onClose}
        onSave={async (name) => {
          await patch('plans', plan.id, { name });
          onClose();
        }}
      />
    );
  return (
    <Modal open onClose={onClose} title={planTitle(plan.name)}>
      <div className="space-y-2">
        <Button variant="secondary" className="w-full" onClick={() => setRenaming(true)}>
          <Pencil size={16} /> {tr('Name ändern')}
        </Button>
        <Button variant="secondary" className="w-full" onClick={share}>
          <Share2 size={16} /> {tr('Plan teilen')}
        </Button>
        {msg && <p className="text-center text-sm text-slate-300">{msg}</p>}
        <Button
          variant="ghost"
          className="w-full text-red-400"
          onClick={async () => {
            if (!(await askConfirm(tr('Plan „{0}“ löschen? Bisherige Trainings bleiben erhalten.', [plan.name]), { ok: tr('Löschen') }))) return;
            await remove('plans', plan.id);
            onClose();
            nav('/plan');
          }}
        >
          {tr('Plan löschen')}
        </Button>
      </div>
    </Modal>
  );
}
