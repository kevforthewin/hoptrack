import { tr, trName } from '../i18n';
/**
 * Muskelkarte: Anatomie-Figur von vorne und hinten, Zielmuskeln orange, mitarbeitende blau.
 * Figur: Z-Anatomy (CC BY-SA 4.0) auf Basis von BodyParts3D (© DBCLS, CC BY 4.0).
 */
import { useEffect, useRef } from 'react';
import { tint, type Roles } from '../domain/muscleMap';

type View = 'front' | 'back';
type Layer = { w: number; h: number; base: ImageData; labels: Uint8ClampedArray };

const url = (f: string) => `${import.meta.env.BASE_URL}anatomy/${f}`;
let cache: Promise<Record<View, Layer>> | null = null;

function img(src: string) {
  return new Promise<HTMLImageElement>((ok, fail) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = fail;
    i.src = src;
  });
}

function pixels(i: HTMLImageElement) {
  const c = document.createElement('canvas');
  c.width = i.naturalWidth;
  c.height = i.naturalHeight;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('no canvas');
  ctx.drawImage(i, 0, 0);
  return ctx.getImageData(0, 0, c.width, c.height);
}

/** Bilder einmal laden und als Pixel halten (für alle Karten der App) */
function load() {
  cache ??= Promise.all(
    (['front', 'back'] as View[]).map(async (v) => {
      const [b, l] = await Promise.all([img(url(`${v}.webp`)), img(url(`${v}-labels.png`))]);
      const base = pixels(b);
      return [v, { w: base.width, h: base.height, base, labels: pixels(l).data }] as const;
    }),
  ).then((e) => Object.fromEntries(e) as Record<View, Layer>);
  cache.catch(() => (cache = null));
  return cache;
}

function Figure({ view, roles, label }: { view: View; roles: Roles; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = `${roles.primary.join()}|${roles.secondary.join()}`;
  useEffect(() => {
    let live = true;
    load()
      .then((layers) => {
        const c = ref.current;
        const L = layers[view];
        const ctx = c?.getContext('2d');
        if (!live || !c || !ctx) return;
        c.width = L.w;
        c.height = L.h;
        const out = new ImageData(new Uint8ClampedArray(L.base.data), L.w, L.h);
        tint(out.data, L.labels, roles);
        ctx.putImageData(out, 0, 0);
        c.dataset.ready = '1';
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
    // roles über key verglichen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, key]);
  return <canvas ref={ref} role="img" aria-label={label} className="aspect-[2/5] w-full" />;
}

export function MuscleMap({ roles, className = '' }: { roles: Roles; className?: string }) {
  const desc = [
    roles.primary.length ? tr('Ziel: {0}', [roles.primary.map((m) => trName(m)).join(', ')]) : '',
    roles.secondary.length ? tr('hilft mit: {0}', [roles.secondary.map((m) => trName(m)).join(', ')]) : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <div className={`grid grid-cols-2 gap-1 ${className}`} data-testid="muscle-map" data-primary={roles.primary.join(',')} data-secondary={roles.secondary.join(',')}>
      <Figure view="front" roles={roles} label={`${tr('Vorderseite')}: ${desc}`} />
      <Figure view="back" roles={roles} label={`${tr('Rückseite')}: ${desc}`} />
    </div>
  );
}

/** Legende unter der Karte: Muskelnamen in ihren Farben */
export function MuscleLegend({ roles }: { roles: Roles }) {
  return (
    <div className="flex flex-wrap gap-1.5 text-xs">
      {roles.primary.map((m) => (
        <span key={m} className="chip bg-[#ff5c26]/15 text-[#ff8a5c]">
          {trName(m)}
        </span>
      ))}
      {roles.secondary.map((m) => (
        <span key={m} className="chip bg-[#5674ff]/15 text-[#9aaeff]">
          {trName(m)}
        </span>
      ))}
    </div>
  );
}

export const MUSCLE_MAP_CREDIT = 'Figur: Z-Anatomy (CC BY-SA 4.0), BodyParts3D © DBCLS (CC BY 4.0)';
