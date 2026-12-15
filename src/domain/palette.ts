/**
 * Farbschema wie im Rundgang: Orange als Akzent, dazu Pfirsich, Weiß und Grau.
 * Grün nur für „besser/geschafft“, Gelb nur für Bestwerte, Violett für Cardio. Alle Diagramme nutzen diese Werte.
 */
export const BRAND = '#ff6a2c';
export const BRAND_SOFT = '#ff8a50';
export const PEACH = '#ffbf9b';
export const WHITE = '#f2f2f7';
export const GREY = '#8e8e93';
export const DIM = '#636366';
export const GOOD = '#30d158';
export const BEST = '#ffd60a';
/** Cardio: Violett – klar anders als Kraft (Grün/Orange), Muskel-Rot und Bestwert-Gelb; Rot läse sich im Kalender wie „verpasst“ */
export const CARDIO = '#7d5bd9';

/** Reihenfolge für mehrere Linien (Gyms, Geräte) – gut unterscheidbar auf Schwarz */
export const SERIES = [BRAND, WHITE, PEACH, GREY, BRAND_SOFT, '#c7c7cc'];

export const TOOLTIP_STYLE = { borderRadius: 12, fontSize: 13, color: WHITE, background: '#1c1c1e', border: 'none' } as const;

/** Krafttraining im Kalender (Tailwind emerald-400) */
export const TRAINED = '#34d399';
/** Kraft und Cardio am selben Tag: diagonal geteilt – oben links Kraft, unten rechts Cardio, dazwischen ein feiner dunkler Strich */
export const BOTH_DAY_BG = `linear-gradient(135deg, ${TRAINED} calc(50% - 1px), #000 calc(50% - 1px), #000 calc(50% + 1px), ${CARDIO} calc(50% + 1px))`;
/** Kalenderfarbe eines Tages: Kraft grün, Cardio violett, beides diagonal geteilt */
export const dayBackground = (trained: boolean, cardio: boolean) => (trained && cardio ? BOTH_DAY_BG : trained ? TRAINED : cardio ? CARDIO : undefined);
