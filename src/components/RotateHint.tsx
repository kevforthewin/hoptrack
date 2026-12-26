/** Kurzer Hinweis über der 3D-Figur: Pfeilbogen mit wanderndem Finger. Verschwindet nach ein paar Sekunden und kommt nicht wieder, sobald einmal gedreht wurde. */
import { useEffect, useState } from 'react';
import { reducedMotion } from './motion';

const KEY = 'hoptrack-3d-gedreht';
const ARC = 'M14 14 Q 80 52 146 14';

export const hasRotated = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};
export const markRotated = () => {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    /* ohne Speicher kommt der Hinweis beim nächsten Mal wieder */
  }
};

export function RotateHint({ hide }: { hide: boolean }) {
  const [over, setOver] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setOver(true), 4200);
    return () => clearTimeout(t);
  }, []);
  return (
    <svg
      data-testid="rotate-hint"
      aria-hidden
      viewBox="0 0 160 52"
      className={`pointer-events-none absolute bottom-4 left-1/2 w-44 -translate-x-1/2 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] transition-opacity duration-500 ${hide || over ? 'opacity-0' : 'opacity-100'}`}
      fill="none"
      stroke="white"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={ARC} strokeOpacity="0.75" />
      <path d="M18.5 25 L14 14 L26 12.3" />
      <path d="M141.5 25 L146 14 L134 12.3" />
      <circle r="7.5" fill="white" stroke="white" strokeOpacity="0.3" strokeWidth="7" {...(reducedMotion() ? { cx: 80, cy: 33 } : {})}>
        {!reducedMotion() && (
          <animateMotion
            path={ARC}
            dur="2.8s"
            repeatCount="indefinite"
            calcMode="spline"
            keyPoints="0.5;0.82;0.18;0.5"
            keyTimes="0;0.25;0.75;1"
            keySplines="0.4 0 0.2 1;0.4 0 0.2 1;0.4 0 0.2 1"
          />
        )}
      </circle>
    </svg>
  );
}
