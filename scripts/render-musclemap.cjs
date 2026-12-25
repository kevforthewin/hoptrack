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
// Reihenfolge = MUSCLE_ORDER (src/domain/planVolume.ts), Index ab 1; dahinter Unterarme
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
  // nur für die Kachel „Unterarme“ – zählt nicht im Wochenplan (nicht in MUSCLE_ORDER)
  ['Unterarme', 'forearm'],
];
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 480, height: 1200 }, deviceScaleFactor: 1 })).newPage();
  const shot = async (view, hl, name) => {
    await p.goto(`http://localhost:5179/#/dev3d?map=${view}&hl=${hl}&w=480&h=1200`);
    await p.waitForSelector('[data-ready]', { timeout: 30000 });
    // direkt aus dem Zeichenpuffer lesen: ein Bildschirmfoto war manchmal schneller als die Anzeige und dann schwarz
    const { url, lit } = await p.evaluate(() => {
      const gl = document.querySelector('canvas');
      const c = Object.assign(document.createElement('canvas'), { width: gl.width, height: gl.height });
      const x = c.getContext('2d');
      x.fillRect(0, 0, c.width, c.height);
      x.drawImage(gl, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      let lit = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 40) lit++;
      return { url: c.toDataURL('image/png'), lit };
    });
    if (lit < 50000) throw new Error(`${name}: Bild ist leer`);
    require('fs').writeFileSync(`${out}/${name}.png`, Buffer.from(url.split(',')[1], 'base64'));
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
