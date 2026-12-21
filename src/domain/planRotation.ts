export interface OrderedDay {
  id: string;
  order: number;
}

/** Der Tag nach dem zuletzt trainierten (zyklisch); ohne Historie der erste. */
export function nextPlanDay<T extends OrderedDay>(days: T[], lastDayId?: string): T | undefined {
  if (days.length === 0) return undefined;
  const sorted = [...days].sort((a, b) => a.order - b.order);
  const idx = lastDayId ? sorted.findIndex((d) => d.id === lastDayId) : -1;
  return sorted[(idx + 1) % sorted.length];
}

/**
 * Fälliger Tag: in Planreihenfolge nach dem zuletzt trainierten – aber Tage, die du im laufenden Durchgang
 * schon gemacht hast, werden übersprungen. Beispiel Push/Pull/Legs, zuletzt Legs, dann Pull: fällig ist Push
 * (nicht Legs, nur weil es in der Liste nach Pull kommt).
 * `recent`: zuletzt trainierte Tage, neuester zuerst.
 */
export function dueDay<T extends OrderedDay>(days: T[], recent: string[]): T | undefined {
  if (days.length === 0) return undefined;
  const sorted = [...days].sort((a, b) => a.order - b.order);
  const idx = sorted.findIndex((d) => d.id === recent[0]);
  if (idx < 0) return sorted[0];
  // laufender Durchgang: die letzten (Anzahl Tage − 1) Trainings
  const done = new Set(recent.slice(0, sorted.length - 1));
  for (let k = 1; k <= sorted.length; k++) {
    const d = sorted[(idx + k) % sorted.length];
    if (!done.has(d.id)) return d;
  }
  return sorted[(idx + 1) % sorted.length];
}
