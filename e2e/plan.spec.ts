import { expect, test } from '@playwright/test';
import { setupNewUser } from './helpers';

test('Plan bearbeiten: Übung antippen, Sets ändern, verschieben, tauschen ohne Doppel', async ({ page }) => {
  await setupNewUser(page);
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
  await page.getByRole('link', { name: /^Full Body A/ }).click();
  const dayA = page.getByRole('main');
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
  // übrig bleibt nur die Variante mit neutralem Griff, nicht der normale Latzug
  const cards = page.getByRole('dialog').getByRole('button', { name: 'Latzug', exact: true });
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText('neutraler Griff');
});

test('Neuer Plan: Vorschlag mit gemerkten Antworten, jede Angabe einzeln änderbar, alter Plan bleibt', async ({ page }) => {
  await setupNewUser(page);
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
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
  await expect(page.getByRole('main').getByRole('link', { name: 'Full Body 2 Tage' })).toBeVisible();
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
  await expect(page.getByRole('heading', { name: 'Mein Plan' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Diesen Plan nutzen' })).toBeVisible();
});

test('Plan-Tab: Übersicht mit Figur, Dauer und Bildern; Tag öffnet nur diesen Tag, Tabs wechseln direkt', async ({ page }) => {
  await setupNewUser(page);
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: 'Full Body', exact: true })).toBeVisible();
  // genau ein Weg zu den Übungen: der Tag selbst
  await expect(main.getByRole('link', { name: 'Bearbeiten' })).toHaveCount(0);
  const a = main.getByRole('link', { name: /^Full Body A Nächstes Training 7 Übungen · ca\. 60 min/ });
  await expect(a.getByRole('img').first()).toBeVisible();
  // sieben Übungen: fünf Bilder und „+2“
  await expect(a.getByText('+2')).toBeVisible();

  await a.click();
  const tab = (name: string) => page.getByRole('tab', { name, exact: true });
  await expect(tab('Full Body A')).toHaveAttribute('aria-selected', 'true');
  await expect(main.getByText('Beinpresse')).toBeVisible();
  await expect(main.getByText('Hip Thrust')).toHaveCount(0);
  await tab('Full Body B').click();
  await expect(tab('Full Body B')).toHaveAttribute('aria-selected', 'true');
  await expect(main.getByText('Hip Thrust')).toBeVisible();
  await expect(main.getByText('Beinpresse')).toHaveCount(0);
  // Tag nach vorn holen: Reihenfolge der Tabs ändert sich
  await page.getByRole('button', { name: 'Tag Full Body B bearbeiten' }).click();
  await page.getByRole('button', { name: 'Nach vorn' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tab')).toHaveText(['Full Body B', 'Full Body A']);
  // Zurück führt immer zur Übersicht, nicht durch die Tabs
  await page.getByRole('button', { name: 'Zurück' }).click();
  await expect(main.getByRole('heading', { name: 'Plan', level: 1 })).toBeVisible();
});

test('Plan-Tab: Figur antippen zeigt Sets je Muskel und nimmt eine Übung in den Plan auf', async ({ page }) => {
  await setupNewUser(page);
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
  await page.getByRole('button', { name: /Alle großen Muskeln dabei/ }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('heading', { name: 'Muskeln in deinem Plan' })).toBeVisible();
  await sheet.getByRole('button', { name: /^Unterer Rücken 0$/ }).click();
  await expect(sheet.getByRole('heading', { name: 'Unterer Rücken', exact: true })).toBeVisible();
  await sheet
    .getByRole('button', { name: /zum Plan hinzufügen$/ })
    .first()
    .click();
  await sheet.getByRole('button', { name: 'Full Body B', exact: true }).click();
  await expect(sheet.getByLabel('Hinzugefügt')).toBeVisible();
  await sheet.getByRole('button', { name: 'Alle Muskeln' }).click();
  await expect(sheet.getByRole('button', { name: /^Unterer Rücken 0$/ })).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Schließen' }).click();
  await expect(page.getByRole('link', { name: /^Full Body B 7 Übungen/ })).toBeVisible();
});

test('Plan-Tab: neuer Tag, Plan umbenennen und löschen, anderen Plan nutzen', async ({ page }) => {
  await setupNewUser(page);
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
  const main = page.getByRole('main');
  // neuer Tag führt direkt zur Übungsauswahl
  await page.getByRole('button', { name: '+ Tag' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Push', exact: true }).click();
  await page.getByRole('button', { name: 'Anlegen und Übungen wählen' }).click();
  await expect(page.getByRole('heading', { name: 'Übungen für Push' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tab', { name: 'Push' })).toHaveAttribute('aria-selected', 'true');
  await expect(main.getByText('Noch keine Übungen')).toBeVisible();
  await page.getByRole('button', { name: 'Zurück' }).click();
  await expect(main.getByText('3 Tage im Wechsel')).toBeVisible();

  await page.getByRole('button', { name: 'Plan bearbeiten' }).click();
  await expect(page.getByRole('button', { name: 'Plan teilen' })).toBeVisible();
  await page.getByRole('button', { name: 'Name ändern' }).click();
  await page.getByRole('dialog').getByRole('textbox').fill('Winterplan');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(main.getByRole('heading', { name: 'Winterplan' })).toBeVisible();

  // zweiter Plan: erst ansehen, dann nutzen
  await page.getByRole('button', { name: 'Neuer Plan' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Eigenen Plan erstellen' }).click();
  await page.getByRole('button', { name: 'Diesen Plan nutzen' }).click();
  await expect(main.getByRole('heading', { name: 'Mein Plan' })).toBeVisible();
  await expect(main.getByRole('link', { name: /^Winterplan/ })).toBeVisible();
  // aktiven Plan löschen: der andere bleibt
  await page.getByRole('button', { name: 'Plan bearbeiten' }).click();
  await page.getByRole('button', { name: 'Plan löschen' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Löschen', exact: true }).click();
  await expect(main.getByRole('heading', { name: 'Winterplan' })).toBeVisible();
  await expect(main.getByText('Mein Plan')).toHaveCount(0);
});
