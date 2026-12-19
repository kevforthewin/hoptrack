import { tr, trName } from '../../i18n';
/**
 * „Gibt's hier nicht – andere Übung“: Plan-Übung in diesem Gym ersetzen.
 * Vorschläge oben (ähnliche Übungen, mit Hinweis, ob es hier ein Gerät gibt), darunter alle Übungen.
 * Standard: für dieses Gym merken – beim nächsten Training hier steht der Ersatz direkt da. Abwählbar für „nur heute“.
 */
import { useState } from 'react';
import { ArrowLeftRight, Check, ChevronDown, RotateCcw } from 'lucide-react';
import { Button, Modal } from '../../components/ui';
import { ExerciseBrowser } from '../../components/ExerciseBrowser';
import { isCardioExercise, type Exercise } from '../../model/types';

export interface ReplaceOption {
  exercise: Exercise;
  /** z. B. „Gerät hier“, „Freihantel“, „zuletzt hier“ */
  note?: string;
}

export function ReplaceExerciseModal({
  planned,
  current,
  gymName,
  options,
  all,
  taken,
  onPick,
  onReset,
  onClose,
  noRemember,
}: {
  /** Übung laut Plan */
  planned: Exercise;
  /** heute gezeigte Übung (Ersatz oder Plan-Übung) */
  current: Exercise;
  gymName: string;
  options: ReplaceOption[];
  all: Exercise[];
  /** Übungen, die heute schon drankommen – nicht nochmal anbieten */
  taken: Set<string>;
  onPick: (exerciseId: string, remember: boolean) => void;
  onReset: () => void;
  onClose: () => void;
  /** unterwegs: Ersatz gilt nur heute (kein Gym zum Merken) */
  noRemember?: boolean;
}) {
  const [remember, setRemember] = useState(!noRemember);
  const [browse, setBrowse] = useState(false);
  const pick = (id: string) => {
    onPick(id, remember);
    onClose();
  };
  const offer = options.filter((o) => o.exercise.id !== current.id && !taken.has(o.exercise.id));
  return (
    <Modal open onClose={onClose} title={tr('Statt {0}', [trName(planned.name)])}>
      {current.id !== planned.id && (
        <Button
          variant="secondary"
          className="mb-3 w-full"
          onClick={() => {
            onReset();
            onClose();
          }}
        >
          <RotateCcw size={16} /> {tr('Zurück zu {0}', [trName(planned.name)])}
        </Button>
      )}
      {offer.length > 0 && (
        <ul className="divide-y divide-slate-800 rounded-2xl bg-slate-800/50">
          {offer.map((o) => (
            <li key={o.exercise.id}>
              <button type="button" className="flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => pick(o.exercise.id)}>
                <ArrowLeftRight size={16} className="shrink-0 text-slate-500" />
                <span className="min-w-0 flex-1 font-medium">{trName(o.exercise.name)}</span>
                {o.note && <span className="shrink-0 text-xs text-slate-500">{o.note}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        className="mt-2 flex w-full items-center justify-center gap-1.5 py-2.5 text-sm font-semibold text-slate-400"
        onClick={() => setBrowse(!browse)}
        aria-expanded={browse}
      >
        {offer.length ? tr('Andere Übung suchen') : tr('Übung suchen')} <ChevronDown size={16} className={`transition-transform ${browse ? 'rotate-180' : ''}`} />
      </button>
      {browse && (
        <ExerciseBrowser
          exercises={all.filter((e) => !isCardioExercise(e) && e.id !== current.id && !taken.has(e.id))}
          prefer={planned.split}
          multi={false}
          isOn={() => false}
          onToggle={pick}
          create
        />
      )}
      {!noRemember && (
        <button
          type="button"
          role="switch"
          aria-checked={remember}
          className="mt-3 flex w-full items-center gap-3 rounded-2xl bg-slate-800/60 px-4 py-3 text-left text-sm"
          onClick={() => setRemember(!remember)}
        >
          <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${remember ? 'bg-white text-black' : 'border border-slate-600'}`}>
            {remember && <Check size={14} strokeWidth={3} />}
          </span>
          <span className="flex-1">
            {tr('Für {0} merken', [gymName])}
            <span className="block text-xs text-slate-500">{remember ? tr('Beim nächsten Training hier steht der Ersatz direkt da.') : tr('Nur für heute.')}</span>
          </span>
        </button>
      )}
    </Modal>
  );
}
