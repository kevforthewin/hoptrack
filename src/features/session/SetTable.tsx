import { tr } from '../../i18n';
/**
 * Set-Tabelle für Übungen nach Zeit (Halten und Tragen, z. B. Unterarmstütz, Farmers Walk): Set · Vorher · Dauer · kg · ✓
 * Wurde eine Übung bisher mit Strecke aufgezeichnet (ohne Gewicht), steht statt kg weiterhin km da.
 * Ziel steht grau als Platzhalter in den Feldern; ✓ übernimmt es, Eintippen überschreibt. Alle anderen Übungen: SetBoard.
 */
import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import type { WorkSet } from '../../domain/progression';
import { fmtDuration, parseDuration, parseNum } from '../../domain/units';
import type { SetEntry } from '../../model/types';
import { fmtW, shortSet } from './setFormat';
import { SetMenu } from './SetMenu';

const GRID = 'grid grid-cols-[2rem_minmax(3.1rem,1fr)_minmax(3.4rem,4.75rem)_minmax(3rem,3.75rem)_2.25rem] items-center gap-x-1.5';

export function SetTable({
  sets,
  target,
  previous,
  rows,
  onSave,
  onAddRow,
}: {
  sets: SetEntry[];
  target: WorkSet[];
  previous: WorkSet[];
  /** Zeilen insgesamt (gespeicherte und offene) */
  rows: number;
  /** neues Set speichern bzw. gespeichertes ändern */
  onSave: (v: Partial<SetEntry>, logged?: SetEntry) => Promise<unknown>;
  onAddRow: () => void;
}) {
  const [menuFor, setMenuFor] = useState<SetEntry | null>(null);
  const known = [...sets, ...previous];
  const km = known.some((s) => s.distanceM) && !known.some((s) => s.weightKg);
  /** Vorschlag je Set: das Ziel; Gewicht (und Dauer, wenn es noch kein Ziel gibt) wie im letzten Set heute */
  const hintFor = (i: number): WorkSet => {
    const t = target[i] ?? target.at(-1) ?? {};
    const last = sets.at(-1);
    return last ? { durationSec: t.durationSec ?? last.durationSec, distanceM: t.distanceM ?? last.distanceM, weightKg: last.weightKg ?? t.weightKg } : t;
  };
  return (
    <div>
      <div className={`${GRID} px-1 pb-1.5 text-xs font-semibold text-slate-500`}>
        <span className="text-center">{tr('Set')}</span>
        <span>{tr('Vorher')}</span>
        <span className="text-center">{tr('Dauer')}</span>
        <span className="text-center">{km ? 'km' : 'kg'}</span>
        <span />
      </div>
      <div className="space-y-1">
        {Array.from({ length: rows }, (_, i) => (
          <Row
            key={sets[i]?.id ?? i}
            n={String(i + 1)}
            km={km}
            prev={shortSet('time_distance', previous[i])}
            hint={hintFor(i)}
            logged={sets[i]}
            later={i > sets.length}
            onNumber={sets[i] ? () => setMenuFor(sets[i]) : undefined}
            onSave={(v) => onSave(v, sets[i])}
          />
        ))}
      </div>
      <button type="button" className="mt-2 w-full rounded-xl py-2.5 text-sm font-semibold text-slate-400 active:bg-slate-800" onClick={onAddRow}>
        {tr('+ Set hinzufügen')}
      </button>
      <SetMenu set={menuFor} onClose={() => setMenuFor(null)} />
    </div>
  );
}

function Row({
  n,
  km,
  prev,
  hint,
  logged,
  onNumber,
  later,
  onSave,
}: {
  n: string;
  /** zweites Feld: Strecke statt Gewicht */
  km: boolean;
  prev: string;
  hint: WorkSet;
  logged?: SetEntry;
  onNumber?: () => void;
  /** spätere Sets: nur Vorschau, kein Haken */
  later?: boolean;
  onSave: (v: Partial<SetEntry>) => Promise<unknown>;
}) {
  const fromSet = (s?: WorkSet) => [
    s?.durationSec !== undefined ? fmtDuration(s.durationSec) : '',
    km ? (s?.distanceM ? fmtW(s.distanceM / 1000) : '') : s?.weightKg ? fmtW(s.weightKg) : '',
  ];
  const [a, setA] = useState(fromSet(logged)[0]);
  const [b, setB] = useState(fromSet(logged)[1]);
  const ph = fromSet(hint);
  useEffect(() => {
    if (!logged) return;
    const [x, y] = fromSet(logged);
    setA(x);
    setB(y);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logged?.durationSec, logged?.distanceM, logged?.weightKg]);

  /** Werte aus Eingabe, sonst aus dem Platzhalter (= Ziel) */
  const durationSec = parseDuration(a.trim() || ph[0]);
  const second = parseNum(b.trim() || ph[1]);
  // Gewicht allein ist noch kein Set
  const v: WorkSet | null =
    !durationSec && !(km && second)
      ? null
      : { durationSec, ...(km ? { distanceM: second !== undefined ? Math.round(second * 1000) : undefined } : { weightKg: second || undefined }) };
  const doneRow = !!logged;
  // gespeichertes Set beim Verlassen eines Feldes aktualisieren
  const commitEdit = () => {
    if (logged && v && (v.durationSec !== logged.durationSec || (km ? v.distanceM !== logged.distanceM : v.weightKg !== logged.weightKg))) void onSave(v);
  };
  const inputCls = `h-10 w-full rounded-lg text-center text-base font-semibold tabular-nums outline-none placeholder:font-normal placeholder:text-slate-600 focus:ring-2 focus:ring-white/60 ${
    doneRow ? 'bg-transparent' : 'bg-slate-800'
  }`;
  return (
    <div className={`${GRID} rounded-xl px-1 py-1 ${doneRow ? 'bg-slate-800/60' : ''}`}>
      <button
        type="button"
        onClick={onNumber}
        disabled={!onNumber}
        aria-label={onNumber ? tr('Set {0} Optionen', [n]) : tr('Set {0}', [n])}
        className="mx-auto flex h-7 w-7 items-center justify-center rounded-full bg-slate-800 text-xs font-bold text-slate-300"
      >
        {n}
      </button>
      {/* „32,5 kg · 0:40“ in zwei Zeilen – passt auch auf kleine Handys */}
      <span className="text-[13px] leading-tight tabular-nums tracking-tight text-slate-500">
        {prev.split(' · ').map((x) => (
          <span key={x} className="block truncate">
            {x}
          </span>
        ))}
      </span>
      <input
        aria-label={tr('Dauer Set {0}', [n])}
        inputMode="numeric"
        enterKeyHint="next"
        className={inputCls}
        placeholder={ph[0] || 'mm:ss'}
        value={a}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setA(e.target.value)}
        onBlur={commitEdit}
      />
      <input
        aria-label={tr(km ? 'Distanz Set {0}' : 'Gewicht Set {0}', [n])}
        inputMode="decimal"
        enterKeyHint="done"
        className={inputCls}
        placeholder={ph[1] || '–'}
        value={b}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setB(e.target.value)}
        onBlur={commitEdit}
      />
      <span className="mx-auto">
        {later ? (
          <span className="block h-9 w-9" />
        ) : (
          <button
            type="button"
            aria-label={doneRow ? tr('Set {0} erledigt', [n]) : tr('Set {0} speichern', [n])}
            disabled={!doneRow && !v}
            onClick={() => !doneRow && v && onSave({ ...v, excluded: false })}
            className={`flex h-9 w-9 items-center justify-center rounded-lg transition ${doneRow ? 'text-goal' : 'bg-goal text-black active:opacity-70 disabled:opacity-40'}`}
          >
            <Check size={18} strokeWidth={3} />
          </button>
        )}
      </span>
    </div>
  );
}
