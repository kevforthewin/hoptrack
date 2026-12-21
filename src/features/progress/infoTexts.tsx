import { tr } from '../../i18n';
/**
 * Erklärungen zum Fortschritt – hinter dem ⓘ-Knopf je Kachel, damit die Kacheln selbst nur Daten zeigen.
 * Wissenschaftlich begründet, aber in Alltagssprache. Eigene Texte (keine übernommenen Inhalte).
 */
import { InfoButton, InfoSection } from '../../components/ui';

const P = ({ children }: { children: string }) => <p>{children}</p>;

export function ConsistencyInfo() {
  return (
    <InfoButton title={tr('Konsistenz')}>
      <InfoSection title={tr('Was du siehst')}>
        <P>
          {tr(
            'Jeder grüne Tag ist ein Krafttraining mit mindestens einem gespeicherten Satz, lila ist Cardio. Die Zahl rechts zählt deine Krafttrainings in der Woche – grün, wenn dein Wochenziel erreicht ist. Tippe auf einen Tag, um die Trainings zu sehen.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Die Serie')}>
        <P>
          {tr(
            'Gezählt werden Wochen in Folge, in denen du dein Ziel geschafft hast. Die laufende Woche zählt mit, sobald das Ziel erreicht ist – solange sie noch läuft, bricht sie die Serie aber nicht ab.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Warum Regelmäßigkeit zählt')}>
        <P>
          {tr(
            'Muskeln und Kraft wachsen durch wiederholte Reize über Wochen und Monate – nicht durch einzelne harte Einheiten. Wer jeden Muskel etwa zweimal pro Woche trainiert, macht meist etwas mehr Fortschritt als mit einmal (Schoenfeld et al., 2016), vor allem, weil sich so mehr Sätze gut verteilen lassen.',
          )}
        </P>
        <P>{tr('Am Ende entscheidet, dass du dranbleibst: Ein Ziel, das du fast jede Woche schaffst, bringt mehr als ein ehrgeiziges, das du oft verpasst.')}</P>
      </InfoSection>
      <InfoSection title={tr('Ziel und Filter')}>
        <P>
          {tr(
            'Tippe oben rechts auf „Ziel“, um es zu ändern. Cardio zählt nicht zum Ziel für Krafttraining. Mit einem Gym-Filter siehst du nur Trainings dort – und nur Cardio, das du in einem dieser Trainings eingetragen hast.',
          )}
        </P>
      </InfoSection>
    </InfoButton>
  );
}

export function StrengthInfo() {
  return (
    <InfoButton title={tr('Kraft')}>
      <InfoSection title={tr('Was du siehst')}>
        <P>
          {tr(
            'Für jede Übung, die du in den letzten 12 Wochen mindestens zweimal gemacht hast, vergleicht HopTrack dein erstes mit deinem letzten Training in diesem Zeitraum. „Gleich“ heißt: weniger als 1 % Unterschied. Die Kacheln zeigen deine meisttrainierten Übungen mit Verlauf.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Wie gerechnet wird')}>
        <P>
          {tr(
            'Pro Training zählt dein bester Satz. Weil 60 kg × 10 und 65 kg × 8 schwer vergleichbar sind, rechnet HopTrack jeden Satz in ein geschätztes Maximalgewicht für eine Wiederholung um (Epley-Formel: Gewicht × (1 + Wiederholungen ÷ 30)). So zählen mehr Gewicht und mehr Wiederholungen gleichermaßen als Fortschritt.',
          )}
        </P>
        <P>{tr('Bei Übungen mit Körpergewicht ohne Zusatzgewicht zählen die Wiederholungen.')}</P>
      </InfoSection>
      <InfoSection title={tr('Die Kilos unter der Prozentzahl')}>
        <P>{tr('Das schwerste Gewicht im ersten und im letzten Training – echte Kilos, keine Schätzung.')}</P>
      </InfoSection>
      <InfoSection title={tr('Gyms und Geräte')}>
        <P>
          {tr(
            '50 kg an einer Maschine sind nicht überall 50 kg. Deshalb wird jedes Gerät nur mit sich selbst verglichen; trainierst du eine Übung in mehreren Gyms, ist die Prozentzahl der Durchschnitt. Die Linien sind nach Gym eingefärbt. Free Weights werden über alle Gyms zusammen gerechnet, fremde Maschinen unterwegs gar nicht.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Einordnung')}>
        <P>
          {tr(
            'Die Schätzung ist bis etwa 10 Wiederholungen recht genau, darüber wird sie ungenauer – für den Vergleich mit dir selbst reicht sie gut. Einsteiger werden oft fast jedes Training stärker, Fortgeschrittene eher über Wochen bis Monate.',
          )}
        </P>
        <P>{tr('Ein „gleich“ oder „schwächer“ über ein paar Wochen ist normal: Schlaf, Stress, Ernährung und Deloads spielen mit.')}</P>
      </InfoSection>
    </InfoButton>
  );
}

export function BalanceInfo() {
  return (
    <InfoButton title={tr('Muskel-Balance')}>
      <InfoSection title={tr('Was du siehst')}>
        <P>
          {tr(
            'Deine Working Sets pro Muskel in einer Woche. Der graue Bereich ist das Ziel, die Farbe zeigt, wo du liegst: orange = zu wenig, grün = gut, weiß = viel. Tippe auf einen Muskel, um die Wochen davor zu sehen.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Welche Woche')}>
        <P>{tr('Die letzte abgeschlossene Kalenderwoche – die laufende erst, sobald du dein Wochenziel erreicht hast. Sonst stünde am Montag alles auf „zu wenig“.')}</P>
      </InfoSection>
      <InfoSection title={tr('Was zählt')}>
        <P>
          {tr(
            'Working Sets sind Arbeitssätze ohne Aufwärmen. Der Hauptmuskel einer Übung bekommt einen ganzen Satz, mittrainierte Muskeln einen halben – so passt die Zählung laut einer großen Auswertung vieler Studien am besten zum tatsächlichen Muskelwachstum (Pelland et al., 2024). Einseitige Übungen zählen je Seite halb.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Warum diese Ziele')}>
        <P>
          {tr(
            'Mehr Sätze pro Woche bringen bis zu einem gewissen Punkt mehr Muskelwachstum: In einer Meta-Analyse wuchsen Muskeln mit 10 oder mehr Sätzen pro Woche deutlich stärker als mit weniger als 5 (Schoenfeld et al., 2017).',
          )}
        </P>
        <P>
          {tr(
            'Ab etwa 6 Sätzen kommen gerade Einsteiger gut voran, 10–20 sind für mehr Muskelaufbau sinnvoll. Über 20 steigt der Nutzen kaum noch, die Erholung wird schwieriger. Kleine Muskeln wie Bauch, Waden oder Gesäß arbeiten bei Grundübungen viel mit – für sie reichen ab 2 direkte Sätze.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Wichtig')}>
        <P>
          {tr(
            'Die Sätze sollten fordernd sein, also nah am Muskelversagen: 1–3 Wiederholungen hättest du noch geschafft. Lockere Sätze zählen hier genauso mit, bringen aber weniger.',
          )}
        </P>
        <P>{tr('Mit dem Filter „Unterwegs“ gibt es keine Bewertung – einzelne Tage lassen sich nicht mit einem Wochenziel vergleichen.')}</P>
      </InfoSection>
    </InfoButton>
  );
}

export function ExercisesInfo() {
  return (
    <InfoButton title={tr('Übungen')}>
      <InfoSection title={tr('Was du siehst')}>
        <P>
          {tr(
            'Rechts steht dein bester Satz im letzten Training – echte Kilos × Wiederholungen. Die Prozentzahl darunter ist dieselbe wie in der Kachel „Kraft“: die Veränderung deiner Kraft in den letzten 12 Wochen. Tippe auf eine Übung für den kompletten Verlauf.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Angeheftet')}>
        <P>
          {tr(
            'Oben kannst du Übungen anheften, die du besonders im Blick haben willst. Die Kurve zeigt dein geschätztes Maximalgewicht je Training, ✦ markiert einen neuen Bestwert.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Unterwegs')}>
        <P>{tr('Übungen an fremden Maschinen stehen nur im Filter „Unterwegs“ und haben keine Prozentzahl – die Geräte sind nicht vergleichbar.')}</P>
      </InfoSection>
    </InfoButton>
  );
}

export function CardioInfo() {
  return (
    <InfoButton title={tr('Cardio')}>
      <InfoSection title={tr('Was du siehst')}>
        <P>
          {tr(
            'Deine Cardio-Minuten pro Kalenderwoche, die laufende Woche in Gelb, daneben der Schnitt der vier Wochen davor. Cardio zählt nicht zum Wochenziel für Krafttraining.',
          )}
        </P>
      </InfoSection>
      <InfoSection title={tr('Orientierung')}>
        <P>
          {tr(
            'Die WHO empfiehlt Erwachsenen pro Woche 150–300 Minuten moderate Ausdauer (du kannst dabei noch reden) oder 75–150 Minuten intensive (nur noch kurze Sätze) – zusätzlich zu Krafttraining an mindestens zwei Tagen (WHO, 2020).',
          )}
        </P>
      </InfoSection>
    </InfoButton>
  );
}
