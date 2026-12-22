import { expect, test } from '@playwright/test';
import { setupNewUser, startTraining } from './helpers';

test('neuer Nutzer: einrichten, ersten Set eintragen, Training beenden', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  // 7 Übungen × 3 Sets (1 h) – keine Übung doppelt
  await expect(page.getByLabel('0 von 21 Sets')).toBeVisible();

  // Gewicht mit + hochtippen: Gerätestufe (2,5 kg), nicht in Mini-Schritten
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await expect(page.getByRole('textbox', { name: 'Gewicht' })).toHaveValue('10');
  await page.getByRole('button', { name: 'Set speichern' }).click();
  await expect(page.getByLabel('1 von 21 Sets')).toBeVisible();

  // nächstes Set übernimmt Gewicht und Reps
  await page.getByRole('button', { name: 'Set speichern' }).click();
  await expect(page.getByLabel('2 von 21 Sets')).toBeVisible();

  // „Fertig“ führt ohne Rückfrage zur Zusammenfassung; offene Sets: „Weiter trainieren“ als Rückweg
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await expect(page.getByTestId('open-sets')).toContainText('Noch 19 Sets offen');
  await page.getByRole('button', { name: 'Weiter trainieren' }).click();
  await expect(page.getByRole('button', { name: 'Set speichern' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Geschafft|Starkes Training|Zusammenfassung/ })).toBeVisible();
  await expect(page.getByText('10 kg × 8').first()).toBeVisible();
  // Zusammenfassung: Dauer · Sets · PRs – keine Tonnen
  await expect(page.getByText('Dauer', { exact: true })).toBeVisible();
  await expect(page.getByText('PRs', { exact: true })).toBeVisible();
  await expect(page.getByText('Gewicht bewegt')).toHaveCount(0);
  // trainierte Muskeln als Figur von vorne und hinten (eingefärbt, sobald die Bilder geladen sind)
  const map = page.getByRole('region', { name: 'Trainierte Muskeln' }).getByTestId('muscle-map');
  await expect(map).toHaveAttribute('data-primary', /\S/);
  await expect(map.locator('canvas[data-ready="1"]')).toHaveCount(2);
  // Farbstärke nach Sätzen im Training: Erklärung und Skala hinter ⓘ
  await expect(page.getByLabel('Farbskala')).toHaveCount(0);
  await page.getByRole('button', { name: 'Info: Trainierte Muskeln' }).click();
  await expect(page.getByRole('dialog').getByLabel('Farbskala')).toContainText('7+ Sets');
  await page.getByRole('dialog').getByRole('button', { name: 'Schließen' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/summary-muscles.png`, fullPage: true });

  // Teilen ohne Feed: Story-Bild (1080 × 1920) als Vorschau, dann Teilen bzw. Speichern
  await page.getByRole('button', { name: 'Training teilen' }).click();
  const preview = page.getByTestId('share-preview');
  await expect(preview).toBeVisible();
  expect(await preview.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([1080, 1920]);
  const download = page.waitForEvent('download');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^(Teilen|Bild speichern)$/ })
    .click();
  expect((await download).suggestedFilename()).toMatch(/^hoptrack-.+\.png$/);
  if (process.env.SHOTS) await (await download).saveAs(`${process.env.SHOTS}/share-card.png`);
});

test('Übung gibt es im Gym nicht: ersetzen, für das Gym merken, im Plan sichtbar, zurücksetzen', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  const first = page.locator('section').first();
  await expect(first.getByText('Beinpresse')).toBeVisible();

  // direkt auf der Karte – Gerät ist hier noch unbekannt
  await first.getByRole('button', { name: 'Gibt’s hier nicht? Ersatz wählen' }).click();
  await expect(page.getByRole('dialog', { name: 'Statt Beinpresse' })).toBeVisible();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Hackenschmidt/ })
    .click();
  await expect(first.getByText('Hackenschmidt')).toBeVisible();
  await expect(page.getByLabel('0 von 21 Sets')).toBeVisible();
  // auch über die Geräteauswahl erreichbar
  await first.getByRole('button', { name: /Gerät wählen/ }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: /Gibt’s hier nicht – andere Übung/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });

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

test('Übungsmenü: nur Andere Übung, Technik, Verlauf', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await page.locator('section').first().getByRole('button', { name: 'Optionen' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('button', { name: 'Andere Übung' })).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Technik' })).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Verlauf' })).toBeVisible();
  for (const gone of ['Gerät wechseln', 'Gerät benennen', 'Nach oben', 'Nach unten', 'Nur heute']) await expect(sheet.getByRole('button', { name: gone })).toHaveCount(0);
});

test('Fertig mit offenen Sets: ohne Rückfrage zur Zusammenfassung, „Weiter trainieren“ zurück; Löschen am Listenende', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  // unter der Liste nur „+ Übung“ – Cardio steckt in der Auswahl
  await expect(page.getByRole('button', { name: '+ Cardio' })).toHaveCount(0);
  await page.getByRole('button', { name: '+ Übung' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: /Cardio/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });

  await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await page.getByRole('button', { name: 'Set speichern' }).click();
  await expect(page.getByLabel(/^1 von \d+ Sets/)).toBeVisible();
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await expect(page.getByTestId('open-sets')).toContainText('Noch 20 Sets offen.');
  await expect(page.getByRole('heading', { name: 'Zusammenfassung' })).toBeVisible();
  await page.getByRole('button', { name: 'Weiter trainieren' }).click();
  await expect(page.getByLabel('1 von 21 Sets')).toBeVisible();
  // läuft wieder: Rest Timer/Fertig wie vorher, Löschen steht immer unter der Liste
  await page.getByRole('button', { name: 'Training löschen' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
  await expect(page.getByRole('button', { name: 'Training starten' })).toBeVisible();
  await page.getByRole('link', { name: 'Fortschritt' }).click();
  await page.getByRole('button', { name: 'Verlauf' }).click();
  await expect(page.getByText('Keine Trainings in diesem Monat.')).toBeVisible();
});

test('Verlauf: Training bearbeiten, löschen und per Wischen löschen', async ({ page }) => {
  await setupNewUser(page);
  const train = async () => {
    await startTraining(page);
    await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
    await page.getByRole('button', { name: 'Set speichern' }).first().click();
    await expect(page.getByLabel(/^1 von \d+ Sets/)).toBeVisible();
    await page.getByRole('button', { name: 'Fertig', exact: true }).click();
    await expect(page.getByRole('heading', { name: /Geschafft|Starkes Training|Zusammenfassung/ })).toBeVisible();
    await page.getByRole('button', { name: 'Fertig', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Training starten' })).toBeVisible();
  };
  await train();
  await train();
  await page.getByRole('link', { name: 'Fortschritt' }).click();
  await page.getByRole('button', { name: 'Verlauf' }).click();
  const rows = page.locator('main a[href*="/summary"]');
  await expect(rows).toHaveCount(2);

  // antippen → Zusammenfassung → Bearbeiten: Set nachtragen, zurück
  await rows.first().click();
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await expect(page.getByRole('button', { name: 'Training löschen' })).toBeVisible();
  await page.getByRole('button', { name: 'Set speichern' }).first().click();
  await page.getByRole('button', { name: 'Zurück' }).first().click();
  await expect(page.getByRole('button', { name: 'Bearbeiten' })).toBeVisible();

  // in der Zusammenfassung löschen → zurück im Verlauf
  await page.getByRole('button', { name: 'Training löschen' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
  await expect(page.getByRole('button', { name: 'Verlauf' })).toBeVisible();
  await expect(rows).toHaveCount(1);

  // nach links wischen → Rückfrage → weg
  await swipeLeft(page, rows.first());
  await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
  await expect(rows).toHaveCount(0);
  await expect(page.getByText('Keine Trainings in diesem Monat.')).toBeVisible();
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

test('nach dem letzten Set klappt die Übung zu und die nächste auf; von Hand geöffnete bleiben offen', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await page.getByRole('button', { name: /Bauchmaschine 3 ×/ }).click();
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Set speichern' }).first().click();
  await expect(page.getByLabel('3 von 21 Sets')).toBeVisible();
  await expect(page.getByRole('button', { name: /Beinpresse.*3\/3/ })).toBeVisible();
  // jetzt offen: Brustpresse (automatisch) und Bauchmaschine (von Hand)
  await expect(page.getByRole('button', { name: 'Zuklappen' })).toHaveCount(2);
});

test('Pause-Timer und Übungsmenü sitzen unten am Bildschirm, auch nach Scrollen', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await page.getByRole('button', { name: 'Set speichern' }).click();
  const timer = page.getByRole('timer');
  await expect(timer).toBeVisible();
  // Beinpresse ist Compound: eine Minute länger als die eingestellten 1:30
  await expect(timer).toContainText('Compound');
  await expect(timer).toContainText(/2:[0-5]\d/);
  await page.mouse.wheel(0, 1500);
  await page.waitForTimeout(300);
  const vh = page.viewportSize()!.height;
  const t = (await timer.boundingBox())!;
  expect(t.y + t.height).toBeGreaterThan(vh - 60);
  // Fertig bleibt beim Scrollen erreichbar
  await expect(page.getByRole('button', { name: 'Fertig', exact: true })).toBeInViewport();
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

test('Übung nach 2 Sets beenden: offene Sets entfallen, nächste Übung öffnet', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  const first = page.locator('section').first();
  // Knopf ist von Anfang an da
  await expect(first.getByRole('button', { name: 'Übung beenden' })).toBeVisible();
  await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await page.getByRole('button', { name: 'Set speichern' }).click();
  await page.getByRole('button', { name: 'Set speichern' }).click();
  await expect(page.getByLabel('2 von 21 Sets')).toBeVisible();
  await first.getByRole('button', { name: 'Übung beenden' }).click();
  await expect(page.getByLabel('2 von 20 Sets')).toBeVisible();
  // nächste Übung ist offen
  await expect(page.getByText(/2\/2 Sets/)).toBeVisible();
  await expect(page.locator('section').first().getByText('Set 1', { exact: true })).toBeVisible();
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

test('Übung beenden ohne Set: heute weglassen, Rückgängig holt sie zurück', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await page.locator('section').first().getByRole('button', { name: 'Übung beenden' }).click();
  await expect(page.getByLabel('0 von 18 Sets')).toBeVisible();
  await expect(page.getByText('Beinpresse heute weggelassen')).toBeVisible();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.getByLabel('0 von 21 Sets')).toBeVisible();
});

test('Sets lassen sich nicht einzeln wegwischen – nur die ganze Karte', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await expect(page.locator('section').first().locator('[data-swipe]')).toHaveCount(0);
});

test('ganze Übungskarte wegwischen: ohne Set heute weglassen, Rückgängig holt sie zurück', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await expect(page.getByLabel('0 von 21 Sets')).toBeVisible();
  // zugeklappte zweite Übung (Brustpresse) irgendwo auf der Karte wischen
  const card = page.getByRole('button', { name: /Brustpresse/ }).first();
  await swipeLeft(page, card);
  await expect(page.getByLabel('0 von 18 Sets')).toBeVisible();
  await expect(page.getByText('Brustpresse heute weggelassen')).toBeVisible();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.getByLabel('0 von 21 Sets')).toBeVisible();

  // angefangene Übung wischen → beendet
  await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await page.getByRole('button', { name: 'Set speichern' }).click();
  await swipeLeft(page, page.locator('section').first().getByText('Beinpresse').first());
  await expect(page.getByLabel('1 von 19 Sets')).toBeVisible();
});

test('Wisch-Hinweis: erste Übung wischt einmal kurz an, danach nie wieder', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  const shift = () => page.evaluate(() => document.querySelector<HTMLElement>('[data-swipe] > :nth-child(2)')?.style.transform ?? '');
  await expect.poll(shift, { timeout: 4000 }).toContain('translate3d(-');
  await expect.poll(shift, { timeout: 4000 }).toBe('');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Fertig', exact: true })).toBeVisible();
  await page.waitForTimeout(2500);
  expect(await shift()).toBe('');
});

test('alte weggewischte Sets (Altbestand) zählen wieder voll, Karte lässt sich wegwischen', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await expect(page.getByLabel('0 von 21 Sets')).toBeVisible();
  // Altbestand: alle 3 Sets der Beinpresse waren weggewischt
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
  // Altbestand wird ignoriert: wieder alle 18 Sets
  await expect(page.getByLabel('0 von 21 Sets')).toBeVisible();
  const card = page.getByText('Beinpresse').first();
  await swipeLeft(page, card);
  await expect(page.getByText('Beinpresse heute weggelassen')).toBeVisible();
});

test('Technik als Videoschleife (Brustpresse): spielt ab, 3D bleibt als Reiter', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await page.getByRole('button', { name: '+ Übung' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('tab', { name: 'Brust' }).click();
  await sheet.getByRole('button', { name: 'Technik: Brustpresse', exact: true }).click();
  const video = page.getByRole('dialog', { name: 'Brustpresse' }).locator('video');
  await expect(video).toHaveAttribute('src', /technik-video\/press\.mp4$/);
  // läuft wirklich (Datei geladen, Zeit schreitet voran)
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 10000 }).toBeGreaterThan(0.2);
  await expect(page.getByText(/Ecorche/)).toBeVisible();
  // nur diese zwei Reiter (keine gezeichneten Ansichten „Seite/vorne/hinten“)
  const dialog = page.getByRole('dialog', { name: 'Brustpresse' });
  await expect(dialog.getByRole('button', { name: /^(Animation|3D|Seite|vorne|hinten)$/ })).toHaveText(['Animation', '3D']);
  await dialog.getByRole('button', { name: '3D', exact: true }).click();
  await expect(video).toHaveCount(0);
  await expect(dialog.getByRole('img', { name: /3D-Animation/ }).locator('canvas')).toBeVisible();
});

test('Technik als MoveKit-Clip (Klimmzüge): spielt ab, ohne Figur-Lizenzzeile', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await page.getByRole('button', { name: '+ Übung' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('tab', { name: 'Rücken' }).click();
  await sheet.getByRole('button', { name: 'Technik: Klimmzüge', exact: true }).click();
  const video = page.getByRole('dialog', { name: 'Klimmzüge' }).locator('video');
  await expect(video).toHaveAttribute('src', /technik-video\/movekit\/pull-ups\.mp4$/);
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 10000 }).toBeGreaterThan(0.2);
  await expect(page.getByText('Rot: trainierte Muskeln')).toBeVisible();
  await expect(page.getByText(/Ecorche/)).toHaveCount(0);
});

test('+ Übung: Muskel-Kacheln und Übungskarten, antippen fügt hinzu, „?“ zeigt Technik', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await page.getByRole('button', { name: '+ Übung' }).click();
  const sheet = page.getByRole('dialog');
  // Muskelleiste: Bizeps wählen
  await sheet.getByRole('tab', { name: 'Bizeps' }).click();
  await expect(sheet.getByRole('tab', { name: 'Bizeps' })).toHaveAttribute('aria-selected', 'true');
  // Technik über „?“ – Karte bleibt unberührt
  const card = sheet.getByRole('button', { name: 'Hammercurl', exact: true });
  await expect(card).toBeVisible();
  await sheet.getByRole('button', { name: 'Technik: Hammercurl', exact: true }).click();
  await expect(page.getByText('Orientierung, keine Trainerberatung', { exact: false })).toBeVisible();
  // ohne Videoschleife: direkt die 3D-Figur, keine Reiter
  await expect(page.getByRole('img', { name: /3D-Animation/ }).locator('canvas')).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Hammercurl' }).getByRole('button', { name: /^(3D|Seite|vorne|hinten)$/ })).toHaveCount(0);
  // eigene Tipps zur Übung
  await expect(page.getByRole('heading', { name: 'Tipps' })).toBeVisible();
  await expect(page.getByText('Daumen zeigen die ganze Zeit nach oben.')).toBeVisible();
  // Muskelkarte: Bizeps ist Ziel
  const map = page.getByTestId('muscle-map');
  await expect(map).toHaveAttribute('data-primary', 'Bizeps');
  await expect(map.locator('canvas[data-ready="1"]')).toHaveCount(2);
  if (process.env.SHOTS) await map.locator('xpath=..').screenshot({ path: `${process.env.SHOTS}/technik-muscles.png` });
  // Escape schließt nur die Technik, die Auswahl bleibt offen
  await page.keyboard.press('Escape');
  await expect(page.getByText('Orientierung, keine Trainerberatung', { exact: false })).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Bizeps' })).toBeVisible();
  // Karte antippen → Übung ist im Training
  await page.getByRole('dialog').getByRole('button', { name: 'Hammercurl', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  await expect(page.locator('main h3, section h3').filter({ hasText: 'Hammercurl' })).toHaveCount(1);
});
