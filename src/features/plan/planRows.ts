import { tn, tr } from '../../i18n';
import { splitSide } from '../../domain/exerciseDefaults';
import { plannedMinutes } from '../../domain/planBuilder';
import { DEFAULT_REST_SEC } from '../session/RestTimer';
import type { Exercise, PlanDayExercise } from '../../model/types';

export interface PlanRow<T extends PlanDayExercise = PlanDayExercise> {
  p: T;
  /** Gegenstück bei Übungen, die links und rechts getrennt erfasst sind */
  partner?: T;
}

/** Links/Rechts derselben Übung als eine Zeile */
export function pairSides<T extends PlanDayExercise>(list: T[], exercises: Map<string, Exercise>): PlanRow<T>[] {
  const used = new Set<string>();
  const side = (p: PlanDayExercise) => splitSide(exercises.get(p.exerciseId)?.name ?? '');
  return list.flatMap((p) => {
    if (used.has(p.id)) return [];
    used.add(p.id);
    const a = side(p);
    const partner = a.side
      ? list.find((x) => {
          const b = side(x);
          return !used.has(x.id) && b.side && b.side !== a.side && b.base.toLowerCase() === a.base.toLowerCase();
        })
      : undefined;
    if (partner) used.add(partner.id);
    return [{ p, partner }];
  });
}

/** „6 Übungen · ca. 55 min“ – ohne Rest Timer wird mit normalen Pausen gerechnet */
export function dayFacts(rows: PlanRow[], exercises: Map<string, Exercise>, restSec?: number) {
  const min = plannedMinutes(
    rows.map(({ p, partner }) => ({ exerciseId: p.exerciseId, sets: p.sets, sides: partner || exercises.get(p.exerciseId)?.unilateral ? 2 : 1 })),
    restSec || DEFAULT_REST_SEC,
  );
  return `${tn(rows.length, '{0} Übung', '{0} Übungen')} · ${tr('ca. {0} min', [Math.round(min / 5) * 5])}`;
}
