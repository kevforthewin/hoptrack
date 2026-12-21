/**
 * Rendert eine Übung als Videoschleife (public/technik-video/<key>.mp4): die 3D-Figur aus /dev3d,
 * eine Wiederholung (3,4 s, 25 fps, gleicher Ablauf wie die 3D-Ansicht), feste Kamera.
 * Voraussetzung: Dev-Server läuft (npx vite --port 5179) und ffmpeg ist installiert. Aufruf:
 *   node scripts/render-technik-video.cjs <arbeitsordner> <key> "<dev3d-parameter>"
 * Beispiel:
 *   node scripts/render-technik-video.cjs /tmp/tv squat "id=squat&bg=%23161618&az=25&el=18&fit=1.2"
 */
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const [, , work, key, q] = process.argv;
const FPS = 25;
const PERIOD = 3.4; // wie PERIOD in Exercise3D
const ease = (u) => 0.5 - Math.cos(Math.PI * u) / 2;
// wie cycle() in src/domain/movement.ts
const cycle = (x) => (x < 0.1 ? 0 : x < 0.45 ? ease((x - 0.1) / 0.35) : x < 0.55 ? 1 : x < 0.95 ? 1 - ease((x - 0.55) / 0.4) : 0);
(async () => {
  const n = Math.round(FPS * PERIOD);
  const ks = Array.from({ length: n }, (_, i) => Math.round(cycle(i / n) * 500) / 500);
  const dir = path.join(work, key);
  fs.mkdirSync(dir, { recursive: true });
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 360, height: 400 }, deviceScaleFactor: 2 })).newPage();
  // jede Stellung nur einmal rendern (Haltephasen wiederholen dasselbe Bild)
  for (const k of new Set(ks)) {
    await p.goto(`http://localhost:5179/#/dev3d?${q}&k=${k}&w=360&h=400`);
    await p.waitForSelector('[data-ready]', { timeout: 60000 });
    await p.locator('canvas').screenshot({ path: path.join(dir, `k${k.toFixed(3)}.png`) });
  }
  await b.close();
  const list = ks.map((k) => `file 'k${k.toFixed(3)}.png'\nduration ${1 / FPS}`).join('\n') + `\nfile 'k${ks.at(-1).toFixed(3)}.png'\n`;
  fs.writeFileSync(path.join(dir, 'list.txt'), list);
  const out = path.resolve(__dirname, '..', 'public', 'technik-video', `${key}.mp4`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    path.join(dir, 'list.txt'),
    '-vf',
    'fps=25,format=yuv420p',
    '-c:v',
    'libx264',
    '-preset',
    'slow',
    '-crf',
    '24',
    '-movflags',
    '+faststart',
    '-an',
    out,
  ]);
  console.log('fertig', out);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
