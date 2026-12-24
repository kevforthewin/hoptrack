import { expect, test, type Page } from '@playwright/test';
import { answerSetup, saveSet, setupNewUser, startTraining } from './helpers';

test('Startseite: Einheit groß mit „Nächstes Training“, andere Einheit per Auswahl', async ({ page }) => {
  await setupNewUser(page);
  await expect(page.getByRole('heading', { name: 'Full Body A' })).toBeVisible();
  await expect(page.getByText('Nächstes Training', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Anderen Tag wählen' })).toHaveCount(0);
  // andere Einheit über die Auswahl am Namen – „Nächstes Training“ steht dort beim fälligen Tag
  const pick = page.getByLabel('Einheit wählen');
  await expect(pick.locator('option', { hasText: 'Full Body A – nächstes Training' })).toHaveCount(1);
  await pick.selectOption({ label: 'Full Body B' });
  await expect(page.getByRole('heading', { name: 'Full Body B' })).toBeVisible();
  await expect(page.getByText('Nächstes Training', { exact: true })).toHaveCount(0);
  await pick.selectOption({ label: 'Freies Training' });
  await expect(page.getByRole('heading', { name: 'Freies Training' })).toBeVisible();
  await expect(page.getByText(/neu in diesem Gym/)).toHaveCount(0);
});

test('Profil: Einstellungen, Hilfe, Daten eingeklappt; Feedback im Fenster', async ({ page }) => {
  await setupNewUser(page);
  await page.getByRole('link', { name: 'Profil' }).click();
  await expect(page.getByRole('heading', { name: 'Einstellungen' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Alle Daten exportieren (JSON)' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Daten & Sicherung' }).click();
  await expect(page.getByRole('button', { name: 'Alle Daten exportieren (JSON)' })).toBeVisible();
  await page.getByRole('button', { name: 'Feedback senden' }).click();
  await expect(page.getByRole('dialog').getByRole('textbox')).toBeVisible();
});

test('Plan: Name ohne Häufigkeit, + Tag am Ende, Teilen oben', async ({ page }) => {
  await setupNewUser(page);
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
  await expect(page.getByText(/×\/Woche\)/)).toHaveCount(0);
  await expect(page.getByText(/2 Tage im Wechsel · 3× pro Woche/)).toBeVisible();
  await page.getByRole('link', { name: 'Bearbeiten', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Plan teilen' })).toBeVisible();
  const addDay = page.getByRole('button', { name: '+ Tag' });
  const lastDay = page.locator('[id^="day-"]').last();
  expect((await addDay.boundingBox())!.y).toBeGreaterThan((await lastDay.boundingBox())!.y);
});

test('Kraft und Cardio am selben Tag: Kalender diagonal geteilt', async ({ page }) => {
  const shots = process.env.SHOTS;
  await setupNewUser(page);
  await startTraining(page);
  await page.getByRole('button', { name: 'Gewicht erhöhen' }).first().click();
  await saveSet(page);
  await expect(page.getByLabel(/^1 von \d+ Sets/)).toBeVisible();
  await page.getByRole('button', { name: 'Training beenden' }).click();
  await expect(page.getByRole('heading', { name: /Geschafft|Starkes Training|Zusammenfassung/ })).toBeVisible();
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await page.getByRole('button', { name: 'Cardio-Einheit erfassen' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });

  // Startseite: Wochenleiste
  const split = (el: import('@playwright/test').Locator) => el.evaluate((n) => getComputedStyle(n).backgroundImage);
  await expect.poll(() => split(page.locator('[title*="+ Cardio"]'))).toContain('linear-gradient');
  if (shots) await page.screenshot({ path: `${shots}/both-home.png` });

  // Fortschritt → Trainings: Kalender
  await page.getByRole('link', { name: 'Fortschritt' }).click();
  if (shots) await page.screenshot({ path: `${shots}/both-progress.png`, fullPage: true });
  await page.getByRole('button', { name: 'Trainings', exact: true }).click();
  const cell = page.getByRole('button', { name: /: Training, Cardio$/ });
  await expect.poll(() => split(cell)).toContain('linear-gradient');
  if (shots) await cell.screenshot({ path: `${shots}/both-cell.png` });
  if (shots) await page.screenshot({ path: `${shots}/both-history.png` });
});

test('Einrichtung: Vorschlag mit Alternativen, flexibel, PPL wählbar, Vorschau erklärt die Übungen', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Überspringen' }).click();
  await answerSetup(page, 'Iron Gym Test', { experience: /Länger als ein Jahr/, goal: /Muskeln aufbauen/, days: /^4× pro Woche/, time: /Etwa 45 Minuten/ });
  // Vorschlag + Alternativen, nichts ist starr
  await expect(page.getByRole('radio', { name: /Upper \/ Lower.*Empfohlen/ })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radio', { name: /Push \/ Pull \/ Legs.*Passt auch/ })).toBeVisible();
  await expect(page.getByText('Kein fester Wochenplan')).toBeVisible();
  await expect(page.getByText('Alles anpassbar')).toBeVisible();
  // PPL wählen → Gründe erscheinen, Vorschau zeigt PPL mit Ziel 4×
  await page.getByRole('radio', { name: /Push \/ Pull \/ Legs/ }).click();
  await expect(page.getByText('Passt gut, wenn du zusätzlich Cardio oder anderen Sport machst')).toBeVisible();
  await page.getByRole('button', { name: 'Plan ansehen' }).click();
  await expect(page.getByText(/Push \/ Pull \/ Legs · 3 Tage im Wechsel · Ziel 4× pro Woche/)).toBeVisible();
  // Muskelabdeckung und Dauer auf einen Blick; jede Übung mit Sets × Reps und warum
  await expect(page.getByRole('heading', { name: 'Alle großen Muskeln dabei' })).toBeVisible();
  await expect(page.getByText('ca. 45 min').first()).toBeVisible();
  const push = page.locator('section').nth(1);
  await expect(push.locator('li')).toHaveCount(5);
  await expect(push.getByText(/3 × 6–10 · Hauptübung für Brust, Schulter und Trizeps/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'So startest du' })).toBeVisible();
  await page.getByRole('button', { name: /Passt so/ }).click();
  await expect(page.getByRole('heading', { name: 'Push' })).toBeVisible();
});

test('Rundgang aus dem Profil: über der Navigation, Knöpfe unten erreichbar, Seite scrollt nicht mit', async ({ page }) => {
  await setupNewUser(page);
  await page.getByRole('link', { name: 'Profil' }).click();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.getByRole('button', { name: 'Rundgang ansehen' }).click();
  // Folien: Set, Plan, Technik, mehrere Studios, Start
  for (const h of [
    'Wir empfehlen, du entscheidest.',
    'Mal raus gewesen? Weiter geht’s.',
    'Unsicher bei einer Übung?',
    'Letztes Mal 10, heute 11.',
    'Neues Gym? Dein Progress kommt mit.',
  ]) {
    await expect(page.getByRole('heading', { name: h })).toBeVisible();
    await page.getByRole('button', { name: 'Weiter' }).click();
  }
  await expect(page.getByRole('heading', { name: 'In drei Schritten startklar.' })).toBeVisible();
  // ganz unten: nicht von der Navigation verdeckt (Playwright klickt nur, wenn der Knopf oben liegt)
  const demo = page.getByRole('button', { name: 'Erst mit Beispieldaten umsehen' });
  await expect(demo).toBeInViewport();
  const covered = await demo.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return !el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  });
  expect(covered).toBe(false);
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden');
  await page.getByRole('button', { name: 'Loslegen' }).click();
  await expect(page.getByRole('heading', { name: 'In drei Schritten startklar.' })).toHaveCount(0);
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('');
});

test('Tab Übungen: Muskelgruppen als Kacheln, antippen zeigt die Übungen, Suche findet quer durch; Profil oben rechts', async ({ page }) => {
  await setupNewUser(page);
  await page.getByRole('link', { name: 'Übungen' }).click();
  await expect(page.getByRole('heading', { name: 'Übungen', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Muskelgruppen' })).toBeVisible();
  await page.getByRole('button', { name: /^Brust \d+ Übungen$/ }).click();
  await expect(page.getByRole('heading', { name: 'Brust', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Bankdrücken/ }).first()).toBeVisible();
  // Leiste oben: Brust gewählt, andere Gruppe direkt wählbar, Seite beginnt oben
  await expect(page.getByRole('tab', { name: 'Brust', exact: true })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: 'Rücken', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Rücken', exact: true })).toBeInViewport();
  await expect(page.getByRole('tab', { name: 'Rücken', exact: true })).toHaveAttribute('aria-selected', 'true');
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  // zurück zu den Kacheln
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Muskelgruppen' })).toBeVisible();
  await page.getByPlaceholder('Übung oder Muskel suchen').fill('curl');
  await expect(page.getByRole('heading', { name: 'Muskelgruppen' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Hammercurl/ }).first()).toBeVisible();
});

test('Profil oben rechts: von jeder Hauptseite erreichbar, zurück führt dorthin', async ({ page }) => {
  await setupNewUser(page);
  for (const tab of ['Fortschritt', 'Plan', 'Übungen', 'Training']) {
    await page.getByRole('navigation').getByRole('link', { name: tab }).click();
    await page.getByRole('link', { name: 'Profil' }).click();
    await expect(page.getByRole('heading', { name: 'Profil', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Zurück' }).click();
    await expect(page.getByRole('link', { name: 'Profil' })).toBeVisible();
  }
});

test('Profilbild: Foto wählen, erscheint oben rechts, entfernen', async ({ page }) => {
  await setupNewUser(page);
  await page.getByRole('link', { name: 'Profil' }).click();
  // 1×1-PNG als Testbild
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await page.getByTestId('avatar-input').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: png });
  await expect(page.getByRole('img', { name: 'Profilbild' })).toBeVisible();
  await page.getByRole('button', { name: 'Zurück' }).click();
  await expect(page.getByRole('link', { name: 'Profil' }).locator('img')).toHaveAttribute('src', /^data:image\/jpeg/);
  await page.getByRole('link', { name: 'Profil' }).click();
  await page.getByRole('button', { name: 'Entfernen', exact: true }).click();
  await expect(page.getByRole('img', { name: 'Profilbild' })).toHaveCount(0);
});

test('Einsteiger-Guide: im Plan-Tab erst oben, nach dem ersten Öffnen unten als „Unser 1×1-Guide“', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); // typisches Handy
  await setupNewUser(page);
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
  const tiles = page.locator('main a[href*="einstieg"]');
  await expect(tiles).toHaveCount(1);
  // vor dem ersten Öffnen: ganz oben, vor dem aktiven Plan
  const top = await tiles.first().boundingBox();
  const plan = await page.getByText('Aktiver Plan').boundingBox();
  expect(top!.y).toBeLessThan(plan!.y);
  await page.getByRole('link', { name: /Neu im Krafttraining/ }).click();
  await expect(page.getByRole('heading', { name: 'Das 1×1 im Krafttraining' })).toBeVisible();
  await expect(page.getByTestId('guide').getByRole('heading', { name: 'Progressive Overload' })).toBeVisible();
  const h = await page.evaluate(() => document.documentElement.scrollHeight / window.innerHeight);
  expect(h).toBeLessThanOrEqual(2.3); // etwa zwei Bildschirmlängen (Schriftbreite schwankt je System)
  await page.getByRole('button', { name: 'Zurück' }).click();
  // danach: umbenannt und unter den Gyms
  await expect(page.getByRole('link', { name: /Neu im Krafttraining/ })).toHaveCount(0);
  const seen = page.getByRole('link', { name: /Unser 1×1-Guide für dich/ });
  await expect(seen).toBeVisible();
  const gyms = await page.getByText('Deine Gyms').boundingBox();
  expect((await seen.boundingBox())!.y).toBeGreaterThan(gyms!.y);
  // im Tab Übungen keine Kachel mehr
  await page.getByRole('link', { name: 'Übungen' }).click();
  await expect(page.locator('main a[href*="einstieg"]')).toHaveCount(0);
});

async function openDemoProgress(page: Page) {
  await page.goto('./');
  const demo = page.getByRole('button', { name: 'Erst mit Beispieldaten umsehen' });
  while (!(await demo.isVisible())) await page.getByRole('button', { name: 'Weiter' }).click();
  await demo.click();
  await expect(page.getByText('Du siehst Beispieldaten – probier alles aus.')).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Fortschritt' }).click();
}

test('Fortschritt: gezählte Antworten, echte Sets statt Prozente, Progress und Stagnation', async ({ page }) => {
  await openDemoProgress(page);
  const answers = page.getByTestId('answers');
  await expect(answers.getByRole('button')).toHaveCount(3);
  const lifts = page.locator('#lifts-card');
  const stuck = lifts.getByRole('region', { name: 'Stagnation' });
  // was stagniert, zählt oben nicht als Progress
  const [n, of] = (await answers.getByRole('button', { name: /Übungen mit Progress/ }).getAttribute('aria-label'))!.match(/\d+/g)!.map(Number);
  expect(n + (await stuck.getByRole('button').count())).toBe(of);
  await expect(page.getByRole('main').getByText('%')).toHaveCount(0);
  // jede Zeile: echtes Set und darunter, was sich getan hat
  await expect(lifts.getByRole('region', { name: 'Progress' }).getByRole('button').first()).toContainText(/[\d,]+\skg\s×\s\d+\+[\d,]+\s(kg|Reps?)/);

  // Übung, die stagniert: in der Übung dasselbe Set und das nächste Ziel
  const row = stuck.getByRole('button', { name: /Schulterpresse/ });
  await expect(row).toContainText(/seit \d+ Trainings/);
  const set = (await row.innerText()).match(/[\d,]+\skg\s×\s\d+/)![0].replace(/\s/g, ' ');
  await row.click();
  await expect(page.getByRole('heading', { name: 'Schulterpresse', level: 1 })).toBeVisible();
  await expect(page.getByTestId('lift-state')).toHaveText('Stagnation');
  await expect(page.getByTestId('lift-title')).toHaveText(set);
  await expect(page.locator('dl', { hasText: 'Nächstes Ziel' })).toContainText(/[\d,]+\skg\s×\s\d+/);
  await expect(page.getByTestId('lift-curve')).toBeVisible();
  await page.getByRole('button', { name: 'Info: Verlauf der Übung' }).click();
  await expect(page.getByRole('dialog').getByText(/Machine Matching/)).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Schließen' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Zurück' }).click();

  // Zeitraum: kürzer = weniger Wochen
  await expect(page.getByTestId('weeks').locator('> div')).toHaveCount(12);
  await page.getByLabel('Zeitraum').selectOption({ label: '4 Wochen' });
  await expect(page.getByTestId('weeks').locator('> div')).toHaveCount(4);

  // alle Übungen: suchen, öffnen, zurück zur Liste
  await lifts.getByRole('button', { name: /^Alle \d+$/ }).click();
  await page.getByPlaceholder('Übung suchen').fill('Butterfly');
  await page.getByRole('button', { name: /^Butterfly/ }).click();
  await expect(page.getByRole('heading', { name: 'Butterfly', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Zurück' }).click();
  await expect(page.getByRole('heading', { name: 'Alle Übungen', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Zurück' }).click();

  // Trainings: Monat im Vergleich zum Vormonat
  await page.getByRole('button', { name: 'Trainings', exact: true }).click();
  await expect(page.getByText(/^Im Vergleich zu \p{L}+/u)).toBeVisible();
});

test('Fortschritt: Muskel antippen zeigt, woher die Sets kommen, und nimmt eine Übung in den Plan auf', async ({ page }) => {
  await openDemoProgress(page);
  // die Pläne von HopTrack haben keine Lücke – hier fehlt „Beinbeuger liegend“ in Plan und Trainings
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((r) => {
      const q = indexedDB.open('gym-tracker-pro');
      q.onsuccess = () => r(q.result);
    });
    const tx = db.transaction(['sets', 'planDayExercises'], 'readwrite');
    for (const name of ['sets', 'planDayExercises']) {
      const store = tx.objectStore(name);
      const q = store.getAll();
      q.onsuccess = () => q.result.filter((x) => x.exerciseId === 'leg-curl-lying').forEach((x) => store.delete(x.id));
    }
    await new Promise((r) => (tx.oncomplete = r));
    db.close();
  });
  await page.reload();
  const muscles = page.locator('#muscles-card');
  await expect(muscles.getByRole('img', { name: /Genug Sets: .*Brust.*Zu wenig Sets: .*Beinbeuger/ }).first()).toBeVisible();
  await expect(muscles.getByText('zu wenig', { exact: true })).toBeVisible();
  await muscles.getByRole('button', { name: /^Beinbeuger/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Beinbeuger' });
  await expect(sheet.getByText('Deine Übungen')).toBeVisible();
  await expect(sheet.getByRole('button', { name: /^Beinbeuger sitzend [\d,]+$/ })).toBeVisible();
  await sheet.getByRole('button', { name: 'Beinbeuger liegend zum Plan hinzufügen' }).click();
  await sheet.getByRole('button', { name: 'Legs', exact: true }).click();
  await expect(sheet.getByLabel('Hinzugefügt')).toBeVisible();
  await expect(sheet.getByText('im Plan: Legs')).toHaveCount(2);
  // Quelle antippen öffnet die Übung
  await sheet.getByRole('button', { name: /^Beinbeuger sitzend [\d,]+$/ }).click();
  await expect(page.getByRole('heading', { name: 'Beinbeuger sitzend', level: 1 })).toBeVisible();
});

test('Fortschritt: Links/Rechts-Vergleich erscheint nur, wenn eine Seite hinterherhinkt', async ({ page }) => {
  await openDemoProgress(page);
  const split = (gap: number) =>
    page.evaluate(async (gap) => {
      const db = await new Promise<IDBDatabase>((r) => {
        const q = indexedDB.open('gym-tracker-pro');
        q.onsuccess = () => r(q.result);
      });
      const tx = db.transaction('sets', 'readwrite');
      const store = tx.objectStore('sets');
      const all = await new Promise<{ id: string; exerciseId: string; reps: number }[]>((r) => {
        const q = store.getAll();
        q.onsuccess = () => r(q.result);
      });
      for (const s of all.filter((x) => x.exerciseId === 'leg-extension' && !x.id.endsWith('-l'))) {
        store.put({ ...s, side: 'rechts' });
        store.put({ ...s, id: `${s.id}-l`, side: 'links', reps: s.reps - gap });
      }
      await new Promise((r) => (tx.oncomplete = r));
      db.close();
    }, gap);
  await split(0);
  await page.goto('./#/progress?ex=leg-extension');
  await page.reload();
  await expect(page.getByTestId('lift-curve')).toBeVisible();
  await expect(page.getByText('Links schwächer')).toHaveCount(0);
  await split(3);
  await page.reload();
  await expect(page.getByText('Links schwächer')).toBeVisible();
});

test('Sheet (Cardio): Seite dahinter scrollt nicht mit, Sheet im sichtbaren Bereich, Datum nicht breiter als das Sheet', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await setupNewUser(page);
  // erst scrollen, wenn die Seite fertig aufgebaut und scrollbar ist (sonst bleibt scrollY je nach Timing 0)
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeGreaterThan(60);
  await page.evaluate(() => window.scrollTo(0, 120));
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(0);
  // ohne automatisches Hineinscrollen klicken (der Knopf liegt teils unter der Kopfzeile – Playwright würde sonst vorher scrollen)
  await page.getByRole('button', { name: 'Cardio-Einheit erfassen' }).dispatchEvent('click');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  // Hintergrund gesperrt: Mausrad über dem Abdunkel-Bereich bewegt die Seite nicht
  await page.mouse.move(195, 40);
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => getComputedStyle(document.body).position)).toBe('fixed');
  // Sheet unten bündig im Bild, Datumsfeld innerhalb des Sheets
  // nach der Einblend-Animation
  await expect.poll(async () => Math.round((await dialog.boundingBox())!.y + (await dialog.boundingBox())!.height)).toBeLessThanOrEqual(700);
  const box = (await dialog.boundingBox())!;
  const date = (await dialog.locator('input[type="date"]').boundingBox())!;
  expect(date.x + date.width).toBeLessThanOrEqual(box.x + box.width);
  // schließen: Sperre weg, Scroll-Position wie vorher
  await dialog.getByRole('button', { name: 'Schließen' }).click();
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => getComputedStyle(document.body).position)).toBe('static');
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
});
