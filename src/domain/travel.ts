import { tr } from '../i18n';
/**
 * „Unterwegs (einmalig)“: ein Training ohne eigenes Gym (Urlaub, Hotel, Probetraining).
 * Es gibt keinen Gym-Eintrag und keine Geräte – Free Weights zählen normal, Maschinen-Werte nur zur Orientierung
 * (fremde Geräte sind nicht vergleichbar und verfälschen sonst die Steigerung zuhause).
 */
export const TRAVEL_GYM = 'unterwegs';
export const isTravel = (gymId?: string) => gymId === TRAVEL_GYM;
export const travelName = () => tr('Unterwegs');
/** Gym-Name für Anzeigen; unterwegs ohne Gym-Eintrag */
export const gymDisplayName = (gymId: string | undefined, name: string | undefined) => (isTravel(gymId) ? travelName() : (name ?? ''));
