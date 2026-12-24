import { tr } from '../../i18n';
/** Pause nach jedem Satz: kleiner Countdown im Kopf des Trainings; antippen → ±15 s, Überspringen, Länge. Startet aus dem Zeitpunkt des letzten Satzes – übersteht Neuladen.
 *  Länge als Einstellung „restSec“ (0 = aus) für Isolationsübungen; Grundübungen (Compound) bekommen eine Minute mehr.
 *  Änderbar im Profil oder nach Tippen auf den Timer. */
import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getMeta, setMeta } from '../../local/db';
import { Button, Modal } from '../../components/ui';
import { useToggle } from '../../local/settings';
import { beep, unlockAudio } from '../../local/sound';
import { cancelRestEnd, scheduleRestEnd } from '../../local/restNotify';

export const DEFAULT_REST_SEC = 90;
const REST_OPTIONS = [60, 90, 120, 180];
/** Auswahl der Pause; eine krumme Zeit aus dem Plan (z. B. 1:10) steht mit dabei, solange sie gilt */
export const restOptions = (current: number) => [...new Set([...REST_OPTIONS, ...(current ? [current] : [])])].sort((a, b) => a - b);
/** eingestellte Pause in Sekunden (0 = aus) */
export const useRestSec = () => useLiveQuery(async () => (await getMeta<number>('restSec')) ?? DEFAULT_REST_SEC, []);
/** Grundübungen: so viel länger als die eingestellte Pause (Empfehlung 2–3 min statt 1–2 min) */
export const COMPOUND_EXTRA_SEC = 60;
export const restFor = (base: number, compound?: boolean) => (base > 0 && compound ? base + COMPOUND_EXTRA_SEC : base);
export const restLabel = (s: number) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : tr('Aus'));
/** nach Ablauf noch kurz „Weiter“ zeigen */
const DONE_SHOW_MS = 6000;

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function RestTimer({ lastSetAt, enabled, compound }: { lastSetAt?: number; enabled: boolean; compound?: boolean }) {
  const restSec = restFor(useRestSec() ?? DEFAULT_REST_SEC, compound);
  const bonus = restFor(1, compound) - 1;
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [extra, setExtra] = useState({ for: 0, sec: 0 });
  const [skipped, setSkipped] = useState(0);
  const buzzed = useRef(0);
  const sound = useToggle('restSound');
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
    // Anzeige in ganzen Sekunden: genau zum Sekundenwechsel neu rendern (nicht 4× pro Sekunde), der Ring läuft per CSS weich durch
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

  if (!visible || !lastSetAt) return null;
  const done = left === 0;
  const total = Math.max(1, restSec + add);
  const shift = (d: number) => setExtra({ for: lastSetAt, sec: Math.max(-restSec + 15, add + d) });
  const ending = !done && left <= 10;
  const skip = () => {
    setSkipped(lastSetAt);
    setOpen(false);
  };
  const r = 9;
  const c = 2 * Math.PI * r;
  return (
    <>
      <span role="timer" data-ending={ending || undefined} className="shrink-0 animate-fade-in">
        <button
          type="button"
          onClick={() => (done ? skip() : setOpen(true))}
          aria-label={done ? tr('Pause vorbei') : tr('Pause: noch {0}', [mmss(left)])}
          className={`flex h-11 items-center gap-1.5 rounded-full px-2 text-[15px] font-semibold tabular-nums active:bg-slate-800 ${done || ending ? 'text-goal' : 'text-slate-400'}`}
        >
          {!done && (
            <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
              <circle cx="11" cy="11" r={r} fill="none" stroke="currentColor" strokeWidth="2.5" opacity="0.28" />
              <circle
                cx="11"
                cy="11"
                r={r}
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray={`${c} ${c}`}
                strokeDashoffset={(1 - Math.min(1, Math.max(0, left - 1) / total)) * c}
                transform="rotate(-90 11 11)"
                className="transition-[stroke-dashoffset] duration-1000 ease-linear"
              />
            </svg>
          )}
          {done ? tr('Weiter') : mmss(left)}
        </button>
      </span>
      <Modal open={open && !done} onClose={() => setOpen(false)} title={tr('Pause')}>
        <div className="flex items-center justify-between">
          <button type="button" className={ROUND} onClick={() => shift(-15)} aria-label={tr('15 Sekunden weniger')}>
            −15
          </button>
          <span className="text-6xl font-extrabold tabular-nums tracking-tight">{mmss(left)}</span>
          <button type="button" className={ROUND} onClick={() => shift(15)} aria-label={tr('15 Sekunden mehr')}>
            +15
          </button>
        </div>
        <Button className="mt-5 w-full" onClick={skip}>
          {tr('Pause überspringen')}
        </Button>
        <p className="mb-2 mt-6 text-sm text-slate-400">{compound ? tr('Pause bei Compound-Übungen') : tr('Pause nach jedem Set')}</p>
        <div className="flex gap-1.5">
          {/* Zeiten für diese Übung; gespeichert wird die Grundeinstellung (bei Compound eine Minute weniger) */}
          {[...restOptions(restSec && restSec - bonus).map((o) => o + bonus), 0].map((o) => (
            <button
              key={o}
              type="button"
              aria-pressed={o === restSec}
              className={`h-11 flex-1 rounded-2xl text-sm font-semibold tabular-nums ${o === restSec ? 'bg-slate-50 text-black' : 'bg-slate-800 text-slate-200'}`}
              onClick={async () => {
                await setMeta('restSec', o && o - bonus);
                setExtra({ for: 0, sec: 0 });
                if (!o) setOpen(false);
              }}
            >
              {restLabel(o)}
            </button>
          ))}
        </div>
      </Modal>
    </>
  );
}

const ROUND = 'flex h-[60px] w-[60px] items-center justify-center rounded-full bg-slate-800 text-lg font-bold active:bg-slate-700';
