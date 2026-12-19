import { langSetting, setLang, tr } from '../../i18n';
import { LOCALE } from '../../i18n';
import { askConfirm } from '../../components/confirm';
import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, Modal, PageHeader } from '../../components/ui';
import { ChevronDown } from 'lucide-react';
import { db, getMeta, setMeta } from '../../local/db';
import { REST_OPTIONS, restLabel, useRestSec } from '../session/RestTimer';
import { importBackupFile } from '../../import/applyImport';
import { cloudEnabled } from '../../sync/supabase';
import { deleteAccount, runSync, signOut, useSyncStore } from '../../sync/useSync';
import { AuthForm } from './AuthForm';
import { retryRejected } from '../../sync/engine';
import { Feedback } from './Feedback';
import { exportAll } from '../../local/backup';
import { setToggle, useToggle, type Toggle } from '../../local/settings';
import { askNotifyPermission } from '../../local/restNotify';
import { isNative } from '../../platform';
import { AvatarCard } from './AvatarCard';
import { ExternalImport } from './ExternalImport';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { PRIVACY_VERSION } from '../../legal/operator';
import { supabase } from '../../sync/supabase';
import { Duplicates } from '../gyms/Duplicates';
import { CleanupHint } from '../exercises/ExerciseCleanupPage';
import { Tour } from '../../demo/Tour';
import { hasDemo, loadDemo, removeDemo } from '../../demo/demoData';

export function ProfilePage() {
  const nav = useNavigate();
  const loc = useLocation();
  const from = (loc.state as { from?: string } | null)?.from;
  // Profil liegt oben rechts auf den Hauptseiten: zurück dorthin, sonst zum Training
  const back = () => nav(from ?? '/');
  const [msg, setMsg] = useState('');
  const [tour, setTour] = useState(false);
  const [feedback, setFeedback] = useState(false);
  // aus der Einrichtung („Schon Trainings in Hevy oder Strong?“): Daten-Bereich gleich offen
  const [dataOpen, setDataOpen] = useState((loc.state as { openData?: boolean } | null)?.openData === true);
  const demo = useLiveQuery(hasDemo, []);
  const hasOwnData = useLiveQuery(async () => (await db.sessions.count()) > 0, []);
  const file = useRef<HTMLInputElement>(null);
  // Mit Konto liegen die Daten in der Cloud – Wiederherstellen braucht nur, wer ohne Konto nutzt
  const signedIn = !!useSyncStore().auth;

  const onImport = async (f: File) => {
    try {
      setMsg(await importBackupFile(JSON.parse(await f.text())));
    } catch (e) {
      setMsg(tr('Fehler: {0}', [(e as Error).message]));
    }
  };

  return (
    <>
      <PageHeader title={tr('Profil')} back={back} />
      <div className="space-y-4">
        <AvatarCard />
        <Account />

        <Duplicates />
        <CleanupHint />

        <Card className="space-y-2">
          <h2 className="text-lg font-bold">{tr('Einstellungen')}</h2>
          <TrainingSettings />
          <label className="flex items-center justify-between gap-3 py-1 text-sm">
            <span>{tr('Sprache')}</span>
            <select className="input max-w-44" value={langSetting()} onChange={(e) => setLang(e.target.value as 'auto' | 'de' | 'en')}>
              <option value="auto">{tr('Automatisch')}</option>
              <option value="de">Deutsch</option>
              <option value="en">English</option>
            </select>
          </label>
        </Card>

        <Card className="space-y-2">
          <h2 className="text-lg font-bold">{tr('Hilfe')}</h2>
          <Button variant="secondary" className="w-full" onClick={() => setTour(true)}>
            {tr('Rundgang ansehen')}
          </Button>
          <Button variant="secondary" className="w-full" onClick={() => setFeedback(true)}>
            {tr('Feedback senden')}
          </Button>
          {(demo || !hasOwnData) && (
            <button
              type="button"
              className="w-full py-2 text-sm font-semibold text-slate-400"
              onClick={async () => (demo ? (await askConfirm(tr('Beispieldaten entfernen?'), { ok: tr('Entfernen') })) && removeDemo() : loadDemo())}
            >
              {demo ? tr('Beispieldaten entfernen') : tr('Beispieldaten laden')}
            </button>
          )}
        </Card>

        {/* selten gebraucht: eingeklappt */}
        <Card className="p-0">
          <button
            type="button"
            aria-expanded={dataOpen}
            onClick={() => setDataOpen(!dataOpen)}
            className="flex w-full items-center justify-between gap-2 p-4 text-left text-lg font-bold"
          >
            {tr('Daten & Sicherung')}
            <ChevronDown size={18} className={`text-slate-400 transition-transform duration-200 ${dataOpen ? 'rotate-180' : ''}`} />
          </button>
          {dataOpen && (
            <div className="animate-fade-in space-y-2 px-4 pb-4">
              {!signedIn && (
                <>
                  <Button variant="secondary" className="w-full" onClick={() => file.current?.click()}>
                    {tr('Sicherung wiederherstellen')}
                  </Button>
                  <p className="text-xs text-slate-500">{tr('Aus einer zuvor exportierten HopTrack-Datei. Vorhandene Daten bleiben erhalten.')}</p>
                </>
              )}
              <Button variant="secondary" className="w-full" onClick={() => exportAll()}>
                {tr('Alle Daten exportieren (JSON)')}
              </Button>
              <ExternalImport />
            </div>
          )}
          {msg && <p className="px-4 pb-4 text-sm text-slate-300">{msg}</p>}
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            className="hidden"
            data-testid="legacy-input"
            onChange={(e) => {
              if (e.target.files?.[0]) onImport(e.target.files[0]);
              e.target.value = '';
            }}
          />
        </Card>

        <Card className="space-y-1">
          <h2 className="text-lg font-bold">{tr('Rechtliches')}</h2>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-300">
            {[
              ['datenschutz', tr('Datenschutz')],
              ['gesundheit', tr('Gesundheitshinweis')],
              ['nutzung', tr('Nutzungsregeln')],
              ['impressum', tr('Impressum')],
              ['lizenzen', tr('Lizenzen')],
            ].map(([s, t]) => (
              <Link key={s} to={`/rechtliches?s=${s}`} className="underline underline-offset-2">
                {t}
              </Link>
            ))}
          </div>
        </Card>
        <Modal open={feedback} onClose={() => setFeedback(false)} title={tr('Feedback senden')}>
          <Feedback />
        </Modal>
        {tour && <Tour onDone={() => setTour(false)} />}
      </div>
    </>
  );
}

function Account() {
  const { auth, state, error, lastSyncAt } = useSyncStore();
  const rejectedList = useLiveQuery(async () => (await getMeta<string[]>('syncRejected')) ?? [], []);
  const rejected = rejectedList?.length ?? 0;
  const [showRejected, setShowRejected] = useState(false);
  const pending = useLiveQuery(() => db.outbox.count(), []);

  if (!cloudEnabled)
    return (
      <Card>
        <h2 className="text-lg font-bold">{tr('Lokaler Modus')}</h2>
        <p className="mt-1 text-sm text-slate-500">
          {tr('Konten und Synchronisierung sind noch nicht eingerichtet. Deine Daten liegen nur auf diesem Gerät – exportiere sie regelmäßig.')}
        </p>
      </Card>
    );

  if (auth)
    return (
      <Card className="space-y-2">
        <h2 className="text-lg font-bold">{tr('Konto')}</h2>
        <p className="text-sm">{auth.user.email}</p>
        {!auth.user.user_metadata?.consent_version && (
          <div className="space-y-2 rounded-xl bg-amber-500/10 p-3 text-xs text-amber-100">
            <p>
              {tr('Bitte bestätige: Ich willige ein, dass meine Trainings- und Körperdaten in meinem Konto gespeichert werden. Widerruf jederzeit durch Löschen des Kontos.')}{' '}
              <Link to="/rechtliches?s=datenschutz" className="underline">
                {tr('Datenschutzhinweise')}
              </Link>
            </p>
            <button
              type="button"
              className="font-semibold text-white underline"
              onClick={() => supabase?.auth.updateUser({ data: { consent_version: PRIVACY_VERSION, consent_at: new Date().toISOString() } })}
            >
              {tr('Einwilligen')}
            </button>
          </div>
        )}
        <p className="text-xs text-slate-500">
          {state === 'syncing'
            ? tr('Synchronisiere …')
            : state === 'offline'
              ? tr('Offline – wird nachgeholt')
              : state === 'error'
                ? tr('Fehler: {0}', [error])
                : lastSyncAt
                  ? tr('Zuletzt synchronisiert {0}', [new Date(lastSyncAt).toLocaleTimeString(LOCALE)])
                  : ''}
          {pending ? tr(' · {0} Änderungen ausstehend', [pending]) : ''}
          {rejected ? (
            <>
              {' · '}
              <button type="button" className="underline" onClick={() => setShowRejected(!showRejected)}>
                {tr('{0} vom Server abgelehnt', [rejected])}
              </button>
            </>
          ) : (
            ''
          )}
        </p>
        {showRejected && rejectedList && (
          <div className="space-y-1 rounded-xl bg-black/40 p-2 text-xs text-slate-400">
            {rejectedList.map((r, i) => (
              <p key={i} className="break-all">
                {r}
              </p>
            ))}
            <div className="flex gap-4 pt-1">
              <button
                type="button"
                className="font-semibold text-slate-200 underline"
                onClick={async () => {
                  await retryRejected();
                  setShowRejected(false);
                  runSync();
                }}
              >
                {tr('Erneut senden')}
              </button>
              <button
                type="button"
                className="text-slate-300 underline"
                onClick={async () => {
                  await setMeta('syncRejected', []);
                  setShowRejected(false);
                }}
              >
                {tr('Liste leeren')}
              </button>
            </div>
          </div>
        )}
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => runSync()}>
            {tr('Jetzt synchronisieren')}
          </Button>
          <Button
            variant="ghost"
            onClick={async () => (await askConfirm(tr('Abmelden? Lokale Daten werden von diesem Gerät entfernt (sie bleiben im Konto).'), { ok: tr('Abmelden') })) && signOut()}
          >
            {tr('Abmelden')}
          </Button>
        </div>
        <button
          type="button"
          className="w-full pt-1 text-center text-xs text-slate-500 underline"
          onClick={async () => {
            if (
              !(await askConfirm(
                tr(
                  'Konto endgültig löschen? Alle Trainings, Pläne und Körperdaten werden auf dem Server und auf diesem Gerät gelöscht. Das lässt sich nicht rückgängig machen – exportiere deine Daten vorher, wenn du sie behalten willst. Von dir angelegte Gyms und Geräte bleiben für andere erhalten, ohne Bezug zu dir.',
                ),
                { ok: tr('Endgültig löschen') },
              ))
            )
              return;
            try {
              await deleteAccount();
            } catch (e) {
              alert(tr('Löschen fehlgeschlagen: {0}', [(e as Error).message]));
            }
          }}
        >
          {tr('Konto löschen')}
        </button>
      </Card>
    );

  return (
    <Card className="space-y-2">
      <h2 className="text-lg font-bold">{tr('Anmelden')}</h2>
      <p className="text-sm text-slate-500">{tr('Mit Konto werden deine Trainings auf allen Geräten synchronisiert. Bisher lokal erfasste Daten werden übernommen.')}</p>
      <AuthForm />
    </Card>
  );
}

/** Einstellungen fürs Training: Pause nach jedem Satz, optionale Helfer */
function TrainingSettings() {
  const restSec = useRestSec();
  if (restSec === undefined) return null;
  return (
    <>
      <label className="flex items-center justify-between gap-3 py-1 text-sm">
        <span>
          {tr('Pause nach jedem Set')}
          <span className="block text-xs text-slate-500">{tr('Bei Compound-Übungen 1 Minute länger.')}</span>
        </span>
        <select className="input max-w-32" value={restSec} onChange={(e) => setMeta('restSec', Number(e.target.value))}>
          {[...REST_OPTIONS, 0].map((o) => (
            <option key={o} value={o}>
              {restLabel(o)}
            </option>
          ))}
        </select>
      </label>
      <ToggleRow
        k="restSound"
        label={tr('Signal am Ende der Pause')}
        hint={isNative ? tr('Ton und Mitteilung – auch bei gesperrtem Handy.') : tr('Ton, solange HopTrack geöffnet ist.')}
      />
      <ToggleRow k="keepAwake" label={tr('Bildschirm im Training anlassen')} hint={tr('Damit der Rest Timer sichtbar bleibt. Braucht etwas mehr Akku.')} />
      <ToggleRow k="effortInput" label={tr('Anstrengung pro Set')} hint={tr('Wie viele Reps wären noch drin? Am Limit steigert HopTrack erst beim nächsten Mal.')} />
      <ToggleRow k="plateCalc" label={tr('Scheibenrechner')} hint={tr('Bei Langhantel-Übungen: welche Scheiben pro Seite.')} />
      <ToggleRow k="backupReminder" label={tr('An Sicherung erinnern')} hint={tr('Nur ohne Konto, höchstens einmal im Monat.')} />
    </>
  );
}

function ToggleRow({ k, label, hint }: { k: Toggle; label: string; hint: string }) {
  const on = useToggle(k);
  if (on === undefined) return null;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className="flex w-full items-center gap-3 py-1.5 text-left text-sm"
      onClick={async () => {
        if (!on && k === 'restSound') await askNotifyPermission();
        await setToggle(k, !on);
      }}
    >
      <span className="flex-1">
        {label}
        <span className="block text-xs text-slate-500">{hint}</span>
      </span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-emerald-500' : 'bg-slate-700'}`}>
        <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-[1.375rem]' : 'translate-x-0.5'}`} />
      </span>
    </button>
  );
}
