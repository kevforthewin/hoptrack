import { CloudOff, TriangleAlert, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSyncStore } from '../../sync/useSync';

const STYLE: Record<string, [string, string, LucideIcon]> = {
  offline: ['Offline', 'text-amber-400', CloudOff],
  error: ['Sync-Fehler', 'text-red-400', TriangleAlert],
};

export function SyncBadge() {
  const { state, auth } = useSyncStore();
  const s = state !== 'local' && !auth ? 'local' : state;
  // nur melden, wenn etwas nicht stimmt (offline, Fehler) – „läuft“ braucht keinen Hinweis
  if (s !== 'offline' && s !== 'error') return null;
  const [label, cls, Icon] = STYLE[s];
  return (
    <Link to="/profile" className={`flex items-center gap-1 text-xs font-semibold ${cls}`}>
      <Icon size={14} strokeWidth={2} />
      {label}
    </Link>
  );
}
