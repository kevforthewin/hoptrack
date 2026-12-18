import { registerSW } from 'virtual:pwa-register';
import { isNative } from './platform';
import './styles/index.css';
import { initI18n } from './i18n';

// In der nativen App liefert die Hülle die Dateien aus – kein Service Worker nötig
// Neue Version: beim Zurückholen der App (und stündlich) prüfen – sonst läuft eine offene Heimbildschirm-App
// tagelang mit altem Code weiter. Ist eine da, lädt die Seite neu (Training und Timer liegen in der Datenbank).
if (!isNative)
  registerSW({
    immediate: true,
    onRegisteredSW: (_url, r) => {
      if (!r) return;
      const check = () => !r.installing && navigator.onLine && r.update().catch(() => undefined);
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
      setInterval(check, 60 * 60 * 1000);
    },
  });
navigator.storage?.persist?.().catch(() => undefined);

// erst die Sprache, dann der Rest der App (eigener Chunk)
initI18n()
  .catch(() => undefined)
  .then(() => import('./boot'))
  .then((m) => m.boot());
