/**
 * Mehrsprachigkeit im gettext-Stil: Der deutsche Text ist der Schlüssel, `t()` schlägt ihn im
 * Wörterbuch der aktiven Sprache nach (fehlt er, bleibt er deutsch). Platzhalter: {0}, {1} … oder {name}.
 * Sprachwechsel lädt die App neu – so bleiben alle Texte konsistent, ohne dass jede Komponente
 * auf Änderungen hören muss.
 */
import { en } from './en';

export type Lang = 'de' | 'en';
const KEY = 'hoptrack-lang';

function readSetting(): Lang | 'auto' {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'de' || v === 'en' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

function detect(): Lang {
  const s = readSetting();
  if (s !== 'auto') return s;
  const langs = typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language]);
  return langs.some((l) => l?.toLowerCase().startsWith('de')) || !langs.length ? 'de' : 'en';
}

export const lang: Lang = typeof window === 'undefined' || import.meta.env?.MODE === 'test' ? 'de' : detect();
export const LOCALE = lang === 'de' ? 'de-DE' : 'en-GB';
export const langSetting = readSetting;

export function setLang(v: Lang | 'auto') {
  try {
    if (v === 'auto') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, v);
  } catch {
    /* ohne Speicher bleibt es bei der Erkennung */
  }
  window.location.reload();
}

// Wörterbuch synchron laden: auch Texte, die schon beim Laden eines Moduls entstehen, sind übersetzt
let dict: Record<string, string> = lang === 'en' ? en : {};

export async function initI18n() {
  document.documentElement.lang = lang;
}

type Val = string | number | boolean | null | undefined;
type Vars = Val[] | Record<string, Val>;

export function t(text: string, vars?: Vars): string {
  // „Text|Kontext“: gleicher deutscher Text, unterschiedliche Übersetzung; der Kontext wird nie angezeigt
  let s = (lang === 'de' ? undefined : dict[text]) ?? text.replace(/\|[^|]*$/, '');
  if (vars)
    s = s.replace(/\{(\w+)\}/g, (m, k) => {
      const v = (vars as Record<string, Val>)[k];
      return v === undefined && !(k in vars) ? m : v === false || v === null || v === undefined || v === true ? '' : String(v);
    });
  return s;
}

/**
 * Übungs-, Muskel- und Gerätenamen (Daten aus dem Katalog): ganzer Name oder „Titel (Zusatz)“
 * stückweise übersetzen; eigene Namen der Nutzer bleiben unverändert.
 */
export function trName(name?: string | null): string {
  if (!name) return '';
  if (lang === 'de') return name;
  if (dict[name]) return dict[name];
  const m = name.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  if (m) return `${trName(m[1])} (${dict[m[2]] ?? m[2]})`;
  return name;
}

/** Für Testzwecke / Extraktion */
export const _setDict = (d: Record<string, string>) => (dict = d);
export const tr = t;

/** Einzahl/Mehrzahl: `tn(n, '{0} Satz', '{0} Sätze')` – n ist {0}, weitere Werte folgen als {1} … */
export const tn = (n: number, one: string, many: string, rest: Val[] = []) => t(n === 1 ? one : many, [n, ...rest]);
