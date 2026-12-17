/**
 * Profil → Daten: Trainings aus Hevy oder Strong übernehmen (CSV-Export der App).
 */
import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { tr } from '../../i18n';
import { Button, Modal } from '../../components/ui';
import { myGyms } from '../../local/queries';
import { readExternalCsv, type ExternalFile } from '../../import/externalCsv';
import { importExternal } from '../../import/applyImport';

export function ExternalImport() {
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState<string | null>(null);
  const [pounds, setPounds] = useState(false);
  const [gymId, setGymId] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const gyms = useLiveQuery(myGyms, []) ?? [];

  let file: ExternalFile | undefined;
  let error = '';
  if (text !== null) {
    try {
      file = readExternalCsv(text, { pounds });
    } catch {
      error = tr('Diese Datei kenne ich nicht. Exportiere deine Trainings in Hevy oder Strong als CSV-Datei (jeweils in den Einstellungen) und wähle diese Datei aus.');
    }
  }
  const exerciseCount = new Set(file?.workouts.flatMap((w) => w.exercises.map((e) => e.name))).size;
  const chosenGym = gymId || gyms[0]?.id || '';

  const close = () => {
    setText(null);
    setPounds(false);
  };
  const run = async () => {
    if (!file || !chosenGym) return;
    setBusy(true);
    try {
      const r = await importExternal(file, chosenGym);
      setMsg(
        [
          tr('✓ {0} Trainings mit {1} Sets übernommen.', [r.workouts, r.sets]),
          r.skipped ? tr('{0} waren schon da.', [r.skipped]) : '',
          r.custom.length ? tr('Als eigene Übung angelegt: {0}.', [r.custom.slice(0, 6).join(', ') + (r.custom.length > 6 ? ' …' : '')]) : '',
        ]
          .filter(Boolean)
          .join(' '),
      );
      close();
    } catch (e) {
      setMsg(tr('Fehler: {0}', [(e as Error).message]));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button variant="secondary" className="w-full" onClick={() => input.current?.click()}>
        {tr('Aus Hevy oder Strong übernehmen')}
      </Button>
      <input
        ref={input}
        type="file"
        accept=".csv,text/csv,text/plain"
        className="hidden"
        data-testid="external-input"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) {
            setMsg('');
            setText(await f.text());
          }
        }}
      />
      {msg && <p className="text-sm text-slate-300">{msg}</p>}

      <Modal open={text !== null} onClose={close} title={file?.source === 'strong' ? tr('Aus Strong übernehmen') : file ? tr('Aus Hevy übernehmen') : tr('Import')}>
        {error ? (
          <p className="text-sm text-slate-300">{error}</p>
        ) : file ? (
          <div className="space-y-4 text-sm">
            <p className="text-slate-300">
              {tr('{0} Trainings mit {1} verschiedenen Übungen gefunden. Bekannte Übungen werden dem Katalog zugeordnet, alle anderen als eigene Übung angelegt.', [
                file.workouts.length,
                exerciseCount,
              ])}
            </p>
            {!file.unitKnown && (
              <label className="flex items-center justify-between gap-3">
                <span>{tr('Gewichte in der Datei')}</span>
                <select className="input max-w-36" value={pounds ? 'lbs' : 'kg'} onChange={(e) => setPounds(e.target.value === 'lbs')}>
                  <option value="kg">kg</option>
                  <option value="lbs">lbs</option>
                </select>
              </label>
            )}
            {gyms.length ? (
              <label className="block space-y-1">
                <span>{tr('Welchem Gym sollen die Trainings zugeordnet werden?')}</span>
                <select className="input w-full" value={chosenGym} onChange={(e) => setGymId(e.target.value)}>
                  {gyms.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="text-amber-300">{tr('Füge zuerst unter „Plan“ ein Gym hinzu – die Trainings brauchen ein Gym.')}</p>
            )}
            <p className="text-xs text-slate-500">
              {tr('Die Sets hängen an keinem bestimmten Gerät: Sie zählen für Fortschritt und Verlauf. Gewichtsvorschläge an Maschinen entstehen ab deinem ersten Training dort.')}
            </p>
            <Button className="w-full" disabled={busy || !chosenGym || !file.workouts.length} onClick={run}>
              {busy ? tr('Wird übernommen …') : tr('{0} Trainings übernehmen', [file.workouts.length])}
            </Button>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
