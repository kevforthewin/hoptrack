import { PRIVATE_TABLES, SHARED_TABLES } from '../model/types';
import { db, setMeta } from './db';

/** Alle Daten als HopTrack-Datei herunterladen (Wiederherstellen im Profil) und den Zeitpunkt merken */
export async function exportAll() {
  const tables: Record<string, unknown[]> = {};
  for (const t of [...SHARED_TABLES, ...PRIVATE_TABLES]) tables[t] = await db.table(t).toArray();
  tables.meta = await db.meta.toArray();
  const blob = new Blob([JSON.stringify({ format: 'gym-tracker-pro', version: 1, exportedAt: Date.now(), tables })], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `hoptrack-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  await setMeta('lastBackupAt', Date.now());
}

const DAY = 24 * 60 * 60 * 1000;
export const BACKUP_EVERY_DAYS = 30;
export const BACKUP_MIN_TRAININGS = 3;

/** Erinnerung fällig? Ohne Konto, ab ein paar Trainings, letzte Sicherung/„Später“ lange genug her */
export function backupDue(o: { on: boolean; signedIn: boolean; demo: boolean; trainings: number; lastBackupAt?: number; snoozedUntil?: number; now?: number }) {
  const now = o.now ?? Date.now();
  if (!o.on || o.signedIn || o.demo || o.trainings < BACKUP_MIN_TRAININGS) return false;
  if (o.snoozedUntil && now < o.snoozedUntil) return false;
  return !o.lastBackupAt || now - o.lastBackupAt > BACKUP_EVERY_DAYS * DAY;
}
export const snoozeBackup = (days = 14) => setMeta('backupSnoozedUntil', Date.now() + days * DAY);
