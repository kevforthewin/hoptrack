import { tr, trName } from '../i18n';
/**
 * Muskelkarte: die 3D-Figur der App von vorne und hinten, je kräftiger das Orange, desto mehr hat der Muskel gearbeitet (Farbregeln: domain/muscleMap.ts).
 * Figur: „Ecorche“ von Galan (CC BY 4.0, verändert), Hände MakeHuman (CC0), Muskelzuordnung BodyParts3D (© DBCLS, CC BY-SA 2.1 JP).
 */
import { useEffect, useRef } from 'react';
import { InfoButton, InfoSection } from './ui';
import { levelColor, levelOf, tint, type Roles } from '../domain/muscleMap';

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
  const key = `${roles.primary.join()}|${roles.secondary.join()}|${JSON.stringify(roles.sets ?? {})}|${roles.low?.join() ?? ''}`;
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
    roles.primary.length ? tr(roles.low ? 'Genug Sets: {0}' : 'Ziel: {0}', [roles.primary.map((m) => trName(m)).join(', ')]) : '',
    roles.low?.length ? tr('Zu wenig Sets: {0}', [roles.low.map((m) => trName(m)).join(', ')]) : '',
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

const CHIP = ['', 'bg-[#ffc494]/20 text-[#ffc494]', 'bg-[#ff9e54]/45 text-[#ffe6d2]', 'bg-goal text-black'] as const;

/** Legende neben der Karte: Muskelnamen in ihren Farben, im Training mit gezählten Sets (meiste zuerst) */
export function MuscleLegend({ roles }: { roles: Roles }) {
  const all = [...roles.primary, ...roles.secondary];
  if (roles.sets) all.sort((a, b) => (roles.sets![b] ?? 0) - (roles.sets![a] ?? 0));
  return (
    <div className="flex flex-wrap gap-1.5 text-xs">
      {all.map((m) => (
        <span key={m} className={`chip ${CHIP[levelOf(roles, m)]}`}>
          {trName(m)}
          {roles.sets && <span className="ml-1 font-semibold tabular-nums opacity-80">{Math.round(roles.sets[m] ?? 0)}</span>}
        </span>
      ))}
    </div>
  );
}

/** Erklärung zur Muskelkarte nach dem Training – hinter ⓘ, damit die Karte selbst schlicht bleibt */
export function MuscleMapInfo() {
  return (
    <InfoButton title={tr('Trainierte Muskeln')}>
      <InfoSection title={tr('Was zeigt die Figur?')}>
        <p>{tr('Die Muskeln, die du in diesem Training gearbeitet hast. Je mehr Sets, desto kräftiger das Orange. Die Zahl neben dem Muskel sind seine Sets.')}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1" aria-label={tr('Farbskala')}>
          {([1, 2, 3] as const).map((l) => (
            <span key={l} className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-5 shrink-0 rounded-sm" style={{ background: levelColor(l) }} />
              {[tr('1–3 Sets'), tr('4–6 Sets'), tr('7+ Sets')][l - 1]}
            </span>
          ))}
        </div>
      </InfoSection>
      <InfoSection title={tr('Wie wird gezählt?')}>
        <p>
          {tr(
            'Nur Working Sets, kein Warm-up. Der Zielmuskel bekommt ein ganzes Set, Synergisten ein halbes, weil sie nur mithelfen. Beim Bankdrücken also: Brust 1, Schultern und Trizeps je ½. Ein Synergist kann so auch kräftig werden, wenn er bei vielen Sets mitgearbeitet hat. Bei einseitigen Übungen zählt jede Seite halb.',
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
  Unterarme: { view: 'front', box: [0, 140, 480] },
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
