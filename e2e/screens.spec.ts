import { expect, test } from '@playwright/test';
import { answerSetup, setupNewUser, startTraining } from './helpers';

test('Startseite: Einheit groß mit „heute dran“, andere Einheit per Auswahl', async ({ page }) => {
  await setupNewUser(page);
  await expect(page.getByRole('heading', { name: 'Full Body A' })).toBeVisible();
  await expect(page.getByText('heute dran', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Anderen Tag wählen' })).toHaveCount(0);
  // andere Einheit über die Auswahl am Namen – „heute dran“ steht dort beim fälligen Tag
  const pick = page.getByLabel('Einheit wählen');
  await expect(pick.locator('option', { hasText: 'Full Body A – heute dran' })).toHaveCount(1);
  await pick.selectOption({ label: 'Full Body B' });
  await expect(page.getByRole('heading', { name: 'Full Body B' })).toBeVisible();
  await expect(page.getByText('heute dran', { exact: true })).toHaveCount(0);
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
  await page.getByRole('button', { name: 'Set speichern' }).first().click();
  await expect(page.getByLabel(/^1 von \d+ Sets/)).toBeVisible();
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Geschafft|Starkes Training|Zusammenfassung/ })).toBeVisible();
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await page.getByRole('button', { name: 'Cardio-Einheit erfassen' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });

  // Startseite: Wochenleiste
  const split = (el: import('@playwright/test').Locator) => el.evaluate((n) => getComputedStyle(n).backgroundImage);
  await expect.poll(() => split(page.locator('[title*="+ Cardio"]'))).toContain('linear-gradient');
  if (shots) await page.screenshot({ path: `${shots}/both-home.png` });

  // Fortschritt: Kalender
  await page.getByRole('link', { name: 'Fortschritt' }).click();
  const cell = page.getByRole('button', { name: /: Training, Cardio$/ });
  await expect.poll(() => split(cell)).toContain('linear-gradient');
  if (shots) await cell.screenshot({ path: `${shots}/both-cell.png` });
  if (shots) await page.screenshot({ path: `${shots}/both-progress.png`, fullPage: true });

  // Verlauf: Monatsleiste
  await page.getByRole('button', { name: 'Verlauf' }).click();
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
  // 45 Minuten → höchstens 5 Übungen; jede mit Sets × Reps und warum
  const push = page.locator('section').first();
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
  // Folien: Set, Plan, Technik in 3D, mehrere Studios, Start
  for (const h of [
    'Wir empfehlen, du entscheidest.',
    'Mal raus gewesen? Weiter geht’s.',
    'Unsicher bei einer Übung?',
    'Letztes Mal 10, heute 11.',
    '50 kg sind nicht überall 50 kg.',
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

test('Fortschritt-Überblick: Kraft (12 Wochen) und Muskel-Balance verständlich, Prozent überall gleich', async ({ page }) => {
  await page.goto('./');
  const demo = page.getByRole('button', { name: 'Erst mit Beispieldaten umsehen' });
  while (!(await demo.isVisible())) await page.getByRole('button', { name: 'Weiter' }).click();
  await demo.click();
  await expect(page.getByText('Du siehst Beispieldaten – probier alles aus.')).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Fortschritt' }).click();

  // Cardio hat kein Gym: bei gewähltem Gym nur Cardio aus Trainings dort (freie Läufe fallen weg)
  const cardioDays = page.getByRole('button', { name: /, Cardio$/ });
  await expect(cardioDays.first()).toBeVisible();
  const all = await cardioDays.count();
  await page.getByRole('group', { name: 'Gym' }).getByRole('button', { name: 'Beispiel-Gym Nord' }).click();
  await expect.poll(() => cardioDays.count()).toBeLessThan(all);
  // ohne Serie: Schnitt der letzten 4 Wochen
  await expect(page.getByText(/^Ø \d+(,\d)? Trainings pro Woche$/)).toBeVisible();
  await expect(page.getByText(/^letzte 4 Wochen · diese Woche \d+ von 3$/)).toBeVisible();
  await page.getByRole('group', { name: 'Gym' }).getByRole('button', { name: 'Alle Gyms' }).click();
  await expect.poll(() => cardioDays.count()).toBe(all);

  const kraft = page.locator('#strength-card');
  await expect(kraft.getByRole('heading', { name: 'Kraft' })).toBeVisible();
  // Erklärungen hinter ⓘ statt Fußnoten auf der Kachel
  await expect(kraft.getByText(/Epley/)).toHaveCount(0);
  await kraft.getByRole('button', { name: 'Info: Kraft' }).click();
  await expect(page.getByRole('dialog', { name: 'Kraft' }).getByText(/Epley-Formel/)).toBeVisible();
  await page.getByRole('dialog', { name: 'Kraft' }).getByRole('button', { name: 'Schließen' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(kraft.getByText(/Übungen stärker geworden/)).toBeVisible();
  await expect(kraft.getByText('letzte 12 Wochen')).toBeVisible();
  // was Aufmerksamkeit braucht – antippbar, Detailseite mit derselben Zahl
  await expect(kraft.getByText('Schwächer:')).toBeVisible();
  await expect(kraft.getByText('Kein neuer Bestwert:')).toBeVisible();
  await kraft.getByRole('button', { name: 'Schulterpresse', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Schulterpresse', level: 1 })).toBeVisible();
  await expect(page.getByText(/^[+−±]\d+ % in 12 Wochen$/)).toBeVisible();
  await expect(page.getByText(/^seit \d+ Trainings kein neuer Bestwert$/)).toBeVisible();
  await page.getByRole('button', { name: 'Info: Verlauf der Übung' }).click();
  await expect(page.getByRole('dialog').getByText(/Machine Matching/)).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Schließen' }).click();
  await page.goBack();
  // alle Übungen nach stärker / gleich / schwächer, antippbar
  await kraft.getByRole('button', { name: /^Alle \d+ Übungen$/ }).click();
  const row = kraft.getByRole('button', { name: /^Butterfly [+−±]\d+ %$/ });
  const pct = (await row.locator('span.font-semibold').innerText()).trim();
  expect(pct).toMatch(/^[+−±]\d+ %$/);

  const balance = page.locator('#balance-card');
  await expect(balance.getByRole('heading', { name: 'Muskel-Balance' })).toBeVisible();
  await expect(balance.getByText(/^(letzte Woche · KW \d+|diese Woche)$/)).toBeVisible();
  await balance.getByRole('button', { name: /^Beinbeuger/ }).click();
  await expect(balance.getByText(/Ziel 6–20 pro Woche/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mehr: Körpergewicht, Sets je Muskel' })).toHaveCount(0);

  // dieselbe Zahl in der Übungsliste
  await page.getByRole('button', { name: 'Übungen', exact: true }).first().click();
  await page.getByPlaceholder('Übung suchen').fill('Butterfly');
  await expect(page.getByRole('button', { name: /^Butterfly/ }).getByText(pct, { exact: true })).toBeVisible();

  // Verlauf: Monat im Vergleich zum Vormonat
  await page.getByRole('button', { name: 'Verlauf', exact: true }).first().click();
  await expect(page.getByText(/^Im Vergleich zu \p{L}+/u)).toBeVisible();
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
