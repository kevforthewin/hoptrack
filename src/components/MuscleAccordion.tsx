import { tr, trName } from '../i18n';
/**
 * Lange Listen nach Muskelgruppe gliedern: eingeklappte Gruppen mit Anzahl, die zum Trainingstag passenden oben.
 * Wird von der Übungsauswahl, der Geräteliste im Gym und „Übung hinzufügen“ im Training genutzt.
 */
import { useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, Search } from 'lucide-react';
import type { Split } from '../model/types';
import { SPLIT_LABEL } from '../domain/dashboard';
import { MuscleTile } from './MuscleIcon';

export interface AccordionSection {
  muscle: string;
  split: Split;
  /** Anzahl Einträge (für „6 Übungen“) */
  count: number;
  /** ausgewählte Einträge (weißes Zahl-Badge) */
  picked?: number;
  body: ReactNode;
}

export function MuscleAccordion({
  sections,
  prefer,
  unit = [tr('Übung'), tr('Übungen')],
  defaultOpen = false,
}: {
  sections: AccordionSection[];
  prefer?: Split;
  unit?: [string, string];
  /** alle Gruppen aufgeklappt starten (z. B. bei wenigen Einträgen) */
  defaultOpen?: boolean;
}) {
  const [toggled, setToggled] = useState<string[]>([]);
  const isOpen = (m: string) => toggled.includes(m) !== defaultOpen;
  const toggle = (m: string) => setToggled((o) => (o.includes(m) ? o.filter((x) => x !== m) : [...o, m]));
  const header = (s: AccordionSection) => (
    <li key={s.muscle}>
      <button type="button" className="flex w-full items-center gap-3 py-2 text-left" onClick={() => toggle(s.muscle)} aria-expanded={isOpen(s.muscle)}>
        <MuscleTile muscle={s.muscle} />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{trName(s.muscle)}</span>
          <span className="block text-xs text-slate-500">
            {s.count} {s.count === 1 ? unit[0] : unit[1]}
          </span>
        </span>
        {!!s.picked && <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-black">{s.picked}</span>}
        {isOpen(s.muscle) ? <ChevronDown size={18} className="text-slate-500" /> : <ChevronRight size={18} className="text-slate-500" />}
      </button>
      {isOpen(s.muscle) && <div className="mb-2 ml-3 border-l border-slate-800 pl-3">{s.body}</div>}
    </li>
  );
  const top = prefer ? sections.filter((s) => s.split === prefer) : [];
  const rest = sections.filter((s) => !top.includes(s));
  return (
    <>
      {top.length > 0 && (
        <section className="mb-3">
          <h3 className="label">{tr('Passend zu {0}', [SPLIT_LABEL[prefer!]])}</h3>
          <ul>{top.map(header)}</ul>
        </section>
      )}
      {rest.length > 0 && (
        <section className="mb-3">
          <h3 className="label">{top.length ? tr('Weitere Muskeln') : tr('Muskeln')}</h3>
          <ul>{rest.map(header)}</ul>
        </section>
      )}
    </>
  );
}

export function SearchField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="relative mb-3 block">
      <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" />
      <input className="input pl-11" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

/** Chip-Knopf für Varianten bzw. Geräte */
export function Chip({ on, onClick, children }: { on?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1 rounded-full px-3 py-1 text-sm font-semibold transition-[transform,background-color,color] duration-150 active:scale-95 ${on ? 'bg-white text-black' : 'bg-slate-800 text-slate-200'}`}
    >
      {children}
    </button>
  );
}
