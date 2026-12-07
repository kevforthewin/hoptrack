import { expect, test } from '@playwright/test';
import { setupNewUser, startTraining } from './helpers';

test('neuer Nutzer: einrichten, ersten Satz eintragen, Training beenden', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  // 6 Übungen × 3 Sätze – keine Übung doppelt
  await expect(page.getByText('0/18 Sätze')).toBeVisible();

  // Gewicht mit + hochtippen: Gerätestufe (2,5 kg), nicht in Mini-Schritten
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await expect(page.getByRole('textbox', { name: 'Gewicht' })).toHaveValue('10');
  await page.getByRole('button', { name: 'Satz speichern' }).click();
  await expect(page.getByText('1/18 Sätze')).toBeVisible();

  // nächster Satz übernimmt Gewicht und Wdh.
  await page.getByRole('button', { name: 'Satz speichern' }).click();
  await expect(page.getByText('2/18 Sätze')).toBeVisible();

  await page.getByRole('button', { name: 'Beenden', exact: true }).click();
  await expect(page.getByText(/Noch 16 Sätze offen/)).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Beenden', exact: true }).click();
  await expect(page.getByText('Geschafft')).toBeVisible();
  await expect(page.getByText('10 kg × 8').first()).toBeVisible();
});

test('Übung gibt es im Gym nicht: ersetzen, für das Gym merken, im Plan sichtbar, zurücksetzen', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  const first = page.locator('section').first();
  await expect(first.getByText('Beinpresse')).toBeVisible();

  await first.getByRole('button', { name: /Gerät wählen/ }).click();
  await page.getByRole('button', { name: /Gibt’s hier nicht/ }).click();
  await expect(page.getByRole('dialog', { name: 'Statt Beinpresse' })).toBeVisible();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Hackenschmidt/ })
    .click();
  await expect(first.getByText('Hackenschmidt')).toBeVisible();
  await expect(page.getByText('0/18 Sätze')).toBeVisible();

  // im Plan: „in Iron Gym Test: Hackenschmidt“
  await page.getByRole('button', { name: 'Zurück' }).click();
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
  await page.getByRole('link', { name: 'Bearbeiten', exact: true }).click();
  await expect(page.getByText(/in Iron Gym Test: Hackenschmidt/)).toBeVisible();

  // zurücksetzen über das Bearbeiten-Fenster
  await page.getByRole('button', { name: 'Beinpresse bearbeiten' }).click();
  await page.getByRole('button', { name: /In Iron Gym Test wieder Beinpresse/ }).click();
  await expect(page.getByText(/in Iron Gym Test: Hackenschmidt/)).toHaveCount(0);
});

test('Übung entfernen: nur heute blendet aus, Plan bleibt', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await page.locator('section').first().getByRole('button', { name: 'Optionen' }).click();
  await page.getByRole('button', { name: 'Entfernen …' }).click();
  await page.getByRole('button', { name: 'Nur heute' }).click();
  await expect(page.getByText('0/15 Sätze')).toBeVisible();
  await expect(page.getByText('Ausgeblendet (1)')).toBeVisible();
});
