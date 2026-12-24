import { tr } from '../i18n';
/** Pläne aus Vorlagen anlegen und Plätze im Gym auflösen. */
import { slotById, TEMPLATES, type GearStyle } from '../domain/slots';
import { buildPlan, type BuiltPlan } from '../domain/planBuilder';
import type { Profile } from '../domain/recommend';
import { planCatalog } from '../catalog/catalog';
import { fixSlots } from '../domain/slotMigration';
import { dayContext } from './dayPlan';
import { daysInGym } from './gymPlan';
import { planDuplicates } from '../domain/planDedupe';
import { dueDay } from '../domain/planRotation';
import { all, db, getMeta, patch, remove, save, setMeta } from './db';
import { isDeloadWeek, nextDeloadWeek, type DeloadOverride } from '../domain/deload';
import { weekStart } from '../domain/insights';
import type { SharedPlan } from '../domain/planShare';

/** Empfohlenen Plan berechnen, passend zu den Geräten im Gym – gespeichert wird erst mit `savePlan` */
export async function planFor(templateId: string, profile: Profile, opts: { gear?: GearStyle; gymId?: string } = {}): Promise<BuiltPlan> {
  const ctx = opts.gymId ? (await dayContext(opts.gymId)).ctx : undefined;
  return buildPlan(templateId, profile, planCatalog, { gear: opts.gear, ctx });
}

/** Berechneten Plan mit festen Übungen speichern, Wochenziel setzen */
export async function savePlan(built: BuiltPlan) {
  // Häufigkeit steht beim Wochenziel, nicht im Namen
  const plan = await save('plans', { name: built.name, order: (await all('plans')).length });
  for (const [i, d] of built.days.entries()) {
    const day = await save('planDays', { planId: plan.id, name: d.name, order: i });
    for (const [k, { exerciseId, sets, repMin, repMax }] of d.items.entries()) await save('planDayExercises', { planDayId: day.id, exerciseId, order: k, sets, repMin, repMax });
  }
  await setMeta('weeklyGoal', built.freq);
  // als HopTrack-Empfehlung kennzeichnen (Plan-Übersicht), Pause des Plans merken
  await setMeta('recommendedPlans', { ...((await getMeta<Record<string, string>>('recommendedPlans')) ?? {}), [plan.id]: built.templateId });
  await setMeta('planRest', { ...((await getMeta<Record<string, number>>('planRest')) ?? {}), [plan.id]: built.restSec });
  return plan;
}

/** Vorlage direkt als Plan anlegen (ohne Angaben: Standard-Häufigkeit, 60 Minuten) */
export async function createPlanFromTemplate(templateId: string, profile: Partial<Profile> = {}, opts: { gear?: GearStyle; gymId?: string } = {}) {
  const days = TEMPLATES.find((t) => t.id === templateId)?.frequencies[0] ?? 3;
  return savePlan(await planFor(templateId, { experience: 'some', goal: 'build', days, minutes: 60, ...profile }, opts));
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

/** Plan in das Teilen-Format umwandeln, mit den Übungen aus einem Gym */
export async function exportPlan(planId: string, gymId = ''): Promise<SharedPlan> {
  const [plan, days, pdes, exercises, perWeek] = await Promise.all([
    db.plans.get(planId),
    all('planDays'),
    all('planDays').then((ds) =>
      daysInGym(
        ds.filter((d) => d.planId === planId).map((d) => d.id),
        gymId,
      ),
    ),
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
  for (const u of update) await patch('planDayExercises', u.id, { sets: u.sets, skipGyms: u.skipGyms, ...('gyms' in u ? { gyms: u.gyms } : {}) });
  for (const id of rm) await remove('planDayExercises', id);
  return rm.length;
}

/** Plan aktivieren; die Pause im Rest Timer folgt dem Plan, solange du sie nicht selbst geändert hast */
export async function setActivePlan(planId: string) {
  await setMeta('activePlanId', planId);
  const rest = (await getMeta<Record<string, number>>('planRest'))?.[planId];
  if (!rest) return;
  const [current, fromPlan] = await Promise.all([getMeta<number>('restSec'), getMeta<number>('restFromPlan')]);
  if (current !== undefined && current !== fromPlan) return;
  await setMeta('restSec', rest);
  await setMeta('restFromPlan', rest);
}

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
