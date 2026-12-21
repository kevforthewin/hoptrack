import { expect, test } from '@playwright/test';
import { answerSetup, setupNewUser, startTraining } from './helpers';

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
    await page.getByRole('button', { name: 'Set speichern' }).first().click();
    await expect(page.getByLabel(/^1 von \d+ Sets/)).toBeVisible();
    await page.getByRole('button', { name: 'Fertig', exact: true }).click();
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
  await effort.getByRole('radio', { name: '0 – Limit' }).click();
  await expect(effort.getByRole('radio', { name: '0 – Limit' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await page.getByRole('button', { name: 'Set speichern' }).click();
  await expect(page.getByLabel(/^1 von \d+ Sets/)).toBeVisible();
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
  await page.getByRole('button', { name: 'Set speichern' }).click();
  await expect(page.getByLabel(/^1 von \d+ Sets/)).toBeVisible();
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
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
  await page.getByRole('button', { name: 'Set speichern' }).click();
  await expect(page.getByLabel(/^1 von \d+ Sets/)).toBeVisible();
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await expect(page).toHaveURL(/summary/);
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await page.getByLabel('Gym wählen').selectOption({ label: 'Unterwegs (einmalig)' });
  await startTraining(page);
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await page.getByRole('button', { name: 'Set speichern' }).click();
  await expect(page.getByLabel(/^1 von \d+ Sets/)).toBeVisible();
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Unterwegs an Geräten – ohne Vergleich/ })).toBeVisible();
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await page.getByRole('navigation').getByRole('link', { name: 'Fortschritt' }).click();
  const chips = page.getByRole('group', { name: 'Gym' });
  await expect(chips.getByRole('button')).toHaveCount(3);
  await chips.getByRole('button', { name: 'Unterwegs', exact: true }).click();
  await expect(page.locator('#strength-card')).toContainText('Unterwegs noch kein Vergleich');
  await expect(page.locator('#balance-card').getByText('Unterwegs trainiert')).toBeVisible();
  await expect(page.locator('#balance-card').getByText(/Zu wenig/)).toHaveCount(0);
  // Übungen: das Unterwegs-Training ist gelistet (ohne Prozent), keine angehefteten Karten
  await page.getByRole('button', { name: 'Übungen', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: 'Angeheftet' })).toHaveCount(0);
  await expect(page.getByText('Zuletzt trainiert')).toBeVisible();
  await expect(page.getByText(/1 Training · zuletzt/)).toBeVisible();
});

test('Pausen-Timer: beim Eintippen ausgeblendet (iOS springt sonst ans Seitenende), Seitenhöhe bleibt gleich', async ({ page }) => {
  await setupNewUser(page);
  await startTraining(page);
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await page.getByRole('button', { name: 'Set speichern' }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  const height = await page.evaluate(() => document.body.scrollHeight);
  const reps = page.getByRole('textbox', { name: 'Reps' });
  await reps.click();
  await expect(page.getByRole('timer')).toHaveCount(0);
  expect(await page.evaluate(() => document.body.scrollHeight)).toBe(height);
  await page.keyboard.type('12');
  await reps.blur();
  await expect(page.getByRole('timer')).toBeVisible();
});
