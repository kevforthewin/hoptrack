import { useState } from 'react';
import { Segmented } from '../../components/ui';
import { fmtKg, fmtNumber } from '../../domain/units';
import { tr } from '../../i18n';

const COMMON = [1, 2, 2.5, 5];

/** Gewichtsstufen einstellen: antippen genügt, −/+ und Vorschläge passen sofort und in kommenden Trainings */
export function StepField({
  value,
  from,
  free,
  onChange,
}: {
  value: number;
  /** Beispiel: Gewicht vom letzten Mal */ from?: number;
  free?: boolean;
  onChange: (kg: number) => unknown;
}) {
  const [own, setOwn] = useState<string>();
  const other = own !== undefined || !COMMON.includes(value);
  return (
    <div>
      <span className="label">{tr('Gewichtsstufen (kg)')}</span>
      <div className="[&>div>span]:bg-slate-600 [&>div]:bg-slate-800 [&_button]:px-0.5">
        <Segmented
          value={other ? 'other' : String(value)}
          onChange={(v) => {
            if (v === 'other') return setOwn('');
            setOwn(undefined);
            void onChange(Number(v));
          }}
          options={[...COMMON.map((s) => ({ value: String(s), label: fmtNumber(s) })), { value: 'other', label: tr('Eigene') }]}
        />
      </div>
      {other && (
        <input
          className="input mt-2"
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          autoFocus={own !== undefined}
          aria-label={tr('Eigene Gewichtsstufe (kg)')}
          placeholder={tr('z. B. 7')}
          value={own ?? fmtNumber(value)}
          onChange={(e) => {
            setOwn(e.target.value);
            const kg = Number(e.target.value.replace(',', '.'));
            if (kg >= 0.25 && kg <= 50) void onChange(kg);
          }}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      )}
      <span className="mt-1 block text-[13px] leading-snug text-slate-400">
        {!!from && <span className="block">{tr('Nach {0} kommt {1}.', [fmtKg(from), fmtKg(from + value)])}</span>}
        {free ? tr('Gilt ab jetzt für diese Übung.') : tr('Gilt ab jetzt für dieses Gerät.')}
      </span>
    </div>
  );
}
