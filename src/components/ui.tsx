import { tr } from '../i18n';
import { useAvatar } from '../local/avatar';
import { type ButtonHTMLAttributes, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { velocityTracker } from './motion';
import { lockScroll } from '../local/viewportFix';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronLeft, Info, Plus, UserRound, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';
const variants: Record<Variant, string> = {
  // orange: nur die wichtigste Aktion des Bildschirms
  primary: 'bg-goal text-black active:bg-goal-dark disabled:bg-goal/30 disabled:text-black/50',
  secondary: 'bg-slate-800 text-slate-50 active:bg-slate-700 disabled:text-slate-500',
  danger: 'bg-red-500/15 text-red-400 active:bg-red-500/25',
  ghost: 'text-slate-400 active:bg-slate-800',
};

export function Button({ variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 py-2 font-semibold transition-[transform,background-color,color,opacity] duration-150 ease-out active:scale-[0.97] disabled:cursor-not-allowed disabled:active:scale-100 ${variants[variant]} ${className}`}
      {...props}
    />
  );
}

/** Runder Icon-Button (z. B. ⋯, Zurück) */
export function IconButton({ label, children, onClick, className = '' }: { label: string; children: ReactNode; onClick?: () => void; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-800 text-lg text-slate-200 transition-transform duration-150 active:scale-90 active:bg-slate-700 ${className}`}
    >
      {children}
    </button>
  );
}

export function Card({ children, className = '', id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <div id={id} className={`rounded-card bg-slate-900 p-4 ${className}`}>
      {children}
    </div>
  );
}

/** Großer Seitentitel im iOS-Stil; mit `back` kompakte Kopfzeile mit Zurück-Knopf. */
/** Profil oben rechts auf den Hauptseiten (wie in anderen Apps) */
export function ProfileButton() {
  const { pathname } = useLocation();
  const avatar = useAvatar();
  return (
    <Link
      to="/profile"
      state={{ from: pathname }}
      aria-label={tr('Profil')}
      className="inline-flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-800 text-slate-200 transition-transform duration-150 active:scale-90 active:bg-slate-700"
    >
      {avatar ? <img src={avatar} alt="" className="h-full w-full object-cover" /> : <UserRound size={20} strokeWidth={2} />}
    </Link>
  );
}

export function PageHeader({ title, subtitle, right, back, profile }: { title: string; subtitle?: ReactNode; right?: ReactNode; back?: () => void; profile?: boolean }) {
  if (profile && !back)
    right = (
      <>
        {right}
        <ProfileButton />
      </>
    );
  return (
    <header className="mb-5 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
      {/* mit Zurück: Aktionen in der Zeile darüber; ohne: neben dem Titel – keine leere Zeile oben */}
      {back && (
        <div className="flex min-h-10 items-center justify-between gap-2">
          <IconButton label={tr('Zurück')} onClick={back}>
            <ChevronLeft size={22} strokeWidth={2} />
          </IconButton>
          <div className="flex items-center gap-2">{right}</div>
        </div>
      )}
      <div className={`flex items-center justify-between gap-2 ${back ? 'mt-2' : 'pt-3'}`}>
        <h1 className="min-w-0 text-[2rem] font-bold leading-tight tracking-tight">{title}</h1>
        {!back && right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
      </div>
      {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
    </header>
  );
}

/** Abschnitt-Überschrift mit optionaler Aktion – überall gleich: kleines Label links, „+ X“-Pill rechts */
export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <h2 className="label mb-0">{title}</h2>
      {action && onAction && (
        <button type="button" onClick={onAction} className="flex items-center gap-1 rounded-full bg-slate-800 px-3 py-1.5 text-sm font-semibold text-white">
          <Plus size={15} strokeWidth={2.4} /> {action}
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-card border border-dashed border-slate-700 p-6 text-center text-slate-400">
      <p className="font-semibold text-slate-200">{title}</p>
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}

/**
 * Bottom-Sheet: gleitet hoch und beim Schließen wieder runter; am Kopf nach unten ziehen schließt es (wie in iOS).
 * Portal an body: kein Vorfahr (transform/filter/overflow) kann das Sheet verschieben oder abschneiden.
 */
const modalStack: object[] = [];

export function Modal({ open, onClose, title, children, tall }: { open: boolean; onClose: () => void; title: string; children: ReactNode; tall?: boolean }) {
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  // beim Ausblenden den letzten Inhalt weiter zeigen
  const lastContent = useRef<{ title: string; children: ReactNode }>({ title, children });
  if (open) lastContent.current = { title, children };
  const sheet = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; id: number; dy: number; v: ReturnType<typeof velocityTracker> } | null>(null);
  const dragged = useRef(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      setClosing(false);
      dragged.current = false;
      // schnell wieder geöffnet, nachdem es weggezogen wurde: Position zurücksetzen
      for (const el of [sheet.current, backdrop.current]) if (el) el.removeAttribute('style');
      return;
    }
    if (!mounted) return;
    setClosing(true);
    const t = setTimeout(() => {
      setMounted(false);
      setClosing(false);
    }, 260);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Escape schließt nur das oberste Fenster (zuletzt geöffnet = oben auf dem Stapel)
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  // vor dem ersten Bild anmelden: sonst ginge ein sofortiges Escape verloren
  useLayoutEffect(() => {
    if (!open) return;
    const token = {};
    modalStack.push(token);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && modalStack[modalStack.length - 1] === token && closeRef.current();
    window.addEventListener('keydown', onKey);
    const unlock = lockScroll();
    return () => {
      unlock();
      window.removeEventListener('keydown', onKey);
      modalStack.splice(modalStack.indexOf(token), 1);
    };
  }, [open]);

  if (!mounted) return null;
  const shown = lastContent.current;

  const moveTo = (y: number, ms = 0) => {
    const el = sheet.current;
    if (!el) return;
    el.style.transition = ms ? `transform ${ms}ms cubic-bezier(0.32, 0.72, 0, 1)` : 'none';
    el.style.transform = y ? `translate3d(0,${y}px,0)` : '';
    if (backdrop.current) {
      backdrop.current.style.transition = ms ? `opacity ${ms}ms ease-out` : 'none';
      backdrop.current.style.opacity = String(Math.max(0, 1 - y / Math.max(1, el.offsetHeight)));
    }
  };

  return createPortal(
    // beim Ausblenden nicht mehr bedienbar und für Screenreader/Tests unsichtbar
    // genau über dem sichtbaren Bereich (iOS: Tastatur, verschobener Layout-Bereich)
    <div
      className={`fixed inset-x-0 z-50 flex items-end justify-center sm:items-center ${closing ? 'pointer-events-none' : ''}`}
      style={{ top: 'var(--vv-top, 0px)', height: 'var(--vv-h, 100dvh)' }}
      aria-hidden={closing || undefined}
    >
      <div
        ref={backdrop}
        className={`absolute inset-0 bg-black/70 ${closing ? (dragged.current ? '' : 'animate-backdrop-out') : 'animate-backdrop-in'}`}
        onClick={onClose}
        aria-hidden
      />
      <div
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-label={shown.title}
        className={`relative max-h-[calc(var(--vv-h,100dvh)*0.9)] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-[1.75rem] ${tall ? 'min-h-[calc(var(--vv-h,100dvh)*0.85)]' : ''} bg-slate-900 px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-[1.75rem] ${
          closing ? (dragged.current ? '' : 'animate-sheet-down') : 'animate-sheet-up'
        }`}
      >
        {/* Griff + Kopf: nach unten ziehen schließt */}
        <div
          className="sticky top-0 z-10 -mx-5 mb-2 cursor-grab touch-none bg-slate-900 px-5 pb-2 pt-2"
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('button')) return;
            drag.current = { y: e.clientY, id: e.pointerId, dy: 0, v: velocityTracker() };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d || d.id !== e.pointerId) return;
            const raw = e.clientY - d.y;
            d.v.add(raw);
            // nach oben nur ein kleines Gummiband
            d.dy = raw >= 0 ? raw : -12 * (1 - Math.exp(raw / 60));
            moveTo(d.dy);
          }}
          onPointerUp={() => {
            const d = drag.current;
            drag.current = null;
            if (!d) return;
            const v = d.v.get();
            if (d.dy > 110 || (v > 700 && d.dy > 20)) {
              dragged.current = true;
              moveTo(sheet.current?.offsetHeight ?? 600, 240);
              onClose();
            } else moveTo(0, 320);
          }}
          onPointerCancel={() => {
            drag.current = null;
            moveTo(0, 320);
          }}
        >
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-700" aria-hidden />
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-bold">{shown.title}</h2>
            <IconButton label={tr('Schließen')} onClick={onClose} className="h-8 w-8 text-sm">
              <X size={16} strokeWidth={2.2} />
            </IconButton>
          </div>
        </div>
        {shown.children}
      </div>
    </div>,
    document.body,
  );
}

/** Zahleneingabe mit −/+ Buttons. */
export function Stepper({
  value,
  onChange,
  step,
  steps,
  min = 0,
  label,
  suffix,
}: {
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  step: number;
  steps?: number[];
  min?: number;
  label: string;
  suffix?: string;
}) {
  const bump = (d: number) => {
    const cur = value ?? 0;
    if (steps?.length) {
      const sorted = [...steps].sort((a, b) => a - b);
      const next = d > 0 ? sorted.find((x) => x > cur + 1e-9) : [...sorted].reverse().find((x) => x < cur - 1e-9);
      if (next !== undefined) return onChange(next);
    }
    onChange(Math.max(min, Math.round((cur + d) * 1000) / 1000));
  };
  return (
    <div className="flex-1">
      <span className="label text-center">{label}</span>
      <div className="flex items-stretch overflow-hidden rounded-2xl bg-slate-800">
        <button type="button" className="w-12 text-2xl text-slate-300 active:bg-slate-700" onClick={() => bump(-step)} aria-label={`${label} verringern`}>
          −
        </button>
        <div className="relative flex-1">
          <input
            inputMode="decimal"
            aria-label={label}
            className="h-12 w-full bg-transparent text-center text-xl font-bold tabular-nums outline-none"
            value={value ?? ''}
            onChange={(e) => {
              const v = e.target.value.replace(',', '.');
              if (v === '') return onChange(undefined);
              const n = Number(v);
              if (!Number.isNaN(n)) onChange(n);
            }}
          />
          {suffix && <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-slate-500">{suffix}</span>}
        </div>
        <button type="button" className="w-12 text-2xl text-slate-300 active:bg-slate-700" onClick={() => bump(step)} aria-label={tr('{0} erhöhen', [label])}>
          +
        </button>
      </div>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div className="relative flex rounded-full bg-slate-900 p-1">
      {/* eine Pille, die zur gewählten Option gleitet */}
      {options.some((o) => o.value === value) && (
        <span
          aria-hidden
          className="absolute bottom-1 left-1 top-1 rounded-full bg-slate-700 transition-transform duration-[380ms] ease-ios"
          style={{ width: `calc((100% - 0.5rem) / ${options.length})`, transform: `translateX(${options.findIndex((o) => o.value === value) * 100}%)` }}
        />
      )}
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`relative min-w-0 flex-1 truncate rounded-full px-1.5 py-2 text-[13px] font-semibold transition-colors duration-200 sm:px-3 sm:text-sm ${value === o.value ? 'text-white' : 'text-slate-500'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Kennzahlen-Leiste (z. B. Besuche · Letzter Besuch · Geräte) */
export function StatRow({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid divide-x divide-slate-800 rounded-card bg-slate-900" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((i) => (
        <div key={i.label} className="px-4 py-3">
          <dd className="text-2xl font-bold tabular-nums leading-tight">{i.value}</dd>
          <dt className="text-xs text-slate-500">{i.label}</dt>
        </div>
      ))}
    </dl>
  );
}

/** Gelbes „Neuer Bestwert“-Abzeichen */
export function BestBadge({ label = tr('Neuer PR') }: { label?: string }) {
  return <span className="chip bg-best px-1.5 py-0 text-[11px] uppercase tracking-wide text-black">✦ {label}</span>;
}

/**
 * Auswahl als Kasten (wie „Wo trainierst du heute?“): Symbol, aktueller Wert, optional ein Hinweis-Chip, Pfeil.
 * Darunter eine unsichtbare native Auswahl – auf dem iPhone öffnet sich das gewohnte Rad. Überall gleich aussehen lassen.
 */
export function PickerBox({
  icon,
  value,
  badge,
  label,
  selected,
  onChange,
  children,
  heading,
}: {
  icon: ReactNode;
  value: string;
  badge?: ReactNode;
  /** Name der Auswahl für Screenreader */
  label: string;
  selected: string;
  onChange: (v: string) => void;
  children: ReactNode;
  /** Wert als Überschrift auszeichnen (die Hauptsache der Seite) */
  heading?: boolean;
}) {
  const Text = heading ? 'h2' : 'span';
  return (
    <label className="relative flex h-12 w-full cursor-pointer items-center gap-2 rounded-2xl bg-slate-800 px-4 text-base font-semibold transition-colors active:bg-slate-700">
      <span className="flex shrink-0 text-slate-400">{icon}</span>
      <Text className="min-w-0 flex-1 truncate text-base font-semibold">{value}</Text>
      {badge}
      <ChevronDown size={18} className="shrink-0 text-slate-400" />
      <select aria-label={label} className="absolute inset-0 cursor-pointer opacity-0" value={selected} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
    </label>
  );
}

/** Kleiner ⓘ-Knopf neben einer Überschrift: Erklärungen im Sheet statt Fußnoten auf der Kachel */
export function InfoButton({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={tr('Info: {0}', [title])}
        onClick={() => setOpen(true)}
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-500 transition-transform active:scale-90 active:bg-slate-800"
      >
        <Info size={17} />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={title}>
        <div className="space-y-4 pb-2 text-[15px] leading-relaxed text-slate-300">{children}</div>
      </Modal>
    </>
  );
}

/** Abschnitt im Info-Sheet */
export function InfoSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1 font-semibold text-white">{title}</h3>
      <div className="space-y-2">{children}</div>
    </section>
  );
}
