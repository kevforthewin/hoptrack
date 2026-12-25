import { tr, trName } from '../i18n';
/** Einstiege in „Technik“: Vorschaubild-Kachel und Text-Button – öffnen die 3D-Ansicht der Übung */
import { useState } from 'react';
import { Rotate3d } from 'lucide-react';
import { technikFor } from '../domain/technik';
import { ExplainModal } from './ExplainModal';
import { useBrokenImage } from './imageLoading';
import { MuscleTile } from './MuscleIcon';
import { exerciseRoles } from '../domain/muscleMap';

type Ex = { id: string; name: string; muscleGroup?: string };

/** Hook: Daten + Modal für eine Übung */
export function useTechnik(ex: Ex) {
  const t = technikFor(ex);
  const [open, setOpen] = useState(false);
  const modal = open && t ? <ExplainModal views={t.views} title={ex.name} roles={exerciseRoles(ex)} onClose={() => setOpen(false)} /> : null;
  return { available: !!t, thumb: t?.thumb, open: () => setOpen(true), modal };
}

/**
 * Vorschaubild der 3D-Figur (statt des Muskel-Symbols). Antippen öffnet „Technik“.
 * Ohne Animation für die Übung: normales Muskel-Symbol.
 */
export function TechnikTile({ exercise, size = 'md', className = '' }: { exercise: Ex; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const t = useTechnik(exercise);
  // Vorschaubild fehlt noch: Muskel-Symbol statt kaputtem Bild
  const [broken, onError] = useBrokenImage(t.thumb);
  const dim = size === 'lg' ? 'h-24 w-24' : size === 'sm' ? 'h-10 w-10' : 'h-14 w-14';
  // ohne 3D-Figur (z. B. selbst angelegte Übung): Muskel-Icon in gleicher Größe, damit Listen bündig bleiben
  if (!t.available || broken)
    return <MuscleTile muscle={exercise.muscleGroup} exerciseId={exercise.id} className={className} dim={dim} iconSize={size === 'lg' ? 64 : size === 'sm' ? 34 : 46} />;
  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          t.open();
        }}
        aria-label={tr('Technik: {0}', [trName(exercise.name)])}
        className={`relative shrink-0 overflow-hidden rounded-xl bg-slate-900 ring-1 ring-slate-700/60 active:scale-95 ${dim} ${className}`}
      >
        <img src={t.thumb} alt="" loading="lazy" onError={onError} className="h-full w-full scale-110 object-cover" />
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
        className={`inline-flex items-center gap-1 rounded-full bg-goal/15 px-2.5 py-1 text-xs font-semibold text-goal-light active:scale-95 ${className}`}
      >
        <Rotate3d size={13} strokeWidth={2.2} /> {tr('Technik')}
      </button>
      {t.modal}
    </>
  );
}
