import { expect, test } from '@playwright/test';
import { answerSetup, saveSet, setupNewUser, startTraining } from './helpers';

test('Scheibenrechner bei Langhantel: pro Seite, im Profil abschaltbar', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Überspringen' }).click();
  await answerSetup(page, 'Iron Gym Test', { gear: /^Free Weights/ });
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
    await saveSet(page);
    await expect(page.getByLabel(/^1 von \d+ Sets/)).toBeVisible();
    await page.getByRole('button', { name: 'Training beenden' }).click();
    await expect(page.getByRole('heading', { name: /Geschafft|Starkes Training|Zusammenfassung/ })).toBeVisible();
    await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  }
  // höchstens ein Hinweis: erst Gesundheitshinweis, nach „Verstanden“ die Sicherung
  await expect(page.getByTestId('backup-reminder')).toHaveCount(0);
  await page.getByRole('button', { name: 'Verstanden' }).click();
  await expect(page.getByTestId('backup-reminder')).toBeVisible();
  // Gerät gehört einem Konto, Anmeldung wird nach längerer Pause noch erneuert (oder offline): keine Erinnerung
  const setOwner = (id: string) =>
    page.evaluate(
      (id) =>
        new Promise<void>((done) => {
          const req = indexedDB.open('gym-tracker-pro');
          req.onsuccess = () => {
            const tx = req.result.transaction('meta', 'readwrite');
            tx.objectStore('meta').put({ key: 'userId', value: id });
            tx.oncomplete = () => done();
          };
        }),
      id,
    );
  await setOwner('account-test');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Training starten' })).toBeVisible();
  await expect(page.getByTestId('backup-reminder')).toHaveCount(0);
  await setOwner('local');
  await page.reload();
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

test('Anstrengung pro Set: standardmäßig aus, im Profil an – „Reps noch drin“ wird mit dem Set gespeichert', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await expect(page.getByRole('radiogroup', { name: 'Reps noch drin' })).toHaveCount(0);
  await page.goto('/#/profile');
  const sw = page.getByRole('switch', { name: 'Anstrengung pro Set' });
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await page.goBack();
  const effort = page.getByRole('radiogroup', { name: 'Reps noch drin' });
  await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await saveSet(page);
  await expect(page.getByLabel(/^1 von \d+ Sets/)).toBeVisible();
  // Frage kommt nach dem Speichern
  await effort.getByRole('radio', { name: '0 – Limit' }).click();
  await expect(effort.getByRole('radio', { name: '0 – Limit' })).toHaveAttribute('aria-checked', 'true');
  await page.waitForTimeout(200);
  // gespeichert: im Datensatz steht rir = 0
  const rir = await page.evaluate(
    () =>
      new Promise<unknown[]>((ok) => {
        const req = indexedDB.open('gym-tracker-pro');
        req.onsuccess = () => {
          const all = req.result.transaction('sets').objectStore('sets').getAll();
          all.onsuccess = () => ok((all.result as { rir?: number }[]).map((s) => s.rir));
        };
      }),
  );
  expect(rir).toEqual([0]);
  // nächstes Set startet ohne Auswahl
  await saveSet(page);
  await expect(effort.getByRole('radio', { name: '0 – Limit' })).toHaveAttribute('aria-checked', 'false');
});

test('Einrichtung: „Schon Trainings in Hevy oder Strong?“ führt zum Import, Trainings werden übernommen', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Überspringen' }).click();
  await answerSetup(page, 'Iron Gym Test');
  await page.getByRole('button', { name: 'Plan ansehen' }).click();
  await expect(page.getByText('Schon Trainings in Hevy oder Strong?')).toBeVisible();
  await page.getByRole('button', { name: 'Mitnehmen' }).click();
  // Profil mit offenem Bereich „Daten & Sicherung“
  await expect(page.getByRole('button', { name: 'Aus Hevy oder Strong übernehmen' })).toBeVisible();
  const csv = [
    '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"',
    '"Pull","10 Dec 2026, 18:05","10 Dec 2026, 19:00","","Pendlay Row (Barbell)",,"",0,"normal",60,8,,,',
    '"Pull","10 Dec 2026, 18:05","10 Dec 2026, 19:00","","Face Pull",,"",0,"normal",20,15,,,',
  ].join('\n');
  await page.getByTestId('external-input').setInputFiles({ name: 'hevy.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.getByRole('button', { name: '1 Trainings übernehmen' }).click();
  await expect(page.getByText(/1 Trainings mit 2 Sets übernommen/)).toBeVisible();
});

test('Unterwegs (einmalig): Training ohne Gym, Geräte ohne Vergleich, danach wieder das eigene Gym', async ({ page }) => {
  await setupNewUser(page);
  await page.getByLabel('Gym wählen').selectOption({ label: 'Unterwegs (einmalig)' });
  await expect(page.getByTestId('travel-hint')).toBeVisible();
  await startTraining(page);
  await expect(page.getByText('Unterwegs', { exact: true }).first()).toBeVisible();
  // Gerät nicht wählbar, nichts wird angelegt
  const first = page.locator('section').first();
  await expect(first.getByText('Gerät unterwegs – zählt nicht für zuhause')).toBeVisible();
  await expect(first.getByRole('button', { name: /Gerät wählen/ })).toHaveCount(0);
  await expect(first.getByText('Gewicht nach Gefühl')).toBeVisible();
  await expect(first.getByTestId('origin')).toHaveCount(0);
  await expect(first.getByTestId('replace-box')).toContainText('nur für heute');
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await saveSet(page);
  await expect(page.getByLabel(/^1 von \d+ Sets/)).toBeVisible();
  await page.getByRole('button', { name: 'Training beenden' }).click();
  // Zusammenfassung: kein PR, kein „Zum ersten Mal“ – Gerät unterwegs ohne Vergleich
  await expect(page.getByRole('heading', { name: /Unterwegs an Geräten – ohne Vergleich/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Zum ersten Mal/ })).toHaveCount(0);
  await expect(page.getByText(/Unterwegs · /).first()).toBeVisible();
  const machines = await page.evaluate(
    () =>
      new Promise<number>((ok) => {
        const req = indexedDB.open('gym-tracker-pro');
        req.onsuccess = () => {
          const all = req.result.transaction('gymMachines').objectStore('gymMachines').getAll();
          all.onsuccess = () => ok((all.result as unknown[]).length);
        };
      }),
  );
  expect(machines).toBe(0);
  // zurück zuhause: das eigene Gym ist wieder vorausgewählt, der Unterwegs-Satz ist nur Orientierung
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await expect(page.getByLabel('Gym wählen')).toHaveValue(/.+/);
  await expect(page.getByTestId('travel-hint')).toHaveCount(0);
  // gleicher Tag wie unterwegs (sonst schlägt HopTrack den nächsten vor)
  await page.getByLabel('Einheit wählen').selectOption({ label: 'Full Body A' });
  await startTraining(page);
  await expect(page.locator('section').first().getByText('Beinpresse')).toBeVisible();
  const card = page.locator('section').first();
  await expect(card.getByTestId('origin')).toHaveAttribute('data-kind', 'new');
  await expect(card.getByTestId('origin')).toContainText('Orientierung 10 kg');
});

test('Fortschritt: Filter „Unterwegs“ zeigt Unterwegs-Trainings ohne Bewertung und ohne Maschinen-Vergleich', async ({ page }) => {
  await setupNewUser(page);
  // erst ein Training im eigenen Gym – sonst gibt es nichts zu filtern
  await startTraining(page);
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await saveSet(page);
  await expect(page.getByLabel(/^1 von \d+ Sets/)).toBeVisible();
  await page.getByRole('button', { name: 'Training beenden' }).click();
  await expect(page).toHaveURL(/summary/);
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await page.getByLabel('Gym wählen').selectOption({ label: 'Unterwegs (einmalig)' });
  await startTraining(page);
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await saveSet(page);
  await expect(page.getByLabel(/^1 von \d+ Sets/)).toBeVisible();
  await page.getByRole('button', { name: 'Training beenden' }).click();
  await expect(page.getByRole('heading', { name: /Unterwegs an Geräten – ohne Vergleich/ })).toBeVisible();
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await page.getByRole('navigation').getByRole('link', { name: 'Fortschritt' }).click();
  const gym = page.getByLabel('Gym', { exact: true });
  await expect(gym.locator('option')).toHaveCount(3);
  await gym.selectOption({ label: 'Unterwegs' });
  await expect(page.locator('#lifts-card')).toContainText('Unterwegs werden nur Free Weights verglichen.');
  // Wochenziel und Muskeln gelten für alles zusammen – hier keine Bewertung
  await expect(page.locator('#weeks-card')).toContainText('1 Training');
  await expect(page.locator('#muscles-card')).toHaveCount(0);
  // Liste: das Unterwegs-Training steht da, in der Übung ohne Vergleich
  await page.locator('#lifts-card').getByRole('button', { name: 'Alle 1' }).click();
  await expect(page.getByText('Zuletzt trainiert')).toBeVisible();
  await page.getByRole('button', { name: /1 Training/ }).click();
  await expect(page.getByText('An fremden Geräten ohne Vergleich')).toBeVisible();
  await expect(page.getByTestId('lift-curve')).toHaveCount(0);
});

test('Pausen-Timer: beginnt, ohne dass die Reps springen, bleibt beim Eintippen sichtbar', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  const y = async () => (await page.getByTestId('reps').boundingBox())!.y;
  // Einblenden der Karte abwarten
  await page.waitForTimeout(400);
  const before = await y();
  await saveSet(page);
  await expect(page.getByRole('timer')).toBeVisible();
  await expect.poll(y).toBe(before);
  await page.getByRole('textbox', { name: 'Gewicht' }).fill('12,5');
  await expect(page.getByRole('timer')).toBeVisible();
});

test('Neue Übungen: mit anderem Namen finden, Farmers Walk mit Zeit und Gewicht', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await page.getByRole('button', { name: '+ Übung', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Übung hinzufügen' });
  const search = sheet.getByPlaceholder('Übung oder Gerät suchen');
  // Wörter in beliebiger Reihenfolge und englische Namen
  await search.fill('seil trizeps');
  await expect(sheet.getByRole('button', { name: 'Trizepsdrücken am Seil', exact: true })).toBeVisible();
  await search.fill('farmers carry');
  await sheet.getByRole('button', { name: 'Farmers Walk', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Farmers Walk' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Dauer Set 1' }).fill('0:40');
  await page.getByRole('textbox', { name: 'Gewicht Set 1' }).fill('32');
  await page.getByRole('button', { name: 'Set 1 speichern' }).click();
  await expect(page.getByRole('button', { name: 'Set 1 erledigt' })).toBeVisible();
  // zweites Set schlägt Gewicht und Zeit vom ersten vor
  await expect(page.getByRole('textbox', { name: 'Gewicht Set 2' })).toHaveAttribute('placeholder', '32');
  await page.getByRole('button', { name: 'Training beenden' }).click();
  await expect(page.getByText('32 kg · 0:40').first()).toBeVisible();
});

test('Neue Übungen haben eine eigene 3D-Animation im Tab „Übungen“', async ({ page }) => {
  await setupNewUser(page);
  await page.goto('/#/technik');
  const search = page.getByPlaceholder('Übung oder Muskel suchen');
  for (const name of ['Burpees', 'Turkish Get-up', 'Farmers Walk', 'Wall Balls', 'Copenhagen Plank', 'Seilspringen']) {
    await search.fill(name);
    const tile = page.getByRole('main').getByRole('button', { name, exact: true });
    // echtes Vorschaubild statt Platzhalter
    await expect.poll(() => tile.locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
    await tile.click();
    const dialog = page.getByRole('dialog', { name });
    await expect(dialog.getByRole('img', { name: `Bewegung: ${name} – zum Drehen wischen` }).locator('canvas')).toBeVisible();
    if (process.env.SHOTS) {
      await page.waitForTimeout(4000);
      await page.screenshot({ path: `${process.env.SHOTS}/neu-${name.replace(/\W/g, '')}.png` });
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  }
});

test('3D-Ansicht ohne Netz: Vorschaubild und „Nochmal laden“ statt schwarzem Feld', async ({ page }) => {
  await setupNewUser(page);
  await page.route('**/galan.mesh', (r) => r.abort());
  await page.goto('/#/technik');
  await page.getByPlaceholder('Übung oder Muskel suchen').fill('Kettlebell Swings');
  await page.getByRole('main').getByRole('button', { name: 'Kettlebell Swings', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Kettlebell Swings' });
  await expect(dialog.getByText('Animation nicht geladen – kein Netz?')).toBeVisible();
  await page.waitForTimeout(500); // Sheet fertig aufgefahren
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/3d-ohne-netz.png` });
  await page.unroute('**/galan.mesh');
  // Laden kurz anhalten: solange steht das Vorschaubild da
  let go = () => {};
  const held = new Promise<void>((r) => (go = r));
  await page.route('**/galan.mesh', async (r) => (await held, r.continue()));
  await dialog.getByRole('button', { name: 'Nochmal laden' }).click();
  await expect(dialog.getByText('Bewegung wird geladen …')).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/3d-laedt.png` });
  go();
  await expect(dialog.getByRole('status')).toHaveCount(0, { timeout: 20_000 });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/3d-da.png` });
});

test('Vorschaubild kommt bei schlechtem Netz von selbst nach (vorher blieb die Muskelfigur stehen)', async ({ page }) => {
  await setupNewUser(page);
  await page.route('**/technik/rack-pull.webp', (r) => r.abort());
  await page.goto('/#/technik');
  await page.getByPlaceholder('Übung oder Muskel suchen').fill('Rack Pull');
  const img = page.getByRole('main').getByRole('button', { name: 'Rack Pull', exact: true }).locator('img');
  await expect(img).toHaveAttribute('src', /muskeln\//);
  await page.unroute('**/technik/rack-pull.webp');
  await expect(img).toHaveAttribute('src', /technik\/rack-pull/, { timeout: 15_000 });
});

test('Geräte-Filter im Tab „Übungen“: Kacheln, Muskelgruppe und Suche zeigen nur das gewählte Gerät', async ({ page }) => {
  await setupNewUser(page);
  await page.goto('/#/technik');
  const main = page.getByRole('main');
  const filter = main.getByRole('group', { name: 'Gerät' });
  const chest = main.getByRole('button', { name: /^Brust \d+ Übungen$/ });
  const count = async () => Number((await chest.getAttribute('aria-label'))?.match(/\d+/)?.[0] ?? (await chest.innerText()).match(/\d+/)![0]);
  const all = await count();
  await expect(filter.getByRole('button', { name: 'Alle' })).toHaveAttribute('aria-pressed', 'true');
  await filter.getByRole('button', { name: 'Kurzhantel' }).click();
  await expect.poll(count).toBeLessThan(all);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/filter-kacheln.png` });
  // Filter gilt weiter in der Muskelgruppe
  await chest.click();
  await expect(main.getByRole('button', { name: 'Bankdrücken Kurzhantel', exact: true })).toBeVisible();
  await expect(main.getByRole('button', { name: 'Brustpresse', exact: true })).toHaveCount(0);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/filter-brust.png` });
  await filter.getByRole('button', { name: 'Maschine' }).click();
  await expect(main.getByRole('button', { name: 'Brustpresse', exact: true })).toBeVisible();
  await expect(main.getByRole('button', { name: 'Bankdrücken Kurzhantel', exact: true })).toHaveCount(0);
  await filter.getByRole('button', { name: 'Alle' }).click();
  await expect(main.getByRole('button', { name: 'Bankdrücken Kurzhantel', exact: true })).toBeVisible();
  // zusammen mit der Suche; findet das Gerät nichts, bleibt „Alle“ erreichbar
  await page.goBack();
  const search = page.getByPlaceholder('Übung oder Muskel suchen');
  await search.fill('kreuzheben');
  await filter.getByRole('button', { name: 'Kettlebell & Co.' }).click();
  await expect(main.getByRole('button', { name: 'Kreuzheben Kettlebell', exact: true })).toBeVisible();
  await expect(main.getByRole('button', { name: 'Kreuzheben', exact: true })).toHaveCount(0);
  await search.fill('latzug');
  await expect(main.getByRole('button', { name: 'Latzug', exact: true })).toHaveCount(0);
  await filter.getByRole('button', { name: 'Alle' }).click();
  await expect(main.getByRole('button', { name: 'Latzug', exact: true })).toBeVisible();
});

test('Geräte-Filter beim Aussuchen: „+ Übung“ im Training, nur vorhandene Gruppen, gefilterte Übung landet im Training', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  await page.getByRole('button', { name: '+ Übung', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Übung hinzufügen' });
  const filter = sheet.getByRole('group', { name: 'Gerät' });
  await sheet.getByRole('tab', { name: 'Trizeps' }).click();
  await expect(filter.getByRole('button', { name: 'Kettlebell & Co.' })).toHaveCount(0);
  await filter.getByRole('button', { name: 'Kabelzug' }).click();
  if (process.env.SHOTS) {
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${process.env.SHOTS}/filter-training.png` });
  }
  await expect(sheet.getByRole('button', { name: 'Trizepsdrücken am Seil', exact: true })).toBeVisible();
  await expect(sheet.getByRole('button', { name: /French Press/ })).toHaveCount(0);
  // Muskelleiste zeigt nur Gruppen, für die es etwas am Kabelzug gibt
  await expect(sheet.getByRole('tab', { name: 'Waden' })).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Trizepsdrücken am Seil', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Trizepsdrücken am Seil' })).toBeVisible();
});
