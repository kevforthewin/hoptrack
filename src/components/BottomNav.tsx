import { tr } from '../i18n';
import { NavLink, useLocation } from 'react-router-dom';
import { ClipboardList, Dumbbell, TrendingUp, UserRound } from 'lucide-react';

const items = [
  { to: '/', label: tr('Training'), icon: Dumbbell, match: (p: string) => p === '/' || p.startsWith('/session') },
  { to: '/progress', label: tr('Fortschritt'), icon: TrendingUp, match: (p: string) => p.startsWith('/progress') },
  { to: '/plan', label: tr('Plan'), icon: ClipboardList, match: (p: string) => p.startsWith('/plan') || p.startsWith('/gyms') || p.startsWith('/profile/plan') },
  { to: '/profile', label: tr('Profil'), icon: UserRound, match: (p: string) => p.startsWith('/profile') && !p.startsWith('/profile/plan') },
];

/** Schwebende Navigationsleiste in Pillenform */
export function BottomNav() {
  const { pathname } = useLocation();
  if (/^\/session\/[^/]+$/.test(pathname) || pathname.startsWith('/dev') || pathname === '/setup' || pathname === '/exercises/cleanup') return null; // im laufenden Training ausblenden
  const activeIdx = items.findIndex((i) => i.match(pathname));
  return (
    <nav className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
      <ul className="pointer-events-auto relative mx-auto flex max-w-md rounded-full border border-white/10 bg-slate-900 p-1 shadow-lg shadow-black/50">
        {/* eine Pille, die zum aktiven Tab gleitet */}
        {activeIdx >= 0 && (
          <li
            aria-hidden
            className="absolute bottom-1 left-1 top-1 rounded-full bg-slate-700/80 transition-transform duration-[380ms] ease-ios"
            style={{ width: 'calc((100% - 0.5rem) / 4)', transform: `translateX(${activeIdx * 100}%)` }}
          />
        )}
        {items.map((i, k) => {
          const active = k === activeIdx;
          return (
            <li key={i.to} className="relative flex-1">
              <NavLink
                to={i.to}
                className={`flex flex-col items-center rounded-full py-1.5 text-[10px] font-medium transition-[color,transform] duration-200 active:scale-95 ${active ? 'text-white' : 'text-slate-500'}`}
              >
                <i.icon size={21} strokeWidth={active ? 2.2 : 1.8} className="mb-0.5" aria-hidden />
                {i.label}
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
