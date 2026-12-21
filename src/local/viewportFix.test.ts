import { afterEach, describe, expect, it, vi } from 'vitest';
import { installViewportFix } from './viewportFix';

/** Minimaler Browser-Ersatz: visualViewport, innerHeight, documentElement-Style */
function fakeWindow(innerHeight: number, vv: { height: number; offsetTop: number }) {
  const props = new Map<string, string>();
  const listeners = new Map<string, () => void>();
  const vvObj = { ...vv, addEventListener: (e: string, f: () => void) => listeners.set(`vv:${e}`, f), removeEventListener: () => {} };
  vi.stubGlobal('window', {
    visualViewport: vvObj,
    innerHeight,
    scrollX: 0,
    scrollY: 0,
    scrollTo: () => {},
    addEventListener: (e: string, f: () => void) => listeners.set(`w:${e}`, f),
    removeEventListener: () => {},
    setTimeout,
  });
  vi.stubGlobal('document', {
    documentElement: { style: { setProperty: (k: string, v: string) => props.set(k, v) } },
    addEventListener: () => {},
    removeEventListener: () => {},
    activeElement: null,
  });
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => (f(), 1));
  vi.stubGlobal('cancelAnimationFrame', () => {});
  return { props, vv: vvObj, fire: (k: string) => listeners.get(k)?.() };
}

afterEach(() => vi.unstubAllGlobals());

describe('installViewportFix', () => {
  it('normal: keine Verschiebung', () => {
    const w = fakeWindow(800, { height: 800, offsetTop: 0 });
    installViewportFix();
    expect(w.props.get('--vv-shift')).toBe('0px');
  });
  it('Tastatur offen: nichts nach oben schieben (iOS lässt das Menü hinter der Tastatur)', () => {
    const w = fakeWindow(800, { height: 450, offsetTop: 0 });
    installViewportFix();
    expect(w.props.get('--vv-shift')).toBe('0px');
    // Sheets sitzen genau im sichtbaren Bereich über der Tastatur
    expect([w.props.get('--vv-top'), w.props.get('--vv-h')]).toEqual(['0px', '450px']);
  });
  it('nach dem Schließen hängengeblieben: wieder an den unteren Rand', () => {
    const w = fakeWindow(800, { height: 450, offsetTop: 0 });
    installViewportFix();
    // Tastatur zu, aber der Layout-Bereich ist noch verkürzt bzw. verschoben
    Object.assign(window, { innerHeight: 450 });
    w.vv.height = 800;
    w.fire('vv:resize');
    expect(w.props.get('--vv-shift')).toBe('350px');
    w.vv.height = 450;
    w.vv.offsetTop = 350;
    w.fire('vv:scroll');
    expect(w.props.get('--vv-shift')).toBe('350px');
  });
});
