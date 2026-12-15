import { describe, expect, it } from 'vitest';
import { backupDue } from './backup';

const base = { on: true, signedIn: false, demo: false, trainings: 3, now: 100 * 86400000 };
describe('Sicherungs-Erinnerung', () => {
  it('erst ab 3 Trainings, nie mit Konto, Beispieldaten oder ausgeschaltet', () => {
    expect(backupDue(base)).toBe(true);
    expect(backupDue({ ...base, trainings: 2 })).toBe(false);
    expect(backupDue({ ...base, signedIn: true })).toBe(false);
    expect(backupDue({ ...base, demo: true })).toBe(false);
    expect(backupDue({ ...base, on: false })).toBe(false);
  });
  it('nach Sicherung 30 Tage Ruhe, nach „Später“ bis zum Ablauf', () => {
    expect(backupDue({ ...base, lastBackupAt: base.now - 10 * 86400000 })).toBe(false);
    expect(backupDue({ ...base, lastBackupAt: base.now - 31 * 86400000 })).toBe(true);
    expect(backupDue({ ...base, snoozedUntil: base.now + 1 })).toBe(false);
  });
});
