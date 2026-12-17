import { tr, trName } from '../../i18n';
import { freeLabel } from '../../domain/labels';
import { LOCALE } from '../../i18n';
import { ReportLink } from '../legal/ReportLink';
import { askConfirm } from '../../components/confirm';
import { useState } from 'react';
import { compareExercises } from '../../domain/exerciseOrder';
import { ExerciseName } from '../../components/ExerciseName';
import { ChevronRight, Plus } from 'lucide-react';
import { Duplicates } from './Duplicates';
import { MuscleTile } from '../../components/MuscleIcon';
import { TechnikTile } from '../../components/Technik';
import { MuscleAccordion, SearchField } from '../../components/MuscleAccordion';
import { muscleSections } from '../../domain/exerciseGroups';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useParams } from 'react-router-dom';
import { Button, EmptyState, Field, Modal, PageHeader, StatRow } from '../../components/ui';
import { all, currentUserId, db, patch, remove, save } from '../../local/db';
import { counted, deviceKeys, gymMachines, linkMachines, unlinkMachine, type MachineView } from '../../local/queries';
import { e1rm } from '../../domain/metrics';
import { fmtNumber } from '../../domain/units';
import type { Split } from '../../model/types';
import { AddMachineModal } from './MachineForm';

export function GymPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const gym = useLiveQuery(() => db.gyms.get(id), [id]);
  const machines = useLiveQuery(() => gymMachines(id), [id]);
  const me = useLiveQuery(currentUserId, []);
  const [adding, setAdding] = useState<false | { split?: Split }>(false);
  const [open, setOpen] = useState<MachineView | null>(null);
  const [q, setQ] = useState('');
  const stats = useLiveQuery(async () => {
    const sets = (await db.sets.toArray()).filter(counted);
    // nur Trainings mit mindestens einem Satz zählen als Besuch
    const withSets = new Set(sets.map((x) => x.sessionId));
    const sessions = (await db.sessions.where('gymId').equals(id).toArray()).filter((s) => !s.deletedAt && withSets.has(s.id));
    const machineIds = new Set((await db.gymMachines.where('gymId').equals(id).toArray()).map((m) => m.id));
    const perMachine = new Map<string, { best: { w: number; r: number; v: number }; last: number }>();
    for (const st of sets.filter((x) => x.machineId && machineIds.has(x.machineId))) {
      const cur = perMachine.get(st.machineId!) ?? {
        best: { w: 0, r: 0, v: -1 },
        last: 0,
      };
      const v = e1rm(st.weightKg ?? 0, st.reps ?? 0);
      if (v > cur.best.v) cur.best = { w: st.weightKg ?? 0, r: st.reps ?? 0, v };
      cur.last = Math.max(cur.last, st.createdAt);
      perMachine.set(st.machineId!, cur);
    }
    return {
      visits: sessions.length,
      last: Math.max(0, ...sessions.map((x) => x.startedAt)),
      perMachine,
    };
  }, [id]);

  const machineRow = (m: MachineView) => {
    const st = stats?.perMachine.get(m.id);
    return (
      <li key={m.id}>
        <button type="button" className="flex w-full items-center gap-3 py-2 text-left" onClick={() => setOpen(m)}>
          {m.exercise ? <TechnikTile exercise={m.exercise} /> : <MuscleTile exerciseId={m.exerciseId} />}
          <span className="min-w-0 flex-1">
            <ExerciseName name={m.label} className="block text-[15px] font-semibold leading-snug" />
            <span className="line-clamp-1 text-xs text-slate-500">
              {m.exercise?.freeWeight
                ? freeLabel(m.exercise)
                : m.exercise && m.exercise.name.toLowerCase() !== m.label.toLowerCase()
                  ? trName(m.exercise.name)
                  : trName(m.exercise?.muscleGroup)}
            </span>
          </span>
          {st && st.best.v > 0 && (
            <span className="shrink-0 text-right text-sm">
              <span className="font-semibold tabular-nums">
                <span className="text-best">✦</span> {fmtNumber(st.best.w)} × {st.best.r}
              </span>
              <span className="block text-xs text-slate-500">{relDay(st.last)}</span>
            </span>
          )}
          <ChevronRight size={18} className="shrink-0 text-slate-600" />
        </button>
      </li>
    );
  };

  if (gym === undefined) return null;
  if (!gym)
    return (
      <>
        <PageHeader title={tr('Gym')} back={() => nav('/plan')} />
        <EmptyState title={tr('Gym nicht gefunden.')} />
      </>
    );

  const t = q.trim().toLowerCase();
  const sorted = [...(machines ?? [])].sort((a, b) => (a.exercise && b.exercise ? compareExercises(a.exercise, b.exercise) : 0) || a.label.localeCompare(b.label, 'de'));
  const hits = t
    ? sorted.filter((m) =>
        [m.label, m.exercise?.name, trName(m.exercise?.name), m.exercise?.muscleGroup, trName(m.exercise?.muscleGroup), m.modelTitle].some((x) => x?.toLowerCase().includes(t)),
      )
    : [];
  // nach Muskelgruppe gliedern (Reihenfolge wie im Training)
  const sections = muscleSections(sorted.filter((m) => m.exercise).map((m) => ({ ...m.exercise!, machine: m }))).map((sec) => {
    const list = sec.groups.flatMap((g) => g.variants.map((v) => v.exercise.machine));
    return { muscle: sec.muscle, split: sec.split, count: list.length, body: <ul className="divide-y divide-slate-800">{list.map(machineRow)}</ul> };
  });
  // Text statt Zahl: etwas kleiner und ohne Umbruch, damit „vor 5 T.“ in die schmale Spalte passt
  const lastVisit = <span className="whitespace-nowrap text-lg">{stats?.last ? relDay(stats.last, true) : '—'}</span>;
  const leave = async () => {
    if (!(await askConfirm(tr('„{0}“ aus deinen Gyms entfernen? Deine Trainings bleiben erhalten.', [gym.name]), { ok: tr('Entfernen') }))) return;
    for (const l of (await all('userGyms')).filter((l) => l.gymId === id)) await remove('userGyms', l.id);
    nav('/plan');
  };

  return (
    <>
      <PageHeader title={gym.name} subtitle={[gym.address, gym.district, gym.city].filter(Boolean).join(' · ')} back={() => nav('/plan')} />
      <StatRow
        items={[
          { label: tr('Besuche'), value: stats?.visits ?? 0 },
          { label: tr('Letzter Besuch'), value: lastVisit },
          {
            label: tr('Geräte'),
            value: machines?.filter((m) => !m.exercise?.freeWeight).length ?? 0,
          },
        ]}
      />

      {machines?.length === 0 ? (
        <div className="mt-4">
          <EmptyState title={tr('Hier hast du noch nicht trainiert.')}>
            <p className="mb-3 text-sm">{tr('Geräte musst du nicht erfassen – sie entstehen automatisch, sobald du hier dein erstes Set speicherst.')}</p>
            <Button variant="secondary" onClick={() => setAdding({})}>
              {tr('Gerät vorab anlegen')}
            </Button>
          </EmptyState>
        </div>
      ) : (
        <>
          <h2 className="section-title">{tr('Geräte')}</h2>
          {id && (
            <div className="mb-3">
              <Duplicates gymId={id} />
            </div>
          )}
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <SearchField value={q} onChange={setQ} placeholder={tr('Gerät oder Übung suchen')} />
            </div>
            <Button className="shrink-0" onClick={() => setAdding({})}>
              <Plus size={18} /> {tr('Gerät')}
            </Button>
          </div>
        </>
      )}

      {!!machines?.length && (
        <div className="mt-1">
          {t ? (
            hits.length ? (
              <ul className="divide-y divide-slate-800">{hits.map(machineRow)}</ul>
            ) : (
              <p className="text-sm text-slate-500">{tr('Kein Gerät gefunden.')}</p>
            )
          ) : (
            <MuscleAccordion sections={sections} unit={[tr('Gerät'), tr('Geräte|Anzahl')]} defaultOpen={sorted.length <= 8} />
          )}
          <Button variant="secondary" className="mt-2 w-full" onClick={() => setAdding({})}>
            <Plus size={18} /> {tr('Gerät hinzufügen')}
          </Button>
        </div>
      )}

      <button type="button" className="mt-8 w-full py-2 pb-16 text-sm text-slate-500" onClick={leave}>
        {tr('Gym aus meiner Liste entfernen')}
      </button>

      <AddMachineModal gymId={id} open={!!adding} split={adding ? adding.split : undefined} onClose={() => setAdding(false)} />

      {gym.createdBy !== me && (
        <div className="mt-6 text-center">
          <ReportLink kind={tr('Gym')} id={gym.id} name={gym.name} />
        </div>
      )}
      {open && <MachineModal machine={open} mine={open.createdBy === me} onClose={() => setOpen(null)} />}
    </>
  );
}

function MachineModal({ machine, mine, onClose }: { machine: MachineView; mine: boolean; onClose: () => void }) {
  const note = useLiveQuery(async () => (await all('machineNotes')).find((n) => n.machineId === machine.id), [machine.id]);
  const [text, setText] = useState<string | null>(null);
  const [step, setStep] = useState(String(machine.weightStepKg));
  const [label, setLabel] = useState(machine.label);
  // „Gleiches Gerät wie in …“ (nur für dich): Geräte derselben Übung in anderen Gyms
  const link = useLiveQuery(async () => {
    const [machines, gyms, keys] = await Promise.all([all('gymMachines'), all('gyms'), deviceKeys()]);
    const gymName = new Map(gyms.map((g) => [g.id, g.name]));
    const others = machines
      .filter((m) => m.exerciseId === machine.exerciseId && m.gymId !== machine.gymId)
      .map((m) => ({ id: m.id, title: `${gymName.get(m.gymId) ?? 'Gym'} · ${m.label}`, key: keys.get(m.id) }))
      .sort((a, b) => a.title.localeCompare(b.title, 'de'));
    const myKey = keys.get(machine.id);
    return { others, linked: myKey ? others.filter((o) => o.key === myKey) : [] };
  }, [machine.id]);
  const value = text ?? note?.note ?? '';

  const saveAll = async () => {
    if (text !== null) {
      if (note) await patch('machineNotes', note.id, { note: text });
      else if (text.trim()) await save('machineNotes', { machineId: machine.id, note: text });
    }
    const s = Number(step.replace(',', '.'));
    if (mine && s > 0 && s !== machine.weightStepKg) await patch('gymMachines', machine.id, { weightStepKg: s });
    if (mine && label.trim() && label.trim() !== machine.label) await patch('gymMachines', machine.id, { label: label.trim() });
    onClose();
  };

  return (
    <Modal open onClose={onClose} title={machine.label}>
      <div className="space-y-3 text-sm">
        <p className="text-slate-400">{trName(machine.exercise?.name)}</p>
        {mine && (
          <Field label={tr('Name im Gym')}>
            <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} />
          </Field>
        )}
        {!machine.exercise?.freeWeight && !!link?.others.length && (
          <Field label={tr('Machine Matching: dieselbe Maschine wie in …')}>
            <select
              className="input"
              value={link.linked[0]?.id ?? ''}
              onChange={async (e) => (e.target.value ? linkMachines(machine.id, e.target.value) : unlinkMachine(machine.id))}
            >
              <option value="">{tr('Kein Match – eigenes Gerät')}</option>
              {link.others.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.title}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-slate-500">{tr('Matched: Deine Gewichte gelten in beiden Gyms, der Verlauf ist vergleichbar. Nur für dich sichtbar.')}</span>
          </Field>
        )}
        <Field label={tr('Meine Einstellungen (privat)')}>
          <textarea className="input" rows={2} placeholder="z. B. Sitz 4, Polster 2" value={value} onChange={(e) => setText(e.target.value)} />
        </Field>
        <Field label={tr('Gewichtssprung (kg)')}>
          <input className="input" inputMode="decimal" disabled={!mine} value={step} onChange={(e) => setStep(e.target.value)} />
        </Field>
        {!mine && (
          <p className="text-xs text-slate-500">
            {machine.createdBy ? tr('Von einem anderen Mitglied angelegt – nur der Ersteller kann es ändern.') : tr('Aus dem HopTrack-Katalog.')}{' '}
            <ReportLink kind={tr('Gerät')} id={machine.id} name={machine.label} />
          </p>
        )}
        <div className="flex gap-2">
          {mine && (
            <Button
              variant="danger"
              onClick={async () => {
                if (!(await askConfirm(tr('Gerät entfernen? Deine bisherigen Sets bleiben erhalten.'), { ok: tr('Entfernen') }))) return;
                await remove('gymMachines', machine.id);
                onClose();
              }}
            >
              {tr('Löschen')}
            </Button>
          )}
          <Button className="flex-1" onClick={saveAll}>
            {tr('Speichern')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function relDay(ts: number, short = false): string {
  const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(ts).setHours(0, 0, 0, 0)) / 86400000);
  if (d <= 0) return tr('Heute');
  if (d === 1) return tr('Gestern');
  if (d < 7) return short ? tr('vor {0} T.', [d]) : tr('vor {0} Tagen', [d]);
  return new Date(ts).toLocaleDateString(LOCALE, {
    day: 'numeric',
    month: 'short',
  });
}
