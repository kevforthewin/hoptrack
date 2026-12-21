/**
 * Beispieldaten zum Ausprobieren (Rundgang). Werden direkt lokal gespeichert – ohne Outbox,
 * also nie synchronisiert – und lassen sich mit einem Tipp wieder entfernen.
 */
import { db, getMeta, setMeta } from '../local/db';
import type { CardioEntry, Gym, GymMachine, Plan, PlanDay, PlanDayExercise, Session, SetEntry, UserGym } from '../model/types';
import { isoOf } from '../domain/dashboard';
import { tr, trName } from '../i18n';
import { repsFor, slotById, slotsForTime, TEMPLATES } from '../domain/slots';
import { pickTemplateDay } from '../domain/dayPlan';
import { CATALOG_EXERCISES, gearKindOf } from '../catalog/catalog';

const DEMO_USER = 'demo';
const KEY = 'demoIds';
type Ids = Record<string, string[]>;

export const hasDemo = async () => !!(await getMeta<Ids>(KEY));

export async function loadDemo(now = Date.now()) {
  if (await hasDemo()) return;
  const t = 0;
  const gyms: Gym[] = [
    { id: 'demo-gym-a', name: tr('Beispiel-Gym Mitte'), chain: 'Demo', city: 'Berlin', updatedAt: t },
    { id: 'demo-gym-b', name: tr('Beispiel-Gym Nord'), chain: 'Demo', city: 'Berlin', updatedAt: t },
  ];
  const m = (id: string, gymId: string, exerciseId: string, label: string, modelId?: string, step = 2.5): GymMachine => ({
    id,
    gymId,
    exerciseId,
    label,
    modelId,
    weightStepKg: step,
    updatedAt: t,
    createdBy: DEMO_USER,
  });
  // Beispielplan = HopTrack-Empfehlung Push / Pull / Legs (60 min, Maschinen) – bleibt so automatisch aktuell
  const ppl = TEMPLATES.find((x) => x.id === 'ppl')!;
  const dayEx: { d: number; ex: string; slot: string }[] = ppl.days.flatMap((day, d) => {
    const slots = slotsForTime(day, 60);
    return pickTemplateDay(slots, undefined, { style: 'machines', kind: gearKindOf }).map((ex, k) => ({ d, ex, slot: slots[k] }));
  });
  const nameOf = (ex: string) => CATALOG_EXERCISES.find((e) => e.id === ex)?.name ?? ex;
  const STEP: Record<string, number> = { 'leg-press': 5, 'hip-thrust': 5, 'calf-raise': 5 };
  // bekannte Modelle: dieselbe Brustpresse, derselbe Latzug, dieselbe Beinpresse in beiden Gyms
  const MODEL: Record<string, string> = {
    'chest-press': 'hoist--rs-2301',
    'lat-pulldown': 'hammer-strength--select-lat-pulldown',
    'leg-press': 'hammer-strength--select-seated-leg-press',
    'shoulder-press': 'hoist--rs-2501',
  };
  const machines: GymMachine[] = [
    ...dayEx.map(({ ex }) => m(`demo-a-${ex}`, 'demo-gym-a', ex, trName(nameOf(ex)), MODEL[ex], STEP[ex])),
    // Gym B: andere Aufstellung – Brustpresse „hinten“, sonst dieselben Übungen
    ...dayEx.map(({ ex }) => m(`demo-b-${ex}`, 'demo-gym-b', ex, ex === 'chest-press' ? tr('Brustpresse (hinten)') : trName(nameOf(ex)), MODEL[ex], STEP[ex])),
  ];
  const userGyms: UserGym[] = gyms.map((g) => ({ id: `demo-ug-${g.id}`, gymId: g.id, userId: DEMO_USER, updatedAt: t }));
  const plan: Plan = { id: 'demo-plan', name: tr('Beispiel: Push / Pull / Legs'), order: 99, userId: DEMO_USER, updatedAt: t };
  const days: PlanDay[] = ppl.days.map((day, i) => ({ id: `demo-day-${i}`, planId: plan.id, name: day.name, order: i, userId: DEMO_USER, updatedAt: t }));
  const pdes: PlanDayExercise[] = dayEx.map(({ d, ex, slot }, i) => ({
    id: `demo-pde-${i}`,
    planDayId: `demo-day-${d}`,
    exerciseId: ex,
    order: i,
    ...repsFor(slotById(slot)!),
    userId: DEMO_USER,
    updatedAt: t,
  }));

  // 8 Wochen, 3× pro Woche, abwechselnd Gym A / B; Gewichte steigen langsam
  const base: Record<string, number> = {
    'chest-press': 45,
    'incline-chest-press': 35,
    'shoulder-press': 30,
    'lateral-raise-machine': 20,
    'triceps-press': 30,
    butterfly: 35,
    'overhead-triceps': 15,
    'lat-pulldown': 50,
    'seated-row': 45,
    'high-row': 40,
    'reverse-fly': 25,
    'biceps-curl-machine': 25,
    'cable-curl': 15,
    'shrug-machine': 60,
    'leg-press': 110,
    'hip-thrust': 60,
    'leg-extension': 40,
    'leg-curl-seated': 35,
    'calf-raise': 50,
    adductor: 40,
    'ab-crunch': 30,
  };
  const sessions: Session[] = [];
  const sets: SetEntry[] = [];
  const DAY = 86400000;
  for (let w = 0; w < 8; w++)
    for (let k = 0; k < 3; k++) {
      const dayIdx = (w * 3 + k) % 3;
      const gymId = (w * 3 + k) % 4 === 3 ? 'demo-gym-b' : 'demo-gym-a';
      const startedAt = now - (56 - w * 7 - k * 2) * DAY + 18 * 3600000;
      const sid = `demo-s-${w}-${k}`;
      sessions.push({ id: sid, gymId, planDayId: `demo-day-${dayIdx}`, startedAt, finishedAt: startedAt + 3300000, userId: DEMO_USER, updatedAt: t });
      let n = 0;
      for (const { d, ex, slot } of dayEx) {
        if (d !== dayIdx) continue;
        const machine = machines.find((x) => x.gymId === gymId && x.exerciseId === ex)!;
        // realistisch: Schulterdrücken hängt ab Woche 3 fest, High Row wird in den letzten zwei Wochen schwächer
        const wk = ex === 'shoulder-press' ? Math.min(w, 1) : ex === 'high-row' && w >= 6 ? 0 : w;
        const dip = ex === 'high-row' && w >= 6 ? machine.weightStepKg! : 0;
        const weight = (base[ex] ?? 20) + Math.floor(wk / 2) * machine.weightStepKg! - dip;
        // im Wdh.-Bereich der Übung: jede zweite Woche zwei mehr, dann steigt das Gewicht
        const { repMin } = repsFor(slotById(slot)!);
        const reps = [repMin + 1 + (wk % 2) * 2, repMin + 1 + (wk % 2) * 2, repMin + (wk % 2) * 2];
        reps.forEach((r, i) =>
          sets.push({
            id: `${sid}-${ex}-${i}`,
            sessionId: sid,
            machineId: machine.id,
            exerciseId: ex,
            setIndex: ++n,
            weightKg: weight,
            reps: r,
            isWarmup: false,
            createdAt: startedAt + n * 150000,
            userId: DEMO_USER,
            updatedAt: t,
          }),
        );
      }
    }

  // Cardio: jedes 2. Training mit 10 min Laufband zum Aufwärmen, dazu 1× pro Woche Laufen draußen
  const cardio: CardioEntry[] = [];
  sessions.forEach((s, i) => {
    if (i % 2 === 0)
      cardio.push({
        id: `demo-c-${s.id}`,
        date: isoOf(s.startedAt),
        kind: 'treadmill',
        durationMin: 10,
        distanceKm: 1.4,
        sessionId: s.id,
        gymId: s.gymId,
        createdAt: s.startedAt,
        userId: DEMO_USER,
        updatedAt: t,
      });
  });
  for (let w = 0; w < 8; w++) {
    const ts = now - (54 - w * 7) * DAY + 8 * 3600000;
    cardio.push({ id: `demo-run-${w}`, date: isoOf(ts), kind: 'run', durationMin: 28 + w, distanceKm: 4.5 + w * 0.2, createdAt: ts, userId: DEMO_USER, updatedAt: t });
  }

  await db.transaction('rw', [db.gyms, db.gymMachines, db.userGyms, db.plans, db.planDays, db.planDayExercises, db.sessions, db.sets, db.cardio, db.meta], async () => {
    await db.gyms.bulkPut(gyms);
    await db.gymMachines.bulkPut(machines);
    await db.userGyms.bulkPut(userGyms);
    await db.plans.put(plan);
    await db.planDays.bulkPut(days);
    await db.planDayExercises.bulkPut(pdes);
    await db.sessions.bulkPut(sessions);
    await db.sets.bulkPut(sets);
    await db.cardio.bulkPut(cardio);
    const ids: Ids = {
      cardio: cardio.map((x) => x.id),
      gyms: gyms.map((x) => x.id),
      gymMachines: machines.map((x) => x.id),
      userGyms: userGyms.map((x) => x.id),
      plans: [plan.id],
      planDays: days.map((x) => x.id),
      planDayExercises: pdes.map((x) => x.id),
      sessions: sessions.map((x) => x.id),
      sets: sets.map((x) => x.id),
    };
    await setMeta(KEY, ids);
  });
}

/** Beispieldaten entfernen – inklusive allem, was du im Beispiel-Gym selbst eingetragen hast. */
export async function removeDemo() {
  const ids = await getMeta<Ids>(KEY);
  if (!ids) return;
  const demoSessions = new Set([...ids.sessions, ...(await db.sessions.where('gymId').anyOf(ids.gyms).primaryKeys())]);
  const extraSets = await db.sets
    .where('sessionId')
    .anyOf([...demoSessions])
    .primaryKeys();
  const extraCardio = (await db.cardio.toArray()).filter((c) => c.sessionId && demoSessions.has(c.sessionId)).map((c) => c.id);
  await db.transaction('rw', [db.gyms, db.gymMachines, db.userGyms, db.plans, db.planDays, db.planDayExercises, db.sessions, db.sets, db.cardio, db.meta, db.outbox], async () => {
    for (const [table, list] of Object.entries(ids)) await db.table(table).bulkDelete(list);
    await db.sessions.bulkDelete([...demoSessions]);
    await db.sets.bulkDelete(extraSets);
    await db.cardio.bulkDelete(extraCardio);
    const gone = new Set<string>([...Object.values(ids).flat(), ...demoSessions, ...extraSets.map(String), ...extraCardio]);
    const queued = await db.outbox.toArray();
    await db.outbox.bulkDelete(queued.filter((e) => gone.has(e.rowId)).map((e) => e.seq!));
    await db.meta.delete(KEY);
  });
}
