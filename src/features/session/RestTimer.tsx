import { tr } from '../../i18n';
/** Pause nach jedem Satz: Countdown unten am Bildschirm, ±15 s, Überspringen. Startet aus dem Zeitpunkt des letzten Satzes – übersteht Neuladen.
 *  Länge als Einstellung „restSec“ (0 = aus) für Isolationsübungen; Grundübungen (Compound) bekommen eine Minute mehr.
 *  Änderbar im Profil oder durch Tippen auf die Zeit. */
import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getMeta, setMeta } from '../../local/db';
import { createPortal } from 'react-dom';
import { Timer, X } from 'lucide-react';
import { useToggle } from '../../local/settings';
import { beep, unlockAudio } from '../../local/sound';
import { cancelRestEnd, scheduleRestEnd } from '../../local/restNotify';

export const DEFAULT_REST_SEC = 90;
export const REST_OPTIONS = [60, 90, 120, 180];
/** eingestellte Pause in Sekunden (0 = aus) */
export const useRestSec = () => useLiveQuery(async () => (await getMeta<number>('restSec')) ?? DEFAULT_REST_SEC, []);
/** Grundübungen: so viel länger als die eingestellte Pause (Empfehlung 2–3 min statt 1–2 min) */
export const COMPOUND_EXTRA_SEC = 60;
export const restFor = (base: number, compound?: boolean) => (base > 0 && compound ? base + COMPOUND_EXTRA_SEC : base);
export const restLabel = (s: number) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : tr('Aus'));
/** nach Ablauf noch kurz „Weiter geht's“ zeigen */
const DONE_SHOW_MS = 6000;

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function RestTimer({ lastSetAt, enabled, compound }: { lastSetAt?: number; enabled: boolean; compound?: boolean }) {
  const restSec = restFor(useRestSec() ?? DEFAULT_REST_SEC, compound);
  const bonus = restFor(1, compound) - 1;
  const [picking, setPicking] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [extra, setExtra] = useState({ for: 0, sec: 0 });
  const [skipped, setSkipped] = useState(0);
  const buzzed = useRef(0);
  const sound = useToggle('restSound');
  // iOS: ändert sich ein fixierter Balken unten, während die Tastatur offen ist, springt die Seite ans Ende –
  // beim Eintippen deshalb ausblenden (liegt dann ohnehin hinter der Tastatur); Signal und Vibration laufen weiter
  const typing = useTyping();
  // iOS: Ton erst nach einer Berührung möglich – bei jedem Tippen im Training freischalten
  useEffect(() => {
    if (!sound) return;
    document.addEventListener('pointerdown', unlockAudio);
    return () => document.removeEventListener('pointerdown', unlockAudio);
  }, [sound]);
  const add = lastSetAt && extra.for === lastSetAt ? extra.sec : 0;
  const end = lastSetAt ? lastSetAt + (restSec + add) * 1000 : 0;
  const visible = enabled && restSec > 0 && !!lastSetAt && skipped !== lastSetAt && now < end + DONE_SHOW_MS;

  useEffect(() => {
    if (!visible) return;
    // Anzeige in ganzen Sekunden: genau zum Sekundenwechsel neu rendern (nicht 4× pro Sekunde), der Streifen läuft per CSS weich durch
    const toNextSecond = (end - now) % 1000;
    const t = setTimeout(() => setNow(Date.now()), toNextSecond > 0 ? toNextSecond + 5 : 1000);
    return () => clearTimeout(t);
  }, [visible, now, end]);
  // App-Version: Mitteilung zum Pausenende, auch wenn das Handy gesperrt ist
  const pending = !!sound && enabled && restSec > 0 && !!lastSetAt && skipped !== lastSetAt && end > Date.now();
  useEffect(() => {
    void (pending ? scheduleRestEnd(end) : cancelRestEnd());
  }, [pending, end]);
  useEffect(() => () => void cancelRestEnd(), []);
  // neuer Satz → sofort neu rechnen
  useEffect(() => setNow(Date.now()), [lastSetAt]);
  const left = Math.max(0, Math.ceil((end - now) / 1000));
  useEffect(() => {
    if (visible && left === 0 && lastSetAt && buzzed.current !== lastSetAt) {
      buzzed.current = lastSetAt;
      navigator.vibrate?.([200, 100, 200]);
      if (sound) beep();
    }
  }, [visible, left, lastSetAt, sound]);

  // Platzhalter immer gleich hoch: kein Höhensprung der Seite, wenn die Pause beginnt oder endet
  if (!visible || !lastSetAt || typing) return <div className="h-28" aria-hidden />;
  const done = left === 0;
  const pct = Math.min(1, (now - lastSetAt) / ((restSec + add) * 1000));
  const shift = (d: number) => setExtra({ for: lastSetAt, sec: Math.max(-restSec + 15, add + d) });
  const ending = !done && left <= 10;
  const btn = 'h-10 rounded-xl bg-black/25 px-3 text-sm font-bold active:bg-black/40';
  const tone = done ? 'bg-emerald-500 text-black' : ending ? 'bg-orange-500 text-black animate-pulse' : 'bg-[#10B981] text-black';
  // Portal an body + fixed bottom: bleibt unten, egal was die Eltern machen; Platzhalter hält den Inhalt frei
  return (
    <>
      <div className="h-28" aria-hidden />
      {createPortal(
        <div className="vv-fix pointer-events-none fixed inset-x-0 bottom-0 z-40 animate-slide-up px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div
            role="timer"
            aria-live="polite"
            data-ending={ending || undefined}
            className={`pointer-events-auto relative mx-auto max-w-md overflow-hidden rounded-2xl shadow-lg shadow-black/40 transition-colors ${tone}`}
          >
            {!done && (
              <div className="absolute inset-x-0 bottom-0 h-1.5 bg-black/20" aria-hidden>
                <div
                  className="h-full origin-left bg-white/80 transition-transform duration-1000 ease-linear"
                  style={{ transform: `scaleX(${Math.max(0, 1 - pct - 1 / Math.max(1, restSec + add))})` }}
                />
              </div>
            )}
            <div className="relative flex items-center gap-2 px-3 pb-3 pt-2.5">
              <Timer size={22} aria-hidden />
              <button type="button" className="min-w-0 flex-1 text-left leading-tight" onClick={() => setPicking((x) => !x)} aria-expanded={picking}>
                <div className="text-2xl font-extrabold tabular-nums">{done ? tr("Weiter geht's") : mmss(left)}</div>
                <div className="text-xs font-medium opacity-75">{done ? tr('Nächstes Set') : compound ? tr('Compound · Zeit ändern') : tr('Pause · Zeit ändern')}</div>
              </button>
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
              <button type="button" className="-mr-1 p-2 opacity-75" onClick={() => setSkipped(lastSetAt)} aria-label={tr('Pause beenden')}>
                <X size={20} />
              </button>
            </div>
            {picking && (
              <div className="relative flex items-center gap-1.5 border-t border-black/15 px-3 pb-3 pt-2">
                <span className="mr-1 text-xs font-medium">{tr('Pause:')}</span>
                {/* Zeiten für diese Übung; gespeichert wird die Grundeinstellung (bei Compound eine Minute weniger) */}
                {[...REST_OPTIONS.map((o) => o + bonus), 0].map((o) => (
                  <button
                    key={o}
                    type="button"
                    className={`h-8 flex-1 rounded-lg text-sm font-semibold tabular-nums ${o === restSec ? 'bg-black text-white' : 'bg-black/20'}`}
                    onClick={async () => {
                      await setMeta('restSec', o && o - bonus);
                      setExtra({ for: 0, sec: 0 });
                      setPicking(false);
                    }}
                  >
                    {restLabel(o)}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

/** true, solange ein Eingabefeld den Fokus hat (Bildschirmtastatur offen) */
export function useTyping() {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const check = () => {
      const el = document.activeElement;
      setTyping(!!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && !(el as HTMLInputElement).readOnly);
    };
    // focusout feuert vor dem Fokuswechsel – erst danach nachsehen
    const later = () => setTimeout(check, 0);
    document.addEventListener('focusin', check);
    document.addEventListener('focusout', later);
    return () => {
      document.removeEventListener('focusin', check);
      document.removeEventListener('focusout', later);
    };
  }, []);
  return typing;
}
