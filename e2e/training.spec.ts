import { expect, test } from '@playwright/test';
import { saveSet, setupNewUser, startTraining } from './helpers';

test('neuer Nutzer: einrichten, ersten Set eintragen, Training beenden', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  // 7 Übungen (1 h): große Muskeln 3 Sets, kleine 2 – keine Übung doppelt
  await expect(page.getByLabel('0 von 18 Sets')).toBeVisible();

  // Gewicht mit + hochtippen: Gerätestufe (2,5 kg), nicht in Mini-Schritten
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await expect(page.getByRole('textbox', { name: 'Gewicht' })).toHaveValue('10');
  await saveSet(page);
  await expect(page.getByLabel('1 von 18 Sets')).toBeVisible();

  // nächstes Set übernimmt Gewicht und Reps
  await saveSet(page);
  await expect(page.getByLabel('2 von 18 Sets')).toBeVisible();

  // „Training beenden“ führt ohne Rückfrage zur Zusammenfassung; offene Sets: „Weiter trainieren“ als Rückweg
  await page.getByRole('button', { name: 'Training beenden' }).click();
  await expect(page.getByTestId('open-sets')).toContainText('Noch 16 Sets offen');
  await page.getByRole('button', { name: 'Weiter trainieren' }).click();
  await expect(page.getByTestId('reps')).toBeVisible();
  await page.getByRole('button', { name: 'Training beenden' }).click();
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
  await expect(page.getByLabel('0 von 18 Sets')).toBeVisible();
  // auch über die Geräteauswahl erreichbar
  await first.getByRole('button', { name: /Gerät wählen/ }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: /Gibt’s hier nicht – andere Übung/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });

  // im Plan steht der Ersatz an derselben Stelle
  await page.getByRole('button', { name: 'Zurück' }).click();
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
  await page.getByRole('link', { name: /^Full Body A/ }).click();
  const swapped = page.getByRole('button', { name: /^Hackenschmidt.* bearbeiten$/ });
  await expect(swapped).toBeVisible();
  await expect(page.getByRole('button', { name: 'Beinpresse bearbeiten' })).toHaveCount(0);

  // zurücksetzen wie jeden Tausch
  await swapped.click();
  await page.getByRole('button', { name: 'Andere Übung wählen' }).click();
  await page.getByPlaceholder(/Übung suchen/).fill('Beinpresse');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Beinpresse$/ })
    .first()
    .click();
  await expect(page.getByRole('button', { name: 'Beinpresse bearbeiten' })).toBeVisible();
  await expect(swapped).toHaveCount(0);
});

test('Übungsmenü: Andere Übung, Technik, Verlauf, Heute weglassen', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await page.locator('section').first().getByRole('button', { name: 'Optionen' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('button', { name: 'Andere Übung' })).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Technik' })).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Verlauf' })).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Heute weglassen' })).toBeVisible();
  // Ziel und Vergleich stehen hier statt auf der Karte
  await expect(sheet.getByText('Ziel:')).toBeVisible();
  for (const gone of ['Gerät wechseln', 'Gerät benennen', 'Nach oben', 'Nach unten', 'Nur heute']) await expect(sheet.getByRole('button', { name: gone })).toHaveCount(0);
});

test('Training beenden mit offenen Sets: ohne Rückfrage zur Zusammenfassung, „Weiter trainieren“ zurück; Löschen am Listenende', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  // unter der Liste nur „+ Übung“ – Cardio steckt in der Auswahl
  await expect(page.getByRole('button', { name: '+ Cardio' })).toHaveCount(0);
  await page.getByRole('button', { name: '+ Übung' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: /Cardio/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });

  await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await saveSet(page);
  await expect(page.getByLabel(/^1 von \d+ Sets/)).toBeVisible();
  await page.getByRole('button', { name: 'Training beenden' }).click();
  await expect(page.getByTestId('open-sets')).toContainText('Noch 17 Sets offen.');
  await expect(page.getByRole('heading', { name: 'Zusammenfassung' })).toBeVisible();
  await page.getByRole('button', { name: 'Weiter trainieren' }).click();
  await expect(page.getByLabel('1 von 18 Sets')).toBeVisible();
  // läuft wieder: Rest Timer/Fertig wie vorher, Löschen steht immer unter der Liste
  await page.getByRole('button', { name: 'Training löschen' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
  await expect(page.getByRole('button', { name: 'Training starten' })).toBeVisible();
  await page.getByRole('link', { name: 'Fortschritt' }).click();
  await page.getByRole('button', { name: 'Trainings', exact: true }).click();
  await expect(page.getByText('Keine Trainings in diesem Monat.')).toBeVisible();
});

test('Verlauf: Training bearbeiten, löschen und per Wischen löschen', async ({ page }) => {
  await setupNewUser(page);
  const train = async () => {
    await startTraining(page);
    await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
    await saveSet(page);
    await expect(page.getByLabel(/^1 von \d+ Sets/)).toBeVisible();
    await page.getByRole('button', { name: 'Training beenden' }).click();
    await expect(page.getByRole('heading', { name: /Geschafft|Starkes Training|Zusammenfassung/ })).toBeVisible();
    await page.getByRole('button', { name: 'Fertig', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Training starten' })).toBeVisible();
  };
  await train();
  await train();
  await page.getByRole('link', { name: 'Fortschritt' }).click();
  await page.getByRole('button', { name: 'Trainings', exact: true }).click();
  const rows = page.locator('main a[href*="/summary"]');
  await expect(rows).toHaveCount(2);

  // antippen → Zusammenfassung → Bearbeiten: Set nachtragen, zurück
  await rows.first().click();
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await expect(page.getByRole('button', { name: 'Training löschen' })).toBeVisible();
  await saveSet(page);
  await page.getByRole('button', { name: 'Zurück' }).first().click();
  await expect(page.getByRole('button', { name: 'Bearbeiten' })).toBeVisible();

  // in der Zusammenfassung löschen → zurück im Verlauf
  await page.getByRole('button', { name: 'Training löschen' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
  await expect(page.getByRole('button', { name: 'Trainings', exact: true })).toBeVisible();
  await expect(rows).toHaveCount(1);

  // nach links wischen → Rückfrage → weg
  await swipeLeft(page, rows.first());
  await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
  await expect(rows).toHaveCount(0);
  await expect(page.getByText('Keine Trainings in diesem Monat.')).toBeVisible();
});

test('immer genau eine Übung: antippen unter „Danach“ wechselt, die andere bleibt in der Liste', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await expect(page.locator('main section h3')).toHaveText(['Beinpresse']);
  await expect(page.getByTestId('muscle-shot').first()).toHaveAttribute('data-muscle', 'quadrizeps');
  await page.getByRole('button', { name: /Latzug.*3 ×/ }).click();
  await expect(page.locator('main section h3')).toHaveText(['Latzug']);
  await expect(page.getByRole('button', { name: /Beinpresse.*3 ×/ })).toBeVisible();
});

test('nach dem letzten Set ist die nächste Übung dran; „Alle Übungen“ führt zurück zur fertigen', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Gewicht erhöhen' }).click();
  for (let i = 1; i <= 3; i++) {
    await saveSet(page);
    await expect(page.getByLabel(`${i} von 18 Sets`)).toBeVisible();
  }
  const title = page.locator('main section h3');
  await expect(title).toHaveText(['Brustpresse']);
  // Bestätigung nennt die vorige Übung
  await expect(page.getByText(/^Beinpresse: 10\s×\s8$/)).toBeVisible();
  await page.getByRole('button', { name: 'Alle Übungen' }).click();
  const sheet = page.getByRole('dialog', { name: 'Alle Übungen' });
  await expect(sheet.getByRole('button', { name: /Brustpresse.*Jetzt/ })).toBeVisible();
  await sheet.getByRole('button', { name: /Beinpresse.*3\/3 Sets/ }).click();
  await sheet.waitFor({ state: 'detached' });
  await expect(title).toHaveText(['Beinpresse']);
  // Set 2 ändern: danach geht es mit der offenen Übung weiter, die Zahl der Sets bleibt
  await page.getByRole('button', { name: /^Set 2:/ }).click();
  await page.getByRole('button', { name: '11 Reps', exact: true }).click();
  await page.getByRole('button', { name: 'Änderung speichern' }).click();
  await expect(title).toHaveText(['Brustpresse']);
  await expect(page.getByLabel('3 von 18 Sets')).toBeVisible();
  await page.getByRole('button', { name: 'Alle Übungen' }).click();
  await expect(sheet.getByRole('button', { name: /Beinpresse.*10 kg × 11/ })).toBeVisible();
});

test('Set speichern: Doppeltipp speichert nur eins, Rückgängig nimmt es zurück, „+“ gibt ein Set mehr', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  const card = page.locator('section').first();
  // ohne Gewicht wird nichts gespeichert, das Eingabefeld geht auf
  await card.getByRole('button', { name: 'Set 1 speichern' }).click();
  await expect(card.getByRole('textbox', { name: 'Gewicht' })).toBeFocused();
  await page.keyboard.type('42,5');
  await card.getByRole('button', { name: '9 Reps', exact: true }).click();
  await expect(page.getByLabel('0 von 18 Sets')).toBeVisible();
  await card.getByTestId('save-set').dblclick();
  await expect(page.getByLabel('1 von 18 Sets')).toBeVisible();
  await page.waitForTimeout(800);
  await expect(page.getByLabel('1 von 18 Sets')).toBeVisible();
  await expect(card.getByRole('button', { name: /^Set 1: 42,5\s×\s9/ })).toBeVisible();
  // nächstes Set übernimmt Gewicht und Reps
  await expect(card.getByRole('textbox', { name: 'Gewicht' })).toHaveValue('42,5');
  await expect(card.getByTestId('reps')).toHaveAttribute('data-value', '9');
  await expect(card.getByRole('button', { name: 'Set 2 speichern' })).toBeVisible();
  await card.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.getByLabel('0 von 18 Sets')).toBeVisible();
  await card.getByRole('button', { name: 'Set hinzufügen' }).click();
  await expect(page.getByLabel('0 von 19 Sets')).toBeVisible();
  await expect(card.getByRole('button', { name: 'Set 4', exact: true })).toBeVisible();
});

test('Gewicht und Reps einstellen: Schrittweite an −/+, Reps wischen oder eintippen, erst der Knopf speichert', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  const card = page.locator('section').first();
  const dial = card.getByTestId('reps');
  await expect(card.getByRole('button', { name: 'Gewicht erhöhen' })).toHaveText('2,5');
  await card.getByRole('button', { name: 'Gewicht erhöhen' }).click();
  await expect(dial).toHaveAttribute('data-value', '8');
  // der eingestellte Wert steht in der Mitte, auch nachdem die Leiste dorthin geglitten ist
  const offCenter = async (n: number) => {
    const [d, b] = [(await dial.boundingBox())!, (await dial.getByRole('button', { name: `${n} Reps`, exact: true }).boundingBox())!];
    return Math.abs(b.x + b.width / 2 - d.x - d.width / 2);
  };
  expect(await offCenter(8)).toBeLessThan(2);
  await dial.getByRole('button', { name: '6 Reps', exact: true }).click();
  await expect(dial).toHaveAttribute('data-value', '6');
  await expect.poll(() => offCenter(6)).toBeLessThan(2);
  await expect(dial).toHaveAttribute('data-value', '6');
  // wischen: der Wert folgt der Mitte
  await dial.hover();
  await page.mouse.wheel((await dial.boundingBox())!.width / 5, 0);
  await expect(dial).toHaveAttribute('data-value', '7');
  await expect.poll(() => offCenter(7)).toBeLessThan(2);
  // graues Feld antippen: eintippen, auch über das Ende der Leiste hinaus
  await dial.getByRole('button', { name: '7 Reps', exact: true }).click();
  await expect(card.getByRole('textbox', { name: 'Reps eintippen' })).toBeFocused();
  await page.keyboard.type('60');
  await page.keyboard.press('Enter');
  await expect(dial).toHaveAttribute('data-value', '60');
  await expect.poll(() => offCenter(60)).toBeLessThan(2);
  await expect(page.getByLabel('0 von 18 Sets')).toBeVisible();
  await card.getByRole('button', { name: 'Set 1 speichern' }).click();
  await expect(card.getByRole('button', { name: /^Set 1: 2,5\s×\s60/ })).toHaveText(/2,5\s×\s60/);
});

test('Set-Optionen: Warm-up zählt nicht mit, Löschen entfernt es', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await page.getByRole('button', { name: 'Gewicht erhöhen' }).click();
  await saveSet(page);
  await expect(page.getByLabel('1 von 18 Sets')).toBeVisible();
  await page.getByRole('button', { name: /^Set 1:/ }).click();
  await page.getByRole('button', { name: 'Set 1 Optionen' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Aufwärmen/ })
    .click();
  await expect(page.getByLabel('0 von 18 Sets')).toBeVisible();
  await page.getByRole('button', { name: /^Warm-up:/ }).click();
  await page.getByRole('button', { name: 'Warm-up Optionen' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Set löschen' }).click();
  await expect(page.getByRole('button', { name: /^Warm-up:/ })).toHaveCount(0);
});

test('einseitige Übung: Links und Rechts wechseln sich ab', async ({ page }) => {
  await setupNewUser(page);
  // einseitige Übungen entstehen aus älteren Links/Rechts-Paaren
  await page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((r) => {
      const q = indexedDB.open('gym-tracker-pro');
      q.onsuccess = () => r(q.result);
    });
    const tx = db.transaction('exercises', 'readwrite');
    const store = tx.objectStore('exercises');
    const q = store.get('leg-press');
    q.onsuccess = () => store.put({ ...q.result, unilateral: true, updatedAt: Date.now() });
    await new Promise((r) => (tx.oncomplete = r));
  });
  await page.reload();
  await startTraining(page);
  await expect(page.getByLabel('0 von 21 Sets')).toBeVisible();
  const tab = (n: string) => page.getByRole('tab', { name: new RegExp(n) });
  await expect(tab('Links')).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'Gewicht erhöhen' }).click();
  await saveSet(page);
  await expect(tab('Rechts')).toHaveAttribute('aria-selected', 'true');
  await expect(tab('Links')).toContainText('1/3');
  await page.getByRole('button', { name: 'Gewicht erhöhen' }).click();
  await saveSet(page);
  await expect(tab('Links')).toHaveAttribute('aria-selected', 'true');
  await expect(tab('Rechts')).toContainText('1/3');
});

test('Gewicht und Reps liegen bei jeder Übung auf derselben Höhe', async ({ page }) => {
  await setupNewUser(page);
  await page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((r) => {
      const q = indexedDB.open('gym-tracker-pro');
      q.onsuccess = () => r(q.result);
    });
    const tx = db.transaction('exercises', 'readwrite');
    const store = tx.objectStore('exercises');
    const change = (id: string, v: object) => {
      const q = store.get(id);
      q.onsuccess = () => store.put({ ...q.result, ...v, updatedAt: Date.now() });
    };
    change('leg-curl-seated', { name: 'Beinbeuger sitzend an der Maschine (einseitig)', unilateral: true });
    change('lat-pulldown', { name: 'Latzug mit breitem Griff zur Brust im Untergriff (Kabel)' });
    // Langhantel: Scheibenrechner
    change('chest-press', { name: 'Bankdrücken (Langhantel)', freeWeight: true });
    await new Promise((r) => (tx.oncomplete = r));
  });
  await page.reload();
  await startTraining(page);
  const height = () =>
    page.evaluate(() => {
      const y = (q: string) => document.querySelector(q)!.getBoundingClientRect().y;
      return Math.round(y('main section [data-testid="reps"]') - y('main section'));
    });
  await page.getByRole('button', { name: 'Gewicht erhöhen' }).click();
  const base = await height();
  for (const name of [/^Bankdrücken/, /^Latzug/, /^Beinbeuger/]) {
    await page.getByRole('button', { name }).filter({ hasText: /3 ×/ }).click();
    await expect(page.locator('main section h3')).toHaveText(name);
    await page.getByRole('textbox', { name: 'Gewicht' }).fill('60');
    await expect.poll(height).toBe(base);
  }
  // die Seitenwahl ersetzt das Schild „einseitig“
  await expect(page.locator('main section h3')).not.toContainText('einseitig');
  await page.getByRole('tab', { name: /Rechts/ }).click();
  await expect(page.getByRole('tab', { name: /Rechts/ })).toHaveAttribute('aria-selected', 'true');
});

test('alles geschafft: „Training beenden“ wird zur Hauptaktion, fertige Übungen bleiben änderbar', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  // bis auf die letzte Übung (Trizepsdrücken, 2 Sets) alles weglassen
  for (const n of [15, 12, 9, 6, 4, 2]) {
    await option(page, 'Heute weglassen');
    await expect(page.getByLabel(`0 von ${n} Sets`)).toBeVisible();
  }
  await page.getByRole('button', { name: 'Gewicht erhöhen' }).click();
  for (let i = 1; i <= 2; i++) {
    await saveSet(page);
    await expect(page.getByLabel(`${i} von 2 Sets`)).toBeVisible();
  }
  await expect(page.getByTestId('all-done')).toContainText('Alle Sets geschafft');
  // Rückgängig auch nach dem allerletzten Set
  await page.getByTestId('all-done').getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.getByLabel('1 von 2 Sets')).toBeVisible();
  await saveSet(page);
  await page.getByRole('button', { name: /Trizepsdrücken.*2\/2 Sets/ }).click();
  await page.getByRole('button', { name: 'Schließen' }).click();
  await expect(page.getByTestId('all-done')).toBeVisible();
  // weggelassene Übung über die Liste zurückholen
  await page.getByRole('button', { name: 'Alle Übungen' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Zurückholen' }).first().click();
  await expect(page.getByLabel('2 von 5 Sets')).toBeVisible();
});

test('Pause: klein im Kopf, auch nach Scrollen; antippen zum Verlängern, Überspringen, Ausschalten', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await expect(page.getByRole('timer')).toHaveCount(0);
  await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await saveSet(page);
  const timer = page.getByRole('timer');
  // Beinpresse ist Compound: eine Minute länger als die eingestellten 1:30
  await expect(timer).toContainText(/2:[0-5]\d/);
  await page.mouse.wheel(0, 1500);
  await page.waitForTimeout(300);
  const t = (await timer.boundingBox())!;
  expect(t.y).toBeLessThan(60);
  expect(t.height).toBeLessThan(50);

  await timer.getByRole('button').click();
  const sheet = page.getByRole('dialog', { name: 'Pause' });
  await expect(sheet.getByText('Pause bei Compound-Übungen')).toBeVisible();
  // Fenster sitzt unten am Bildschirm
  await page.waitForTimeout(500);
  const s = (await sheet.boundingBox())!;
  expect(Math.round(s.y + s.height)).toBeGreaterThanOrEqual(page.viewportSize()!.height - 1);
  await sheet.getByRole('button', { name: '15 Sekunden mehr' }).click();
  await expect(timer).toContainText(/2:[3-4]\d/);
  await sheet.getByRole('button', { name: 'Pause überspringen' }).click();
  await expect(timer).toHaveCount(0);

  // nächstes Set: neue Pause; „Aus“ schaltet sie ganz ab
  await saveSet(page);
  await timer.getByRole('button').click();
  await sheet.getByRole('button', { name: 'Aus', exact: true }).click();
  await expect(timer).toHaveCount(0);
});

/** „…“ → Eintrag wählen */
async function option(page: import('@playwright/test').Page, name: string) {
  await page.locator('section').first().getByRole('button', { name: 'Optionen', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
}

test('Übung nach 2 Sets beenden: offene Sets entfallen, nächste Übung ist dran', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await saveSet(page);
  await saveSet(page);
  await expect(page.getByLabel('2 von 18 Sets')).toBeVisible();
  await option(page, 'Übung beenden');
  await expect(page.getByLabel('2 von 17 Sets')).toBeVisible();
  await expect(page.locator('main section h3')).toHaveText(['Brustpresse']);
});

/** Zeile von rechts nach links wischen */
async function swipeLeft(page: import('@playwright/test').Page, target: import('@playwright/test').Locator) {
  // warten, bis die Zeile an ihrem Platz liegt (gleitet nach Änderungen dorthin)
  let last = NaN;
  await expect
    .poll(async () => {
      await target.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const y = (await target.boundingBox())!.y;
      const still = y === last;
      last = y;
      return still;
    })
    .toBe(true);
  const b = (await target.boundingBox())!;
  const y = b.y + b.height / 2;
  await page.mouse.move(b.x + b.width - 10, y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(b.x + b.width - 10 - i * Math.max(25, b.width * 0.08), y);
  await page.mouse.up();
}

test('Übung ohne Set: heute weglassen, Rückgängig holt sie zurück', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await option(page, 'Heute weglassen');
  await expect(page.getByLabel('0 von 15 Sets')).toBeVisible();
  await expect(page.getByText('Beinpresse heute weggelassen')).toBeVisible();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.getByLabel('0 von 18 Sets')).toBeVisible();
});

test('aktuelle Übung lässt sich nicht versehentlich wegwischen – nur die Zeilen darunter', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await expect(page.locator('section').first().locator('[data-swipe]')).toHaveCount(0);
});

test('Übung unter „Danach“ wegwischen: ohne Set heute weglassen, Rückgängig holt sie zurück', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await expect(page.getByLabel('0 von 18 Sets')).toBeVisible();
  const card = page.getByRole('button', { name: /Brustpresse/ }).first();
  await swipeLeft(page, card);
  await expect(page.getByLabel('0 von 15 Sets')).toBeVisible();
  await expect(page.getByText('Brustpresse heute weggelassen')).toBeVisible();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.getByLabel('0 von 18 Sets')).toBeVisible();

  // angefangene Übung wischen → beendet
  await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await saveSet(page);
  await page.getByRole('button', { name: /Brustpresse.*3 ×/ }).click();
  await swipeLeft(page, page.getByRole('button', { name: /Beinpresse.*1\/3/ }));
  await expect(page.getByLabel('1 von 16 Sets')).toBeVisible();
});

test('Wisch-Hinweis: Antippen mittendrin lässt die Zeile nicht schief stehen', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  const front = page.locator('[data-swipe] > :nth-child(2)').first();
  const shift = () => front.evaluate((el: HTMLElement) => el.style.transform);
  await expect.poll(shift, { timeout: 4000 }).toContain('translate3d(-');
  // nur aufsetzen und loslassen – ein echter Klick würde die Übung wechseln
  for (const t of ['pointerdown', 'pointerup']) await front.dispatchEvent(t, { pointerId: 1, clientX: 200, clientY: 600 });
  await expect.poll(shift).toBe('');
});

test('Wisch-Hinweis: erste Zeile unter „Danach“ wischt einmal kurz an, danach nie wieder', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  const shift = () => page.evaluate(() => document.querySelector<HTMLElement>('[data-swipe] > :nth-child(2)')?.style.transform ?? '');
  await expect.poll(shift, { timeout: 4000 }).toContain('translate3d(-');
  await expect.poll(shift, { timeout: 4000 }).toBe('');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Training beenden' })).toBeVisible();
  await page.waitForTimeout(2500);
  expect(await shift()).toBe('');
});

test('alte weggewischte Sets (Altbestand) zählen wieder voll, Zeile lässt sich wegwischen', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await expect(page.getByLabel('0 von 18 Sets')).toBeVisible();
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
  await expect(page.getByLabel('0 von 18 Sets')).toBeVisible();
  await swipeLeft(page, page.getByRole('button', { name: /Brustpresse/ }).first());
  await expect(page.getByText('Brustpresse heute weggelassen')).toBeVisible();
});

test('Technik (Brustpresse, Klimmzüge): eine drehbare Figur, keine Videos, keine Reiter', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await page.getByRole('button', { name: '+ Übung' }).click();
  const sheet = page.getByRole('dialog');
  for (const [muscle, name] of [
    ['Brust', 'Brustpresse'],
    ['Rücken', 'Klimmzüge'],
  ]) {
    await sheet.getByRole('tab', { name: muscle, exact: true }).click();
    await sheet.getByRole('button', { name: `Technik: ${name}`, exact: true }).click();
    const dialog = page.getByRole('dialog', { name });
    await expect(dialog.getByRole('img', { name: `Bewegung: ${name} – zum Drehen wischen` }).locator('canvas')).toBeVisible();
    await expect(dialog.locator('video')).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: /^(Animation|3D|Seite|vorne|hinten)$/ })).toHaveCount(0);
    // kein Kleingedrucktes unter der Figur; Pfeil-Hinweis nur, bis einmal gedreht wurde
    await expect(dialog.getByText(/Ecorche|Mit dem Finger/)).toHaveCount(0);
    const hint = dialog.getByTestId('rotate-hint');
    if (name === 'Brustpresse') {
      await expect(hint).toBeVisible({ timeout: 30_000 });
      const box = (await dialog.locator('canvas').first().boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2, { steps: 4 });
      await page.mouse.up();
      await expect(hint).toHaveCSS('opacity', '0');
    } else {
      await expect(dialog.getByText('Bewegung wird geladen …')).toHaveCount(0, { timeout: 30_000 });
      await expect(hint).toHaveCount(0);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  }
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

test('Notiz auf der Übungskarte: eintragen, bleibt am Gerät, ändern und löschen – Gewicht und Reps rutschen nicht', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  const note = page.getByTestId('note');
  const weight = page.getByRole('textbox', { name: 'Gewicht' });
  await expect(note).toContainText('Notiz · z. B. Sitz 4');
  // erst hinscrollen und warten, bis die Karte fertig eingeblendet ist: Danach darf sich nichts mehr bewegen
  await note.scrollIntoViewIfNeeded();
  await note.click({ trial: true });
  const before = (await weight.boundingBox())!.y;

  await note.click();
  const sheet = page.getByRole('dialog', { name: 'Notiz' });
  await sheet.getByRole('textbox', { name: 'Notiz' }).fill('Sitz 4, Polster 2');
  await sheet.getByRole('button', { name: 'Speichern' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(note).toHaveText('Sitz 4, Polster 2');
  expect((await weight.boundingBox())!.y).toBe(before);

  // Notiz hat das Gerät angelegt: Das erste Set landet am selben, sie bleibt stehen – auch nach Neuladen
  await saveSet(page);
  await expect(note).toHaveText('Sitz 4, Polster 2');
  await page.reload();
  await expect(note).toHaveText('Sitz 4, Polster 2');

  // leer gespeichert = gelöscht
  await note.click();
  await sheet.getByRole('textbox', { name: 'Notiz' }).fill('');
  await sheet.getByRole('button', { name: 'Speichern' }).click();
  await expect(note).toContainText('Notiz · z. B. Sitz 4');
});

test('Training nachtragen: Tag wählen, Sets wie im Training eintragen, landet am richtigen Tag – leer abgebrochen bleibt nichts zurück', async ({ page }) => {
  await setupNewUser(page);
  await page.getByRole('link', { name: 'Fortschritt' }).click();
  await page.getByRole('button', { name: 'Trainings', exact: true }).click();
  const rows = page.locator('main a[href*="/session/"]');
  const begin = async () => {
    await page.getByRole('button', { name: 'Training nachtragen' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Sets eintragen' }).click();
    await expect(page.getByTestId('save-set')).toBeVisible();
  };

  // angefangen und ohne Set zurück: nichts gespeichert
  await begin();
  await page.getByRole('button', { name: 'Zurück' }).first().click();
  await expect(page.getByRole('button', { name: 'Training nachtragen' })).toBeVisible();
  await expect(rows).toHaveCount(0);

  // gestern ist vorausgewählt; kein Pause-Timer, denn das Training ist vorbei
  await begin();
  await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await saveSet(page);
  await expect(page.getByLabel(/^1 von \d+ Sets/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Pause/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nachgetragen' })).toBeVisible();
  await expect(page.getByText('Dauer', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();

  // zurück im Verlauf, unter „Gestern“
  await expect(rows).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Gestern' })).toBeVisible();
  // Startseite: kein laufendes Training, der nächste Plantag ist dran
  await page.getByRole('link', { name: 'Training', exact: true }).click();
  await expect(page.getByText('Laufendes Training fortsetzen')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Full Body B' })).toBeVisible();
});
