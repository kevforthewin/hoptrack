import { tr, trName } from '../i18n';
/**
 * Übungsauswahl zum Durchblättern – überall gleich (Training „+ Übung“, Plan, Übung tauschen, Gerät anlegen):
 *  oben Muskel-Kacheln zum Wischen (die zum Trainingstag passenden zuerst), darunter große Karten mit der 3D-Figur.
 *  Chips darunter: nur Langhantel, Kurzhantel, Maschine … (`GearChips`, auch im Tab „Übungen“).
 *  Antippen = auswählen, „?“ = Technik ansehen. Varianten („Maschine · Kabel · KH“) als Chips unter dem Namen.
 * Mit Suchbegriff: alle Treffer als Karten.
 */
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Check, HelpCircle } from 'lucide-react';
import type { Exercise, Split } from '../model/types';
import { type ExerciseGear, GEAR_FILTERS, gearOf, gearsIn } from '../domain/exerciseGear';
import { browseGroup, muscleSections, variantGroups, type VariantGroup } from '../domain/exerciseGroups';
import { matchesExercise } from '../domain/exerciseSearch';
import { technikFor } from '../domain/technik';
import { SearchField } from './MuscleAccordion';
import { useBrokenImage } from './imageLoading';
import { MuscleFigure } from './MuscleIcon';
import { hasPortrait, MusclePortrait } from './MuscleMap';
import { useTechnik } from './Technik';
import { NewExerciseButton, QuickCreate } from './QuickCreate';

export function ExerciseBrowser({
  exercises,
  prefer,
  isOn,
  onToggle,
  note,
  multi = true,
  create = false,
  extraTile,
  subtitle,
  searchText,
  placeholder,
}: {
  exercises: Exercise[];
  /** Bereich des Tages – diese Muskeln stehen vorne */
  prefer?: Split;
  isOn: (id: string) => boolean;
  onToggle: (id: string) => void;
  /** kurzer Hinweis je Übung, z. B. „schon im Tag“ */
  note?: (id: string) => string | undefined;
  /** Mehrfachauswahl (Haken) oder Einzelauswahl (antippen = fertig) */
  multi?: boolean;
  /** „Neue Übung anlegen“ anbieten */
  create?: boolean;
  /** zusätzliche Kachel am Ende der Muskelleiste (z. B. Cardio) */
  extraTile?: { label: string; icon: ReactNode; onClick: () => void };
  /** Untertitel einer Karte statt der Muskelgruppe (z. B. Gerätename im Gym) */
  subtitle?: (e: Exercise) => string | undefined;
  /** weiterer Suchtext je Übung (z. B. Gerätenamen) */
  searchText?: (e: Exercise) => string;
  placeholder?: string;
}) {
  const [q, setQ] = useState('');
  const t = q.trim().toLowerCase();
  const [gear, setGear] = useState<ExerciseGear | null>(null);
  const sections = useMemo(() => {
    const all = muscleSections(gear ? exercises.filter((e) => gearOf(e) === gear) : exercises);
    // passend zum Trainingstag zuerst
    return prefer ? [...all.filter((s) => s.split === prefer), ...all.filter((s) => s.split !== prefer)] : all;
  }, [exercises, prefer, gear]);
  const [muscle, setMuscle] = useState<string | null>(null);
  const current = sections.find((s) => s.muscle === muscle) ?? sections[0];
  const found = useMemo(() => (t ? exercises.filter((e) => matchesExercise(e, t, searchText?.(e))) : []), [exercises, t, searchText]);
  const hits = useMemo(() => variantGroups(gear ? found.filter((e) => gearOf(e) === gear) : found), [found, gear]);
  // zur Auswahl steht nur, was es hier gibt – so ist nach dem Antippen nie alles leer
  const inView = t ? found : exercises.filter((e) => browseGroup(e.muscleGroup ?? '') === current?.muscle);
  const picked = (groups: VariantGroup<Exercise>[]) => groups.reduce((n, g) => n + g.variants.filter((v) => isOn(v.exercise.id)).length, 0);
  const grid = (groups: VariantGroup<Exercise>[]) => (
    <ul className="grid grid-cols-2 gap-3">
      {groups.map((g) => (
        <GroupCard key={g.key} g={g} isOn={isOn} onToggle={onToggle} note={note} multi={multi} subtitle={subtitle} />
      ))}
    </ul>
  );

  return (
    <div>
      <SearchField value={q} onChange={setQ} placeholder={placeholder ?? tr('Übung suchen, z. B. „Latzug“')} />
      {t ? (
        <>
          <GearChips list={inView} value={gear} onChange={setGear} />
          {hits.length ? grid(hits) : !create && <p className="mb-3 text-sm text-slate-500">{tr('Keine Übung gefunden.')}</p>}
          {create && (
            <div className="mt-3">
              <QuickCreate
                query={q}
                exercises={exercises}
                shownIds={new Set(hits.flatMap((g) => g.variants.map((v) => v.exercise.id)))}
                onPick={(id) => !isOn(id) && onToggle(id)}
                onCreated={(id) => {
                  onToggle(id);
                  setQ('');
                }}
              />
            </div>
          )}
        </>
      ) : (
        <>
          {/* Muskelleiste: wischen, antippen filtert */}
          <MuscleStrip
            items={sections.map((s) => ({ muscle: s.muscle, badge: multi ? picked(s.groups) : 0 }))}
            current={current?.muscle}
            onPick={setMuscle}
            extraTile={extraTile}
          />
          <GearChips list={inView} value={gear} onChange={setGear} />
          {current && (
            <div key={current.muscle} className="animate-fade-in">
              <h3 className="mb-2 text-sm font-semibold text-slate-300">
                {trName(current.muscle)} <span className="font-normal text-slate-500">· {current.groups.length}</span>
              </h3>
              {grid(current.groups)}
            </div>
          )}
          {create && (
            <div className="mt-4">
              <NewExerciseButton exercises={exercises} onPick={(id) => !isOn(id) && onToggle(id)} onCreated={onToggle} />
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Geräte-Filter zum Wischen: „Alle · Langhantel · Kurzhantel …“ – nur, was in `list` vorkommt; bei nur einer Gruppe nichts */
export function GearChips({ list, value, onChange }: { list: Exercise[]; value: ExerciseGear | null; onChange: (g: ExerciseGear | null) => void }) {
  // der gewählte Filter bleibt sichtbar, auch wenn die Suche dafür nichts findet
  const gears = useMemo(() => {
    const has = gearsIn(list);
    return GEAR_FILTERS.filter((g) => g.id === value || has.includes(g));
  }, [list, value]);
  if (gears.length < 2 && !value) return null;
  return (
    <div className="-mx-5 mb-4 overflow-x-auto overscroll-x-contain px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label={tr('Gerät')}>
      <div className="flex w-max gap-1.5">
        {[{ id: null, label: tr('Alle') }, ...gears].map((g) => (
          <button
            key={g.id ?? 'alle'}
            type="button"
            aria-pressed={value === g.id}
            onClick={() => onChange(g.id)}
            className={`chip shrink-0 whitespace-nowrap px-3 py-1.5 text-sm ${value === g.id ? 'bg-white text-black' : 'bg-slate-800 text-slate-300'}`}
          >
            {g.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Muskelleiste zum Wischen: Figur-Ausschnitt je Muskelgruppe, die gewählte weiß umrandet und beim Öffnen sichtbar */
export function MuscleStrip({
  items,
  current,
  onPick,
  extraTile,
}: {
  items: { muscle: string; badge?: number }[];
  current?: string;
  onPick: (muscle: string) => void;
  extraTile?: { label: string; icon: ReactNode; onClick: () => void };
}) {
  const ref = useRef<HTMLDivElement>(null);
  // gewählte Gruppe beim Öffnen in den sichtbaren Bereich holen (z. B. „Waden“ weiter rechts)
  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    const box = ref.current;
    if (el && box && (el.offsetLeft + el.offsetWidth > box.scrollLeft + box.clientWidth || el.offsetLeft < box.scrollLeft))
      box.scrollLeft = el.offsetLeft - box.clientWidth / 2 + el.offsetWidth / 2;
    // nur beim Öffnen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div
      ref={ref}
      className="-mx-5 mb-4 overflow-x-auto overscroll-x-contain px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      role="tablist"
      aria-label={tr('Muskelgruppe')}
    >
      <div className="flex w-max gap-2 pb-1 pt-1">
        {items.map((s) => {
          const on = s.muscle === current;
          return (
            <button
              key={s.muscle}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => onPick(s.muscle)}
              className="flex w-[4.5rem] shrink-0 flex-col items-center gap-1 transition-transform duration-150 active:scale-95"
            >
              <span
                className={`relative flex h-[4.5rem] w-[4.5rem] items-center justify-center rounded-2xl transition-colors [&>img]:rounded-2xl duration-200 ${on ? 'bg-slate-700 ring-2 ring-white' : 'bg-slate-800'}`}
              >
                {hasPortrait(s.muscle) ? <MusclePortrait muscle={s.muscle} className="w-full rounded-2xl" /> : <MuscleFigure muscle={s.muscle} iconSize={50} />}
                {!!s.badge && <span className="absolute -right-1 -top-1 rounded-full bg-white px-1.5 text-xs font-bold leading-5 text-black">{s.badge}</span>}
              </span>
              <span className={`w-full truncate text-center text-xs font-semibold ${on ? 'text-white' : 'text-slate-400'}`}>{trName(s.muscle)}</span>
            </button>
          );
        })}
        {extraTile && (
          <button type="button" onClick={extraTile.onClick} className="flex w-[4.5rem] shrink-0 flex-col items-center gap-1 transition-transform duration-150 active:scale-95">
            <span className="flex h-[4.5rem] w-[4.5rem] items-center justify-center rounded-2xl bg-slate-800 text-cardio-light">{extraTile.icon}</span>
            <span className="w-full truncate text-center text-xs font-semibold text-slate-400">{extraTile.label}</span>
          </button>
        )}
      </div>
    </div>
  );
}

/** Eine Übung (mit ihren Varianten) als Karte: großes Bild, Name, Muskel oder Gerät */
function GroupCard({
  g,
  isOn,
  onToggle,
  note,
  multi,
  subtitle,
}: {
  g: VariantGroup<Exercise>;
  isOn: (id: string) => boolean;
  onToggle: (id: string) => void;
  note?: (id: string) => string | undefined;
  multi: boolean;
  subtitle?: (e: Exercise) => string | undefined;
}) {
  const single = g.variants.length === 1;
  const shown = g.variants.find((v) => isOn(v.exercise.id))?.exercise ?? g.variants[0].exercise;
  const on = g.variants.some((v) => isOn(v.exercise.id));
  const technik = useTechnik(shown);
  const thumb = technikFor(shown)?.thumb;
  const [broken, onError] = useBrokenImage(thumb);
  const noteText = g.variants.map((v) => note?.(v.exercise.id)).find(Boolean);
  const sub = noteText ?? subtitle?.(shown) ?? (single && g.variants[0].label !== 'Standard' ? g.variants[0].label : trName(shown.muscleGroup));
  return (
    <li className={`relative overflow-hidden rounded-2xl bg-slate-800/60 transition-shadow duration-200 ${on ? 'ring-2 ring-white' : ''}`}>
      <button
        type="button"
        aria-label={g.title}
        aria-pressed={multi ? on : undefined}
        onClick={() => onToggle(shown.id)}
        className="block w-full text-left transition-transform duration-150 active:scale-[0.97]"
      >
        <span className="flex aspect-square w-full items-center justify-center overflow-hidden bg-slate-800">
          {thumb && !broken ? (
            <img src={thumb} alt="" loading="lazy" onError={onError} className="h-full w-full scale-110 object-cover" />
          ) : (
            <MuscleFigure muscle={shown.muscleGroup} exerciseId={shown.id} iconSize={88} />
          )}
        </span>
        <span className="block px-3 pb-3 pt-2">
          <span className="line-clamp-2 block hyphens-auto break-words text-[15px] font-semibold leading-snug">{g.title}</span>
          {sub && <span className="block truncate text-xs text-slate-500">{sub}</span>}
        </span>
      </button>
      {/* Varianten: welche genau */}
      {!single && (
        <div className="-mt-1 flex flex-wrap gap-1 px-3 pb-3">
          {g.variants.map((v) => {
            const sel = isOn(v.exercise.id);
            return (
              <button
                key={v.exercise.id}
                type="button"
                onClick={() => onToggle(v.exercise.id)}
                className={`flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-semibold transition-colors ${sel ? 'bg-white text-black' : 'bg-slate-700 text-slate-200'}`}
              >
                {sel && multi && <Check size={12} strokeWidth={3} />}
                {v.label}
              </button>
            );
          })}
        </div>
      )}
      {multi && on && (
        <span className="pointer-events-none absolute left-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-white text-black shadow">
          <Check size={16} strokeWidth={3} />
        </span>
      )}
      {technik.available && (
        <button
          type="button"
          aria-label={tr('Technik: {0}', [g.title])}
          onClick={technik.open}
          className="absolute right-1.5 top-1.5 flex h-9 w-9 items-center justify-center rounded-full bg-black/30 text-slate-200 active:scale-90"
        >
          <HelpCircle size={20} />
        </button>
      )}
      {technik.modal}
    </li>
  );
}
