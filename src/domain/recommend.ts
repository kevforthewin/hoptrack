import { tr } from '../i18n';
/**
 * Plan-Empfehlung wie von einem Coach: aus Erfahrung, Ziel, Tagen und Zeit eine Rangliste von Vorlagen –
 * die erste ist der Vorschlag, die übrigen „passen auch“. Bewusst nicht starr: jede Vorlage funktioniert mit
 * jeder Häufigkeit, weil der Plan im Wechsel weiterläuft (immer der nächste Tag).
 */
import type { RepStyle } from './slots';

export type Experience = 'new' | 'some' | 'long';
export type Goal = 'build' | 'strength' | 'fit' | 'lose';
export interface Profile {
  experience: Experience;
  goal: Goal;
  /** Trainings pro Woche (Richtwert); 5 = „5 oder mehr“ */
  days: number;
  /** Minuten pro Training: 45, 60 oder 75 (= mehr als 60) */
  minutes: number;
}
export interface Recommendation {
  templateId: string;
  /** Wochenziel */
  freq: number;
  /** zwei, drei kurze Gründe, auf dich bezogen */
  reasons: string[];
}

/** Wiederholungsbereich aus Erfahrung und Ziel */
export const repStyleFor = (p: Pick<Profile, 'experience' | 'goal'>): RepStyle =>
  p.experience === 'new' || p.goal === 'fit' || p.goal === 'lose' ? 'easy' : p.goal === 'strength' ? 'strength' : 'normal';

/** Rangliste der Vorlagen (erste = Vorschlag) */
export function rankTemplates(p: Profile): string[] {
  const casual = p.goal === 'fit' || p.goal === 'lose';
  if (p.days <= 2) return ['full-body', 'upper-lower'];
  if (p.days === 3) return p.experience === 'long' && !casual ? ['ppl', 'full-body', 'upper-lower'] : ['full-body', 'ppl', 'upper-lower'];
  if (p.days === 4) return casual ? ['full-body', 'upper-lower', 'ppl'] : p.experience === 'new' ? ['upper-lower', 'full-body', 'ppl'] : ['upper-lower', 'ppl', 'full-body'];
  // 5 oder mehr
  if (p.experience === 'long' && !casual) return ['ppl', 'upper-lower', 'bro-split'];
  return casual ? ['upper-lower', 'full-body', 'ppl'] : ['upper-lower', 'ppl', 'full-body'];
}

/** Gründe für eine Vorlage – passend zu Profil und Häufigkeit */
export function reasonsFor(templateId: string, p: Profile): string[] {
  const casual = p.goal === 'fit' || p.goal === 'lose';
  const r: string[] = [];
  if (templateId === 'full-body') {
    r.push(p.experience === 'new' ? tr('Jede Übung mehrmals pro Woche – so sitzt die Technik schnell') : tr('Jeder Muskel kommt in jedem Training dran'));
    r.push(tr('Fällt mal ein Tag aus, ist trotzdem alles trainiert'));
    if (casual) r.push(tr('Lässt Luft für Cardio oder anderen Sport'));
  } else if (templateId === 'ppl') {
    r.push(tr('Pro Tag eine Muskelgruppe mit mehreren Übungen'));
    r.push(p.days >= 5 ? tr('Bei 5–6 Tagen kommt jeder Muskel zweimal pro Woche dran') : tr('Passt gut, wenn du zusätzlich Cardio oder anderen Sport machst'));
    if (p.experience === 'new') r.push(tr('Etwas mehr Übungen zu lernen als bei Ganzkörper'));
  } else if (templateId === 'upper-lower') {
    r.push(tr('Jeder Muskel zweimal pro Woche – mit mehr Übungen pro Muskel'));
    r.push(tr('Oberkörper und Beine im Wechsel: die Beine erholen sich, während du Oberkörper trainierst'));
  } else if (templateId === 'bro-split') {
    r.push(tr('Viel Abwechslung – jeder Muskelbereich hat seinen eigenen Tag'));
    r.push(tr('Jeder Muskel nur einmal pro Woche, dafür mit mehreren Übungen'));
  }
  if (p.goal === 'lose' && templateId === rankTemplates(p)[0]) r.push(tr('Krafttraining erhält deine Muskeln, während du abnimmst'));
  return r.slice(0, 3);
}

export function recommend(p: Profile): Recommendation[] {
  const freq = Math.max(2, Math.min(6, p.days));
  return rankTemplates(p).map((templateId) => ({ templateId, freq, reasons: reasonsFor(templateId, p) }));
}
