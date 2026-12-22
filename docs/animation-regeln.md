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

## Prüfen

- Sollwinkel und Quellen: [biomechanik.md](biomechanik.md), geprüft durch `src/three/biomechanik.test.ts`.
- Messung aller Übungen: `TWIST=1 TWIST_OUT=/pfad/twist.json npx vitest run src/three/twist.dbg.test.ts`
  (größte Längsdrehung je Übung, Knochen und Stelle in der Bewegung).
- Muskelpunkte statt nur Gelenke: `AUDIT=1 npx vitest run src/three/audit.dbg.test.ts`. Ein `jumpCm` über 10 heißt fast immer: Muskel klappt um.
- Immer auch von vorne ansehen (`az=0`), nicht nur im Startblickwinkel.
- Ansehen: Dev-Server `npx vite --port 5179`, dann `/#/dev3d?id=<übung>&k=<0…1>&az=<Grad>&el=<Grad>&fit=<Zoom>`.
