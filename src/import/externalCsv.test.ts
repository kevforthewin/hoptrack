import { describe, expect, it } from 'vitest';
import { CATALOG_EXERCISES } from '../catalog/catalog';
import { cardioKindOf, matchExternal, parseCsv, parseDate, readExternalCsv } from './externalCsv';

const HEVY = `"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"
"Push","26 Jan 2024, 18:05","26 Jan 2024, 19:10","gute Einheit","Bench Press (Barbell)",,"",0,"warmup",40,10,,,
"Push","26 Jan 2024, 18:05","26 Jan 2024, 19:10","gute Einheit","Bench Press (Barbell)",,"",1,"normal",80,8,,,8
"Push","26 Jan 2024, 18:05","26 Jan 2024, 19:10","gute Einheit","Bench Press (Barbell)",,"",2,"dropset",60,10,,,
"Push","26 Jan 2024, 18:05","26 Jan 2024, 19:10","gute Einheit","Lateral Raise (Dumbbell)",0,"",0,"failure",10,15,,,
"Push","26 Jan 2024, 18:05","26 Jan 2024, 19:10","gute Einheit","Treadmill",,"",0,"normal",,,2.5,900,
"Legs, heavy","28 Jan 2024, 09:00","28 Jan 2024, 10:00","","Zercher Squat Special",,"",0,"normal",100,5,,,
`;

const STRONG = `Date;Workout Name;Duration;Exercise Name;Set Order;Weight;Reps;Distance;Seconds;Notes;Workout Notes;RPE
2023-03-01 07:30:00;"Morning";1h 5m;"Squat (Barbell)";1;100;5;0;0;;;
2023-03-01 07:30:00;"Morning";1h 5m;"Squat (Barbell)";2;100;5;0;0;;;
2023-03-01 07:30:00;"Morning";1h 5m;"Squat (Barbell)";Rest Timer;0;0;0;90;;;
2023-03-01 07:30:00;"Morning";1h 5m;"Pull Up";W;0;8;0;0;;;
`;

describe('CSV', () => {
  it('liest Anführungszeichen, Kommas im Feld und ; als Trenner', () => {
    expect(parseCsv('a,"b, c","d ""x"""\n1,2,3')).toEqual([
      ['a', 'b, c', 'd "x"'],
      ['1', '2', '3'],
    ]);
    expect(parseCsv('a;b\n1,5;2')).toEqual([
      ['a', 'b'],
      ['1,5', '2'],
    ]);
  });
  it('versteht die Datumsformate von Hevy und Strong', () => {
    expect(parseDate('26 Jan 2024, 18:05')).toBe(new Date(2024, 0, 26, 18, 5).getTime());
    expect(parseDate('2023-03-01 07:30:00')).toBe(new Date(2023, 2, 1, 7, 30).getTime());
  });
});

describe('Hevy', () => {
  const f = readExternalCsv(HEVY);
  it('bildet Trainings mit Übungen und Satzarten', () => {
    expect(f.source).toBe('hevy');
    expect(f.workouts).toHaveLength(2);
    const push = f.workouts[0];
    expect(push.title).toBe('Push');
    expect(push.notes).toBe('gute Einheit');
    expect(push.finishedAt! - push.startedAt).toBe(65 * 60 * 1000);
    expect(push.exercises.map((e) => e.name)).toEqual(['Bench Press (Barbell)', 'Lateral Raise (Dumbbell)', 'Treadmill']);
    expect(push.exercises[0].sets.map((s) => s.type)).toEqual(['warmup', undefined, 'drop']);
    expect(push.exercises[1].sets[0]).toMatchObject({ weightKg: 10, reps: 15, type: 'failure' });
    expect(push.exercises[2].sets[0]).toMatchObject({ distanceKm: 2.5, durationSec: 900 });
    expect(f.workouts[1].title).toBe('Legs, heavy');
  });
  it('rechnet Pfund um', () => {
    const lbs = readExternalCsv(HEVY.replace('"weight_kg"', '"weight_lbs"'));
    expect(lbs.workouts[0].exercises[0].sets[1].weightKg).toBeCloseTo(36.29, 2);
  });
});

describe('Strong', () => {
  it('liest Sätze, überspringt Pausen-Timer, erkennt Aufwärmsätze', () => {
    const f = readExternalCsv(STRONG);
    expect(f.source).toBe('strong');
    expect(f.unitKnown).toBe(false);
    const w = f.workouts[0];
    expect(w.finishedAt! - w.startedAt).toBe(65 * 60 * 1000);
    expect(w.exercises[0].sets).toHaveLength(2);
    expect(w.exercises[1].sets[0]).toMatchObject({ reps: 8, type: 'warmup' });
  });
  it('Pfund auf Wunsch', () => {
    expect(readExternalCsv(STRONG, { pounds: true }).workouts[0].exercises[0].sets[0].weightKg).toBeCloseTo(45.36, 2);
  });
  it('unbekannte Datei', () => {
    expect(() => readExternalCsv('a,b\n1,2')).toThrow();
  });
});

describe('Zuordnung', () => {
  const ids = new Set(CATALOG_EXERCISES.map((e) => e.id));
  it.each([
    ['Bench Press (Barbell)', 'bench-press'],
    ['Bench Press (Dumbbell)', 'db-bench-press'],
    ['Incline Bench Press (Dumbbell)', 'db-incline-press'],
    ['Bench Press - Close Grip (Barbell)', 'close-grip-bench-press'],
    ['Bench Press (Smith Machine)', 'smith-bench-press'],
    ['Incline Bench Press (Smith Machine)', 'smith-incline-press'],
    ['Squat (Smith Machine)', 'smith-squat'],
    ['Chest Fly (Machine)', 'butterfly'],
    ['Cable Fly Crossovers', 'cable-fly'],
    ['Overhead Press (Barbell)', 'overhead-press'],
    ['Shoulder Press (Dumbbell)', 'db-shoulder-press'],
    ['Shoulder Press (Machine Plates)', 'shoulder-press'],
    ['Lateral Raise (Cable)', 'cable-lateral-raise'],
    ['Rear Delt Reverse Fly (Machine)', 'reverse-fly'],
    ['Triceps Pushdown', 'triceps-pushdown'],
    ['Triceps Rope Pushdown', 'rope-pushdown'],
    ['Skullcrusher (Barbell)', 'skullcrusher'],
    ['Lat Pulldown (Cable)', 'lat-pulldown'],
    ['Straight Arm Lat Pulldown (Cable)', 'straight-arm-pulldown'],
    ['Seated Cable Row - V Grip (Cable)', 'cable-row'],
    ['Iso-Lateral Row (Machine)', 'seated-row'],
    ['Bent Over Row (Barbell)', 'barbell-row'],
    ['Dumbbell Row', 'db-row'],
    ['Pull Up', 'pullup'],
    ['Pull Up (Assisted)', 'assisted-pullup'],
    ['Chin Up', 'chin-up'],
    ['Bicep Curl (Dumbbell)', 'db-curl'],
    ['Bicep Curl (Barbell)', 'barbell-curl'],
    ['Hammer Curl (Dumbbell)', 'hammer-curl'],
    ['Preacher Curl (Machine)', 'biceps-curl-machine'],
    ['Squat (Barbell)', 'squat'],
    ['Leg Press (Machine)', 'leg-press'],
    ['Romanian Deadlift (Dumbbell)', 'db-rdl'],
    ['Romanian Deadlift (Barbell)', 'romanian-deadlift'],
    ['Deadlift (Barbell)', 'deadlift'],
    ['Lying Leg Curl (Machine)', 'leg-curl-lying'],
    ['Seated Leg Curl (Machine)', 'leg-curl-seated'],
    ['Leg Extension (Machine)', 'leg-extension'],
    ['Hip Thrust (Barbell)', 'hip-thrust'],
    ['Hip Abduction (Machine)', 'abductor'],
    ['Standing Calf Raise (Machine)', 'calf-raise'],
    ['Calf Press on Leg Press', 'leg-press-calf-raise'],
    ['Single Arm Cable Row', 'single-arm-cable-row'],
    ['Chest Supported Incline Row (Dumbbell)', 'chest-supported-row'],
    ['Pendlay Row (Barbell)', 'pendlay-row'],
    ['Reverse Lunge (Dumbbell)', 'reverse-lunge'],
    ['Walking Lunge (Dumbbell)', 'walking-lunge'],
    ['Single Leg Romanian Deadlift (Dumbbell)', 'single-leg-rdl'],
    ['Good Morning (Barbell)', 'good-morning'],
    ['Nordic Hamstrings Curls', 'nordic-curl'],
    ['Pallof Press', 'pallof-press'],
    ['Incline Chest Fly (Dumbbell)', 'db-incline-fly'],
    ['Decline Bench Press (Dumbbell)', 'db-decline-press'],
    ['Floor Press (Barbell)', 'floor-press'],
    ['Decline Push Up', 'feet-elevated-push-up'],
    ['Incline Push Ups', 'hands-elevated-push-up'],
    ['Diamond Push Up', 'close-grip-push-up'],
    ['Pullover (Dumbbell)', 'db-pullover'],
    ['Lat Pulldown - Close Grip (Cable)', 'close-grip-pulldown'],
    ['Single Arm Lat Pulldown', 'single-arm-pulldown'],
    ['Pull Up (Band)', 'band-pullup'],
    ['Bent Over Row (Smith Machine)', 'smith-row'],
    ['T Bar Row', 't-bar-row'],
    ['Meadows Rows (Barbell)', 'meadows-row'],
    ['Reverse Grip Bent Over Row (Barbell)', 'underhand-barbell-row'],
    ['Seated Row - Wide Grip (Cable)', 'wide-cable-row'],
    ['Seated Lateral Raise (Dumbbell)', 'db-seated-lateral-raise'],
    ['Seated Overhead Press (Barbell)', 'seated-overhead-press'],
    ['Seated Overhead Press (Dumbbell)', 'db-shoulder-press'],
    ['Seated Shoulder Press (Machine)', 'shoulder-press'],
    ['Plate Front Raise', 'plate-front-raise'],
    ['Upright Row (Cable)', 'cable-upright-row'],
    ['Push Press', 'push-press'],
    ['Cross Body Hammer Curl', 'cross-body-hammer-curl'],
    ['Preacher Curl (Dumbbell)', 'db-preacher-curl'],
    ['Preacher Curl (Barbell)', 'preacher-curl'],
    ['Single Arm Curl (Cable)', 'single-arm-cable-curl'],
    ['Overhead Curl (Cable)', 'high-cable-curl'],
    ['Zottman Curl (Dumbbell)', 'db-zottman-curl'],
    ['Drag Curl', 'drag-curl'],
    ['Reverse Grip Triceps Pushdown', 'reverse-grip-pushdown'],
    ['Triceps Kickback (Cable)', 'cable-triceps-kickback'],
    ['Triceps Kickback (Dumbbell)', 'triceps-kickback'],
    ['Skullcrusher (Dumbbell)', 'db-skullcrusher'],
    ['Triceps Extension (Dumbbell)', 'db-overhead-triceps'],
    ['Triceps Extension (Barbell)', 'ez-overhead-triceps'],
    ['Single Arm Triceps Pushdown (Cable)', 'single-arm-pushdown'],
    ['Seated Palms Up Wrist Curl', 'wrist-curl'],
    ['Farmers Walk', 'farmers-walk'],
    ['Dead Hang', 'dead-hang'],
    ['Squat (Bodyweight)', 'bodyweight-squat'],
    ['Box Squat (Barbell)', 'box-squat'],
    ['Zercher Squat', 'zercher-squat'],
    ['Split Squat (Dumbbell)', 'db-split-squat'],
    ['Bulgarian Split Squat', 'bulgarian-split-squat'],
    ['Lateral Lunge', 'lateral-lunge'],
    ['Single Leg Extensions', 'single-leg-extension'],
    ['Straight Leg Deadlift', 'stiff-leg-deadlift'],
    ['Glute Ham Raise', 'glute-ham-raise'],
    ['Single Leg Hip Thrust', 'single-leg-hip-thrust'],
    ['Hip Thrust (Smith Machine)', 'smith-hip-thrust'],
    ['Standing Calf Raise (Smith)', 'smith-calf-raise'],
    ['Single Leg Standing Calf Raise', 'single-leg-calf-raise'],
    ['Hip Adduction (Machine)', 'adductor'],
    ['Sit Up', 'sit-up'],
    ['Crunch', 'crunch'],
    ['Decline Crunch', 'decline-situp'],
    ['Reverse Crunch', 'reverse-crunch'],
    ['Bicycle Crunch', 'bicycle-crunch'],
    ['Hanging Knee Raise', 'hanging-knee-raise'],
    ['Hanging Leg Raise', 'hanging-leg-raise'],
    ['Toes to Bar', 'toes-to-bar'],
    ['V Up', 'v-up'],
    ['Side Bend (Dumbbell)', 'db-side-bend'],
    ['Hollow Rock', 'hollow-hold'],
    ['Bird Dog', 'bird-dog'],
    ['Landmine 180', 'landmine-rotation'],
    ['Power Clean', 'power-clean'],
    ['Thruster (Barbell)', 'thruster'],
    ['Turkish Get Up', 'turkish-get-up'],
    ['Burpee', 'burpee'],
    ['Box Jump', 'box-jump'],
    ['Sled Push', 'sled-push'],
    ['Cable Fly Crossovers', 'cable-fly'],
    ['Low Cable Fly Crossovers', 'low-cable-fly'],
    ['Single Arm Triceps Pushdown (Cable)', 'single-arm-pushdown'],
    ['Face Pull', 'face-pull'],
    ['Bulgarian Split Squat', 'bulgarian-split-squat'],
    ['Hanging Leg Raise', 'hanging-leg-raise'],
    ['Cable Crunch', 'cable-crunch'],
    ['Plank', 'plank'],
    ['Chest Dip', 'dips'],
    ['Push Up', 'push-up'],
    ['Incline Chest Fly (Cable)', 'incline-cable-fly'],
    ['Squeeze Press (Dumbbell)', 'db-squeeze-press'],
    ['Knee Push Up', 'knee-push-up'],
    ['Pike Pushup', 'pike-push-up'],
    ['Chest Dip (Assisted)', 'assisted-dip'],
    ['Bent Over Row (Dumbbell)', 'db-bent-over-row'],
    ['Renegade Row (Dumbbell)', 'renegade-row'],
    ['Superman', 'superman'],
    ['Back Extension (Machine)', 'back-extension-machine'],
    ['Back Extension (Hyperextension)', 'back-extension'],
    ['Single Arm Shoulder Press (Dumbbell)', 'single-arm-db-press'],
    ['Battle Ropes', 'battle-ropes'],
    ['Incline Reverse Fly (Dumbbell)', 'incline-reverse-fly'],
    ['Shrug (Barbell)', 'barbell-shrug'],
    ['Shrug (Smith Machine)', 'smith-shrug'],
    ['Shrug (Trap Bar)', 'trap-bar-shrug'],
    ['Shrug (Dumbbell)', 'shrug'],
    ['Shrug (Machine)', 'shrug-machine'],
    ['Cross Cable Triceps Extension', 'cross-cable-triceps'],
    ['Reverse Curl (Cable)', 'cable-reverse-curl'],
    ['Reverse Curl (Barbell)', 'reverse-curl'],
    ['Behind the Back Barbell Wrist Curl', 'behind-back-wrist-curl'],
    ['Sumo Squat (Dumbbell)', 'sumo-squat'],
    ['Pistol Squat', 'pistol-squat'],
    ['Jump Squat', 'jump-squat'],
    ['Wall Sit', 'wall-sit'],
    ['Reverse Nordic Curl', 'reverse-nordic'],
    ['Stability Ball Leg Curl', 'ball-leg-curl'],
    ['Cossack Squat', 'cossack-squat'],
    ['Copenhagen Plank', 'copenhagen-plank'],
    ['Deadlift (Kettlebell)', 'kettlebell-deadlift'],
    ['Curtsy Lunge (Dumbbell)', 'curtsy-lunge'],
    ['Hip Thrust (Machine)', 'hip-thrust-machine'],
    ['Glute Bridge', 'glute-bridge'],
    ['Single Leg Glute Bridge', 'single-leg-glute-bridge'],
    ['Donkey Kick', 'donkey-kick'],
    ['Fire Hydrants', 'fire-hydrant'],
    ['Lateral Band Walks', 'band-walk'],
    ['Donkey Calf Raise', 'donkey-calf-raise'],
    ['Standing Calf Raise (Dumbbell)', 'db-calf-raise'],
    ['Flutter Kicks', 'flutter-kicks'],
    ['Heel Taps', 'heel-taps'],
    ['Plank Shoulder Taps', 'plank-shoulder-tap'],
    ['Seated Knee Tuck', 'bench-knee-tuck'],
    ['Low to High Wood Chop (Cable)', 'low-woodchopper'],
    ['Wood Chop (Cable)', 'woodchopper'],
    ['Suitcase Carry', 'suitcase-carry'],
    ['Ball Slams', 'medball-slam'],
    ['Wall Ball', 'wall-ball'],
    ['High Knees', 'high-knees'],
    ['Jumping Jack', 'jumping-jacks'],
  ])('%s → %s', (name, id) => {
    expect(matchExternal(name)).toBe(id);
    expect(ids.has(id)).toBe(true);
  });
  it('Unbekanntes bleibt eigene Übung', () => {
    expect(matchExternal('Reverse Plank March')).toBe('plank');
    expect(matchExternal('Rope Climb')).toBeUndefined();
  });
  it('Cardio wird erkannt', () => {
    expect(cardioKindOf('Treadmill')).toBe('treadmill');
    expect(cardioKindOf('Running')).toBe('run');
    expect(cardioKindOf('Rowing Machine')).toBe('rower');
    expect(cardioKindOf('Ski Erg')).toBe('skierg');
    expect(cardioKindOf('Jump Rope')).toBe('jump-rope');
    expect(cardioKindOf('Walking Lunge (Dumbbell)')).toBeUndefined();
    expect(cardioKindOf('Lateral Band Walks')).toBeUndefined();
    expect(cardioKindOf('Bench Press (Barbell)')).toBeUndefined();
  });
});
