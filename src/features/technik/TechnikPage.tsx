import { tr, trName } from '../../i18n';
/**
 * „Technik“: alle Übungen mit bewegter Figur. Start: Muskelgruppen als Kacheln, antippen zeigt deren Übungen.
 * Mit Suchbegriff: alle Treffer, nach Muskelgruppe gegliedert.
 */
import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { PageHeader } from '../../components/ui';
import { useTechnik } from '../../components/Technik';
import { useBrokenImage } from '../../components/imageLoading';
import { MuscleFigure } from '../../components/MuscleIcon';
import { hasPortrait, MusclePortrait } from '../../components/MuscleMap';
import { GearChips, MuscleStrip } from '../../components/ExerciseBrowser';
import { splitName } from '../../components/ExerciseName';
import { all } from '../../local/db';
import { splitSide } from '../../domain/exerciseDefaults';
import { type ExerciseGear, gearOf } from '../../domain/exerciseGear';
import { browseGroup } from '../../domain/exerciseGroups';
import { matchesExercise } from '../../domain/exerciseSearch';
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
  const [broken, onError] = useBrokenImage(t.thumb);
  return (
    <>
      <button type="button" onClick={t.open} className="flex flex-col overflow-hidden rounded-card bg-slate-900 text-left transition-transform duration-150 active:scale-[0.97]">
        {broken ? (
          <span className="flex aspect-square w-full items-center justify-center bg-slate-800/60">
            <MuscleFigure muscle={ex.muscleGroup} exerciseId={ex.id} iconSize={56} />
          </span>
        ) : (
          <img src={t.thumb} alt="" loading="lazy" onError={onError} className="aspect-square w-full object-cover" />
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
          <MuscleFigure muscle={muscle} iconSize={72} />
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
  const [gear, setGear] = useState<ExerciseGear | null>(null);
  const found = useMemo(() => {
    const seen = new Set<string>();
    return (exercises ?? []).filter((e) => {
      if (!technikFor(e)) return false;
      const base = splitSide(e.name).base.toLowerCase();
      if (seen.has(base) || !matchesExercise(e, q)) return false; // links/rechts nur einmal
      seen.add(base);
      return true;
    });
  }, [exercises, q]);
  const groups = useMemo(() => {
    const out = new Map<string, Exercise[]>();
    for (const e of found) {
      if (gear && gearOf(e) !== gear) continue;
      const g = browseGroup(e.muscleGroup ?? 'Sonstiges');
      out.set(g, [...(out.get(g) ?? []), e]);
    }
    // Cardio-Geräte ans Ende
    const rank = (g: string) => (g === 'Cardio' ? 100 : ORDER.includes(g) ? ORDER.indexOf(g) : 99);
    return [...out].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0])).map(([g, list]) => [g, list.sort((a, b) => a.name.localeCompare(b.name))] as const);
  }, [found, gear]);
  const open = groups.find(([g]) => g === muscle);
  // neue Muskelgruppe: oben anfangen, damit Titel und Leiste sichtbar sind
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [muscle]);
  return (
    <>
      <PageHeader
        title={open ? trName(open[0]) : tr('Übungen')}
        subtitle={open ? tr(open[1].length === 1 ? '{0} Übung' : '{0} Übungen', [open[1].length]) : tr('Bewegung, Zielmuskeln und Tipps zu jeder Übung')}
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
      {!open && <GearChips list={found} value={gear} onChange={setGear} />}
      {open ? (
        <>
          {/* andere Muskelgruppen direkt von hier wählen – ersetzt den Eintrag, „Zurück“ führt zu den Kacheln */}
          <MuscleStrip items={groups.map(([g]) => ({ muscle: g }))} current={open[0]} onPick={(g) => setParams({ m: g }, { replace: true })} />
          <GearChips list={found.filter((e) => browseGroup(e.muscleGroup ?? 'Sonstiges') === open[0])} value={gear} onChange={setGear} />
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
