import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { CATALOG_EXERCISES } from '../catalog/catalog';
import { all, db } from '../local/db';
import { importExternal } from './applyImport';
import { readExternalCsv } from './externalCsv';

const CSV = `"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"
"Push","26 Jan 2024, 18:05","26 Jan 2024, 19:10","","Bench Press (Barbell)",,"",0,"warmup",40,10,,,
"Push","26 Jan 2024, 18:05","26 Jan 2024, 19:10","","Bench Press (Barbell)",,"",1,"dropset",80,8,,,
"Push","26 Jan 2024, 18:05","26 Jan 2024, 19:10","","Battle Ropes",,"",0,"normal",20,12,,,
"Push","26 Jan 2024, 18:05","26 Jan 2024, 19:10","","Running",,"",0,"normal",,,5,1800,
`;

describe('Import aus Hevy/Strong', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
    await db.exercises.bulkPut(CATALOG_EXERCISES);
  });
  it('legt Training, Sätze, eigene Übung und Cardio an – und nichts doppelt', async () => {
    const r = await importExternal(readExternalCsv(CSV), 'gym-1');
    expect(r).toMatchObject({ workouts: 1, skipped: 0, sets: 3, cardio: 1, mapped: 1, custom: ['Battle Ropes'] });
    const sets = await all('sets');
    expect(sets.filter((s) => s.exerciseId === 'bench-press').map((s) => [s.isWarmup, s.setType])).toEqual([
      [true, undefined],
      [false, 'drop'],
    ]);
    const custom = (await all('exercises')).find((e) => e.name === 'Battle Ropes')!;
    expect(custom.createdBy).toBeTruthy();
    const cardio = await all('cardio');
    expect(cardio[0]).toMatchObject({ kind: 'run', durationMin: 30, distanceKm: 5, gymId: 'gym-1' });
    expect((await all('sessions'))[0].gymId).toBe('gym-1');

    const again = await importExternal(readExternalCsv(CSV), 'gym-1');
    expect(again).toMatchObject({ workouts: 0, skipped: 1, sets: 0 });
    expect(await all('sets')).toHaveLength(3);
    expect((await all('exercises')).filter((e) => e.name === 'Battle Ropes')).toHaveLength(1);
  });
});
