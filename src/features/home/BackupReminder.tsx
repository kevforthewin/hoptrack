import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { tr } from '../../i18n';
import { getMeta, LOCAL_USER } from '../../local/db';
import { backupDue, exportAll, snoozeBackup } from '../../local/backup';
import { getToggle } from '../../local/settings';
import { sessionsWithWork } from '../../local/plans';
import { hasDemo } from '../../demo/demoData';
import { cloudEnabled } from '../../sync/supabase';
import { useSyncStore } from '../../sync/useSync';

/**
 * Startseite: sanfte Erinnerung an eine Sicherung, solange die Trainings nur auf diesem Gerät liegen (abschaltbar im Profil).
 * „Angemeldet“ zählt schon, wenn das Gerät einem Konto gehört – nach längerer Pause dauert das Erneuern der Anmeldung
 * ein paar Sekunden (oder klappt offline gar nicht); in der Zeit soll keine Erinnerung aufblitzen.
 */
export function BackupReminder() {
  const signedIn = !!useSyncStore().auth;
  const due = useLiveQuery(async () => {
    const owner = await getMeta<string>('userId');
    return backupDue({
      on: await getToggle('backupReminder'),
      signedIn: signedIn || (!!owner && owner !== LOCAL_USER),
      demo: await hasDemo(),
      trainings: (await sessionsWithWork()).size,
      lastBackupAt: await getMeta<number>('lastBackupAt'),
      snoozedUntil: await getMeta<number>('backupSnoozedUntil'),
    });
  }, [signedIn]);
  if (!due) return null;
  return (
    <div className="mb-4 rounded-card bg-slate-900 px-4 py-3 text-sm" data-testid="backup-reminder">
      <p className="flex items-center gap-2 font-semibold">
        <ShieldCheck size={17} className="text-emerald-400" /> {tr('Sichere deine Trainings')}
      </p>
      <p className="mt-1 text-slate-400">
        {cloudEnabled
          ? tr('Ohne Konto liegen sie nur auf diesem Handy. Mit Konto werden sie automatisch gesichert – oder du speicherst eine Datei.')
          : tr('Sie liegen nur auf diesem Handy. Speichere ab und zu eine Sicherungsdatei.')}
      </p>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-semibold">
        {cloudEnabled && (
          <Link to="/profile" state={{ from: '/' }} className="text-orange-400">
            {tr('Konto anlegen')}
          </Link>
        )}
        <button type="button" className={cloudEnabled ? 'text-slate-200' : 'text-orange-400'} onClick={() => exportAll()}>
          {tr('Datei sichern')}
        </button>
        <button type="button" className="text-slate-500" onClick={() => snoozeBackup()}>
          {tr('Später')}
        </button>
      </div>
    </div>
  );
}
