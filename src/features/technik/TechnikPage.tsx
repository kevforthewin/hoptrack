import { tr, trName } from '../../i18n';
/**
 * „Technik“: alle Übungen mit 3D-Ansicht. Start: Muskelgruppen als Kacheln, antippen zeigt deren Übungen.
 * Mit Suchbegriff: alle Treffer, nach Muskelgruppe gegliedert.
 */
import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronRight, GraduationCap, Search } from 'lucide-react';
import { PageHeader } from '../../components/ui';
import { useTechnik } from '../../components/Technik';
import { MuscleIcon } from '../../components/MuscleIcon';
import { hasPortrait, MusclePortrait } from '../../components/MuscleMap';
import { MuscleStrip } from '../../components/ExerciseBrowser';
import { splitName } from '../../components/ExerciseName';
import { all } from '../../local/db';
import { splitSide } from '../../domain/exerciseDefaults';
import { browseGroup } from '../../domain/exerciseGroups';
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
  // noch kein Vorschaubild: Muskel-Symbol als Platzhalter statt kaputtem Bild
  const [broken, setBroken] = useState(false);
  return (
    <>
      <button type="button" onClick={t.open} className="flex flex-col overflow-hidden rounded-card bg-slate-900 text-left transition-transform duration-150 active:scale-[0.97]">
        {broken ? (
          <span className="flex aspect-square w-full items-center justify-center bg-slate-800/60">
            <MuscleIcon muscle={ex.muscleGroup} size={56} />
          </span>
        ) : (
          <img src={t.thumb} alt="" loading="lazy" onError={() => setBroken(true)} className="aspect-square w-full object-cover" />
        )}
        {/* Name bis zu zwei Zeilen, Gerätezusatz („Maschine“, „Kabel“) klein darunter – keine Silbentrennung */}
        <span className="min-h-[3.25rem] px-2.5 py-2">
          <span className="line-clamp-2 break-words text-[12.5px] font-semibold leading-snug tracking-tight">{trName(splitName(splitSide(ex.name).base).title)}</span>
          {splitName(splitSide(ex.name).base).tags.length > 0 && (
            <span className="block truncate text-xs text-slate-500">
              {splitName(splitSide(ex.name).base)
                .tags.map((x) => trName(x))
                .join(' · ')}
            </span>
          )}
        </span>
      </button>
      {t.modal}
    </>
  );
}

/** Muskelgruppe als Kachel: Ausschnitt der Figur, Name, Anzahl */
function GroupTile({ muscle, count, onClick }: { muscle: string; count: number; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex flex-col items-center gap-1 rounded-card py-2 transition-transform duration-150 active:scale-[0.96]">
      {hasPortrait(muscle) ? (
        <MusclePortrait muscle={muscle} className="w-full" />
      ) : (
        <span className="flex aspect-square w-full items-center justify-center">
          <MuscleIcon muscle={muscle} size={72} />
        </span>
      )}
      <span className="text-sm font-semibold">{trName(muscle)}</span>
      <span className="-mt-1 text-xs text-slate-500">{tr(count === 1 ? '{0} Übung' : '{0} Übungen', [count])}</span>
    </button>
  );
}

const grid = (list: Exercise[]) => (
  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
    {list.map((e) => (
      <Tile key={e.id} ex={e} />
    ))}
  </div>
);

export function TechnikPage() {
  const nav = useNavigate();
  const exercises = useLiveQuery(() => all('exercises'), []);
  const [params, setParams] = useSearchParams();
  const muscle = params.get('m');
  const [q, setQ] = useState('');
  const groups = useMemo(() => {
    const seen = new Set<string>();
    const out = new Map<string, Exercise[]>();
    for (const e of exercises ?? []) {
      if (!technikFor(e)) continue;
      const base = splitSide(e.name).base.toLowerCase();
      if (seen.has(base)) continue; // links/rechts nur einmal
      const mg = e.muscleGroup ?? 'Sonstiges';
      const name = trName(splitSide(e.name).base).toLowerCase();
      const t = q.trim().toLowerCase();
      if (t && !base.includes(t) && !name.includes(t) && !mg.toLowerCase().includes(t) && !trName(mg).toLowerCase().includes(t)) continue;
      seen.add(base);
      const g = browseGroup(mg);
      out.set(g, [...(out.get(g) ?? []), e]);
    }
    // Cardio-Geräte ans Ende
    const rank = (g: string) => (g === 'Cardio' ? 100 : ORDER.includes(g) ? ORDER.indexOf(g) : 99);
    return [...out].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0])).map(([g, list]) => [g, list.sort((a, b) => a.name.localeCompare(b.name))] as const);
  }, [exercises, q]);
  const open = groups.find(([g]) => g === muscle);
  // neue Muskelgruppe: oben anfangen, damit Titel und Leiste sichtbar sind
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [muscle]);
  return (
    <>
      <PageHeader
        title={open ? trName(open[0]) : tr('Übungen')}
        subtitle={open ? tr(open[1].length === 1 ? '{0} Übung' : '{0} Übungen', [open[1].length]) : tr('Jede Übung als drehbare 3D-Figur – mit Zielmuskeln und Tipps')}
        back={open ? () => nav(-1) : undefined}
        profile
      />
      {!open && (
        <label className="mb-4 flex items-center gap-2 rounded-full bg-slate-900 px-4 py-2.5">
          <Search size={16} className="text-slate-500" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={tr('Übung oder Muskel suchen')}
            className="w-full bg-transparent text-base outline-none placeholder:text-slate-500"
          />
        </label>
      )}
      {open ? (
        <>
          {/* andere Muskelgruppen direkt von hier wählen – ersetzt den Eintrag, „Zurück“ führt zu den Kacheln */}
          <MuscleStrip items={groups.map(([g]) => ({ muscle: g }))} current={open[0]} onPick={(g) => setParams({ m: g }, { replace: true })} />
          <div key={open[0]} className="animate-fade-in">
            {grid(open[1])}
          </div>
        </>
      ) : q.trim() ? (
        <div className="space-y-5">
          {groups.map(([g, list]) => (
            <section key={g}>
              <h3 className="label">{trName(g)}</h3>
              {grid(list)}
            </section>
          ))}
          {exercises && groups.length === 0 && <p className="text-sm text-slate-500">{tr('Keine Übung gefunden.')}</p>}
        </div>
      ) : (
        <section>
          <Link to="/technik/einstieg" className="mb-5 flex items-center gap-3 rounded-card bg-slate-900 px-4 py-3 transition-transform duration-150 active:scale-[0.98]">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-orange-500/15 text-orange-400">
              <GraduationCap size={19} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{tr('Neu im Krafttraining?')}</span>
              <span className="block text-sm text-slate-400">{tr('Das 1×1 in zwei Minuten')}</span>
            </span>
            <ChevronRight size={18} className="text-slate-500" />
          </Link>
          <h3 className="label">{tr('Muskelgruppen')}</h3>
          <div className="grid grid-cols-3 gap-x-2 gap-y-3 sm:grid-cols-4">
            {groups.map(([g, list]) => (
              <GroupTile key={g} muscle={g} count={list.length} onClick={() => setParams({ m: g })} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
