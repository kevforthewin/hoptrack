/**
 * Ein Set nach dem anderen:
 * - Kacheln: gespeicherte Sets (antippen = ändern), das aktuelle, die offenen, „+“
 * - Gewicht groß mit −/+; die Zahl antippen zum Eintippen
 * - Reihe mit Reps: Zahl antippen speichert das Set. Das Ziel ist groß und orange.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, Minus, Plus } from 'lucide-react';
import { tr } from '../../i18n';
import { inputStep } from '../../domain/loadStep';
import { isBarbell } from '../../domain/plates';
import { stepDown, stepUp, type WorkSet } from '../../domain/progression';
import { parseNum } from '../../domain/units';
import type { Exercise, GymMachine, SetEntry } from '../../model/types';
import { useToggle } from '../../local/settings';
import { PlateHint } from './PlateHint';
import { fmtW, scoreOf, shortSet } from './setFormat';
import { SetMenu } from './SetMenu';

/** zuletzt gespeichertes Set (auch das der vorigen Übung): kurz bestätigen, mit Rückgängig */
export interface Saved {
  set: SetEntry;
  text: string;
  /** gerade eben gespeichert: Bestätigung zeigen */
  fresh: boolean;
  undo: () => void;
  setRir: (rir: number | undefined) => void;
}

export function SetBoard({
  exercise,
  machine,
  sets,
  target,
  previous,
  bestBefore,
  rows,
  saved,
  locked,
  onSave,
  onAddRow,
}: {
  exercise: Exercise;
  machine?: GymMachine;
  sets: SetEntry[];
  target: WorkSet[];
  /** Sets des letzten vergleichbaren Trainings */
  previous: WorkSet[];
  /** Bestwert vor diesem Training */
  bestBefore: number;
  /** Kacheln insgesamt (gespeicherte und offene) */
  rows: number;
  saved?: Saved;
  /** direkt nach dem Speichern kurz gesperrt: ein Doppeltipp speichert nicht zwei Sets */
  locked?: boolean;
  onSave: (v: Partial<SetEntry>, logged?: SetEntry, info?: { pr: boolean; label: string }) => Promise<unknown>;
  onAddRow: () => void;
}) {
  const type = exercise.type;
  const [editId, setEditId] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<SetEntry | null>(null);
  const work = sets.filter((s) => !s.isWarmup);
  const numbered = work.filter((s) => s.setType !== 'drop');
  // alles gespeichert: das letzte Set ist offen zum Ändern
  const editing = sets.find((s) => s.id === editId) ?? (sets.length >= rows ? sets.at(-1) : undefined);

  // PRs innerhalb dieses Trainings (laufender Höchstwert)
  let running = bestBefore;
  const best = new Set<string>();
  for (const s of work) {
    if (s.excluded) continue;
    const v = scoreOf(type, s);
    if (bestBefore > 0 && v > running + 1e-9) best.add(s.id);
    running = Math.max(running, v);
  }

  // Vorgabe fürs offene Set: Ziel; mit anderem Gewicht weitergemacht → Gewicht und Reps vom letzten Set
  const last = numbered.at(-1) ?? work.at(-1);
  const plan = target[work.length] ?? target.at(-1) ?? {};
  const onPlan = !last || (plan.weightKg !== undefined ? last.weightKg === plan.weightKg : type === 'bodyweight' && !last.weightKg);
  const next: WorkSet = onPlan ? plan : { weightKg: last.weightKg, reps: last.reps };
  const nameOf = (i: number) => {
    const s = sets[i];
    if (s?.isWarmup) return tr('Warm-up');
    if (s?.setType === 'drop') return tr('Drop-Set');
    return tr('Set {0}', [(s ? numbered.indexOf(s) : numbered.length + i - sets.length) + 1]);
  };

  const tiles = useRef<HTMLDivElement>(null);
  const current = editing ? sets.indexOf(editing) : sets.length;
  useLayoutEffect(() => {
    const box = tiles.current;
    const el = box?.children[current] as HTMLElement | undefined;
    if (box && el) box.scrollLeft = el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2;
  }, [current, rows]);

  return (
    <div>
      <div ref={tiles} className="relative -mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {Array.from({ length: rows }, (_, i) => {
          const s = sets[i];
          const w = s ? (s.isWarmup ? -1 : work.indexOf(s)) : work.length + i - sets.length;
          const prev = previous[w];
          const goal = target[w] ?? target.at(-1);
          const ref = s?.weightKg ?? next.weightKg;
          const sub = s?.excluded
            ? tr('zählt nicht')
            : s && (s.isWarmup || s.setType)
              ? s.isWarmup
                ? tr('Warm-up')
                : s.setType === 'drop'
                  ? tr('Drop-Set')
                  : tr('Bis Versagen')
              : prev
                ? (prev.weightKg ?? 0) === (ref ?? 0)
                  ? tr('zuletzt {0}', [prev.reps ?? '–'])
                  : shortSet(type, prev)
                : goal?.reps
                  ? tr('Ziel {0}', [goal.reps])
                  : '';
          return (
            <button
              key={s?.id ?? `o${i}`}
              type="button"
              aria-label={s ? tr('{0}: {1}, ändern', [nameOf(i), shortSet(type, s)]) : nameOf(i)}
              aria-current={i === current || undefined}
              disabled={!s && i > sets.length}
              onClick={() => setEditId(s && editId !== s.id ? s.id : null)}
              className={`flex h-[58px] min-w-[84px] flex-1 shrink-0 flex-col items-center justify-center whitespace-nowrap rounded-2xl px-1.5 leading-tight tabular-nums ${
                i === current ? 'ring-[2.5px] ring-inset ring-slate-50' : 'bg-slate-800'
              }`}
            >
              <span className={`flex items-center gap-0.5 text-[clamp(14px,4vw,16px)] font-bold tracking-tight ${s?.excluded ? 'line-through' : ''}`}>
                {s && <Check size={13} strokeWidth={3.6} className="text-goal" aria-hidden />}
                {s
                  ? type === 'bodyweight' && !s.weightKg
                    ? tr('{0} Reps', [s.reps ?? '–'])
                    : s.weightKg === (editing?.weightKg ?? next.weightKg)
                      ? tr('{0} Reps', [s.reps ?? '–'])
                      : shortSet(type, s)
                  : nameOf(i)}
              </span>
              {(sub || (s && best.has(s.id))) && (
                <span className="flex items-center gap-1 text-[13px] text-slate-400">
                  {s && best.has(s.id) && (
                    <span className="rounded-full bg-best px-1.5 text-[10px] font-black leading-4 text-black" aria-label={tr('Neuer PR')}>
                      PR
                    </span>
                  )}
                  {/* mit PR reicht der Platz nur für die Marke */}
                  {!(s && best.has(s.id)) && sub}
                </span>
              )}
            </button>
          );
        })}
        <button
          type="button"
          aria-label={tr('Set hinzufügen')}
          onClick={() => (setEditId(null), onAddRow())}
          className="flex h-[58px] w-10 shrink-0 items-center justify-center rounded-2xl text-slate-400"
        >
          <Plus size={22} strokeWidth={2} />
        </button>
      </div>

      <Entry
        // neues Set oder neues Ziel (z. B. nach „Match“) → frische Startwerte
        key={editing?.id ?? `${work.length}:${next.weightKg ?? ''}:${next.reps ?? ''}`}
        exercise={exercise}
        machine={machine}
        start={editing ?? next}
        goalLabel={editing ? tr('jetzt') : onPlan ? tr('Ziel') : tr('wie eben')}
        editing={editing && { name: nameOf(sets.indexOf(editing)), onOptions: () => setMenuFor(editing) }}
        saved={editing && editId ? undefined : saved}
        locked={locked}
        onWeight={editing ? (weightKg) => onSave({ weightKg }, editing) : undefined}
        onReps={async (weightKg, reps) => {
          const v = { weightKg, reps };
          setEditId(null);
          if (editing) await onSave(v, editing, { pr: false, label: '' });
          else await onSave({ ...v, excluded: false }, undefined, { pr: bestBefore > 0 && scoreOf(type, v) > running + 1e-9, label: nameOf(sets.length) });
        }}
      />
      <SetMenu set={menuFor} onClose={() => (setMenuFor(null), setEditId(null))} />
    </div>
  );
}

/** Eingabe für ein Set: Gewicht einstellen, Reps antippen */
function Entry({
  exercise,
  machine,
  start,
  goalLabel,
  editing,
  saved,
  locked,
  onWeight,
  onReps,
}: {
  exercise: Exercise;
  machine?: GymMachine;
  start: WorkSet;
  goalLabel: string;
  editing?: { name: string; onOptions: () => void };
  saved?: Saved;
  locked?: boolean;
  /** gespeichertes Set: Gewicht sofort übernehmen */
  onWeight?: (kg: number) => void;
  onReps: (kg: number, reps: number) => Promise<unknown>;
}) {
  const bw = exercise.type === 'bodyweight';
  const [kg, setKg] = useState<number | undefined>(start.weightKg ?? (bw ? 0 : undefined));
  const [text, setText] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const plates = !!useToggle('plateCalc') && isBarbell(exercise);
  const label = bw ? tr('Zusatzgewicht') : tr('Gewicht');
  const inc = (w: number) => inputStep(exercise, w, machine?.weightStepKg || 2.5);
  const change = (w: number) => {
    setKg(w);
    onWeight?.(w);
  };
  const minus = () => {
    const w = kg ?? 0;
    // Schritt nach unten am Zielgewicht bemessen, damit 7 → 6 und nicht 7 → 6,5 → …
    change(stepDown(w, inc(Math.max(0, w - inc(w))), machine?.weightSteps));
  };

  const goal = start.reps ? Math.round(start.reps) : undefined;
  const row = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = row.current;
    const el = box?.querySelector<HTMLElement>('[data-goal]') ?? (box?.children[9] as HTMLElement | undefined);
    if (box && el) box.scrollLeft = el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2;
  }, [goal]);
  const busy = useRef(false);
  const tap = async (reps: number) => {
    if (busy.current) return;
    // ohne Gewicht wäre das Set wertlos: Eingabe öffnen
    if (kg === undefined) return input.current?.focus();
    busy.current = true;
    navigator.vibrate?.(12);
    try {
      await onReps(kg, reps);
    } finally {
      busy.current = false;
    }
  };
  const shown = text ?? fmtW(kg);
  const round = 'flex h-[60px] w-[60px] shrink-0 select-none items-center justify-center rounded-full bg-slate-800 active:bg-slate-700';

  return (
    <>
      <div className="mt-4 flex items-center justify-between">
        <button type="button" className={round} onClick={minus} aria-label={tr('{0} verringern', [label])}>
          <Minus size={25} strokeWidth={2.8} />
        </button>
        <label className="flex min-w-0 cursor-text items-baseline justify-center gap-1.5 focus-within:text-goal">
          <input
            ref={input}
            aria-label={label}
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            className="bg-transparent text-right !text-[clamp(46px,15vw,58px)] font-extrabold leading-none tracking-[-0.04em] tabular-nums caret-goal outline-none placeholder:text-slate-600"
            style={{ width: `${Math.max(0.72, shown.replace(/[.,]/g, '').length * 0.64 + (/[.,]/.test(shown) ? 0.3 : 0) + 0.08)}em` }}
            value={shown}
            placeholder="0"
            onFocus={(e) => {
              setText(shown);
              e.target.select();
            }}
            onChange={(e) => {
              setText(e.target.value);
              setKg(parseNum(e.target.value));
            }}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            onBlur={() => {
              setText(null);
              if (kg !== undefined && kg !== start.weightKg) onWeight?.(kg);
            }}
          />
          <span className="text-xl font-semibold text-slate-400">{bw ? tr('kg extra') : 'kg'}</span>
        </label>
        <button type="button" className={round} onClick={() => change(stepUp(kg ?? 0, inc(kg ?? 0), machine?.weightSteps))} aria-label={tr('{0} erhöhen', [label])}>
          <Plus size={25} strokeWidth={2.8} />
        </button>
      </div>
      {plates && <PlateHint kg={kg} />}

      <p className="mt-3 flex min-h-[30px] items-center justify-center gap-2 text-center text-[15px] font-semibold leading-snug text-slate-400" aria-live="polite">
        {saved?.fresh ? (
          <SavedLine saved={saved} />
        ) : kg === undefined ? (
          tr('Tippe aufs Gewicht, um es einzugeben.')
        ) : editing ? (
          <>
            <span>{tr('{0} ändern: Reps antippen', [editing.name])}</span>
            <button type="button" className="shrink-0 py-1 text-slate-50 underline underline-offset-4" onClick={editing.onOptions} aria-label={tr('{0} Optionen', [editing.name])}>
              {tr('Optionen')}
            </button>
          </>
        ) : (
          tr('Wie viele Reps hast du geschafft?')
        )}
      </p>
      <div
        ref={row}
        data-testid="reps"
        className={`relative -mx-4 mt-1 flex h-[98px] items-center gap-2 overflow-x-auto px-[calc(50%-44px)] transition-opacity [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
          locked ? 'pointer-events-none opacity-40' : kg === undefined ? 'opacity-40' : ''
        }`}
      >
        {Array.from({ length: Math.max(40, (goal ?? 0) + 15) }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            data-goal={n === goal || undefined}
            aria-label={editing ? tr('Auf {0} Reps ändern', [n]) : tr('{0} Reps speichern', [n])}
            onClick={() => tap(n)}
            className={`shrink-0 tabular-nums text-black transition-transform active:scale-95 ${
              n === goal
                ? 'h-[94px] w-[88px] rounded-3xl bg-goal text-[46px] font-extrabold leading-none tracking-tight'
                : 'h-[72px] w-[58px] rounded-[18px] bg-slate-50 text-[26px] font-bold'
            }`}
          >
            {n}
            {n === goal && <span className="mt-1 block text-sm font-semibold leading-none tracking-normal">{goalLabel}</span>}
          </button>
        ))}
      </div>
      {saved && !editing && <Effort saved={saved} />}
    </>
  );
}

/** „✓ Set 1: 52,5 × 10 · Rückgängig“ – immer einzeilig, damit die Reps darunter nicht springen */
export function SavedLine({ saved }: { saved: Saved }) {
  return (
    <>
      <span className="flex min-w-0 items-center gap-1.5">
        <Check size={15} strokeWidth={3.4} className="shrink-0 text-goal" aria-label={tr('Gespeichert')} />
        <span className="truncate">{saved.text}</span>
      </span>
      <button type="button" className="shrink-0 py-1 text-slate-50 underline underline-offset-4" onClick={saved.undo}>
        {tr('Rückgängig')}
      </button>
    </>
  );
}

/** optional (Einstellungen): nach dem Speichern fragen, wie viele Reps noch drin gewesen wären */
export function Effort({ saved }: { saved: Saved }) {
  const on = useToggle('effortInput');
  const [rir, setRir] = useState(saved.set.rir);
  useEffect(() => setRir(saved.set.rir), [saved.set.id, saved.set.rir]);
  if (!on) return null;
  return (
    <div className="mt-3" role="radiogroup" aria-label={tr('Reps noch drin')}>
      <span className="mb-1.5 block text-center text-[13px] text-slate-400">{tr('Wie viele Reps wären noch drin?')}</span>
      <div className="flex gap-2">
        {[0, 1, 2, 3].map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={rir === k}
            onClick={() => {
              const v = rir === k ? undefined : k;
              setRir(v);
              saved.setRir(v);
            }}
            className={`h-11 flex-1 rounded-2xl text-sm font-semibold tabular-nums ${rir === k ? 'bg-slate-50 text-black' : 'bg-slate-800 text-slate-200'}`}
          >
            {k === 0 ? tr('0 – Limit') : k === 3 ? '3+' : k}
          </button>
        ))}
      </div>
    </div>
  );
}
