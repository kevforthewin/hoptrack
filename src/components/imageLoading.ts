/** Bilder bei schlechtem Empfang: fehlgeschlagene neu holen, Vorschaubilder der Übungen im Hintergrund aufs Handy legen */
import { useCallback, useEffect, useState } from 'react';
import { TECHNIK_KEYS, thumbUrl } from '../domain/technik';

/** Pausen zwischen den Versuchen; danach erst wieder, wenn das Netz zurück ist oder die App nach vorne kommt */
const RETRY = [2000, 5000, 15_000, 30_000];

/** `[fehlt, onError]` – `fehlt` wird wieder false, sobald das Bild doch geladen ist */
export function useBrokenImage(src: string | undefined): [boolean, () => void] {
  const [broken, setBroken] = useState<string>();
  const missing = !!src && broken === src;
  useEffect(() => {
    if (!missing) return;
    let timer = 0;
    let tries = 0;
    let stopped = false;
    const load = () => {
      window.clearTimeout(timer);
      const img = new Image();
      img.onload = () => !stopped && setBroken(undefined);
      img.onerror = () => !stopped && next();
      img.src = src;
    };
    const next = () => {
      window.clearTimeout(timer);
      if (tries < RETRY.length) timer = window.setTimeout(load, RETRY[tries++]);
    };
    const again = () => {
      if (document.visibilityState !== 'visible') return;
      tries = 0;
      load();
    };
    next();
    window.addEventListener('online', again);
    document.addEventListener('visibilitychange', again);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      window.removeEventListener('online', again);
      document.removeEventListener('visibilitychange', again);
    };
  }, [missing, src]);
  return [missing, useCallback(() => setBroken(src), [src])];
}

/**
 * Vorschaubilder nacheinander laden, solange die App ruhig offen ist – danach sind sie auch ohne Empfang da.
 * Der Service Worker legt sie im Speicher „technik“ ab (vite.config.ts); ohne ihn passiert nichts.
 */
export async function storeThumbs() {
  const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  if (saveData || !('caches' in window) || !navigator.serviceWorker?.controller) return;
  const cache = await caches.open('technik');
  const stored = new Set((await cache.keys()).map((r) => new URL(r.url).pathname));
  for (const url of TECHNIK_KEYS.map(thumbUrl)) {
    if (stored.has(new URL(url, location.href).pathname)) continue;
    const r = await fetch(url);
    if (!r.ok) return;
    await r.blob();
  }
}
