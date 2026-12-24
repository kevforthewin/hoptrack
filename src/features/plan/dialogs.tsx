import { tr } from '../../i18n';
import { useState } from 'react';
import { ArrowDownUp, ArrowLeft, ArrowRight } from 'lucide-react';
import { Button, Modal } from '../../components/ui';
import type { PlanDay } from '../../model/types';

const DAY_NAMES = ['Push', 'Pull', 'Legs', 'Upper', 'Lower', tr('Full Body')];

/** Trainingstag anlegen oder bearbeiten (Name, Reihenfolge, löschen) */
export function DayDialog({
  day,
  index,
  count,
  onClose,
  onSave,
  onMove,
  onSort,
  onDelete,
}: {
  day?: PlanDay;
  index: number;
  count: number;
  onClose: () => void;
  onSave: (name: string) => void;
  onMove?: (dir: -1 | 1) => void;
  onSort?: () => void;
  onDelete?: () => void;
}) {
  const [name, setName] = useState(day?.name ?? '');
  return (
    <Modal open onClose={onClose} title={day ? tr('Trainingstag') : tr('Neuer Trainingstag')}>
      <label className="block">
        <span className="label">{tr('Name')}</span>
        <input className="input" value={name} autoFocus={!day} placeholder="z. B. Push" onChange={(e) => setName(e.target.value)} />
      </label>
      {!day && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {DAY_NAMES.map((n) => (
            <button key={n} type="button" className={`chip px-3 py-1 text-sm ${name === n ? 'bg-white text-black' : 'bg-slate-800 text-slate-300'}`} onClick={() => setName(n)}>
              {n}
            </button>
          ))}
        </div>
      )}
      <Button className="mt-4 w-full" disabled={!name.trim()} onClick={() => onSave(name.trim())}>
        {day ? tr('Speichern') : tr('Anlegen und Übungen wählen')}
      </Button>
      {day && (
        <div className="mt-3 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" disabled={index <= 0} onClick={() => onMove?.(-1)}>
              <ArrowLeft size={16} /> {tr('Nach vorn')}
            </Button>
            <Button variant="secondary" disabled={index >= count - 1} onClick={() => onMove?.(1)}>
              <ArrowRight size={16} /> {tr('Nach hinten')}
            </Button>
          </div>
          <Button variant="secondary" className="w-full" onClick={onSort}>
            <ArrowDownUp size={16} /> {tr('Übungen automatisch ordnen')}
          </Button>
          <Button variant="ghost" className="w-full text-red-400" onClick={onDelete}>
            {tr('Tag löschen')}
          </Button>
        </div>
      )}
    </Modal>
  );
}

export function NameDialog({ title, initial, onClose, onSave }: { title: string; initial: string; onClose: () => void; onSave: (name: string) => void }) {
  const [name, setName] = useState(initial);
  return (
    <Modal open onClose={onClose} title={title}>
      <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
      <Button className="mt-4 w-full" disabled={!name.trim()} onClick={() => onSave(name.trim())}>
        {tr('Speichern')}
      </Button>
    </Modal>
  );
}
