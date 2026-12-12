/**
 * Bewegung wie in nativen Apps: Feder-Physik für Gesten (die Geschwindigkeit beim Loslassen läuft weiter)
 * und FLIP für Listen (Karten gleiten an ihren neuen Platz statt zu springen).
 */
import { type RefObject, useEffect, useLayoutEffect, useRef } from 'react';

export const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** iOS-ähnliche Kurve für kurze Übergänge */
export const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * Gedämpfte Feder von `from` nach `to`, Startgeschwindigkeit `velocity` (px/s).
 * Ruft `onFrame(x)` pro Bild auf; Rückgabe: Abbrechen.
 */
export function spring(
  from: number,
  to: number,
  velocity: number,
  onFrame: (x: number) => void,
  { stiffness = 420, damping = 38, onDone, stopAt }: { stiffness?: number; damping?: number; onDone?: () => void; stopAt?: (x: number) => boolean } = {},
): () => void {
  if (reducedMotion()) {
    onFrame(to);
    onDone?.();
    return () => {};
  }
  let x = from;
  let v = velocity;
  let last = performance.now();
  let raf = 0;
  const step = (now: number) => {
    // feste kleine Schritte: stabil auch bei ruckelnden Bildern
    let dt = Math.min(0.064, (now - last) / 1000);
    last = now;
    while (dt > 0) {
      const h = Math.min(dt, 1 / 240);
      const a = -stiffness * (x - to) - damping * v;
      v += a * h;
      x += v * h;
      dt -= h;
    }
    const settled = Math.abs(x - to) < 0.4 && Math.abs(v) < 8;
    if (settled || stopAt?.(x)) {
      onFrame(settled ? to : x);
      onDone?.();
      return;
    }
    onFrame(x);
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}

/** Geschwindigkeit aus den letzten ~100 ms Bewegung (statt aus einem einzelnen, zittrigen Wert) */
export function velocityTracker() {
  const pts: { t: number; x: number }[] = [];
  return {
    add(x: number) {
      const t = performance.now();
      pts.push({ t, x });
      while (pts.length > 2 && t - pts[0].t > 100) pts.shift();
    },
    /** px/s */
    get() {
      if (pts.length < 2) return 0;
      const a = pts[0];
      const b = pts[pts.length - 1];
      return b.t - a.t < 1 ? 0 : ((b.x - a.x) / (b.t - a.t)) * 1000;
    },
    reset() {
      pts.length = 0;
    },
  };
}

/** aktuelle senkrechte Verschiebung durch eine laufende Animation */
const translateY = (el: HTMLElement) => {
  const t = getComputedStyle(el).transform;
  if (!t || t === 'none') return 0;
  const m = t.match(/matrix(3d)?\(([^)]+)\)/);
  if (!m) return 0;
  const v = m[2].split(',').map(Number);
  return m[1] ? v[13] : v[5];
};

/**
 * FLIP für alle Elemente mit `data-flip="schlüssel"` unter `root`: Ändert sich ihre Lage (Karte entfernt,
 * auf- oder zugeklappt, neu hinzugefügt), gleiten sie von der alten an die neue Stelle.
 * Positionen relativ zu `root` – Scrollen löst nichts aus.
 */
export function useFlip(root: RefObject<HTMLElement | null>) {
  const last = useRef(new Map<string, number>());
  const anims = useRef(new Map<string, Animation>());
  const ready = useRef(false);
  const measure = (animate: boolean) => {
    const r = root.current;
    if (!r) return;
    const rootTop = r.getBoundingClientRect().top;
    const next = new Map<string, number>();
    const motion = animate && ready.current && !reducedMotion();
    for (const el of r.querySelectorAll<HTMLElement>('[data-flip]')) {
      const key = el.dataset.flip!;
      const offset = anims.current.get(key)?.playState === 'running' ? translateY(el) : 0;
      const top = el.getBoundingClientRect().top - rootTop - offset;
      next.set(key, top);
      if (!motion) continue;
      const before = last.current.get(key);
      if (before === undefined) {
        // neu dazugekommen: weich einblenden
        anims.current.get(key)?.cancel();
        anims.current.set(
          key,
          el.animate(
            [
              { opacity: 0, transform: 'translateY(8px) scale(0.98)' },
              { opacity: 1, transform: 'none' },
            ],
            { duration: 320, easing: EASE_OUT },
          ),
        );
        continue;
      }
      const delta = before + offset - top;
      if (Math.abs(delta) < 1) continue;
      anims.current.get(key)?.cancel();
      anims.current.set(key, el.animate([{ transform: `translateY(${delta}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' }));
    }
    last.current = next;
    ready.current = true;
  };
  // nach jedem Render der Liste: Lageänderungen animieren
  useLayoutEffect(() => measure(true));
  // Änderungen in Kindern ohne Render der Liste (z. B. Satz gespeichert): nur neu vermessen, damit nichts von veralteten Werten springt
  useEffect(() => {
    const r = root.current;
    if (!r || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure(false));
    ro.observe(r);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
