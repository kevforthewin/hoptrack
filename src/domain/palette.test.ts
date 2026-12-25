import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAP_COLORS } from './muscleMap';
import { BRAND } from './palette';

/** Ein Farbschema für die ganze App (siehe palette.ts): fremde Töne fallen hier auf, bevor sie live gehen. */
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return ['three', 'dev', 'i18n'].includes(e.name) ? [] : files(p);
    return /\.(tsx?|css)$/.test(e.name) && !e.name.includes('.test.') ? [p] : [];
  });
const hits = (re: RegExp) => files('src').flatMap((p) => (readFileSync(p, 'utf8').match(re) ?? []).map((m) => `${p}: ${m}`));

describe('Farbschema', () => {
  it('nutzt nur die eigenen Farbnamen, keine Tailwind-Buntfarben außer Rot', () => {
    expect(
      hits(
        /\b(?:bg|text|border|ring|fill|stroke|from|via|to|shadow|decoration|accent)-(?:emerald|green|lime|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|orange|amber|yellow)-\d+/g,
      ),
    ).toEqual([]);
  });
  it('kennt nur ein Orange und kein Grün', () => {
    expect(hits(/#(?:ff6a2c|ff8a50|fb923c|f58a42|ee6c1c|f38f4c|34d399|30d158|10b981)\b/gi)).toEqual([]);
  });
  it('Knöpfe, Muskelfigur und App-Icon haben dasselbe Orange', () => {
    const hex = (c: readonly number[]) => '#' + c.map((x) => x.toString(16).padStart(2, '0')).join('');
    expect(readFileSync('tailwind.config.js', 'utf8')).toContain(`goal: { DEFAULT: '${BRAND}'`);
    expect(readFileSync('public/icon.svg', 'utf8')).toContain(BRAND);
    expect([hex(MAP_COLORS.strong), hex(MAP_COLORS.enough)]).toEqual([BRAND, BRAND]);
  });
});
