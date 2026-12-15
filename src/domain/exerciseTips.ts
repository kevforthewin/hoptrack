/**
 * Zusätzliche Technik-Tipps je Bewegung (eigene Formulierungen): worauf du achten kannst, wo du die Übung spüren solltest,
 * wie sie leichter oder schwerer wird. Ergänzt Ausgangsstellung, Schritte und häufigen Fehler in der Bewegung selbst.
 */
const TIPS: Record<string, string[]> = {
  // Brust
  press: [
    'Griffe so wählen, dass die Hände auf Höhe der Brustmitte sind, nicht am Hals.',
    'Am Ende die Arme nicht ganz durchstrecken – so bleibt die Spannung in der Brust.',
    'Spüren solltest du es vor allem in der Brust, weniger in der Schulter.',
  ],
  'incline-press': ['Brust aktiv nach oben halten, als wolltest du sie zu den Griffen bringen.', 'Spüren solltest du es im oberen Teil der Brust, knapp unter dem Schlüsselbein.'],
  'decline-press': ['Schultern bleiben unten und hinten – nicht zu den Ohren ziehen.', 'Spüren solltest du es im unteren Teil der Brust.'],
  bench: [
    'Stange über dem Handgelenk halten, Handgelenke gerade statt nach hinten abgeknickt.',
    'Füße fest in den Boden drücken – das gibt Stabilität, ohne den Po anzuheben.',
    'Schwere Sätze nur mit Sicherung: Ablagen tief einstellen oder jemanden fragen.',
  ],
  'decline-bench': ['Nur mit Partner oder in der Multipresse schwer trainieren – das Ablegen ist in Schräglage schwieriger.', 'Spüren solltest du es im unteren Teil der Brust.'],
  'db-fly': ['Lieber leichter: schon kleine Gewichte dehnen die Brust stark.', 'Unten nur so tief, wie es für die Schulter angenehm ist.'],
  'incline-bench': ['Stange etwas höher auf der Brust aufsetzen als beim flachen Bankdrücken.', 'Spüren solltest du es in oberer Brust und vorderer Schulter.'],
  'close-grip-bench': ['Ellenbogen streifen fast den Oberkörper – so arbeitet vor allem der Trizeps.', 'Etwas weniger Gewicht als beim normalen Bankdrücken nehmen.'],
  dips: [
    'Zu schwer? Mit Gummiband oder an der Dip-Maschine anfangen.',
    'Oberkörper aufrecht = mehr Trizeps, leicht vorgeneigt = mehr Brust.',
    'Bei Schmerzen vorne in der Schulter weniger tief gehen.',
  ],
  'seated-dip': ['Griffe so einstellen, dass du in der Startposition etwa 90° im Ellenbogen hast.', 'Unten kurz halten und den Trizeps bewusst anspannen.'],
  fly: [
    'Ellenbogen leicht gebeugt lassen – der Winkel bleibt die ganze Zeit gleich.',
    'Stell dir vor, du umarmst einen großen Baum.',
    'Hinten nur so weit öffnen, dass du eine Dehnung in der Brust spürst, nicht in der Schulter.',
  ],
  'cable-fly': ['Einen Schritt nach vorne gehen, damit die Gewichte in der Dehnung nicht aufsetzen.', 'Hände vorne zusammenführen und kurz drücken.'],
  // Schultern
  'shoulder-press': [
    'Bauch und Gesäß anspannen, damit du nicht ins Hohlkreuz kippst.',
    'Oben die Gewichte über dem Kopf, nicht davor.',
    'Sitzend mit Lehne fällt es leichter, den Rücken gerade zu halten.',
  ],
  'shoulder-press-machine': ['Griffe auf Schulterhöhe starten – zu tief belastet das Schultergelenk.', 'Oben nicht ganz durchstrecken.'],
  'lateral-raise': [
    'Leichtes Gewicht reicht: Seitheben lebt von sauberer Ausführung, nicht von Kilos.',
    'Führe die Bewegung mit den Ellenbogen, nicht mit den Händen.',
    'Nur bis Schulterhöhe heben – höher übernimmt der Nacken.',
  ],
  'lateral-raise-machine': ['Polster liegen außen an den Oberarmen, nicht an den Unterarmen.', 'Oben kurz halten, langsam ablassen.'],
  'cable-lateral-raise': ['Das Kabel hält die Spannung auch unten – nicht abrupt bis ganz nach unten fallen lassen.', 'Mit der freien Hand an der Maschine abstützen.'],
  'reverse-fly': ['Brust ans Polster, Schulterblätter nicht zu stark zusammenziehen – die hintere Schulter soll arbeiten.', 'Arme leicht gebeugt, Bewegung breit nach hinten.'],
  'face-pull': ['Seil zur Stirn ziehen und dabei die Hände nach außen auseinanderziehen.', 'Gut für die Haltung – leichtes Gewicht, viele saubere Wiederholungen.'],
  shrug: ['Schultern gerade nach oben ziehen, nicht kreisen.', 'Oben eine Sekunde halten.'],
  'shrug-machine': ['Schultern gerade nach oben ziehen, nicht kreisen.', 'Arme bleiben lang, die Kraft kommt aus dem oberen Rücken.'],
  'ext-rotation': [
    'Ein kleines Handtuch zwischen Ellenbogen und Körper hilft, den Ellenbogen anzulegen.',
    'Sehr leicht anfangen – kleine Muskeln, große Wirkung für gesunde Schultern.',
  ],
  // Trizeps
  pushdown: [
    'Oberarme bleiben ruhig am Körper, nur die Unterarme bewegen sich.',
    'Unten die Arme ganz strecken und kurz halten.',
    'Mit Seil statt Stange kannst du unten die Hände auseinanderziehen.',
  ],
  'db-overhead-triceps': ['Mit einer Hantel in beiden Händen ist es oft angenehmer für die Schultern.', 'Bauch fest – der Rücken bleibt gerade.'],
  'overhead-triceps': ['Ellenbogen zeigen nach vorne, nicht weit nach außen.', 'Spüren solltest du eine Dehnung hinten am Oberarm.'],
  // Rücken
  pulldown: [
    'Erst die Schultern nach unten ziehen, dann die Arme beugen.',
    'Denk daran, die Ellenbogen in die Hosentaschen zu ziehen.',
    'Spüren solltest du es seitlich am Rücken, unter den Achseln.',
  ],
  pullup: [
    'Noch keinen Klimmzug geschafft? Mit der Maschine (unterstützt) oder Gummiband beginnen.',
    'Oben das Kinn über die Stange, unten die Arme fast ganz lang.',
    'Beine ruhig halten, keine Schwungbewegung.',
  ],
  'assisted-pullup': ['Mehr Gegengewicht macht es leichter – reduziere es Schritt für Schritt.', 'Gleiche Technik wie beim freien Klimmzug: Schultern zuerst nach unten.'],
  'row-machine': ['Brust am Polster lassen, nicht nach hinten lehnen.', 'Am Ende die Schulterblätter zusammenführen und kurz halten.'],
  'row-cable': ['Oberkörper bleibt fast senkrecht – nur kleine Bewegung im Rumpf.', 'Griff zum Bauchnabel ziehen, Ellenbogen nah am Körper.'],
  't-bar-row': ['Rücken gerade wie ein Brett, Blick leicht nach vorne unten.', 'Knie leicht gebeugt, Gewicht auf der ganzen Fußsohle.'],
  'barbell-row': ['Rücken gerade wie ein Brett, Blick leicht nach vorne unten.', 'Lieber etwas leichter und den Oberkörper ruhig halten.'],
  'high-row': ['Schräg nach unten-hinten ziehen, Ellenbogen breit.', 'Spüren solltest du es im oberen Rücken und zwischen den Schulterblättern.'],
  'db-row': ['Freie Hand und Knie auf der Bank abstützen, Rücken parallel zum Boden.', 'Hantel Richtung Hüfte ziehen, nicht zur Schulter.'],
  pullover: ['Arme bleiben fast gestreckt – die Bewegung kommt aus der Schulter.', 'Spüren solltest du es seitlich am Rücken.'],
  'back-extension': ['Nur bis zur geraden Linie aufrichten, nicht ins Hohlkreuz überstrecken.', 'Schwerer: eine Hantelscheibe vor der Brust halten.'],
  // Bizeps
  curl: [
    'Ellenbogen bleiben seitlich am Körper und wandern nicht nach vorne.',
    'Unten die Arme fast ganz strecken – volle Bewegung bringt mehr.',
    'Kein Schwung aus dem Rücken: lieber etwas leichter.',
  ],
  'cable-curl': ['Einen kleinen Schritt zurück, damit das Kabel schon unten Spannung hat.', 'Oben kurz halten und den Bizeps anspannen.'],
  preacher: ['Oberarme liegen ganz auf dem Polster.', 'Unten nicht ruckartig durchstrecken – das schont den Ellenbogen.'],
  'preacher-curl': ['Polster so einstellen, dass die Achseln oben an der Kante liegen.', 'Unten nicht ganz durchstrecken – das schont den Ellenbogen.'],
  'incline-db-curl': ['Kopf und Schultern bleiben an der Lehne.', 'Leichter als beim stehenden Curl anfangen – die gedehnte Position ist härter.'],
  'hammer-curl': ['Daumen zeigen die ganze Zeit nach oben.', 'Trainiert neben dem Bizeps auch den Unterarm.'],
  // Beine
  squat: [
    'Knie zeigen in Richtung der Fußspitzen, nicht nach innen.',
    'So tief, wie du den Rücken gerade halten kannst – mindestens bis die Oberschenkel waagerecht sind.',
    'Vor dem Absenken tief einatmen und den Bauch fest machen.',
  ],
  'goblet-squat': ['Gut zum Lernen der Kniebeuge: die Hantel vorne hält den Oberkörper aufrecht.', 'Fersen bleiben am Boden – sonst die Füße etwas weiter stellen.'],
  'smith-squat': ['Füße etwas vor die Stange stellen – so bleibt der Oberkörper aufrechter.', 'Sicherungshaken immer einhängen, wenn du pausierst.'],
  'leg-press': [
    'Füße höher auf der Platte = mehr Gesäß und Beinrückseite, tiefer = mehr vorderer Oberschenkel.',
    'Der untere Rücken bleibt am Polster – nicht zu tief absenken.',
    'Knie oben nie ganz durchdrücken.',
  ],
  'hack-squat': ['Rücken und Schultern fest am Polster.', 'Knie zeigen in Richtung der Fußspitzen.'],
  'belt-squat': ['Oberkörper aufrecht, die Last hängt an der Hüfte – schont den Rücken.', 'Tief gehen, solange die Fersen am Boden bleiben.'],
  lunge: ['Großer Schritt: vorderes Knie bleibt etwa über dem Fuß.', 'Oberkörper aufrecht, hinteres Knie Richtung Boden.', 'Erst ohne Gewicht üben, dann mit Kurzhanteln.'],
  'leg-extension': ['Drehpunkt der Maschine auf Höhe des Kniegelenks einstellen.', 'Oben eine Sekunde halten, langsam ablassen.'],
  'leg-curl-seated': ['Oberschenkelpolster fest einstellen, damit die Hüfte nicht hochrutscht.', 'Ganz durchbeugen und langsam zurück.'],
  'leg-curl-lying': ['Hüfte bleibt fest am Polster.', 'Langsam ablassen – die Beinrückseite arbeitet auch auf dem Rückweg.'],
  rdl: [
    'Po nach hinten schieben, als wolltest du mit dem Po eine Tür schließen.',
    'Gewicht bleibt nah an den Beinen.',
    'Spüren solltest du eine Dehnung hinten im Oberschenkel, nicht im unteren Rücken.',
  ],
  deadlift: [
    'Stange über der Fußmitte, Schienbeine berühren sie fast.',
    'Vor dem Hochziehen die Arme lang machen und den Rücken fest – „Spannung aufbauen“.',
    'Erst mit wenig Gewicht die Technik üben, gerne mit Video von der Seite.',
  ],
  'sumo-deadlift': [
    'Füße so weit, dass die Schienbeine beim Start fast senkrecht stehen.',
    'Knie zeigen in Richtung der Fußspitzen.',
    'Trifft neben Gesäß und Beinen auch die Innenseite der Oberschenkel.',
  ],
  'hip-thrust': [
    'Oben Kinn zur Brust, Rippen unten – so bleibt der Rücken neutral.',
    'Füße so stellen, dass die Schienbeine oben senkrecht stehen.',
    'Oben das Gesäß eine Sekunde fest anspannen.',
  ],
  'glute-kickback': ['Bein nach hinten führen, ohne ins Hohlkreuz zu gehen.', 'Oben kurz halten – die Bewegung kommt aus dem Gesäß.'],
  abductor: ['Oberkörper leicht nach vorne neigen, um das Gesäß stärker zu treffen.', 'Langsam zurück, Gewichte nicht aufschlagen lassen.'],
  adductor: ['Nur so weit öffnen, wie es angenehm dehnt.', 'Gleichmäßiges Tempo, kein Schwung.'],
  'calf-raise': ['Unten die Ferse tief absenken, oben ganz auf die Zehen.', 'Oben kurz halten – Waden brauchen eine langsame, volle Bewegung.'],
  'seated-calf': ['Volle Bewegung: unten dehnen, oben anspannen.', 'Trifft vor allem den tieferen Wadenmuskel.'],
  // Bauch / Rumpf
  crunch: ['Rücken rund machen, nicht nur aus der Hüfte beugen.', 'Ausatmen, während du dich einrollst.'],
  'leg-raise': ['Becken am Ende Richtung Bauch einrollen – so arbeitet der Bauch und nicht nur die Hüftbeuger.', 'Leichter: Knie anziehen statt gestreckte Beine.'],
  plank: ['Körper bildet eine Linie von Kopf bis Fuß.', 'Lieber kürzer und sauber als lange mit durchhängender Hüfte.', 'Schwerer: ein Bein anheben.'],
  'rotary-torso': ['Langsam drehen, die Hüfte bleibt fest im Sitz.', 'Beide Seiten gleich oft trainieren.'],
  // Cardio
  treadmill: ['Leichte Steigung (1–2 %) entspricht eher dem Laufen draußen.', 'Nicht an den Griffen festhalten.'],
  bike: ['Sattel so hoch, dass das Bein unten fast gestreckt ist.', 'Locker und gleichmäßig treten – Puls im Gesprächstempo zum Aufwärmen.'],
  'cross-trainer': ['Aufrecht stehen, Gewicht auf der ganzen Fußsohle.', 'Arme aktiv mitnehmen.'],
  rower: ['Reihenfolge: Beine – Oberkörper – Arme, zurück umgekehrt.', 'Die meiste Kraft kommt aus den Beinen.'],
  'stair-climber': ['Aufrecht bleiben, nicht auf die Griffe stützen.', 'Ganzen Fuß auf die Stufe setzen.'],
};

/** Ansichten und Varianten mit denselben Tipps wie ihre Grundbewegung */
const SAME: Record<string, string> = {
  'pulldown-back': 'pulldown',
  'pullup-back': 'pullup',
  'chin-up': 'pullup',
  'squat-front': 'squat',
  'face-pull-back': 'face-pull',
  'shoulder-press-side': 'shoulder-press',
  'db-bench': 'bench',
  'db-incline-bench': 'incline-bench',
  'ez-curl': 'curl',
  'barbell-curl': 'curl',
  'db-rdl': 'rdl',
  'pushdown-single': 'pushdown',
};

export const tipsFor = (movementId: string): string[] => TIPS[movementId] ?? TIPS[SAME[movementId] ?? ''] ?? [];

/** nur für Tests */
export const TIP_IDS = Object.keys(TIPS);
