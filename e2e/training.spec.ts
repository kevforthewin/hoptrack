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

test('Aufklappen: anfangs nur die oberste Übung, weitere öffnen schließt die offene nicht', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  const zu = page.getByRole('button', { name: 'Zuklappen' });
  await expect(zu).toHaveCount(1);
  await page.getByRole('button', { name: /Latzug 3 ×/ }).click();
  await expect(zu).toHaveCount(2);
  await page.getByRole('button', { name: /Brustpresse 3 ×/ }).click();
  await expect(zu).toHaveCount(3);
  // oberste zuklappen – die anderen bleiben offen
  await zu.first().click();
  await expect(zu).toHaveCount(2);
});

test('nach dem letzten Satz klappt die Übung zu und die nächste auf; von Hand geöffnete bleiben offen', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await page.getByRole('button', { name: /Bauchmaschine 3 ×/ }).click();
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Satz speichern' }).first().click();
  await expect(page.getByText('3/18 Sätze')).toBeVisible();
  await expect(page.getByRole('button', { name: /Beinpresse.*3\/3/ })).toBeVisible();
  // jetzt offen: Brustpresse (automatisch) und Bauchmaschine (von Hand)
  await expect(page.getByRole('button', { name: 'Zuklappen' })).toHaveCount(2);
});

test('Pause-Timer und Übungsmenü sitzen unten am Bildschirm, auch nach Scrollen', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await page.getByRole('button', { name: 'Satz speichern' }).click();
  const timer = page.getByRole('timer');
  await expect(timer).toBeVisible();
  await page.mouse.wheel(0, 1500);
  await page.waitForTimeout(300);
  const vh = page.viewportSize()!.height;
  const t = (await timer.boundingBox())!;
  expect(t.y + t.height).toBeGreaterThan(vh - 60);
  // Beenden bleibt beim Scrollen erreichbar
  await expect(page.getByRole('button', { name: 'Beenden', exact: true })).toBeInViewport();
  // hängt direkt an body (Portal) – keine Eltern können „fixed“ verbiegen
  expect(await timer.evaluate((el) => el.parentElement?.parentElement === document.body)).toBe(true);

  await page.mouse.wheel(0, -1500);
  await page.locator('section').first().getByRole('button', { name: 'Optionen', exact: true }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();
  const s = (await sheet.boundingBox())!;
  expect(s.y).toBeGreaterThan(0);
  expect(Math.round(s.y + s.height)).toBeGreaterThanOrEqual(vh - 1);
});

test('Übung nach 2 Sätzen beenden: offene Sätze entfallen, nächste Übung öffnet', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  const first = page.locator('section').first();
  // Knopf ist von Anfang an da
  await expect(first.getByRole('button', { name: 'Übung beenden' })).toBeVisible();
  await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await page.getByRole('button', { name: 'Satz speichern' }).click();
  await page.getByRole('button', { name: 'Satz speichern' }).click();
  await expect(page.getByText('2/18 Sätze')).toBeVisible();
  await first.getByRole('button', { name: 'Übung beenden' }).click();
  await expect(page.getByText('2/17 Sätze')).toBeVisible();
  // nächste Übung ist offen
  await expect(page.getByText(/2\/2 Sätze/)).toBeVisible();
  await expect(page.locator('section').first().getByText('Satz 1', { exact: true })).toBeVisible();
});

/** Zeile von rechts nach links wischen */
async function swipeLeft(page: import('@playwright/test').Page, target: import('@playwright/test').Locator) {
  await target.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const b = (await target.boundingBox())!;
  const y = b.y + b.height / 2;
  await page.mouse.move(b.x + b.width - 10, y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(b.x + b.width - 10 - i * Math.max(25, b.width * 0.08), y);
  await page.mouse.up();
}

test('Übung beenden ohne Satz: heute weglassen, Rückgängig holt sie zurück', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await page.locator('section').first().getByRole('button', { name: 'Übung beenden' }).click();
  await expect(page.getByText('0/15 Sätze')).toBeVisible();
  await expect(page.getByText('Beinpresse heute weggelassen')).toBeVisible();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.getByText('0/18 Sätze')).toBeVisible();
});

test('Sätze lassen sich nicht einzeln wegwischen – nur die ganze Karte', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await expect(page.locator('section').first().locator('[data-swipe]')).toHaveCount(0);
});

test('ganze Übungskarte wegwischen: ohne Satz heute weglassen, Rückgängig holt sie zurück', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await expect(page.getByText('0/18 Sätze')).toBeVisible();
  // zugeklappte zweite Übung (Brustpresse) irgendwo auf der Karte wischen
  const card = page.getByRole('button', { name: /Brustpresse/ }).first();
  await swipeLeft(page, card);
  await expect(page.getByText('0/15 Sätze')).toBeVisible();
  await expect(page.getByText('Brustpresse heute weggelassen')).toBeVisible();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.getByText('0/18 Sätze')).toBeVisible();

  // angefangene Übung wischen → beendet
  await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await page.getByRole('button', { name: 'Satz speichern' }).click();
  await swipeLeft(page, page.locator('section').first().getByText('Beinpresse').first());
  await expect(page.getByText('1/16 Sätze')).toBeVisible();
});

test('Wisch-Hinweis: erste Übung wischt einmal kurz an, danach nie wieder', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  const shift = () => page.evaluate(() => document.querySelector<HTMLElement>('[data-swipe] > :nth-child(2)')?.style.transform ?? '');
  await expect.poll(shift, { timeout: 4000 }).toContain('translate3d(-');
  await expect.poll(shift, { timeout: 4000 }).toBe('');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Beenden', exact: true })).toBeVisible();
  await page.waitForTimeout(2500);
  expect(await shift()).toBe('');
});

test('Übung ohne offene Sätze (früher alle weggewischt) lässt sich trotzdem wegwischen', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await expect(page.getByText('0/18 Sätze')).toBeVisible();
  // Altbestand: alle 3 Sätze der Beinpresse waren weggewischt
  await page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((r) => {
      const q = indexedDB.open('gym-tracker-pro');
      q.onsuccess = () => r(q.result);
    });
    const all = (s: string) =>
      new Promise<any[]>((r) => {
        const q = db.transaction(s).objectStore(s).getAll();
        q.onsuccess = () => r(q.result);
      });
    const session = (await all('sessions')).find((x) => !x.finishedAt);
    const pde =
      (await all('planDayExercises')).find((p) => p.planDayId === session.planDayId && p.exerciseId === 'leg-press') ??
      (await all('planDayExercises')).filter((p) => p.planDayId === session.planDayId).sort((a, b) => a.order - b.order)[0];
    const tx = db.transaction('sessions', 'readwrite');
    tx.objectStore('sessions').put({ ...session, droppedSets: { [pde.id]: 3 }, updatedAt: Date.now() });
    await new Promise((r) => (tx.oncomplete = r));
  });
  await page.reload();
  await expect(page.getByText('0/15 Sätze')).toBeVisible();
  const card = page.getByText('Beinpresse').first();
  await swipeLeft(page, card);
  await expect(page.getByText('Beinpresse heute weggelassen')).toBeVisible();
});
