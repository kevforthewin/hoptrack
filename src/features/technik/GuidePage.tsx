import { tr } from '../../i18n';
/** „Das 1×1 im Krafttraining“: kurzer Einsteiger-Leitfaden im Tab Übungen – höchstens zwei Bildschirmlängen */
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarCheck, Dumbbell, Flame, Moon, Repeat, Timer, TrendingUp } from 'lucide-react';
import { PageHeader } from '../../components/ui';

function Point({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="flex gap-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-800 text-orange-400">{icon}</span>
      <div className="min-w-0">
        <h2 className="font-semibold text-white">{title}</h2>
        <p className="mt-0.5 text-sm leading-relaxed text-slate-400">{children}</p>
      </div>
    </section>
  );
}

export function GuidePage() {
  const nav = useNavigate();
  return (
    <>
      <PageHeader title={tr('Das 1×1 im Krafttraining')} subtitle={tr('Alles Wichtige für den Anfang – in zwei Minuten gelesen')} back={() => nav(-1)} />
      <div className="space-y-5 rounded-card bg-slate-900 p-4" data-testid="guide">
        <Point icon={<TrendingUp size={17} />} title={tr('Progressive Überlastung')}>
          {tr(
            'Der wichtigste Grundsatz: Fordere deine Muskeln nach und nach etwas mehr. Erst die Wiederholungen steigern, bis du das obere Ende schaffst (z. B. 3 × 12) – dann das Gewicht leicht erhöhen und wieder unten anfangen (3 × 8). HopTrack zeigt dir, was du letztes Mal geschafft hast.',
          )}
        </Point>
        <Point icon={<Repeat size={17} />} title={tr('Sätze & Wiederholungen')}>
          {tr('2–3 Sätze mit 8–12 Wiederholungen pro Übung reichen am Anfang völlig. Hör auf, wenn noch 1–3 saubere Wiederholungen gingen – bis zum Versagen musst du nicht.')}
        </Point>
        <Point icon={<Dumbbell size={17} />} title={tr('Technik vor Gewicht')}>
          {tr(
            'Volle Bewegung, langsam ablassen, kein Schwung. Startgewicht: so, dass 12 saubere Wiederholungen gehen und die letzten anstrengend sind. Wird die Ausführung unsauber, ist es zu schwer.',
          )}
        </Point>
        <Point icon={<Flame size={17} />} title={tr('Aufwärmen')}>
          {tr('5 Minuten locker bewegen, dann 1–2 leichte Sätze der ersten Übung. Das genügt.')}
        </Point>
        <Point icon={<Timer size={17} />} title={tr('Pausen')}>
          {tr('1½–3 Minuten zwischen den Sätzen, bei schweren Grundübungen eher länger. Der Pausentimer startet nach jedem Satz von selbst.')}
        </Point>
        <Point icon={<CalendarCheck size={17} />} title={tr('Wie oft?')}>
          {tr('Jeden Muskel etwa zweimal pro Woche trainieren, mit mindestens einem Tag Pause dazwischen. Zwei bis drei Ganzkörper-Trainings pro Woche sind ein starker Start.')}
        </Point>
        <Point icon={<Moon size={17} />} title={tr('Erholung')}>
          {tr('Muskeln wachsen in der Pause. Gut schlafen und genug Eiweiß essen helfen am meisten. Muskelkater ist kein Maß für ein gutes Training.')}
        </Point>
      </div>
      <p className="mt-4 rounded-card bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
        <span className="block font-semibold text-white">{tr('Dranbleiben schlägt Perfektion')}</span>
        {tr('Fortschritt zeigt sich über Wochen und Monate. Eine Einheit verpasst? Einfach mit der nächsten weitermachen.')}
      </p>
      <p className="mt-3 px-1 text-xs text-slate-500">
        {tr('Bei Schmerzen abbrechen; bei Vorerkrankungen vorher ärztlich abklären.')}{' '}
        <Link to="/rechtliches?s=gesundheit" className="underline underline-offset-2">
          {tr('Mehr dazu')}
        </Link>
      </p>
    </>
  );
}
