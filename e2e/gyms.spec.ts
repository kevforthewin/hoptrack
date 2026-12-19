import { expect, test, type Page } from '@playwright/test';
import { exerciseNames, setupNewUser, startTraining } from './helpers';

/** Ein Set Beinpresse (10 kg) im ersten Gym, dann zweites Gym anlegen und dort Full Body A starten – endet im Machine-Matching-Sheet */
async function secondGym(page: Page) {
  await setupNewUser(page);
  // Gym 1: ein Set Beinpresse – das Gerät entsteht dabei
  await startTraining(page);
  const first = page.locator('section').first();
  await expect(first.getByText('Beinpresse')).toBeVisible();
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await page.getByRole('button', { name: 'Set speichern' }).first().click();
  await expect(page.getByLabel(/^1 von \d+ Sets/)).toBeVisible();
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Geschafft|Starkes Training|Zusammenfassung/ })).toBeVisible();
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();

  // zweites Gym anlegen
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
  await page.getByRole('button', { name: 'Gym', exact: true }).click();
  await page.getByPlaceholder(/Suchen: Name/).fill('McFit Test');
  await page.getByText('als neues Gym anlegen').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Anlegen' }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  await page.getByRole('link', { name: 'Training', exact: true }).click();

  // dort denselben Tag wählen und starten → Machine Matching fragt einmal gesammelt
  await page.getByLabel('Gym wählen').selectOption({ label: 'McFit Test' });
  await page.getByLabel('Einheit wählen').selectOption({ label: 'Full Body A' });
  await page.getByRole('button', { name: 'Training starten' }).click();
  return page.getByTestId('machine-match');
}

test('Machine Matching: im zweiten Gym gesammelt fragen, „Match“ übernimmt das Gewicht, Karte zeigt die Herkunft', async ({ page }) => {
  const sheet = await secondGym(page);
  await expect(sheet).toContainText('Machine Matching');
  await expect(sheet).toContainText('Iron Gym Test: 10 kg');
  await expect(sheet.getByRole('radiogroup', { name: 'Beinpresse' }).getByRole('radio', { name: 'Match' })).toHaveAttribute('aria-checked', 'true');
  await sheet.getByRole('button', { name: '1 Gerät matchen' }).click();
  await expect(page.getByRole('button', { name: 'Fertig', exact: true })).toBeVisible();

  // Karte: Herkunft sichtbar, Gewicht von dort übernommen
  const card = page.locator('section').first();
  await expect(card.getByTestId('origin')).toHaveAttribute('data-kind', 'match');
  await expect(card.getByTestId('origin')).toContainText('Matched · Iron Gym Test');
  await expect(card.getByText('Heute: 10 kg × 9')).toBeVisible();
  await expect(page.getByText(/dieselbe Maschine wie in/i)).toHaveCount(0);
});

test('Machine Matching: „Neu“ – neues Gerät, Gewicht von dort nur als Orientierung', async ({ page }) => {
  const sheet = await secondGym(page);
  await sheet.getByRole('radiogroup', { name: 'Beinpresse' }).getByRole('radio', { name: 'Neu' }).click();
  await sheet.getByRole('button', { name: 'Weiter ohne Match' }).click();
  await expect(page.getByRole('button', { name: 'Fertig', exact: true })).toBeVisible();
  const card = page.locator('section').first();
  await expect(card.getByTestId('origin')).toHaveAttribute('data-kind', 'new');
  await expect(card.getByTestId('origin')).toContainText('Neues Gerät · Orientierung 10 kg');
  await expect(page.getByText(/dieselbe Maschine wie in/i)).toHaveCount(0);
});

test('Neues Gym: „Frei starten“ – Übungen beim Trainieren hinzufügen, danach als Trainingstag speichern', async ({ page }) => {
  await secondGym(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Schließen' }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  // erstes Gym zeigt den Hinweis nicht, das neue schon
  const free = page.getByTestId('free-start');
  await expect(free).toContainText('Neu im McFit Test?');
  await page.getByLabel('Gym wählen').selectOption({ label: 'Iron Gym Test' });
  await expect(free).toHaveCount(0);
  await page.getByLabel('Gym wählen').selectOption({ label: 'McFit Test' });
  await free.getByRole('button', { name: 'Frei starten' }).click();
  await expect(page.getByText('Freies Training')).toBeVisible();
  await expect(page.getByTestId('free-empty')).toBeVisible();
  // Gerät entdeckt → Übung hinzufügen, ein Set
  await page.getByRole('button', { name: '+ Übung' }).click();
  await page.getByRole('dialog').getByRole('tab', { name: 'Bizeps' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Hammercurl', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await page.getByRole('button', { name: 'Set speichern' }).first().click();
  await expect(page.getByLabel(/^1 von \d+ Sets/)).toBeVisible();
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  // Zusammenfassung: als Trainingstag speichern
  await expect(page.getByRole('heading', { name: 'Als Trainingstag speichern?' })).toBeVisible();
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByText(/gespeichert/).first()).toBeVisible();

  // Fortschritt nach Gym filtern: McFit zeigt nur Hammercurl, Iron Gym nur die Beinpresse
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await page.getByRole('link', { name: 'Fortschritt', exact: true }).click();
  await page.getByRole('button', { name: 'Übungen', exact: true }).click();
  const gymFilter = page.getByRole('group', { name: 'Gym' });
  await expect(gymFilter.getByRole('button')).toHaveText(['Alle Gyms', 'McFit Test', 'Iron Gym Test']);
  await expect(page.getByText('Hammercurl').first()).toBeVisible();
  await expect(page.getByText('Beinpresse').first()).toBeVisible();
  await gymFilter.getByRole('button', { name: 'McFit Test' }).click();
  await expect(page.getByText('Hammercurl').first()).toBeVisible();
  await expect(page.getByText('Beinpresse')).toHaveCount(0);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/progress-gym.png` });
  await gymFilter.getByRole('button', { name: 'Iron Gym Test' }).click();
  await expect(page.getByText('Beinpresse').first()).toBeVisible();
  await expect(page.getByText('Hammercurl')).toHaveCount(0);
  // Übungsdetail: unter der Kurve die letzten Trainings – antippen öffnet die Zusammenfassung
  await page.getByText('Beinpresse').first().click();
  const recent = page.getByRole('region', { name: 'Letzte Trainings' });
  await expect(recent.getByRole('listitem')).toHaveCount(1);
  await expect(recent.getByRole('listitem').first()).toContainText(/kg × \d+/);
  await expect(recent.getByRole('listitem').first()).toContainText('Iron Gym Test');
  await recent.getByRole('link').first().click();
  await expect(page).toHaveURL(/\/summary/);
});

test('Unterwegs: Plan wie im zuletzt besuchten Gym – dort weggelassene Übungen kommen nicht dazu', async ({ page }) => {
  const sheet = await secondGym(page);
  await sheet.getByRole('button', { name: '1 Gerät matchen' }).click();
  // im McFit die Beinpresse weglassen (bleibt für Iron Gym im Plan)
  const leg = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Beinpresse' }) });
  await leg.getByRole('button', { name: 'Optionen' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Aus dem Plan nehmen/ })
    .click();
  await page.getByRole('button', { name: /In McFit Test weglassen/ }).click();
  await expect(page.locator('main h3, section h3').filter({ hasText: /^Beinpresse$/ })).toHaveCount(0);
  const mcfit = await exerciseNames(page);
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await page.getByRole('button', { name: 'Set speichern' }).first().click();
  await expect(page.getByLabel(/^1 von \d+ Sets/)).toBeVisible();
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Geschafft|Starkes Training|Zusammenfassung/ })).toBeVisible();
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  // unterwegs: dieselben Übungen wie zuletzt im McFit, nicht die aller Gyms
  await page.getByLabel('Gym wählen').selectOption({ label: 'Unterwegs (einmalig)' });
  await page.getByLabel('Einheit wählen').selectOption({ label: 'Full Body A' });
  await startTraining(page);
  await expect(page.locator('section').first().getByText('Gerät unterwegs – zählt nicht für zuhause')).toBeVisible();
  expect(await exerciseNames(page)).toEqual(mcfit);
  // Orientierung aus dem Gym im Hinweis (kein doppeltes Abzeichen)
  await expect(page.locator('section').first()).toContainText('zuhause zuletzt 10 kg');
});
