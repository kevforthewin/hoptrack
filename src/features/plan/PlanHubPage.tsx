import { tr, trName } from '../../i18n';
/**
 * Tab „Plan“: aktiver Trainingsplan mit seinen Tagen auf einen Blick, Pläne wechseln/anlegen,
 * Wochenziel und die eigenen Gyms.
 */
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { Check, ChevronRight, ClipboardList, Dumbbell, MapPin, Minus, Plus, Rotate3d } from 'lucide-react';
import { thumbUrl } from '../../domain/technik';
import { Button, Card, Modal, PageHeader, SectionHeader } from '../../components/ui';
import { all, db, getMeta, setMeta } from '../../local/db';
import { activePlan, setActivePlan, suggestNextDay } from '../../local/plans';
import { myGyms } from '../../local/queries';
import { slotById } from '../../domain/slots';
import { splitSide } from '../../domain/exerciseDefaults';
import { canonMuscle } from '../../domain/planVolume';
import { TemplatePicker } from '../profile/TemplatePicker';
import { AddGymModal } from '../gyms/AddGymModal';
import { AddMachineModal } from '../gyms/MachineForm';

export function PlanHubPage() {
  const data = useLiveQuery(async () => {
    const [plans, days, pdes, exercises, active, next, goal] = await Promise.all([
      all('plans'),
      all('planDays'),
      all('planDayExercises'),
      all('exercises'),
      activePlan(),
      suggestNextDay(),
      getMeta<number>('weeklyGoal'),
    ]);
    const ex = new Map(exercises.map((e) => [e.id, e]));
    const daysOf = (planId: string) =>
      days
        .filter((d) => d.planId === planId)
        .sort((a, b) => a.order - b.order)
        .map((d) => {
          const items = pdes.filter((p) => p.planDayId === d.id);
          // links/rechts als eine Übung zählen
          const names = new Set(items.map((p) => (p.slotId ? `slot:${p.slotId}` : splitSide(ex.get(p.exerciseId)?.name ?? p.exerciseId).base.toLowerCase())));
          const muscles = new Map<string, number>();
          for (const p of items) {
            const m = ex.get(p.exerciseId)?.muscleGroup;
            if (m && m !== 'Cardio') muscles.set(canonMuscle(m), (muscles.get(canonMuscle(m)) ?? 0) + p.sets);
          }
          const top = [...muscles]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)
            .map(([m]) => m);
          return { day: d, count: names.size, top, slots: items.some((p) => slotById(p.slotId)) };
        });
    return {
      plans: plans.sort((a, b) => a.order - b.order),
      active,
      activeDays: active ? daysOf(active.id) : [],
      dayCount: new Map(plans.map((p) => [p.id, days.filter((d) => d.planId === p.id).length])),
      next,
      goal: goal ?? 3,
    };
  }, []);
  const [picker, setPicker] = useState(false);
  if (!data) return null;
  const { plans, active, activeDays, next, goal } = data;
  const others = plans.filter((p) => p.id !== active?.id);

  return (
    <>
      <PageHeader title={tr('Plan')} />
      <div className="space-y-4">
        <QuickAdd hasPlan={plans.length > 0} onPlan={() => setPicker(true)} />
        <section>
          {plans.length > 0 && <SectionHeader title={tr('Aktiver Plan')} action={tr('Neuer Plan')} onAction={() => setPicker(true)} />}
          {!active ? (
            <Card className="text-center">
              <h2 className="text-lg font-bold">{tr('Noch kein Trainingsplan')}</h2>
              <p className="mx-auto mt-1 max-w-xs text-sm text-slate-400">{tr('Drei kurze Fragen – dann steht dein Plan, passend zu den Geräten in deinem Gym.')}</p>
              <Link to="/setup" className="mt-4 block w-full rounded-full bg-white py-3 font-semibold text-black">
                {tr('Plan einrichten')}
              </Link>
              <button type="button" className="mt-2 w-full py-2 text-sm font-semibold text-slate-400" onClick={() => setPicker(true)}>
                {tr('Lieber selbst zusammenstellen')}
              </button>
            </Card>
          ) : (
            <Card>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="truncate text-xl font-bold">{active.name}</h2>
                  <p className="text-sm text-slate-500">
                    {activeDays.length} {activeDays.length === 1 ? tr('Trainingstag') : tr('Trainingstage')}
                    {active.deloadEvery ? tr(' · Deload alle {0} Wochen', [active.deloadEvery]) : ''}
                  </p>
                </div>
                <Link to={`/plan/${active.id}`} className="shrink-0 rounded-full bg-white px-4 py-2 text-sm font-semibold text-black">
                  {tr('Bearbeiten')}
                </Link>
              </div>

              <ul className="mt-3 divide-y divide-slate-800">
                {activeDays.map(({ day, count, top }) => (
                  <li key={day.id}>
                    <Link to={`/plan/${active.id}?day=${day.id}`} className="flex items-center gap-3 py-3">
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2 font-semibold">
                          {day.name}
                          {day.id === next && <span className="chip bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-300">{tr('als Nächstes')}</span>}
                        </span>
                        <span className="block truncate text-xs text-slate-500">
                          {count} {count === 1 ? tr('Übung') : tr('Übungen')}
                          {top.length > 0 && ` · ${top.map((m) => trName(m)).join(', ')}`}
                        </span>
                      </span>
                      <ChevronRight size={18} className="shrink-0 text-slate-600" />
                    </Link>
                  </li>
                ))}
                {activeDays.length === 0 && (
                  <li className="py-3 text-sm text-slate-500">
                    {tr('Noch keine Trainingstage –')}{' '}
                    <Link to={`/plan/${active.id}`} className="font-semibold text-white underline underline-offset-2">
                      {tr('jetzt anlegen')}
                    </Link>
                  </li>
                )}
              </ul>

              <div className="mt-2 flex items-center justify-between border-t border-slate-800 pt-3 text-sm">
                <span className="text-slate-300">{tr('Wochenziel')}</span>
                <span className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={tr('Wochenziel verringern')}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-800"
                    onClick={() => setMeta('weeklyGoal', Math.max(1, goal - 1))}
                  >
                    <Minus size={15} />
                  </button>
                  <span className="whitespace-nowrap px-1 text-center font-semibold tabular-nums">{tr('{0}× pro Woche', [goal])}</span>
                  <button
                    type="button"
                    aria-label={tr('Wochenziel erhöhen')}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-800"
                    onClick={() => setMeta('weeklyGoal', Math.min(7, goal + 1))}
                  >
                    <Plus size={15} />
                  </button>
                </span>
              </div>
            </Card>
          )}
        </section>

        <Link to="/technik" className="flex items-center gap-3 rounded-card bg-slate-900 px-4 py-2.5">
          <span className="flex -space-x-2">
            {['bench', 'pulldown', 'squat'].map((k) => (
              <img key={k} src={thumbUrl(k)} alt="" className="h-9 w-9 rounded-lg object-cover ring-2 ring-slate-900" />
            ))}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5 text-sm font-semibold">
              <Rotate3d size={14} className="text-orange-300" /> {tr('Technik in 3D')}
            </span>
            <span className="block truncate text-xs text-slate-500">{tr('Jede Übung als drehbare Figur')}</span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-slate-600" />
        </Link>

        {others.length > 0 && (
          <section>
            <SectionHeader title={tr('Weitere Pläne')} />
            <ul className="divide-y divide-slate-800 rounded-card bg-slate-900">
              {others.map((p) => (
                <li key={p.id} className="flex items-center gap-2 px-4 py-2.5">
                  <Link to={`/plan/${p.id}`} className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{p.name}</span>
                    <span className="text-xs text-slate-500">{tr('{0} Tage', [data.dayCount.get(p.id) ?? 0])}</span>
                  </Link>
                  <button type="button" className="chip bg-slate-800 px-3 py-1.5 text-sm text-slate-200" onClick={() => setActivePlan(p.id)}>
                    <Check size={14} /> {tr('Aktivieren')}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <GymsSection />
      </div>
      <TemplatePicker open={picker} onClose={() => setPicker(false)} />
    </>
  );
}

function GymsSection() {
  const gyms = useLiveQuery(myGyms, []);
  const counts = useLiveQuery(async () => {
    const m = new Map<string, number>();
    for (const g of await db.gymMachines.toArray()) if (!g.deletedAt) m.set(g.gymId, (m.get(g.gymId) ?? 0) + 1);
    return m;
  }, []);
  const [adding, setAdding] = useState(false);
  return (
    <section>
      <SectionHeader title={tr('Deine Gyms')} action={tr('Gym')} onAction={() => setAdding(true)} />
      {gyms && gyms.length === 0 ? (
        <Card>
          <p className="text-sm text-slate-400">{tr('Füge die Studios hinzu, in denen du trainierst – inklusive Geräteliste anderer Nutzer.')}</p>
          <Button className="mt-3 w-full" onClick={() => setAdding(true)}>
            {tr('Gym hinzufügen')}
          </Button>
        </Card>
      ) : (
        <ul className="divide-y divide-slate-800 rounded-card bg-slate-900">
          {gyms?.map((g) => (
            <li key={g.id}>
              <Link to={`/gyms/${g.id}`} className="flex items-center gap-2 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{g.name}</span>
                  {[g.chain, g.district ?? g.city].some(Boolean) && (
                    <span className="block truncate text-xs text-slate-500">{[g.chain, g.district ?? g.city].filter(Boolean).join(' · ')}</span>
                  )}
                </span>
                <span className="shrink-0 text-sm text-slate-500">{tr('{0} Geräte', [counts?.get(g.id) ?? 0])}</span>
                <ChevronRight size={18} className="shrink-0 text-slate-600" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <AddGymModal open={adding} onClose={() => setAdding(false)} />
    </section>
  );
}

/** Oben im Plan-Tab: Gerät, Plan oder Gym mit einem Tipp anlegen, ohne erst das Gym zu öffnen. */
function QuickAdd({ hasPlan, onPlan }: { hasPlan: boolean; onPlan: () => void }) {
  // Gyms nach letztem Besuch, damit das aktuelle Studio oben steht
  const gyms = useLiveQuery(async () => {
    const [list, sessions] = await Promise.all([myGyms(), all('sessions')]);
    const last = new Map<string, number>();
    for (const s of sessions) if (s.gymId) last.set(s.gymId, Math.max(last.get(s.gymId) ?? 0, s.startedAt));
    return list.sort((a, b) => (last.get(b.id) ?? 0) - (last.get(a.id) ?? 0));
  }, []);
  const [choosing, setChoosing] = useState(false);
  const [machineGym, setMachineGym] = useState<string | null>(null);
  const [addingGym, setAddingGym] = useState(false);
  const machine = () => {
    if (!gyms?.length) return setAddingGym(true);
    if (gyms.length === 1) return setMachineGym(gyms[0].id);
    setChoosing(true);
  };
  // ganz am Anfang stehen dieselben Knöpfe schon groß darunter
  if (!gyms || (!hasPlan && gyms.length === 0)) return null;
  const tile = 'flex flex-col items-center gap-1 rounded-card bg-slate-900 py-3 text-sm font-semibold';
  return (
    <section>
      <div className="grid grid-cols-3 gap-2">
        <button type="button" className={tile} onClick={machine}>
          <Dumbbell size={20} className="text-slate-300" aria-hidden /> {tr('+ Gerät')}
        </button>
        <button type="button" className={tile} onClick={onPlan}>
          <ClipboardList size={20} className="text-slate-300" aria-hidden /> {tr('+ Plan')}
        </button>
        <button type="button" className={tile} onClick={() => setAddingGym(true)}>
          <MapPin size={20} className="text-slate-300" aria-hidden /> {tr('+ Gym')}
        </button>
      </div>
      <Modal open={choosing} onClose={() => setChoosing(false)} title={tr('In welchem Gym?')}>
        <ul className="divide-y divide-slate-800 rounded-2xl bg-slate-800/50">
          {gyms?.map((g) => (
            <li key={g.id}>
              <button type="button" className="flex w-full items-center gap-2 px-4 py-3 text-left" onClick={() => (setChoosing(false), setMachineGym(g.id))}>
                <span className="min-w-0 flex-1 truncate font-medium">{g.name}</span>
                <ChevronRight size={18} className="shrink-0 text-slate-600" />
              </button>
            </li>
          ))}
        </ul>
      </Modal>
      {machineGym && <AddMachineModal gymId={machineGym} open onClose={() => setMachineGym(null)} />}
      <AddGymModal open={addingGym} onClose={() => setAddingGym(false)} />
    </section>
  );
}
