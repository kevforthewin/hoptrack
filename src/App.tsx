import { lazy, Suspense } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { BottomNav } from './components/BottomNav';
import { ConfirmHost } from './components/confirm';
import { SetupPage } from './features/setup/SetupPage';
import { HomePage } from './features/home/HomePage';
import { GymPage } from './features/gyms/GymPage';
import { ActiveSessionPage } from './features/session/ActiveSessionPage';
import { SummaryPage } from './features/session/SummaryPage';
import { ProfilePage } from './features/profile/ProfilePage';
import { PlanPage } from './features/profile/PlanPage';
import { PlanImportPage } from './features/profile/PlanImportPage';
import { PlanHubPage } from './features/plan/PlanHubPage';
import { TechnikPage } from './features/technik/TechnikPage';
import { GuidePage } from './features/technik/GuidePage';
import { ExerciseCleanupPage } from './features/exercises/ExerciseCleanupPage';
import { useSyncBootstrap } from './sync/useSync';
import { PasswordRecovery } from './features/profile/PasswordRecovery';
import { LegalPage } from './features/legal/LegalPage';

const ProgressPage = lazy(() => import('./features/progress/ProgressPage'));
const Dev3D = import.meta.env.DEV ? lazy(() => import('./dev/Dev3D')) : null;

export default function App() {
  useSyncBootstrap();
  return (
    <HashRouter>
      <PasswordRecovery />
      <main className="mx-auto max-w-2xl px-4 pb-[calc(7rem+env(safe-area-inset-bottom))]">
        <PageFade>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/history" element={<Navigate to="/progress?tab=history" replace />} />
            <Route path="/gyms" element={<Navigate to="/plan" replace />} />
            <Route path="/plan" element={<PlanHubPage />} />
            <Route path="/technik" element={<TechnikPage />} />
            <Route path="/technik/einstieg" element={<GuidePage />} />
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
