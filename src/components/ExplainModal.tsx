import { tr, trName } from '../i18n';
/** „Technik“: drehbare 3D-Figur (Standard), 2D-Ansichten und kurze Anleitung zu einer Übung */
import { lazy, Suspense, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal, Segmented } from './ui';
import { ExerciseDemo } from './ExerciseDemo';
import { type AnyMovement } from '../domain/movement';
import { type Roles } from '../domain/muscleMap';
import { MuscleLegend, MuscleMap } from './MuscleMap';
import { tipsFor } from '../domain/exerciseTips';

// three.js wird erst geladen, wenn jemand die 3D-Ansicht öffnet
const Exercise3D = lazy(() => import('./Exercise3D'));

/**
 * Vorab gerenderte Videoschleifen der 3D-Figur (scripts/render-technik-video.cjs) – Prototyp für erste Übungen.
 * Schlüssel: erste 2D-Ansicht der Übung.
 */
const VIDEOS = new Set(['press', 'pulldown-back', 'squat']);
export const videoFor = (views: AnyMovement[]) => (views[0] && VIDEOS.has(views[0].id) ? `${import.meta.env.BASE_URL}technik-video/${views[0].id}.mp4` : undefined);
const CREDIT = 'Figur: „Ecorche“ von Galan (CC BY 4.0, verändert) · Hände: MakeHuman (CC0) · Muskelzuordnung: BodyParts3D, © DBCLS (CC BY-SA 2.1 JP)';

/** Mehrere Ansichten (z. B. von hinten / von der Seite) per Umschalter */
export function ExplainModal({ views, title, roles, onClose }: { views: AnyMovement[]; title: string; roles?: Roles; onClose: () => void }) {
  // Video (falls vorhanden) bzw. 3D ist der Standard; die 2D-Ansichten folgen als weitere Reiter
  const video = videoFor(views);
  const [idx, setIdx] = useState(video ? -1 : views.length);
  const isVideo = idx === -1;
  const is3d = idx === views.length;
  const movement = views[Math.min(Math.max(idx, 0), views.length - 1)] ?? views[0];
  const options = [
    ...(video ? [{ value: '-1', label: tr('Animation') }] : []),
    { value: String(views.length), label: '3D' },
    ...views.map((v, i) => ({ value: String(i), label: v.view === 'front' ? tr('vorne') : v.view === 'back' ? tr('hinten') : tr('Seite') })),
  ];
  return (
    <Modal open onClose={onClose} title={trName(title)}>
      <p className="-mt-2 mb-3 text-xs font-semibold uppercase tracking-wide text-orange-400">{tr('Technik')}</p>
      {options.length > 1 && (
        <div className="mb-3">
          <Segmented value={String(idx)} onChange={(v) => setIdx(Number(v))} options={options} />
        </div>
      )}
      <div className={`overflow-hidden rounded-2xl ${isVideo ? '' : 'bg-black/60 py-2'}`}>
        {isVideo ? (
          <video
            src={video}
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
            className="block aspect-[9/10] w-full bg-[#161618]"
            aria-label={tr('Animation: {0}', [trName(title)])}
          />
        ) : is3d ? (
          <Suspense fallback={<div className="flex h-80 items-center justify-center text-sm text-slate-500">{tr('3D wird geladen …')}</div>}>
            <Exercise3D ids={views.map((v) => v.id)} />
          </Suspense>
        ) : (
          <ExerciseDemo key={movement.id} movement={movement} />
        )}
      </div>
      {is3d && (
        <p className="mt-1 text-center text-xs text-slate-400">
          {tr('Mit dem Finger drehen · zwei Finger zum Zoomen')}
          <span className="block text-xs text-slate-500">{tr(CREDIT)}</span>
        </p>
      )}
      {isVideo && <p className="mt-1 text-center text-xs text-slate-500">{tr(CREDIT)}</p>}
      {!is3d && !isVideo && views.length === 1 && movement.view && movement.view !== 'side' && (
        <p className="mt-1 text-center text-xs font-semibold text-slate-400">{tr('Ansicht {0}', [movement.view === 'front' ? 'von vorne' : 'von hinten'])}</p>
      )}
      <p className="mt-1 text-center text-xs text-slate-500">
        {tr('Rot: Zielmuskel · Blau: Synergist (indirekt trainiert){0}', [is3d || isVideo ? '' : ` · ${tr('Schatten: Startposition')}`])}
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
