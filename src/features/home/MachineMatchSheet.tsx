import { tn, tr, trName } from '../../i18n';
/**
 * Machine Matching beim ersten Training in einem Gym: einmal gesammelt fragen, welche Geräte gleich sind wie im anderen Gym –
 * statt einzeln auf jeder Übungskarte mitten im Training. „Match“ übernimmt die Gewichte von dort, „Neu“ zeigt sie nur als Orientierung.
 */
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link2 } from 'lucide-react';
import { Button, Modal } from '../../components/ui';
import { TechnikTile } from '../../components/Technik';
import { splitSide } from '../../domain/exerciseDefaults';
import { shortGymName } from '../../domain/gymName';
import { fmtNumber } from '../../domain/units';
import { all } from '../../local/db';
import type { MatchCandidate } from '../../local/queries';

export function MachineMatchSheet({
  gymName,
  candidates,
  onClose,
  onDone,
  onLater,
}: {
  gymName: string;
  candidates: MatchCandidate[] | null;
  onClose: () => void;
  onDone: (decisions: { exerciseId: string; same: boolean }[]) => void;
  onLater: () => void;
}) {
  const data = useLiveQuery(async () => ({ exercises: await all('exercises'), gyms: await all('gyms') }), []);
  const [same, setSame] = useState<Record<string, boolean>>({});
  // neue Kandidaten: standardmäßig „gleich“ (häufigster Fall: Ketten-Studios mit denselben Geräten)
  useEffect(() => setSame(Object.fromEntries((candidates ?? []).map((c) => [c.exerciseId, true]))), [candidates]);
  const list = candidates ?? [];
  const gymOf = (id: string) => {
    const g = data?.gyms.find((x) => x.id === id);
    return g ? shortGymName(g) : tr('anderes Gym');
  };
  const from = [...new Set(list.map((c) => gymOf(c.fromGymId)))];
  const count = list.filter((c) => same[c.exerciseId]).length;
  const fmtLast = (c: MatchCandidate) => (c.last.weightKg !== undefined ? `${fmtNumber(c.last.weightKg)} kg${c.last.reps ? ` × ${c.last.reps}` : ''}` : '–');

  return (
    <Modal open={!!candidates} onClose={onClose} title={tr('Neu im {0}', [gymName])}>
      <div data-testid="machine-match">
        <p className="-mt-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-orange-400">
          <Link2 size={14} /> Machine Matching
        </p>
        <p className="mt-1.5 text-sm text-slate-400">
          {tn(list.length, 'Eine deiner Übungen kennt HopTrack aus {1}.', '{0} deiner Übungen kennt HopTrack aus {1}.', [from.join(', ')])}{' '}
          {tr('Steht hier dieselbe Maschine? Dann tippe auf Match und starte mit deinen Gewichten von dort.')}
        </p>
        <ul className="mt-2 divide-y divide-slate-800">
          {list.map((c) => {
            const ex = data?.exercises.find((e) => e.id === c.exerciseId);
            const on = !!same[c.exerciseId];
            return (
              <li key={c.exerciseId} className="flex items-center gap-3 py-2.5">
                {ex && <TechnikTile exercise={ex} size="sm" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold leading-tight">{trName(splitSide(c.name).base)}</p>
                  <p className="truncate text-xs text-slate-500">
                    {gymOf(c.fromGymId)}: {fmtLast(c)}
                  </p>
                </div>
                <div className="flex shrink-0 rounded-full bg-slate-800 p-0.5 text-xs font-semibold" role="radiogroup" aria-label={trName(c.name)}>
                  {[true, false].map((v) => (
                    <button
                      key={String(v)}
                      type="button"
                      role="radio"
                      aria-checked={on === v}
                      onClick={() => setSame((s) => ({ ...s, [c.exerciseId]: v }))}
                      className={`rounded-full px-2.5 py-1.5 ${on === v ? (v ? 'bg-emerald-500 text-black' : 'bg-slate-600 text-white') : 'text-slate-400'}`}
                    >
                      {v ? 'Match' : tr('Neu')}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
        <Button className="mt-3 w-full" onClick={() => onDone(list.map((c) => ({ exerciseId: c.exerciseId, same: !!same[c.exerciseId] })))}>
          {count ? tn(count, '{0} Gerät matchen', '{0} Geräte matchen') : tr('Weiter ohne Match')}
        </Button>
        <button type="button" className="mt-1 w-full py-2.5 text-sm font-semibold text-slate-400" onClick={onLater}>
          {tr('Später im Training entscheiden')}
        </button>
        <p className="text-center text-xs text-slate-500">{tr('„Neu“: Gewicht von dort nur als Orientierung. Jederzeit änderbar.')}</p>
      </div>
    </Modal>
  );
}
