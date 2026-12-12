import { expect, test } from '@playwright/test';
import { setupNewUser } from './helpers';

test('Startseite: heute groß, anderer Tag nur auf Wunsch', async ({ page }) => {
  await setupNewUser(page);
  await expect(page.getByRole('heading', { name: 'Ganzkörper A' })).toBeVisible();
  // Tagesauswahl erst nach „Anderen Tag wählen“
  await expect(page.getByRole('button', { name: 'Ganzkörper B', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Anderen Tag wählen' }).click();
  await page.getByRole('button', { name: 'Ganzkörper B', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ganzkörper B' })).toBeVisible();
  await expect(page.getByText(/neu in diesem Gym/)).toHaveCount(0);
});

test('Profil: Einstellungen, Hilfe, Daten eingeklappt; Feedback im Fenster', async ({ page }) => {
  await setupNewUser(page);
  await page.getByRole('link', { name: 'Profil' }).click();
  await expect(page.getByRole('heading', { name: 'Einstellungen' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Alle Daten exportieren (JSON)' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Daten & Sicherung' }).click();
  await expect(page.getByRole('button', { name: 'Alle Daten exportieren (JSON)' })).toBeVisible();
  await page.getByRole('button', { name: 'Feedback senden' }).click();
  await expect(page.getByRole('dialog').getByRole('textbox')).toBeVisible();
});

test('Plan: Name ohne Häufigkeit, + Tag am Ende, Teilen oben', async ({ page }) => {
  await setupNewUser(page);
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
  await expect(page.getByText(/×\/Woche\)/)).toHaveCount(0);
  await expect(page.getByText(/2 Tage im Wechsel · 3× pro Woche/)).toBeVisible();
  await page.getByRole('link', { name: 'Bearbeiten', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Plan teilen' })).toBeVisible();
  const addDay = page.getByRole('button', { name: '+ Tag' });
  const lastDay = page.locator('[id^="day-"]').last();
  expect((await addDay.boundingBox())!.y).toBeGreaterThan((await lastDay.boundingBox())!.y);
});
