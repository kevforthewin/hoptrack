import { expect, type Page } from '@playwright/test';

/** Neuer Nutzer: Rundgang überspringen, Erstgespräch (neu · Muskeln · 3× · 1 h · Maschinen), Gym anlegen, Vorschlag (Full Body) – endet auf der Startseite */
export async function setupNewUser(page: Page, gym = 'Iron Gym Test') {
  await page.goto('/');
  await page.getByRole('button', { name: 'Überspringen' }).click();
  await answerSetup(page, gym);
  await expect(page.getByRole('radio', { name: /Full Body/ })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: 'Plan ansehen' }).click();
  await expect(page.getByText('Dein Plan steht.')).toBeVisible();
  await page.getByRole('button', { name: /Passt so/ }).click();
  await expect(page.getByRole('button', { name: 'Training starten' })).toBeVisible();
}

/** Fragen der Einrichtung beantworten – endet beim Vorschlag */
export async function answerSetup(page: Page, gym = 'Iron Gym Test', a: { experience?: RegExp; goal?: RegExp; days?: RegExp; time?: RegExp; gear?: RegExp } = {}) {
  await page.getByRole('button', { name: a.experience ?? /Ich bin neu/ }).click();
  await page.getByRole('button', { name: a.goal ?? /Muskeln aufbauen/ }).click();
  await page.getByRole('button', { name: a.days ?? /^3× pro Woche/ }).click();
  await page.getByRole('button', { name: a.time ?? /Etwa eine Stunde/ }).click();
  await page.getByRole('button', { name: a.gear ?? /^Maschinen/ }).click();
  await page.getByPlaceholder(/Studio oder Stadtteil/).fill(gym);
  await page.getByText('als neues Gym anlegen').click();
  await expect(page.getByRole('heading', { name: 'Unser Vorschlag für dich' })).toBeVisible();
}

/** Training des vorgeschlagenen Tages starten */
export async function startTraining(page: Page) {
  await page.getByRole('button', { name: 'Training starten' }).click();
  await expect(page.getByRole('button', { name: 'Training beenden' })).toBeVisible();
}

/** Set speichern, vorher auf Wunsch andere Reps antippen (ohne Angabe: das Ziel) */
export async function saveSet(page: Page, reps?: number) {
  const save = page.getByTestId('save-set');
  // direkt nach dem letzten Set kurz gesperrt (Doppeltipp)
  await expect(save).toBeEnabled();
  if (reps)
    await page
      .getByTestId('reps')
      .getByRole('button', { name: `${reps} Reps`, exact: true })
      .click();
  await save.click();
}

/** Sichtbare Übungsnamen im Training (aktuelle Karte, dann „Danach“) */
export async function exerciseNames(page: Page) {
  return (await page.locator('main h3, section h3, main [data-testid="row-name"]').allInnerTexts()).map((t) => t.trim()).filter(Boolean);
}
