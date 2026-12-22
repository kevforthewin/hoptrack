/**
 * Muskelbilder der Trainingsansicht rendern (public/muskeln).
 * Voraussetzung: Dev-Server läuft (npx vite --port 5179). Aufruf:
 *   node scripts/render-muskeln.cjs <png-ordner> <key1,key2,…> [nur-standbild]
 *   python3 scripts/pack-muskeln.py <png-ordner>
 * Schlüssel: src/domain/muscleShot.ts, Ansicht und Faserverlauf: src/dev/DevMuskeln.tsx
 */
const { chromium } = require('playwright');
const fs = require('fs');
const [, , out, keys, still] = process.argv;
const FRAMES = 30;
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 560, height: 560 } });
  p.on('pageerror', (e) => console.log('Fehler', e.message));
  await p.goto('http://localhost:5179/#/dev3d?muskeln=1');
  await p.waitForSelector('[data-ready]', { timeout: 30000 });
  const shot = async (key, wave, name) => {
    const url = await p.evaluate(([k, w]) => window.renderMuscle(k, w), [key, wave]);
    fs.writeFileSync(`${out}/${name}.png`, Buffer.from(url.split(',')[1], 'base64'));
  };
  for (const key of keys.split(',')) {
    await shot(key, undefined, key);
    if (!still) for (let i = 0; i < FRAMES; i++) await shot(key, i / FRAMES, `${key}_${String(i).padStart(2, '0')}`);
  }
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
