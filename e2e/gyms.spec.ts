import { expect, test, type Page } from '@playwright/test';
import { exerciseNames, saveSet, setupNewUser, startTraining } from './helpers';

/** Ein Set Beinpresse (10 kg) im ersten Gym, dann zweites Gym anlegen und dort Full Body A starten */
async function secondGym(page: Page, start = true) {
  await setupNewUser(page);
  // Gym 1: ein Set Beinpresse – das Gerät entsteht dabei
  await startTraining(page);
  const first = page.locator('section').first();
  await expect(first.getByText('Beinpresse')).toBeVisible();
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await saveSet(page);
  await expect(page.getByLabel(/^1 von \d+ Sets/)).toBeVisible();
  await page.getByRole('button', { name: 'Training beenden' }).click();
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

  // dort denselben Tag wählen und starten: ohne Zwischenfrage direkt ins Training
  await page.getByLabel('Gym wählen').selectOption({ label: 'McFit Test' });
  await page.getByLabel('Einheit wählen').selectOption({ label: 'Full Body A' });
  if (!start) return;
  await page.getByRole('button', { name: 'Training starten' }).click();
  await expect(page.getByRole('button', { name: 'Training beenden' })).toBeVisible();
}

test('Neues Gym: erstes Set als Test, danach passt das Gewicht; Machine Matching im Menü der Übung übernimmt das Gewicht', async ({ page }) => {
  await secondGym(page);
  const card = page.locator('section').first();
  await expect(card.getByTestId('origin')).toHaveText('Neues Gerät');
  await expect(card.getByRole('textbox', { name: 'Gewicht' })).toHaveValue('7,5');
  await expect(card).toContainText('So viele saubere Reps, wie du schaffst');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/neues-geraet.png` });

  // baugleich: im Menü matchen → dieselben Kilo wie dort
  const match = async (label: string) => {
    await card.getByRole('button', { name: 'Optionen' }).click();
    await page
      .getByRole('dialog')
      .getByLabel(/Machine Matching/)
      .selectOption({ label });
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/match-menu.png` });
    await page.getByRole('dialog').getByRole('button', { name: 'Schließen' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  };
  await match('Iron Gym Test');
  await expect(card.getByTestId('origin')).toHaveText('Matched · Iron Gym Test');
  await expect(card.getByRole('textbox', { name: 'Gewicht' })).toHaveValue('10');
  await expect(card.getByTestId('reps')).toHaveAttribute('data-value', '9');
  await match('Keine – eigenes Gerät');
  await expect(card.getByRole('textbox', { name: 'Gewicht' })).toHaveValue('7,5');

  // Testset leicht geschafft: das nächste Set ist schwerer, mit Grund
  await card.getByRole('textbox', { name: 'Gewicht' }).fill('40');
  await card.getByLabel('Reps eintippen').fill('18');
  await saveSet(page);
  await expect(page.getByLabel(/^1 von \d+ Sets/)).toBeVisible();
  await expect(card.getByRole('textbox', { name: 'Gewicht' })).toHaveValue('45');
  await expect(card).toContainText('18 Reps geschafft, weiter mit 45 kg.', { timeout: 15000 });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/nach-test.png` });
});

test('Neues Gym: „Frei starten“ – das Training wird zu einem Plantag, das neue Gym bekommt seine Liste', async ({ page }) => {
  await secondGym(page, false);
  // erstes Gym zeigt den Hinweis nicht, das neue schon
  const free = page.getByTestId('free-start');
  await expect(free).toContainText('Neu im McFit Test?');
  await page.getByLabel('Gym wählen').selectOption({ label: 'Iron Gym Test' });
  await expect(free).toHaveCount(0);
  await page.getByLabel('Gym wählen').selectOption({ label: 'McFit Test' });
  await free.getByRole('button', { name: 'Frei starten' }).click();
  // erst der Trainingsbildschirm: „Freies Training“ steht kurz auch noch auf der Startseite
  await expect(page.getByTestId('free-empty')).toBeVisible();
  await expect(page.getByText('Freies Training')).toBeVisible();
  // Gerät entdeckt → Übung hinzufügen, ein Set
  await page.getByRole('button', { name: '+ Übung' }).click();
  await page.getByRole('dialog').getByRole('tab', { name: 'Bizeps' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Hammercurl', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await saveSet(page);
  await expect(page.getByLabel(/^1 von \d+ Sets/)).toBeVisible();
  await page.getByRole('button', { name: 'Training beenden' }).click();
  // Zusammenfassung: Welcher Plantag war das? Kein vierter Tag, nur eine eigene Liste fürs neue Gym
  await expect(page.getByRole('heading', { name: 'Welches Training war das?' })).toBeVisible();
  await page.getByRole('radio', { name: 'Full Body A' }).click();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/frei-frage.png`, fullPage: true });
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByText(/^(Dein Full Body A im McFit Test steht|Als Full Body A gespeichert)$/)).toBeVisible();

  // Fortschritt nach Gym filtern: McFit zeigt nur Hammercurl, Iron Gym nur die Beinpresse
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await page.getByRole('link', { name: 'Fortschritt', exact: true }).click();
  await page
    .locator('#lifts-card')
    .getByRole('button', { name: /^Alle \d+$/ })
    .click();
  const gymFilter = page.getByLabel('Gym', { exact: true });
  await expect(gymFilter.locator('option')).toHaveText(['Alle Gyms', 'McFit Test', 'Iron Gym Test']);
  await expect(page.getByText('Hammercurl').first()).toBeVisible();
  await expect(page.getByText('Beinpresse').first()).toBeVisible();
  await gymFilter.selectOption({ label: 'McFit Test' });
  await expect(page.getByText('Beinpresse')).toHaveCount(0);
  await expect(page.getByText('Hammercurl').first()).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/progress-gym.png` });
  await gymFilter.selectOption({ label: 'Iron Gym Test' });
  await expect(page.getByText('Beinpresse').first()).toBeVisible();
  await expect(page.getByText('Hammercurl')).toHaveCount(0);
});

test('Unterwegs: Plan wie im zuletzt besuchten Gym – dort weggelassene Übungen kommen nicht dazu', async ({ page }) => {
  await secondGym(page);
  // im McFit die Beinpresse weglassen (bleibt für Iron Gym im Plan)
  const leg = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Beinpresse' }) });
  await leg.getByRole('button', { name: 'Optionen' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Aus dem Plan nehmen/ })
    .click();
  await page.getByRole('button', { name: /In McFit Test weglassen/ }).click();
  await expect(page.locator('main h3, section h3, main [data-testid="row-name"]').filter({ hasText: /^Beinpresse$/ })).toHaveCount(0);
  const mcfit = await exerciseNames(page);
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await saveSet(page);
  await expect(page.getByLabel(/^1 von \d+ Sets/)).toBeVisible();
  await page.getByRole('button', { name: 'Training beenden' }).click();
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

test('Freies Training im neuen Gym wird zu dessen Liste – kein vierter Plantag, das alte Gym bleibt gleich', async ({ page }) => {
  await secondGym(page, false);
  await page.getByTestId('free-start').getByRole('button', { name: 'Frei starten' }).click();
  await expect(page.getByTestId('free-empty')).toBeVisible();
  const done = [
    ['Bizeps', 'Hammercurl'],
    ['Brust', 'Liegestütze'],
    ['Bauch', 'Crunches'],
  ];
  for (const [i, [muscle, name]] of done.entries()) {
    await page.getByRole('button', { name: '+ Übung' }).click();
    await page.getByRole('dialog').getByRole('tab', { name: muscle, exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    await expect(page.getByRole('heading', { name, level: 3 })).toBeVisible();
    if (i === 0) for (let k = 0; k < 4; k++) await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
    await saveSet(page);
    await expect(page.getByRole('button', { name: /^Set 1: .*ändern$/ })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Training beenden' }).click();
  await expect(page.getByRole('heading', { name: 'Welches Training war das?' })).toBeVisible();
  await page.getByRole('radio', { name: 'Full Body A' }).click();
  await expect(page.getByText(/Das wird dein Full Body A im McFit Test: 3 Übungen/)).toBeVisible();
  if (process.env.SHOTS) await page.getByRole('radiogroup').scrollIntoViewIfNeeded();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/frei-frage.png` });
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByText('Dein Full Body A im McFit Test steht')).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/frei-fertig.png` });
  await page.getByRole('link', { name: 'Ansehen' }).click();
  // neues Gym: genau das Gemachte; Plan bleibt bei seinen Tagen
  const main = page.getByRole('main');
  await expect(page.getByRole('tab', { name: 'Full Body A' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tab')).toHaveCount(2);
  await expect(main.getByText(/^3 Übungen/)).toBeVisible();
  for (const [, name] of done) await expect(main.getByText(name, { exact: true })).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/frei-tag.png` });
  // altes Gym: unverändert
  await page.getByLabel('Plan für Gym').selectOption({ label: 'Iron Gym Test' });
  await expect(main.getByText('Beinpresse', { exact: true })).toBeVisible();
  await expect(main.getByText('Liegestütze', { exact: true })).toHaveCount(0);
});
