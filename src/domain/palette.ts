/**
 * Farbschema: ein Orange (Tailwind `goal`) für das Wichtigste, trainiert und geschafft; sonst Weiß und Grau, auch für „gleich“ und „schwächer“.
 * Gelb nur für PRs, Violett nur für Cardio, Rot nur für Löschen und Fehler. Blau (`LOW`) nur für Muskeln mit zu wenig Sets pro Woche. Kein Grün. Die Muskelfiguren nutzen dasselbe Orange, für weniger Arbeit heller: muscleMap.ts.
 * palette.test.ts wacht darüber.
 */
export const BRAND = '#ff7a1a';
/** Muskel bekommt zu wenig Sets pro Woche (Fortschritt, Weekly Volume im Plan) */
export const LOW = '#6b86d8';
/** dunkles Orange: weitere Linie in Diagrammen */
export const BRAND_DEEP = '#b0591d';
export const PEACH = '#ffc49a';
export const WHITE = '#f2f2f7';
export const GREY = '#8e8e93';
export const LIGHT_GREY = '#d1d1d6';
export const DIM = '#636366';
export const BEST = '#ffd60a';
/** Cardio: Violett – klar anders als Kraft (Orange), dem Blau für „zu wenig“ und Bestwert-Gelb; Rot läse sich im Kalender wie „verpasst“ */
export const CARDIO = '#7d5bd9';

/** Reihenfolge für mehrere Linien (Gyms, Geräte) – gut unterscheidbar auf Schwarz */
export const SERIES = [BRAND, WHITE, PEACH, GREY, BRAND_DEEP, '#c7c7cc'];

export const TOOLTIP_STYLE = { borderRadius: 12, fontSize: 13, color: WHITE, background: '#1c1c1e', border: 'none' } as const;

/** Krafttraining im Kalender */
export const TRAINED = BRAND;
/** Kraft und Cardio am selben Tag: diagonal geteilt – oben links Kraft, unten rechts Cardio, dazwischen ein feiner dunkler Strich */
export const BOTH_DAY_BG = `linear-gradient(135deg, ${TRAINED} calc(50% - 1px), #000 calc(50% - 1px), #000 calc(50% + 1px), ${CARDIO} calc(50% + 1px))`;
/** Kalenderfarbe eines Tages: Kraft orange, Cardio violett, beides diagonal geteilt */
export const dayBackground = (trained: boolean, cardio: boolean) => (trained && cardio ? BOTH_DAY_BG : trained ? TRAINED : cardio ? CARDIO : undefined);
