import { expect, test } from '@playwright/test';
import { setupNewUser } from './helpers';

test('Plan bearbeiten: Übung antippen, Sätze ändern, verschieben, tauschen ohne Doppel', async ({ page }) => {
  await setupNewUser(page);
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
  await page.getByRole('link', { name: 'Bearbeiten', exact: true }).click();
  const dayA = page.locator('[id^="day-"]').first();
  // keine Bewegungsplätze mehr
  await expect(page.getByText(/je nach Gym/)).toHaveCount(0);

  await dayA.getByRole('button', { name: 'Brustpresse bearbeiten' }).click();
  await page.getByRole('button', { name: 'Sätze mehr' }).click();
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
