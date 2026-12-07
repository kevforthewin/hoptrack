import { tr, trName } from '../../i18n';
import { freeLabel } from '../../domain/labels';
/**
 * Vorschau „So läuft dein Training heute in diesem Gym“: Übungen des Plantags, aufgelöst auf die Geräte des Gyms,
 * mit dem letzten Arbeitssatz. Genau diese Zuordnung wird beim Start übernommen.
 */
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronDown, Repeat2 } from 'lucide-react';
import { splitSide } from '../../domain/exerciseDefaults';
import { TechnikTile } from '../../components/Technik';
import { ExerciseName, splitName } from '../../components/ExerciseName';
import { REASON_LABEL } from '../../domain/dayPlan';
import { fmtNumber } from '../../domain/units';
import { all } from '../../local/db';
import { planDayForGym } from '../../local/dayPlan';
import { machineViews } from '../../local/queries';

export function DayPreview({ dayId, gymId, gymName }: { dayId: string; gymId: string; gymName: string }) {
  const data = useLiveQuery(async () => {
    const [items, exercises, machines] = await Promise.all([planDayForGym(dayId, gymId), all('exercises'), all('gymMachines')]);
    const views = new Map((await machineViews(machines.filter((m) => m.gymId === gymId))).map((m) => [m.id, m]));
    return { items, ex: new Map(exercises.map((e) => [e.id, e])), views };
  }, [dayId, gymId]);
  const [open, setOpen] = useState(false);
  if (!data) return null;
  // Links/Rechts derselben Übung als eine Zeile
  const seen = new Set<string>();
  const visible = data.items.filter((i) => {
    if (i.skipped) return false;
    const ex = data.ex.get(i.exerciseId);
    const { base, side } = splitSide(ex?.name ?? '');
    if (!side) return true;
    const k = base.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const paired = (name: string) => {
    const { base, side } = splitSide(name);
    return side &&
      data.items.some((i) => {
        const o = splitSide(data.ex.get(i.exerciseId)?.name ?? '');
        return o.side && o.side !== side && o.base.toLowerCase() === base.toLowerCase();
      })
      ? `${base} (links + rechts)`
      : name;
  };
  // eingeklappt: nur eine Zeile mit Anzahl und Namen, damit „Starten“ ohne Scrollen sichtbar bleibt
  const names = [
    ...new Set(
      visible
        .map((i) => data.ex.get(i.exerciseId))
        .filter(Boolean)
        .map((e) => splitName(trName(e!.name)).title),
    ),
  ];
  const skipped = data.items.length - visible.length;
  // nur Übungen, die du schon woanders gemacht hast – beim allerersten Training ist alles neu, das braucht keinen Hinweis
  const missing = visible.filter((i) => i.reason === 'missing' && i.last).length;
  if (!data.items.length) return null;
  return (
    <div className="rounded-2xl bg-black/40">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 p-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500">{tr('Heute in {0}', [gymName])}</span>
          <span className="mt-0.5 block text-sm font-semibold">
            {tr(visible.length === 1 ? '{0} Übung' : '{0} Übungen', [visible.length])}
            {missing > 0 && <span className="font-normal text-sky-300"> {tr('· {0} neu in diesem Gym', [missing])}</span>}
          </span>
          {!open && <span className="block truncate text-xs text-slate-500">{names.join(', ')}</span>}
        </span>
        <ChevronDown size={18} className={`shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="px-3 pb-3">
          <ul className="divide-y divide-slate-800/70">
            {visible.map((it) => {
              const ex = data.ex.get(it.exerciseId);
              if (!ex) return null;
              const m = it.machineId ? data.views.get(it.machineId) : undefined;
              // Gerätename nur zeigen, wenn er mehr sagt als der Übungsname; sonst warum diese Übung
              const base = ex.name.toLowerCase().replace(/\s*\(.*\)/, '');
              const label = m && !m.label.toLowerCase().includes(base) && !base.includes(m.label.toLowerCase()) ? m.label : undefined;
              const where = it.machineId === '' ? freeLabel(ex) : label || REASON_LABEL[it.reason];
              return (
                <li key={it.id} className="flex items-center gap-3 py-2">
                  <TechnikTile exercise={ex} size="sm" />
                  <span className="min-w-0 flex-1">
                    <ExerciseName name={ex.unilateral ? `${ex.name} (links + rechts)` : paired(ex.name)} className="block text-sm font-semibold leading-snug" />
                    {it.reason === 'missing' ? (
                      // „neu hier“ nur, wenn du die Übung schon woanders gemacht hast – beim allerersten Training ist alles neu
                      <span className="block text-xs text-sky-300">{it.last ? tr('neu in diesem Gym') : trName(ex.muscleGroup)}</span>
                    ) : (
                      <span className="block truncate text-xs text-slate-500">
                        {where}
                        {it.reason === 'model-known' && it.knownFrom && <span className="text-emerald-400"> {tr('· wie in {0}', [it.knownFrom])}</span>}
                      </span>
                    )}
                  </span>
                  {it.last && (
                    <span className="shrink-0 text-right text-xs tabular-nums">
                      <span className="font-semibold text-slate-200">{it.last.w > 0 ? `${fmtNumber(it.last.w)} × ${it.last.r}` : tr('{0} Wdh.', [it.last.r])}</span>
                      <span className="block text-[10px] text-slate-500">{it.last.sameMachine ? tr('zuletzt') : tr('zuletzt, anderes Gerät')}</span>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          {(skipped > 0 || missing > 0) && (
            <p className="mt-1 flex items-start gap-1 text-[11px] text-slate-500">
              <Repeat2 size={12} className="mt-0.5 shrink-0" />
              <span>
                {tr('{0}Übungen tauschst du im Training mit einem Tipp.', [
                  skipped > 0 && tr(skipped === 1 ? '{0} Übung hier ausgeblendet. ' : '{0} Übungen hier ausgeblendet. ', [skipped]),
                ])}
              </span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
