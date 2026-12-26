/** Scheibenrechner: welche Scheiben pro Seite auf die Langhantel gehören */
export const BAR_KG = 20;
const PLATES = [20, 10, 5, 2.5, 1.25];

const BARBELL_IDS = new Set([
  'deadlift',
  'romanian-deadlift',
  'sumo-deadlift',
  'stiff-leg-deadlift',
  'deficit-deadlift',
  'box-squat',
  'zercher-squat',
  'push-press',
  'power-clean',
  'drag-curl',
  'jm-press',
  'behind-back-wrist-curl',
]);

/** Langhantel-Übung? (Name oder bekannte Katalog-IDs) */
export function isBarbell(e: { id: string; name: string }): boolean {
  if (/kurzhantel|maschine|smith|multipresse|kabel|trap ?bar/i.test(e.name)) return false;
  return /langhantel|\bLH\b|barbell/i.test(e.name) || BARBELL_IDS.has(e.id);
}

/** Scheiben pro Seite (größte zuerst); rest > 0, wenn sich das Gewicht nicht genau stecken lässt */
export function platesPerSide(totalKg: number, bar = BAR_KG): { plates: number[]; rest: number } | null {
  if (!(totalKg > bar)) return null;
  let side = Math.round(((totalKg - bar) / 2) * 1000) / 1000;
  const plates: number[] = [];
  for (const p of PLATES)
    while (side >= p - 1e-9) {
      plates.push(p);
      side = Math.round((side - p) * 1000) / 1000;
    }
  return { plates, rest: side };
}
