import { expect, test } from '@playwright/test';
import { setupNewUser } from './helpers';

test('Plan bearbeiten: Übung antippen, Sets ändern, verschieben, tauschen ohne Doppel', async ({ page }) => {
  await setupNewUser(page);
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
  await page.getByRole('link', { name: 'Bearbeiten', exact: true }).click();
  const dayA = page.locator('[id^="day-"]').first();
  // keine Bewegungsplätze mehr
  await expect(page.getByText(/je nach Gym/)).toHaveCount(0);

  await dayA.getByRole('button', { name: 'Brustpresse bearbeiten' }).click();
  await page.getByRole('button', { name: 'Sets mehr' }).click();
  await expect(page.getByRole('dialog').getByText('4', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Nach unten' }).click();
  await page.getByRole('button', { name: 'Schließen' }).click();
  await expect(dayA.getByText('4 × 8–12')).toBeVisible();
  const names = await dayA.getByRole('button', { name: / bearbeiten$/ }).evaluateAll((b) => b.map((x) => x.getAttribute('aria-label')));
  expect(names.filter((n) => !n?.startsWith('Tag ')).indexOf('Brustpresse bearbeiten')).toBe(2);

  // Tauschen bietet keine Übung an, die schon im Tag steht
  await dayA.getByRole('button', { name: 'Brustpresse bearbeiten' }).click();
  await page.getByRole('button', { name: 'Andere Übung wählen' }).click();
  await page
    .getByRole('dialog')
    .getByPlaceholder(/Übung suchen/)
    .first()
    .fill('Latzug');
  await expect(page.getByRole('dialog').getByText('Latzug', { exact: true })).toHaveCount(0);
});

test('Neuer Plan: Vorliebe Maschinen / Free Weights ändert die empfohlenen Übungen und bleibt gespeichert', async ({ page }) => {
  await setupNewUser(page);
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
  await page.getByRole('button', { name: 'Neuer Plan' }).click();
  const dialog = page.getByRole('dialog');
  // Vorliebe aus der Einrichtung (Maschinen) ist vorgewählt
  await expect(dialog.getByRole('radio', { name: 'Maschinen' })).toHaveAttribute('aria-checked', 'true');
  await expect(dialog.getByText(/später tauschen/)).toBeVisible();
  await dialog.getByRole('button', { name: /Push \/ Pull \/ Legs/ }).click();
  await dialog.getByRole('radio', { name: 'Maschinen' }).click();
  await expect(dialog.getByText(/^Brustpresse · /)).toBeVisible();
  await dialog.getByRole('radio', { name: 'Free Weights' }).click();
  await expect(dialog.getByText(/^Bankdrücken · /)).toBeVisible();
  await expect(dialog.getByText(/^Klimmzüge · /)).toBeVisible();
  await dialog.getByRole('button', { name: 'Übernehmen' }).click();
  await expect(page.getByRole('button', { name: 'Plan teilen' })).toBeVisible();
  await expect(page.getByText('Bankdrücken', { exact: false }).first()).toBeVisible();
  // beim nächsten Plan ist die Vorliebe vorgewählt
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
  await page.getByRole('button', { name: 'Neuer Plan' }).click();
  await expect(page.getByRole('dialog').getByRole('radio', { name: 'Free Weights' })).toHaveAttribute('aria-checked', 'true');
});

test('Neuer Plan: HopTrack-Empfehlung je Zeit (45 → 5, 60 → 7 Übungen), eigener Plan bleibt ein Tipp', async ({ page }) => {
  await setupNewUser(page);
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
  await expect(page.getByText('Empfehlung von HopTrack')).toBeVisible();
  await page.getByRole('button', { name: 'Neuer Plan' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Eigenen Plan erstellen' })).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Empfehlungen von HopTrack' })).toBeVisible();
  // Zeit aus der Einrichtung (1 h) ist vorgewählt
  await expect(dialog.getByRole('radio', { name: '60 min' })).toHaveAttribute('aria-checked', 'true');
  await dialog.getByRole('button', { name: /Push \/ Pull \/ Legs/ }).click();
  await expect(dialog.getByText('· 7 Übungen à 3 Sets')).toHaveCount(3);
  await dialog.getByRole('radio', { name: '45 min' }).click();
  await expect(dialog.getByText('· 5 Übungen à 3 Sets')).toHaveCount(3);
  await dialog.getByRole('button', { name: 'Übernehmen' }).click();
  // Plan mit 5 Übungen pro Tag angelegt
  await expect(page.getByRole('button', { name: 'Plan teilen' })).toBeVisible();
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
  await page.getByRole('button', { name: 'Aktivieren' }).first().click();
  await expect(page.getByText('Empfehlung von HopTrack')).toBeVisible();
  // Startseite schlägt den ersten Tag des neu aktivierten Plans vor
  await page.getByRole('link', { name: 'Training', exact: true }).click();
  await expect(page.getByLabel('Einheit wählen').locator('option:checked')).toHaveText('Push – nächstes Training');
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
  // eigener Plan: ohne Kennzeichnung
  await page.getByRole('button', { name: 'Neuer Plan' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Eigenen Plan erstellen' }).click();
  await expect(page.getByRole('button', { name: 'Plan teilen' })).toBeVisible();
});
