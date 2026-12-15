/**
 * Sammelt alle zu übersetzenden Texte und prüft, dass das englische Wörterbuch sie abdeckt.
 * EXTRACT=1 npx vitest run src/i18n/keys.test.ts → schreibt fehlende Schlüssel nach scripts/i18n-missing.json
 */
import { describe, expect, it } from 'vitest';
import fs from 'fs';
import path from 'path';
import { CATALOG_EXERCISES } from '../catalog/catalog';
import { ALL_MOVEMENTS } from '../domain/exerciseLibrary';
import { tipsFor, TIP_IDS } from '../domain/exerciseTips';
import { secondaryOf } from '../domain/muscles';
import { splitName } from '../components/ExerciseName';
import { en } from './en';

function walk(dir: string, out: string[] = []) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(f) && !/\.test\./.test(f) && !p.includes(`${path.sep}dev${path.sep}`)) out.push(p);
  }
  return out;
}

export function collectKeys(): Set<string> {
  const keys = new Set<string>();
  for (const f of walk(path.resolve(__dirname, '..'))) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(/\btr\(\s*'((?:[^'\\]|\\.)*)'/g)) keys.add(m[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\'));
    // tr(bedingung ? 'a' : 'b', …)
    for (const m of src.matchAll(/\btr\(\s*[^'(),]*\?\s*'((?:[^'\\]|\\.)*)'\s*:\s*'((?:[^'\\]|\\.)*)'/g)) [m[1], m[2]].forEach((k) => keys.add(k.replace(/\\'/g, "'")));
    // tr(a ? 'x' : b ? 'y' : 'z', …)
    for (const m of src.matchAll(/\btr\(\s*[^'(),]*\?\s*'((?:[^'\\]|\\.)*)'\s*:\s*[^'(),]*\?\s*'((?:[^'\\]|\\.)*)'\s*:\s*'((?:[^'\\]|\\.)*)'/g))
      [m[1], m[2], m[3]].forEach((k) => keys.add(k.replace(/\\'/g, "'")));
    // tn(n, 'Einzahl', 'Mehrzahl')
    for (const m of src.matchAll(/\btn\([^'()]*(?:\([^()]*\))?[^'()]*,\s*'((?:[^'\\]|\\.)*)',\s*'((?:[^'\\]|\\.)*)'/g))
      [m[1], m[2]].forEach((k) => keys.add(k.replace(/\\'/g, "'")));
  }
  const name = (n?: string) => {
    if (!n) return;
    keys.add(n);
    const { title, tags } = splitName(n);
    keys.add(title);
    tags.forEach((t) => keys.add(t));
  };
  for (const e of CATALOG_EXERCISES) {
    name(e.name);
    if (e.muscleGroup) keys.add(e.muscleGroup);
    secondaryOf(e.id).forEach((m) => keys.add(m));
  }
  for (const m of ALL_MOVEMENTS as { setup?: string; steps?: string[]; mistake?: string }[]) {
    if (m.setup) keys.add(m.setup);
    m.steps?.forEach((s) => keys.add(s));
    if (m.mistake) keys.add(m.mistake);
  }
  TIP_IDS.forEach((id) => tipsFor(id).forEach((t) => keys.add(t)));
  ['Sonstiges', 'links + rechts', 'Unterer Rücken', 'Adduktoren', 'Abduktoren', 'Nacken'].forEach((k) => keys.add(k));
  keys.delete('');
  return keys;
}

describe('i18n', () => {
  it('englisches Wörterbuch deckt alle Texte ab', () => {
    const keys = collectKeys();
    // nur Schlüssel mit Buchstaben, die nicht schon englisch/neutral sind, müssen übersetzt sein
    const missing = [...keys].filter((k) => /[A-Za-zÄÖÜäöüß]/.test(k) && !(k in en));
    if (process.env.EXTRACT) fs.writeFileSync(path.resolve(__dirname, '../../scripts/i18n-missing.json'), JSON.stringify(missing, null, 1));
    expect(missing.length, `fehlend: ${missing.slice(0, 20).join(' | ')}`).toBe(0);
  });
});

describe('tr', () => {
  it('blendet den Kontext nach | im Deutschen aus', async () => {
    const { t } = await import('./index');
    expect(t('Geräte|Anzahl')).toBe('Geräte');
  });
});
