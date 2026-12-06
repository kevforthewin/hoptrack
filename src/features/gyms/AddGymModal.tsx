import { tr } from '../../i18n';
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { Button, Field, Modal } from '../../components/ui';
import { save } from '../../local/db';
import { addMyGym, searchGyms } from '../../local/queries';
import { db } from '../../local/db';

export function AddGymModal({ open, onClose, stay }: { open: boolean; onClose: () => void; /** nach dem Hinzufügen nicht zur Gym-Seite wechseln */ stay?: boolean }) {
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: '', chain: '', city: '', address: '' });
  const mine = useLiveQuery(async () => new Set((await db.userGyms.toArray()).filter((l) => !l.deletedAt).map((l) => l.gymId)), []);
  const results = useLiveQuery(() => searchGyms(q), [q]);

  const take = async (id: string) => {
    await addMyGym(id);
    onClose();
    if (!stay) nav(`/gyms/${id}`);
  };
  const create = async () => {
    const g = await save('gyms', {
      name: form.name.trim(),
      chain: form.chain.trim() || undefined,
      city: form.city.trim() || undefined,
      address: form.address.trim() || undefined,
    });
    await take(g.id);
    setForm({ name: '', chain: '', city: '', address: '' });
    setCreating(false);
  };

  return (
    <Modal tall open={open} onClose={onClose} title={tr('Gym hinzufügen')}>
      {!creating ? (
        <div className="space-y-3">
          <input className="input" placeholder={tr('Suchen: Name, Kette, Stadtteil – z. B. „fitness first nippes“')} value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
          {q.trim() && (
            // Anlegen direkt unter der Suche – am Listenende verdeckt es sonst die Tastatur
            <button
              type="button"
              className="flex w-full items-center gap-2 rounded-2xl bg-slate-800 px-4 py-3 text-left text-sm font-semibold"
              onClick={() => {
                setForm((f) => ({ ...f, name: q.trim() }));
                setCreating(true);
              }}
            >
              <span className="text-emerald-400">+</span> {tr('„{0}“ als neues Gym anlegen', [q.trim()])}
            </button>
          )}
          <ul className="divide-y divide-slate-800">
            {results?.map((g) => (
              <li key={g.id}>
                <button type="button" className="flex w-full items-center justify-between gap-3 py-2.5 text-left" disabled={mine?.has(g.id)} onClick={() => take(g.id)}>
                  <span className="min-w-0">
                    <span className="block truncate">{g.name}</span>
                    <span className="block truncate text-xs text-slate-500">{[g.district ?? g.city, g.address].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="shrink-0 text-sm text-emerald-400">{mine?.has(g.id) ? '✓ dabei' : tr('Übernehmen')}</span>
                </button>
              </li>
            ))}
          </ul>
          {results?.length === 0 && <p className="text-sm text-slate-500">{tr('Nichts gefunden.')}</p>}
          <Button
            variant="secondary"
            className="w-full"
            onClick={() => {
              setForm((f) => ({ ...f, name: q }));
              setCreating(true);
            }}
          >
            {tr('Neues Gym anlegen')}
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          <Field label={tr('Name')}>
            <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="z. B. McFit Berlin-Mitte" />
          </Field>
          <Field label={tr('Kette (optional)')}>
            <input className="input" value={form.chain} onChange={(e) => setForm({ ...form, chain: e.target.value })} placeholder="z. B. McFit" />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label={tr('Stadt')}>
              <input className="input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </Field>
            <Field label={tr('Straße (optional)')}>
              <input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </Field>
          </div>
          <p className="text-xs text-slate-500">
            {tr(
              'Gyms sind für alle Nutzer sichtbar (ohne deinen Namen), damit andere die Geräteliste übernehmen können. Trag hier keine Privatadresse ein – deine Trainings bleiben privat.',
            )}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setCreating(false)}>
              {tr('Zurück')}
            </Button>
            <Button className="flex-1" disabled={!form.name.trim()} onClick={create}>
              {tr('Anlegen')}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
