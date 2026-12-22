import { tr, LOCALE } from '../../i18n';
import { BAR_KG, platesPerSide } from '../../domain/plates';

const fmtPlate = (n: number) => n.toLocaleString(LOCALE, { maximumFractionDigits: 2 });

/** Scheibenrechner unter dem Gewicht: was pro Seite auf die 20-kg-Stange kommt */
export function PlateHint({ kg }: { kg?: number }) {
  const r = kg === undefined ? null : platesPerSide(kg);
  if (!r) return null;
  return (
    <p className="mt-1.5 text-center text-xs text-slate-400" data-testid="plates">
      {tr('Pro Seite: {0}', [r.plates.length ? r.plates.map(fmtPlate).join(' + ') : '–'])}
      {r.rest > 0 && <span className="text-orange-300">{' · ' + tr('{0} kg fehlen je Seite', [fmtPlate(r.rest)])}</span>}
      <span className="text-slate-500">{' · ' + tr('Stange {0} kg', [BAR_KG])}</span>
    </p>
  );
}
