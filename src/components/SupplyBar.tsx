/** Balken „Sets / genug“ eines Muskels – im Fortschritt und im Plan gleich */
import { BRAND, LOW } from '../domain/palette';
import { fmtNumber } from '../domain/units';

export function SupplyBar({ m, label }: { m: { sets: number; min: number; enough: boolean }; label: string }) {
  return (
    <>
      <span className="flex items-baseline justify-between gap-2 text-[14px]">
        <span className="truncate font-semibold">{label}</span>
        <span className="shrink-0 tabular-nums text-slate-400">
          <b className="text-white">{fmtNumber(m.sets, 1)}</b> / {m.min}
        </span>
      </span>
      <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-slate-800">
        <span className="block h-full rounded-full" style={{ width: `${Math.min(100, (m.sets / m.min) * 100)}%`, background: m.enough ? BRAND : LOW }} />
      </span>
    </>
  );
}
