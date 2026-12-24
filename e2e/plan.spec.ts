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

test('Neuer Plan: Vorschlag mit gemerkten Antworten, jede Angabe einzeln änderbar, alter Plan bleibt', async ({ page }) => {
  await setupNewUser(page);
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
  await expect(page.getByText('Empfehlung von HopTrack')).toBeVisible();
  await page.getByRole('button', { name: 'Neuer Plan' }).click();
  await page.getByRole('button', { name: 'Vorschlag für mich' }).click();
  // direkt beim Vorschlag, Antworten aus der Einrichtung stehen oben
  const answers = page.getByTestId('answers');
  for (const a of ['Ich bin neu', 'Muskeln aufbauen', '3× pro Woche', 'Etwa eine Stunde', 'Maschinen', 'Iron Gym Test'])
    await expect(answers.getByRole('button', { name: a })).toBeVisible();
  // eine Angabe ändern → zurück zum Vorschlag
  await answers.getByRole('button', { name: 'Maschinen' }).click();
  await page.getByRole('button', { name: /^Free Weights/ }).click();
  await answers.getByRole('button', { name: 'Etwa eine Stunde' }).click();
  await page.getByRole('button', { name: /Etwa 45/ }).click();
  await page.getByRole('radio', { name: /Push \/ Pull \/ Legs/ }).click();
  await page.getByRole('button', { name: 'Plan ansehen' }).click();
  await expect(page.getByText('Alle großen Muskeln dabei')).toBeVisible();
  await expect(page.getByText('Bankdrücken', { exact: false }).first()).toBeVisible();
  // Zurück speichert nichts, erst „Diesen Plan nutzen“ legt ihn an und aktiviert ihn
  await page.getByRole('button', { name: 'Zurück' }).click();
  await page.getByRole('button', { name: 'Plan ansehen' }).click();
  await page.getByRole('button', { name: 'Diesen Plan nutzen' }).click();
  await expect(page.getByRole('heading', { name: 'Push / Pull / Legs' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Weitere Pläne' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Aktivieren' })).toHaveCount(1);
  // Startseite schlägt den ersten Tag des neuen Plans vor
  await page.getByRole('link', { name: 'Training', exact: true }).click();
  await expect(page.getByLabel('Einheit wählen').locator('option:checked')).toHaveText('Push – nächstes Training');
  // beim nächsten Mal sind die neuen Antworten gemerkt
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
  await page.getByRole('button', { name: 'Neuer Plan' }).click();
  await page.getByRole('button', { name: 'Vorschlag für mich' }).click();
  await expect(answers.getByRole('button', { name: 'Free Weights' })).toBeVisible();
  await expect(answers.getByRole('button', { name: 'Etwa 45 Minuten' })).toBeVisible();
  await page.getByRole('button', { name: 'Zurück' }).click();
  await expect(page.getByRole('heading', { name: 'Push / Pull / Legs' })).toBeVisible();
});

test('Neuer Plan: eigener Plan bleibt ein Tipp', async ({ page }) => {
  await setupNewUser(page);
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
  await page.getByRole('button', { name: 'Neuer Plan' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Eigenen Plan erstellen' }).click();
  await expect(page.getByRole('button', { name: 'Plan teilen' })).toBeVisible();
});
