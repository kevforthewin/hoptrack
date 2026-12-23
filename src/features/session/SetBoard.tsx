/**
 * Ein Set nach dem anderen:
 * - Kacheln: gespeicherte Sets (antippen = ändern), das aktuelle, die offenen, „+“
 * - zwei gleiche Leisten für Gewicht und Reps: Grau unterlegt ist der aktuelle Wert (antippen = eintippen), daneben ändert man ihn.
 *   Gewicht mit −/+ (die Schrittweite steht dran), weil man nicht weiß, um wie viel es sich ändert; Reps als Zahlen zum Antippen.
 * - ein Knopf speichert; das Ziel bzw. das letzte Set ist schon eingestellt
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Minus, Plus } from 'lucide-react';
import { tr } from '../../i18n';
import { loadStep } from '../../domain/loadStep';
import { isBarbell } from '../../domain/plates';
import { stepDown, stepUp, type WorkSet } from '../../domain/progression';
import { fmtNumber, parseNum } from '../../domain/units';
import type { Exercise, GymMachine, SetEntry } from '../../model/types';
import { useToggle } from '../../local/settings';
import { PlateHint } from './PlateHint';
import { RepsDial } from './RepsDial';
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
  equip,
  sets,
  target,
  test,
  after,
  previous,
  bestBefore,
  rows,
  hint,
  saved,
  locked,
  onSave,
  onAddRow,
}: {
  exercise: Exercise;
  machine?: GymMachine;
  /** Gewichtsstufe des Geräts */
  equip: number;
  sets: SetEntry[];
  target: WorkSet[];
  /** neues Gerät oder lange Pause: erstes Set ist ein Test (so viele Reps wie möglich) … */
  test?: boolean;
  /** … und daraus Gewicht und Reps für das nächste */
  after?: WorkSet;
  /** Sets des letzten vergleichbaren Trainings */
  previous: WorkSet[];
  /** Bestwert vor diesem Training */
  bestBefore: number;
  /** Kacheln insgesamt (gespeicherte und offene) */
  rows: number;
  /** was heute anders ist (z. B. „heute +2,5 kg“) – steht unter dem Knopf */
  hint?: ReactNode;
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
  const next: WorkSet = after ?? (onPlan ? plan : { weightKg: last.weightKg, reps: last.reps });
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
              : test && w === 0
                ? tr('Test')
                : test
                  ? after && !s
                    ? tr('Ziel {0}', [after.reps ?? '–'])
                    : ''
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
              <span className={`text-[clamp(14px,4vw,16px)] font-bold tracking-tight ${s?.excluded ? 'line-through' : ''}`}>{s ? shortSet(type, s) : nameOf(i)}</span>
              {(sub || s) && (
                <span className="flex items-center gap-1 text-[13px] text-slate-400">
                  {s && <Check size={12} strokeWidth={3.8} className="shrink-0 text-goal" aria-hidden />}
                  {/* mit PR reicht der Platz nur für die Marke */}
                  {s && best.has(s.id) ? (
                    <span className="rounded-full bg-best px-1.5 text-[10px] font-black leading-4 text-black" aria-label={tr('Neuer PR')}>
                      PR
                    </span>
                  ) : (
                    sub
                  )}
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
        equip={equip}
        start={editing ?? next}
        name={nameOf(sets.length)}
        hint={hint}
        editing={editing && { name: nameOf(sets.indexOf(editing)), onOptions: () => setMenuFor(editing) }}
        saved={editing && editId ? undefined : saved}
        locked={locked}
        onSave={async (weightKg, reps) => {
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

/** Eingabe für ein Set: Gewicht und Reps einstellen, speichern */
function Entry({
  exercise,
  machine,
  equip,
  start,
  name,
  hint,
  editing,
  saved,
  locked,
  onSave,
}: {
  exercise: Exercise;
  machine?: GymMachine;
  equip: number;
  start: WorkSet;
  /** Name des offenen Sets: „Set 2“ */
  name: string;
  hint?: ReactNode;
  editing?: { name: string; onOptions: () => void };
  saved?: Saved;
  locked?: boolean;
  onSave: (kg: number, reps: number) => Promise<unknown>;
}) {
  const bw = exercise.type === 'bodyweight';
  const [kg, setKg] = useState<number | undefined>(start.weightKg ?? (bw ? 0 : undefined));
  const [reps, setReps] = useState(Math.max(1, Math.round(start.reps ?? 10)));
  const [text, setText] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const plates = !!useToggle('plateCalc') && isBarbell(exercise);
  const label = bw ? tr('Zusatzgewicht') : tr('Gewicht');
  const inc = (w: number) => loadStep(exercise, w, equip);
  const at = kg ?? 0;
  // Schritt nach unten am Zielgewicht bemessen, damit 7 → 6 und nicht 7 → 6,5 → …
  const down = stepDown(at, inc(Math.max(0, at - inc(at))), machine?.weightSteps);
  const up = stepUp(at, inc(at), machine?.weightSteps);
  const busy = useRef(false);
  const save = async () => {
    if (busy.current) return;
    // ohne Gewicht wäre das Set wertlos: Eingabe öffnen
    if (kg === undefined) return input.current?.focus();
    busy.current = true;
    navigator.vibrate?.(12);
    try {
      await onSave(kg, reps);
    } finally {
      busy.current = false;
    }
  };
  const shown = text ?? fmtW(kg);
  const step = 'flex h-full select-none flex-col items-center justify-center gap-0.5 rounded-[19px] active:bg-slate-800';
  const by = (d: number) => <span className="h-4 text-[13px] leading-4 text-slate-400">{d > 1e-9 ? fmtNumber(d) : ''}</span>;

  return (
    <>
      <div className="mt-4 grid h-20 grid-cols-[1fr_2.3fr_1fr] rounded-3xl bg-black/40 p-[5px] tabular-nums">
        <button type="button" className={step} onClick={() => setKg(down)} aria-label={tr('{0} verringern', [label])}>
          <Minus size={24} strokeWidth={2.8} className="mt-2" />
          {by(at - down)}
        </button>
        <label className="flex min-w-0 cursor-text flex-col items-center justify-center rounded-[19px] bg-slate-700 ring-inset ring-goal focus-within:ring-[2.5px]">
          <input
            ref={input}
            aria-label={label}
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            className="w-full bg-transparent text-center !text-[38px] font-extrabold leading-none tracking-[-0.04em] caret-goal outline-none placeholder:text-slate-400"
            value={shown}
            placeholder="–"
            onFocus={(e) => {
              setText(shown);
              e.target.select();
            }}
            onChange={(e) => {
              setText(e.target.value);
              setKg(parseNum(e.target.value));
            }}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            onBlur={() => setText(null)}
          />
          <span className="mt-0.5 text-[13px] font-semibold leading-none text-slate-300">{bw ? tr('kg extra') : 'kg'}</span>
        </label>
        <button type="button" className={step} onClick={() => setKg(up)} aria-label={tr('{0} erhöhen', [label])}>
          <Plus size={24} strokeWidth={2.8} className="mt-2" />
          {by(up - at)}
        </button>
      </div>

      <div className="mt-2.5">
        <RepsDial value={reps} onChange={setReps} />
      </div>

      <button
        type="button"
        data-testid="save-set"
        disabled={locked}
        onClick={save}
        className={`mt-3 flex h-[60px] w-full items-center justify-center gap-2 rounded-3xl bg-goal text-lg font-bold text-black transition-[opacity,transform] active:scale-[0.98] ${
          locked || kg === undefined ? 'opacity-40' : ''
        }`}
      >
        <Check size={22} strokeWidth={3} aria-hidden />
        {editing ? tr('Änderung speichern') : tr('{0} speichern', [name])}
      </button>
      {plates && <PlateHint kg={kg} />}
      <p className="mt-2 flex min-h-[30px] items-center justify-center gap-2 text-center text-[15px] font-semibold leading-snug text-slate-400" aria-live="polite">
        {saved?.fresh ? (
          <SavedLine saved={saved} />
        ) : (
          (editing && (
            <>
              <span>{tr('{0} ändern', [editing.name])}</span>
              <button
                type="button"
                className="shrink-0 py-1 text-slate-50 underline underline-offset-4"
                onClick={editing.onOptions}
                aria-label={tr('{0} Optionen', [editing.name])}
              >
                {tr('Optionen')}
              </button>
            </>
          )) ||
          (hint && <span className="text-sm font-normal">{hint}</span>)
        )}
      </p>
      {saved && !editing && <Effort saved={saved} />}
    </>
  );
}

/** „✓ Set 1: 52,5 × 10 · Rückgängig“ – immer einzeilig, damit darunter nichts springt */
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
