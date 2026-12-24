/**
 * Empfohlener Plan aus den Antworten der Einrichtung: Vorlage + Zeit + Ziel + Erfahrung + Geräte → fertige Tage.
 * Regel: Erst bekommt jeder große Muskel genug Sets, dann wird auf die Zeit gekürzt (von hinten, kleine Übungen zuerst).
 * Ziel: „stärker werden“ = schwere Übungen mit 4 Sets und längeren Pausen, „fit“/„abnehmen“ = rund 10 Minuten kürzer.
 */
import { pickTemplateDay, type DayContext } from './dayPlan';
import { planVolume, shortMuscles, type MuscleVolume } from './planVolume';
import { rankTemplates, repStyleFor, type Profile } from './recommend';
import { repsFor, isCompound, slotById, TEMPLATES, type GearKind, type GearStyle } from './slots';

/** Angaben aus dem Katalog (als Parameter, damit die Regeln ohne Katalog auskommen) */
export interface PlanCatalog {
  kind: (exerciseId: string) => GearKind;
  muscle: (exerciseId: string) => string | undefined;
}
export interface PlanItem {
  slotId: string;
  exerciseId: string;
  sets: number;
  repMin: number;
  repMax: number;
}
export interface BuiltDay {
  name: string;
  items: PlanItem[];
  /** geschätzte Dauer mit den Pausen des Plans */
  minutes: number;
}
export interface BuiltPlan {
  templateId: string;
  name: string;
  freq: number;
  /** Pause in Sekunden nach Isolationsübungen (Compound: +1 Minute, wie im Rest Timer) */
  restSec: number;
  days: BuiltDay[];
  volume: MuscleVolume[];
}

const SET_SEC = 40;
const COMPOUND_EXTRA_SEC = 60;
const WARMUP_MIN = 5;
/** Einstellen und Wechsel je Übung, soweit es nicht in die Pause fällt */
const CHANGE_MIN = 1;
/** so viele Minuten darf ein Tag über der Wunschzeit liegen, bevor gekürzt wird */
const tolerance = (minutes: number) => (minutes <= 45 ? 5 : 2);
/** fit bleiben, abnehmen: Luft für Cardio */
const CARDIO_MIN = 10;

export const templateFreq = (p: Pick<Profile, 'days'>) => Math.max(2, Math.min(6, p.days));
const heavy = (p: Profile) => p.goal === 'strength' && p.experience !== 'new' && p.days > 2;
const casual = (p: Profile) => p.goal === 'fit' || p.goal === 'lose';

/** Pausen des Plans: bei 45 Minuten knapp über 1 min (Compound eine Minute mehr) – kostet kaum Muskelaufbau (Singer 2024); für mehr Kraft länger */
export const planRest = (p: Profile) => (p.minutes <= 45 ? (heavy(p) ? 90 : 70) : heavy(p) ? 120 : 90);

const isCompoundSlot = (it: Pick<PlanItem, 'slotId'>) => !!slotById(it.slotId)?.compound;
export const dayMinutes = (items: Pick<PlanItem, 'slotId' | 'sets'>[], restSec: number) =>
  WARMUP_MIN + items.reduce((a, it) => a + CHANGE_MIN + (it.sets * (SET_SEC + restSec + (isCompoundSlot(it) ? COMPOUND_EXTRA_SEC : 0))) / 60, 0);

/** Dauer eines gespeicherten Tages; Übungen links/rechts brauchen pro Set die doppelte Zeit */
export const plannedMinutes = (items: { exerciseId: string; sets: number; sides?: number }[], restSec: number) =>
  WARMUP_MIN + items.reduce((a, it) => a + CHANGE_MIN + (it.sets * (SET_SEC * (it.sides ?? 1) + restSec + (isCompound(it.exerciseId) ? COMPOUND_EXTRA_SEC : 0))) / 60, 0);

export function buildPlan(templateId: string, p: Profile, catalog: PlanCatalog, opts: { gear?: GearStyle; ctx?: DayContext } = {}): BuiltPlan {
  const t = TEMPLATES.find((x) => x.id === templateId);
  if (!t) throw new Error(`Vorlage ${templateId} fehlt`);
  const freq = templateFreq(p);
  const restSec = planRest(p);
  const tier = p.minutes <= 45 ? 1 : p.minutes <= 60 ? 2 : 3;
  const style = repStyleFor(p);
  const pref = opts.gear && { style: opts.gear, kind: catalog.kind };

  const pick = (hinge: string) => {
    const before = new Set<string>();
    return t.days.map((d) => {
      const entries = d.plan.filter((e) => e[tier] > 0).map(([slot, ...sets]) => ({ slotId: slot === 'hinge' ? hinge : slot, sets: sets[tier - 1] }));
      // Compound zuerst, sonst Reihenfolge der Vorlage
      entries.sort((a, b) => Number(isCompoundSlot(b)) - Number(isCompoundSlot(a)));
      const ex = pickTemplateDay(
        entries.map((e) => e.slotId),
        opts.ctx,
        pref,
        t.noRepeat ? before : undefined,
      );
      for (const id of ex) before.add(id);
      return entries.map(({ slotId, sets }, i): PlanItem => ({ ...repsFor(slotById(slotId)!, style), slotId, exerciseId: ex[i], sets }));
    });
  };
  const volume = (days: PlanItem[][]) =>
    planVolume({ perWeek: freq, days: days.map((items) => ({ items: items.map((it) => ({ exerciseId: it.exerciseId, muscle: catalog.muscle(it.exerciseId), sets: it.sets })) })) });

  let days = pick('hinge');
  // nur Maschinen: Hüftstrecken trifft dort vor allem das Gesäß – reicht es für die Beinrückseite nicht, zweiter Beinbeuger
  if (shortMuscles(volume(days)).includes('Beinbeuger')) {
    const alt = pick('leg-curl-2');
    if (!shortMuscles(volume(alt)).includes('Beinbeuger')) days = alt;
  }

  if (heavy(p)) for (const d of days) for (const it of d.slice(0, tier === 1 ? 1 : 2)) if (isCompoundSlot(it)) it.sets = 4;

  const start = shortMuscles(volume(days)).length;
  /** Änderung ausprobieren; zurücknehmen, wenn dadurch ein großer Muskel zu kurz kommt */
  const attempt = (change: () => () => void) => {
    const undo = change();
    if (shortMuscles(volume(days)).length <= start) return true;
    undo();
    return false;
  };
  const fewer = (it: PlanItem) => attempt(() => (it.sets--, () => void it.sets++));
  const without = (d: PlanItem[], k: number) =>
    attempt(() =>
      (
        (it) => () =>
          void d.splice(k, 0, it)
      )(d.splice(k, 1)[0]),
    );

  const limit = p.minutes + (casual(p) && p.minutes > 45 ? -CARDIO_MIN : tolerance(p.minutes));
  /** eine Kürzung: von hinten ein Set weniger (mindestens 2), sonst eine Übung weniger; die ersten zwei Übungen bleiben */
  const shorten = (d: PlanItem[]) => {
    const small = d.map((_, k) => d.length - 1 - k).filter((k) => k >= 2 && (heavy(p) || !isCompoundSlot(d[k])));
    return small.some((k) => d[k].sets > 2 && fewer(d[k])) || small.some((k) => without(d, k));
  };
  for (const d of days) while (dayMinutes(d, restSec) > limit && shorten(d));
  // Einsteiger: kleine Übungen mit 2 Sets, wo das reicht und das Training nicht viel kürzer wird als gewünscht
  if (p.experience === 'new')
    for (const d of days) for (const it of [...d].reverse()) if (!isCompoundSlot(it) && it.sets === 3 && dayMinutes(d, restSec) > p.minutes - 5) fewer(it);

  return {
    templateId,
    name: t.name,
    freq,
    restSec,
    days: days.map((items, i) => ({ name: t.days[i].name, items, minutes: dayMinutes(items, restSec) })),
    volume: volume(days),
  };
}

/** ab so vielen Minuten über der Wunschzeit wird ein Plan nicht mehr angeboten */
export const MAX_OVER = 7;

/** Passt der Plan? Jeder große Muskel bekommt genug, und kein Tag dauert deutlich länger als gewünscht. */
export const planFits = (b: BuiltPlan, minutes: number) => !shortMuscles(b.volume).length && b.days.every((d) => d.minutes <= minutes + MAX_OVER);

/** Vorlagen zum Aussuchen: erst die Empfehlungen, für Erfahrene auch weitere – alternativ nur, was zu Tagen und Zeit wirklich passt */
export const templatesFor = (p: Profile, catalog: PlanCatalog, gear?: GearStyle): string[] =>
  [...new Set([...rankTemplates(p), ...(p.experience === 'long' ? TEMPLATES.map((t) => t.id) : [])])].filter(
    (id, i) => i === 0 || planFits(buildPlan(id, p, catalog, { gear }), p.minutes),
  );
