/** Nach links wischen → entfernen (wie in Mail). Senkrechtes Scrollen bleibt frei (touch-action: pan-y), Antippen funktioniert normal;
 *  erst ab ~10 px waagerechter Bewegung wird gewischt. Die Karte folgt dem Finger direkt (ohne React-Render pro Bewegung, ein Update
 *  pro Bild), beim Loslassen übernimmt eine Feder mit der Wisch-Geschwindigkeit: zurückfedern oder rausfliegen. Das Nachrücken der
 *  übrigen Karten übernimmt die Liste (FLIP, siehe motion.ts). Verschachtelt: die innerste Fläche gewinnt.
 *  `peek`: einmal kurz anwischen und zurück – zeigt, dass es die Geste gibt. Ohne onDelete: normale Fläche. */
import { type ReactNode, useEffect, useRef } from 'react';
import { Trash2 } from 'lucide-react';
import { tr } from '../i18n';
import { EASE_OUT, reducedMotion, spring, velocityTracker } from './motion';

const START = 10;

export function SwipeToDelete({
  onDelete,
  children,
  label,
  rounded = 'rounded-2xl',
  peek,
  surface = 'bg-slate-900',
}: {
  onDelete?: () => void | Promise<void>;
  children: ReactNode;
  label?: string;
  rounded?: string;
  peek?: () => void;
  /** deckender Hintergrund der Fläche, damit das Rot nicht durchscheint */
  surface?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const fg = useRef<HTMLDivElement>(null);
  const bg = useRef<HTMLDivElement>(null);
  const icon = useRef<HTMLDivElement>(null);
  const g = useRef<{ x: number; y: number; id: number; on: boolean; off: boolean } | null>(null);
  const swiped = useRef(false);
  const busy = useRef(false);
  const dx = useRef(0);
  const wasOver = useRef(false);
  const vel = useRef(velocityTracker());
  const stopAnim = useRef<() => void>(() => {});
  const frame = useRef(0);
  const pending = useRef<number | null>(null);

  const width = () => box.current?.offsetWidth ?? 320;
  const limit = () => Math.min(120, width() * 0.35);
  /** Position setzen (ohne Übergang – Bewegung kommt vom Finger oder von der Feder) */
  const set = (x: number) => {
    dx.current = x;
    const el = fg.current;
    if (!el) return;
    el.style.transition = 'none';
    el.style.transform = x ? `translate3d(${x}px,0,0)` : '';
    el.style.willChange = x ? 'transform' : '';
    // Abschneiden (Ecken) nur während der Bewegung – in Ruhe keine eigene Zeichenebene pro Karte
    if (box.current) box.current.style.overflow = x ? 'hidden' : '';
    const l = limit();
    const over = -x > l;
    if (bg.current) {
      bg.current.style.opacity = x < 0 ? String(Math.min(1, -x / 24)) : '0';
      bg.current.style.backgroundColor = over ? 'rgb(239 68 68)' : 'rgb(220 38 38 / 0.85)';
    }
    if (icon.current) {
      icon.current.style.transform = `translate3d(${over ? 0 : Math.max(0, (l + x) * 0.25)}px,0,0) scale(${over ? 1.1 : Math.min(1, 0.7 + (-x / l) * 0.3)})`;
      icon.current.style.opacity = String(Math.min(1, -x / 60));
    }
    // kurzes Haptik-Signal beim Überschreiten der Schwelle (wo unterstützt)
    if (over !== wasOver.current && g.current?.on) navigator.vibrate?.(8);
    wasOver.current = over;
  };
  /** Feder zu `to`, Startgeschwindigkeit v (px/s) */
  const animateTo = (to: number, v: number, opts: Parameters<typeof spring>[4] = {}) => {
    stopAnim.current();
    stopAnim.current = spring(dx.current, to, v, set, opts);
  };

  // Vorführung startet einmal, sobald sie gewünscht ist – und läuft zu Ende, auch wenn „gesehen“ gleich gespeichert wird
  const peekRef = useRef(peek);
  peekRef.current = peek;
  const wantPeek = useRef(false);
  if (peek && onDelete) wantPeek.current = true;
  useEffect(() => {
    if (!wantPeek.current) return;
    // sobald irgendwo getippt wird: Vorführung auslassen bzw. sofort zurück
    let touched = false;
    const idle = () => !touched && !g.current && !busy.current;
    let shown = false;
    const onTouch = () => {
      touched = true;
      if (shown && !g.current && !busy.current) animateTo(0, 0);
    };
    document.addEventListener('pointerdown', onTouch, true);
    const t1 = setTimeout(() => {
      // gleich als gesehen merken – läuft nur ein einziges Mal
      peekRef.current?.();
      if (!idle() || reducedMotion()) return;
      shown = true;
      animateTo(-((icon.current?.offsetWidth ?? 80) + 44), 0, { stiffness: 170, damping: 24 });
    }, 900);
    const t2 = setTimeout(() => shown && idle() && animateTo(0, 0, { stiffness: 220, damping: 26 }), 2100);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      document.removeEventListener('pointerdown', onTouch, true);
      if (shown && idle()) animateTo(0, 0);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantPeek.current]);

  useEffect(
    () => () => {
      stopAnim.current();
      cancelAnimationFrame(frame.current);
    },
    [],
  );

  if (!onDelete) return <>{children}</>;

  const remove = async (v: number) => {
    busy.current = true;
    const b = box.current!;
    // mit Schwung raus – mindestens zügig, auch wenn langsam losgelassen
    await new Promise<void>((done) => animateTo(-width() - 40, Math.min(v, -1600), { stiffness: 260, damping: 30, stopAt: (x) => x <= -width(), onDone: done }));
    // Fläche ausblenden; das Nachrücken der anderen Karten macht die Liste
    b.style.transition = `opacity 120ms ${EASE_OUT}`;
    b.style.opacity = '0';
    await new Promise((r) => setTimeout(r, 120));
    await onDelete();
    // bleibt die Fläche bestehen (z. B. zugeklappt nach „beenden“): weich wieder einblenden
    requestAnimationFrame(() => {
      set(0);
      b.style.transition = `opacity 240ms ${EASE_OUT}`;
      b.style.opacity = '';
      busy.current = false;
    });
  };

  const end = () => {
    const s = g.current;
    g.current = null;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    if (pending.current !== null) set(pending.current);
    pending.current = null;
    if (!s) return;
    // nur angetippt, während die Karte noch auslenkt (Vorführung, Zurückfedern): nicht dort stehen lassen
    if (!s.on) {
      if (dx.current) animateTo(0, 0);
      return;
    }
    const v = vel.current.get();
    // schneller Wisch zählt auch, wenn er kurz ist; schnell zurück gewischt bricht ab
    if ((-dx.current > limit() && v < 400) || (v < -700 && -dx.current > 30)) void remove(v);
    else animateTo(0, v);
  };

  return (
    <div ref={box} className={`relative ${rounded}`} data-swipe>
      <div ref={bg} className={`absolute inset-0 flex items-center justify-end pr-5 text-sm font-semibold text-white opacity-0 ${rounded}`} aria-hidden>
        <div ref={icon} className="flex items-center gap-1.5">
          <Trash2 size={17} />
          {label ?? tr('Löschen')}
        </div>
      </div>
      <div
        ref={fg}
        className={`relative ${surface} ${rounded}`}
        // kein dauerhaftes will-change/transform: das würde „fixed“ in der Karte verbiegen
        style={{ touchAction: 'pan-y' }}
        onPointerDown={(e) => {
          const t = e.target as HTMLElement;
          // innere Wischfläche hat Vorrang; in Eingabefeldern nicht wischen
          if (busy.current || t.closest('input,textarea,select') || t.closest('[data-swipe]') !== box.current) return;
          swiped.current = false;
          // Karte federt noch zurück: dort weiterfassen, wo sie gerade ist
          stopAnim.current();
          g.current = { x: e.clientX - dx.current, y: e.clientY, id: e.pointerId, on: false, off: false };
          vel.current.reset();
        }}
        onPointerMove={(e) => {
          const s = g.current;
          if (!s || s.id !== e.pointerId || s.off) return;
          const mx = e.clientX - s.x;
          const my = e.clientY - s.y;
          if (!s.on) {
            if (Math.abs(my) > START && Math.abs(my) > Math.abs(mx)) s.off = true;
            else if (mx < -START && Math.abs(mx) > Math.abs(my) * 1.2) {
              s.on = true;
              swiped.current = true;
              s.x += -START; // ohne Sprung um die Startschwelle
              e.currentTarget.setPointerCapture(e.pointerId);
            }
            if (!s.on) return;
          }
          const raw = e.clientX - s.x;
          vel.current.add(raw);
          const l = limit();
          // links: hinter der Schwelle leichter Widerstand; rechts: Gummiband statt harter Wand
          const x = raw < -l ? -l + (raw + l) * 0.8 : raw > 0 ? 24 * (1 - Math.exp(-raw / 80)) : raw;
          // höchstens ein Update pro Bild
          pending.current = x;
          if (!frame.current)
            frame.current = requestAnimationFrame(() => {
              frame.current = 0;
              if (pending.current !== null) set(pending.current);
              pending.current = null;
            });
        }}
        onPointerUp={end}
        onPointerCancel={() => {
          g.current = null;
          animateTo(0, 0);
        }}
        // nach einem Wisch kein Klick auf Knöpfe auslösen
        onClickCapture={(e) => {
          if (swiped.current) {
            e.stopPropagation();
            e.preventDefault();
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}
