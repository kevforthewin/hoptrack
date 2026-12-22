import { tr } from '../../i18n';
import { Modal } from '../../components/ui';
import { patch, remove } from '../../local/db';
import type { SetEntry } from '../../model/types';

type SetKind = 'normal' | 'warmup' | 'drop' | 'failure';
const SET_KINDS: { id: SetKind; label: string; short?: string }[] = [
  { id: 'normal', label: tr('Normal') },
  { id: 'warmup', label: tr('Aufwärmen'), short: 'W' },
  { id: 'drop', label: tr('Drop-Set'), short: 'D' },
  { id: 'failure', label: tr('Bis Versagen'), short: 'F' },
];
const kindOf = (s: SetEntry): SetKind => (s.isWarmup ? 'warmup' : (s.setType ?? 'normal'));

/** Optionen eines gespeicherten Sets: Satzart, wieder werten, löschen */
export function SetMenu({ set, onClose }: { set: SetEntry | null; onClose: () => void }) {
  return (
    <Modal open={!!set} onClose={onClose} title={tr('Set')}>
      {set && (
        <div className="space-y-2 text-sm">
          <p className="label">{tr('Satzart')}</p>
          <div className="grid grid-cols-2 gap-2">
            {SET_KINDS.map((k) => (
              <button
                key={k.id}
                type="button"
                className={`flex items-center justify-between rounded-2xl px-3 py-2.5 ${kindOf(set) === k.id ? 'bg-white text-black' : 'bg-slate-800'}`}
                onClick={async () => {
                  await patch('sets', set.id, { isWarmup: k.id === 'warmup', setType: k.id === 'drop' || k.id === 'failure' ? k.id : undefined });
                  onClose();
                }}
              >
                <span>{k.label}</span>
                {k.short && <span className="text-xs font-bold opacity-60">{k.short}</span>}
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-500">{tr('Warm-up-Sets zählen nicht mit. Drop-Sets und Sets bis zum Muskelversagen zählen normal und sind nur gekennzeichnet.')}</p>
          {/* alte Sätze mit „zählt nicht“ wieder werten (die Wertung selbst gibt es nicht mehr) */}
          {set.excluded && (
            <button
              type="button"
              className="w-full rounded-2xl bg-slate-800 px-4 py-3 font-semibold"
              onClick={async () => {
                await patch('sets', set.id, { excluded: false, excludeReason: undefined });
                onClose();
              }}
            >
              {tr('Set wieder werten')}
            </button>
          )}
          <button
            type="button"
            className="w-full rounded-2xl bg-red-500/15 px-4 py-3 font-semibold text-red-400"
            onClick={async () => {
              await remove('sets', set.id);
              onClose();
            }}
          >
            {tr('Set löschen')}
          </button>
        </div>
      )}
    </Modal>
  );
}
