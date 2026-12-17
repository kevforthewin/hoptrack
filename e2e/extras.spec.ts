import { expect, test } from '@playwright/test';
import { answerSetup, setupNewUser, startTraining } from './helpers';

test('Scheibenrechner bei Langhantel: pro Seite, im Profil abschaltbar', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Überspringen' }).click();
  await answerSetup(page, 'Iron Gym Test', { gear: /^Freihantel/ });
  await page.getByRole('button', { name: 'Plan ansehen' }).click();
  await page.getByRole('button', { name: /Passt so/ }).click();
  await startTraining(page);
  await page.getByRole('textbox', { name: 'Gewicht' }).fill('62,5');
  await expect(page.getByTestId('plates')).toContainText('Pro Seite: 20 + 1,25');
  // abschalten: Profil → Einstellungen
  await page.goto('/#/profile');
  await page.getByRole('switch', { name: 'Scheibenrechner' }).click();
  await expect(page.getByRole('switch', { name: 'Scheibenrechner' })).toHaveAttribute('aria-checked', 'false');
  await page.goBack();
  await page.getByRole('textbox', { name: 'Gewicht' }).fill('62,5');
  await expect(page.getByTestId('plates')).toHaveCount(0);
});

test('Sicherungs-Erinnerung: nach 3 Trainings ohne Konto, „Datei sichern“ lädt herunter und blendet aus', async ({ page }) => {
  await setupNewUser(page);
  for (let i = 0; i < 3; i++) {
    await expect(page.getByTestId('backup-reminder')).toHaveCount(0);
    await startTraining(page);
    await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
    await page.getByRole('button', { name: 'Satz speichern' }).first().click();
    await expect(page.getByLabel(/^1 von \d+ Sätzen/)).toBeVisible();
    await page.getByRole('button', { name: 'Fertig', exact: true }).click();
    await expect(page.getByRole('heading', { name: /Geschafft|Starkes Training/ })).toBeVisible();
    await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  }
  // höchstens ein Hinweis: erst Gesundheitshinweis, nach „Verstanden“ die Sicherung
  await expect(page.getByTestId('backup-reminder')).toHaveCount(0);
  await page.getByRole('button', { name: 'Verstanden' }).click();
  await expect(page.getByTestId('backup-reminder')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Datei sichern' }).click();
  expect((await download).suggestedFilename()).toMatch(/^hoptrack-.*\.json$/);
  await expect(page.getByTestId('backup-reminder')).toHaveCount(0);
});

test('Pausen-Signal und Bildschirm anlassen: im Profil an- und ausschaltbar', async ({ page }) => {
  await setupNewUser(page);
  await page.getByRole('link', { name: 'Profil' }).click();
  for (const name of ['Signal am Ende der Pause', 'Bildschirm im Training anlassen']) {
    const sw = page.getByRole('switch', { name });
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    await sw.click();
    await expect(sw).toHaveAttribute('aria-checked', 'true');
  }
});
