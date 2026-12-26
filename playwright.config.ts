import { defineConfig, devices } from '@playwright/test';

/**
 * Browser-Tests für echte Abläufe (Einrichtung, Training, Plan bearbeiten) – App im lokalen Modus ohne Konto.
 * Lokal: npm run e2e · In CI vor dem Deploy.
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  // jeder Test startet mit leerer App: einzeln verteilbar (in CI auf vier Rechner, siehe Workflow)
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:4180',
    ...devices['iPhone 13'],
    browserName: 'chromium',
    locale: 'de-DE',
    serviceWorkers: 'block',
    trace: 'off',
  },
  webServer: {
    command: 'vite build --outDir dist-e2e --emptyOutDir && vite preview --outDir dist-e2e --port 4180 --strictPort',
    url: 'http://localhost:4180',
    timeout: 180_000,
    reuseExistingServer: !process.env.CI,
    // lokaler Modus: ohne Supabase
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', BASE_PATH: '/' },
  },
});
