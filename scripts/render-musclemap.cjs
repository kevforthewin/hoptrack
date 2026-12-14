/**
 * Muskelkarte (public/anatomy) aus der 3D-Figur der App rendern.
 * Voraussetzung: Dev-Server läuft (npx vite --port 5179). Aufruf:
 *   node scripts/render-musclemap.cjs <png-ordner>
 *   python3 scripts/pack-dollmap.py <png-ordner> public/anatomy
 * Je Ansicht ein Grundbild ohne Einfärbung und je Muskelgruppe ein Bild, in dem nur diese Gruppe orange ist;
 * das Pack-Skript bildet daraus die Label-Karte.
 */
const { chromium } = require('playwright');
const [, , out] = process.argv;
// Reihenfolge = MUSCLE_ORDER (src/domain/planVolume.ts), Index ab 1
const GROUPS = [
  ['Brust', 'chest'],
  ['Schultern', 'frontDelt,sideDelt'],
  ['Hintere Schulter', 'rearDelt'],
  ['Rücken', 'lats'],
  ['Nacken', 'traps'],
  ['Bizeps', 'biceps'],
  ['Trizeps', 'triceps'],
  ['Bauch', 'abs'],
  ['Unterer Rücken', 'lowerBack'],
  ['Quadrizeps', 'quads'],
  ['Beinbeuger', 'hamstrings'],
  ['Gesäß', 'glutes'],
  ['Adduktoren', 'adductors'],
  ['Abduktoren', 'abductors'],
  ['Waden', 'calves'],
];
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 480, height: 1200 }, deviceScaleFactor: 1 })).newPage();
  const shot = async (view, hl, name) => {
    await p.goto(`http://localhost:5179/#/dev3d?map=${view}&hl=${hl}&w=480&h=1200`);
    await p.waitForSelector('[data-ready]', { timeout: 30000 });
    await p.locator('canvas').screenshot({ path: `${out}/${name}.png`, omitBackground: true });
  };
  for (const view of ['front', 'back']) {
    await shot(view, '', view);
    for (let i = 0; i < GROUPS.length; i++) await shot(view, GROUPS[i][1], `${view}-g${i + 1}`);
  }
  require('fs').writeFileSync(`${out}/meta.json`, JSON.stringify({ groups: GROUPS.map((g) => g[0]), width: 480, height: 1200 }));
  console.log('fertig');
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
