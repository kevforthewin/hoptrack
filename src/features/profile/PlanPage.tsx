import { tr, trName } from '../../i18n';
import { ExerciseBrowser } from '../../components/ExerciseBrowser';
import { splitOfDayName } from '../../domain/exerciseGroups';
import { CleanupHint } from '../exercises/ExerciseCleanupPage';
import { askConfirm } from '../../components/confirm';
import { useEffect, useState } from 'react';
import { compareExercises } from '../../domain/exerciseOrder';
import { splitSide } from '../../domain/exerciseDefaults';
import { ArrowDown, ArrowDownUp, ArrowLeftRight, ArrowUp, Check, ChevronDown, Link2, MoreHorizontal, Pencil, Plus, Share2, X } from 'lucide-react';
import { TechnikTile } from '../../components/Technik';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { myGyms } from '../../local/queries';
import { ExerciseName } from '../../components/ExerciseName';
import { Button, Card, IconButton, Modal, PageHeader } from '../../components/ui';
import { encodePlan } from '../../domain/planShare';
import { activePlan, exportPlan, setActivePlan } from '../../local/plans';
import { alive, all, db, patch, remove, save } from '../../local/db';
import { repsFor, slotById, SLOTS } from '../../domain/slots';
import { PlanVolumeCard } from './PlanVolumeCard';
import { DeloadCard } from './DeloadCard';
import { isCardioExercise, type PlanDay, type PlanDayExercise } from '../../model/types';
import { publicAppUrl } from '../../platform';

export function PlanPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const plan = useLiveQuery(() => db.plans.get(id), [id]);
  const days = useLiveQuery(async () => (await db.planDays.where('planId').equals(id).toArray()).filter(alive).sort((a, b) => a.order - b.order), [id]);
  const pdes = useLiveQuery(async () => (await all('planDayExercises')).sort((a, b) => a.order - b.order), []);
  const exercises = useLiveQuery(async () => new Map((await all('exercises')).map((e) => [e.id, e])), []);
  const [adding, setAdding] = useState<PlanDay | null>(null);
  const [shareMsg, setShareMsg] = useState('');
  const isActive = useLiveQuery(async () => (await activePlan())?.id === id, [id]);
  /** Dialoge: neuer Tag, Tag bearbeiten, Plan umbenennen */
  const [dayDialog, setDayDialog] = useState<{ day?: PlanDay } | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [params] = useSearchParams();
  const gyms = useLiveQuery(myGyms, []);
  const gymName = new Map(gyms?.map((g) => [g.id, g.name]));
  const [more, setMore] = useState(false);
  // aus dem Training kommend: zum Tag scrollen
  const focusDay = params.get('day');
  useEffect(() => {
    if (focusDay && days?.length) document.getElementById(`day-${focusDay}`)?.scrollIntoView({ block: 'start' });
  }, [focusDay, days?.length]);

  if (!alive(plan)) return null;

  const addDay = () => setDayDialog({});
  /** Tag nach Muskelgruppe und Bewegungsmuster ordnen (große Muskeln und Grundübungen zuerst) */
  const sortDay = async (list: PlanDayExercise[]) => {
    const ex = (p: PlanDayExercise) => exercises?.get(p.exerciseId) ?? { id: p.exerciseId, name: '' };
    const sorted = [...list].sort((a, b) => compareExercises(ex(a), ex(b)) || a.order - b.order);
    for (const [k, p] of sorted.entries()) if (p.order !== k) await patch('planDayExercises', p.id, { order: k });
  };
  const moveDay = async (d: PlanDay, dir: -1 | 1) => {
    const list = days ?? [];
    const i = list.findIndex((x) => x.id === d.id);
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    const reordered = [...list];
    [reordered[i], reordered[j]] = [reordered[j], reordered[i]];
    for (const [k, x] of reordered.entries()) if (x.order !== k) await patch('planDays', x.id, { order: k });
  };
  const share = async () => {
    const url = `${publicAppUrl()}#/plan-import?d=${encodePlan(await exportPlan(id))}`;
    try {
      if (navigator.share) await navigator.share({ title: tr('Trainingsplan: {0}', [plan.name]), url });
      else {
        await navigator.clipboard.writeText(url);
        setShareMsg(tr('Link kopiert – schick ihn an wen du willst.'));
      }
    } catch {
      /* Teilen abgebrochen */
    }
  };
  const deletePlan = async () => {
    if (!(await askConfirm(tr('Plan „{0}“ löschen? Bisherige Trainings bleiben erhalten.', [plan.name]), { ok: tr('Löschen') }))) return;
    await remove('plans', id);
    nav('/plan');
  };

  return (
    <>
      <PageHeader
        title={plan.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            {isActive ? (
              <span className="font-semibold text-emerald-400">{tr('Aktiver Plan')}</span>
            ) : (
              <button type="button" className="chip bg-white px-3 py-1 text-sm text-black" onClick={() => setActivePlan(id)}>
                <Check size={14} /> {tr('Als aktiven Plan nutzen')}
              </button>
            )}
            <button type="button" className="flex items-center gap-1 text-slate-400" onClick={() => setRenaming(true)}>
              <Pencil size={13} /> {tr('Name ändern')}
            </button>
          </span>
        }
        back={() => nav('/plan')}
        right={<Button onClick={addDay}>{tr('+ Tag')}</Button>}
      />
      <div className="space-y-4">
        {days?.map((d) => {
          const list = pdes?.filter((p) => p.planDayId === d.id) ?? [];
          // Links/Rechts derselben Übung als eine Zeile
          const partnerOf = new Map<string, { other: PlanDayExercise; second: boolean }>();
          for (const p of list) {
            if (partnerOf.has(p.id) || p.slotId) continue;
            const a = splitSide(exercises?.get(p.exerciseId)?.name ?? '');
            if (!a.side) continue;
            const q = list.find((x) => {
              const b = splitSide(exercises?.get(x.exerciseId)?.name ?? '');
              return x.id !== p.id && !partnerOf.has(x.id) && b.side && b.side !== a.side && b.base.toLowerCase() === a.base.toLowerCase();
            });
            if (q) {
              partnerOf.set(p.id, { other: q, second: false });
              partnerOf.set(q.id, { other: p, second: true });
            }
          }
          return (
            <Card key={d.id} id={`day-${d.id}`} className="scroll-mt-4">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-lg font-bold">{d.name}</h2>
                <span className="flex">
                  {list.length > 1 && (
                    <IconButton label={tr('{0} nach Muskel und Bewegung sortieren', [d.name])} className="h-9 w-9 bg-transparent" onClick={() => sortDay(list)}>
                      <ArrowDownUp size={17} />
                    </IconButton>
                  )}
                  <IconButton label={tr('Tag {0} bearbeiten', [d.name])} className="h-9 w-9 bg-transparent" onClick={() => setDayDialog({ day: d })}>
                    <MoreHorizontal size={18} />
                  </IconButton>
                </span>
              </div>
              <ul className="divide-y divide-slate-800">
                {list.map((p, i) => {
                  if (partnerOf.has(p.id) && partnerOf.get(p.id)!.second) return null;
                  const partner = partnerOf.get(p.id)?.other;
                  // Übungsname vorn; bei Bewegungsplätzen stehen die Alternativen fürs jeweilige Gym klein darunter
                  const nm = exercises?.get(p.exerciseId)?.name ?? slotById(p.slotId)?.label ?? '?';
                  return (
                    <PdeRow
                      key={p.id}
                      pde={p}
                      partner={partner}
                      name={partner ? `${splitSide(nm).base} (links + rechts)` : exercises?.get(p.exerciseId)?.unilateral && !p.slotId ? `${nm} (links + rechts)` : nm}
                      hint={
                        p.slotId
                          ? (() => {
                              const alt = (slotById(p.slotId)?.alternatives ?? [])
                                .filter((a) => a !== p.exerciseId)
                                .map((a) => exercises?.get(a)?.name)
                                .filter(Boolean);
                              return alt.length ? tr('oder {0} – je nach Gym', [alt.join(' / ')]) : undefined;
                            })()
                          : undefined
                      }
                      prev={list[i - 1]}
                      prevName={list[i - 1] ? (exercises?.get(list[i - 1].exerciseId)?.name ?? slotById(list[i - 1].slotId)?.label) : undefined}
                      inSuperset={!!p.supersetWithPrev || !!list[i + 1]?.supersetWithPrev}
                      muscle={exercises?.get(p.exerciseId)?.muscleGroup}
                      skippedIn={(p.skipGyms ?? []).filter((g) => gymName.has(g)).map((g) => ({ id: g, name: gymName.get(g)! }))}
                    />
                  );
                })}
              </ul>
              <Button variant="secondary" className="mt-2 w-full" onClick={() => setAdding(d)}>
                {tr('+ Übung')}
              </Button>
            </Card>
          );
        })}
      </div>
      <button
        type="button"
        className="mt-6 flex w-full items-center justify-center gap-1.5 py-2 text-sm font-semibold text-slate-400"
        onClick={() => setMore(!more)}
        aria-expanded={more}
      >
        {tr('Mehr: Wochenvolumen, Deload, Teilen')} <ChevronDown size={16} className={`transition-transform ${more ? 'rotate-180' : ''}`} />
      </button>
      {more && (
        <div className="space-y-4">
          {days && pdes && exercises && <PlanVolumeCard days={days} pdes={pdes} exercises={exercises} />}
          <DeloadCard plan={plan} />
          <Button variant="secondary" className="w-full" onClick={share}>
            <Share2 size={18} /> {tr('Plan teilen')}
          </Button>
          {shareMsg && <p className="text-sm text-emerald-400">{shareMsg}</p>}
        </div>
      )}
      <button type="button" className="mt-8 w-full py-2 text-sm text-red-400" onClick={deletePlan}>
        {tr('Plan löschen')}
      </button>
      {dayDialog && (
        <DayDialog
          day={dayDialog.day}
          index={dayDialog.day ? (days?.findIndex((x) => x.id === dayDialog.day!.id) ?? 0) : -1}
          count={days?.length ?? 0}
          onClose={() => setDayDialog(null)}
          onSave={async (name) => {
            if (dayDialog.day) await patch('planDays', dayDialog.day.id, { name });
            else {
              const d = await save('planDays', {
                planId: id,
                name,
                order: days?.length ?? 0,
              });
              setAdding(d);
            }
            setDayDialog(null);
          }}
          onMove={(dir) => dayDialog.day && moveDay(dayDialog.day, dir)}
          onDelete={async () => {
            if (!dayDialog.day || !(await askConfirm(tr('Tag „{0}“ löschen? Bisherige Trainings bleiben erhalten.', [dayDialog.day.name]), { ok: tr('Löschen') }))) return;
            await remove('planDays', dayDialog.day.id);
            setDayDialog(null);
          }}
        />
      )}
      {renaming && (
        <NameDialog
          title={tr('Plan umbenennen')}
          initial={plan.name}
          onClose={() => setRenaming(false)}
          onSave={async (name) => {
            await patch('plans', id, { name });
            setRenaming(false);
          }}
        />
      )}
      {adding && <AddPdeModal day={adding} count={pdes?.filter((p) => p.planDayId === adding.id).length ?? 0} onClose={() => setAdding(null)} />}
    </>
  );
}

function PdeRow({
  pde,
  partner,
  name,
  hint,
  prev,
  prevName,
  inSuperset,
  muscle,
  skippedIn,
}: {
  pde: PlanDayExercise;
  /** Gegenstück (links/rechts) – Änderungen gelten für beide */
  partner?: PlanDayExercise;
  name: string;
  hint?: string;
  prev?: PlanDayExercise;
  prevName?: string;
  /** Teil eines Supersatzes (mit der Übung darüber oder darunter) */
  inSuperset?: boolean;
  muscle?: string;
  /** Gyms, in denen die Übung nicht gezeigt wird („In X nicht mehr zeigen“ im Training) */
  skippedIn: { id: string; name: string }[];
}) {
  const [edit, setEdit] = useState(false);
  const [swapping, setSwapping] = useState(false);
  const [v, setV] = useState({
    sets: pde.sets,
    repMin: pde.repMin,
    repMax: pde.repMax,
  });
  const both = partner ? [pde, partner] : [pde];
  const showIn = (gymId: string) => both.forEach((x) => patch('planDayExercises', x.id, { skipGyms: (x.skipGyms ?? []).filter((g) => g !== gymId) }));
  return (
    <li className={`py-2 ${inSuperset ? 'border-l-2 border-amber-400 pl-2' : ''}`}>
      {pde.supersetWithPrev && (
        <p className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-amber-300">
          <Link2 size={12} /> {tr('Supersatz mit der Übung darüber')}
        </p>
      )}
      <div className="flex items-center gap-2">
        <TechnikTile exercise={{ id: pde.exerciseId, name, muscleGroup: muscle }} />
        <div className="min-w-0 flex-1">
          <button type="button" className="w-full text-left" onClick={() => setEdit((e) => !e)}>
            <ExerciseName name={name} />
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
              <span className="chip gap-1 bg-slate-800 px-2 py-0.5 tabular-nums text-slate-300">
                {pde.sets} × {pde.repMin}–{pde.repMax} <Pencil size={11} />
              </span>
              {hint && <span className="truncate">{hint}</span>}
            </span>
          </button>
          {skippedIn.map((g) => (
            <button
              key={g.id}
              type="button"
              className="mt-1 mr-1.5 inline-flex items-center gap-1 rounded-full bg-slate-800 px-2 py-0.5 text-[11px] text-slate-400"
              onClick={() => showIn(g.id)}
              aria-label={tr('In {0} wieder zeigen', [g.name])}
            >
              {tr('nicht in')} {g.name} <X size={11} />
            </button>
          ))}
        </div>
        {prev && (
          <button
            type="button"
            aria-label={tr('Nach oben')}
            className="px-2 text-slate-500"
            onClick={async () => {
              await patch('planDayExercises', pde.id, { order: prev.order });
              await patch('planDayExercises', prev.id, {
                order: pde.order === prev.order ? pde.order + 1 : pde.order,
              });
            }}
          >
            <ArrowUp size={16} />
          </button>
        )}
        <button type="button" aria-label={tr('Übung tauschen')} className="px-2 text-slate-500" onClick={() => setSwapping(true)}>
          <ArrowLeftRight size={16} />
        </button>
        <button type="button" aria-label={tr('Entfernen')} className="px-2 text-slate-500" onClick={() => both.forEach((x) => remove('planDayExercises', x.id))}>
          <X size={16} />
        </button>
      </div>
      {swapping && <SwapPdeModal pde={pde} partner={partner} name={name} onClose={() => setSwapping(false)} />}
      {edit && (
        <div className="mt-2 flex items-end gap-2">
          {(['sets', 'repMin', 'repMax'] as const).map((k) => (
            <label key={k} className="flex-1">
              <span className="label text-xs">{k === 'sets' ? tr('Sätze') : k === 'repMin' ? tr('Wdh. min') : tr('Wdh. max')}</span>
              <input className="input text-center" inputMode="numeric" value={v[k]} onChange={(e) => setV({ ...v, [k]: Number(e.target.value) || 0 })} />
            </label>
          ))}
          <Button
            onClick={async () => {
              for (const x of both) await patch('planDayExercises', x.id, v);
              setEdit(false);
            }}
          >
            OK
          </Button>
        </div>
      )}
      {edit && prev && (
        <button
          type="button"
          className={`mt-2 flex w-full items-center gap-2 rounded-2xl px-3 py-2.5 text-left text-sm ${pde.supersetWithPrev ? 'bg-amber-400/15 text-amber-200' : 'bg-slate-800'}`}
          onClick={() => both.forEach((x) => patch('planDayExercises', x.id, { supersetWithPrev: !pde.supersetWithPrev || undefined }))}
        >
          <Link2 size={16} />
          <span className="flex-1">{tr('Im Supersatz mit „{0}“ (abwechselnd)', [prevName ? trName(prevName) : ''])}</span>
          {pde.supersetWithPrev && <Check size={16} />}
        </button>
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
    async () => new Set((await db.planDayExercises.where('planDayId').equals(pde.planDayId).toArray()).filter((p) => alive(p) && !p.slotId).map((p) => p.exerciseId)),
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
          // feste Übung statt Bewegungsplatz: du hast bewusst gewählt
          await patch('planDayExercises', pde.id, { exerciseId: id, slotId: undefined });
          if (partner) {
            // links/rechts-Paar: Gegenseite der neuen Übung mitnehmen, sonst wird es eine einzelne Übung
            const chosen = splitSide(exercises?.find((e) => e.id === id)?.name ?? '');
            const other = chosen.side
              ? exercises?.find((e) => {
                  const o = splitSide(e.name);
                  return e.id !== id && o.side && o.side !== chosen.side && o.base.toLowerCase() === chosen.base.toLowerCase();
                })
              : undefined;
            if (other) await patch('planDayExercises', partner.id, { exerciseId: other.id, slotId: undefined });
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
  const [slotsOpen, setSlotsOpen] = useState(false);
  const exercises = useLiveQuery(() => all('exercises'), []);
  const inDay = useLiveQuery(async () => new Set((await db.planDayExercises.where('planDayId').equals(day.id).toArray()).filter(alive).map((p) => p.exerciseId)), [day.id]);
  const base = (exercises ?? []).filter((e) => !isCardioExercise(e));
  const compound = new Set(SLOTS.filter((sl) => sl.compound).flatMap((sl) => sl.alternatives));
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const addAll = async () => {
    for (const [i, id] of picked.entries()) {
      const e = exercises?.find((x) => x.id === id);
      const reps = e?.type === 'time_distance' ? { sets: 1, repMin: 8, repMax: 12 } : compound.has(id) ? { sets: 3, repMin: 6, repMax: 10 } : { sets: 3, repMin: 10, repMax: 15 };
      await save('planDayExercises', {
        planDayId: day.id,
        exerciseId: id,
        order: count + i,
        ...reps,
      });
    }
    onClose();
  };
  const addSlot = async (slotId: string) => {
    const sl = slotById(slotId)!;
    await save('planDayExercises', {
      planDayId: day.id,
      exerciseId: sl.alternatives[0],
      slotId,
      order: count + picked.length,
      ...repsFor(sl),
    });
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
      <button type="button" className="mb-2 w-full py-2 text-left text-xs font-semibold text-slate-500" onClick={() => setSlotsOpen(!slotsOpen)}>
        {tr('{0} Für Fortgeschrittene: Bewegung statt fester Übung (passt sich dem Gym an)', [slotsOpen ? '▾' : '▸'])}
      </button>
      {slotsOpen && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {SLOTS.map((sl) => (
            <button key={sl.id} type="button" onClick={() => addSlot(sl.id)} className="flex items-center gap-1 rounded-full bg-slate-800 px-3 py-1.5 text-sm text-slate-200">
              <Plus size={14} /> {sl.label}
            </button>
          ))}
        </div>
      )}
      <div className="sticky bottom-0 -mx-5 border-t border-slate-800 bg-slate-900 px-5 pb-1 pt-3">
        <Button className="w-full" disabled={!picked.length} onClick={addAll}>
          {picked.length ? tr('{0} {1} hinzufügen', [picked.length, picked.length === 1 ? tr('Übung') : tr('Übungen')]) : tr('Übungen antippen zum Auswählen')}
        </Button>
      </div>
    </Modal>
  );
}

const DAY_NAMES = ['Push', 'Pull', 'Legs', 'Upper', 'Lower', tr('Ganzkörper')];

/** Trainingstag anlegen oder bearbeiten (Name, Reihenfolge, löschen) */
function DayDialog({
  day,
  index,
  count,
  onClose,
  onSave,
  onMove,
  onDelete,
}: {
  day?: PlanDay;
  index: number;
  count: number;
  onClose: () => void;
  onSave: (name: string) => void;
  onMove: (dir: -1 | 1) => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(day?.name ?? '');
  return (
    <Modal open onClose={onClose} title={day ? tr('Trainingstag') : tr('Neuer Trainingstag')}>
      <label className="block">
        <span className="label">{tr('Name')}</span>
        <input className="input" value={name} autoFocus={!day} placeholder="z. B. Push" onChange={(e) => setName(e.target.value)} />
      </label>
      {!day && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {DAY_NAMES.map((n) => (
            <button key={n} type="button" className={`chip px-3 py-1 text-sm ${name === n ? 'bg-white text-black' : 'bg-slate-800 text-slate-300'}`} onClick={() => setName(n)}>
              {n}
            </button>
          ))}
        </div>
      )}
      <Button className="mt-4 w-full" disabled={!name.trim()} onClick={() => onSave(name.trim())}>
        {day ? tr('Speichern') : tr('Anlegen und Übungen wählen')}
      </Button>
      {day && (
        <div className="mt-3 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" disabled={index <= 0} onClick={() => onMove(-1)}>
              <ArrowUp size={16} /> {tr('Nach oben')}
            </Button>
            <Button variant="secondary" disabled={index >= count - 1} onClick={() => onMove(1)}>
              <ArrowDown size={16} /> {tr('Nach unten')}
            </Button>
          </div>
          <Button variant="ghost" className="w-full text-red-400" onClick={onDelete}>
            {tr('Tag löschen')}
          </Button>
        </div>
      )}
    </Modal>
  );
}

function NameDialog({ title, initial, onClose, onSave }: { title: string; initial: string; onClose: () => void; onSave: (name: string) => void }) {
  const [name, setName] = useState(initial);
  return (
    <Modal open onClose={onClose} title={title}>
      <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
      <Button className="mt-4 w-full" disabled={!name.trim()} onClick={() => onSave(name.trim())}>
        {tr('Speichern')}
      </Button>
    </Modal>
  );
}
