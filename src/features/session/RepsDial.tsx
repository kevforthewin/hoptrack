/**
 * Reps-Leiste: Der aktuelle Wert steht grau unterlegt in der Mitte. Nachbarzahl antippen oder wischen stellt ihn um,
 * das graue Feld antippen öffnet die Zifferntastatur. Gespeichert wird hier nichts.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { reducedMotion } from '../../components/motion';
import { tr } from '../../i18n';
import { parseNum } from '../../domain/units';

/** so viele Zahlen sind gleichzeitig zu sehen (ungerade: der Wert steht in der Mitte) */
const VISIBLE = 5;
/** das graue Feld ist breiter als ein Platz: Nachbarn etwas nach außen rücken, damit die Abstände gleich wirken */
const SHIFT: Record<number, number> = { [-2]: -4, [-1]: -12, 1: 12, 2: 4 };

export function RepsDial({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState<string | null>(null);
  const now = useRef(value);
  now.current = value;
  // Nur eine Geste darf den Wert über die Position ändern – sonst zählten auch Zwischenstände, wenn die Leiste selbst gleitet
  const gesture = useRef(false);

  const place = (n: number, smooth = false) => {
    const el = box.current;
    if (!el) return;
    gesture.current = false;
    el.scrollTo({ left: ((n - 1) * el.clientWidth) / VISIBLE, behavior: smooth && !reducedMotion() ? 'smooth' : 'instant' });
  };
  useLayoutEffect(() => {
    place(now.current);
    // Drehen des Handys: gleicher Wert, neue Breite
    const ro = new ResizeObserver(() => place(now.current));
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, []);
  // eingetippt: Leiste mitnehmen
  useLayoutEffect(() => {
    if (text !== null) place(value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const count = Math.max(40, value + 15);
  return (
    <div className="relative h-20 overflow-hidden rounded-3xl bg-black/40 tabular-nums" data-testid="reps" data-value={value}>
      <span className="absolute inset-y-[5px] left-1/2 flex w-[31%] -translate-x-1/2 items-end justify-center rounded-[19px] bg-slate-700 pb-2 text-[13px] font-semibold leading-none text-slate-300">
        {tr('Reps')}
      </span>
      <div
        ref={box}
        role="group"
        aria-label={tr('Reps')}
        className="relative flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain px-[40%] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        onPointerDown={() => (gesture.current = true)}
        onWheel={() => (gesture.current = true)}
        onScroll={(e) => {
          const el = e.currentTarget;
          if (!gesture.current || !el.clientWidth) return;
          const n = Math.max(1, Math.min(count, Math.round((el.scrollLeft * VISIBLE) / el.clientWidth) + 1));
          if (n !== now.current) onChange(n);
        }}
      >
        {Array.from({ length: count }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            tabIndex={-1}
            aria-label={tr('{0} Reps', [n])}
            aria-pressed={n === value}
            onClick={() => {
              if (n === value) {
                place(n);
                return input.current?.focus();
              }
              onChange(n);
              place(n, true);
            }}
            className={`flex w-full shrink-0 snap-center items-center justify-center leading-none ${
              n === value ? 'pb-4 text-[38px] font-extrabold tracking-[-0.04em]' : 'text-xl font-semibold text-slate-300 active:text-slate-50'
            }`}
          >
            <span className="transition-transform duration-150" style={{ transform: `translateX(${SHIFT[n - value] ?? 0}px)` }}>
              {n}
            </span>
          </button>
        ))}
      </div>
      <input
        ref={input}
        aria-label={tr('Reps eintippen')}
        inputMode="numeric"
        enterKeyHint="done"
        autoComplete="off"
        maxLength={3}
        className="pointer-events-none absolute inset-y-[5px] left-1/2 w-[31%] -translate-x-1/2 rounded-[19px] bg-slate-700 text-center !text-[38px] font-extrabold tracking-[-0.04em] caret-goal opacity-0 outline-none ring-[2.5px] ring-inset ring-goal focus:pointer-events-auto focus:opacity-100"
        value={text ?? String(value)}
        onFocus={(e) => {
          setText(String(value));
          e.target.select();
        }}
        onChange={(e) => {
          setText(e.target.value);
          const n = Math.round(parseNum(e.target.value) ?? 0);
          if (n >= 1) onChange(Math.min(n, 999));
        }}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        onBlur={() => setText(null)}
      />
    </div>
  );
}
