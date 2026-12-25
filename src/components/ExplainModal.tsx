import { tr, trName } from '../i18n';
/** „Technik“: drehbare Figur in Bewegung und kurze Anleitung zu einer Übung */
import { lazy, Suspense, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal } from './ui';
import { isFront, type AnyMovement } from '../domain/movement';
import { type Roles } from '../domain/muscleMap';
import { MuscleLegend, MuscleMap } from './MuscleMap';
import { tipsFor } from '../domain/exerciseTips';
import { technikKey, thumbUrl } from '../domain/technik';

// three.js wird erst geladen, wenn jemand die 3D-Ansicht öffnet
const Exercise3D = lazy(() => import('./Exercise3D'));

// kurz, eine Zeile; alle Quellen (Hände, Muskelzuordnung) stehen unter Profil → Lizenzen
const CREDIT = 'Figur: „Ecorche“ von Galan, CC BY 4.0 (verändert)';

/** 3D-Ansicht; bis sie da ist, steht das Vorschaubild an ihrer Stelle */
function Animation({ ids, title }: { ids: string[]; title: string }) {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const key = technikKey(ids);
  return (
    <div className="relative overflow-hidden rounded-2xl bg-black/60 py-2">
      <Suspense fallback={<div className="h-80" />}>
        <Exercise3D key={attempt} ids={ids} label={tr('Bewegung: {0} – zum Drehen wischen', [trName(title)])} onReady={() => setState('ready')} onError={() => setState('error')} />
      </Suspense>
      {state !== 'ready' && (
        <div className="absolute inset-0 flex flex-col items-center justify-end gap-2 bg-[#1c1c1e] text-sm text-slate-200">
          {key && <img src={thumbUrl(key)} alt="" className="absolute inset-0 h-full w-full object-cover" />}
          <div
            className={`relative flex w-full flex-col items-center gap-3 ${state === 'error' ? 'h-full justify-center bg-black/70' : 'bg-gradient-to-t from-black/80 to-transparent pb-3 pt-8'}`}
          >
            <p className="relative" role="status">
              {state === 'error' ? tr('Animation nicht geladen – kein Netz?') : tr('Bewegung wird geladen …')}
            </p>
            {state === 'error' && (
              <button
                className="relative min-h-11 rounded-full bg-slate-700 px-5 font-semibold text-slate-100"
                onClick={() => {
                  setState('loading');
                  setAttempt((n) => n + 1);
                }}
              >
                {tr('Nochmal laden')}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function ExplainModal({ views, title, roles, onClose }: { views: AnyMovement[]; title: string; roles?: Roles; onClose: () => void }) {
  // Texte aus der Seitenansicht: dieselbe Bewegung zeigt auch die 3D-Figur
  const movement = views.find((v) => !isFront(v)) ?? views[0];
  return (
    <Modal open onClose={onClose} title={trName(title)}>
      <p className="-mt-2 mb-3 text-xs font-semibold uppercase tracking-wide text-goal">{tr('Technik')}</p>
      <Animation ids={views.map((v) => v.id)} title={title} />
      <p className="mt-1 text-center text-xs text-slate-400">
        {tr('Mit dem Finger drehen · zwei Finger zum Zoomen')}
        <span className="mt-0.5 block text-xs text-slate-500">{tr(CREDIT)}</span>
      </p>
      <p className="mt-1 text-center text-xs text-slate-500">{tr('Kräftig: Zielmuskel · Hell: Synergist (indirekt trainiert)')}</p>
      {roles && roles.primary.length > 0 && (
        <section className="mt-4 flex items-center gap-4 rounded-2xl bg-slate-900 p-3">
          <MuscleMap roles={roles} className="w-36 shrink-0" />
          <div className="min-w-0 space-y-2">
            <h3 className="text-sm font-semibold">{tr('Muskeln')}</h3>
            <MuscleLegend roles={roles} />
            <p className="text-xs text-slate-500">{tr('Kräftig: Zielmuskel · Hell: Synergist (indirekt trainiert)')}</p>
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
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-goal" />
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
      <p className="mt-3 flex gap-2 rounded-xl bg-slate-800 px-3 py-2 text-sm text-slate-200">
        <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {tr(movement.mistake)}
      </p>
      <p className="mt-3 text-center text-xs text-slate-500">{tr('Orientierung, keine Trainerberatung – bei Schmerzen abbrechen.')}</p>
    </Modal>
  );
}
