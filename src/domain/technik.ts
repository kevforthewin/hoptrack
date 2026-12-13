/**
 * „Technik“: 3D-Ansicht und Vorschaubild einer Übung.
 * Ohne three.js – kann überall in der App importiert werden.
 */
import { ALL_MOVEMENTS, movementViewsFor } from './exerciseLibrary';
import { isFront } from './movement';

/** Front-/Rückansichten mit Seiten-Gegenstück: in 3D dieselbe Bewegung */
export const SAME_AS: Record<string, string> = {
  'squat-front': 'squat',
  'pulldown-back': 'pulldown',
  'pullup-back': 'pullup',
  'face-pull-back': 'face-pull',
  'shoulder-press': 'shoulder-press-side',
};

const BY_ID = new Map(ALL_MOVEMENTS.map((m) => [m.id, m]));

/** 3D-Bewegung zu den Ansichten einer Übung (Seitenansicht bevorzugt) */
export function technikKey(ids: string[]): string | undefined {
  const sorted = ids.filter((id) => BY_ID.has(id)).sort((a, b) => Number(isFront(BY_ID.get(a)!)) - Number(isFront(BY_ID.get(b)!)));
  const id = sorted[0];
  return id ? (SAME_AS[id] ?? id) : undefined;
}

/** alle 3D-Bewegungen (je eine Vorschau) */
export const TECHNIK_KEYS = [...new Set(ALL_MOVEMENTS.map((m) => SAME_AS[m.id] ?? m.id))];

export const thumbUrl = (key: string) => `${import.meta.env.BASE_URL}technik/${key}.webp`;
export const videoUrl = (key: string, ext: 'webm' | 'mp4') => `${import.meta.env.BASE_URL}technik/${key}.${ext}`;

export function technikFor(ex: { id: string; name: string }) {
  const views = movementViewsFor(ex);
  const key = technikKey(views.map((v) => v.id));
  return key ? { views, key, thumb: thumbUrl(key) } : undefined;
}
