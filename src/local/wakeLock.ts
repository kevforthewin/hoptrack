import { useEffect } from 'react';

/** Bildschirm anlassen, solange aktiv (Screen Wake Lock; nach dem Zurückkehren in die App neu anfordern) */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    if (!active || !wl) return;
    let lock: { release: () => Promise<void> } | undefined;
    let off = false;
    const take = () => {
      if (document.visibilityState === 'visible')
        wl.request('screen')
          .then((l) => {
            if (off) void l.release();
            else lock = l;
          })
          .catch(() => {});
    };
    take();
    document.addEventListener('visibilitychange', take);
    return () => {
      off = true;
      document.removeEventListener('visibilitychange', take);
      void lock?.release().catch(() => {});
    };
  }, [active]);
}
