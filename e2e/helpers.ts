import { expect, type Page } from '@playwright/test';

/** Neuer Nutzer: Rundgang überspringen, Gym anlegen, Plan einrichten – endet auf der Startseite */
export async function setupNewUser(page: Page, gym = 'Iron Gym Test', goal: RegExp = /Ich fange gerade an/) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Überspringen' }).click();
  await page.getByPlaceholder(/Studio oder Stadtteil/).fill(gym);
  await page.getByText('als neues Gym anlegen').click();
  await page.getByText('3× pro Woche').click();
  await page.getByText(goal).click();
  await expect(page.getByText('Dein Plan steht.')).toBeVisible();
  await page.getByRole('button', { name: /Passt so/ }).click();
  await expect(page.getByRole('button', { name: /starten/ })).toBeVisible();
}

/** Training des vorgeschlagenen Tages starten */
export async function startTraining(page: Page) {
  await page.getByRole('button', { name: /starten/ }).click();
  await expect(page.getByRole('button', { name: 'Beenden', exact: true })).toBeVisible();
}

/** Sichtbare Übungsnamen im Training (Überschriften der Karten) */
export async function exerciseNames(page: Page) {
  return (await page.locator('main h3, section h3').allInnerTexts()).map((t) => t.trim()).filter(Boolean);
}
