import { tn, tr, trName } from '../../i18n';
/**
 * Tab „Plan“: aktiver Trainingsplan mit seinen Tagen auf einen Blick, Pläne wechseln/anlegen,
 * Wochenziel und die eigenen Gyms.
 */
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { Check, ChevronRight, Minus, Plus } from 'lucide-react';
import { Button, Card, PageHeader, SectionHeader } from '../../components/ui';
import { all, db, getMeta, setMeta } from '../../local/db';
import { activePlan, planTitle, setActivePlan, suggestNextDay } from '../../local/plans';
import { splitName } from '../../components/ExerciseName';
import { myGyms } from '../../local/queries';
import { splitSide } from '../../domain/exerciseDefaults';
import { TemplatePicker } from '../profile/TemplatePicker';
import { AddGymModal } from '../gyms/AddGymModal';
import { GuideTile, useGuideSeen } from '../technik/GuidePage';

export function PlanHubPage() {
  const data = useLiveQuery(async () => {
    const [plans, days, pdes, exercises, active, next, goal, recommended] = await Promise.all([
      all('plans'),
      all('planDays'),
      all('planDayExercises'),
      all('exercises'),
      activePlan(),
      suggestNextDay(),
      getMeta<number>('weeklyGoal'),
      getMeta<Record<string, string>>('recommendedPlans'),
    ]);
    const ex = new Map(exercises.map((e) => [e.id, e]));
    const daysOf = (planId: string) =>
      days
        .filter((d) => d.planId === planId)
        .sort((a, b) => a.order - b.order)
        .map((d) => {
          const items = pdes.filter((p) => p.planDayId === d.id).sort((a, b) => a.order - b.order);
          // links/rechts als eine Übung zählen; darunter die Übungen selbst statt Muskelgruppen
          const names = new Map<string, string>();
          for (const p of items) {
            const base = splitSide(ex.get(p.exerciseId)?.name ?? p.exerciseId).base;
            if (!names.has(base.toLowerCase())) names.set(base.toLowerCase(), splitName(trName(base)).title);
          }
          return { day: d, count: names.size, names: [...names.values()] };
        });
    return {
      plans: plans.sort((a, b) => a.order - b.order),
      active,
      activeDays: active ? daysOf(active.id) : [],
      dayCount: new Map(plans.map((p) => [p.id, days.filter((d) => d.planId === p.id).length])),
      next,
      goal: goal ?? 3,
      recommended: !!active && !!recommended?.[active.id],
    };
  }, []);
  const [picker, setPicker] = useState(false);
  const guideSeen = useGuideSeen();
  if (!data) return null;
  const { plans, active, activeDays, next, goal } = data;
  const others = plans.filter((p) => p.id !== active?.id);

  return (
    <>
      <PageHeader title={tr('Plan')} profile />
      <div className="space-y-4">
        {guideSeen === false && <GuideTile seen={false} />}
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
                  <h2 className="text-xl font-bold leading-tight">{planTitle(active.name)}</h2>
                  {data.recommended && <span className="chip mb-1 mt-1 bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-300">{tr('Empfehlung von HopTrack')}</span>}
                  <p className="text-sm text-slate-500">
                    {activeDays.length > 1 ? tr('{0} Tage im Wechsel', [activeDays.length]) : tn(activeDays.length, '{0} Trainingstag', '{0} Trainingstage')}
                    {tr(' · {0}× pro Woche', [goal])}
                    {active.deloadEvery ? tr(' · Deload alle {0} Wochen', [active.deloadEvery]) : ''}
                  </p>
                </div>
                <Link to={`/plan/${active.id}`} className="shrink-0 rounded-full bg-white px-4 py-2 text-sm font-semibold text-black">
                  {tr('Bearbeiten')}
                </Link>
              </div>

              <ul className="mt-3 divide-y divide-slate-800">
                {activeDays.map(({ day, count, names }) => (
                  <li key={day.id}>
                    <Link to={`/plan/${active.id}?day=${day.id}`} className="flex items-center gap-3 py-3">
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2 font-semibold">
                          {day.name}
                          {day.id === next && <span className="chip bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-300">{tr('als Nächstes')}</span>}
                        </span>
                        <span className="block truncate text-xs text-slate-500">{count ? names.join(', ') : tr('Noch keine Übungen')}</span>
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

        {others.length > 0 && (
          <section>
            <SectionHeader title={tr('Weitere Pläne')} />
            <ul className="divide-y divide-slate-800 rounded-card bg-slate-900">
              {others.map((p) => (
                <li key={p.id} className="flex items-center gap-2 px-4 py-2.5">
                  <Link to={`/plan/${p.id}`} className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{planTitle(p.name)}</span>
                    <span className="text-xs text-slate-500">{tn(data.dayCount.get(p.id) ?? 0, '{0} Tag', '{0} Tage')}</span>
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
        {guideSeen && <GuideTile seen />}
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
                <span className="shrink-0 text-sm text-slate-500">{tn(counts?.get(g.id) ?? 0, '{0} Gerät gemerkt', '{0} Geräte gemerkt')}</span>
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
