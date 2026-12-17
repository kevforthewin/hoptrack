import { tr } from '../../i18n';
/**
 * „Das 1×1 im Krafttraining“: kompakter Einsteiger-Leitfaden im Tab Übungen (höchstens zwei Bildschirmlängen).
 * Inhalte nach ACSM Position Stand 2026 und Meta-Analysen zu Volumen, Nähe zum Muskelversagen und Satzpausen.
 * Jede „HopTrack“-Zeile beschreibt eine Funktion, die es in der App wirklich gibt.
 */
import { useEffect, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight, GraduationCap } from 'lucide-react';
import { getMeta, setMeta } from '../../local/db';
import { Link, useNavigate } from 'react-router-dom';
import { BarChart3, Battery, Dumbbell, Gauge, Repeat, Timer, TrendingUp } from 'lucide-react';
import { PageHeader } from '../../components/ui';

function Point({ icon, title, hop, children }: { icon: ReactNode; title: string; hop?: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="flex items-center gap-2 font-semibold text-white">
        <span className="text-orange-400">{icon}</span>
        {title}
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-slate-400">{children}</p>
      {hop && (
        <p className="mt-1.5 text-[13px] leading-snug text-emerald-300/90">
          <span className="font-semibold">HopTrack · </span>
          {hop}
        </p>
      )}
    </section>
  );
}

/** Ob der Guide schon einmal geöffnet wurde (undefined = lädt noch) */
export const useGuideSeen = () => useLiveQuery(async () => (await getMeta<boolean>('guideSeen')) ?? false, []);

/** Kachel im Plan-Tab: vor dem ersten Öffnen als Einladung oben, danach als Nachschlage-Eintrag unten */
export function GuideTile({ seen }: { seen: boolean }) {
  return (
    <Link to="/plan/einstieg" className="flex items-center gap-3 rounded-card bg-slate-900 px-4 py-3 transition-transform duration-150 active:scale-[0.98]">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-orange-500/15 text-orange-400">
        <GraduationCap size={19} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{seen ? tr('Unser 1×1-Guide für dich') : tr('Neu im Krafttraining?')}</span>
        <span className="block text-sm text-slate-400">{seen ? tr('Progressive Overload, RIR, Pausen – zum Nachlesen') : tr('Das 1×1 in zwei Minuten')}</span>
      </span>
      <ChevronRight size={18} className="text-slate-500" />
    </Link>
  );
}

export function GuidePage() {
  const nav = useNavigate();
  useEffect(() => {
    setMeta('guideSeen', true);
  }, []);
  return (
    <>
      <PageHeader title={tr('Das 1×1 im Krafttraining')} subtitle={tr('Die Grundlagen hinter deinem Plan – nach aktuellem Forschungsstand')} back={() => nav(-1)} />
      <div className="space-y-4 rounded-card bg-slate-900 p-4" data-testid="guide">
        <Point
          icon={<TrendingUp size={17} strokeWidth={2.2} />}
          title={tr('Progressive Overload')}
          hop={tr('zeigt dir je Übung dein letztes Ergebnis, ein Ziel für heute und wann du steigern kannst.')}
        >
          {tr(
            'Muskeln wachsen nur, wenn die Belastung über die Zeit steigt. Bewährt ist die Double Progression: erst Wiederholungen steigern, am oberen Ende (z. B. 3 × 12) das Gewicht erhöhen und wieder unten beginnen.',
          )}
        </Point>
        <Point icon={<Repeat size={17} strokeWidth={2.2} />} title={tr('Sätze & Wiederholungsbereich')} hop={tr('gibt Sätze und Bereich je Übung vor – jederzeit anpassbar.')}>
          {tr(
            'Bei den meisten Übungen ist ein Start mit 2–3 Arbeitssätzen sinnvoll – Mehrgelenksübungen wie Kniebeuge oder Rudern eher mit 6–10, Isolationsübungen wie Seitheben oder Curls eher mit 10–15 Wiederholungen.',
          )}
        </Point>
        <Point icon={<Gauge size={17} strokeWidth={2.2} />} title={tr('Reps in Reserve (RIR)')}>
          {tr(
            'Wie viele saubere Wiederholungen noch gegangen wären. Beende Arbeitssätze mit 1–3 RIR: Muskelversagen bringt laut Studienlage kaum mehr Wachstum, kostet aber deutlich mehr Erholung.',
          )}
        </Point>
        <Point icon={<BarChart3 size={17} strokeWidth={2.2} />} title={tr('Volumen & Frequenz')} hop={tr('zeigt im Plan das „Wochenvolumen“ je Muskel.')}>
          {tr('Harte Sätze pro Muskelgruppe und Woche: rund 10 sind ein solides Ziel, anfangs reicht weniger. Jede Muskelgruppe mindestens 2× pro Woche.')}
        </Point>
        <Point
          icon={<Dumbbell size={17} strokeWidth={2.2} />}
          title={tr('Technik & Range of Motion')}
          hop={tr('zeigt jede Übung als 3D-Animation mit Zielmuskeln und typischen Fehlern.')}
        >
          {tr('Voller Bewegungsumfang, kontrollierte Exzentrik (ca. 2 s ablassen), kein Schwung. Startgewicht: das untere Ende des Bereichs sauber mit 2–3 RIR.')}
        </Point>
        <Point icon={<Timer size={17} strokeWidth={2.2} />} title={tr('Aufwärmen & Satzpausen')} hop={tr('startet den Pausentimer nach jedem Satz automatisch.')}>
          {tr('1–2 leichte Aufwärmsätze vor der ersten Übung. Pausen: 2–3 min bei Mehrgelenks-, 1–2 min bei Isolationsübungen – unter einer Minute leidet der nächste Satz.')}
        </Point>
        <Point icon={<Battery size={17} strokeWidth={2.2} />} title={tr('Regeneration & Deload')} hop={tr('erkennt Stagnation und plant auf Wunsch Deload-Wochen ein.')}>
          {tr('Wachstum passiert in der Pause: 7–9 h Schlaf, ca. 1,6 g Eiweiß pro kg Körpergewicht täglich. Bei Stagnation hilft eine Woche mit weniger Volumen.')}
        </Point>
      </div>
      <p className="mt-4 rounded-card bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
        <span className="block font-semibold text-white">{tr('Konstanz schlägt Perfektion')}</span>
        {tr('Der größte Effekt kommt vom regelmäßigen Training selbst – nicht vom perfekten Plan.')}
      </p>
      <p className="mt-3 px-1 text-xs text-slate-500">
        {tr('Grundlage: ACSM Position Stand 2026 und aktuelle Meta-Analysen. Bei Schmerzen abbrechen.')}{' '}
        <Link to="/rechtliches?s=gesundheit" className="underline underline-offset-2">
          {tr('Mehr dazu')}
        </Link>
      </p>
    </>
  );
}
