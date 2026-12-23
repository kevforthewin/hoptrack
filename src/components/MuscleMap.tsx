import { tr, trName } from '../i18n';
/**
 * Muskelkarte: die 3D-Figur der App von vorne und hinten, Zielmuskeln rot, Synergisten (indirekt trainiert) blau.
 * Figur: „Ecorche“ von Galan (CC BY 4.0, verändert), Hände MakeHuman (CC0), Muskelzuordnung BodyParts3D (© DBCLS, CC BY-SA 2.1 JP).
 */
import { useEffect, useRef } from 'react';
import { InfoButton, InfoSection } from './ui';
import { levelColor, tint, type Roles } from '../domain/muscleMap';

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

/** eingefärbte Figuren (vorne, hinten) als Pixel – z. B. fürs Teilen-Bild */
export async function muscleFigures(roles: Roles): Promise<Record<View, ImageData>> {
  const layers = await load();
  const paint = (v: View) => {
    const L = layers[v];
    const out = new ImageData(new Uint8ClampedArray(L.base.data), L.w, L.h);
    tint(out.data, L.labels, roles);
    return out;
  };
  return { front: paint('front'), back: paint('back') };
}

function Figure({ view, roles, label }: { view: View; roles: Roles; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = `${roles.primary.join()}|${roles.secondary.join()}|${JSON.stringify(roles.sets ?? {})}|${roles.brand ?? ''}`;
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
    roles.primary.length ? tr(roles.brand ? 'Genug Sets: {0}' : 'Ziel: {0}', [roles.primary.map((m) => trName(m)).join(', ')]) : '',
    roles.secondary.length ? tr('Synergisten: {0}', [roles.secondary.map((m) => trName(m)).join(', ')]) : '',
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

/** Legende unter der Karte: Muskelnamen in ihren Farben, mit Sätzen im Training */
export function MuscleLegend({ roles }: { roles: Roles }) {
  const n = (m: string) => (roles.sets ? <span className="ml-1 font-semibold tabular-nums opacity-80">{Math.round(roles.sets[m] ?? 0)}</span> : null);
  return (
    <div className="flex flex-wrap gap-1.5 text-xs">
      {roles.primary.map((m) => (
        <span key={m} className="chip bg-[#d9594a]/15 text-[#f0a093]">
          {trName(m)}
          {n(m)}
        </span>
      ))}
      {roles.secondary.map((m) => (
        <span key={m} className="chip bg-[#6b86d8]/15 text-[#a9baf0]">
          {trName(m)}
          {n(m)}
        </span>
      ))}
    </div>
  );
}

/** Erklärung zur Muskelkarte nach dem Training – hinter ⓘ, damit die Karte selbst schlicht bleibt */
export function MuscleMapInfo() {
  const swatch = (c: string) => <span className="inline-block h-3 w-5 shrink-0 rounded-sm" style={{ background: c }} />;
  return (
    <InfoButton title={tr('Trainierte Muskeln')}>
      <InfoSection title={tr('Was zeigt die Figur?')}>
        <p>
          {tr(
            'Die Muskeln, die du in diesem Training gearbeitet hast. Rot sind die Zielmuskeln deiner Übungen. Blau sind Synergisten: Muskeln, die bei einer Übung mitarbeiten und so indirekt mittrainiert werden, beim Bankdrücken zum Beispiel der Trizeps.',
          )}
        </p>
      </InfoSection>
      <InfoSection title={tr('Warum ist das Rot mal blass, mal kräftig?')}>
        <p>{tr('Je mehr Sätze ein Muskel bekommen hat, desto kräftiger das Rot. Die Zahl neben dem Muskel sind seine Sätze.')}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1" aria-label={tr('Farbskala')}>
          {([1, 2, 3] as const).map((l) => (
            <span key={l} className="flex items-center gap-1.5">
              {swatch(levelColor(l))}
              {[tr('1–3 Sets'), tr('4–6 Sets'), tr('7+ Sets')][l - 1]}
            </span>
          ))}
          <span className="flex items-center gap-1.5">
            {swatch('#6b86d8')}
            {tr('indirekt trainiert (Synergist)')}
          </span>
        </div>
      </InfoSection>
      <InfoSection title={tr('Wie wird gezählt?')}>
        <p>
          {tr(
            'Nur Arbeitssätze, keine Aufwärmsätze. Für den Zielmuskel zählt ein Satz voll, für Synergisten halb. Beim Bankdrücken also: Brust 1, Schultern und Trizeps je ½. Bei einseitigen Übungen zählt jede Seite halb. So rechnen auch die Muskeln unter Fortschritt.',
          )}
        </p>
      </InfoSection>
      <InfoSection title={tr('Ist kräftig besser?')}>
        <p>
          {tr('Nein, die Farbe bewertet nichts. Sie zeigt nur, wo der Schwerpunkt des Trainings lag. Ob die Woche insgesamt passt, siehst du unter Fortschritt bei „Muskeln“.')}
        </p>
      </InfoSection>
    </InfoButton>
  );
}

/** Ausschnitt der Figur je Muskelgruppe: Ansicht und Quadrat [x, y, Seite] im 480×1200-Bild */
const UPPER = [0, 20, 480] as const;
const THIGHS = [25, 470, 430] as const;
const PORTRAIT: Record<string, { view: View; box: readonly [number, number, number] }> = {
  Brust: { view: 'front', box: UPPER },
  Schultern: { view: 'front', box: UPPER },
  Bizeps: { view: 'front', box: UPPER },
  Bauch: { view: 'front', box: UPPER },
  Rücken: { view: 'back', box: UPPER },
  'Hintere Schulter': { view: 'back', box: UPPER },
  Nacken: { view: 'back', box: UPPER },
  Trizeps: { view: 'back', box: UPPER },
  'Unterer Rücken': { view: 'back', box: UPPER },
  Quadrizeps: { view: 'front', box: THIGHS },
  Adduktoren: { view: 'front', box: THIGHS },
  Abduktoren: { view: 'front', box: THIGHS },
  Beinbeuger: { view: 'back', box: THIGHS },
  Gesäß: { view: 'back', box: THIGHS },
  Waden: { view: 'back', box: [25, 740, 430] },
};
export const hasPortrait = (muscle: string) => !!PORTRAIT[muscle];
const portraits = new Map<string, ImageData>();

/** Muskelgruppe als Ausschnitt der Figur, Gruppe orange – für Kacheln (Übungen nach Muskel) */
export function MusclePortrait({ muscle, className = '' }: { muscle: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const p = PORTRAIT[muscle];
  useEffect(() => {
    if (!p) return;
    let live = true;
    load()
      .then((layers) => {
        const c = ref.current;
        const ctx = c?.getContext('2d');
        if (!live || !c || !ctx) return;
        let out = portraits.get(muscle);
        if (!out) {
          const L = layers[p.view];
          const [x0, y0, s] = p.box;
          const rgba = new Uint8ClampedArray(s * s * 4);
          const labels = new Uint8ClampedArray(s * s * 4);
          for (let y = 0; y < s; y++) {
            const from = ((y0 + y) * L.w + x0) * 4;
            rgba.set(L.base.data.subarray(from, from + s * 4), y * s * 4);
            labels.set(L.labels.subarray(from, from + s * 4), y * s * 4);
          }
          tint(rgba, labels, { primary: [muscle], secondary: [] });
          // schwarzer Hintergrund durchsichtig: passt auf jede Kachelfarbe
          for (let i = 0; i < rgba.length; i += 4) if (rgba[i] < 14 && rgba[i + 1] < 14 && rgba[i + 2] < 14) rgba[i + 3] = 0;
          out = new ImageData(rgba, s, s);
          portraits.set(muscle, out);
        }
        c.width = out.width;
        c.height = out.height;
        ctx.putImageData(out, 0, 0);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [muscle, p]);
  if (!p) return null;
  return <canvas ref={ref} aria-hidden className={`aspect-square ${className}`} />;
}
