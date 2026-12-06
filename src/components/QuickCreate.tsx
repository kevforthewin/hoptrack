import { tr, trName } from '../i18n';
/**
 * „Übung fehlt?“ direkt aus der Suche anlegen: Name = Suchbegriff, alles andere leitet die App ab.
 * Muskel wird nur abgefragt, wenn er aus dem Namen nicht erkennbar ist. Ähnliche Übungen werden vorgeschlagen, um Dubletten zu vermeiden.
 */
import { useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import type { Exercise } from '../model/types';
import { guessMuscle, MUSCLE_CHOICES, newExerciseFrom, similarExercises } from '../domain/newExercise';
import { save } from '../local/db';
import { Chip } from './MuscleAccordion';

export function QuickCreate({
  query,
  exercises,
  shownIds,
  onPick,
  onCreated,
}: {
  query: string;
  /** alle vorhandenen Übungen (für Dubletten-Check und „Meintest du …?“) */
  exercises: Exercise[];
  /** schon als Treffer angezeigte Übungen – nicht nochmal vorschlagen */
  shownIds: Set<string>;
  onPick: (exerciseId: string) => void;
  onCreated: (exerciseId: string) => void;
}) {
  const [muscle, setMuscle] = useState<string>();
  const [editing, setEditing] = useState(false);
  const name = query.trim().replace(/\s+/g, ' ');
  if (name.length < 3) return null;
  if (exercises.some((e) => e.name.trim().toLowerCase() === name.toLowerCase())) return null;
  const guess = guessMuscle(name);
  const chosen = muscle ?? guess;
  const similar = similarExercises(name, exercises).filter((e) => !shownIds.has(e.id));
  const create = async (m = chosen) => {
    const ex = await save('exercises', newExerciseFrom(name, m));
    onCreated(ex.id);
  };
  const askMuscle = !chosen || editing;
  return (
    <div className="mt-3 rounded-2xl border border-dashed border-slate-700 p-3">
      {similar.length > 0 && (
        <div className="mb-3">
          <p className="mb-1.5 text-xs text-slate-500">{tr('Meintest du …?')}</p>
          <div className="flex flex-wrap gap-1.5">
            {similar.map((e) => (
              <Chip key={e.id} onClick={() => onPick(e.id)}>
                {trName(e.name)}
              </Chip>
            ))}
          </div>
        </div>
      )}
      {askMuscle ? (
        <>
          <p className="mb-1.5 text-sm">
            <span className="font-semibold">„{name}“</span> {tr('neu anlegen – welcher Muskel?')}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {MUSCLE_CHOICES.map((m) => (
              <Chip key={m} on={m === chosen} onClick={() => (editing ? (setMuscle(m), setEditing(false)) : create(m))}>
                {m}
              </Chip>
            ))}
          </div>
        </>
      ) : (
        <>
          <button type="button" onClick={() => create()} className="flex w-full items-center gap-2 text-left text-[15px] font-semibold">
            <Plus size={18} className="shrink-0" />
            <span>{tr('„{0}“ als neue Übung anlegen', [name])}</span>
          </button>
          <button type="button" onClick={() => setEditing(true)} className="ml-7 mt-0.5 flex items-center gap-1 text-xs text-slate-500" aria-label={tr('Muskel ändern')}>
            {chosen} <Pencil size={11} />
          </button>
        </>
      )}
    </div>
  );
}

/**
 * Sichtbarer Hinweis, solange noch nichts gesucht wurde: dass man eine fehlende Übung selbst anlegen kann.
 * Tippen setzt den Cursor ins Suchfeld; der Rest läuft über QuickCreate.
 */
export function CreateHint({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="mb-3 flex w-full items-center gap-3 rounded-2xl border border-dashed border-slate-700 px-3 py-2.5 text-left">
      <Plus size={18} className="shrink-0 text-slate-300" />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">{tr('Neue Übung anlegen')}</span>
        <span className="block text-xs text-slate-500">{tr('Nicht dabei? Namen oben eintippen – HopTrack legt sie an.')}</span>
      </span>
    </button>
  );
}
