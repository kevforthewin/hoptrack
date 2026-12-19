import { lazy, Suspense, useEffect } from 'react';
import { installViewportFix } from './local/viewportFix';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { BottomNav } from './components/BottomNav';
import { ConfirmHost } from './components/confirm';
import { HomePage } from './features/home/HomePage';
import { useSyncBootstrap } from './sync/useSync';
import { PasswordRecovery } from './features/profile/PasswordRecovery';

/**
 * Alle Seiten außer dem Start laden als eigene Chunks – die App startet schneller.
 * Nach dem Start lädt der Browser sie im Leerlauf nach, damit der erste Wechsel trotzdem sofort geht (offline liegen sie im Service-Worker-Cache).
 */
const LAZY = {
  ActiveSessionPage: () => import('./features/session/ActiveSessionPage').then((m) => ({ default: m.ActiveSessionPage })),
  SetupPage: () => import('./features/setup/SetupPage').then((m) => ({ default: m.SetupPage })),
  GymPage: () => import('./features/gyms/GymPage').then((m) => ({ default: m.GymPage })),
  SummaryPage: () => import('./features/session/SummaryPage').then((m) => ({ default: m.SummaryPage })),
  ProfilePage: () => import('./features/profile/ProfilePage').then((m) => ({ default: m.ProfilePage })),
  PlanPage: () => import('./features/profile/PlanPage').then((m) => ({ default: m.PlanPage })),
  PlanImportPage: () => import('./features/profile/PlanImportPage').then((m) => ({ default: m.PlanImportPage })),
  PlanHubPage: () => import('./features/plan/PlanHubPage').then((m) => ({ default: m.PlanHubPage })),
  TechnikPage: () => import('./features/technik/TechnikPage').then((m) => ({ default: m.TechnikPage })),
  GuidePage: () => import('./features/technik/GuidePage').then((m) => ({ default: m.GuidePage })),
  ExerciseCleanupPage: () => import('./features/exercises/ExerciseCleanupPage').then((m) => ({ default: m.ExerciseCleanupPage })),
  LegalPage: () => import('./features/legal/LegalPage').then((m) => ({ default: m.LegalPage })),
};
const SetupPage = lazy(LAZY.SetupPage);
const ActiveSessionPage = lazy(LAZY.ActiveSessionPage);
const GymPage = lazy(LAZY.GymPage);
const SummaryPage = lazy(LAZY.SummaryPage);
const ProfilePage = lazy(LAZY.ProfilePage);
const PlanPage = lazy(LAZY.PlanPage);
const PlanImportPage = lazy(LAZY.PlanImportPage);
const PlanHubPage = lazy(LAZY.PlanHubPage);
const TechnikPage = lazy(LAZY.TechnikPage);
const GuidePage = lazy(LAZY.GuidePage);
const ExerciseCleanupPage = lazy(LAZY.ExerciseCleanupPage);
const LegalPage = lazy(LAZY.LegalPage);
const ProgressPage = lazy(() => import('./features/progress/ProgressPage'));
const prefetch = () => {
  for (const load of Object.values(LAZY)) load().catch(() => undefined);
  import('./features/progress/ProgressPage').catch(() => undefined);
};
const Dev3D = import.meta.env.DEV ? lazy(() => import('./dev/Dev3D')) : null;

export default function App() {
  useSyncBootstrap();
  // iOS: Menü & Co. nach dem Schließen der Tastatur wieder an den unteren Rand
  useEffect(() => installViewportFix(), []);
  useEffect(() => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(prefetch);
    else setTimeout(prefetch, 1500);
  }, []);
  return (
    <HashRouter>
      <PasswordRecovery />
      <main className="mx-auto max-w-2xl px-4 pb-[calc(7rem+env(safe-area-inset-bottom))]">
        <PageFade>
          <Suspense fallback={null}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/history" element={<Navigate to="/progress?tab=history" replace />} />
              <Route path="/gyms" element={<Navigate to="/plan" replace />} />
              <Route path="/plan" element={<PlanHubPage />} />
              <Route path="/technik" element={<TechnikPage />} />
              <Route path="/plan/einstieg" element={<GuidePage />} />
              <Route path="/plan/:id" element={<PlanPage />} />
              <Route path="/gyms/:id" element={<GymPage />} />
              <Route path="/session/:id" element={<ActiveSessionPage />} />
              <Route path="/session/:id/summary" element={<SummaryPage />} />
              <Route
                path="/progress"
                element={
                  <Suspense fallback={null}>
                    <ProgressPage />
                  </Suspense>
                }
              />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/rechtliches" element={<LegalPage />} />
              <Route path="/plan-import" element={<PlanImportPage />} />
              <Route path="/setup" element={<SetupPage />} />
              <Route path="/exercises/cleanup" element={<ExerciseCleanupPage />} />
              {Dev3D && (
                <Route
                  path="/dev3d"
                  element={
                    <Suspense fallback={null}>
                      <Dev3D />
                    </Suspense>
                  }
                />
              )}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </PageFade>
      </main>
      <BottomNav />
      <ConfirmHost />
    </HashRouter>
  );
}

/** Seitenwechsel: neue Seite blendet kurz ein (nur Deckkraft – „fixed“-Elemente in Seiten bleiben unberührt) */
function PageFade({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <div key={pathname} className="animate-[page-fade_180ms_ease-out_both]">
      {children}
    </div>
  );
}
