import { tn, tr } from '../../i18n';
/**
 * Tab „Plan“: aktiver Trainingsplan mit seinen Tagen auf einen Blick, Pläne wechseln/anlegen,
 * Wochenziel und die eigenen Gyms.
 */
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { Button, Card, PageHeader, SectionHeader } from '../../components/ui';
import { all, db, getMeta } from '../../local/db';
import { activePlan, planTitle } from '../../local/plans';
import { myGyms } from '../../local/queries';
import { usePlanGym } from '../../local/gymPlan';
import { PlanGymPicker } from './PlanGymPicker';
import { NewPlanModal } from './NewPlanModal';
import { PlanOverview } from './PlanOverview';
import { AddGymModal } from '../gyms/AddGymModal';
import { GuideTile, useGuideSeen } from '../technik/GuidePage';

export function PlanHubPage() {
  const data = useLiveQuery(async () => {
    const [plans, days, active, profile] = await Promise.all([all('plans'), all('planDays'), activePlan(), getMeta<{ experience: string }>('setupProfile')]);
    return {
      plans: plans.sort((a, b) => a.order - b.order),
      active,
      dayCount: new Map(plans.map((p) => [p.id, days.filter((d) => d.planId === p.id).length])),
      isNew: !active || profile?.experience === 'new',
    };
  }, []);
  const [picker, setPicker] = useState(false);
  const guideSeen = useGuideSeen();
  const where = usePlanGym();
  if (!data || !where || guideSeen === undefined) return null;
  const { plans, active } = data;
  const others = plans.filter((p) => p.id !== active?.id);
  // Einladung oben nur für Neue, sonst steht der Guide unten zum Nachlesen
  const guideFirst = !guideSeen && data.isNew;

  return (
    <>
      <PageHeader title={tr('Plan')} profile />
      <div className="space-y-6">
        {guideFirst && <GuideTile seen={false} />}
        {plans.length > 0 && where.gyms.length > 1 && <PlanGymPicker {...where} />}
        <section>
          {plans.length > 0 && <SectionHeader title={tr('Aktiver Plan')} action={tr('Neuer Plan')} onAction={() => setPicker(true)} />}
          {active ? (
            <PlanOverview plan={active} active />
          ) : (
            <Card className="text-center">
              <h2 className="text-lg font-bold">{tr('Noch kein Trainingsplan')}</h2>
              <p className="mx-auto mt-1 max-w-xs text-sm text-slate-400">{tr('Drei kurze Fragen – dann steht dein Plan, passend zu den Geräten in deinem Gym.')}</p>
              <Link to="/setup" className="mt-4 block w-full rounded-full bg-goal py-3 font-semibold text-black">
                {tr('Plan einrichten')}
              </Link>
              <button type="button" className="mt-2 w-full py-2 text-sm font-semibold text-slate-400" onClick={() => setPicker(true)}>
                {tr('Lieber selbst zusammenstellen')}
              </button>
            </Card>
          )}
        </section>

        {others.length > 0 && (
          <section>
            <SectionHeader title={tr('Weitere Pläne')} />
            <ul className="divide-y divide-slate-800 rounded-card bg-slate-900">
              {others.map((p) => (
                <li key={p.id}>
                  <Link to={`/plan/${p.id}`} className="flex items-center gap-2 px-4 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{planTitle(p.name)}</span>
                      <span className="block text-xs text-slate-500">{tn(data.dayCount.get(p.id) ?? 0, '{0} Tag', '{0} Tage')}</span>
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-slate-600" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <GymsSection />
        {!guideFirst && <GuideTile seen />}
      </div>
      <NewPlanModal open={picker} onClose={() => setPicker(false)} />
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
