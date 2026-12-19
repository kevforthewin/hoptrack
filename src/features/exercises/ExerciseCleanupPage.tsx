import { tn, tr } from '../../i18n';
/**
 * „Übungen aufräumen“: eigene Varianten (meist aus dem Import) mit der passenden Katalog-Übung zusammenführen.
 * Verlauf, Geräte und Plan-Einträge ziehen mit um. Erreichbar aus der Übungsauswahl und dem Profil.
 */
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowDown, Check, Copy } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Card, PageHeader } from '../../components/ui';
import { ExerciseName } from '../../components/ExerciseName';
import { askConfirm } from '../../components/confirm';
import { CATALOG_EXERCISES } from '../../catalog/catalog';
import { all, getMeta, setMeta } from '../../local/db';
import { mergeExercises, mergeSidedInto } from '../../local/dedupe';
import { splitSide } from '../../domain/exerciseDefaults';
import { cleanupSuggestions, type CleanupSuggestion, type CleanupTarget } from '../../domain/exerciseCleanup';

const CATALOG_IDS = new Set(CATALOG_EXERCISES.map((e) => e.id));

/** Übungen, die der Nutzer bewusst behalten hat – tauchen nicht wieder als „doppelt“ auf */
const KEPT = 'cleanupKept';

export async function loadCleanup(): Promise<CleanupSuggestion[]> {
  const [exercises, kept] = await Promise.all([all('exercises'), getMeta<string[]>(KEPT)]);
  const skip = new Set(kept ?? []);
  return cleanupSuggestions(
    exercises.filter((e) => !CATALOG_IDS.has(e.id) && !e.unilateral && !skip.has(e.id)),
    exercises.filter((e) => CATALOG_IDS.has(e.id)),
  );
}

async function apply(s: CleanupSuggestion, t: CleanupTarget) {
  const ids = s.from.map((e) => e.id);
  if (t.kind === 'keep') return setMeta(KEPT, [...new Set([...((await getMeta<string[]>(KEPT)) ?? []), ...ids])]);
  if (t.kind === 'catalog') return mergeExercises(ids, t.id);
  // Seiten-Varianten: Seiten der Sätze behalten, Übung wird einseitig (Links und Rechts im Training)
  if (t.kind === 'own') return s.from.some((e) => splitSide(e.name).side) ? mergeSidedInto(ids, ids[0], t.name) : mergeExercises(ids, ids[0], t.name);
}

/** Hinweis in der Übungsauswahl, solange es etwas aufzuräumen gibt */
export function CleanupHint() {
  const n = useLiveQuery(async () => (await loadCleanup()).reduce((a, s) => a + s.from.length, 0), []);
  if (!n) return null;
  return (
    <Link to="/exercises/cleanup" className="mb-3 flex items-center gap-2 rounded-2xl bg-amber-500/10 px-3 py-2.5 text-sm text-amber-100">
      <Copy size={16} className="shrink-0 text-amber-300" />
      <span className="flex-1">{tr('{0} {1} doppelt – aufräumen', [n, n === 1 ? tr('Übung ist') : tr('Übungen sind')])}</span>
      <span className="text-amber-300">›</span>
    </Link>
  );
}

export function ExerciseCleanupPage() {
  const nav = useNavigate();
  const data = useLiveQuery(async () => {
    const [suggestions, sets] = await Promise.all([loadCleanup(), all('sets')]);
    const count = new Map<string, number>();
    for (const s of sets) if (!s.isWarmup) count.set(s.exerciseId, (count.get(s.exerciseId) ?? 0) + 1);
    return { suggestions, count };
  }, []);
  const [choice, setChoice] = useState<Record<string, string>>({});
  const [done, setDone] = useState(0);
  const [busy, setBusy] = useState(false);
  const catalogName = new Map(CATALOG_EXERCISES.map((e) => [e.id, e.name]));

  const targetOf = (s: CleanupSuggestion): CleanupTarget => {
    const c = choice[s.key];
    if (c === 'catalog') return { kind: 'catalog', id: s.catalogId };
    if (c === 'own' && s.ownName) return { kind: 'own', name: s.ownName };
    if (c === 'keep') return { kind: 'keep' };
    return s.target;
  };
  const value = (t: CleanupTarget) => t.kind;

  const mergeAll = async () => {
    if (!data) return;
    const todo = data.suggestions;
    const merges = todo.filter((s) => targetOf(s).kind !== 'keep').length;
    // nur beim Zusammenführen nachfragen – Behalten ändert nichts an den Daten
    if (
      merges &&
      !(await askConfirm(tr('{0} {1} zusammenführen? Dein Verlauf bleibt vollständig erhalten.', [merges, merges === 1 ? tr('Gruppe') : tr('Gruppen')]), {
        ok: tr('Zusammenführen'),
        danger: false,
      }))
    )
      return;
    setBusy(true);
    try {
      for (const s of todo) await apply(s, targetOf(s));
    } finally {
      setBusy(false);
    }
    setDone((d) => d + todo.filter((s) => targetOf(s).kind !== 'keep').reduce((a, s) => a + s.from.length, 0));
  };

  return (
    <>
      <PageHeader title={tr('Übungen aufräumen')} back={() => nav(-1)} />
      {!data ? null : data.suggestions.length === 0 ? (
        <Card className="flex items-center gap-3">
          <Check size={20} className="shrink-0 text-emerald-400" />
          <span className="text-sm">{tr('{0}Alles aufgeräumt.', [done ? tn(done, '{0} Übung zusammengeführt. ', '{0} Übungen zusammengeführt. ') : ''])}</span>
        </Card>
      ) : (
        <div className="space-y-3 pb-28">
          <p className="text-sm text-slate-400">
            {tr(
              'Diese Übungen stammen aus deinem Import und entsprechen einer Übung aus dem Katalog. Beim Zusammenführen ziehen Verlauf, Geräte und Pläne mit um – es geht nichts verloren.',
            )}
          </p>
          {data.suggestions.map((s) => {
            const t = targetOf(s);
            return (
              <Card key={s.key} className="space-y-2">
                <ul className="space-y-1">
                  {s.from.map((e) => (
                    <li key={e.id} className="flex items-baseline justify-between gap-3">
                      <ExerciseName name={e.name} className="text-sm font-medium" />
                      <span className="shrink-0 text-xs text-slate-500">{tn(data.count.get(e.id) ?? 0, '{0} Set', '{0} Sets')}</span>
                    </li>
                  ))}
                </ul>
                <ArrowDown size={16} className="text-slate-500" />
                <select className="input" value={value(t)} onChange={(e) => setChoice({ ...choice, [s.key]: e.target.value })}>
                  <option value="catalog">{catalogName.get(s.catalogId)}</option>
                  {s.ownName && <option value="own">{tr('Eine eigene Übung: {0}', [s.ownName])}</option>}
                  <option value="keep">{tr('Nicht zusammenführen')}</option>
                </select>
                {s.ownName && t.kind === 'catalog' && (
                  <p className="text-xs text-slate-500">
                    {tr('Einseitig trainiert? Dann ist „Eine eigene Übung“ besser – einseitige Gewichte sind nicht mit beidseitigen vergleichbar.')}
                  </p>
                )}
                {data.suggestions.length > 1 && (
                  <Button
                    variant="secondary"
                    className="w-full"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await apply(s, t);
                        if (t.kind !== 'keep') setDone((d) => d + s.from.length);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    {t.kind === 'keep' ? tr('Behalten') : tr('Zusammenführen')}
                  </Button>
                )}
              </Card>
            );
          })}
          <div className="vv-fix fixed inset-x-0 bottom-0 z-20 bg-black/95 px-4 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-3">
            <Button className="mx-auto block w-full max-w-lg" disabled={busy} onClick={mergeAll}>
              {busy
                ? tr('Einen Moment …')
                : data.suggestions.length > 1
                  ? tr('Alle übernehmen')
                  : data.suggestions.some((s) => targetOf(s).kind !== 'keep')
                    ? tr('Zusammenführen')
                    : tr('Behalten')}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
