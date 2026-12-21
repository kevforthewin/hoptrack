/**
 * iOS (vor allem als Home-Bildschirm-App): Nach dem Schließen der Tastatur bleiben unten fixierte Elemente
 * (Menü, Pausen-Timer, Sheets) manchmal mitten im Bild hängen, weil der sichtbare Bereich und der Layout-Bereich
 * auseinanderlaufen. Wir messen den Unterschied und schieben sie per CSS-Variable `--vv-shift` wieder an den Rand –
 * nur nach unten (bei offener Tastatur bleibt alles, wie iOS es macht). Zusätzlich nach dem Tippen kurz
 * die Scroll-Position neu setzen, damit iOS neu rechnet.
 * Sheets richten sich über `--vv-top`/`--vv-h` direkt am sichtbaren Bereich aus.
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
      // sichtbarer Bereich für Sheets: oben/Höhe genau wie auf dem Bildschirm (auch bei offener Tastatur)
      root.style.setProperty('--vv-top', `${Math.round(vv.offsetTop)}px`);
      root.style.setProperty('--vv-h', `${Math.round(vv.height)}px`);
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

/**
 * Hintergrund sperren, solange ein Fenster offen ist – sonst scrollt auf iOS die Seite dahinter mit,
 * statt des Fensters. Zähler, damit verschachtelte Fenster sich nicht gegenseitig entsperren.
 */
let locks = 0;
let savedY = 0;
export function lockScroll(): () => void {
  if (locks++ === 0) {
    savedY = window.scrollY;
    const b = document.body.style;
    Object.assign(b, { position: 'fixed', top: `-${savedY}px`, left: '0', right: '0' });
    document.documentElement.style.overflow = 'hidden';
  }
  let done = false;
  return () => {
    if (done) return;
    done = true;
    if (--locks > 0) return;
    const b = document.body.style;
    Object.assign(b, { position: '', top: '', left: '', right: '' });
    document.documentElement.style.overflow = '';
    window.scrollTo(0, savedY);
  };
}
