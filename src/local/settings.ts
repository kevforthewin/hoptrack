import { useLiveQuery } from 'dexie-react-hooks';
import { getMeta, setMeta } from './db';

/** Ein-/Aus-Einstellungen (Profil → Einstellungen), lokal pro Gerät */
export const TOGGLES = {
  /** Scheiben pro Seite unter dem Gewicht bei Langhantel-Übungen */
  plateCalc: true,
  /** Ton am Ende der Pause */
  restSound: false,
  /** Bildschirm während des Trainings nicht ausschalten */
  keepAwake: false,
  /** Startseite erinnert an eine Sicherung, solange kein Konto angemeldet ist */
  backupReminder: true,
  /** im Set-Editor fragen, wie viele Reps noch drin gewesen wären (für die Steigerung) */
  effortInput: false,
} as const;
export type Toggle = keyof typeof TOGGLES;

export const getToggle = async (k: Toggle) => (await getMeta<boolean>(k)) ?? TOGGLES[k];
export const useToggle = (k: Toggle) => useLiveQuery(() => getToggle(k), [k]);
export const setToggle = (k: Toggle, v: boolean) => setMeta(k, v);
