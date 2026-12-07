import { tr, trName } from '../i18n';
/** Einstiege in „Technik“: Vorschaubild-Kachel und Text-Button – öffnen die 3D-Ansicht der Übung */
import { useState } from 'react';
import { Rotate3d } from 'lucide-react';
import { technikFor } from '../domain/technik';
import { ExplainModal } from './ExplainModal';
import { MuscleTile } from './MuscleIcon';
import { setMeta } from '../local/db';

type Ex = { id: string; name: string; muscleGroup?: string };

/** Hook: Daten + Modal für eine Übung */
export function useTechnik(ex: Ex) {
  const t = technikFor(ex);
  const [open, setOpen] = useState(false);
  const modal = open && t ? <ExplainModal views={t.views} title={ex.name} onClose={() => setOpen(false)} /> : null;
  return { available: !!t, thumb: t?.thumb, open: () => setOpen(true), modal };
}

/**
 * Vorschaubild der 3D-Figur (statt des Muskel-Symbols). Antippen öffnet „Technik“.
 * Ohne Animation für die Übung: normales Muskel-Symbol.
 */
export function TechnikTile({ exercise, size = 'md', className = '' }: { exercise: Ex; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const t = useTechnik(exercise);
  const dim = size === 'lg' ? 'h-24 w-24' : size === 'sm' ? 'h-10 w-10' : 'h-14 w-14';
  // ohne 3D-Figur (z. B. selbst angelegte Übung): Muskel-Icon in gleicher Größe, damit Listen bündig bleiben
  if (!t.available)
    return <MuscleTile muscle={exercise.muscleGroup} exerciseId={exercise.id} className={className} dim={dim} iconSize={size === 'lg' ? 64 : size === 'sm' ? 34 : 46} />;
  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          void setMeta('technikHintSeen', true);
          t.open();
        }}
        aria-label={tr('Technik: {0}', [trName(exercise.name)])}
        className={`relative shrink-0 overflow-hidden rounded-xl bg-slate-900 ring-1 ring-slate-700/60 active:scale-95 ${dim} ${className}`}
      >
        <img src={t.thumb} alt="" loading="lazy" className="h-full w-full scale-110 object-cover" />
        <span className="absolute bottom-0.5 right-0.5 flex items-center gap-0.5 rounded-md bg-black/70 px-1 py-px text-[9px] font-bold leading-none text-orange-300">
          <Rotate3d size={9} strokeWidth={2.5} /> 3D
        </span>
      </button>
      {t.modal}
    </>
  );
}

/** Text-Button „Technik“ */
export function TechnikButton({ exercise, className = '' }: { exercise: Ex; className?: string }) {
  const t = useTechnik(exercise);
  if (!t.available) return null;
  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          t.open();
        }}
        className={`inline-flex items-center gap-1 rounded-full bg-orange-500/15 px-2.5 py-1 text-xs font-semibold text-orange-300 active:scale-95 ${className}`}
      >
        <Rotate3d size={13} strokeWidth={2.2} /> {tr('Technik')}
      </button>
      {t.modal}
    </>
  );
}
