import { tr } from '../../i18n';
/** Wird angezeigt, wenn die App über den „Passwort zurücksetzen“-Link aus der Mail geöffnet wurde */
import { useState } from 'react';
import { Button, Card } from '../../components/ui';
import { recoveryFromUrl } from '../../sync/supabase';
import { setNewPassword } from '../../sync/useSync';

export function PasswordRecovery() {
  const [open, setOpen] = useState(!!recoveryFromUrl);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  if (!open || !recoveryFromUrl) return null;
  const r = recoveryFromUrl;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4">
      <Card className="w-full max-w-sm space-y-3">
        <h2 className="text-lg font-semibold">{tr('Neues Passwort')}</h2>
        {'error' in r ? (
          <p className="text-sm text-slate-300">
            {r.error === 'expired' ? tr('Der Link ist abgelaufen oder wurde schon benutzt. Fordere unter Profil → „Passwort vergessen?“ einfach einen neuen an.') : r.error}
          </p>
        ) : done ? (
          <p className="text-sm text-goal-light">{tr('Passwort geändert. Melde dich jetzt in HopTrack mit deiner E-Mail und dem neuen Passwort an.')}</p>
        ) : (
          <>
            <input
              className="input"
              type="password"
              autoComplete="new-password"
              placeholder={tr('Neues Passwort (mind. 6 Zeichen)')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Button
              className="w-full"
              disabled={password.length < 6 || busy}
              onClick={async () => {
                setErr('');
                setBusy(true);
                try {
                  await setNewPassword(r.accessToken, r.refreshToken, password);
                  setDone(true);
                } catch (e) {
                  setErr((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {tr('Passwort speichern')}
            </Button>
            {err && <p className="text-sm text-red-400">{err}</p>}
          </>
        )}
        {('error' in r || done) && (
          <Button variant="secondary" className="w-full" onClick={() => setOpen(false)}>
            {done ? tr('Zur Anmeldung') : tr('Schließen')}
          </Button>
        )}
      </Card>
    </div>
  );
}
