/** Nach links wischen → entfernen (wie in Mail). Senkrechtes Scrollen bleibt frei (touch-action: pan-y), Antippen funktioniert normal;
 *  erst ab ~10 px waagerechter Bewegung wird gewischt. Die Zeile folgt dem Finger direkt (ohne React-Render pro Bewegung),
 *  springt weich zurück oder fliegt raus und klappt dann zusammen. Verschachtelt (Satz in Übungskarte): die innerste Fläche gewinnt.
 *  `peek`: einmal kurz anwischen und zurück – zeigt, dass es die Geste gibt. Ohne onDelete: normale Fläche. */
import { type ReactNode, useEffect, useRef } from 'react';
import { Trash2 } from 'lucide-react';
import { tr } from '../i18n';

const START = 10;
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

export function SwipeToDelete({
  onDelete,
  children,
  label,
  rounded = 'rounded-2xl',
  peek,
  surface = 'bg-slate-900',
  labelTop,
}: {
  onDelete?: () => void | Promise<void>;
  children: ReactNode;
  label?: string;
  rounded?: string;
  peek?: () => void;
  /** deckender Hintergrund der Fläche, damit das Rot nicht durchscheint */
  surface?: string;
  /** Beschriftung oben statt mittig (hohe Karten) */
  labelTop?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const fg = useRef<HTMLDivElement>(null);
  const bg = useRef<HTMLDivElement>(null);
  const icon = useRef<HTMLDivElement>(null);
  const g = useRef<{ x: number; y: number; id: number; on: boolean; off: boolean; t: number; lastX: number } | null>(null);
  const swiped = useRef(false);
  const busy = useRef(false);
  const dx = useRef(0);

  const width = () => box.current?.offsetWidth ?? 320;
  const limit = () => Math.min(120, width() * 0.35);
  /** Position setzen; anim = mit weichem Auslaufen */
  const set = (x: number, anim = false, ms = 320) => {
    dx.current = x;
    const el = fg.current;
    if (!el) return;
    el.style.transition = anim ? `transform ${ms}ms ${EASE}` : 'none';
    el.style.transform = x ? `translate3d(${x}px,0,0)` : '';
    el.style.willChange = x ? 'transform' : '';
    // Abschneiden (Ecken) nur während der Bewegung – in Ruhe keine eigene Zeichenebene pro Karte
    if (box.current) box.current.style.overflow = x ? 'hidden' : '';
    if (bg.current) bg.current.style.opacity = x ? '1' : '0';
    const over = -x > limit();
    if (icon.current) {
      icon.current.style.transform = `scale(${over ? 1.12 : Math.min(1, 0.6 + (-x / limit()) * 0.4)})`;
      icon.current.style.opacity = String(Math.min(1, -x / 50));
    }
    if (bg.current) bg.current.dataset.over = over ? '1' : '';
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
      if (shown && !g.current && !busy.current) set(0, true, 200);
    };
    document.addEventListener('pointerdown', onTouch, true);
    const t1 = setTimeout(() => {
      // gleich als gesehen merken – läuft nur ein einziges Mal
      peekRef.current?.();
      if (!idle()) return;
      shown = true;
      set(-((icon.current?.offsetWidth ?? 80) + 44), true, 550);
    }, 900);
    const t2 = setTimeout(() => shown && idle() && set(0, true, 500), 2100);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      document.removeEventListener('pointerdown', onTouch, true);
      if (shown && idle()) set(0, true, 300);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantPeek.current]);

  if (!onDelete) return <>{children}</>;

  const remove = async () => {
    busy.current = true;
    const b = box.current!;
    set(-width() - 20, true, 220);
    await new Promise((r) => setTimeout(r, 200));
    // zusammenklappen, damit der Rest weich nachrückt
    b.style.height = `${b.offsetHeight}px`;
    b.getBoundingClientRect();
    b.style.transition = `height 220ms ${EASE}, opacity 220ms`;
    b.style.height = '0px';
    b.style.opacity = '0';
    await new Promise((r) => setTimeout(r, 220));
    await onDelete();
    // bleibt die Fläche bestehen (nächster Satz rückt an dieselbe Stelle), wieder normal zeigen
    requestAnimationFrame(() => {
      b.style.transition = '';
      b.style.height = '';
      b.style.opacity = '';
      set(0);
      busy.current = false;
    });
  };

  const end = () => {
    const s = g.current;
    g.current = null;
    if (!s?.on) return;
    // schneller Wisch zählt auch, wenn er kurz ist
    const v = (dx.current - s.lastX) / Math.max(1, performance.now() - s.t);
    if (-dx.current > limit() || (v < -0.6 && -dx.current > 40)) void remove();
    else set(0, true);
  };

  return (
    <div ref={box} className={`relative ${rounded}`} data-swipe>
      <div
        ref={bg}
        className={`absolute inset-0 flex ${labelTop ? 'items-start pt-[37px]' : 'items-center'} justify-end bg-red-500 pr-5 text-sm font-semibold text-white opacity-0 ${rounded}`}
        aria-hidden
      >
        <div ref={icon} className="flex items-center gap-1.5 transition-transform duration-150">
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
          // innere Wischfläche (Satz) hat Vorrang; in Eingabefeldern nicht wischen
          if (busy.current || t.closest('input,textarea,select') || t.closest('[data-swipe]') !== box.current) return;
          swiped.current = false;
          g.current = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false, off: false, t: performance.now(), lastX: 0 };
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
              e.currentTarget.setPointerCapture(e.pointerId);
            }
            if (!s.on) return;
          }
          s.lastX = dx.current;
          s.t = performance.now();
          const raw = Math.min(0, mx + START);
          // nach rechts kein Weg; links leichter Widerstand hinter der Schwelle
          const l = limit();
          set(raw < -l ? -l + (raw + l) * 0.85 : raw);
        }}
        onPointerUp={end}
        onPointerCancel={() => {
          g.current = null;
          set(0, true);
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
