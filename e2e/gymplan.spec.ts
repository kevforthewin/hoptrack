import { expect, test, type Page } from '@playwright/test';
import { exerciseNames, setupNewUser, startTraining } from './helpers';

const names = async (page: Page) =>
  (
    await page
      .locator('main li')
      .getByRole('button', { name: / bearbeiten$/ })
      .allInnerTexts()
  ).map((t) => t.split('\n')[0].trim());

async function twoGyms(page: Page) {
  await setupNewUser(page);
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
  // ein Gym: nichts zu wählen
  await expect(page.getByRole('link', { name: /^Full Body A/ })).toBeVisible();
  await expect(page.getByLabel('Plan für Gym')).toHaveCount(0);
  await page.getByRole('button', { name: 'Gym', exact: true }).click();
  await page.getByPlaceholder(/Suchen: Name/).fill('McFit Test');
  await page.getByText('als neues Gym anlegen').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Anlegen' }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
  await expect(page.getByLabel('Plan für Gym')).toBeVisible();
}

test('Plan je Gym: Übung entfernen, hinzufügen und in anderen Gyms an- oder abwählen; Training folgt der Liste', async ({ page }) => {
  await twoGyms(page);
  const gym = page.getByLabel('Plan für Gym');
  await gym.selectOption({ label: 'McFit Test' });
  await page.getByRole('link', { name: /^Full Body A/ }).click();
  // Wahl gilt auch auf der Seite des Tages
  await expect(gym.locator('option:checked')).toHaveText('McFit Test');
  await expect(page.locator('main li').first()).toBeVisible();
  const before = await names(page);
  expect(before).toContain('Beinpresse');

  // im McFit entfernen: im Iron Gym bleibt sie
  await page.getByRole('button', { name: 'Beinpresse bearbeiten' }).click();
  await page.getByRole('button', { name: 'Im McFit Test entfernen' }).click();
  await expect(page.getByRole('button', { name: 'Beinpresse bearbeiten' })).toHaveCount(0);
  await expect(page.getByText(`${before.length - 1} Übungen`)).toBeVisible();
  await gym.selectOption({ label: 'Iron Gym Test' });
  await expect(page.getByRole('button', { name: 'Beinpresse bearbeiten' })).toBeVisible();
  expect(await names(page)).toEqual(before);
  await expect(page.getByText(/nicht in/)).toHaveCount(0);

  // „Auch in“ zeigt und ändert das andere Gym
  await page.getByRole('button', { name: 'Beinpresse bearbeiten' }).click();
  const chip = page.getByRole('dialog').getByRole('button', { name: 'McFit Test', exact: true });
  await expect(chip).toHaveAttribute('aria-pressed', 'false');
  await chip.click();
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  await chip.click();
  await expect(chip).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });

  // im McFit: weggelassene Übung steht bei „+ Übung“ oben, dazu eine neue nur für dieses Gym
  await gym.selectOption({ label: 'McFit Test' });
  await expect(page.getByRole('button', { name: 'Beinpresse bearbeiten' })).toHaveCount(0);
  await page.getByRole('button', { name: '+ Übung' }).click();
  await page.getByTestId('parked').getByRole('button', { name: 'Beinpresse' }).click();
  await page.getByRole('dialog').getByRole('tab', { name: 'Bizeps' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Hammercurl', exact: true }).click();
  await page.getByRole('button', { name: '2 Übungen hinzufügen' }).click();
  await expect(page.getByRole('button', { name: 'Beinpresse bearbeiten' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hammercurl bearbeiten' })).toBeVisible();
  const mcfit = await names(page);
  await gym.selectOption({ label: 'Iron Gym Test' });
  await expect(page.getByRole('button', { name: 'Hammercurl bearbeiten' })).toHaveCount(0);

  // Training im McFit: genau diese Liste
  await page.getByRole('link', { name: 'Training', exact: true }).click();
  await page.getByLabel('Gym wählen').selectOption({ label: 'McFit Test' });
  await startTraining(page);
  await expect(page.getByTestId('row-name').first()).toBeVisible();
  expect((await exerciseNames(page)).sort()).toEqual([...mcfit].sort());
});

test('Gesammelter Tag (Übungen aller Gyms): beim Start auf die Gyms verteilt, neues Gym übernimmt die letzte Liste', async ({ page }) => {
  await twoGyms(page);
  // Stand von früher nachstellen: 12 Übungen für alle Gyms, in jedem Gym andere davon trainiert
  await page.evaluate(async () => {
    const open = indexedDB.open('gym-tracker-pro');
    const db = await new Promise<IDBDatabase>((ok) => (open.onsuccess = () => ok(open.result)));
    const t = db.transaction(['gyms', 'userGyms', 'planDays', 'planDayExercises', 'sessions', 'sets', 'meta'], 'readwrite');
    const get = <T>(s: string) => new Promise<T[]>((ok) => (t.objectStore(s).getAll().onsuccess = (e) => ok((e.target as IDBRequest).result)));
    const mine = new Set((await get<{ gymId: string }>('userGyms')).map((g) => g.gymId));
    const gyms = (await get<{ id: string; name: string }>('gyms')).filter((g) => mine.has(g.id));
    const day = (await get<{ id: string; name: string }>('planDays')).find((d) => d.name === 'Full Body A')!;
    const ex = ['leg-press', 'chest-press', 'lat-pulldown', 'butterfly', 'leg-extension', 'cable-row', 'hack-squat', 'cable-fly', 'pullup', 'dips', 'hip-thrust', 'calf-raise'];
    for (const p of await get<{ id: string; planDayId: string }>('planDayExercises')) if (p.planDayId === day.id) t.objectStore('planDayExercises').delete(p.id);
    const base = { userId: 'local', updatedAt: 1 };
    ex.forEach((exerciseId, order) => t.objectStore('planDayExercises').put({ ...base, id: `c${order}`, planDayId: day.id, exerciseId, order, sets: 3, repMin: 8, repMax: 12 }));
    const train = (name: string, at: number, list: string[]) => {
      const id = `s${at}`;
      const startedAt = Date.now() - 86400000 * at;
      t.objectStore('sessions').put({ ...base, id, gymId: gyms.find((g) => g.name === name)!.id, planDayId: day.id, startedAt, finishedAt: startedAt + 1 });
      list.forEach((exerciseId, i) =>
        t.objectStore('sets').put({ ...base, id: `${id}-${i}`, sessionId: id, exerciseId, setIndex: 1, weightKg: 20, reps: 10, isWarmup: false, createdAt: startedAt + i }),
      );
    };
    train('Iron Gym Test', 5, ex.slice(0, 5));
    train('McFit Test', 2, ['leg-press', 'hack-squat', 'cable-fly', 'pullup']);
    t.objectStore('meta').delete('gymLists');
    await new Promise((ok) => (t.oncomplete = ok));
  });
  await page.reload();
  const day = page.getByRole('link', { name: /^Full Body A/ });
  // zuletzt im McFit trainiert → dessen Liste
  await expect(day).toContainText('4 Übungen');
  await page.getByLabel('Plan für Gym').selectOption({ label: 'Iron Gym Test' });
  await expect(day).toContainText('5 Übungen');
  await day.click();
  await page.getByRole('button', { name: '+ Übung' }).click();
  // nichts gelöscht: der Rest steht zum Dazunehmen bereit
  await expect(page.getByTestId('parked').getByRole('button')).toHaveCount(7);
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  await page.getByRole('link', { name: 'Plan', exact: true }).click();

  // neues Gym startet mit der zuletzt trainierten Liste statt mit allen 12
  await page.getByRole('button', { name: 'Gym', exact: true }).click();
  await page.getByPlaceholder(/Suchen: Name/).fill('Neu Test');
  await page.getByText('als neues Gym anlegen').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Anlegen' }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  await page.getByRole('link', { name: 'Plan', exact: true }).click();
  await page.getByLabel('Plan für Gym').selectOption({ label: 'Neu Test' });
  await expect(day).toContainText('4 Übungen');
});
