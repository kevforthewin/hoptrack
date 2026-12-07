import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { isNative } from './platform';
import { seedCatalog } from './local/db';
import { dedupePlanEntries, fixSlotEntries } from './local/plans';
import { repairMultiPec } from './local/repairs';
import { repairExerciseDuplicates, mergeSidedPairs, repairSidedMerges } from './local/dedupe';
import './styles/index.css';
import { initI18n } from './i18n';

// In der nativen App liefert die Hülle die Dateien aus – kein Service Worker nötig
if (!isNative) registerSW({ immediate: true });
navigator.storage?.persist?.().catch(() => undefined);

initI18n()
  .then(() => seedCatalog())
  .then(() => repairMultiPec())
  .then(() => repairExerciseDuplicates())
  .then(() => mergeSidedPairs())
  .then(() => repairSidedMerges())
  .then(() => fixSlotEntries())
  .then(() => dedupePlanEntries())
  .catch(() => undefined)
  .finally(() =>
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  );
