import { tr } from '../i18n';
/** Pläne aus Vorlagen anlegen und Plätze im Gym auflösen. */
import { repsFor, slotById, slotsForTime, TEMPLATES, type GearStyle, type RepStyle } from '../domain/slots';
import { gearKindOf } from '../catalog/catalog';
import { pickTemplateDay } from '../domain/dayPlan';
import { fixSlots } from '../domain/slotMigration';
import { dayContext } from './dayPlan';
import { planDuplicates } from '../domain/planDedupe';
import { dueDay } from '../domain/planRotation';
import { all, db, getMeta, patch, remove, save, setMeta } from './db';
import { isDeloadWeek, nextDeloadWeek, type DeloadOverride } from '../domain/deload';
import { weekStart } from '../domain/insights';
import type { SharedPlan } from '../domain/planShare';

/**
 * Plan aus einer Vorlage: je Platz wird einmal die passende Übung fürs Gym gewählt und fest gespeichert.
 * @param style Wdh.-Bereich (true = easy: Einsteiger/„fit bleiben“, Grundübungen mit 8–12 Wdh.)
 * @param minutes Zeit pro Training: ca. 45 → höchstens 5 Übungen, über 60 → eine Übung mehr
 * @param gear Vorliebe Maschinen / gemischt / Freihantel (ohne: Standard-Reihenfolge der Plätze)
 */
export async function createPlanFromTemplate(templateId: string, frequency?: number, style: RepStyle | boolean = false, gymId?: string, minutes?: number, gear?: GearStyle) {
  const t = TEMPLATES.find((x) => x.id === templateId);
  if (!t) throw new Error(tr('Vorlage nicht gefunden'));
  const freq = frequency ?? t.frequencies[0];
  const plans = await all('plans');
  // Häufigkeit steht beim Wochenziel, nicht im Namen
  const name = t.name;
  const plan = await save('plans', { name, order: plans.length });
  const ctx = gymId ? (await dayContext(gymId)).ctx : undefined;
  for (const [i, d] of t.days.entries()) {
    const day = await save('planDays', { planId: plan.id, name: d.name, order: i });
    const slots = slotsForTime(d, minutes);
    const picked = pickTemplateDay(slots, ctx, gear && { style: gear, kind: gearKindOf });
    for (const [k, slotId] of slots.entries()) {
      await save('planDayExercises', { planDayId: day.id, exerciseId: picked[k], order: k, ...repsFor(slotById(slotId)!, style) });
    }
  }
  await setMeta('weeklyGoal', freq);
  // als HopTrack-Empfehlung kennzeichnen (Plan-Übersicht)
  await setMeta('recommendedPlans', { ...((await getMeta<Record<string, string>>('recommendedPlans')) ?? {}), [plan.id]: templateId });
  return plan;
}

/** Alte Bewegungsplätze einmalig in feste Übungen umwandeln (mit Ersatz pro Gym aus deinen Trainings) */
export async function fixSlotEntries() {
  const pdes = (await all('planDayExercises')).filter((p) => p.slotId);
  if (!pdes.length) return 0;
  const [sessions, worked] = await Promise.all([all('sessions'), sessionsWithWork()]);
  for (const f of fixSlots(
    pdes,
    sessions.filter((s) => worked.has(s.id)),
  ))
    await patch('planDayExercises', f.id, { exerciseId: f.exerciseId, insteadIn: f.insteadIn, slotId: undefined });
  await dedupePlanEntries();
  return pdes.length;
}

/** IDs der Trainings mit mindestens einem Satz oder Cardio – nur gestartete, leere zählen nicht */
export async function sessionsWithWork(): Promise<Set<string>> {
  const [sets, cardio] = await Promise.all([all('sets'), all('cardio')]);
  return new Set([...sets.map((s) => s.sessionId), ...cardio.map((c) => c.sessionId).filter((x): x is string => !!x)]);
}

/** Nächster Trainingstag im aktiven Plan: in Planreihenfolge, im laufenden Durchgang schon trainierte Tage übersprungen; ohne Verlauf der erste Tag. */
export async function suggestNextDay(): Promise<string | undefined> {
  const [plan, sessions, days, worked] = await Promise.all([activePlan(), all('sessions'), all('planDays'), sessionsWithWork()]);
  if (!plan) return undefined;
  const planDays = days.filter((d) => d.planId === plan.id).sort((a, b) => a.order - b.order);
  const recent = sessions
    .filter((s) => worked.has(s.id) && planDays.some((d) => d.id === s.planDayId))
    .sort((a, b) => b.startedAt - a.startedAt)
    .map((s) => s.planDayId!);
  return dueDay(planDays, recent)?.id;
}

/** Aktiver Plan: selbst gewählt, sonst Plan des zuletzt trainierten Plantags, sonst der erste Plan */
export async function activePlan() {
  const [plans, days, sessions, chosen] = await Promise.all([all('plans'), all('planDays'), all('sessions'), getMeta<string>('activePlanId')]);
  const picked = plans.find((p) => p.id === chosen);
  if (picked) return picked;
  const last = sessions.filter((s) => s.planDayId).sort((a, b) => b.startedAt - a.startedAt)[0];
  const planId = days.find((d) => d.id === last?.planDayId)?.planId;
  return plans.find((p) => p.id === planId) ?? [...plans].sort((a, b) => a.order - b.order)[0];
}

/** Beginn des Plans = erstes Training mit einem Tag dieses Plans */
export async function planStart(planId: string): Promise<number | undefined> {
  const dayIds = new Set((await all('planDays')).filter((d) => d.planId === planId).map((d) => d.id));
  const starts = (await all('sessions')).filter((s) => s.planDayId && dayIds.has(s.planDayId)).map((s) => s.startedAt);
  return starts.length ? Math.min(...starts) : undefined;
}

export interface DeloadState {
  active: boolean;
  manual: boolean;
  plan?: { id: string; name: string; deloadEvery?: number };
  next?: number;
}

/** Ist diese Woche Deload? (automatisch nach Plan-Intervall oder manuell gesetzt) */
export async function deloadState(now = Date.now()): Promise<DeloadState> {
  const plan = await activePlan();
  const override = (await getMeta<DeloadOverride>('deloadOverride')) ?? null;
  const start = plan ? await planStart(plan.id) : undefined;
  const manual = !!override && override.week === weekStart(now);
  return {
    active: isDeloadWeek({ every: plan?.deloadEvery, planStart: start, override, now }),
    manual,
    plan: plan && { id: plan.id, name: plan.name, deloadEvery: plan.deloadEvery },
    next: nextDeloadWeek(plan?.deloadEvery, start ?? now, now),
  };
}

/** Diese Woche manuell als Deload markieren / normal trainieren */
export async function setDeloadThisWeek(on: boolean | null, now = Date.now()) {
  if (on === null) await setMeta('deloadOverride', null);
  else await setMeta('deloadOverride', { week: weekStart(now), on } satisfies DeloadOverride);
}

/** Plan in das Teilen-Format umwandeln */
export async function exportPlan(planId: string): Promise<SharedPlan> {
  const [plan, days, pdes, exercises, perWeek] = await Promise.all([
    db.plans.get(planId),
    all('planDays'),
    all('planDayExercises'),
    all('exercises'),
    getMeta<number>('weeklyGoal'),
  ]);
  if (!plan) throw new Error(tr('Plan nicht gefunden'));
  const myDays = days.filter((d) => d.planId === planId).sort((a, b) => a.order - b.order);
  const used = new Set<string>();
  const out: SharedPlan = {
    v: 1,
    name: plan.name,
    perWeek,
    deloadEvery: plan.deloadEvery,
    days: myDays.map((d) => ({
      n: d.name,
      x: pdes
        .filter((p) => p.planDayId === d.id)
        .sort((a, b) => a.order - b.order)
        .map((p) => {
          used.add(p.exerciseId);
          return { e: p.exerciseId, k: p.sets, a: p.repMin, b: p.repMax };
        }),
    })),
  };
  // eigene Übungen mitgeben (Katalog-Übungen kennt jede App)
  const custom = exercises.filter((e) => used.has(e.id) && e.createdBy);
  if (custom.length) out.ex = custom.map(({ id, name, type, muscleGroup, split, freeWeight }) => ({ id, name, type, muscleGroup, split, freeWeight }));
  return out;
}

/** Geteilten Plan als eigenen Plan anlegen */
export async function importSharedPlan(p: SharedPlan) {
  const known = new Set((await all('exercises')).map((e) => e.id));
  for (const e of p.ex ?? []) if (!known.has(e.id)) await save('exercises', e);
  const exists = new Set((await all('exercises')).map((e) => e.id));
  const plan = await save('plans', { name: p.name, order: (await all('plans')).length, deloadEvery: p.deloadEvery });
  for (const [i, d] of p.days.entries()) {
    const day = await save('planDays', { planId: plan.id, name: d.n, order: i });
    for (const [k, it] of d.x.entries()) {
      // ältere geteilte Pläne enthalten noch Bewegungsplätze → erste Alternative als feste Übung
      const exerciseId = exists.has(it.e) ? it.e : slotById(it.s)?.alternatives[0];
      if (!exerciseId) continue; // unbekannte Übung → weglassen
      await save('planDayExercises', { planDayId: day.id, exerciseId, order: k, sets: it.k, repMin: it.a, repMax: it.b });
    }
  }
  if (p.perWeek) await setMeta('weeklyGoal', p.perWeek);
  return plan;
}

/** Doppelte Übungen pro Trainingstag zusammenführen (z. B. aus einem importierten Plan für mehrere Gyms) */
export async function dedupePlanEntries() {
  const { remove: rm, update } = planDuplicates(await all('planDayExercises'));
  for (const u of update) await patch('planDayExercises', u.id, { sets: u.sets, skipGyms: u.skipGyms });
  for (const id of rm) await remove('planDayExercises', id);
  return rm.length;
}

export const setActivePlan = (planId: string) => setMeta('activePlanId', planId);

/** Planname ohne alte Häufigkeitsangabe („Ganzkörper (3×/Woche)“ → „Ganzkörper“) */
export const planTitle = (name: string) => name.replace(/\s*\(\d+×\/(Woche|week)\)\s*$/i, '') || name;

/** Einmalig: Vorlagen-Namen „Ganzkörper (A/B)“ auf den in der Community üblichen Begriff „Full Body“ umstellen */
export async function renameFullBody() {
  if (await getMeta<boolean>('renamedFullBody')) return;
  const map: Record<string, string> = { Ganzkörper: 'Full Body', 'Ganzkörper A': 'Full Body A', 'Ganzkörper B': 'Full Body B' };
  for (const p of await all('plans')) if (map[p.name]) await patch('plans', p.id, { name: map[p.name] });
  for (const d of await all('planDays')) if (map[d.name]) await patch('planDays', d.id, { name: map[d.name] });
  await setMeta('renamedFullBody', true);
}
