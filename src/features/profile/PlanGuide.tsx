import { tr } from '../../i18n';
/** Erklärkarte zu den Plan-Vorlagen: für wen, was daran gut ist, was man wissen sollte – zum Vergleichen vor der Wahl. */
import { Button, Modal } from '../../components/ui';
import { slotsForTime, TEMPLATES, type Template } from '../../domain/slots';

/** „6–7 Übungen“ pro Training, aus den Tagen der Vorlage */
const exerciseRange = (t: Template) => {
  // je nach Zeit pro Training (45 min bis über 60 min)
  const lo = Math.min(...t.days.map((d) => slotsForTime(d, 45).length));
  const hi = Math.max(...t.days.map((d) => slotsForTime(d, 75).length));
  return lo === hi ? String(lo) : `${lo}–${hi}`;
};

/** Eckdaten und die drei Zeilen einer Vorlage – im Vergleich und beim Aufklappen unter „+ Plan“ */
export function TemplateFacts({
  t,
  hideFits,
  hideFreq,
  hideCount,
}: {
  t: Template;
  /** steht schon in der Kopfzeile */ hideFits?: boolean;
  hideFreq?: boolean;
  /** Übungen je Tag stehen schon in der Tagesliste */ hideCount?: boolean;
}) {
  const freq = t.frequencies
    .slice()
    .sort((a, b) => a - b)
    .join(' / ');
  const rows = [
    ...(hideFits ? [] : [{ label: tr('Passt, wenn'), text: t.guide.fits }]),
    { label: tr('Darum gut'), text: t.guide.pro },
    { label: tr('Gut zu wissen'), text: t.guide.note },
  ];
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {!hideFreq && <span className="chip bg-slate-700 text-slate-200">{tr('{0}× pro Woche', [freq])}</span>}
        {!hideCount && <span className="chip bg-slate-700 text-slate-200">{tr('{0} Übungen pro Training', [exerciseRange(t)])}</span>}
        {t.guide.beginner && <span className="chip bg-emerald-500/15 text-emerald-300">{tr('Für Einsteiger empfohlen')}</span>}
      </div>
      <dl className="space-y-1.5 text-sm">
        {rows.map((r) => (
          <div key={r.label}>
            <dt className="text-xs font-semibold text-slate-400">{r.label}</dt>
            <dd className="text-slate-200">{r.text}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Alle Vorlagen untereinander; mit onPick lässt sich direkt wechseln */
export function PlanGuideModal({ open, onClose, currentId, onPick }: { open: boolean; onClose: () => void; currentId?: string; onPick?: (id: string) => void }) {
  // Einsteiger-Empfehlung zuerst
  const list = [...TEMPLATES].sort((a, b) => Number(!!b.guide.beginner) - Number(!!a.guide.beginner));
  return (
    <Modal open={open} onClose={onClose} title={tr('Welcher Plan passt zu mir?')}>
      <p className="mb-3 text-sm text-slate-400">
        {tr('Alle Pläne funktionieren – entscheidend ist, wie viele Tage du realistisch schaffst. Du kannst später jederzeit wechseln oder einzelne Übungen tauschen.')}
      </p>
      <div className="space-y-2">
        {list.map((t) => (
          <div key={t.id} className={`rounded-2xl p-3 ${t.id === currentId ? 'bg-slate-800 ring-1 ring-white/30' : 'bg-slate-800/60'}`}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="font-semibold">{t.name}</span>
              {t.id === currentId && <span className="text-xs font-semibold text-slate-300">{tr('Dein Plan')}</span>}
            </div>
            <TemplateFacts t={t} />
            {onPick && t.id !== currentId && (
              <Button variant="secondary" className="mt-3 w-full" onClick={() => onPick(t.id)}>
                {tr('Diesen Plan nehmen')}
              </Button>
            )}
          </div>
        ))}
      </div>
    </Modal>
  );
}
