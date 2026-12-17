import { trName } from '../i18n';
/**
 * Lange Übungsnamen lesbar machen: Klammerzusätze werden zu kleinen Kürzel-Chips
 * („Schrägbankdrücken (Kurzhantel)“ → „Schrägbankdrücken“ + „Kurzhantel“), Namen dürfen zweizeilig umbrechen
 * statt mit „…“ abgeschnitten zu werden.
 */
const ABBR: Record<string, string> = {
  // ausgeschrieben: Einsteiger kennen „KH/LH“ oft nicht
  kurzhantel: 'Kurzhantel',
  langhantel: 'Langhantel',
  maschine: 'Maschine',
  kabel: 'Kabel',
  multipresse: 'Multipresse',
  links: 'links',
  rechts: 'rechts',
  unterstützt: 'unterstützt',
  'high row': 'High Row',
  'belt squat': 'Belt Squat',
};

export function splitName(name: string): { title: string; tags: string[] } {
  const tags: string[] = [];
  let title = name.trim();
  // mehrere Klammerzusätze am Ende nacheinander abtrennen
  for (let m = title.match(/^(.*?)\s*\(([^()]+)\)\s*$/); m; m = title.match(/^(.*?)\s*\(([^()]+)\)\s*$/)) {
    title = m[1].trim();
    tags.unshift(ABBR[m[2].trim().toLowerCase()] ?? m[2].trim());
  }
  // Gerätewort mitten im Namen („Schrägbankdrücken Kurzhantel 30°“) ebenfalls als Chip
  for (const [word, abbr] of [
    ['Kurzhantel', 'Kurzhantel'],
    ['Langhantel', 'Langhantel'],
  ] as const) {
    const re = new RegExp(`\\s+${word}(?=\\s|$)`, 'i');
    if (re.test(title) && !tags.includes(abbr)) {
      title = title.replace(re, '').trim();
      tags.unshift(abbr);
    }
  }
  return { title: title || name, tags };
}

/** Produktlinien kürzen: „ROC-IT Selectorized“ → „ROC-IT“, „Insignia Series“ → „Insignia“ */
export const shortLine = (line?: string) =>
  (line ?? '')
    .replace(/\s+(Selectorized|Series)$/i, '')
    .replace(/Plate[- ]Loaded/i, 'Plate')
    .trim();

export function ExerciseName({ name, className = '', tagClassName = '' }: { name: string; className?: string; tagClassName?: string }) {
  const { title: rawTitle, tags: rawTags } = splitName(name);
  const title = trName(rawTitle);
  // „Maschine“ sagt die Gerätezeile darunter schon – kein Chip
  const tags = rawTags.filter((x) => x !== 'Maschine').map((x) => trName(x));
  return (
    <span className={`line-clamp-2 hyphens-auto break-words ${className}`}>
      {title}
      {tags.map((t) => (
        <span
          key={t}
          className={`ml-1.5 inline-block translate-y-[-1px] rounded-md bg-slate-800 px-1.5 align-middle text-xs font-semibold leading-5 text-slate-300 ${tagClassName}`}
        >
          {t}
        </span>
      ))}
    </span>
  );
}
