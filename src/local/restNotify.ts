/** Native App: Mitteilung zum Pausenende, auch bei gesperrtem Handy (Web-App: nur Ton/Vibration, solange sie offen ist) */
import { LocalNotifications } from '@capacitor/local-notifications';
import { tr } from '../i18n';
import { isNative } from '../platform';

const ID = 4711;

export async function askNotifyPermission(): Promise<boolean> {
  if (!isNative) return true;
  const p = await LocalNotifications.requestPermissions().catch(() => ({ display: 'denied' }));
  return p.display === 'granted';
}

export async function scheduleRestEnd(at: number) {
  if (!isNative) return;
  await cancelRestEnd();
  if (at <= Date.now() + 1000) return;
  await LocalNotifications.schedule({
    notifications: [{ id: ID, title: tr("Weiter geht's"), body: tr('Pause vorbei – nächster Satz.'), schedule: { at: new Date(at), allowWhileIdle: true } }],
  }).catch(() => undefined);
}

export async function cancelRestEnd() {
  if (!isNative) return;
  await LocalNotifications.cancel({ notifications: [{ id: ID }] }).catch(() => undefined);
}
