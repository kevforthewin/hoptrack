import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { all, db, save } from './db';
import { mergeExercises } from './dedupe';
import { exerciseNoteId, noteFor, saveNote } from './notes';
import { linkMachines, unlinkMachine } from './queries';

const text = async (...ids: string[]) => (await noteFor(ids))?.note;
const machine = (gymId: string) => save('gymMachines', { gymId, exerciseId: 'brustpresse', label: 'Brustpresse', weightStepKg: 2.5 });

describe('Notiz je Gerät', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
  });

  it('gilt nur für dieses Gerät, lässt sich ändern und löschen – immer in einem Eintrag', async () => {
    const [a, b] = [await machine('a'), await machine('b')];
    await saveNote([a.id], ' Sitz 4 ');
    expect(await text(a.id)).toBe('Sitz 4');
    expect(await text(b.id)).toBeUndefined();
    await saveNote([a.id], 'Sitz 5');
    await saveNote([a.id], '');
    expect(await text(a.id)).toBeUndefined();
    await saveNote([a.id], 'Sitz 6');
    expect(await all('machineNotes')).toHaveLength(1);
  });

  it('Machine Matching: dieselbe Maschine im anderen Gym zeigt dieselbe Notiz, Lösen behält sie am Original', async () => {
    const [a, b] = [await machine('a'), await machine('b')];
    await saveNote([a.id], 'Sitz 4');
    await linkMachines(b.id, a.id);
    expect(await text(b.id)).toBe('Sitz 4');
    await saveNote([b.id], 'Sitz 5');
    expect(await text(a.id)).toBe('Sitz 5');
    await unlinkMachine(b.id);
    expect([await text(a.id), await text(b.id)]).toEqual(['Sitz 5', undefined]);
  });

  it('Links/Rechts-Paar: zwei Geräte, eine Notiz', async () => {
    const [l, r] = [await machine('a'), await machine('a')];
    await saveNote([l.id, r.id], 'Sitz 4');
    await saveNote([r.id, l.id], 'Sitz 5');
    expect([await text(l.id, r.id), await text(r.id, l.id)]).toEqual(['Sitz 5', 'Sitz 5']);
  });

  it('Free Weights: Notiz hängt an der Übung und zieht beim Zusammenführen mit um', async () => {
    await save('exercises', { id: 'eigene', name: 'Curls eng' } as never);
    await save('exercises', { id: 'curls', name: 'Curls' } as never);
    await saveNote([exerciseNoteId('eigene')], 'enger Griff');
    await saveNote([exerciseNoteId('curls')], 'Bank Stufe 3');
    await mergeExercises(['eigene'], 'curls');
    expect(await text(exerciseNoteId('curls'))).toBe('Bank Stufe 3 · enger Griff');
  });
});
