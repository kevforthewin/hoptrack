# Regeln für die 3D-Übungsanimationen

Gesammelt aus der Übung-für-Übung-Durchsicht. Gilt für alle Übungen in `src/three/library3d.ts`.
Neue Übungen und Korrekturen an diesen Regeln prüfen; jede Regel möglichst durch `src/three/quality.test.ts` absichern.

## Arme

1. **Kein Eindrehen der Arme.** Ober- und Unterarm drehen sich innerhalb von 15 % der Bewegung um höchstens 50° um die eigene Längsachse
   (Test „Bewegungsqualität“). Ursache bisher immer: die Ellenbogenrichtung (`pole`) ist bei fast gestrecktem Arm unbestimmt oder kippt.
   - `steadyElbows()` glättet die Richtung: gebeugte Bilder bestimmen sie, fast gestreckte übernehmen sie.
   - Bei festem Ellenbogen (`elbow`) kommt die Richtung aus der echten Ellenbogenlage, nicht aus einer groben Vorgabe.
   - Bewegungsformeln ohne Knick (z. B. kein `Math.abs` dort, wo die Bahn durch 0 läuft).
   - Übungen mit ruhendem Oberarm (Curls, Trizeps, Seitheben am Kabel): `calmArm: true`, Hände in der Ebene des Oberarms.
   - Arme über Kopf: der Schultermuskel hängt an einem halb mitdrehenden Hilfsgelenk (`halfTurn` in `rig.ts`). Der Test prüft auch dieses Gelenk.
2. **Flys (Kabel, Butterfly, Kurzhantel):** Ellenbogen zeigen die ganze Bewegung nach außen, leicht nach unten/hinten (`armPole`).
3. **Nie steif durchgestreckt.** Bei Flys und Ziehbewegungen sind die Ellenbogen leicht gebeugt (etwa 30–40°), die Hände liegen auf Brusthöhe,
   nicht auf Schulterhöhe.

## Haltung

1. **Schultern unten.** Bei Brust-/Rückenübungen keine hochgezogenen Schultern; bei Bedarf `shrug` (negativ) in der Übungs-Konfiguration.
2. **An der Lehne.** Wer an einer Maschine mit Rückenpolster sitzt, lehnt mit dem Rücken daran (Brust raus, Schulterblätter zurück).

## Geräte

1. **Mechanik muss logisch sein.** Drehachsen liegen dort, wo die Griffbahn ihren Mittelpunkt hat (Butterfly: Kreisausgleich durch die Griffpositionen,
   senkrechte Achse über/hinter der Schulter). Jedes Teil ist erkennbar mit dem Rahmen verbunden, nichts schwebt.
2. **Gewichtsstapel hinter dem Polster**, mit Abstand: die Oberarme dürfen in der offenen Position nicht hineinragen.
3. **Abstand zum Körper**: Achsen und Hebel nie direkt auf der Schulter enden lassen (Kollisionstest „3D-Geräte ragen nicht in den Körper“).

## Ansicht

1. **Startblickwinkel zeigt die Bewegung.** Bögen in der Waagerechten (Flys) etwas von oben (`el` ≈ 20°), sonst die Standardhöhe.
2. **Unter der Figur nur das Nötigste.** Die Lizenzangabe der Figur steht kurz in einer Zeile; alle Quellen (Hände, Muskelzuordnung) stehen unter Profil → Lizenzen.

## Neue Übung anlegen

- **Variante einer vorhandenen Übung:** `like(neueId, vorlage, titel, …)` in `src/domain/moreMovements.ts`, Ansicht/Griff in `moreCfg` (`src/three/moves3d.ts`).
- **Eigene Bewegung:** `own(…)` für Texte und Gerät, Pose direkt in 3D als `MOVES3D[id] = (k) => P3` (`src/three/moves3d.ts`). Mehrstufige Abläufe über `phases()`.
- **Neue Geräte:** `src/three/gearMore.ts`.
- Dazu gehören immer: 2–3 Tipps (`src/domain/exerciseTips.ts`), englische Texte, Vorschaubild (`scripts/render-technik-thumbs.cjs`), wenn sinnvoll Sollwinkel im Biomechanik-Test.
- **Mehrstufige Abläufe brauchen Zeit** (`period` in ms): Der Qualitätstest misst je Echtzeit-Schritt. Zu schnelle Abläufe rucken auch am Handy.
- **Hände am Boden und wieder weg:** beide Stellungen in Weltkoordinaten (`toWorld`), sonst springt die Schulter beim Wechsel.
- Knie auf dem Boden: Zehen gestreckt (`foot` ≈ 170) oder Zehen aufgestellt – nie dazwischen, sonst steckt der Fuß im Boden.

## Arme und Hände (geprüft durch `src/three/arme.test.ts`)

- **Nulllage der Arme** (`ARM_ROLL` in `human3d.ts`): Die Muskelfigur hängt um 57° gedreht am Skelett. Der Ausgleich sorgt dafür, dass Bizeps vorn und Ellenbogen hinten liegen wie in der Originalhaltung. Nicht pro Übung nachbessern.
- **Griffrichtung = Richtung des Daumens.** Handflächen zueinander heißt bei hängenden oder nach vorne gestreckten Armen „Daumen nach vorne/oben“ (`neutral`),
  im Liegen oder über Kopf „Daumen zum Kopf bzw. Gesicht“ (`THUMB_BACK`). Mit `neutral` schauen die Handflächen dort nach außen (Fehler bei den Fliegenden).
- **Hängender Arm: Ellenbogen zeigt nach hinten**, nicht zur Seite. Sonst verdreht sich der Oberarm um 90°, der Trizeps wirft Falten.
- **Hände an der Stange behalten ihre Griffbreite** (`barArm`, `arms.bar`): Handpunkt fest, der Ellenbogen folgt nur einer Richtung.
- **Arme zittern nicht**: gleichmäßiges Tempo ohne Hin und Her, die ruhende Hand (`only`) bleibt still. Zittert der Oberarm, passt meist die Ellenbogenrichtung nicht oder die Hand liegt außer Reichweite.
- Steht die Haltung im Namen (sitzend, stehend, liegend), muss das Bild sie zeigen – auch bei eigenen Übungen (`POSTURE` in `exerciseLibrary.ts`).

## Schultern, Stangen, Blickwinkel

- **Schulterblatt folgt dem Arm** (auch seitlich) und hebt sich gleichmäßig. Nie `setX(0)` o. ä. vor der Schätzung: sonst springt die Schulter, sobald der Arm nach außen zeigt.
- **Fliegende (Gerät, Kabel, Reverse): Schulter bleibt auf einer Höhe** → `clav` fest vorgeben.
- **Stange liegt auf dem Körper auf, nicht darin:** Abstand der Achse zur Oberfläche etwa 2 cm (`window.htBar(id, k)` in `?sheet=1`). Bankdrücken: unten berührt die Stange fast die Brust.
- **Hände rutschen nicht** (Test: höchstens 1,6 cm). `fixed` am Ellenbogen lässt die Hand ihr Ziel verfehlen: nur dort verwenden, wo keine Stange geführt wird. Hände fest an einer Stange am Körper: Übung in `EXACT`.
- **Freie Gewichte** kommen aus `src/three/weights3d.ts` (echte Maße). Geräte bleiben farblich neutral, Orange gehört den Muskeln.
- **Drücken: Gewicht liegt auf dem Handballen über dem Unterarm**, Hand nach hinten geneigt (`PRESS` in `library3d.ts`). Nie mit geradem Handgelenk.
- **Curls/Trizeps: Oberarm steht still** (`kickback`, `elbow` fest).
- **Startblickwinkel zeigt den Zielmuskel** (`VIEW` in `library3d.ts`), kein Pfosten vor der Figur.
- **Einarmig/einbeinig: nur die arbeitende Seite leuchtet** (`only` automatisch, sonst `RIGHT` in `library3d.ts`).
- **Ausdauergeräte laufen vorwärts:** Fuß oben nach vorne, unten nach hinten.
- Freie Hände hängen nicht als Faust in der Luft: `HAND_ON_HIP`, `handOnThigh` oder Griff.

## Prüfen

- Sollwinkel und Quellen: [biomechanik.md](biomechanik.md), geprüft durch `src/three/biomechanik.test.ts`.
- Messung aller Übungen: `TWIST=1 TWIST_OUT=/pfad/twist.json npx vitest run src/three/twist.dbg.test.ts`
  (größte Längsdrehung je Übung, Knochen und Stelle in der Bewegung).
- Muskelpunkte statt nur Gelenke: `AUDIT=1 npx vitest run src/three/audit.dbg.test.ts`. Ein `jumpCm` über 10 heißt fast immer: Muskel klappt um.
- Immer auch von vorne ansehen (`az=0`), nicht nur im Startblickwinkel.
- **Prüfbögen (schnell):** `/#/dev3d?sheet=1` stellt `window.htSheet(id, [[k, azVersatz, zoom], …])` bereit (`src/dev/DevSheet.tsx`, ein Renderer für viele Übungen).
- Ansehen: Dev-Server `npx vite --port 5179`, dann `/#/dev3d?id=<übung>&k=<0…1>&az=<Grad>&el=<Grad>&fit=<Zoom>`.
