/** Muskelbild einer Übung im Training: stehende Figur, der Zielmuskel leuchtet entlang seiner Fasern (siehe domain/muscleShot.ts) */
import { muscleShotFor } from '../domain/muscleShot';
import { useBrokenImage } from './imageLoading';
import { MuscleTile } from './MuscleIcon';

const url = (f: string) => `${import.meta.env.BASE_URL}muskeln/${f}.webp`;

export function MuscleShot({
  exercise,
  live,
  size = 'sm',
}: {
  exercise: { id: string; muscleGroup?: string };
  /** Leuchten läuft ruhig durch die Fasern */ live?: boolean;
  size?: 'sm' | 'lg';
}) {
  const key = muscleShotFor(exercise);
  const [broken, onError] = useBrokenImage(key && url(key));
  const dim = size === 'lg' ? 'h-[84px] w-[84px]' : 'h-14 w-14';
  // ohne passendes Bild (eigene Muskelgruppe, offline noch nie geladen): Muskel-Symbol in gleicher Größe
  if (!key || broken) return <MuscleTile muscle={exercise.muscleGroup} exerciseId={exercise.id} dim={dim} iconSize={size === 'lg' ? 64 : 46} />;
  return (
    <span className={`relative block shrink-0 overflow-hidden rounded-2xl bg-[#141416] ${dim}`} data-testid="muscle-shot" data-muscle={key}>
      <img src={url(key)} alt="" className="h-full w-full" onError={onError} />
      {live && <span aria-hidden className="fibre-wave absolute inset-0" style={{ backgroundImage: `url(${url(`${key}-welle`)})` }} />}
    </span>
  );
}
