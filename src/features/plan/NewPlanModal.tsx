import { tr } from '../../i18n';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Modal } from '../../components/ui';
import { all, save } from '../../local/db';

/** Neuer Plan: Vorschlag (gleicher Weg wie die Einrichtung, mit deinen gemerkten Antworten), leer oder geteilt */
export function NewPlanModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const nav = useNavigate();
  const empty = async () => {
    // Name lässt sich im Plan über „Name ändern“ anpassen
    const plan = await save('plans', { name: tr('Mein Plan'), order: (await all('plans')).length });
    onClose();
    nav(`/plan/${plan.id}`);
  };
  return (
    <Modal open={open} onClose={onClose} title={tr('Neuer Plan')}>
      <p className="mb-3 text-sm text-slate-400">{tr('HopTrack stellt dir einen Plan zusammen, passend zu Ziel, Zeit und Gym.')}</p>
      <div className="space-y-2">
        <Button className="w-full" onClick={() => (onClose(), nav('/setup', { state: { again: true } }))}>
          {tr('Vorschlag für mich')}
        </Button>
        <Button variant="secondary" className="w-full" onClick={empty}>
          {tr('Eigenen Plan erstellen')}
        </Button>
        <PastePlan onDone={onClose} />
      </div>
    </Modal>
  );
}

/**
 * Geteilten Plan per Link einfügen – nötig in der installierten App (Home-Bildschirm), die auf dem iPhone
 * einen eigenen Speicher hat: ein in Safari geöffneter Link landet sonst nicht in der App.
 */
function PastePlan({ onDone }: { onDone: () => void }) {
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const go = (raw: string) => {
    const m = raw.match(/[?&]d=([A-Za-z0-9_-]+)/);
    if (!m) return setErr(tr('Das ist kein Plan-Link.'));
    onDone();
    nav(`/plan-import?d=${m[1]}`);
  };
  if (!open)
    return (
      <Button variant="secondary" className="w-full" onClick={() => setOpen(true)}>
        {tr('Geteilten Plan einfügen')}
      </Button>
    );
  return (
    <div className="space-y-2 rounded-2xl bg-slate-800/60 p-3">
      <p className="text-sm text-slate-300">{tr('Plan-Link einfügen, den dir jemand geschickt hat:')}</p>
      <textarea className="input" rows={3} value={text} onChange={(e) => (setText(e.target.value), setErr(''))} placeholder="https://…/#/plan-import?d=…" />
      {err && <p className="text-sm text-red-400">{err}</p>}
      <div className="flex gap-2">
        <Button
          variant="secondary"
          className="flex-1"
          onClick={async () => {
            try {
              const t = await navigator.clipboard.readText();
              setText(t);
              go(t);
            } catch {
              setErr(tr('Einfügen nicht erlaubt – bitte lange ins Feld tippen und „Einsetzen“ wählen.'));
            }
          }}
        >
          {tr('Aus Zwischenablage')}
        </Button>
        <Button className="flex-1" disabled={!text.trim()} onClick={() => go(text)}>
          {tr('Übernehmen')}
        </Button>
      </div>
    </div>
  );
}
