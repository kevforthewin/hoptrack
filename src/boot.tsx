/** Start der App – wird von main.tsx erst nach dem Laden der Sprache nachgeladen. */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { seedCatalog } from './local/db';
import { dedupePlanEntries, fixSlotEntries, renameFullBody } from './local/plans';
import { splitCollectedDays } from './local/gymPlan';
import { repairMultiPec } from './local/repairs';
import { repairExerciseDuplicates, mergeSidedPairs, repairSidedMerges } from './local/dedupe';

export function boot() {
  return seedCatalog()
    .then(() => repairMultiPec())
    .then(() => repairExerciseDuplicates())
    .then(() => mergeSidedPairs())
    .then(() => repairSidedMerges())
    .then(() => fixSlotEntries())
    .then(() => dedupePlanEntries())
    .then(() => splitCollectedDays())
    .then(() => renameFullBody())
    .catch(() => undefined)
    .finally(() =>
      createRoot(document.getElementById('root')!).render(
        <StrictMode>
          <App />
        </StrictMode>,
      ),
    );
}
