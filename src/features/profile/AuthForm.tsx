import { tr } from '../../i18n';
/**
 * Anmelden / Konto erstellen – im Profil und als erster Schritt der Einrichtung.
 * Muss die E-Mail bestätigt werden, wird der Code aus der Mail direkt hier eingegeben (kein Wechsel nach Safari).
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui';
import { NotConfirmedError, requestPasswordReset, resendSignupCode, signInWithPassword, signUpWithPassword, verifySignupCode } from '../../sync/useSync';

/** Passwort-Mail braucht eigenes SMTP in Supabase (sonst kommen Mails nur bei Team-Adressen an). Danach auf true. */
const PASSWORD_RESET = false;

export function AuthForm({
  signupFirst = false,
  onDone,
  onModeChange,
}: {
  /** „Konto erstellen“ als Hauptknopf (Einrichtung) */ signupFirst?: boolean;
  onDone?: () => void;
  /** z. B. für die Überschrift: Registrieren oder Anmelden */
  onModeChange?: (m: 'signup' | 'signin') => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'signup' | 'signin'>(signupFirst ? 'signup' : 'signin');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [codeFor, setCodeFor] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [resent, setResent] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const valid = /\S+@\S+\.\S+/.test(email) && password.length >= 6;
  const run = async (f: () => Promise<void>) => {
    setErr('');
    setBusy(true);
    try {
      await f();
    } catch (e) {
      if (e instanceof NotConfirmedError) setCodeFor(email.trim());
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const signIn = () =>
    run(async () => {
      await signInWithPassword(email.trim(), password);
      onDone?.();
    });
  const signUp = () =>
    run(async () => {
      if (!consent) throw new Error(tr('Bitte bestätige zuerst die Einwilligung unten.'));
      const needsConfirm = await signUpWithPassword(email.trim(), password);
      if (needsConfirm) setCodeFor(email.trim());
      else onDone?.();
    });

  if (codeFor)
    return (
      <div className="space-y-2">
        <p className="text-sm text-slate-300">{tr('Wir haben dir eine E-Mail an {0} geschickt. Gib den Code daraus hier ein:', [codeFor])}</p>
        <input
          className="input text-center text-2xl tracking-[0.3em] tabular-nums"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={10}
          placeholder="123456"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          autoFocus
        />
        <Button
          className="w-full"
          disabled={code.length < 6 || busy}
          onClick={() =>
            run(async () => {
              await verifySignupCode(codeFor, code);
              onDone?.();
            })
          }
        >
          {tr('Bestätigen')}
        </Button>
        {err && <p className="text-sm text-red-400">{err}</p>}
        <div className="flex justify-between gap-3 pt-1 text-sm text-slate-400">
          <button type="button" className="underline" onClick={() => (setCodeFor(null), setCode(''), setErr(''))}>
            {tr('Andere E-Mail')}
          </button>
          <button
            type="button"
            className="underline disabled:no-underline disabled:opacity-60"
            disabled={busy || resent}
            onClick={() =>
              run(async () => {
                await resendSignupCode(codeFor);
                setResent(true);
              })
            }
          >
            {resent ? tr('Neuer Code ist unterwegs') : tr('Code erneut senden')}
          </button>
        </div>
        <p className="text-xs text-slate-500">{tr('Steht in der Mail nur ein Link? Tippe darauf und melde dich danach hier mit E-Mail und Passwort an.')}</p>
      </div>
    );

  const signup = mode === 'signup';
  const switchMode = () => {
    const m = signup ? 'signin' : 'signup';
    setMode(m);
    setErr('');
    onModeChange?.(m);
  };
  return (
    <div className="space-y-2">
      <input className="input" type="email" autoComplete="email" placeholder="E-Mail" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input
        className="input"
        type="password"
        autoComplete={signup ? 'new-password' : 'current-password'}
        placeholder={signup ? tr('Passwort (mind. 6 Zeichen)') : tr('Passwort')}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      {signup && (
        <label className="flex items-start gap-2 py-1 text-xs text-slate-400">
          <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-white" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            {tr(
              'Ich willige ein, dass meine Trainings- und Körperdaten (z. B. Körpergewicht) in meinem Konto gespeichert werden. Widerruf jederzeit durch Löschen des Kontos. Details in den',
            )}{' '}
            <Link to="/rechtliches?s=datenschutz" className="underline">
              {tr('Datenschutzhinweisen')}
            </Link>
            .
          </span>
        </label>
      )}
      <Button className="w-full" disabled={!valid || busy || (signup && !consent)} onClick={signup ? signUp : signIn}>
        {signup ? tr('Konto erstellen') : tr('Anmelden')}
      </Button>
      {err && <p className="text-sm text-red-400">{err}</p>}
      <button type="button" className="w-full pt-1 text-center text-sm text-slate-400 underline" onClick={switchMode}>
        {signup ? tr('Ich habe schon ein Konto') : tr('Neu hier? Konto erstellen')}
      </button>
      {!signup && PASSWORD_RESET && (
        <button
          type="button"
          className="w-full pt-1 text-center text-sm text-slate-400 underline disabled:no-underline disabled:opacity-60"
          disabled={busy}
          onClick={() => {
            if (!/\S+@\S+\.\S+/.test(email)) return setErr(tr('Gib oben deine E-Mail ein, dann schicken wir dir einen Link.'));
            run(async () => {
              await requestPasswordReset(email.trim());
              setResetSent(true);
            });
          }}
        >
          {tr('Passwort vergessen?')}
        </button>
      )}
      {resetSent && (
        <p className="text-sm text-emerald-300">
          {tr(
            'Falls es ein Konto mit dieser E-Mail gibt, ist ein Link unterwegs. Tippe darauf (öffnet sich im Browser, das ist okay), lege ein neues Passwort fest und melde dich dann hier an.',
          )}
        </p>
      )}
    </div>
  );
}
