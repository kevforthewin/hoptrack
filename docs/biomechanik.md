# Biomechanik: Sollwerte der 3D-Übungen

Woran sich Haltung und Bewegung der Figur orientieren. Abgesichert durch `src/three/biomechanik.test.ts`
(Gelenkwinkel am Anfang und Ende, feststehende Füße/Hände/Schultern, Bahn der Stange).

**Grenzen:** Studien messen Gelenke unterschiedlich (Markermodelle, Definition der Null-Stellung) und an verschiedenen Personen.
Die Bereiche im Test sind deshalb weit gefasst: Messwert ± Streuung, gerundet. Wo es keine Messung gibt, stammen die Bereiche aus
üblichen Technikbeschreibungen und sind eine Einschätzung. Videos wurden nicht ausgewertet.

Winkel: Beugung 0° = gestreckt; Rumpfneigung 0° = aufrecht.

## Beine und Hüfte

| Übung | Sollwert | Quelle |
| --- | --- | --- |
| Kreuzheben, Start | Knie 85 ± 12° (andere Messung: 59°), Arme gestreckt, Stange über dem Mittelfuß | [Lee 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6323186/), [Konventionell/Sumo 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12148905/) |
| Rumänisches Kreuzheben, unten | Hüfte 80 ± 16°, Knie 34 ± 13° | [Lee 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6323186/) |
| Sumo, Start | Knie ≈ 59°, Hüfte 24–32° abgespreizt, Rumpf aufrechter als konventionell | [Konventionell/Sumo 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12148905/) |
| Hip Thrust | Start: Hüfte 83 ± 16°, Knie 108 ± 8°; Bewegungsumfang Hüfte 75 ± 19°, Knie 21 ± 7° | [Hip Thrust 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC8006986/) |
| Ausfallschritt/Split Squat, unten | Hüfte 98–102°, Knie 95–104° | [Schrittlänge 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC10667687/) |
| Bulgarian Split Squat, unten | Rumpf ≈ 13° vor, vordere Hüfte 89–96° | [Bulgarian 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12408075/) |
| Kniebeuge | Oberschenkel etwa waagerecht oder tiefer; Füße leicht nach außen, Knie folgen den Zehen (Extreme meiden) | [Lorenzetti 2018](https://doi.org/10.1186/s13102-018-0103-7) |
| Frontkniebeuge | aufrechter als mit der Stange im Nacken, Oberarme etwa waagerecht | Technikbeschreibung |

## Oberkörper

| Übung | Sollwert | Quelle |
| --- | --- | --- |
| Bankdrücken | Unterarm unten nahezu senkrecht, Stange läuft beim Drücken leicht zur Schulter | [Griffbreite 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC7862765/) |
| Enges Bankdrücken | Griff etwa schulterbreit (42 ± 4 cm) | [Varianten 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5504579/) |
| Latzug | Griff ≈ 1,5 × Schulterbreite, Rumpf senkrecht bis 30° zurück | [Latzug 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12452428/) |
| Liegestütz | Oberarme höchstens etwa 60° vom Rumpf weg, Körper eine Linie | Technikbeschreibung |
| Pendlay-Rudern | Rücken etwa waagerecht, jede Wiederholung vom Boden | Technikbeschreibung |
| Rudergerät | vorn: Schienbeine etwa senkrecht, Rumpf ≈ 25° vor; hinten: ≈ 26° zurück | Auswertung von 60 Spitzenruderern (row2k) |

## Technik im Code

- `src/three/contacts3d.ts`: Kontakte, die sich nicht bewegen dürfen (Hände am Boden, hinterer Fuß, Schultern auf der Bank, hängende Stange).
- `src/three/dims3d.ts`: Körpermaße der Figur.
- Zehengelenk (`toesR/L` in `human3d.ts`, Gewichte in `galan.ts`): Ferse hoch, Zehen bleiben flach. Die Knochen stehen am Ende der Liste,
  weil die Netze ihre Knochen über die Nummer finden.
- `toeOut` (Standard 8°), `kneeOut`, `footX`: Fußstellung; Knie zeigen in Richtung der Zehen.
