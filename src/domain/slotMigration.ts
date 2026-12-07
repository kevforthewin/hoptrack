/**
 * Bewegungsplätze abschaffen: Plan-Einträge mit Platz („Horizontal drücken“) werden zu festen Übungen.
 *
 * Übung = die, die du im meistbesuchten Gym zuletzt dafür gemacht hast (sonst die bisherige Standard-Übung).
 * Hast du in einem anderen Gym etwas anderes gemacht, wird das zum Ersatz „in diesem Gym statt …“.
 * Dein Verlauf bleibt unverändert – Sätze hängen an der Übung, nicht am Platz.
 */
export interface SlotPde {
  id: string;
  exerciseId: string;
  slotId?: string;
  insteadIn?: Record<string, string>;
}

export interface SlotSession {
  id: string;
  gymId: string;
  startedAt: number;
  exerciseFor?: Record<string, string>;
}

export interface SlotFix {
  id: string;
  exerciseId: string;
  insteadIn?: Record<string, string>;
}

export function fixSlots(pdes: SlotPde[], sessions: SlotSession[]): SlotFix[] {
  return pdes
    .filter((p) => p.slotId)
    .map((p) => {
      // je Gym: Anzahl Trainings und zuletzt gemachte Übung für diesen Platz
      const perGym = new Map<string, { n: number; last: number; ex: string }>();
      for (const s of sessions) {
        const ex = s.exerciseFor?.[p.id];
        if (!ex) continue;
        const g = perGym.get(s.gymId) ?? { n: 0, last: -Infinity, ex };
        g.n++;
        if (s.startedAt >= g.last) {
          g.last = s.startedAt;
          g.ex = ex;
        }
        perGym.set(s.gymId, g);
      }
      const ranked = [...perGym.entries()].sort((a, b) => b[1].n - a[1].n || b[1].last - a[1].last);
      const exerciseId = ranked[0]?.[1].ex ?? p.exerciseId;
      const insteadIn: Record<string, string> = { ...(p.insteadIn ?? {}) };
      for (const [gym, g] of ranked.slice(1)) if (g.ex !== exerciseId && !insteadIn[gym]) insteadIn[gym] = g.ex;
      return { id: p.id, exerciseId, insteadIn: Object.keys(insteadIn).length ? insteadIn : undefined };
    });
}
