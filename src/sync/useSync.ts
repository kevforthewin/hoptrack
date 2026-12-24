import { tr } from '../i18n';
/**
 * Hält Login-Zustand und stößt den Sync an: beim Start, bei Netz-Rückkehr, nach lokalen Änderungen
 * (entprellt) und alle 60 s.
 */
import { useEffect, useSyncExternalStore } from 'react';
import type { Session as AuthSession } from '@supabase/supabase-js';
import { db, getMeta, LOCAL_USER, setMeta } from '../local/db';
import { adoptLocalData, isNetworkError, sync } from './engine';
import { recoveryClient, supabase, supabaseRemote } from './supabase';
import { PRIVACY_VERSION } from '../legal/operator';
import { publicAppUrl } from '../platform';

export type SyncState = 'local' | 'idle' | 'syncing' | 'offline' | 'error';

interface Store {
  auth: AuthSession | null;
  state: SyncState;
  error?: string;
  lastSyncAt?: number;
}

let store: Store = { auth: null, state: supabase ? 'idle' : 'local' };
const listeners = new Set<() => void>();
const set = (s: Partial<Store>) => {
  store = { ...store, ...s };
  listeners.forEach((l) => l());
};
export const useSyncStore = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => store,
  );

let running: Promise<void> | null = null;
let deleting = false;
export function runSync(): Promise<void> {
  if (!supabase || !store.auth || deleting) return Promise.resolve();
  if (running) return running;
  running = (async () => {
    set({ state: 'syncing', error: undefined });
    try {
      const { pulled } = await sync(supabaseRemote(supabase));
      // per Sync angekommene Seiten-Varianten zusammenführen (beim Start waren sie noch nicht da)
      if (pulled) {
        const { mergeSidedPairs, repairSidedMerges } = await import('../local/dedupe');
        await mergeSidedPairs();
        await repairSidedMerges();
        // Bewegungsplätze von einem Gerät mit älterer App-Version → feste Übungen
        await (await import('../local/plans')).fixSlotEntries();
        await (await import('../local/gymPlan')).splitCollectedDays();
      }
      set({ state: 'idle', lastSyncAt: Date.now() });
    } catch (e) {
      set(isNetworkError(e) || !navigator.onLine ? { state: 'offline' } : { state: 'error', error: (e as Error).message });
    } finally {
      running = null;
    }
  })();
  return running;
}

async function onAuth(session: AuthSession | null) {
  set({ auth: session });
  if (!session) return;
  const prev = await getMeta<string>('userId');
  if (!prev || prev === LOCAL_USER) await adoptLocalData(session.user.id);
  else if (prev !== session.user.id) {
    // anderes Konto auf diesem Gerät: lokale Daten des alten Kontos verwerfen
    await clearLocalUserData();
    await setMeta('userId', session.user.id);
  }
  await runSync();
}

export async function clearLocalUserData() {
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) {
      if (['manufacturers', 'equipmentModels', 'exercises', 'meta'].includes(t.name)) continue;
      await t.clear();
    }
    const keys = (await db.meta.toCollection().primaryKeys()) as string[];
    await db.meta.bulkDelete(keys.filter((k) => k.startsWith('pull:')));
  });
}

/** Einmal in App.tsx einhängen */
export function useSyncBootstrap() {
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => onAuth(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      if (session?.user.id !== store.auth?.user.id) onAuth(session);
      else set({ auth: session });
    });
    let t: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(t);
      t = setTimeout(runSync, 2000);
    };
    const hook = () => soon();
    db.outbox.hook('creating', hook);
    window.addEventListener('online', runSync);
    const iv = setInterval(runSync, 60_000);
    return () => {
      sub.subscription.unsubscribe();
      db.outbox.hook('creating').unsubscribe(hook);
      window.removeEventListener('online', runSync);
      clearInterval(iv);
      clearTimeout(t);
    };
  }, []);
}

export async function signInWithEmail(email: string) {
  if (!supabase) throw new Error(tr('Cloud nicht konfiguriert'));
  const redirect = publicAppUrl();
  const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect } });
  if (error) throw new Error(error.message);
}

/**
 * Code aus der E-Mail eingeben (wichtig für die installierte iPhone-App: der Link in der Mail
 * öffnet Safari, nicht die App – der 6-stellige Code funktioniert überall).
 */
export async function verifyEmailCode(email: string, token: string) {
  if (!supabase) throw new Error(tr('Cloud nicht konfiguriert'));
  const { error } = await supabase.auth.verifyOtp({ email, token: token.trim(), type: 'email' });
  if (error) throw new Error(error.message);
}

/** Supabase-Fehlermeldungen verständlich machen */
function authError(message: string) {
  if (/invalid login credentials/i.test(message)) return tr('E-Mail oder Passwort falsch.');
  if (/email not confirmed/i.test(message)) return tr('Bitte bestätige zuerst deine E-Mail mit dem Code aus der Mail.');
  if (/otp|token.*(expired|invalid)|expired|invalid.*token/i.test(message)) return tr('Der Code stimmt nicht oder ist abgelaufen – lass dir einen neuen schicken.');
  if (/already registered|already exists/i.test(message)) return tr('Für diese E-Mail gibt es schon ein Konto – bitte anmelden.');
  if (/password.*(6|characters)/i.test(message)) return tr('Das Passwort braucht mindestens 6 Zeichen.');
  if (/rate limit|too many/i.test(message)) return tr('Zu viele Versuche – bitte kurz warten.');
  return message;
}

/** Fehler „E-Mail noch nicht bestätigt“ – das Formular zeigt dann die Code-Eingabe */
export class NotConfirmedError extends Error {}

/** Anmelden mit E-Mail + Passwort (funktioniert auch in der installierten iPhone-App ohne Mail-Link) */
export async function signInWithPassword(email: string, password: string) {
  if (!supabase) throw new Error(tr('Cloud nicht konfiguriert'));
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw /email not confirmed/i.test(error.message) ? new NotConfirmedError(authError(error.message)) : new Error(authError(error.message));
}

/**
 * Konto mit dem Code aus der Bestätigungsmail freischalten – bleibt in der App, anders als der Mail-Link,
 * der sich auf dem iPhone in Safari statt in der installierten App öffnet.
 */
export async function verifySignupCode(email: string, code: string) {
  if (!supabase) throw new Error(tr('Cloud nicht konfiguriert'));
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'signup' });
  if (error) throw new Error(authError(error.message));
}

export async function resendSignupCode(email: string) {
  if (!supabase) throw new Error(tr('Cloud nicht konfiguriert'));
  const { error } = await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: publicAppUrl() } });
  if (error) throw new Error(authError(error.message));
}

/** Konto anlegen; liefert true, wenn die E-Mail erst bestätigt werden muss */
export async function signUpWithPassword(email: string, password: string): Promise<boolean> {
  if (!supabase) throw new Error(tr('Cloud nicht konfiguriert'));
  const redirect = publicAppUrl();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    // Einwilligung (Art. 9 DSGVO) mit Version und Zeitpunkt im Konto festhalten
    options: { emailRedirectTo: redirect, data: { consent_version: PRIVACY_VERSION, consent_at: new Date().toISOString() } },
  });
  if (error) throw new Error(authError(error.message));
  // Supabase meldet bei schon vorhandener E-Mail keinen Fehler, sondern einen Nutzer ohne Identitäten
  if (data.user && data.user.identities?.length === 0) throw new Error(authError('already registered'));
  return !data.session;
}

/** Mail mit Link zum Zurücksetzen des Passworts schicken */
export async function requestPasswordReset(email: string) {
  const c = recoveryClient();
  if (!c) throw new Error(tr('Cloud nicht konfiguriert'));
  const { error } = await c.auth.resetPasswordForEmail(email, { redirectTo: publicAppUrl() });
  if (error) throw new Error(authError(error.message));
}

/** Neues Passwort mit den Tokens aus dem Mail-Link setzen (ohne diesen Browser anzumelden) */
export async function setNewPassword(accessToken: string, refreshToken: string, password: string) {
  const c = recoveryClient();
  if (!c) throw new Error(tr('Cloud nicht konfiguriert'));
  const badLink = tr('Der Link ist abgelaufen oder ungültig – bitte fordere unter Profil einen neuen an.');
  try {
    const { error: e1 } = await c.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
    if (e1) throw e1;
  } catch (e) {
    throw new Error(/expired|invalid|jwt|session/i.test((e as Error).message) ? badLink : (e as Error).message);
  }
  const { error } = await c.auth.updateUser({ password });
  if (error) throw new Error(/different from the old/i.test(error.message) ? tr('Das neue Passwort muss sich vom alten unterscheiden.') : authError(error.message));
}

/** Konto endgültig löschen: alle privaten Daten auf dem Server und auf diesem Gerät, dazu der Login */
export async function deleteAccount() {
  if (!supabase || !store.auth) return;
  deleting = true;
  try {
    await running;
    const { error } = await supabase.rpc('delete_my_account');
    if (error) throw new Error(error.message);
    await supabase.auth.signOut({ scope: 'local' });
    await clearLocalUserData();
    await setMeta('userId', LOCAL_USER);
    await setMeta('syncRejected', []);
    set({ auth: null });
  } finally {
    deleting = false;
  }
}

export async function signOut() {
  if (!supabase) return;
  await runSync();
  await supabase.auth.signOut();
  await clearLocalUserData();
  await setMeta('userId', LOCAL_USER);
  set({ auth: null });
}
