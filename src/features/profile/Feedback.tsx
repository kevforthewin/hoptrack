import { tr } from '../../i18n';
import { useState } from 'react';
import { Button } from '../../components/ui';
import { supabase } from '../../sync/supabase';
import { useSyncStore } from '../../sync/useSync';

/**
 * Feedback senden. Mit Supabase landet es in der Tabelle `feedback` (mit Konto unter der eigenen ID,
 * ohne Konto anonym). Ohne Server wird der Text über das Teilen-Menü verschickt bzw. kopiert.
 */
export function Feedback() {
  const { auth } = useSyncStore();
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'copied' | 'error'>('idle');
  const [err, setErr] = useState('');

  const send = async () => {
    const message = text.trim();
    setState('sending');
    if (supabase) {
      const { error } = await supabase.from('feedback').insert({
        user_id: auth ? auth.user.id : null,
        email: auth?.user.email ?? null,
        message,
        app_version: __APP_VERSION__,
        user_agent: navigator.userAgent,
      });
      if (error) {
        setErr(error.message);
        setState('error');
      } else {
        setText('');
        setState('sent');
      }
      return;
    }
    const body = `${message}\n\n– HopTrack ${__APP_VERSION__} · ${navigator.userAgent}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: tr('Feedback zu HopTrack'), text: body });
        setText('');
        setState('sent');
      } else {
        await navigator.clipboard.writeText(body);
        setState('copied');
      }
    } catch {
      setState('idle');
    }
  };

  return (
    <div className="space-y-2">
      {state === 'sent' ? (
        <p className="text-sm text-emerald-400">{supabase ? tr('Danke! Dein Feedback ist angekommen.') : tr('Danke! Dein Feedback ist unterwegs.')}</p>
      ) : (
        <>
          <textarea
            className="input"
            rows={3}
            placeholder={tr('Was fehlt dir, was nervt, welches Gerät sieht falsch aus?')}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={5000}
          />
          <Button className="w-full" disabled={!text.trim() || state === 'sending'} onClick={send}>
            {state === 'sending' ? tr('Sende …') : supabase ? tr('Senden') : tr('Senden über …')}
          </Button>
          {supabase && (
            <p className="text-xs text-slate-500">
              {tr('{0}Bitte keine Gesundheitsdaten oder Daten anderer Personen eintragen.', [auth ? tr('Deine E-Mail wird mitgeschickt, damit wir antworten können. ') : ''])}
            </p>
          )}
          {!supabase && state !== 'copied' && (
            <p className="text-xs text-slate-500">{tr('Öffnet das Teilen-Menü – schick es per Mail oder Messenger. App-Version wird angehängt.')}</p>
          )}
          {state === 'copied' && <p className="text-sm text-emerald-400">{tr('Text kopiert – füg ihn in eine Mail oder Nachricht ein.')}</p>}
          {state === 'error' && <p className="text-sm text-red-400">{tr('Fehler: {0}', [err])}</p>}
        </>
      )}
    </div>
  );
}
