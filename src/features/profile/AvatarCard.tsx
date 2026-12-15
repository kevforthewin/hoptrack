import { useRef, useState } from 'react';
import { UserRound } from 'lucide-react';
import { tr } from '../../i18n';
import { Card } from '../../components/ui';
import { removeAvatar, setAvatarFromFile, useAvatar } from '../../local/avatar';

/** Profilbild wählen/entfernen – Tipp aufs Bild öffnet die Fotoauswahl */
export function AvatarCard() {
  const avatar = useAvatar();
  const input = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState(false);
  const pick = () => input.current?.click();
  return (
    <Card className="flex items-center gap-4">
      <button
        type="button"
        onClick={pick}
        aria-label={tr('Profilbild wählen')}
        className="h-16 w-16 shrink-0 overflow-hidden rounded-full bg-slate-800 text-slate-400 active:scale-95"
      >
        {avatar ? <img src={avatar} alt={tr('Profilbild')} className="h-full w-full object-cover" /> : <UserRound size={30} className="mx-auto" />}
      </button>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{tr('Profilbild')}</p>
        {err ? <p className="text-sm text-red-400">{tr('Bild konnte nicht geladen werden.')}</p> : <p className="text-sm text-slate-500">{tr('Bleibt nur auf diesem Gerät.')}</p>}
        <div className="mt-1 flex gap-4 text-sm font-semibold">
          <button type="button" className="text-orange-400" onClick={pick}>
            {avatar ? tr('Ändern') : tr('Foto wählen')}
          </button>
          {avatar && (
            <button type="button" className="text-slate-400" onClick={() => removeAvatar()}>
              {tr('Entfernen')}
            </button>
          )}
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        data-testid="avatar-input"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setErr(false);
          await setAvatarFromFile(f).catch(() => setErr(true));
        }}
      />
    </Card>
  );
}
