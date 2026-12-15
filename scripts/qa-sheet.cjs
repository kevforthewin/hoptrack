/**
 * Prüfbogen für die 3D-Übungen: je Übung 3 Phasen (Start, Mitte, Ende) × 4 Blickwinkel, nah wie beim Zoomen auf dem Handy,
 * dazu eine Gesamtansicht. Vor jedem Push von Figur- oder Bewegungsänderungen ansehen.
 * Voraussetzung: Dev-Server (npx vite --port 5179). Aufruf:
 *   node scripts/qa-sheet.cjs <ordner> <id1,id2,...|alle>
 *   python3 scripts/qa-sheet.py <ordner>   → <ordner>/<id>.jpg
 */
const fs = require('fs');
const { chromium } = require('playwright');
const [, , out, which] = process.argv;
const ids = which === 'alle' ? fs.readdirSync('public/technik').map((f) => f.replace('.webp', '')) : which.split(',');
const PH = [0, 0.5, 1];
const AZ = [0, 90, 180, 270];
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 900, height: 900 }, deviceScaleFactor: 1 })).newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  fs.mkdirSync(out, { recursive: true });
  for (const id of ids) {
    const shots = [['full', `id=${id}&k=1&w=420&h=420`]];
    for (const k of PH) for (const az of AZ) shots.push([`k${k}-a${az}`, `id=${id}&k=${k}&az=${az}&d=2&d=1.5&w=420w=420&h=420`]);
    for (const [n, q] of shots) {
      await p.goto(`http://localhost:5179/#/dev3d?${q}`);
      await p.reload();
      await p.waitForSelector('[data-ready]', { timeout: 30000 });
      await p.locator('canvas').first().screenshot({ path: `${out}/${id}__${n}.png` });
    }
  }
  console.log('fertig', ids.length, 'Fehler', errs.slice(0, 3));
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
