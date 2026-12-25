import { tr } from '../../i18n';
/**
 * „Gym-Basics“: kompakter Leitfaden für Einsteiger im Plan-Tab (höchstens rund zwei Bildschirmlängen).
 * Reihenfolge wie im Gym: Plan lesen → aufwärmen → Gewicht → Ausführung → Pause → steigern → Woche. Alltagssprache zuerst, Fachbegriff daneben.
 * Jede Aussage ist durch die Studien unter „Quellen“ gedeckt; jede „HopTrack“-Zeile beschreibt etwas, das es in der App wirklich gibt.
 */
import { useEffect, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowRight, ChevronRight, GraduationCap } from 'lucide-react';
import { getMeta, setMeta } from '../../local/db';
import { Link, useNavigate } from 'react-router-dom';
import { InfoButton, InfoSection, PageHeader } from '../../components/ui';

/** Überschrift in Alltagssprache, Fachbegriff in Grau daneben */
function Point({ title, term, hop, children }: { title: string; term?: string; hop?: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="flex flex-wrap items-baseline gap-x-2 font-semibold text-white">
        {title}
        {term && <span className="text-[13px] font-normal text-slate-500">{term}</span>}
      </h3>
      <div className="mt-0.5 text-sm leading-relaxed text-slate-300">{children}</div>
      {hop && (
        <p className="mt-1 text-[13px] leading-snug text-goal-light/90">
          <span className="font-semibold">HopTrack · </span>
          {hop}
        </p>
      )}
    </section>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="label">{title}</h2>
      <div className="space-y-3.5 rounded-card bg-slate-900 p-4">{children}</div>
    </section>
  );
}

/** Beispiel zum Steigern: erst mehr Reps, dann mehr Gewicht */
function OverloadExample() {
  const steps = [
    [tr('Start'), '3 × 8', '40 kg'],
    [tr('Mehr Reps'), '3 × 12', '40 kg'],
    [tr('Mehr kg'), '3 × 8', tr('42,5 kg')],
  ];
  return (
    <ol className="my-2 flex items-center gap-1">
      {steps.map(([label, reps, kg], i) => (
        <li key={label} className="contents">
          {i > 0 && <ArrowRight size={14} className="shrink-0 text-slate-600" aria-hidden />}
          <span className="min-w-0 flex-1 rounded-xl bg-slate-800 px-1 py-1.5 text-center">
            <span className="block text-xs text-slate-400">{label}</span>
            <span className="block font-semibold tabular-nums text-white">{reps}</span>
            <span className="block text-xs tabular-nums text-slate-300">{kg}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function Sources() {
  return (
    <InfoButton title={tr('Quellen')}>
      <InfoSection title={tr('Grundlage')}>
        <p>{tr('Empfehlungen des American College of Sports Medicine von 2026 (Currier et al.). Sie fassen 137 Übersichtsarbeiten mit über 30.000 Menschen zusammen.')}</p>
      </InfoSection>
      <InfoSection title={tr('Im Einzelnen')}>
        <ul className="space-y-1.5">
          <li>{tr('Reps in Reserve: Refalo 2023, Grgic 2022, Robinson 2024')}</li>
          <li>{tr('Ausführung: Pallarés 2021')}</li>
          <li>{tr('Pausen: Singer 2024')}</li>
          <li>{tr('Steigern: Plotkin 2022, Kassiano 2026')}</li>
          <li>{tr('Sets pro Woche: Pelland 2026')}</li>
          <li>{tr('Maschinen und Free Weights: Haugen 2023')}</li>
          <li>{tr('Eiweiß: Morton 2018')}</li>
          <li>{tr('Muskelkater und Muskelaufbau: Damas 2018')}</li>
        </ul>
      </InfoSection>
      <InfoSection title={tr('Wie sicher ist das?')}>
        <p>{tr('Studien zeigen Durchschnittswerte. Was bei dir gut funktioniert, kann etwas abweichen.')}</p>
      </InfoSection>
    </InfoButton>
  );
}

/** Ob der Guide schon einmal geöffnet wurde (undefined = lädt noch) */
export const useGuideSeen = () => useLiveQuery(async () => (await getMeta<boolean>('guideSeen')) ?? false, []);

/** Kachel im Plan-Tab: vor dem ersten Öffnen als Einladung oben, danach als Nachschlage-Eintrag unten */
export function GuideTile({ seen }: { seen: boolean }) {
  return (
    <Link to="/plan/einstieg" className="flex items-center gap-3 rounded-card bg-slate-900 px-4 py-3 transition-transform duration-150 active:scale-[0.98]">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-goal/15 text-goal">
        <GraduationCap size={19} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{seen ? tr('Gym-Basics') : tr('Neu im Krafttraining?')}</span>
        <span className="block text-sm text-slate-400">{seen ? tr('Gewicht, Pausen, Steigern – zum Nachlesen') : tr('Die Gym-Basics in zwei Minuten')}</span>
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
      <PageHeader title={tr('Gym-Basics')} subtitle={tr('Krafttraining einfach erklärt')} back={() => nav(-1)} right={<Sources />} />
      <div className="space-y-5" data-testid="guide">
        <Block title={tr('Im Training')}>
          <Point title={tr('Deinen Plan lesen')} term={tr('Sets & Reps')}>
            {tr('„3 × 8–12“ heißt: 3 Sets mit je 8 bis 12 Reps. Ein Rep ist eine Wiederholung, ein Set sind mehrere Reps am Stück. Dazwischen machst du Pause.')}
          </Point>
          <Point title={tr('Aufwärmen')} term={tr('Warm-up')}>
            {tr('Mach vor der ersten Übung 1–2 leichte Sets mit etwa der Hälfte deines Gewichts. So wirst du warm und übst gleich die Bewegung.')}
          </Point>
          <Point title={tr('Das richtige Gewicht')} term={tr('Reps in Reserve, kurz RIR')} hop={tr('merkt sich dein Gewicht an jedem Gerät.')}>
            {tr('Starte lieber zu leicht. Das Gewicht passt, wenn am Ende eines Sets noch 1–3 saubere Reps möglich wären. Bis gar nichts mehr geht, musst du nicht trainieren.')}
          </Point>
          <Point title={tr('Saubere Ausführung')} term={tr('Range of Motion')} hop={tr('zeigt dir die Bewegung in 3D. Tipp dafür im Training auf das Bild.')}>
            {tr('Bewege das Gewicht ohne Schwung und lass es kontrolliert ab. Geh so weit, wie es ohne Schmerzen geht, und atme weiter.')}
          </Point>
          <Point title={tr('Pause zwischen den Sets')} term={tr('Rest')} hop={tr('startet den Rest Timer nach jedem Set.')}>
            {tr('2–3 Minuten nach großen Übungen wie Beinpresse oder Rudern (Compound), 1–2 Minuten nach kleinen wie Curls (Isolation).')}
          </Point>
          <Point title={tr('Mit der Zeit steigern')} term={tr('Progressive Overload')} hop={tr('zeigt dir je Übung dein nächstes Ziel.')}>
            {tr('Damit du dauerhaft Fortschritte machst, wird es nach und nach schwerer: erst mehr Reps, dann mehr Gewicht.')}
            <OverloadExample />
            {tr('Nicht jedes Mal geht mehr, das ist normal.')}
          </Point>
        </Block>
        <Block title={tr('Deine Woche')}>
          <Point title={tr('Wie oft und wie viel?')} term={tr('Frequenz & Volumen')} hop={tr('zeigt dir im Plan, ob jeder Muskel genug Sets bekommt.')}>
            {tr('2–3 Trainings pro Woche reichen am Anfang. Ab etwa 6 Sets pro Muskel und Woche kommst du gut voran, für mehr Muskelaufbau sind 10 oder mehr sinnvoll.')}
          </Point>
          <Point title={tr('Maschinen oder Free Weights?')}>
            {tr('Muskeln baust du mit beidem gleich gut auf. Maschinen führen die Bewegung, das macht den Einstieg leichter.')}
          </Point>
          <Point title={tr('Schlafen und essen')} term={tr('Regeneration')}>
            {tr('Gut sind 7–9 Stunden Schlaf und bis zu 1,6 g Eiweiß pro kg Körpergewicht am Tag. Bei 70 kg sind das rund 110 g.')}
          </Point>
          <Point title={tr('Muskelkater')}>{tr('Am Anfang normal, wird aber schnell weniger. Er zeigt nicht, wie gut dein Training war. Bei stechenden Schmerzen hör auf.')}</Point>
        </Block>
      </div>
      <p className="mt-5 rounded-card bg-goal/10 px-4 py-3 text-sm text-goal-light">
        <span className="block font-semibold text-white">{tr('Dranbleiben zählt am meisten')}</span>
        {tr('Stärker wirst du oft schon in den ersten Wochen, sichtbare Muskeln brauchen eher Monate. Fällt ein Training aus, mach einfach mit dem nächsten weiter.')}
      </p>
      <p className="mt-3 px-1 text-xs text-slate-500">
        {tr('Vorerkrankung, Verletzung oder schwanger? Sprich vorher mit deinem Arzt oder deiner Ärztin.')}{' '}
        <Link to="/rechtliches?s=gesundheit" className="underline underline-offset-2">
          {tr('Mehr dazu')}
        </Link>
      </p>
    </>
  );
}
