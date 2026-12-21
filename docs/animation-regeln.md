# Regeln für die 3D-Übungsanimationen

Gesammelt aus der Übung-für-Übung-Durchsicht. Gilt für alle Übungen in `src/three/library3d.ts`.
Neue Übungen und Korrekturen an diesen Regeln prüfen; jede Regel möglichst durch `src/three/quality.test.ts` absichern.

## Arme

1. **Kein Eindrehen der Arme.** Ober- und Unterarm drehen sich innerhalb von 15 % der Bewegung um höchstens 50° um die eigene Längsachse
   (Test „Bewegungsqualität“). Ursache bisher immer: die Ellenbogenrichtung (`pole`) ist bei fast gestrecktem Arm unbestimmt oder kippt.
   - `steadyElbows()` glättet die Richtung: gebeugte Bilder bestimmen sie, fast gestreckte übernehmen sie.
   - Bei festem Ellenbogen (`elbow`) kommt die Richtung aus der echten Ellenbogenlage, nicht aus einer groben Vorgabe.
   - Bewegungsformeln ohne Knick (z. B. kein `Math.abs` dort, wo die Bahn durch 0 läuft).
2. **Flys (Kabel, Butterfly, Kurzhantel):** Ellenbogen zeigen die ganze Bewegung nach außen, leicht nach unten/hinten (`armPole`).

## Prüfen

- Messung aller Übungen: `TWIST=1 TWIST_OUT=/pfad/twist.json npx vitest run src/three/twist.dbg.test.ts`
  (größte Längsdrehung je Übung, Knochen und Stelle in der Bewegung).
- Ansehen: Dev-Server `npx vite --port 5179`, dann `/#/dev3d?id=<übung>&k=<0…1>&az=<Grad>&el=<Grad>&fit=<Zoom>`.
