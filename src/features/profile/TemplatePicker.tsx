import { tr, trName } from '../../i18n';
import { CATALOG_EXERCISES } from '../../catalog/catalog';
import { splitName } from '../../components/ExerciseName';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Modal } from '../../components/ui';
import { repsFor, slotById, slotsForTime, TEMPLATES } from '../../domain/slots';
import { all, getMeta, save, setMeta } from '../../local/db';
import { createPlanFromTemplate } from '../../local/plans';
import { TemplateFacts } from './PlanGuide';

/** Beispielübung statt Fachbegriff („Brustpresse“ statt „Horizontal drücken“) – im Gym kann es eine Alternative werden */
const exampleName = (slotId: string) => {
  const slot = slotById(slotId);
  const e = CATALOG_EXERCISES.find((x) => x.id === slot?.alternatives[0]);
  return e ? splitName(trName(e.name)).title : (slot?.label ?? '');
};
const MINUTES: [number, string][] = [
  [45, tr('45 min')],
  [60, tr('60 min')],
  [75, tr('75+ min')],
];
// Einsteiger-Empfehlung zuerst
const ORDERED = [...TEMPLATES].sort((a, b) => Number(!!b.guide.beginner) - Number(!!a.guide.beginner));

/** Neuer Plan: aus Vorlage oder leer */
export function TemplatePicker({ open, onClose }: { open: boolean; onClose: () => void }) {
  const nav = useNavigate();
  const [openId, setOpenId] = useState<string | null>(null);
  const [freq, setFreq] = useState<Record<string, number>>({});
  const [minutes, setMinutes] = useState(60);
  // Zeit pro Training aus der Einrichtung übernehmen
  useEffect(() => {
    if (open) void getMeta<number>('trainingMinutes').then((m) => m && setMinutes(m));
  }, [open]);

  const take = async (id: string) => {
    const t = TEMPLATES.find((x) => x.id === id)!;
    // Übungen passend zum zuletzt genutzten Gym wählen
    const gymId = (await getMeta<{ gymId?: string }>('lastStart'))?.gymId || undefined;
    const plan = await createPlanFromTemplate(id, freq[id] ?? t.frequencies[0], false, gymId, minutes);
    await setMeta('trainingMinutes', minutes);
    onClose();
    nav(`/plan/${plan.id}`);
  };
  const empty = async () => {
    // Name lässt sich im Plan über „Name ändern“ anpassen
    const plan = await save('plans', { name: tr('Mein Plan'), order: (await all('plans')).length });
    onClose();
    nav(`/plan/${plan.id}`);
  };

  return (
    <Modal open={open} onClose={onClose} title={tr('Neuer Plan')}>
      <Button variant="secondary" className="mb-4 w-full" onClick={empty}>
        {tr('Eigenen Plan erstellen')}
      </Button>
      <h3 className="font-bold">{tr('Empfehlungen von HopTrack')}</h3>
      <p className="mb-3 mt-0.5 text-sm text-slate-400">
        {tr('Bewährte Pläne: Grundübungen zuerst, 3 Sätze pro Übung. Du machst immer den nächsten Tag – Übungen kannst du danach jederzeit tauschen.')}
      </p>
      <div className="mb-3 flex items-center gap-2" role="radiogroup" aria-label={tr('Zeit pro Training')}>
        {MINUTES.map(([m, label]) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={minutes === m}
            onClick={() => setMinutes(m)}
            className={`flex-1 rounded-full py-2 text-sm font-semibold ${minutes === m ? 'bg-white text-black' : 'bg-slate-700 text-slate-300'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="space-y-2">
        {ORDERED.map((t) => {
          const f = freq[t.id] ?? t.frequencies[0];
          const expanded = openId === t.id;
          return (
            <div key={t.id} className="rounded-2xl bg-slate-800/60 p-3">
              <button type="button" className="flex w-full items-start justify-between text-left" onClick={() => setOpenId(expanded ? null : t.id)}>
                <span>
                  <span className="block font-semibold">{t.name}</span>
                  <span className="block text-xs text-slate-400">{tr('Passt, wenn {0}', [t.guide.fits])}</span>
                  {t.guide.beginner && !expanded && <span className="chip mt-1.5 bg-emerald-500/15 text-emerald-300">{tr('Für Einsteiger empfohlen')}</span>}
                </span>
                <span className="chip ml-2 shrink-0 bg-slate-700 text-slate-200">
                  {tr('{0}×', [
                    t.frequencies
                      .slice()
                      .sort((a, b) => a - b)
                      .join(' / '),
                  ])}
                </span>
              </button>
              {expanded && (
                <div className="mt-3 space-y-3">
                  <TemplateFacts t={t} hideFits hideFreq hideCount />
                  <div className="space-y-2 rounded-xl bg-black/30 p-2.5">
                    {t.days.map((d) => {
                      const slots = slotsForTime(d, minutes);
                      return (
                        <div key={d.name}>
                          <p className="text-sm font-semibold">
                            {d.name} <span className="font-normal text-slate-500">{tr('· {0} Übungen à {1} Sätze', [slots.length, repsFor(slotById(slots[0])!).sets])}</span>
                          </p>
                          <p className="text-xs text-slate-400">{slots.map(exampleName).join(' · ')}</p>
                        </div>
                      );
                    })}
                  </div>
                  {t.frequencies.length > 1 && (
                    <div className="flex items-center gap-2">
                      <span className="shrink-0 text-xs text-slate-400">{tr('Ziel pro Woche')}</span>
                      {[...t.frequencies]
                        .sort((a, b) => a - b)
                        .map((x) => (
                          <button
                            key={x}
                            type="button"
                            onClick={() => setFreq({ ...freq, [t.id]: x })}
                            className={`flex-1 rounded-full py-2 text-sm font-semibold ${f === x ? 'bg-white text-black' : 'bg-slate-700 text-slate-300'}`}
                          >
                            {tr('{0}×', [x])}
                          </button>
                        ))}
                    </div>
                  )}
                  <Button className="w-full" onClick={() => take(t.id)}>
                    {tr('Übernehmen')}
                  </Button>
                  <p className="text-[11px] text-slate-500">
                    {tr('Setzt dein Wochenziel auf {0}× – nur ein Richtwert. Danach kannst du jede Übung tauschen, hinzufügen oder entfernen.', [f])}
                  </p>
                </div>
              )}
            </div>
          );
        })}
        <PastePlan onDone={onClose} />
      </div>
    </Modal>
  );
}

/**
 * Geteilten Plan per Link einfügen – nötig in der installierten App (Home-Bildschirm), die auf dem iPhone
 * einen eigenen Speicher hat: ein in Safari geöffneter Link landet sonst nicht in der App.
 */
function PastePlan({ onDone }: { onDone: () => void }) {
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const go = (raw: string) => {
    const m = raw.match(/[?&]d=([A-Za-z0-9_-]+)/);
    if (!m) return setErr(tr('Das ist kein Plan-Link.'));
    onDone();
    nav(`/plan-import?d=${m[1]}`);
  };
  if (!open)
    return (
      <Button variant="secondary" className="w-full" onClick={() => setOpen(true)}>
        {tr('Geteilten Plan einfügen')}
      </Button>
    );
  return (
    <div className="space-y-2 rounded-2xl bg-slate-800/60 p-3">
      <p className="text-sm text-slate-300">{tr('Plan-Link einfügen, den dir jemand geschickt hat:')}</p>
      <textarea className="input" rows={3} value={text} onChange={(e) => (setText(e.target.value), setErr(''))} placeholder="https://…/#/plan-import?d=…" />
      {err && <p className="text-sm text-red-400">{err}</p>}
      <div className="flex gap-2">
        <Button
          variant="secondary"
          className="flex-1"
          onClick={async () => {
            try {
              const t = await navigator.clipboard.readText();
              setText(t);
              go(t);
            } catch {
              setErr(tr('Einfügen nicht erlaubt – bitte lange ins Feld tippen und „Einsetzen“ wählen.'));
            }
          }}
        >
          {tr('Aus Zwischenablage')}
        </Button>
        <Button className="flex-1" disabled={!text.trim()} onClick={() => go(text)}>
          {tr('Übernehmen')}
        </Button>
      </div>
    </div>
  );
}
