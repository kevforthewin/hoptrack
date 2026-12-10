/** Zeile nach links wischen → löschen (wie in Mail/Hevy). Senkrechtes Scrollen bleibt frei (touch-action: pan-y),
 *  Antippen funktioniert normal; erst ab ~10 px waagerechter Bewegung wird gewischt. Ohne onDelete: normale Zeile. */
import { type ReactNode, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { tr } from '../i18n';

const START = 10;

export function SwipeToDelete({ onDelete, children, label }: { onDelete?: () => void; children: ReactNode; label?: string }) {
  const [dx, setDx] = useState(0);
  const [gone, setGone] = useState(false);
  const [snap, setSnap] = useState(false);
  const g = useRef<{ x: number; y: number; id: number; on: boolean; off: boolean } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const swiped = useRef(false);
  const cur = useRef(0);
  const move = (v: number) => {
    cur.current = v;
    setDx(v);
  };
  if (!onDelete) return <>{children}</>;
  const width = () => box.current?.offsetWidth ?? 320;
  const end = () => {
    const s = g.current;
    g.current = null;
    if (!s?.on) return;
    if (-cur.current > Math.min(140, width() * 0.4)) {
      setGone(true);
      move(-width());
      // danach zurücksetzen: rückt der nächste Satz an dieselbe Stelle, bleibt diese Zeile bestehen und muss wieder normal aussehen
      setTimeout(async () => {
        await onDelete();
        setSnap(true);
        move(0);
        setGone(false);
        requestAnimationFrame(() => setSnap(false));
      }, 180);
    } else move(0);
  };
  return (
    <div ref={box} className="relative overflow-hidden rounded-2xl" data-swipe>
      {dx < 0 && (
        <div
          className={`absolute inset-0 flex items-center justify-end gap-1.5 rounded-2xl pr-4 text-sm font-semibold text-white ${-dx > Math.min(140, width() * 0.4) ? 'bg-red-500' : 'bg-red-500/70'}`}
          aria-hidden
        >
          <Trash2 size={16} />
          {label ?? tr('Löschen')}
        </div>
      )}
      <div
        className={`relative bg-slate-900 ${g.current?.on || snap ? '' : 'transition-transform duration-150'}`}
        style={{ transform: dx ? `translateX(${dx}px)` : undefined, touchAction: 'pan-y' }}
        onPointerDown={(e) => {
          if (gone || (e.target as HTMLElement).closest('input,textarea,select')) return;
          swiped.current = false;
          g.current = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false, off: false };
        }}
        onPointerMove={(e) => {
          const s = g.current;
          if (!s || s.id !== e.pointerId || s.off) return;
          const mx = e.clientX - s.x;
          const my = e.clientY - s.y;
          if (!s.on) {
            if (Math.abs(my) > START && Math.abs(my) > Math.abs(mx)) s.off = true;
            else if (mx < -START && Math.abs(mx) > Math.abs(my)) {
              s.on = true;
              swiped.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
            }
            if (!s.on) return;
          }
          move(Math.min(0, mx + START));
        }}
        onPointerUp={end}
        onPointerCancel={() => {
          g.current = null;
          move(0);
        }}
        // nach einem Wisch kein Klick auf Knöpfe in der Zeile auslösen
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
