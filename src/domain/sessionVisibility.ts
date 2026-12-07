import { tr } from '../i18n';
/**
 * Welche Übungen eines Trainings werden ausgeblendet (unten eingeklappt)?
 * - manuell „heute nicht“
 * - im Plan für dieses Gym ausgeschlossen („In X nicht mehr zeigen“)
 * - exakt gleiche Übung steht schon weiter oben
 * Alternativen werden bewusst nicht automatisch ausgeblendet – was im Plan steht, wird gezeigt.
 * (Fehlt ein Gerät im Gym, bleibt die Übung sichtbar – das Gerät entsteht beim ersten Satz.)
 * Übungen mit gespeicherten Sätzen werden nie ausgeblendet; „zurückgeholte“ bleiben sichtbar.
 */
export interface VisUnit {
  key: string;
  exerciseId: string;
  name: string;
  freeWeight?: boolean;
  hasMachineInGym: boolean;
  workSets: number;
  /** Seite bei einseitigen Übungen – Links/Rechts-Paare sind keine Alternativen zueinander */
  side?: 'links' | 'rechts';
  /** Im Plan für dieses Gym ausgeblendet */
  gymExcluded?: boolean;
}

export type HiddenReason = { type: 'skipped' } | { type: 'duplicate'; of: string } | { type: 'gymExcluded' };

export function hiddenUnits(units: VisUnit[], skipped: string[] = [], shown: string[] = []): Map<string, HiddenReason> {
  const out = new Map<string, HiddenReason>();
  for (const u of units) {
    if (u.workSets > 0) continue;
    if (skipped.includes(u.key)) {
      out.set(u.key, { type: 'skipped' });
      continue;
    }
    if (shown.includes(u.key)) continue;
    if (u.gymExcluded) {
      out.set(u.key, { type: 'gymExcluded' });
      continue;
    }
    // exakt gleiche Übung schon weiter oben (z. B. aus einem Plan für mehrere Gyms) → nur einmal zeigen
    const first = units.find((x) => x.exerciseId === u.exerciseId && x.side === u.side && !x.gymExcluded);
    if (first && first.key !== u.key && !skipped.includes(first.key)) {
      out.set(u.key, { type: 'duplicate', of: first.name });
      continue;
    }
  }
  return out;
}

export const REASON_TEXT = (r: HiddenReason) =>
  r.type === 'skipped' ? tr('heute nicht') : r.type === 'duplicate' ? tr('gleiche Übung steht schon oben') : tr('in diesem Gym nicht im Plan');
