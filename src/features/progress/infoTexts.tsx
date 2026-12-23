import { tr } from '../../i18n';
/**
 * Erklärungen zum Fortschritt, hinter dem ⓘ-Knopf je Kachel – die Kacheln selbst zeigen nur Daten.
 * Wissenschaftlich begründet, aber so geschrieben, wie man es einem Trainingspartner erklären würde. Eigene Texte.
 */
import { InfoButton, InfoSection } from '../../components/ui';

const P = ({ children }: { children: string }) => <p>{children}</p>;

export function LiftsInfo() {
  return (
    <InfoButton title={tr('Übungen')}>
      <InfoSection title={tr('Wann ist eine Übung gesteigert?')}>
        <P>
          {tr(
            'Wenn du im gewählten Zeitraum mehr geschafft hast als am Anfang: mehr Gewicht oder mehr Reps. Du siehst immer deine echten Sets, keine Prozente. Sonst würde eine schwere Beinpresse mehr zählen als Seitheben.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Was heißt „Hängt gerade“?')}>
        <P>
          {tr(
            'Entweder hast du dich seit mindestens 3 Trainings nicht gesteigert, oder die letzten zwei Trainings waren beide schwächer als dein bestes. Ein einzelner schlechter Tag zählt nicht, das ist normale Tagesform. Übungen, die du seit 4 Wochen nicht gemacht hast, stehen hier nicht.',
          )}
        </P>
        <P>
          {tr(
            'Darunter steht, was beim nächsten Training ansteht. Es ist dasselbe Ziel wie auf der Übungskarte. Manchmal ist das weniger Gewicht: kurz leichter trainieren und dann neu aufbauen hilft oft besser, als immer wieder dasselbe zu versuchen.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Wie werden Sets verglichen?')}>
        <P>
          {tr(
            'Pro Training zählt dein bestes Set. Ob 60 kg × 10 oder 65 kg × 8 mehr ist, rechnen wir mit der Epley-Formel aus: Gewicht × (1 + Reps ÷ 30). Bei Übungen nur mit Körpergewicht zählen die Reps.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Mehrere Gyms')}>
        <P>
          {tr(
            '50 kg an der einen Beinpresse sind nicht 50 kg an der anderen. Deshalb wird jedes Gerät nur mit sich selbst verglichen. Gezeigt wird das Gerät, an dem du am meisten trainierst. Geräte, die du per Machine Matching verbunden hast, zählen als eines. Free Weights gelten überall. Fremde Maschinen unterwegs zählen nicht, Deload-Trainings auch nicht.',
          )}
        </P>
      </InfoSection>
    </InfoButton>
  );
}

export function WeeksInfo() {
  return (
    <InfoButton title={tr('Regelmäßigkeit')}>
      <InfoSection title={tr('Was zeigt die Kachel?')}>
        <P>{tr('Jede Säule ist eine Woche, jeder orange Block ein Krafttraining. Ein lila Strich darunter heißt: In dieser Woche hast du auch Cardio gemacht.')}</P>
      </InfoSection>
      <InfoSection title={tr('Welche Wochen zählen für das Ziel?')}>
        <P>
          {tr(
            'Alle abgeschlossenen Wochen im Zeitraum. Die laufende Woche und deine allererste kommen nur dazu, wenn du das Ziel geschafft hast. Eine verpasste Woche setzt nichts zurück. Cardio zählt nicht zum Wochenziel.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Warum ist das wichtig?')}>
        <P>
          {tr(
            'Muskeln wachsen nicht von einem harten Training, sondern davon, dass du über Monate dranbleibst. Setz dir lieber ein Ziel, das du fast jede Woche schaffst. Ändern kannst du es unter „Plan“.',
          )}
        </P>
      </InfoSection>
    </InfoButton>
  );
}

export function MusclesInfo() {
  return (
    <InfoButton title={tr('Muskeln')}>
      <InfoSection title={tr('Was zeigt die Kachel?')}>
        <P>
          {tr(
            'Wie viele Working Sets jeder Muskel pro Woche bekommt, im Schnitt der letzten 4 vollen Wochen. Orange Muskeln bekommen genug, blaue zu wenig. Tipp auf einen Muskel, dann siehst du, woher die Sets kommen und welche Übungen du in deinen Plan übernehmen kannst.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Was zählt als Set?')}>
        <P>
          {tr(
            'Nur Working Sets, kein Warm-up. Der Zielmuskel bekommt ein ganzes Set, Synergisten ein halbes. Beim Bankdrücken also: Brust 1, Schultern und Trizeps je ½. Mit genug indirekten Sets wird ein Muskel also auch ohne eigene Übung orange. Diese Zählweise passt laut einer großen Auswertung am besten zum echten Muskelwachstum (Pelland et al., 2026), ist aber ein Durchschnitt und kein exakter Wert für jede Übung. Bei einseitigen Übungen zählt jede Seite halb.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Wie viel ist genug?')}>
        <P>
          {tr(
            'Ab etwa 6 Sets pro Woche kommst du gut voran. Willst du gezielt Muskeln aufbauen, sind 10 bis 20 sinnvoll: Mit 10 oder mehr sind Muskeln in Studien stärker gewachsen als mit unter 5 (Schoenfeld et al., 2017). Bauch, Waden oder Gesäß arbeiten bei Compound-Übungen viel mit, da reichen 2 eigene Sets.',
          )}
        </P>
        <P>{tr('Die Sets sollten anstrengend sein: Am Ende hättest du höchstens noch 1 bis 3 Reps geschafft.')}</P>
      </InfoSection>
    </InfoButton>
  );
}

export function ExerciseDetailInfo() {
  return (
    <InfoButton title={tr('Verlauf der Übung')}>
      <InfoSection title={tr('Was zeigt die Kurve?')}>
        <P>
          {tr(
            'Dein bestes Set je Training. Mehr Gewicht und mehr Reps lassen die Kurve beide steigen, verglichen mit der Epley-Formel: Gewicht × (1 + Reps ÷ 30). Ein gelber Punkt ist ein PR, also besser als alles davor an diesem Gerät.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Nächstes Mal')}>
        <P>{tr('Dasselbe Ziel, das im Training auf der Übungskarte steht. Es richtet sich nach deinem letzten Training und der Rep-Range in deinem Plan.')}</P>
      </InfoSection>
      <InfoSection title={tr('Mehrere Geräte')}>
        <P>
          {tr('Machst du die Übung an verschiedenen Geräten, wählst du oben das Gerät. Jedes hat seine eigene Kurve. Per Machine Matching verbundene Geräte teilen sich eine.')}
        </P>
      </InfoSection>
      <InfoSection title={tr('Links und rechts')}>
        <P>{tr('Bei einseitigen Übungen siehst du einen Vergleich, wenn eine Seite über mehrere Trainings deutlich schwächer war.')}</P>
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
