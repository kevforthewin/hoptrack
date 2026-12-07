import { tr } from '../../i18n';
/** Pause nach jedem Satz: Countdown unten am Bildschirm, ±15 s, Überspringen. Startet aus dem Zeitpunkt des letzten Satzes – übersteht Neuladen. */
import { useEffect, useRef, useState } from 'react';
import { Timer, X } from 'lucide-react';

export const DEFAULT_REST_SEC = 90;
/** nach Ablauf noch kurz „Weiter geht's“ zeigen */
const DONE_SHOW_MS = 6000;

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function RestTimer({ lastSetAt, enabled, restSec = DEFAULT_REST_SEC }: { lastSetAt?: number; enabled: boolean; restSec?: number }) {
  const [now, setNow] = useState(Date.now());
  const [extra, setExtra] = useState({ for: 0, sec: 0 });
  const [skipped, setSkipped] = useState(0);
  const buzzed = useRef(0);
  const add = lastSetAt && extra.for === lastSetAt ? extra.sec : 0;
  const end = lastSetAt ? lastSetAt + (restSec + add) * 1000 : 0;
  const visible = enabled && !!lastSetAt && skipped !== lastSetAt && now < end + DONE_SHOW_MS;

  useEffect(() => {
    if (!visible) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [visible]);
  // neuer Satz → sofort neu rechnen
  useEffect(() => setNow(Date.now()), [lastSetAt]);
  const left = Math.max(0, Math.ceil((end - now) / 1000));
  useEffect(() => {
    if (visible && left === 0 && lastSetAt && buzzed.current !== lastSetAt) {
      buzzed.current = lastSetAt;
      navigator.vibrate?.([200, 100, 200]);
    }
  }, [visible, left, lastSetAt]);

  if (!visible || !lastSetAt) return null;
  const done = left === 0;
  const pct = Math.min(1, (now - lastSetAt) / ((restSec + add) * 1000));
  const shift = (d: number) => setExtra({ for: lastSetAt, sec: Math.max(-restSec + 15, add + d) });
  const btn = 'h-10 rounded-xl bg-slate-700 px-3 text-sm font-semibold active:bg-slate-500';
  return (
    <>
      <div className="h-20" aria-hidden />
      <div className="fixed inset-x-0 bottom-0 z-20 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div
          role="timer"
          aria-live="polite"
          className={`relative mx-auto max-w-md overflow-hidden rounded-2xl ring-1 backdrop-blur ${done ? 'bg-emerald-500/20 ring-emerald-400/40' : 'bg-slate-900/95 ring-white/10'}`}
        >
          {!done && <div className="absolute inset-y-0 left-0 bg-white/5" style={{ width: `${pct * 100}%` }} aria-hidden />}
          <div className="relative flex items-center gap-2 px-3 py-2">
            <Timer size={20} className={done ? 'text-emerald-300' : 'text-slate-400'} aria-hidden />
            <div className="min-w-0 flex-1 leading-tight">
              <div className="text-xl font-bold tabular-nums">{done ? tr("Weiter geht's") : mmss(left)}</div>
              <div className="text-[11px] text-slate-400">{done ? tr('Nächster Satz') : tr('Pause')}</div>
            </div>
            {!done && (
              <>
                <button type="button" className={btn} onClick={() => shift(-15)} aria-label={tr('15 Sekunden weniger')}>
                  −15
                </button>
                <button type="button" className={btn} onClick={() => shift(15)} aria-label={tr('15 Sekunden mehr')}>
                  +15
                </button>
              </>
            )}
            <button type="button" className="-mr-1 p-2 text-slate-400" onClick={() => setSkipped(lastSetAt)} aria-label={tr('Pause beenden')}>
              <X size={18} />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
