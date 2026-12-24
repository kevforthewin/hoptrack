import { tr } from '../i18n';
import { mergeSidedPairs } from '../local/dedupe';
import { splitCollectedDays } from '../local/gymPlan';
import { all, currentUserId, db, save, setMeta } from '../local/db';
import { isoOf } from '../domain/dashboard';
import { newExerciseFrom } from '../domain/newExercise';
import { cardioKindOf, matchExternal, type ExternalFile, type ExternalSet } from './externalCsv';
import { PRIVATE_TABLES, SHARED_TABLES, type SyncTable } from '../model/types';
import { isLegacyBackup, planImport } from './legacyBackup';

/** Backup der alten App einlesen und als eigene Daten speichern (werden beim nächsten Sync hochgeladen). */
export async function importLegacy(json: unknown) {
  if (!isLegacyBackup(json)) throw new Error(tr('Keine Backup-Datei der bisherigen App (Gym Progress Tracker).'));
  const plan = planImport(json, await all('exercises'));
  for (const e of plan.exercises) await save('exercises', e);
  const order: SyncTable[] = ['gyms', 'userGyms', 'gymMachines', 'machineNotes', 'plans', 'planDays', 'planDayExercises', 'sessions', 'sets', 'bodyweights', 'cardio'];
  let n = 0;
  for (const table of order) {
    for (const row of plan.rows[table as keyof typeof plan.rows]) {
      await save(table, row as never);
      n++;
    }
  }
  // „X (links)“ / „X (rechts)“ → eine einseitige Übung
  await mergeSidedPairs();
  await setMeta('gymLists', false);
  await splitCollectedDays();
  return { ...plan.stats, rows: n, sessions: plan.rows.sessions.length, sets: plan.rows.sets.length };
}

/** Eigene Sicherung (Profil → „Alle Daten exportieren“) */
export function isOwnBackup(x: unknown): x is { format: string; tables: Record<string, Record<string, unknown>[]> } {
  const b = x as { format?: string; tables?: unknown };
  return !!b && b.format === 'gym-tracker-pro' && typeof b.tables === 'object' && b.tables !== null;
}

/**
 * Eigene Sicherung wiederherstellen. Vorhandene Einträge bleiben, wenn sie gleich alt oder neuer sind –
 * so kann man dieselbe Datei auch mehrfach einlesen, ohne etwas doppelt anzulegen.
 */
export async function restoreOwnBackup(json: unknown) {
  if (!isOwnBackup(json)) throw new Error(tr('Keine HopTrack-Sicherung.'));
  const order: SyncTable[] = [...SHARED_TABLES, ...PRIVATE_TABLES];
  let restored = 0;
  let sessions = 0;
  for (const table of order) {
    const rows = json.tables[table];
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      const id = row.id as string | undefined;
      if (!id) continue;
      const existing = (await db.table(table).get(id)) as { updatedAt?: number } | undefined;
      if (existing && (existing.updatedAt ?? 0) >= ((row.updatedAt as number) ?? 0)) continue;
      if (!existing && row.deletedAt) continue;
      await save(table, row as never);
      restored++;
      if (table === 'sessions') sessions++;
    }
  }
  // Einstellungen (Wochenziel, aktiver Plan, angeheftete Charts …)
  const meta = json.tables.meta;
  if (Array.isArray(meta)) for (const m of meta) if (typeof m.key === 'string') await db.meta.put(m as never);
  // Sicherung von vor der Umstellung auf Übungen je Gym
  if (restored && Array.isArray(meta) && !meta.some((m) => m.key === 'gymLists')) await setMeta('gymLists', false);
  await splitCollectedDays();
  return { restored, sessions };
}

/** Eine Datei einlesen: HopTrack-Sicherung oder Backup der bisherigen App */
export async function importBackupFile(json: unknown): Promise<string> {
  if (isOwnBackup(json)) {
    const r = await restoreOwnBackup(json);
    return r.restored
      ? tr('✓ Sicherung wiederhergestellt: {0} Einträge ({1} Trainings).', [r.restored, r.sessions])
      : tr('✓ Sicherung geprüft – alles war schon auf dem neuesten Stand.');
  }
  if (isLegacyBackup(json)) {
    const r = await importLegacy(json);
    return tr('✓ {0} Trainings mit {1} Sets übernommen ({2} Übungen dem Katalog zugeordnet, {3} eigene).', [r.sessions, r.sets, r.mapped, r.custom]);
  }
  throw new Error(tr('Diese Datei kenne ich nicht. Möglich sind eine HopTrack-Sicherung (hoptrack-….json oder hopset-….json) oder das Backup der bisherigen App.'));
}

/** stabiler Kurz-Hash (2 × FNV-1a) für IDs aus Importen */
function hash(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x01000197) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

const round2 = (n: number | undefined) => (n === undefined ? undefined : Math.round(n * 100) / 100);

export interface ExternalImportResult {
  workouts: number;
  skipped: number;
  sets: number;
  cardio: number;
  mapped: number;
  custom: string[];
}

/**
 * Trainings aus Hevy/Strong übernehmen. Sätze hängen an keinem Gerät (Verlauf „Übung allgemein“, bei Freihantel wie gewohnt über alle Gyms).
 * Erneuter Import derselben Datei überspringt bereits übernommene Trainings.
 */
export async function importExternal(file: ExternalFile, gymId: string): Promise<ExternalImportResult> {
  const userId = await currentUserId();
  const exercises = await all('exercises');
  const ids = new Set(exercises.map((e) => e.id));
  const byName = new Map(exercises.map((e) => [e.name.toLowerCase(), e.id]));
  const resolved = new Map<string, string>();
  const mapped = new Set<string>();
  const custom: string[] = [];

  const exerciseFor = async (name: string, sets: ExternalSet[]) => {
    const hit = resolved.get(name);
    if (hit) return hit;
    let id = matchExternal(name);
    if (id && ids.has(id)) mapped.add(name);
    else {
      id = byName.get(name.toLowerCase());
      if (!id) {
        const base = newExerciseFrom(name);
        const timed = sets.every((s) => !s.reps && (s.durationSec || s.distanceKm));
        const bodyweight = sets.every((s) => !s.weightKg);
        const row = await save('exercises', { ...base, type: timed ? 'time_distance' : bodyweight ? 'bodyweight' : base.type });
        id = row.id;
        byName.set(name.toLowerCase(), id);
        custom.push(name);
      }
    }
    resolved.set(name, id);
    return id;
  };

  let workouts = 0;
  let skipped = 0;
  let setCount = 0;
  let cardioCount = 0;
  for (const w of file.workouts) {
    const sessionId = `imp-${hash(`${userId}|${w.key}`)}`;
    if (await db.sessions.get(sessionId)) {
      skipped++;
      continue;
    }
    await save('sessions', { id: sessionId, gymId, startedAt: w.startedAt, finishedAt: w.finishedAt, notes: [w.title, w.notes].filter(Boolean).join(': ') || undefined });
    workouts++;
    let t = w.startedAt;
    for (const [ei, ex] of w.exercises.entries()) {
      const kind = cardioKindOf(ex.name);
      if (kind) {
        const sec = ex.sets.reduce((a, s) => a + (s.durationSec ?? 0), 0);
        const km = ex.sets.reduce((a, s) => a + (s.distanceKm ?? 0), 0);
        if (!sec && !km) continue;
        await save('cardio', {
          id: `${sessionId}-c${ei}`,
          date: isoOf(w.startedAt),
          kind,
          durationMin: Math.max(1, Math.round(sec / 60)),
          distanceKm: km ? round2(km) : undefined,
          gymId,
          sessionId,
          createdAt: t,
        });
        cardioCount++;
        continue;
      }
      const exerciseId = await exerciseFor(ex.name, ex.sets);
      for (const [si, s] of ex.sets.entries()) {
        t += 60_000;
        await save('sets', {
          id: `${sessionId}-${ei}-${si}`,
          sessionId,
          exerciseId,
          setIndex: si + 1,
          weightKg: round2(s.weightKg),
          reps: s.reps,
          durationSec: s.durationSec,
          distanceM: s.distanceKm ? Math.round(s.distanceKm * 1000) : undefined,
          isWarmup: s.type === 'warmup',
          setType: s.type === 'drop' || s.type === 'failure' ? s.type : undefined,
          createdAt: t,
        });
        setCount++;
      }
    }
  }
  return { workouts, skipped, sets: setCount, cardio: cardioCount, mapped: mapped.size, custom };
}
