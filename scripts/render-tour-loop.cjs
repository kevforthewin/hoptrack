/**
 * Bilder für die Animation in der Einführung (public/tour/press-loop.webp).
 * Voraussetzung: Dev-Server läuft (npx vite --port 5179). Aufruf:
 *   node scripts/render-tour-loop.cjs <png-ordner> && python3 scripts/pack-tour-loop.py <png-ordner>
 */
const { chromium } = require('playwright');
const out = process.argv[2];
const HALF = 15;
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 360, height: 360 }, deviceScaleFactor: 2 })).newPage();
  for (let i = 0; i <= HALF; i++) {
    const k = (1 - Math.cos((Math.PI * i) / HALF)) / 2;
    await p.goto(`http://localhost:5179/#/dev3d?id=press&k=${k.toFixed(4)}&w=320&h=320&fit=0.8`);
    await p.waitForSelector('[data-ready]', { timeout: 30000 });
    await p.locator('canvas').screenshot({ path: `${out}/${String(i).padStart(2, '0')}.png` });
  }
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
