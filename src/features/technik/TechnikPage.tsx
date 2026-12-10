import { tr, trName } from '../../i18n';
/**
 * „Technik“: alle Übungen mit 3D-Ansicht, nach Muskelgruppe – zum Durchblättern auch ohne Training.
 */
import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { PageHeader } from '../../components/ui';
import { useTechnik } from '../../components/Technik';
import { all } from '../../local/db';
import { splitSide } from '../../domain/exerciseDefaults';
import { canonMuscle } from '../../domain/planVolume';
import { technikFor } from '../../domain/technik';
import type { Exercise } from '../../model/types';

const ORDER = [
  'Brust',
  tr('Rücken'),
  'Schultern',
  'Nacken',
  'Bizeps',
  'Trizeps',
  'Unterarme',
  'Quadrizeps',
  'Beinbeuger',
  tr('Gesäß'),
  'Adduktoren',
  'Abduktoren',
  'Waden',
  'Bauch',
];

function Tile({ ex }: { ex: Exercise }) {
  const t = useTechnik(ex);
  return (
    <>
      <button type="button" onClick={t.open} className="flex flex-col overflow-hidden rounded-card bg-slate-900 text-left active:scale-[0.98]">
        <img src={t.thumb} alt="" loading="lazy" className="aspect-square w-full object-cover" />
        <span className="line-clamp-2 px-2.5 py-2 text-[13px] font-semibold leading-snug">{trName(splitSide(ex.name).base)}</span>
      </button>
      {t.modal}
    </>
  );
}

export function TechnikPage() {
  const nav = useNavigate();
  const exercises = useLiveQuery(() => all('exercises'), []);
  const [q, setQ] = useState('');
  const groups = useMemo(() => {
    const seen = new Set<string>();
    const out = new Map<string, Exercise[]>();
    for (const e of exercises ?? []) {
      if (!technikFor(e)) continue;
      const base = splitSide(e.name).base.toLowerCase();
      if (seen.has(base)) continue; // links/rechts nur einmal
      const mg = e.muscleGroup ?? 'Sonstiges';
      if (q && !base.includes(q.toLowerCase()) && !mg.toLowerCase().includes(q.toLowerCase())) continue;
      seen.add(base);
      const g = canonMuscle(mg);
      out.set(g, [...(out.get(g) ?? []), e]);
    }
    // Cardio-Geräte ans Ende
    const rank = (g: string) => (g === 'Cardio' ? 100 : ORDER.includes(g) ? ORDER.indexOf(g) : 99);
    return [...out].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0])).map(([g, list]) => [g, list.sort((a, b) => a.name.localeCompare(b.name))] as const);
  }, [exercises, q]);
  return (
    <>
      <PageHeader title={tr('Technik')} subtitle={tr('Jede Übung als drehbare 3D-Figur – mit Zielmuskeln und Tipps')} back={() => nav(-1)} />
      <label className="mb-4 flex items-center gap-2 rounded-full bg-slate-900 px-4 py-2.5">
        <Search size={16} className="text-slate-500" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={tr('Übung oder Muskel suchen')}
          className="w-full bg-transparent text-base outline-none placeholder:text-slate-500"
        />
      </label>
      <div className="space-y-5">
        {groups.map(([g, list]) => (
          <section key={g}>
            <h3 className="label">{trName(g)}</h3>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {list.map((e) => (
                <Tile key={e.id} ex={e} />
              ))}
            </div>
          </section>
        ))}
        {exercises && groups.length === 0 && <p className="text-sm text-slate-500">{tr('Keine Übung gefunden.')}</p>}
      </div>
    </>
  );
}
