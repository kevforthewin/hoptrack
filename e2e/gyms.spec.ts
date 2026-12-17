import { expect, test, type Page } from '@playwright/test';
import { setupNewUser, startTraining } from './helpers';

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
  await expect(page.getByRole('heading', { name: /Geschafft|Starkes Training/ })).toBeVisible();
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
  await page.getByRole('button', { name: /starten/ }).click();
  return page.getByTestId('machine-match');
}

test('Machine Matching: im zweiten Gym gesammelt fragen, „Gleich“ übernimmt das Gewicht, Karte zeigt die Herkunft', async ({ page }) => {
  const sheet = await secondGym(page);
  await expect(sheet).toContainText('Machine Matching');
  await expect(sheet).toContainText('Iron Gym Test: 10 kg');
  await expect(sheet.getByRole('radiogroup', { name: 'Beinpresse' }).getByRole('radio', { name: 'Gleich' })).toHaveAttribute('aria-checked', 'true');
  await sheet.getByRole('button', { name: '1 Gerät übernehmen' }).click();
  await expect(page.getByRole('button', { name: 'Fertig', exact: true })).toBeVisible();

  // Karte: Herkunft sichtbar, Gewicht von dort übernommen
  const card = page.locator('section').first();
  await expect(card.getByTestId('origin')).toHaveAttribute('data-kind', 'match');
  await expect(card.getByTestId('origin')).toContainText('Matched · Iron Gym Test');
  await expect(card.getByText('Heute: 10 kg × 9')).toBeVisible();
  await expect(page.getByText(/dieselbe Maschine wie in/i)).toHaveCount(0);
});

test('Machine Matching: „Anders“ – neues Gerät, Gewicht von dort nur als Orientierung', async ({ page }) => {
  const sheet = await secondGym(page);
  await sheet.getByRole('radiogroup', { name: 'Beinpresse' }).getByRole('radio', { name: 'Anders' }).click();
  await sheet.getByRole('button', { name: 'Weiter ohne Übernahme' }).click();
  await expect(page.getByRole('button', { name: 'Fertig', exact: true })).toBeVisible();
  const card = page.locator('section').first();
  await expect(card.getByTestId('origin')).toHaveAttribute('data-kind', 'new');
  await expect(card.getByTestId('origin')).toContainText('Neues Gerät · Orientierung 10 kg');
  await expect(page.getByText(/dieselbe Maschine wie in/i)).toHaveCount(0);
});
