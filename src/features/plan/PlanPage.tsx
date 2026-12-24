import { tr, trName } from '../../i18n';
import { ExerciseBrowser } from '../../components/ExerciseBrowser';
import { splitOfDayName } from '../../domain/exerciseGroups';
import { CleanupHint } from '../exercises/ExerciseCleanupPage';
import { askConfirm } from '../../components/confirm';
import { useEffect, useRef, useState } from 'react';
import { compareExercises } from '../../domain/exerciseOrder';
import { splitSide } from '../../domain/exerciseDefaults';
import { ArrowDown, ArrowLeftRight, ArrowUp, Check, ChevronRight, Link2, MoreHorizontal } from 'lucide-react';
import { TechnikTile } from '../../components/Technik';
import { useLiveQuery } from 'dexie-react-hooks';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { myGyms } from '../../local/queries';
import { ExerciseName } from '../../components/ExerciseName';
import { Button, Card, IconButton, Modal, PageHeader } from '../../components/ui';
import { activePlan, planTitle } from '../../local/plans';
import { alive, all, db, patch, remove, save } from '../../local/db';
import { defaultReps } from '../../domain/slots';
import { useRestSec } from '../session/RestTimer';
import { DayDialog } from './dialogs';
import { dayFacts, pairSides } from './planRows';
import { PlanOverview } from './PlanOverview';
import { isCardioExercise, type Plan, type PlanDay, type PlanDayExercise } from '../../model/types';

/**
 * /plan/:id = ein Plan als Ganzes (nicht aktive Pläne; der aktive steht im Plan-Tab).
 * Mit ?day= genau ein Trainingstag, oben als Tabs direkt zu den anderen Tagen.
 */
export function PlanPage() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const data = useLiveQuery(async () => {
    const [plan, days, active] = await Promise.all([db.plans.get(id), db.planDays.where('planId').equals(id).toArray(), activePlan()]);
    return { plan, days: days.filter(alive).sort((a, b) => a.order - b.order), active: active?.id === id };
  }, [id]);
  if (!data) return null;
  const { plan, days, active } = data;
  const day = days.find((d) => d.id === params.get('day'));
  if (!alive(plan)) return <Navigate to="/plan" replace />;
  if (day) return <DayPage plan={plan} days={days} day={day} back={() => nav(active ? '/plan' : `/plan/${id}`)} />;
  if (active) return <Navigate to="/plan" replace />;
  return (
    <>
      <PageHeader title={tr('Plan')} back={() => nav('/plan')} />
      <PlanOverview plan={plan} active={false} />
    </>
  );
}

/** Ein Trainingstag: Übungen ansehen, ändern, ordnen */
function DayPage({ plan, days, day, back }: { plan: Plan; days: PlanDay[]; day: PlanDay; back: () => void }) {
  // alle Tage auf einmal laden: beim Wechsel des Tabs steht der Inhalt sofort da
  const pdesAll = useLiveQuery(async () => (await all('planDayExercises')).sort((a, b) => a.order - b.order), []);
  const exercises = useLiveQuery(async () => new Map((await all('exercises')).map((e) => [e.id, e])), []);
  const gyms = useLiveQuery(myGyms, []);
  const gymName = new Map(gyms?.map((g) => [g.id, g.name]));
  const restSec = useRestSec();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState(false);
  if (!pdesAll || !exercises) return null;
  const pdes = pdesAll.filter((p) => p.planDayId === day.id);
  const rows = pairSides(pdes, exercises);
  // neuer Tag: gleich Übungen wählen (?add=1)
  const adding = params.has('add');
  const show = (dayId: string, add?: boolean) => setParams({ day: dayId, ...(add ? { add: '1' } : {}) }, { replace: true });

  /** Tag nach Muskelgruppe und Bewegungsmuster ordnen (große Muskeln und Grundübungen zuerst) */
  const sortDay = async () => {
    const ex = (p: PlanDayExercise) => exercises.get(p.exerciseId) ?? { id: p.exerciseId, name: '' };
    const sorted = [...pdes].sort((a, b) => compareExercises(ex(a), ex(b)) || a.order - b.order);
    for (const [k, p] of sorted.entries()) if (p.order !== k) await patch('planDayExercises', p.id, { order: k });
  };
  const index = days.indexOf(day);
  const moveDay = async (dir: -1 | 1) => {
    const j = index + dir;
    if (j < 0 || j >= days.length) return;
    const list = [...days];
    [list[index], list[j]] = [list[j], list[index]];
    for (const [k, x] of list.entries()) if (x.order !== k) await patch('planDays', x.id, { order: k });
  };
  /** Zeile (mit links/rechts-Partner) um eins verschieben und den Tag neu durchnummerieren */
  const moveRow = async (r: number, dir: -1 | 1) => {
    const j = r + dir;
    if (j < 0 || j >= rows.length) return;
    const next = [...rows];
    [next[r], next[j]] = [next[j], next[r]];
    const flat = next.flatMap((x) => (x.partner ? [x.p, x.partner] : [x.p]));
    for (const [k, p] of flat.entries()) if (p.order !== k) await patch('planDayExercises', p.id, { order: k });
  };

  return (
    <>
      <PageHeader title={planTitle(plan.name)} back={back} />
      {days.length > 1 && <DayTabs days={days} value={day.id} onChange={show} />}
      <Card className="mt-4">
        <div className="mb-1 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-lg font-bold leading-tight">{day.name}</h2>
            <p className="mt-0.5 text-sm text-slate-500">{rows.length ? dayFacts(rows, exercises, restSec) : tr('Noch keine Übungen')}</p>
          </div>
          <IconButton label={tr('Tag {0} bearbeiten', [day.name])} className="-mr-1 h-9 w-9 shrink-0" onClick={() => setEditing(true)}>
            <MoreHorizontal size={18} />
          </IconButton>
        </div>
        <ul className="divide-y divide-slate-800">
          {rows.map(({ p, partner }, r) => {
            const nm = exercises.get(p.exerciseId)?.name ?? '?';
            const prev = rows[r - 1]?.p;
            return (
              <PdeRow
                key={p.id}
                pde={p}
                partner={partner}
                name={partner ? `${splitSide(nm).base} (links + rechts)` : exercises.get(p.exerciseId)?.unilateral ? `${nm} (links + rechts)` : nm}
                instead={Object.entries(p.insteadIn ?? {})
                  .filter(([g]) => gymName.has(g))
                  .map(([g, e]) => ({ id: g, gym: gymName.get(g)!, name: trName(exercises.get(e)?.name ?? '?') }))}
                prevName={prev ? (exercises.get(prev.exerciseId)?.name ?? '') : undefined}
                canUp={r > 0}
                canDown={r < rows.length - 1}
                onMove={(dir) => moveRow(r, dir)}
                inSuperset={!!p.supersetWithPrev || !!rows[r + 1]?.p.supersetWithPrev}
                muscle={exercises.get(p.exerciseId)?.muscleGroup}
                skippedIn={(p.skipGyms ?? []).filter((g) => gymName.has(g)).map((g) => ({ id: g, name: gymName.get(g)! }))}
              />
            );
          })}
        </ul>
        <Button variant="secondary" className="mt-2 w-full" onClick={() => show(day.id, true)}>
          {tr('+ Übung')}
        </Button>
      </Card>
      {editing && (
        <DayDialog
          day={day}
          index={index}
          count={days.length}
          onClose={() => setEditing(false)}
          onSave={async (name) => {
            await patch('planDays', day.id, { name });
            setEditing(false);
          }}
          onMove={moveDay}
          onSort={async () => {
            await sortDay();
            setEditing(false);
          }}
          onDelete={async () => {
            if (!(await askConfirm(tr('Tag „{0}“ löschen? Bisherige Trainings bleiben erhalten.', [day.name]), { ok: tr('Löschen') }))) return;
            back();
            await remove('planDays', day.id);
          }}
        />
      )}
      {adding && <AddPdeModal day={day} count={pdes.length} onClose={() => show(day.id)} />}
    </>
  );
}

/** Tage des Plans als Tabs (Push | Pull | Legs) – bei vielen oder langen Namen seitlich wischbar */
function DayTabs({ days, value, onChange }: { days: PlanDay[]; value: string; onChange: (id: string) => void }) {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // gewählten Tab in die Mitte rücken, ohne die Seite zu bewegen
    const el = bar.current;
    const on = el?.querySelector<HTMLElement>('[aria-selected=true]');
    if (el && on) el.scrollTo({ left: on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' });
  }, [value]);
  return (
    <div
      ref={bar}
      role="tablist"
      aria-label={tr('Trainingstage')}
      className="relative flex overflow-x-auto overscroll-x-contain rounded-full bg-slate-900 p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {days.map((d) => (
        <button
          key={d.id}
          type="button"
          role="tab"
          aria-selected={d.id === value}
          onClick={() => onChange(d.id)}
          className={`flex-1 whitespace-nowrap rounded-full px-3.5 py-2.5 text-sm font-semibold transition-colors duration-200 ${d.id === value ? 'bg-slate-700 text-white' : 'text-slate-400'}`}
        >
          {d.name}
        </button>
      ))}
    </div>
  );
}

function PdeRow({
  pde,
  partner,
  name,
  instead,
  prevName,
  canUp,
  canDown,
  onMove,
  inSuperset,
  muscle,
  skippedIn,
}: {
  pde: PlanDayExercise;
  /** Gegenstück (links/rechts) – Änderungen gelten für beide */
  partner?: PlanDayExercise;
  name: string;
  /** Ersatz pro Gym („in Gym B: Bankdrücken“) */
  instead: { id: string; gym: string; name: string }[];
  /** Übung darüber (für Supersatz) */
  prevName?: string;
  canUp: boolean;
  canDown: boolean;
  onMove: (dir: -1 | 1) => void;
  /** Teil eines Supersatzes (mit der Übung darüber oder darunter) */
  inSuperset?: boolean;
  muscle?: string;
  /** Gyms, in denen die Übung nicht gezeigt wird („In X nicht mehr zeigen“ im Training) */
  skippedIn: { id: string; name: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [swapping, setSwapping] = useState(false);
  const both = partner ? [pde, partner] : [pde];
  const set = (v: Partial<PlanDayExercise>) => both.forEach((x) => patch('planDayExercises', x.id, v));
  const showIn = (gymId: string) => both.forEach((x) => patch('planDayExercises', x.id, { skipGyms: (x.skipGyms ?? []).filter((g) => g !== gymId) }));
  const step = (label: string, value: string, dec: () => void, inc: () => void) => (
    <div className="flex items-center justify-between py-1.5">
      <span className="text-slate-300">{label}</span>
      <span className="flex items-center gap-2">
        <IconButton label={tr('{0} weniger', [label])} className="h-10 w-10" onClick={dec}>
          –
        </IconButton>
        <span className="w-16 text-center text-lg font-bold tabular-nums">{value}</span>
        <IconButton label={tr('{0} mehr', [label])} className="h-10 w-10" onClick={inc}>
          +
        </IconButton>
      </span>
    </div>
  );
  return (
    <li className={`py-2 ${inSuperset ? 'border-l-2 border-slate-500 pl-2' : ''}`}>
      {pde.supersetWithPrev && (
        <p className="mb-1 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-slate-300">
          <Link2 size={12} /> {tr('Superset mit der Übung darüber')}
        </p>
      )}
      <div className="flex items-center gap-2">
        <TechnikTile exercise={{ id: pde.exerciseId, name, muscleGroup: muscle }} />
        <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => setOpen(true)} aria-label={tr('{0} bearbeiten', [trName(name)])}>
          <span className="min-w-0 flex-1">
            <ExerciseName name={name} />
            <span className="mt-0.5 block truncate text-xs text-slate-500">
              <span className="tabular-nums text-slate-300">
                {pde.sets} × {pde.repMin}–{pde.repMax}
              </span>
              {instead.map((x) => ` · ${tr('in {0}: {1}', [x.gym, x.name])}`).join('')}
              {skippedIn.length > 0 && ` · ${tr('nicht in')} ${skippedIn.map((g) => g.name).join(', ')}`}
            </span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-slate-500" />
        </button>
      </div>
      {open && (
        <Modal open onClose={() => setOpen(false)} title={trName(name)}>
          <div className="rounded-2xl bg-slate-800/60 px-3 py-1">
            {step(
              tr('Sets'),
              String(pde.sets),
              () => set({ sets: Math.max(1, pde.sets - 1) }),
              () => set({ sets: Math.min(10, pde.sets + 1) }),
            )}
            {step(
              tr('Reps'),
              `${pde.repMin}–${pde.repMax}`,
              () => set({ repMin: Math.max(1, pde.repMin - 1), repMax: Math.max(2, pde.repMax - 1) }),
              () => set({ repMin: pde.repMin + 1, repMax: pde.repMax + 1 }),
            )}
          </div>
          <div className="mt-3 space-y-2">
            <Button variant="secondary" className="w-full" onClick={() => setSwapping(true)}>
              <ArrowLeftRight size={16} /> {tr('Andere Übung wählen')}
            </Button>
            {(canUp || canDown) && (
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" disabled={!canUp} onClick={() => onMove(-1)}>
                  <ArrowUp size={16} /> {tr('Nach oben')}
                </Button>
                <Button variant="secondary" disabled={!canDown} onClick={() => onMove(1)}>
                  <ArrowDown size={16} /> {tr('Nach unten')}
                </Button>
              </div>
            )}
            {prevName !== undefined && (
              <button
                type="button"
                className={`flex w-full items-center gap-2 rounded-2xl px-3 py-2.5 text-left text-sm ${pde.supersetWithPrev ? 'bg-slate-700 text-white' : 'bg-slate-800'}`}
                onClick={() => set({ supersetWithPrev: !pde.supersetWithPrev || undefined })}
              >
                <Link2 size={16} />
                <span className="flex-1">{tr('Im Superset mit „{0}“ (abwechselnd)', [trName(prevName)])}</span>
                {pde.supersetWithPrev && <Check size={16} />}
              </button>
            )}
            {instead.map((x) => (
              <Button
                key={x.id}
                variant="secondary"
                className="w-full"
                onClick={() =>
                  both.forEach((y) => {
                    const rest = { ...(y.insteadIn ?? {}) };
                    delete rest[x.id];
                    patch('planDayExercises', y.id, { insteadIn: Object.keys(rest).length ? rest : undefined });
                  })
                }
              >
                {tr('In {0} wieder {1}', [x.gym, trName(name)])}
              </Button>
            ))}
            {skippedIn.map((g) => (
              <Button key={g.id} variant="secondary" className="w-full" onClick={() => showIn(g.id)}>
                {tr('In {0} wieder zeigen', [g.name])}
              </Button>
            ))}
            <Button
              variant="ghost"
              className="w-full text-red-400"
              onClick={() => {
                both.forEach((x) => remove('planDayExercises', x.id));
                setOpen(false);
              }}
            >
              {tr('Aus dem Tag entfernen')}
            </Button>
          </div>
        </Modal>
      )}
      {swapping && (
        <SwapPdeModal
          pde={pde}
          partner={partner}
          name={name}
          onClose={() => {
            setSwapping(false);
            setOpen(false);
          }}
        />
      )}
    </li>
  );
}

/**
 * Übungen zu einem Tag hinzufügen – wie eine Einkaufsliste: antippen hakt ab, unten „N hinzufügen“.
 * Filter nach Muskel, Bilder aus der 3D-Technik, Sätze/Wiederholungen setzt die App passend (Grund- oder Isolationsübung).
 * „Bewegungen“ (passen sich dem Gym an) gibt es weiter, aber eingeklappt für Fortgeschrittene.
 */
/** Übung im Plan gegen eine andere tauschen – Sätze, Wdh. und Platz in der Reihenfolge bleiben */
function SwapPdeModal({ pde, partner, name, onClose }: { pde: PlanDayExercise; partner?: PlanDayExercise; name: string; onClose: () => void }) {
  const exercises = useLiveQuery(() => all('exercises'), []);
  const current = exercises?.find((e) => e.id === pde.exerciseId);
  // Übungen, die an diesem Tag schon fest drin sind, nicht nochmal anbieten (sonst steht sie doppelt im Training)
  const inDay = useLiveQuery(
    async () => new Set((await db.planDayExercises.where('planDayId').equals(pde.planDayId).toArray()).filter(alive).map((p) => p.exerciseId)),
    [pde.planDayId],
  );
  return (
    <Modal open onClose={onClose} title={tr('{0} tauschen', [trName(name)])}>
      <ExerciseBrowser
        exercises={(exercises ?? []).filter((e) => !isCardioExercise(e) && e.id !== pde.exerciseId && e.id !== partner?.exerciseId && !inDay?.has(e.id))}
        prefer={current?.split}
        multi={false}
        isOn={() => false}
        onToggle={async (id) => {
          await patch('planDayExercises', pde.id, { exerciseId: id });
          if (partner) {
            // links/rechts-Paar: Gegenseite der neuen Übung mitnehmen, sonst wird es eine einzelne Übung
            const chosen = splitSide(exercises?.find((e) => e.id === id)?.name ?? '');
            const other = chosen.side
              ? exercises?.find((e) => {
                  const o = splitSide(e.name);
                  return e.id !== id && o.side && o.side !== chosen.side && o.base.toLowerCase() === chosen.base.toLowerCase();
                })
              : undefined;
            if (other) await patch('planDayExercises', partner.id, { exerciseId: other.id });
            else await remove('planDayExercises', partner.id);
          }
          onClose();
        }}
        create
      />
    </Modal>
  );
}

function AddPdeModal({ day, count, onClose }: { day: PlanDay; count: number; onClose: () => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  const exercises = useLiveQuery(() => all('exercises'), []);
  const inDay = useLiveQuery(async () => new Set((await db.planDayExercises.where('planDayId').equals(day.id).toArray()).filter(alive).map((p) => p.exerciseId)), [day.id]);
  const base = (exercises ?? []).filter((e) => !isCardioExercise(e));
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const addAll = async () => {
    for (const [i, id] of picked.entries()) {
      const e = exercises?.find((x) => x.id === id);
      const reps = defaultReps(id, e?.type);
      await save('planDayExercises', {
        planDayId: day.id,
        exerciseId: id,
        order: count + i,
        ...reps,
      });
    }
    onClose();
  };
  return (
    <Modal open onClose={onClose} title={tr('Übungen für {0}', [day.name])}>
      <CleanupHint />
      <ExerciseBrowser
        exercises={base}
        prefer={splitOfDayName(day.name)}
        isOn={(id) => picked.includes(id)}
        onToggle={toggle}
        note={(id) => (inDay?.has(id) ? tr('schon im Tag') : undefined)}
        create
      />
      <div className="sticky bottom-0 -mx-5 border-t border-slate-800 bg-slate-900 px-5 pb-1 pt-3">
        <Button className="w-full" disabled={!picked.length} onClick={addAll}>
          {picked.length ? tr('{0} {1} hinzufügen', [picked.length, picked.length === 1 ? tr('Übung') : tr('Übungen')]) : tr('Übungen antippen zum Auswählen')}
        </Button>
      </div>
    </Modal>
  );
}
