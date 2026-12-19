/**
 * iOS (vor allem als Home-Bildschirm-App): Nach dem Schließen der Tastatur bleiben unten fixierte Elemente
 * (Menü, Pausen-Timer, Sheets) manchmal mitten im Bild hängen, weil der sichtbare Bereich und der Layout-Bereich
 * auseinanderlaufen. Wir messen den Unterschied und schieben sie per CSS-Variable `--vv-shift` wieder an den Rand –
 * nur nach unten (bei offener Tastatur bleibt alles, wie iOS es macht). Zusätzlich nach dem Tippen kurz
 * die Scroll-Position neu setzen, damit iOS neu rechnet.
 */
export function installViewportFix() {
  const vv = window.visualViewport;
  if (!vv) return () => {};
  const root = document.documentElement;
  let raf = 0;
  const update = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const shift = Math.max(0, Math.round(vv.height + vv.offsetTop - window.innerHeight));
      root.style.setProperty('--vv-shift', `${shift}px`);
    });
  };
  let t = 0;
  const afterTyping = () => {
    clearTimeout(t);
    t = window.setTimeout(() => {
      const a = document.activeElement;
      if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) return;
      window.scrollTo(window.scrollX, window.scrollY);
      update();
    }, 350);
  };
  vv.addEventListener('resize', update);
  vv.addEventListener('scroll', update);
  window.addEventListener('scroll', update, { passive: true });
  document.addEventListener('focusout', afterTyping);
  update();
  return () => {
    vv.removeEventListener('resize', update);
    vv.removeEventListener('scroll', update);
    window.removeEventListener('scroll', update);
    document.removeEventListener('focusout', afterTyping);
    clearTimeout(t);
    cancelAnimationFrame(raf);
  };
}
