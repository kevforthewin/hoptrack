import { tr } from '../../i18n';
/**
 * Erklärungen zum Fortschritt, hinter dem ⓘ-Knopf je Kachel – die Kacheln selbst zeigen nur Daten.
 * Wissenschaftlich begründet, aber so geschrieben, wie man es einem Trainingspartner erklären würde. Eigene Texte.
 */
import { InfoButton, InfoSection } from '../../components/ui';

const P = ({ children }: { children: string }) => <p>{children}</p>;

export function ConsistencyInfo() {
  return (
    <InfoButton title={tr('Konsistenz')}>
      <InfoSection title={tr('Was zeigt die Kachel?')}>
        <P>
          {tr(
            'Orange sind Tage mit Krafttraining, lila Tage mit Cardio. Rechts steht, wie oft du in der Woche Kraft trainiert hast. Ist die Zahl orange, hast du dein Wochenziel geschafft. Tipp auf einen Tag, dann siehst du, was du gemacht hast.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Wie zählt die Serie?')}>
        <P>
          {tr(
            'Sie zählt, wie viele Wochen am Stück du dein Ziel erreicht hast. Die aktuelle Woche kommt dazu, sobald du das Ziel geschafft hast. Solange sie noch läuft, geht die Serie nicht verloren.',
          )}
        </P>
        <P>
          {tr(
            'Ohne Serie siehst du stattdessen, wie oft du im Schnitt der letzten 4 Wochen trainiert hast. Eine verpasste Woche fällt da weniger ins Gewicht, und du siehst trotzdem, ob du ungefähr im Plan bist.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Warum ist das wichtig?')}>
        <P>
          {tr(
            'Muskeln wachsen nicht von einem harten Training, sondern davon, dass du über Monate dranbleibst. Wer jeden Muskel etwa zweimal pro Woche trainiert, kommt meist etwas besser voran als mit einmal (Schoenfeld et al., 2016). Vor allem, weil so mehr Sätze in die Woche passen, ohne dass ein Training ewig dauert.',
          )}
        </P>
        <P>{tr('Setz dir lieber ein Ziel, das du fast jede Woche schaffst. Das bringt mehr als ein großes, das du ständig verpasst.')}</P>
      </InfoSection>
      <InfoSection title={tr('Ziel ändern')}>
        <P>
          {tr(
            'Tipp oben rechts auf „Ziel“. Cardio zählt nicht zum Wochenziel. Wenn du nach einem Gym filterst, siehst du nur die Trainings dort und nur das Cardio, das du in diesen Trainings eingetragen hast.',
          )}
        </P>
      </InfoSection>
    </InfoButton>
  );
}

export function StrengthInfo() {
  return (
    <InfoButton title={tr('Kraft')}>
      <InfoSection title={tr('Was zeigt die Kachel?')}>
        <P>
          {tr(
            'Alle Übungen, die du in den letzten 12 Wochen mindestens zweimal gemacht hast. Verglichen wird dein erstes mit deinem letzten Training in dieser Zeit. Liegt der Unterschied unter 1 %, zählt die Übung als „gleich“. Darunter siehst du deine meisttrainierten Übungen mit ihrem Verlauf.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Schwächer und kein neuer Bestwert')}>
        <P>
          {tr(
            '„Schwächer“ heißt: Dein letztes Training war schlechter als dein erstes in den 12 Wochen. „Kein neuer Bestwert“ heißt: Du hast die Übung zuletzt mindestens dreimal gemacht, ohne deinen bisher besten Wert zu schlagen. Das zeigen wir nur für Übungen, die du im letzten Monat noch trainiert hast. Tipp auf den Namen, dann siehst du den Verlauf.',
          )}
        </P>
        <P>
          {tr(
            'Was dann hilft: eine Wiederholung mehr statt mehr Gewicht, ein Satz mehr pro Woche, längere Pausen oder eine Woche etwas leichter trainieren. Steckst du länger fest, kann auch eine andere Variante der Übung helfen.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Wie wird gerechnet?')}>
        <P>
          {tr(
            'Pro Training nehmen wir deinen besten Satz. Damit sich 60 kg × 10 und 65 kg × 8 vergleichen lassen, rechnen wir jeden Satz auf ein geschätztes Maximalgewicht für eine Wiederholung um. Dafür nutzen wir die Epley-Formel: Gewicht × (1 + Wiederholungen ÷ 30). Mehr Gewicht zählt also genauso als Fortschritt wie mehr Wiederholungen.',
          )}
        </P>
        <P>{tr('Bei Übungen nur mit Körpergewicht zählen einfach die Wiederholungen.')}</P>
      </InfoSection>
      <InfoSection title={tr('Und die Kilo-Angabe?')}>
        <P>{tr('Das ist dein schwerstes Gewicht im ersten und im letzten Training. Echte Werte, nichts geschätzt.')}</P>
      </InfoSection>
      <InfoSection title={tr('Mehrere Gyms')}>
        <P>
          {tr(
            '50 kg an der Beinpresse im einen Gym sind nicht 50 kg im anderen. Deshalb vergleichen wir jedes Gerät nur mit sich selbst. Machst du eine Übung in mehreren Gyms, ist die Prozentzahl der Mittelwert. Die Farbe der Linie zeigt das Gym. Kurz- und Langhanteln rechnen wir gym-übergreifend, fremde Maschinen auf Reisen gar nicht.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Gut zu wissen')}>
        <P>
          {tr(
            'Bis etwa 10 Wiederholungen ist die Schätzung ziemlich genau, darüber weniger. Um dich mit dir selbst zu vergleichen, reicht das völlig. Am Anfang wirst du fast jedes Training stärker, später dauert es eher Wochen oder Monate.',
          )}
        </P>
        <P>{tr('Mal ein paar Wochen „gleich“ oder „schwächer“ ist normal. Schlaf, Stress, Essen und Deload-Wochen machen viel aus.')}</P>
      </InfoSection>
    </InfoButton>
  );
}

export function BalanceInfo() {
  return (
    <InfoButton title={tr('Muskel-Balance')}>
      <InfoSection title={tr('Was zeigt die Kachel?')}>
        <P>
          {tr(
            'Wie viele Working Sets jeder Muskel in einer Woche bekommen hat. Grau hinterlegt ist der Zielbereich. Dunkles Orange heißt zu wenig, helles Orange passt, Weiß ist viel. Tipp auf einen Muskel, dann siehst du die Wochen davor.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Welche Woche?')}>
        <P>{tr('Die letzte komplette Kalenderwoche. Die aktuelle erst, wenn du dein Wochenziel erreicht hast. Sonst stünde montags überall „zu wenig“.')}</P>
      </InfoSection>
      <InfoSection title={tr('Was zählt als Satz?')}>
        <P>
          {tr(
            'Nur Arbeitssätze, keine Aufwärmsätze. Der Zielmuskel einer Übung bekommt einen ganzen Satz, Synergisten, also Muskeln, die mitarbeiten und indirekt mittrainiert werden, einen halben. Beim Bankdrücken also: Brust 1, Schultern und Trizeps je ½. Diese Zählweise passt laut einer großen Auswertung vieler Studien am besten zum echten Muskelwachstum (Pelland et al., 2024). Bei einseitigen Übungen zählt jede Seite halb.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Warum diese Ziele?')}>
        <P>
          {tr(
            'Mehr Sätze bringen mehr Wachstum, aber nur bis zu einem gewissen Punkt. In einer Meta-Analyse sind Muskeln mit 10 oder mehr Sätzen pro Woche deutlich stärker gewachsen als mit unter 5 (Schoenfeld et al., 2017).',
          )}
        </P>
        <P>
          {tr(
            'Als Einsteiger kommst du ab etwa 6 Sätzen gut voran. Willst du mehr Muskeln aufbauen, sind 10 bis 20 sinnvoll. Mehr als 20 bringt kaum noch etwas und macht die Erholung schwerer. Bauch, Waden oder Gesäß arbeiten bei Grundübungen sowieso viel mit, da reichen schon 2 eigene Sätze.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Wichtig')}>
        <P>
          {tr(
            'Die Sätze sollten anstrengend sein. Faustregel: Am Ende hättest du höchstens noch 1 bis 3 Wiederholungen geschafft. Lockere Sätze zählen hier zwar mit, bringen aber weniger.',
          )}
        </P>
        <P>{tr('Im Filter „Unterwegs“ gibt es keine Bewertung. Ein einzelner Tag lässt sich nicht mit einem Wochenziel vergleichen.')}</P>
      </InfoSection>
    </InfoButton>
  );
}

export function ExercisesInfo() {
  return (
    <InfoButton title={tr('Übungen')}>
      <InfoSection title={tr('Was zeigt die Liste?')}>
        <P>
          {tr(
            'Rechts steht dein bester Satz aus dem letzten Training, in echten Kilo und Wiederholungen. Die Prozentzahl ist dieselbe wie in der Kachel „Kraft“, also wie viel stärker du in den letzten 12 Wochen geworden bist. Tipp auf eine Übung für den ganzen Verlauf.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Angeheftet')}>
        <P>{tr('Oben kannst du Übungen anheften, die du im Blick behalten willst. Die Kurve zeigt dein geschätztes Maximalgewicht pro Training. Ein ✦ heißt neuer Bestwert.')}</P>
      </InfoSection>
      <InfoSection title={tr('Unterwegs')}>
        <P>{tr('Übungen an fremden Maschinen siehst du nur im Filter „Unterwegs“, und zwar ohne Prozentzahl. Die Geräte lassen sich einfach nicht vergleichen.')}</P>
      </InfoSection>
    </InfoButton>
  );
}

export function ExerciseDetailInfo({ bodyweight }: { bodyweight: boolean }) {
  return (
    <InfoButton title={tr('Verlauf der Übung')}>
      <InfoSection title={tr('Was zeigt die Kurve?')}>
        <P>
          {bodyweight
            ? tr('Jeder Punkt ist ein Training. Gezeigt werden deine meisten Wiederholungen in einem Satz.')
            : tr(
                'Jeder Punkt ist ein Training, gezeigt wird dein bester Satz als geschätztes Maximalgewicht für eine Wiederholung (Epley-Formel: Gewicht × (1 + Wiederholungen ÷ 30)). So zählen mehr Gewicht und mehr Wiederholungen beide als Fortschritt.',
              )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Und die Prozentzahl?')}>
        <P>
          {tr(
            'Dein letztes Training im Vergleich zum ersten in den letzten 12 Wochen. Das ist dieselbe Zahl wie in der Kachel „Kraft“ und in der Übungsliste. Der hell hinterlegte Bereich in der Kurve sind genau diese 12 Wochen.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Mehrere Linien')}>
        <P>
          {tr(
            'Jedes Gerät bekommt eine eigene Linie, weil sich Maschinen in verschiedenen Gyms nicht vergleichen lassen. Tippst du auf ein Gerät, siehst du gestrichelt dieselbe Maschine in deinen anderen Gyms (Machine Matching).',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('PR')}>
        <P>{tr('Ein PR ist ein Training, das besser war als alle vorherigen an diesem Gerät.')}</P>
      </InfoSection>
    </InfoButton>
  );
}

export function CardioInfo() {
  return (
    <InfoButton title={tr('Cardio')}>
      <InfoSection title={tr('Was zeigt die Kachel?')}>
        <P>
          {tr(
            'Deine Cardio-Minuten pro Woche. Lila ist die aktuelle Woche, daneben steht der Schnitt der vier Wochen davor. Cardio zählt nicht zu deinem Wochenziel fürs Krafttraining.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Wie viel ist sinnvoll?')}>
        <P>
          {tr(
            'Die WHO empfiehlt Erwachsenen pro Woche 150 bis 300 Minuten moderate Ausdauer (du kannst dabei noch reden) oder 75 bis 150 Minuten intensive (nur noch ein paar Worte am Stück). Dazu an mindestens zwei Tagen Krafttraining (WHO, 2020).',
          )}
        </P>
      </InfoSection>
    </InfoButton>
  );
}
