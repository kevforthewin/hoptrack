import { tr, trName } from '../i18n';
/** „Technik“: Video der Anatomie-Figur (Standard), drehbare 3D-Figur, 2D-Ansichten und kurze Anleitung zu einer Übung */
import { lazy, Suspense, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal, Segmented } from './ui';
import { ExerciseDemo } from './ExerciseDemo';
import { type AnyMovement } from '../domain/movement';
import { type Roles } from '../domain/muscleMap';
import { technikKey, thumbUrl, videoUrl } from '../domain/technik';
import { MuscleLegend, MuscleMap, MUSCLE_MAP_CREDIT } from './MuscleMap';

// three.js wird erst geladen, wenn jemand die 3D-Ansicht öffnet
const Exercise3D = lazy(() => import('./Exercise3D'));

/** Video-Loop der Übung (gerenderte Anatomie-Figur); fehlt das Video, übernimmt die 3D-Ansicht */
function TechnikVideo({ k, onMissing }: { k: string; onMissing: () => void }) {
  return (
    <video
      key={k}
      data-testid="technik-video"
      poster={thumbUrl(k)}
      autoPlay
      muted
      loop
      playsInline
      disablePictureInPicture
      preload="auto"
      className="mx-auto aspect-square w-full max-w-[420px] rounded-xl"
    >
      {/* VP9 für Chrome/Firefox/Android, H.264 für Safari/iOS; scheitern beide, übernimmt die 3D-Ansicht */}
      <source src={videoUrl(k, 'webm')} type="video/webm" />
      <source src={videoUrl(k, 'mp4')} type="video/mp4" onError={onMissing} />
    </video>
  );
}

/** Mehrere Ansichten (z. B. von hinten / von der Seite) per Umschalter */
export function ExplainModal({ views, title, roles, onClose }: { views: AnyMovement[]; title: string; roles?: Roles; onClose: () => void }) {
  const key = technikKey(views.map((v) => v.id));
  const [noVideo, setNoVideo] = useState(!key);
  // Video ist der Standard, dann die drehbare 3D-Figur, dann die 2D-Ansichten
  const VIDEO = views.length + 1;
  const [idx, setIdx] = useState(noVideo ? views.length : VIDEO);
  const isVideo = idx === VIDEO && !noVideo;
  const is3d = idx === views.length || (idx === VIDEO && noVideo);
  const movement = views[Math.min(idx, views.length - 1)] ?? views[0];
  const options = [
    ...(noVideo ? [] : [{ value: String(VIDEO), label: tr('Video') }]),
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
      <div className="rounded-2xl bg-black/60 py-2">
        {isVideo && key ? (
          <TechnikVideo k={key} onMissing={() => setNoVideo(true)} />
        ) : is3d ? (
          <Suspense fallback={<div className="flex h-80 items-center justify-center text-sm text-slate-500">{tr('3D wird geladen …')}</div>}>
            <Exercise3D ids={views.map((v) => v.id)} />
          </Suspense>
        ) : (
          <ExerciseDemo key={movement.id} movement={movement} />
        )}
      </div>
      {is3d && (
        <p className="mt-1 text-center text-[11px] text-slate-400">
          {tr('Mit dem Finger drehen · zwei Finger zum Zoomen')}
          <span className="block text-[10px] text-slate-600">{tr('Modell: MakeHuman (CC0) · Muskeln: BodyParts3D, © DBCLS (CC BY-SA 2.1 JP)')}</span>
        </p>
      )}
      {!is3d && views.length === 1 && movement.view && movement.view !== 'side' && (
        <p className="mt-1 text-center text-[11px] font-semibold text-slate-400">{tr('Ansicht {0}', [movement.view === 'front' ? 'von vorne' : 'von hinten'])}</p>
      )}
      {isVideo ? (
        <p className="mt-1 text-center text-[11px] text-slate-500">
          {tr('Orange: Zielmuskel · Blau: hilft mit')}
          <span className="block text-[10px] text-slate-600">{MUSCLE_MAP_CREDIT}</span>
        </p>
      ) : (
        <p className="mt-1 text-center text-[11px] text-slate-500">{tr('Orange: Zielmuskel · Braun: hilft mit{0}', [is3d ? '' : ' · Schatten: Startposition'])}</p>
      )}
      {roles && roles.primary.length > 0 && (
        <section className="mt-4 flex items-center gap-4 rounded-2xl bg-slate-900 p-3">
          <MuscleMap roles={roles} className="w-36 shrink-0" />
          <div className="min-w-0 space-y-2">
            <h3 className="text-sm font-semibold">{tr('Muskeln')}</h3>
            <MuscleLegend roles={roles} />
            <p className="text-[11px] text-slate-500">{tr('Orange: Zielmuskel · Blau: hilft mit')}</p>
            <p className="text-[10px] text-slate-600">{MUSCLE_MAP_CREDIT}</p>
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
      {roles && roles.primary.length > 0 && (
        <p className="mt-3 rounded-xl bg-slate-900 px-3 py-2 text-sm text-slate-300">
          {tr('Atmung: beim Drücken oder Ziehen ausatmen, beim Zurückführen einatmen. Tempo: kontrolliert, das Absenken etwa 2–3 Sekunden.')}
        </p>
      )}
      <p className="mt-3 flex gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
        <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {tr(movement.mistake)}
      </p>
      <p className="mt-3 text-center text-[11px] text-slate-500">{tr('Orientierung, keine Trainerberatung – bei Schmerzen abbrechen.')}</p>
    </Modal>
  );
}
