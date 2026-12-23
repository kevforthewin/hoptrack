/**
 * Icon für die Art eines Trainingstags (aus dem Namen): kleine Figur mit hervorgehobener Muskel-Zone.
 * Freies Training und Unbekanntes bleiben bei der Hantel.
 */
import { BRAND } from '../domain/palette';
import { Dumbbell } from 'lucide-react';

export type DayKind = 'push' | 'pull' | 'legs' | 'upper' | 'lower' | 'full' | 'arms' | 'free';

export function dayKind(name?: string): DayKind {
  const n = (name ?? '').toLowerCase();
  if (/ganzk|full/.test(n)) return 'full';
  if (/upper|oberk/.test(n)) return 'upper';
  if (/lower|unterk/.test(n)) return 'lower';
  if (/leg|bein/.test(n)) return 'legs';
  if (/push|drück|brust|schulter|chest|shoulder/.test(n)) return 'push';
  if (/pull|zieh|rücken|back/.test(n)) return 'pull';
  if (/arm|bizeps|trizeps|biceps|triceps/.test(n)) return 'arms';
  return 'free';
}

type Zone = 'chest' | 'core' | 'back' | 'arms' | 'legs';
const ZONES: Record<DayKind, Zone[]> = {
  push: ['chest'],
  pull: ['back', 'arms'],
  legs: ['legs'],
  upper: ['chest', 'core', 'arms'],
  lower: ['core', 'legs'],
  full: ['chest', 'core', 'arms', 'legs'],
  arms: ['arms'],
  free: [],
};
const REST = '#636366';

/**
 * Eine Figur für alle Trainingstage, die trainierte Zone hervorgehoben (wie die Muskelkarte): Push = Brust, Pull = Arme hoch + Rücken,
 * Legs = Beine, Upper/Lower/Full Body = der jeweilige Teil. `mono`: in currentColor, Rest blass (z. B. auf farbigem Kalenderpunkt).
 */
function ZoneFigure({ kind, size, mono }: { kind: DayKind; size: number; mono?: boolean }) {
  const hi = ZONES[kind];
  const on = mono ? 'currentColor' : BRAND;
  const off = mono ? 'currentColor' : REST;
  const c = (z: Zone) => (hi.includes(z) ? on : off);
  const o = (z: Zone) => (mono && !hi.includes(z) ? 0.3 : 1);
  const up = kind === 'pull';
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" strokeLinecap="round" aria-hidden data-kind={kind}>
      <circle cx="12" cy="3.9" r="2.3" fill={off} opacity={mono ? 0.3 : 1} />
      {up ? (
        <path d="M7.4 7.6H16.6L14.2 14H9.8Z" fill={c('back')} stroke={c('back')} strokeWidth={1} strokeLinejoin="round" opacity={o('back')} />
      ) : (
        <>
          <rect x="7.6" y="7.2" width="8.8" height="3.6" rx="1.6" fill={c('chest')} opacity={o('chest')} />
          <rect x="8.6" y="11.4" width="6.8" height="3" rx="1.2" fill={c('core')} opacity={o('core')} />
        </>
      )}
      <path d={up ? 'M7.6 8.2L4.2 2.4M16.4 8.2L19.8 2.4' : 'M6.4 8.6L5.2 15.2M17.6 8.6L18.8 15.2'} stroke={c('arms')} strokeWidth={2.7} opacity={o('arms')} />
      <path d="M10.3 15.6L10 22.2M13.7 15.6L14 22.2" stroke={c('legs')} strokeWidth={3} opacity={o('legs')} />
    </svg>
  );
}

export function DayIcon({ name, size = 16, mono }: { name?: string; size?: number; mono?: boolean }) {
  const kind = dayKind(name);
  if (kind === 'free') return <Dumbbell size={size * 0.8} strokeWidth={2.2} />;
  return <ZoneFigure kind={kind} size={size + 4} mono={mono} />;
}
