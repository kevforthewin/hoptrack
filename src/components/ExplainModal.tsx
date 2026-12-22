import { tr, trName } from '../i18n';
/** „Technik“: drehbare 3D-Figur (bei einigen Übungen zusätzlich eine Videoschleife) und kurze Anleitung zu einer Übung */
import { lazy, Suspense, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal, Segmented } from './ui';
import { isFront, type AnyMovement } from '../domain/movement';
import { type Roles } from '../domain/muscleMap';
import { MuscleLegend, MuscleMap } from './MuscleMap';
import { tipsFor } from '../domain/exerciseTips';

// three.js wird erst geladen, wenn jemand die 3D-Ansicht öffnet
const Exercise3D = lazy(() => import('./Exercise3D'));

/**
 * Videoschleifen statt 3D-Figur. Schlüssel: eine der Ansichten der Übung.
 * Eigene Renderings der Galan-Figur (scripts/render-technik-video.cjs) bzw. lizenzierte MoveKit-Clips (public/technik-video/movekit/LICENSE.txt).
 */
type Video = { src: string; movekit?: boolean };
const OWN = ['press', 'pulldown-back', 'squat'];
const MOVEKIT: Record<string, string> = { 'db-fly': 'dumbbell-chest-fly', pullup: 'pull-ups', 'pullup-back': 'pull-ups' };
export const videoFor = (views: AnyMovement[]): Video | undefined => {
  const base = `${import.meta.env.BASE_URL}technik-video/`;
  for (const v of views) {
    if (MOVEKIT[v.id]) return { src: `${base}movekit/${MOVEKIT[v.id]}.mp4`, movekit: true };
    if (OWN.includes(v.id)) return { src: `${base}${v.id}.mp4` };
  }
  return undefined;
};
// kurz, eine Zeile; alle Quellen (Hände, Muskelzuordnung) stehen unter Profil → Lizenzen
const CREDIT = 'Figur: „Ecorche“ von Galan, CC BY 4.0 (verändert)';

export function ExplainModal({ views, title, roles, onClose }: { views: AnyMovement[]; title: string; roles?: Roles; onClose: () => void }) {
  // Videoschleife ist, falls vorhanden, der Standard; 3D bleibt als zweiter Reiter
  const video = videoFor(views);
  const [isVideo, setIsVideo] = useState(!!video);
  // Texte aus der Seitenansicht: dieselbe Bewegung zeigt auch die 3D-Figur
  const movement = views.find((v) => !isFront(v)) ?? views[0];
  return (
    <Modal open onClose={onClose} title={trName(title)}>
      <p className="-mt-2 mb-3 text-xs font-semibold uppercase tracking-wide text-orange-400">{tr('Technik')}</p>
      {video && (
        <div className="mb-3">
          <Segmented
            value={isVideo ? 'video' : '3d'}
            onChange={(v) => setIsVideo(v === 'video')}
            options={[
              { value: 'video', label: tr('Animation') },
              { value: '3d', label: '3D' },
            ]}
          />
        </div>
      )}
      <div className={`overflow-hidden rounded-2xl ${isVideo ? '' : 'bg-black/60 py-2'}`}>
        {isVideo ? (
          <video
            src={video!.src}
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
            className={`block w-full ${video!.movekit ? 'aspect-square bg-[#ECECE9]' : 'aspect-[9/10] bg-[#161618]'}`}
            aria-label={tr('Animation: {0}', [trName(title)])}
          />
        ) : (
          <Suspense fallback={<div className="flex h-80 items-center justify-center text-sm text-slate-500">{tr('3D wird geladen …')}</div>}>
            <Exercise3D ids={views.map((v) => v.id)} />
          </Suspense>
        )}
      </div>
      {!isVideo && (
        <p className="mt-1 text-center text-xs text-slate-400">
          {tr('Mit dem Finger drehen · zwei Finger zum Zoomen')}
          <span className="mt-0.5 block text-xs text-slate-500">{tr(CREDIT)}</span>
        </p>
      )}
      {isVideo && !video!.movekit && <p className="mt-1 text-center text-xs text-slate-500">{tr(CREDIT)}</p>}
      <p className="mt-1 text-center text-xs text-slate-500">
        {isVideo && video!.movekit ? tr('Rot: trainierte Muskeln') : tr('Rot: Zielmuskel · Blau: Synergist (indirekt trainiert)')}
      </p>
      {roles && roles.primary.length > 0 && (
        <section className="mt-4 flex items-center gap-4 rounded-2xl bg-slate-900 p-3">
          <MuscleMap roles={roles} className="w-36 shrink-0" />
          <div className="min-w-0 space-y-2">
            <h3 className="text-sm font-semibold">{tr('Muskeln')}</h3>
            <MuscleLegend roles={roles} />
            <p className="text-xs text-slate-500">{tr('Rot: Zielmuskel · Blau: Synergist (indirekt trainiert)')}</p>
          </div>
        </section>
      )}
      <p className="mt-3 text-sm text-slate-300">{tr(movement.setup)}</p>
      <ol className="mt-3 space-y-2 text-sm">
        {movement.steps.map((s, i) => (
          <li key={s} className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-bold">{i + 1}</span>
            <span className="pt-0.5">{tr(s)}</span>
          </li>
        ))}
      </ol>
      {tipsFor(movement.id).length > 0 && (
        <section className="mt-4">
          <h3 className="text-sm font-semibold">{tr('Tipps')}</h3>
          <ul className="mt-1.5 space-y-1.5 text-sm text-slate-300">
            {tipsFor(movement.id).map((t) => (
              <li key={t} className="flex gap-2">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-orange-400" />
                <span>{tr(t)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {roles && roles.primary.length > 0 && (
        <p className="mt-3 rounded-xl bg-slate-900 px-3 py-2 text-sm text-slate-300">
          {tr('Atmung: beim Drücken oder Ziehen ausatmen, beim Zurückführen einatmen. Tempo: kontrolliert, das Absenken etwa 2–3 Sekunden.')}
        </p>
      )}
      <p className="mt-3 flex gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
        <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {tr(movement.mistake)}
      </p>
      <p className="mt-3 text-center text-xs text-slate-500">{tr('Orientierung, keine Trainerberatung – bei Schmerzen abbrechen.')}</p>
    </Modal>
  );
}
