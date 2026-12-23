import { tr } from '../../i18n';
import { LOCALE } from '../../i18n';
import { TOOLTIP_STYLE } from '../../domain/palette';
/** Fortschritt, unten: Körpergewicht und Cardio als je eine Zeile, Details im Sheet. */
import { useState, type ReactNode } from 'react';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChevronRight, Plus, X } from 'lucide-react';
import { Modal } from '../../components/ui';
import { remove, save } from '../../local/db';
import { isoOf } from '../../domain/dashboard';
import { fmtDate, fmtNumber, fmtShortDate, parseNum } from '../../domain/units';
import { CardioCard } from '../cardio/CardioCard';
import type { ProgressData } from './progressData';

const tsOf = (iso: string) => new Date(`${iso}T12:00:00`).getTime();

export function BodyRows({ data }: { data: ProgressData }) {
  const [open, setOpen] = useState<'weight' | 'cardio'>();
  const last = data.bodyweights.at(-1);
  const delta = last && monthDelta(data);
  const from = Date.now() - 7 * 86400000;
  const cardio = data.cardio.filter((c) => tsOf(c.date) >= from).reduce((a, c) => a + c.durationMin, 0);
  const row = (title: string, sub: string, end: ReactNode, onClick: () => void) => (
    <button type="button" onClick={onClick} className="flex w-full items-center justify-between gap-3 rounded-card bg-slate-900 p-4 text-left active:bg-slate-800">
      <span>
        <span className="block text-[15px] font-semibold">{title}</span>
        <span className="block text-[13px] text-slate-400">{sub}</span>
      </span>
      {end}
    </button>
  );
  return (
    <>
      {data.cardio.length > 0 &&
        row(tr('Cardio'), tr('{0} min in den letzten 7 Tagen', [fmtNumber(cardio, 0)]), <ChevronRight size={18} className="text-slate-600" />, () => setOpen('cardio'))}
      {row(
        tr('Körpergewicht'),
        last ? [`${fmtNumber(last.weightKg, 1)} kg`, delta].filter(Boolean).join(' · ') : tr('Optional'),
        <span className="flex items-center gap-1 rounded-full bg-slate-800 px-3 py-1.5 text-sm font-semibold">
          <Plus size={15} />
          {tr('Eintragen')}
        </span>,
        () => setOpen('weight'),
      )}
      <Modal open={open === 'weight'} onClose={() => setOpen(undefined)} title={tr('Körpergewicht')}>
        <Bodyweight data={data} />
      </Modal>
      <Modal open={open === 'cardio'} onClose={() => setOpen(undefined)} title={tr('Cardio')}>
        <CardioCard />
      </Modal>
    </>
  );
}

function monthDelta(data: ProgressData): string | undefined {
  const last = data.bodyweights.at(-1)!;
  const ref = data.bodyweights.find((e) => tsOf(e.date) >= Date.now() - 30 * 86400000);
  if (!ref || ref === last) return undefined;
  const d = last.weightKg - ref.weightKg;
  return tr('{0}{1} kg in 30 Tagen', [d >= 0 ? '+' : '−', fmtNumber(Math.abs(d), 1)]);
}

function Bodyweight({ data }: { data: ProgressData }) {
  const entries = data.bodyweights;
  const [value, setValue] = useState('');
  const [all, setAll] = useState(false);
  const last = entries.at(-1);
  const delta = last && monthDelta(data);
  const points = entries.map((e) => ({ date: tsOf(e.date), value: e.weightKg }));

  const add = async () => {
    const kg = parseNum(value);
    if (!kg || kg < 20 || kg > 400) return;
    const today = isoOf(Date.now());
    const existing = entries.find((e) => e.date === today);
    if (existing) await remove('bodyweights', existing.id);
    await save('bodyweights', { date: today, weightKg: kg });
    setValue('');
  };

  return (
    <div className="pb-2">
      <div className="flex items-start justify-between">
        <p className="text-[13px] text-slate-500">{last ? tr('zuletzt {0}', [fmtDate(tsOf(last.date))]) : tr('noch kein Eintrag')}</p>
        {last && (
          <div className="text-right">
            <p className="text-2xl font-bold tabular-nums">
              {fmtNumber(last.weightKg, 1)}
              <span className="ml-0.5 text-sm font-normal text-slate-500">kg</span>
            </p>
            {delta && <p className="text-xs text-slate-500">{delta}</p>}
          </div>
        )}
      </div>

      {points.length >= 2 && (
        <div className="mt-3 h-36">
          <ResponsiveContainer>
            <LineChart data={points} margin={{ top: 6, right: 6, bottom: 0, left: -12 }}>
              <XAxis
                dataKey="date"
                type="number"
                scale="time"
                domain={['dataMin', 'dataMax']}
                tickFormatter={fmtShortDate}
                tick={{ fontSize: 10, fill: '#8e8e93' }}
                axisLine={false}
                tickLine={false}
                minTickGap={28}
              />
              <YAxis
                domain={['dataMin - 1', 'dataMax + 1']}
                tick={{ fontSize: 10, fill: '#8e8e93' }}
                axisLine={false}
                tickLine={false}
                width={40}
                tickFormatter={(v: number) => fmtNumber(v, 0)}
              />
              <Tooltip
                labelFormatter={(d: number) => new Date(d).toLocaleDateString(LOCALE)}
                formatter={(v: number) => [`${fmtNumber(v, 1)} kg`, tr('Gewicht')]}
                contentStyle={TOOLTIP_STYLE}
              />
              <Line type="monotone" dataKey="value" stroke="#fff" strokeWidth={2} dot={points.length < 30 ? { r: 2.5, fill: '#fff' } : false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="mt-3 flex gap-2">
        <input
          className="input flex-1"
          inputMode="decimal"
          placeholder={last ? tr('heute, z. B. {0}', [fmtNumber(last.weightKg, 1)]) : tr('Gewicht heute (kg)')}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          aria-label={tr('Körpergewicht heute')}
        />
        <button type="button" className="rounded-2xl bg-goal px-4 font-semibold text-black disabled:opacity-40" disabled={!parseNum(value)} onClick={add}>
          {tr('Eintragen')}
        </button>
      </div>

      {entries.length > 0 && (
        <>
          <button type="button" className="mt-2 w-full py-1 text-xs text-slate-400" onClick={() => setAll(!all)}>
            {all ? tr('Einträge ausblenden') : tr('Alle Einträge ({0})', [entries.length])}
          </button>
          {all && (
            <ul className="divide-y divide-slate-800 text-sm">
              {[...entries].reverse().map((e) => (
                <li key={e.id} className="flex items-center justify-between py-1.5">
                  <span className="text-slate-400">{fmtDate(tsOf(e.date))}</span>
                  <span className="flex items-center gap-3 tabular-nums">
                    {fmtNumber(e.weightKg, 1)} kg
                    <button type="button" aria-label={tr('Eintrag löschen')} className="text-slate-600" onClick={() => remove('bodyweights', e.id)}>
                      <X size={16} />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
