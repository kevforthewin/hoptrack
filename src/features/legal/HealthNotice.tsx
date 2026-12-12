import { tr } from '../../i18n';
/** Einmaliger Gesundheitshinweis auf der Startseite, bis er bestätigt wurde */
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { getMeta, setMeta } from '../../local/db';

export function HealthNotice() {
  const ack = useLiveQuery(async () => (await getMeta<boolean>('healthAck')) ?? false, []);
  if (ack !== false) return null;
  return (
    <div className="mb-4 flex items-center gap-3 rounded-card bg-slate-900 px-4 py-3 text-sm">
      <p className="flex-1 text-slate-400">
        {tr('HopTrack ersetzt keine ärztliche Beratung. Steigere vorsichtig und brich bei Schmerzen ab.')}{' '}
        <Link to="/rechtliches?s=gesundheit" className="text-slate-200 underline underline-offset-2">
          {tr('Mehr dazu')}
        </Link>
      </p>
      <button type="button" className="shrink-0 font-semibold text-white" onClick={() => setMeta('healthAck', true)}>
        {tr('Verstanden')}
      </button>
    </div>
  );
}
