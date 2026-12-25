import { BRAND } from '../../domain/palette';
import { tr } from '../../i18n';
/**
 * Teilen-Bild eines Trainings im Story-Format (1080 × 1920): Tag, Gym, Dauer/Sets/PRs, Muskelkarte, Highlights.
 * Ohne Konto, ohne Feed – nur ein Bild für Instagram-Storys, WhatsApp & Co.
 */
import type { ExerciseSummary, SessionSummary } from '../../domain/summary';
import type { Roles } from '../../domain/muscleMap';
import { muscleFigures } from '../../components/MuscleMap';

export interface ShareCardInput {
  dayName: string;
  gymName: string;
  date: string;
  duration: string;
  summary: SessionSummary;
  roles: Roles;
}

export const SHARE_W = 1080;
export const SHARE_H = 1920;
const FONT = `-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Inter', system-ui, sans-serif`;
const C = { bg: '#000000', tile: '#1c1c1e', text: '#f5f5f7', muted: '#a1a1a6', accent: BRAND, best: '#ffd60a', up: BRAND, down: '#d1d1d6' };

/** Highlights: PRs zuerst, dann gesteigert, gleich, neu, weniger */
export function shareHighlights(s: SessionSummary, max: number): (ExerciseSummary & { tag: string; color: string })[] {
  return [
    ...s.prs.map((x) => ({ ...x, tag: 'PR', color: C.best })),
    ...s.up.map((x) => ({ ...x, tag: x.detail, color: C.up })),
    ...s.same.map((x) => ({ ...x, tag: '=', color: C.muted })),
    ...s.first.map((x) => ({ ...x, tag: tr('neu'), color: C.muted })),
    ...s.other.map((x) => ({ ...x, tag: '', color: C.muted })),
    ...s.down.map((x) => ({ ...x, tag: x.detail, color: C.down })),
  ].slice(0, max);
}

function fit(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > width) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

/** App-Logo (Hantel wie im Icon) */
function logo(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const k = size / 512;
  ctx.fillStyle = C.accent;
  roundRect(ctx, x + 60 * k, y + 236 * k, 392 * k, 40 * k, 20 * k);
  ctx.fillStyle = C.text;
  for (const [bx, by, bw, bh, br] of [
    [146, 128, 64, 256, 24],
    [302, 128, 64, 256, 24],
    [110, 180, 32, 152, 13],
    [370, 180, 32, 152, 13],
  ])
    roundRect(ctx, x + bx * k, y + by * k, bw * k, bh * k, br * k);
}

function toCanvas(img: ImageData) {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  c.getContext('2d')!.putImageData(img, 0, 0);
  return c;
}

export async function renderShareCard(d: ShareCardInput): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = SHARE_W;
  canvas.height = SHARE_H;
  const ctx = canvas.getContext('2d')!;
  const X = 80;
  const W = SHARE_W - 2 * X;
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, SHARE_W, SHARE_H);
  ctx.textBaseline = 'alphabetic';

  // Kopf: Logo + Name
  logo(ctx, X - 10, 96, 96);
  ctx.fillStyle = C.text;
  ctx.font = `700 46px ${FONT}`;
  ctx.fillText('HopTrack', X + 100, 160);

  // Tag, Gym, Datum
  ctx.fillStyle = C.muted;
  ctx.font = `500 40px ${FONT}`;
  ctx.fillText(fit(ctx, d.date, W), X, 300);
  ctx.fillStyle = C.text;
  ctx.font = `800 112px ${FONT}`;
  ctx.fillText(fit(ctx, d.dayName, W), X, 420);
  ctx.fillStyle = C.muted;
  ctx.font = `500 46px ${FONT}`;
  ctx.fillText(fit(ctx, d.gymName, W), X, 490);

  // Kennzahlen
  const s = d.summary;
  const tiles: [string, string, string][] = [
    [d.duration, tr('Dauer'), C.text],
    [String(s.workSets), tr('Sets'), C.text],
    [String(s.prs.length), tr('PRs'), s.prs.length ? C.best : C.text],
  ];
  const gap = 24;
  const tw = (W - 2 * gap) / 3;
  tiles.forEach(([value, label, color], i) => {
    const tx = X + i * (tw + gap);
    ctx.fillStyle = C.tile;
    roundRect(ctx, tx, 560, tw, 190, 36);
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.font = `800 72px ${FONT}`;
    ctx.fillText(fit(ctx, value, tw - 32), tx + tw / 2, 660);
    ctx.fillStyle = C.muted;
    ctx.font = `500 36px ${FONT}`;
    ctx.fillText(label, tx + tw / 2, 715);
    ctx.textAlign = 'left';
  });

  // Muskelkarte (falls Krafttraining)
  let y = 820;
  if (d.roles.primary.length) {
    try {
      const fig = await muscleFigures(d.roles);
      const h = 600;
      const w = (fig.front.width / fig.front.height) * h;
      const left = (SHARE_W - (2 * w + 32)) / 2;
      ctx.drawImage(toCanvas(fig.front), left, y, w, h);
      ctx.drawImage(toCanvas(fig.back), left + w + 32, y, w, h);
      y += h + 60;
    } catch {
      // ohne Figur weiter (z. B. Bilder nicht geladen)
    }
  }

  // Highlights
  const rowH = 78;
  const rows = shareHighlights(s, Math.max(0, Math.floor((SHARE_H - 140 - y) / rowH)));
  for (const r of rows) {
    ctx.font = `700 34px ${FONT}`;
    const tag = r.tag;
    const tagW = tag ? ctx.measureText(tag).width + 36 : 0;
    ctx.font = `600 40px ${FONT}`;
    const best = r.best;
    const bestW = ctx.measureText(best).width;
    ctx.fillStyle = C.text;
    ctx.fillText(fit(ctx, r.label, W - bestW - tagW - 48), X, y + 50);
    ctx.textAlign = 'right';
    ctx.fillStyle = C.muted;
    ctx.fillText(best, X + W - tagW - (tag ? 16 : 0), y + 50);
    ctx.textAlign = 'left';
    if (tag) {
      ctx.fillStyle = `${r.color}26`;
      roundRect(ctx, X + W - tagW, y + 12, tagW, 52, 26);
      ctx.fillStyle = r.color;
      ctx.font = `700 34px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(tag, X + W - tagW / 2, y + 50);
      ctx.textAlign = 'left';
    }
    y += rowH;
  }

  // Fuß
  ctx.fillStyle = C.muted;
  ctx.font = `500 34px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(tr('Getrackt mit HopTrack'), SHARE_W / 2, SHARE_H - 70);
  ctx.textAlign = 'left';
  return canvas;
}

export const canvasBlob = (c: HTMLCanvasElement) => new Promise<Blob>((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error('toBlob'))), 'image/png'));

/** Teilen über das Teilen-Menü des Handys, sonst als Datei speichern. Gibt zurück, was passiert ist. */
export async function shareImage(blob: Blob, name: string, title: string): Promise<'shared' | 'saved' | 'cancelled'> {
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'saved';
}
