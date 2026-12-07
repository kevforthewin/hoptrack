/**
 * Eigene Übungen aufräumen: Varianten (meist aus dem Import der alten App), die einer Katalog-Übung entsprechen,
 * werden zum Zusammenführen vorgeschlagen – z. B. „Kabel-Seitheben (links)“ + „(rechts)“ → „Seitheben (Kabel)“,
 * „Schrägbankdrücken Kurzhantel 30°“ + „45°“ → „Schrägbankdrücken (Kurzhantel)“.
 *
 * Einarmige/einbeinige Varianten werden standardmäßig zu EINER eigenen Übung ohne Seite zusammengelegt
 * („Kabel-Trizepsdrücken einarmig“), weil ihre Gewichte nicht mit der beidseitigen Katalog-Übung vergleichbar sind.
 */
import { matchCatalog } from '../import/legacyBackup';
import { splitSide } from './exerciseDefaults';

export interface CleanupExercise {
  id: string;
  name: string;
  type: string;
}

export type CleanupTarget = { kind: 'catalog'; id: string } | { kind: 'own'; name: string } | { kind: 'keep' };

export interface CleanupSuggestion {
  /** stabiler Schlüssel (Katalog-Ziel + Gruppe) */
  key: string;
  from: CleanupExercise[];
  /** passende Katalog-Übung */
  catalogId: string;
  /** Name, falls die Varianten eine eigene Übung bleiben sollen (nur bei einseitigen Varianten) */
  ownName?: string;
  /** Vorschlag */
  target: CleanupTarget;
}

const ONE_SIDED = /einarmig|einbeinig|einseitig/i;

export function cleanupSuggestions(own: CleanupExercise[], catalog: CleanupExercise[]): CleanupSuggestion[] {
  const cat = new Map(catalog.map((e) => [e.id, e]));
  const groups = new Map<string, { catalogId: string; sided: boolean; from: CleanupExercise[] }>();
  for (const e of own) {
    const { base, side } = splitSide(e.name);
    const id = matchCatalog(base);
    const c = id ? cat.get(id) : undefined;
    if (!c || c.type !== e.type) continue;
    const sided = !!side || ONE_SIDED.test(base);
    const key = `${c.id}:${sided ? 'sided' : 'plain'}`;
    const g = groups.get(key) ?? { catalogId: c.id, sided, from: [] };
    g.from.push(e);
    groups.set(key, g);
  }
  return [...groups.entries()]
    .map(([key, g]): CleanupSuggestion => {
      const from = [...g.from].sort((a, b) => a.name.localeCompare(b.name, 'de'));
      if (!g.sided)
        return {
          key,
          from,
          catalogId: g.catalogId,
          target: { kind: 'catalog', id: g.catalogId },
        };
      // Name ohne Seite: bevorzugt eine Variante mit „einarmig/einbeinig“, sonst „… (einseitig)“
      const bases = from.map((e) => splitSide(e.name).base);
      const withWord = bases.filter((b) => ONE_SIDED.test(b)).sort((a, b) => b.length - a.length)[0];
      const ownName = withWord ?? `${bases[0]} (einseitig)`;
      // Seiten-Varianten bleiben einseitig (eigene Übung mit Links/Rechts); „einarmig“ ohne Seite ebenso
      const target: CleanupTarget = { kind: 'own', name: ownName };
      return { key, from, catalogId: g.catalogId, ownName, target };
    })
    .filter((s) => !(s.target.kind === 'own' && s.from.length === 1 && s.from[0].name === s.ownName)); // schon aufgeräumt
}
