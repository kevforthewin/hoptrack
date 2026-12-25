import { expect, test, type Page } from '@playwright/test';
import { saveSet, setupNewUser, startTraining } from './helpers';

/** Ein Training mit drei Sets Beinpresse (`kg` × `reps`), das `days` Tage zurückliegt; danach ein neues Training */
async function trainedBefore(page: Page, days: number, kg: number, reps: number) {
  await setupNewUser(page);
  await startTraining(page);
  const first = page.locator('section').first();
  await expect(first.getByText('Beinpresse')).toBeVisible();
  await first.getByRole('textbox', { name: 'Gewicht' }).fill(String(kg));
  await saveSet(page);
  await expect(page.getByLabel(/^1 von \d+ Sets/)).toBeVisible();
  await page.getByRole('button', { name: 'Training beenden' }).click();
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await page.evaluate(
    async ({ days, reps }) => {
      const db = await new Promise<IDBDatabase>((r) => {
        const q = indexedDB.open('gym-tracker-pro');
        q.onsuccess = () => r(q.result);
      });
      const tx = db.transaction(['sessions', 'sets'], 'readwrite');
      const all = (n: string) => new Promise<Record<string, unknown>[]>((r) => (tx.objectStore(n).getAll().onsuccess = (e) => r((e.target as IDBRequest).result)));
      const back = days * 86400000;
      for (const s of await all('sessions')) tx.objectStore('sessions').put({ ...s, startedAt: (s.startedAt as number) - back, finishedAt: (s.finishedAt as number) - back });
      for (const s of await all('sets'))
        for (const i of [0, 1, 2]) tx.objectStore('sets').put({ ...s, id: i ? `${s.id}-${i}` : s.id, setIndex: i, reps, createdAt: (s.createdAt as number) - back + i });
      await new Promise((r) => (tx.oncomplete = r));
      db.close();
    },
    { days, reps },
  );
  await page.reload();
  await page.getByLabel('Einheit wählen').selectOption({ label: 'Full Body A' });
  await page.getByRole('button', { name: 'Training starten' }).click();
  await expect(page.getByRole('button', { name: 'Training beenden' })).toBeVisible();
  return page.locator('section').first();
}
const shot = async (page: Page, name: string) => {
  if (!process.env.SHOTS) return;
  await page.waitForTimeout(900); // Einblenden abwarten
  await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};

test('Lange Pause: leichteres Testset, danach zurück zum alten Gewicht, wenn die Kraft noch da ist', async ({ page }) => {
  const card = await trainedBefore(page, 43, 50, 10);
  const kg = card.getByRole('textbox', { name: 'Gewicht' });
  await expect(kg).toHaveValue('45');
  await expect(card).toContainText('6 Wochen Pause: Wie viele Reps schaffst du?');
  await expect(card.getByRole('button', { name: 'Set 1', exact: true })).toContainText('Test');
  await shot(page, 'pause-1');
  await card.getByLabel('Reps eintippen').fill('15');
  await saveSet(page);
  await expect(kg).toHaveValue('50');
  await expect(card).toContainText('15 Reps geschafft, weiter mit 50 kg.', { timeout: 15000 });
  await shot(page, 'pause-2');
});

test('Große Gewichtsstufe: erst mehr Reps, dann mehr Gewicht', async ({ page }) => {
  const card = await trainedBefore(page, 3, 10, 12);
  await expect(card.getByRole('textbox', { name: 'Gewicht' })).toHaveValue('10');
  await expect(card).toContainText(/Erst \d+ Reps, dann 12,5 kg/);
  await shot(page, 'stufe');
});

test('Gerät hat nur 5-kg-Stufen: ein Tipp, dann passen Vorschlag und −/+', async ({ page }) => {
  const card = await trainedBefore(page, 3, 50, 12);
  const kg = card.getByRole('textbox', { name: 'Gewicht' });
  await expect(kg).toHaveValue('52,5');
  await expect(card.getByText('Geht hier nur in 5-kg-Stufen?')).toHaveCount(0);
  await kg.fill('55');
  await saveSet(page);
  const ask = card.getByRole('button', { name: 'Geht hier nur in 5-kg-Stufen? Ja' });
  await expect(ask).toBeVisible({ timeout: 15000 });
  await shot(page, 'fuenfer-1');
  await ask.click();
  await expect(ask).toHaveCount(0);
  await expect(card.getByRole('button', { name: 'Gewicht erhöhen' })).toContainText('5');
  await expect(card.getByRole('button', { name: 'Gewicht erhöhen' })).not.toContainText('2,5');
  await shot(page, 'fuenfer-2');
});

test('Gewichtsstufen im Menü anpassen: Vorschlag und −/+ passen sofort, auch im nächsten Training', async ({ page }) => {
  const card = await trainedBefore(page, 3, 50, 12);
  const kg = card.getByRole('textbox', { name: 'Gewicht' });
  const plus = card.getByRole('button', { name: 'Gewicht erhöhen' });
  await expect(kg).toHaveValue('52,5');
  await card.getByRole('button', { name: 'Optionen' }).click();
  const menu = page.getByRole('dialog');
  await expect(menu).toContainText('Nach 50 kg kommt 52,5 kg.');
  await menu.getByRole('button', { name: '5', exact: true }).click();
  await expect(menu).toContainText('Nach 50 kg kommt 55 kg.');
  await shot(page, 'stufen-menue');
  // krumme Stufen: eigene Zahl
  await menu.getByRole('button', { name: 'Eigene', exact: true }).click();
  await menu.getByLabel('Eigene Gewichtsstufe (kg)').fill('7');
  await expect(menu).toContainText('Nach 50 kg kommt 57 kg.');
  await menu.getByRole('button', { name: '5', exact: true }).click();
  await expect(menu.getByLabel('Eigene Gewichtsstufe (kg)')).toHaveCount(0);
  await expect(menu).toContainText('Nach 50 kg kommt 55 kg.');
  await menu.getByRole('button', { name: 'Schließen' }).click();
  await expect(menu).toHaveCount(0);
  await expect(kg).toHaveValue('55');
  await plus.click();
  await expect(kg).toHaveValue('60');
  // gespeichert, nicht nur für jetzt
  await page.reload();
  await expect(kg).toHaveValue('55');
  await expect(plus).not.toContainText('2,5');
});
