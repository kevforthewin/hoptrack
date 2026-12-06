import { tr, trName } from '../i18n';
/**
 * Übungsauswahl in zwei Ebenen statt einer langen Liste:
 *  1. Muskelgruppen – die zum Trainingstag passenden oben, alles eingeklappt
 *  2. darin Übungen, Varianten als Chips in einer Zeile („Seitheben“: Maschine · Kabel · KH)
 * Mit Suchbegriff: direkt alle Treffer, aufgeklappt.
 */
import { useMemo, useRef, useState } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import type { Exercise, Split } from '../model/types';
import { muscleSections, variantGroups, type VariantGroup } from '../domain/exerciseGroups';
import { MuscleAccordion, SearchField } from './MuscleAccordion';
import { TechnikTile } from './Technik';
import { CreateHint, QuickCreate } from './QuickCreate';

export function ExerciseBrowser({
  exercises,
  prefer,
  isOn,
  onToggle,
  note,
  multi = true,
  create = false,
}: {
  exercises: Exercise[];
  /** Bereich des Tages – diese Muskeln stehen oben */
  prefer?: Split;
  isOn: (id: string) => boolean;
  onToggle: (id: string) => void;
  /** kurzer Hinweis je Übung, z. B. „schon im Tag“ */
  note?: (id: string) => string | undefined;
  /** Mehrfachauswahl (Haken) oder Einzelauswahl (Pfeil) */
  multi?: boolean;
  /** „als neue Übung anlegen“ unter den Suchtreffern anbieten */
  create?: boolean;
}) {
  const [q, setQ] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const t = q.trim().toLowerCase();
  const sections = useMemo(() => muscleSections(exercises), [exercises]);
  const hits = useMemo(
    () =>
      t
        ? variantGroups(
            exercises.filter(
              (e) =>
                e.name.toLowerCase().includes(t) ||
                trName(e.name).toLowerCase().includes(t) ||
                e.muscleGroup?.toLowerCase().includes(t) ||
                trName(e.muscleGroup).toLowerCase().includes(t),
            ),
          )
        : [],
    [exercises, t],
  );

  const row = (g: VariantGroup<Exercise>) => {
    const single = g.variants.length === 1;
    const shown = g.variants.find((v) => isOn(v.exercise.id))?.exercise ?? g.variants[0].exercise;
    const notes = g.variants.map((v) => ({ v, n: note?.(v.exercise.id) })).filter((x) => x.n);
    const noteText = notes.length ? (single ? notes[0].n : `${notes[0].n}: ${notes.map((x) => x.v.label).join(', ')}`) : undefined;
    const on = single && isOn(shown.id);
    return (
      <li key={g.key} className="flex items-center gap-3 py-2">
        <TechnikTile exercise={shown} />
        <div className="min-w-0 flex-1">
          {single ? (
            <button type="button" className="flex w-full items-center gap-3 text-left" onClick={() => onToggle(shown.id)}>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-medium leading-snug">{g.title}</span>
                {g.variants[0].label !== 'Standard' && g.variants[0].label !== 'Körpergewicht' && (
                  <span className="mt-0.5 inline-block rounded-md bg-slate-800 px-1.5 text-[11px] font-semibold text-slate-400">{g.variants[0].label}</span>
                )}
                {noteText && <span className="block text-xs text-slate-500">{noteText}</span>}
              </span>
              {multi ? (
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${on ? 'border-white bg-white text-black' : 'border-slate-600'}`}>
                  {on && <Check size={16} strokeWidth={3} />}
                </span>
              ) : (
                <ChevronRight size={16} className="shrink-0 text-slate-600" />
              )}
            </button>
          ) : (
            <>
              <span className="block text-[15px] font-medium leading-snug">{g.title}</span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {g.variants.map((v) => {
                  const sel = isOn(v.exercise.id);
                  return (
                    <button
                      key={v.exercise.id}
                      type="button"
                      onClick={() => onToggle(v.exercise.id)}
                      className={`flex items-center gap-1 rounded-full px-3 py-1 text-sm font-semibold ${sel ? 'bg-white text-black' : 'bg-slate-800 text-slate-200'}`}
                    >
                      {sel && multi && <Check size={14} strokeWidth={3} />}
                      {v.label}
                    </button>
                  );
                })}
              </div>
              {noteText && <span className="mt-1 block text-xs text-slate-500">{noteText}</span>}
            </>
          )}
        </div>
      </li>
    );
  };

  return (
    <div>
      <SearchField inputRef={search} value={q} onChange={setQ} placeholder={tr('Übung suchen, z. B. „Latzug“')} />
      {create && q.trim().length < 3 && <CreateHint onClick={() => search.current?.focus()} />}
      {t ? (
        <>
          {hits.length ? <ul className="divide-y divide-slate-800">{hits.map(row)}</ul> : !create && <p className="mb-3 text-sm text-slate-500">{tr('Keine Übung gefunden.')}</p>}
          {create && (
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
          )}
        </>
      ) : (
        <MuscleAccordion
          prefer={prefer}
          sections={sections.map((s) => ({
            muscle: s.muscle,
            split: s.split,
            count: s.groups.length,
            picked: s.groups.reduce((n, g) => n + g.variants.filter((v) => isOn(v.exercise.id)).length, 0),
            body: <ul className="divide-y divide-slate-800">{s.groups.map(row)}</ul>,
          }))}
        />
      )}
    </div>
  );
}
